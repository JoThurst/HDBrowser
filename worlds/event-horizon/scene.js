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

// GPU-baked periodic 3D MHD turbulence volume (64^3 RGBA8 rendered in 64 slices on GPU in < 6 ms!)
// Channels: R = macro clouds, G = ridged magnetic curl strands, B = micro MHD wisps, A = dust/stellar granulation
function _bakeMhdVolume3DGPU(gl, bakeProg) {
  const N = 64;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);

  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
  gl.viewport(0, 0, N, N);
  gl.useProgram(bakeProg.program);
  const uSliceZ = bakeProg.uniforms.uSliceZ;

  for (let z = 0; z < N; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z);
    gl.uniform1f(uSliceZ, (z + 0.5) / N);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);

  gl.bindTexture(gl.TEXTURE_3D, tex);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindTexture(gl.TEXTURE_3D, null);
  return tex;
}

HDEngine.registerScene({
  onBake(glRig, hud, built) {
    const turb3D = _bakeMhdVolume3DGPU(glRig.gl, built.bakeMhd);
    return { turb3D };
  },

  onDispose(glRig, assets) {
    if (assets && assets.turb3D) glRig.gl.deleteTexture(assets.turb3D);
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

  bindUniforms({ gl, uniforms, state, pal, rtW, rtH, assets, resMode }) {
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

    // Gracefully scale geodesic budget across quality modes & pixel counts while keeping Kerr shadow & photon ring razor crisp
    const px = rtW * rtH;
    let maxSteps = px < 520000 ? 86 : px < 950000 ? 100 : px > 2200000 ? 112 : 118;
    if (resMode === 'perf') maxSteps = Math.min(maxSteps, 84);
    else if (resMode === 'high') maxSteps = 128;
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
