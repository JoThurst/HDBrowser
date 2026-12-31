const EH_FLARE_CAPTIONS = [
  ['TIME DILATION · +4.17 HRS / SEC', 'RELATIVISTIC FLARE · ISCO 3.0 Rₛ'],
  ['PHOTON SPHERE · 1.5 Rₛ', 'CRITICAL ORBIT THRESHOLD'],
  ['TIDAL ACCRETION SURGE', 'NO LIGHT ESCAPES']
];

const EH_WAVE_CAPTIONS = [
  ['SPACETIME STRAIN · h = 10⁻²¹', 'QUADRUPOLE RINGDOWN'],
  ['GRAVITATIONAL WAVE PULSE', 'EINSTEIN RING PERTURBED'],
  ['METRIC RIPPLE DETECTED', 'HORIZON SHADOW LOCKED']
];

let _ehFlareCapIdx = 0;
let _ehWaveCapIdx = 0;

// Smooth disk orientation state (static in world space during orbit for clean TAA)
let _curDiskTiltDeg = 4.0;
let _tiltAxisAzim = 0.28;
let _lastSliderTilt = 4.0;
let _diskMat = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

function _buildDiskMatrix(tiltDeg, azim) {
  // Rotate around horizontal axis perpendicular to camera azimuth at tilt lock:
  // axis = (cos(az), 0, -sin(az))
  // Positive tiltDeg pitches disk front edge downward (shows more top surface);
  // Negative tiltDeg pitches disk front edge upward (edge-on at ~-1.7 deg, underside below).
  const rad = (tiltDeg * Math.PI) / 180.0;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const ic = 1.0 - c;
  const ax = Math.cos(azim);
  const az = -Math.sin(azim);

  // World -> Disk-local rotation (Rodrigues around unit axis (ax, 0, az), angle = -rad)
  const sn = -s;
  const m00 = c + ax * ax * ic;
  const m01 = -az * sn;
  const m02 = ax * az * ic;
  const m10 = az * sn;
  const m11 = c;
  const m12 = -ax * sn;
  const m20 = ax * az * ic;
  const m21 = ax * sn;
  const m22 = c + az * az * ic;

  // Column-major 3x3 for WebGL uniformMatrix3fv(..., false, _diskMat)
  _diskMat[0] = m00; _diskMat[1] = m10; _diskMat[2] = m20;
  _diskMat[3] = m01; _diskMat[4] = m11; _diskMat[5] = m21;
  _diskMat[6] = m02; _diskMat[7] = m12; _diskMat[8] = m22;
}

HDEngine.on('preset', ({ preset }) => {
  if (!preset) return;
  if (typeof preset.diskTilt === 'number') {
    _lastSliderTilt = preset.diskTilt;
    HDEngine.setParam('diskTilt', preset.diskTilt);
  }
  if (typeof preset.azim === 'number') {
    _tiltAxisAzim = preset.azim;
  }
});

// Fast deterministic periodic 3D MHD turbulence volume (64^3 RGBA8, baked once at boot in < 35 ms)
// Channels: R = macro clouds, G = ridged magnetic curl strands, B = micro MHD wisps, A = dust/stellar granulation
function _bakeMhdVolume3D(gl) {
  const N = 64;
  const makeGrid = (sz, seed) => {
    const out = new Float32Array(sz * sz * sz);
    let s = seed >>> 0;
    for (let i = 0; i < out.length; i++) {
      s = (Math.imul(s ^ (s >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
      const h = Math.imul(s ^ (s >>> 13), 0xc2b2ae35) >>> 0;
      out[i] = ((h ^ (h >>> 16)) >>> 0) * (1.0 / 4294967296.0);
    }
    return out;
  };

  const makeAxisLUT = (sz) => {
    const i0 = new Uint8Array(N), i1 = new Uint8Array(N);
    const w = new Float32Array(N);
    const mask = sz - 1;
    const scale = sz / N;
    for (let i = 0; i < N; i++) {
      const p = i * scale;
      const a = p | 0;
      const f = p - a;
      i0[i] = a & mask;
      i1[i] = (a + 1) & mask;
      w[i] = f * f * (3.0 - 2.0 * f);
    }
    return { i0, i1, w, sz };
  };

  const sampleG = (g, lut, x, y, z) => {
    const sz = lut.sz;
    const x0 = lut.i0[x], x1 = lut.i1[x], wx = lut.w[x];
    const y0 = lut.i0[y] * sz, y1 = lut.i1[y] * sz, wy = lut.w[y];
    const z0 = lut.i0[z] * sz * sz, z1 = lut.i1[z] * sz * sz, wz = lut.w[z];
    const n000 = g[x0 + y0 + z0], n100 = g[x1 + y0 + z0];
    const n010 = g[x0 + y1 + z0], n110 = g[x1 + y1 + z0];
    const n001 = g[x0 + y0 + z1], n101 = g[x1 + y0 + z1];
    const n011 = g[x0 + y1 + z1], n111 = g[x1 + y1 + z1];
    const nx00 = n000 + (n100 - n000) * wx;
    const nx10 = n010 + (n110 - n010) * wx;
    const nx01 = n001 + (n101 - n001) * wx;
    const nx11 = n011 + (n111 - n011) * wx;
    const nxy0 = nx00 + (nx10 - nx00) * wy;
    const nxy1 = nx01 + (nx11 - nx01) * wy;
    return nxy0 + (nxy1 - nxy0) * wz;
  };

  const lut8 = makeAxisLUT(8), lut16 = makeAxisLUT(16), lut32 = makeAxisLUT(32);
  const g8a = makeGrid(8, 1013), g16a = makeGrid(16, 2029), g32a = makeGrid(32, 4093);
  const g16b = makeGrid(16, 7919), g32b = makeGrid(32, 12347);
  const g16c = makeGrid(16, 19391), g32c = makeGrid(32, 31337);
  const g8d = makeGrid(8, 43997), g16d = makeGrid(16, 55109), g32d = makeGrid(32, 65521);

  const data = new Uint8Array(N * N * N * 4);
  let ptr = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        // R: Smooth multi-octave periodic macro turbulence
        const m8 = sampleG(g8a, lut8, x, y, z);
        const m16 = sampleG(g16a, lut16, x, y, z);
        const m32 = sampleG(g32a, lut32, x, y, z);
        const rVal = 0.50 * m8 + 0.32 * m16 + 0.18 * m32;

        // G: Domain-warped ridged magnetic curl filaments
        const wx = (x + ((rVal - 0.5) * 14.0 | 0) + N) & 63;
        const wz = (z + ((m16 - 0.5) * 14.0 | 0) + N) & 63;
        const b16 = sampleG(g16b, lut16, wx, y, wz);
        const b32 = sampleG(g32b, lut32, wx, y, wz);
        const r16 = 1.0 - Math.abs(2.0 * b16 - 1.0);
        const r32 = 1.0 - Math.abs(2.0 * b32 - 1.0);
        const gVal = Math.min(1.0, Math.pow(0.62 * r16 + 0.38 * r32, 1.35));

        // B: High-frequency crisp micro MHD plasma wisps
        const c16 = 1.0 - Math.abs(2.0 * sampleG(g16c, lut16, x, y, z) - 1.0);
        const c32 = 1.0 - Math.abs(2.0 * sampleG(g32c, lut32, x, y, z) - 1.0);
        const hFine = (((Math.imul(x * 374761393 + y * 668265263 + z * 2147483647, 1274126177) >>> 0) ^ (x * 131 + z * 257)) >>> 0) * (1.0 / 4294967296.0);
        const bVal = Math.min(1.0, 0.42 * c16 * c16 + 0.44 * c32 * c32 + 0.14 * hFine);

        // A: Independent clumpy dust absorption & stellar speckle grain
        const d8 = sampleG(g8d, lut8, x, y, z);
        const d16 = sampleG(g16d, lut16, x, y, z);
        const d32 = sampleG(g32d, lut32, x, y, z);
        const aVal = 0.40 * d8 + 0.36 * d16 + 0.24 * d32;

        data[ptr++] = (rVal * 255.0 + 0.5) | 0;
        data[ptr++] = (gVal * 255.0 + 0.5) | 0;
        data[ptr++] = (bVal * 255.0 + 0.5) | 0;
        data[ptr++] = (aVal * 255.0 + 0.5) | 0;
      }
    }
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  gl.bindTexture(gl.TEXTURE_3D, null);
  return tex;
}

HDEngine.registerScene({
  onBake(glRig) {
    return { turb3D: _bakeMhdVolume3D(glRig.gl) };
  },

  onTick(dtRaw, dtSim, state, pal, cam) {
    if (state.diskPhase === undefined) state.diskPhase = 0.0;
    if (state.flareAge === undefined) state.flareAge = 99.0;
    if (state.waveAge === undefined) state.waveAge = 99.0;

    const spd = state.plasmaSpeed != null ? state.plasmaSpeed : 1.0;
    if (!state.paused) {
      state.diskPhase += dtSim * 0.42 * spd;
      state.flareAge += dtSim;
      state.waveAge += dtSim;
    }

    // If user manually moved the diskTilt slider, anchor tilt axis to current view azimuth
    const targetTilt = state.diskTilt != null ? state.diskTilt : 4.0;
    if (Math.abs(targetTilt - _lastSliderTilt) > 0.01) {
      _lastSliderTilt = targetTilt;
      _tiltAxisAzim = Math.atan2(cam.pos[0], cam.pos[2]);
    }

    const kTilt = 1.0 - Math.exp(-dtRaw * 3.6);
    _curDiskTiltDeg += (targetTilt - _curDiskTiltDeg) * kTilt;
    _buildDiskMatrix(_curDiskTiltDeg, _tiltAxisAzim);

    // Subtle exposure surge during flare burst
    const flareBoost = state.flareAge < 3.5
      ? 0.16 * Math.exp(-state.flareAge * 1.15) * Math.min(1.0, state.flareAge * 5.0)
      : 0.0;
    state.exposureBoost = 1.0 + flareBoost;
  },

  bindUniforms({ gl, uniforms, state, pal, rtW, rtH, assets }) {
    if (assets && assets.turb3D) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, assets.turb3D);
      gl.uniform1i(uniforms.uTurb3D, 0);
    }
    gl.uniformMatrix3fv(uniforms.uDiskMat, false, _diskMat);
    gl.uniform1f(uniforms.uGravity, state.gravity != null ? state.gravity : 1.0);
    gl.uniform1f(uniforms.uSpin, state.spin != null ? state.spin : 0.72);
    gl.uniform1f(uniforms.uTurbulence, state.turbulence != null ? state.turbulence : 1.0);
    gl.uniform1f(uniforms.uDiskPhase, state.diskPhase || 0.0);
    gl.uniform1f(uniforms.uDiskBright, state.diskBrightness != null ? state.diskBrightness : 1.0);
    gl.uniform1f(uniforms.uDiskScale, state.diskScale != null ? state.diskScale : 1.0);
    gl.uniform1f(uniforms.uNebulaDens, state.nebulaDensity != null ? state.nebulaDensity : 1.0);
    gl.uniform1f(uniforms.uDiskOn, state.diskOn ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uStarsOn, state.starsOn ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uCosmosOn, state.cosmosOn !== false ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uDopplerOn, state.dopplerOn ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uDebrisOn, state.debrisOn ? 1.0 : 0.0);
    gl.uniform1f(uniforms.uFlareAge, state.flareAge != null ? state.flareAge : 99.0);
    gl.uniform1f(uniforms.uWaveAge, state.waveAge != null ? state.waveAge : 99.0);

    // Gracefully scale geodesic budget across pixel counts while guaranteeing full expanse & edge-on traversal
    const px = rtW * rtH;
    const maxSteps = px < 650000 ? 108 : px > 2200000 ? 118 : 128;
    gl.uniform1i(uniforms.uMaxSteps, maxSteps);

    gl.uniform3fv(uniforms.uDiskHot, pal.diskHot);
    gl.uniform3fv(uniforms.uDiskMid, pal.diskMid);
    gl.uniform3fv(uniforms.uDiskCool, pal.diskCool);
    gl.uniform3fv(uniforms.uDopplerHi, pal.dopplerHi);
    gl.uniform3fv(uniforms.uDopplerLo, pal.dopplerLo);
    gl.uniform3fv(uniforms.uNebulaA, pal.nebulaA);
    gl.uniform3fv(uniforms.uNebulaB, pal.nebulaB);
    gl.uniform3fv(uniforms.uVoidCol, pal.voidCol);
    gl.uniform3fv(uniforms.uLandmarkTint, pal.landmarkTint || pal.dopplerHi);
  },

  onEvent(id, { state, hud }) {
    if (id === 'flare') {
      state.flareAge = 0.0;
      const [line, sub] = EH_FLARE_CAPTIONS[_ehFlareCapIdx++ % EH_FLARE_CAPTIONS.length];
      HDEngine.setCaption(line, sub, 4200);
      hud.toast('Relativistic flare burst', 1300);
    } else if (id === 'pulse') {
      state.waveAge = 0.0;
      const [line, sub] = EH_WAVE_CAPTIONS[_ehWaveCapIdx++ % EH_WAVE_CAPTIONS.length];
      HDEngine.setCaption(line, sub, 4200);
      hud.toast('Gravitational wave pulse', 1300);
    }
  }
});
