const SANDBOX_CAPTIONS = [
  ['SIGNAL ACQUIRED', 'HORIZON RELAY 01'],
  ['STILL WATER. CLEAR SKY.', 'CORE ENGINE ONLINE'],
  ['ZERO DEPENDENCIES. ZERO FILES.', 'SINGLE-BUNDLE TEST']
];
let _capIdx = 0;

HDEngine.registerScene({
  onTick(dtRaw, dtSim, state) {
    if (state.pulseAge === undefined) state.pulseAge = 99.0;
    if (!state.paused) state.pulseAge += dtSim;
    state.exposureBoost = state.pulseAge < 2.2 ? (1.0 + 0.14 * Math.exp(-state.pulseAge * 1.4)) : 1.0;
  },

  bindUniforms({ gl, uniforms, state, pal }) {
    gl.uniform3fv(uniforms.uSkyTop, pal.skyTop);
    gl.uniform3fv(uniforms.uSkyHor, pal.skyHor);
    gl.uniform3fv(uniforms.uFogCol, pal.fogCol);
    gl.uniform3fv(uniforms.uSunCol, pal.sunCol);
    gl.uniform3fv(uniforms.uAccent, pal.accent);
    gl.uniform1f(uniforms.uHaze, state.haze != null ? state.haze : 1.0);
    gl.uniform1f(uniforms.uShowRing, state.showRing ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uPulseAge, state.pulseAge != null ? state.pulseAge : 99.0);
  },

  onEvent(id, { state, hud }) {
    if (id === 'pulse') {
      state.pulseAge = 0.0;
      const [line, sub] = SANDBOX_CAPTIONS[_capIdx++ % SANDBOX_CAPTIONS.length];
      HDEngine.setCaption(line, sub, 3800);
      hud.toast('Light pulse emitted', 1100);
    }
  }
});
