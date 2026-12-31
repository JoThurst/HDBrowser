HDEngine.registerAudio(({ ctx, master, reverb, createNoiseSource }) => {
  // Deep cosmic sub-bass gravity drone (C1 / G1 / D2) with slow beating
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 105;
  droneFilter.Q.value = 1.6;

  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.20;
  droneFilter.connect(droneGain);
  droneGain.connect(master);
  droneGain.connect(reverb);

  [
    { f: 32.70, t: 'sine',     g: 0.52, lfoHz: 0.031 }, // C1 sub
    { f: 32.89, t: 'triangle', g: 0.30, lfoHz: 0.043 }, // C1 slow beat
    { f: 49.00, t: 'triangle', g: 0.24, lfoHz: 0.052 }, // G1 fifth
    { f: 73.42, t: 'sine',     g: 0.16, lfoHz: 0.067 }  // D2 ninth
  ].forEach((o) => {
    const osc = ctx.createOscillator();
    osc.type = o.t;
    osc.frequency.value = o.f;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.lfoHz;
    const lg = ctx.createGain();
    lg.gain.value = o.f * 0.0035;
    lfo.connect(lg);
    lg.connect(osc.frequency);

    const vg = ctx.createGain();
    vg.gain.value = o.g;
    osc.connect(vg);
    vg.connect(droneFilter);

    osc.start();
    lfo.start();
  });

  // Ethereal cavernous glass/organ harmonic swells (C3 / G3 / D4 / B4)
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'bandpass';
  padFilter.frequency.value = 420;
  padFilter.Q.value = 0.85;

  const padGain = ctx.createGain();
  padGain.gain.value = 0.065;
  padFilter.connect(padGain);
  padGain.connect(reverb);

  [
    { f: 130.81, rate: 0.041, base: 0.32 },
    { f: 196.00, rate: 0.057, base: 0.26 },
    { f: 293.66, rate: 0.073, base: 0.18 },
    { f: 493.88, rate: 0.089, base: 0.09 }
  ].forEach((h) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = h.f;

    const amp = ctx.createGain();
    amp.gain.value = h.base * 0.5;

    const ampLfo = ctx.createOscillator();
    ampLfo.frequency.value = h.rate;
    const ampDepth = ctx.createGain();
    ampDepth.gain.value = h.base * 0.45;
    ampLfo.connect(ampDepth);
    ampDepth.connect(amp.gain);

    osc.connect(amp);
    amp.connect(padFilter);
    osc.start();
    ampLfo.start();
  });

  // Soft filtered solar-wind plasma hiss
  const windSrc = createNoiseSource();
  const windBp = ctx.createBiquadFilter();
  windBp.type = 'bandpass';
  windBp.frequency.value = 280;
  windBp.Q.value = 1.1;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.032;
  windSrc.connect(windBp);
  windBp.connect(windGain);
  windGain.connect(reverb);
  windGain.connect(master);
  windSrc.start();

  // Per-palette harmonic filter, resonance & spectral wind profile across all 10 palettes
  const PAL_AUDIO = {
    gold:     { b: 1.00, q: 1.6, pq: 0.85, wg: 1.00 },
    blue:     { b: 1.26, q: 1.8, pq: 1.15, wg: 1.12 },
    crimson:  { b: 0.78, q: 2.2, pq: 0.95, wg: 0.92 },
    pale:     { b: 1.18, q: 1.3, pq: 1.35, wg: 1.04 },
    violet:   { b: 1.10, q: 2.1, pq: 1.25, wg: 0.96 },
    emerald:  { b: 1.14, q: 2.4, pq: 1.45, wg: 1.08 },
    solar:    { b: 1.34, q: 1.5, pq: 0.90, wg: 1.22 },
    rose:     { b: 0.94, q: 1.9, pq: 1.10, wg: 0.88 },
    ultra:    { b: 1.22, q: 2.6, pq: 1.60, wg: 1.02 },
    infrared: { b: 0.70, q: 2.0, pq: 0.78, wg: 0.84 }
  };

  return {
    update(dt, state, palette) {
      const now = ctx.currentTime;
      const grav = state.gravity != null ? state.gravity : 1.0;
      const spin = state.spin != null ? state.spin : 0.72;
      const turb = state.turbulence != null ? state.turbulence : 1.0;
      const spd = state.plasmaSpeed != null ? state.plasmaSpeed : 1.0;
      const flareBoost = state.flareAge < 4.5 ? Math.exp(-state.flareAge * 0.85) : 0.0;
      const waveBoost = state.waveAge < 4.0 ? Math.exp(-state.waveAge * 0.95) : 0.0;

      const pa = (palette && PAL_AUDIO[palette.id]) || PAL_AUDIO.gold;

      const targetDroneHz = (74 + grav * 32 + spin * 18 + flareBoost * 110 + waveBoost * 55) * pa.b;
      droneFilter.frequency.setTargetAtTime(targetDroneHz, now, 0.25);
      droneFilter.Q.setTargetAtTime(pa.q * (0.92 + 0.26 * spin), now, 0.35);

      const targetPadHz = (320 + spd * 100 + spin * 95 + flareBoost * 380) * pa.b;
      padFilter.frequency.setTargetAtTime(targetPadHz, now, 0.35);
      padFilter.Q.setTargetAtTime(pa.pq * (0.90 + 0.25 * spin), now, 0.35);

      const targetWind = ((state.diskOn ? 0.024 : 0.008) * (0.58 + 0.38 * spd) * (0.72 + 0.34 * turb) + flareBoost * 0.04) * pa.wg;
      windGain.gain.setTargetAtTime(targetWind, now, 0.3);
      windBp.frequency.setTargetAtTime((200 + spd * 130 + turb * 75 + flareBoost * 320) * pa.b, now, 0.3);
    },

    triggerEvent(id) {
      const now = ctx.currentTime;
      if (id === 'flare') {
        // Relativistic tidal flare bass boom + crystalline harmonic overtone sweep
        const sub = ctx.createOscillator();
        const subG = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(84, now);
        sub.frequency.exponentialRampToValueAtTime(28, now + 1.6);
        subG.gain.setValueAtTime(0.0001, now);
        subG.gain.exponentialRampToValueAtTime(0.32, now + 0.09);
        subG.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
        sub.connect(subG);
        subG.connect(master);
        subG.connect(reverb);
        sub.start(now);
        sub.stop(now + 2.9);

        [261.63, 392.00, 587.33, 739.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq * 0.92, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.9 + idx * 0.15);
          osc.frequency.exponentialRampToValueAtTime(freq, now + 3.2);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.045 / (1 + idx * 0.35), now + 0.25 + idx * 0.06);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
          osc.connect(g);
          g.connect(reverb);
          osc.start(now);
          osc.stop(now + 3.7);
        });
      } else if (id === 'pulse') {
        // Gravitational-wave inspiral chirp + ringdown sub-bass thump
        const chirp = ctx.createOscillator();
        const cg = ctx.createGain();
        chirp.type = 'sine';
        chirp.frequency.setValueAtTime(42, now);
        chirp.frequency.exponentialRampToValueAtTime(98, now + 0.42);
        chirp.frequency.exponentialRampToValueAtTime(245, now + 0.66);
        chirp.frequency.exponentialRampToValueAtTime(52, now + 0.88);
        chirp.frequency.exponentialRampToValueAtTime(34, now + 2.4);

        cg.gain.setValueAtTime(0.0001, now);
        cg.gain.exponentialRampToValueAtTime(0.18, now + 0.35);
        cg.gain.exponentialRampToValueAtTime(0.28, now + 0.65);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

        chirp.connect(cg);
        cg.connect(master);
        cg.connect(reverb);
        chirp.start(now);
        chirp.stop(now + 2.7);
      }
    }
  };
});
