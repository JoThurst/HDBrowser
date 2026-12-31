/* Reusable Web Audio shell: lazy AudioContext, master bus, dynamics limiter,
 * stereo convolution reverb IR, and shared noise buffer.
 * Worlds supply only their own synthesis voices via buildVoices(rig).
 */
function hdCreateAudioRig() {
  let ctx = null;
  let master = null;
  let comp = null;
  let reverb = null;
  let noiseBuf = null;
  let voices = null;
  let enabled = false;
  let pausedForHidden = false;
  let voiceFactory = null;

  function makeImpulseResponse(audioCtx, seconds = 3.8, decay = 2.4) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * seconds));
    const ir = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1.0 - i / len, decay);
        const raw = (Math.random() * 2 - 1) * env;
        lp = lp * 0.68 + raw * 0.32;
        d[i] = lp * 0.72;
      }
    }
    return ir;
  }

  function makePinkishNoise(audioCtx, seconds = 4.0) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * seconds));
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.032;
        b1 = 0.980 * b1 + w * 0.040;
        b2 = 0.940 * b2 + w * 0.055;
        d[i] = (b0 + b1 + b2 + w * 0.06) * 0.85;
      }
    }
    return buf;
  }

  function init(reverbOpts = {}) {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.connect(ctx.destination);

    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(comp);

    reverb = ctx.createConvolver();
    reverb.buffer = makeImpulseResponse(ctx, reverbOpts.seconds || 4.0, reverbOpts.decay || 2.4);
    const wet = ctx.createGain();
    wet.gain.value = reverbOpts.wet != null ? reverbOpts.wet : 0.56;
    reverb.connect(wet);
    wet.connect(master);

    noiseBuf = makePinkishNoise(ctx, 4.0);

    if (typeof voiceFactory === 'function') {
      voices = voiceFactory({ ctx, master, reverb, noiseBuf, createNoiseSource }) || null;
    }
    return true;
  }

  function createNoiseSource() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    return src;
  }

  function setEnabled(on, reverbOpts) {
    if (on) {
      if (!init(reverbOpts)) return false;
      enabled = true;
      pausedForHidden = false;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0.85, now, 0.25);
    } else {
      enabled = false;
      if (ctx && master) {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.14);
      }
    }
    return enabled;
  }

  function handleVisibility(hidden) {
    if (!ctx) return;
    if (hidden && enabled && ctx.state === 'running') {
      pausedForHidden = true;
      ctx.suspend().catch(() => {});
    } else if (!hidden && pausedForHidden && enabled) {
      pausedForHidden = false;
      ctx.resume().catch(() => {});
    }
  }

  function update(dt, state, palette) {
    if (!ctx || !enabled || pausedForHidden) return;
    if (voices && typeof voices.update === 'function') {
      voices.update(dt, state, palette, { ctx, master, reverb });
    }
  }

  function triggerEvent(id, payload) {
    if (!ctx || !enabled || pausedForHidden) return;
    if (voices && typeof voices.triggerEvent === 'function') {
      voices.triggerEvent(id, payload, { ctx, master, reverb });
    }
  }

  return {
    get enabled() { return enabled; },
    get ready() { return Boolean(ctx); },
    setVoiceFactory(fn) { voiceFactory = fn; },
    setEnabled,
    toggle(reverbOpts) { return setEnabled(!enabled, reverbOpts); },
    handleVisibility,
    update,
    triggerEvent
  };
}
