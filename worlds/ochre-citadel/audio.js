HDEngine.registerAudio(({ ctx, master, reverb, createNoiseSource }) => {
  // 1. Monolithic bowed-brass / sub-bass canyon drone (D1 / A1 / D2 / F2)
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 145;
  droneFilter.Q.value = 1.6;

  const droneShaper = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 255 - 1;
    curve[i] = Math.tanh(x * 1.9);
  }
  droneShaper.curve = curve;

  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.16;
  droneFilter.connect(droneShaper);
  droneShaper.connect(droneGain);
  droneGain.connect(master);
  droneGain.connect(reverb);

  const droneSpecs = [
    { f: 36.71, t: 'sawtooth', g: 0.42 }, // D1
    { f: 36.88, t: 'triangle', g: 0.34 }, // D1 detune
    { f: 55.00, t: 'sawtooth', g: 0.24 }, // A1
    { f: 73.42, t: 'triangle', g: 0.18 }, // D2
    { f: 87.31, t: 'sine',     g: 0.10 }  // F2 subtle minor color
  ];
  droneSpecs.forEach((o, i) => {
    const osc = ctx.createOscillator();
    osc.type = o.t;
    osc.frequency.value = o.f;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.042 + i * 0.014;
    const lg = ctx.createGain();
    lg.gain.value = o.f * 0.0055;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    const vg = ctx.createGain();
    vg.gain.value = o.g;
    osc.connect(vg);
    vg.connect(droneFilter);
    osc.start();
    lfo.start();
  });

  // 2. Whistling canyon wind (bandpass + stereo drift)
  const windSrc = createNoiseSource();
  const windBp = ctx.createBiquadFilter();
  windBp.type = 'bandpass';
  windBp.frequency.value = 280;
  windBp.Q.value = 1.4;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.09;
  windSrc.connect(windBp);
  windBp.connect(windGain);
  windGain.connect(master);
  windGain.connect(reverb);
  windSrc.start();

  // 3. Fine blowing sand-grain hiss on terraces
  const sandSrc = createNoiseSource();
  const sandHp = ctx.createBiquadFilter();
  sandHp.type = 'highpass';
  sandHp.frequency.value = 2600;
  const sandBp = ctx.createBiquadFilter();
  sandBp.type = 'bandpass';
  sandBp.frequency.value = 5100;
  sandBp.Q.value = 0.7;
  const sandGain = ctx.createGain();
  sandGain.gain.value = 0.032;
  sandSrc.connect(sandHp);
  sandHp.connect(sandBp);
  sandBp.connect(sandGain);
  sandGain.connect(master);
  sandSrc.start();

  // 4. Distant winged skimmer rotor flutter bed with gentle stereo pan drift
  const skimSrc = createNoiseSource();
  const skimBp = ctx.createBiquadFilter();
  skimBp.type = 'bandpass';
  skimBp.frequency.value = 190;
  skimBp.Q.value = 2.8;
  const skimEnv = ctx.createGain();
  skimEnv.gain.value = 0.0;
  const skimPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const skimLfo = ctx.createOscillator();
  skimLfo.frequency.value = 18.5;
  const skimLfoG = ctx.createGain();
  skimLfoG.gain.value = 0.45;
  const skimMod = ctx.createGain();
  skimMod.gain.value = 0.55;
  skimLfo.connect(skimLfoG);
  skimLfoG.connect(skimMod.gain);
  skimSrc.connect(skimBp);
  skimBp.connect(skimMod);
  skimMod.connect(skimEnv);
  if (skimPan) {
    skimEnv.connect(skimPan);
    skimPan.connect(reverb);
    skimPan.connect(master);
  } else {
    skimEnv.connect(reverb);
    skimEnv.connect(master);
  }
  skimSrc.start();
  skimLfo.start();

  // 5. Sparse breathy desert reed formant phrases (Phrygian D scale)
  const REED_NOTES = [146.83, 155.56, 174.61, 196.00, 220.00, 233.08, 261.63, 293.66];
  let reedTimer = 5.5;
  let windPhase = 0.0;

  function playReedNote(now, intensity) {
    const f0 = REED_NOTES[Math.floor(Math.random() * REED_NOTES.length)];
    const dur = 3.2 + Math.random() * 2.8;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f0 * 0.985, now);
    osc.frequency.exponentialRampToValueAtTime(f0, now + 0.45);
    osc.frequency.setValueAtTime(f0, now + dur * 0.65);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.992, now + dur);

    const vib = ctx.createOscillator();
    vib.frequency.value = 4.6 + Math.random() * 1.1;
    const vibG = ctx.createGain();
    vibG.gain.value = f0 * 0.011;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 680 + Math.random() * 140;
    f1.Q.value = 4.2;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = 1380 + Math.random() * 220;
    f2.Q.value = 5.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.052 * intensity, now + dur * 0.28);
    g.gain.setTargetAtTime(0.0001, now + dur * 0.58, dur * 0.22);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = (Math.random() - 0.5) * 0.65;

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(g);
    f2.connect(g);
    if (pan) {
      g.connect(pan);
      pan.connect(reverb);
      pan.connect(master);
    } else {
      g.connect(reverb);
      g.connect(master);
    }

    osc.start(now);
    vib.start(now);
    osc.stop(now + dur + 0.4);
    vib.stop(now + dur + 0.4);
  }

  function playCitadelHorn(now) {
    const freqs = [36.71, 55.00, 73.42, 73.78, 110.00];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(110, now);
    lp.frequency.exponentialRampToValueAtTime(460, now + 1.15);
    lp.frequency.exponentialRampToValueAtTime(135, now + 5.6);
    lp.Q.value = 2.4;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.65);
    env.gain.setValueAtTime(0.25, now + 2.4);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);

    lp.connect(env);
    env.connect(master);
    env.connect(reverb);

    // Cavernous sub-bass stone resonance thump anchoring the horn entrance
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(52, now);
    subOsc.frequency.exponentialRampToValueAtTime(36.71, now + 1.4);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.24, now + 0.14);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    subOsc.connect(subG);
    subG.connect(master);
    subG.connect(reverb);
    subOsc.start(now);
    subOsc.stop(now + 3.3);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 3 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.992, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.55);
      osc.frequency.linearRampToValueAtTime(f * 0.995, now + 6.2);
      const vg = ctx.createGain();
      vg.gain.value = idx === 0 ? 0.42 : (idx === 1 ? 0.30 : 0.18);
      osc.connect(vg);
      vg.connect(lp);
      osc.start(now);
      osc.stop(now + 6.6);
    });
  }

  function playDustSurge(now) {
    const src = createNoiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(140, now);
    bp.frequency.exponentialRampToValueAtTime(640, now + 3.8);
    bp.frequency.exponentialRampToValueAtTime(190, now + 13.5);
    bp.Q.value = 0.85;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 3.2);
    g.gain.setValueAtTime(0.26, now + 7.5);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 14.2);

    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    g.connect(reverb);
    src.start(now);
    src.stop(now + 14.5);
  }

  return {
    update(dt, state, pal) {
      const now = ctx.currentTime;
      windPhase += dt;
      const wind = Math.max(0.0, state.windIntensity != null ? state.windIntensity : 0.85);
      const storm = state.stormIntensity || 0.0;
      const squall = pal && pal.squallFactor ? pal.squallFactor : 0.0;
      const night = pal && pal.nightFactor ? pal.nightFactor : 0.0;
      const gust = 0.5 + 0.5 * Math.sin(windPhase * 0.37) * Math.cos(windPhase * 0.19);
      const effWind = Math.min(2.4, wind + squall * 0.85 + storm * 1.15);

      droneFilter.frequency.setTargetAtTime(115 + effWind * 42 + storm * 65 - night * 22, now, 0.3);
      droneGain.gain.setTargetAtTime(0.14 + storm * 0.06 + night * 0.04, now, 0.3);

      windBp.frequency.setTargetAtTime(210 + gust * 220 + effWind * 140, now, 0.25);
      windGain.gain.setTargetAtTime((0.04 + effWind * 0.085) * (0.75 + 0.35 * gust), now, 0.25);

      sandGain.gain.setTargetAtTime((state.sandVeilsOn ? 1.0 : 0.35) * (0.010 + effWind * 0.036) * (0.7 + 0.45 * gust), now, 0.22);

      // Drive stereo Doppler wingbeat flutter directly from nearest active craft's real 3D vector
      const nc = state.nearestCraft;
      if (state.skimmersOn && nc && nc.active && nc.dist < 160.0) {
        const prox = Math.max(0.0, 1.0 - nc.dist / 160.0);
        const skimLvl = prox * prox * (nc.type > 0 ? 0.088 : 0.068);
        const baseFreq = nc.type > 0 ? 128.0 : 215.0;
        const flapHz = nc.type > 0 ? 12.2 : 21.5;
        skimEnv.gain.setTargetAtTime(skimLvl, now, 0.14);
        skimBp.frequency.setTargetAtTime(baseFreq * nc.doppler, now, 0.16);
        skimLfo.frequency.setTargetAtTime(flapHz * nc.doppler, now, 0.18);
        if (skimPan) skimPan.pan.setTargetAtTime(nc.pan * 0.85, now, 0.12);
      } else {
        skimEnv.gain.setTargetAtTime(0.0, now, 0.25);
      }

      reedTimer -= dt;
      if (reedTimer <= 0 && storm < 0.35) {
        reedTimer = 9.5 + Math.random() * 8.5;
        playReedNote(now, night > 0.5 ? 1.15 : 0.85);
      }
    },

    triggerEvent(id) {
      const now = ctx.currentTime;
      if (id === 'horn') playCitadelHorn(now);
      else if (id === 'storm') playDustSurge(now);
    }
  };
});
