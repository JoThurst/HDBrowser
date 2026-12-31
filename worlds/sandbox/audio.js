HDEngine.registerAudio(({ ctx, master, reverb, createNoiseSource }) => {
  // Subtle harmonic pad drone (A1 + E2 + B2) routed into core stereo reverb
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 180;
  filter.Q.value = 1.4;

  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.14;
  filter.connect(droneGain);
  droneGain.connect(master);
  droneGain.connect(reverb);

  [
    { f: 55.0,  t: 'triangle', g: 0.45 },
    { f: 55.22, t: 'sine',     g: 0.30 },
    { f: 82.41, t: 'triangle', g: 0.24 },
    { f: 123.47,t: 'sine',     g: 0.14 }
  ].forEach((o, i) => {
    const osc = ctx.createOscillator();
    osc.type = o.t;
    osc.frequency.value = o.f;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05 + i * 0.013;
    const lg = ctx.createGain();
    lg.gain.value = o.f * 0.004;
    lfo.connect(lg); lg.connect(osc.frequency);
    const vg = ctx.createGain();
    vg.gain.value = o.g;
    osc.connect(vg); vg.connect(filter);
    osc.start(); lfo.start();
  });

  // Soft horizon wind bed
  const nSrc = createNoiseSource();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 260;
  bp.Q.value = 0.9;
  const wGain = ctx.createGain();
  wGain.gain.value = 0.05;
  nSrc.connect(bp); bp.connect(wGain);
  wGain.connect(reverb);
  wGain.connect(master);
  nSrc.start();

  return {
    update(dt, state) {
      const now = ctx.currentTime;
      const targetHz = 150 + (state.haze || 1.0) * 65 + (state.pulseAge < 3.0 ? 120 * Math.exp(-state.pulseAge) : 0);
      filter.frequency.setTargetAtTime(targetHz, now, 0.25);
    },
    triggerEvent(id) {
      if (id !== 'pulse') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(330, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(165, now + 2.2);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
      osc.connect(g);
      g.connect(reverb);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 2.7);
    }
  };
});
