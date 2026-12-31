/* HDEngine Core Runtime — manages both 'single-pass' and 'deferred' worlds
 * through one shared filmic post stack (optional GTAO -> TAA -> DOF -> Bloom -> ACES).
 */
const HALTON_2 = [0.5, 0.25, 0.75, 0.125, 0.625, 0.375, 0.875, 0.0625];
const HALTON_3 = [0.33333, 0.66667, 0.11111, 0.44444, 0.77778, 0.22222, 0.55556, 0.88889];

_hdInternal.bootFn = function bootHDEngine() {
  const manifest = _hdInternal.manifest;
  const shaders = _hdInternal.shaders || {};
  const sceneHooks = _hdInternal.sceneHooks || {};
  if (!manifest) throw new Error('No world manifest registered with HDEngine.registerManifest().');

  const canvas = document.getElementById('glCanvas');
  const statusEl = document.getElementById('bootStatus');
  const bootFillEl = document.getElementById('bootFill');
  const bootPctEl = document.getElementById('bootPct');
  const _embedParams = _hdParseEmbedParams();
  if (_embedParams.embed) document.body.classList.add('is-embed');
  const _bootT0 = performance.now();
  const reportBoot = (pct, label) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (statusEl) statusEl.textContent = label;
    if (bootFillEl) bootFillEl.style.width = `${clamped}%`;
    if (bootPctEl) bootPctEl.textContent = `${clamped}%`;
    _hdEmit('bootProgress', { pct: clamped, label, elapsedMs: Math.round(performance.now() - _bootT0) });
  };
  const failBoot = (err) => {
    console.error('[HDEngine] Boot failed:', err);
    const ov = document.getElementById('bootOverlay');
    if (ov) ov.classList.add('done');
    const fb = document.getElementById('fallback');
    const ft = document.getElementById('fallbackTitle');
    const fm = document.getElementById('fallbackMsg');
    if (ft) ft.textContent = 'WEBGL INITIALIZATION ERROR';
    if (fm) fm.textContent = String(err && err.message ? err.message : err);
    if (fb) fb.classList.add('show');
  };

  const glRig = hdCreateGL(canvas, { preserveDrawingBuffer: false });
  if (!glRig) {
    document.getElementById('fallback').classList.add('show');
    return;
  }
  const { gl } = glRig;
  const perf = window._hdPerf = {
    worldId: __HD_WORLD_ID__,
    tStart: performance.now(),
    tCompileMs: 0,
    tBakeMs: 0,
    tBootMs: 0,
    perShaderMs: {}
  };

  const scalerOpts = Object.assign({ maxAutoPixels: 2_600_000, bootMaxPixels: 1_050_000 }, manifest.scaler || {});
  if (_embedParams.embed) {
    scalerOpts.maxAutoPixels = Math.min(scalerOpts.maxAutoPixels || 2_600_000, _embedParams.preview ? 900_000 : 1_300_000);
    scalerOpts.bootMaxPixels = Math.min(scalerOpts.maxAutoPixels, 680_000);
  }
  if (_embedParams.scale != null) scalerOpts.scaleMultiplier = _embedParams.scale;
  const scaler = hdCreateScaler(scalerOpts);
  const audioRig = hdCreateAudioRig();
  if (_hdInternal.audioFactory) audioRig.setVoiceFactory(_hdInternal.audioFactory);
  const camRig = hdCreateCameraRig(manifest);
  const cam = camRig.cam;

  const opticsCfg = Object.assign({
    farDepth: 220.0,
    anamorphicStreak: 0.35,
    anamorphicSpread: 0.35,
    streakTint: [0.88, 0.94, 1.0],
    dofSqueezeX: 0.72,
    ca: 0.0038,
    vignette: 0.38,
    halation: 0.55,
    flareStrength: 0.45,
    flareTint: [0.55, 0.78, 1.0],
    bloomThreshold: 0.85,
    bloomWeight: 0.85
  }, manifest.optics || {});

  const features = Object.assign({
    renderMode: 'single-pass', // 'single-pass' | 'deferred'
    gtao: false,
    gtaoMaxDist: 110.0,
    gtaoRadius: 1.65,
    gtaoStrength: 0.24
  }, manifest.features || {});

  const state = Object.assign({
    paused: false,
    suspended: false,
    dirtyFrames: 2,
    motionOn: true,
    tour: false,
    tourTimer: 0,
    presetIndex: 0,
    paletteIndex: 0,
    prevPaletteBeforeCompare: 0,
    opticsOn: true,
    filmGrain: true,
    moveSpeed: 1.0,
    timeScale: 1.0,
    exposure: manifest.defaults && manifest.defaults.exposure != null ? manifest.defaults.exposure : 1.0,
    bloom: manifest.defaults && manifest.defaults.bloom != null ? manifest.defaults.bloom : 0.55,
    dofStrength: manifest.defaults && manifest.defaults.dofStrength != null ? manifest.defaults.dofStrength : 0.45,
    motionBlur: manifest.defaults && manifest.defaults.motionBlur != null ? manifest.defaults.motionBlur : 0.14,
    rollOffset: 0,
    exposureBoost: 1.0,
    simTime: 0,
    resetHistory: true,
    hudHidden: false,
    capturePending: false,
    frameCount: 0,
    fpsFrames: 0,
    fpsAccum: 0,
    fpsDisplay: 0
  }, manifest.initialState || {});

  // Ensure every toggle/slider stateKey exists
  for (const t of (manifest.toggles || [])) {
    if (state[t.stateKey] === undefined) state[t.stateKey] = t.default !== false;
  }
  for (const s of (manifest.sliders || [])) {
    if (state[s.stateKey] === undefined) state[s.stateKey] = s.default != null ? s.default : 1.0;
  }

  let progs = null;
  let fboSceneMRT = null, fboAccumA = null, fboAccumB = null, fboDof = null, fboAO = null, fboAOBlur = null;
  let bloomDown = [], bloomUp = [];
  let accumToggle = false;
  let rtW = 0, rtH = 0;
  let lastNow = performance.now();
  let lastRenderTime = 0;
  let worldAssets = null;
  let rafId = 0;
  let disposed = false;

  function markDirty(n = 2) {
    if (state.dirtyFrames < n) state.dirtyFrames = n;
  }

  function updateHubLinks(pal) {
    const hash = pal && pal.id
      ? `#world=${encodeURIComponent(__HD_WORLD_ID__)}&palette=${encodeURIComponent(pal.id)}`
      : `#world=${encodeURIComponent(__HD_WORLD_ID__)}`;
    const targetHref = `../index.html${hash}`;
    const btnHub = document.getElementById('btnHub');
    const wsHub = document.getElementById('wsHubLink');
    if (btnHub) btnHub.href = targetHref;
    if (wsHub) wsHub.href = targetHref;
  }

  function startLoop() {
    if (disposed || rafId) return;
    lastNow = performance.now();
    rafId = requestAnimationFrame(renderFrame);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function disposeEngine() {
    if (disposed) return true;
    disposed = true;
    stopLoop();
    audioRig.handleVisibility(true);
    destroyRTs();
    if (sceneHooks.onDispose) {
      try { sceneHooks.onDispose(glRig, worldAssets); } catch (_) {}
    }
    if (progs) {
      Object.values(progs).forEach((p) => { try { if (p && p.program) gl.deleteProgram(p.program); } catch (_) {} });
      progs = null;
    }
    glRig.disposeContext();
    return true;
  }

  function destroyRTs() {
    [fboSceneMRT, fboAccumA, fboAccumB, fboDof, fboAO, fboAOBlur, ...bloomDown, ...bloomUp]
      .forEach((rt) => glRig.destroyRT(rt));
    fboSceneMRT = fboAccumA = fboAccumB = fboDof = fboAO = fboAOBlur = null;
    bloomDown = []; bloomUp = [];
    if (sceneHooks.onDestroyRTs) sceneHooks.onDestroyRTs(glRig);
  }

  function rebuildRTs(w, h) {
    w = Math.max(160, Math.floor(w));
    h = Math.max(100, Math.floor(h));
    if (w === rtW && h === rtH && fboAccumA) return;
    destroyRTs();

    if (glRig.useHDR) {
      const test = glRig.createRT(w, h, true);
      if (test) glRig.destroyRT(test);
      else {
        glRig.useHDR = false;
        console.warn('[HDEngine] RGBA16F unavailable; falling back to RGBA8.');
      }
    }

    if (features.renderMode === 'single-pass') {
      const depthFmt = glRig.extColorFloat ? 'RGBA32F' : (glRig.useHDR ? 'RGBA16F' : 'RGBA8');
      const colorFmt = glRig.useHDR ? 'RGBA16F' : 'RGBA8';
      fboSceneMRT = glRig.createMRT(w, h, [
        { fmt: colorFmt, nearest: true },
        { fmt: depthFmt, nearest: true }
      ]);
      if (!fboSceneMRT) throw new Error('WebGL 2 MRT scene framebuffer incomplete.');
    }

    fboAccumA = glRig.createRT(w, h, glRig.useHDR);
    fboAccumB = glRig.createRT(w, h, glRig.useHDR);
    fboDof    = glRig.createRT(w, h, glRig.useHDR);
    if (features.gtao) {
      fboAO     = glRig.createRT(Math.max(80, w >> 1), Math.max(50, h >> 1), false);
      fboAOBlur = glRig.createRT(Math.max(80, w >> 1), Math.max(50, h >> 1), false);
    }

    let bw = Math.max(2, w >> 1), bh = Math.max(2, h >> 1);
    for (let i = 0; i < 4; i++) {
      bloomDown.push(glRig.createRT(bw, bh, glRig.useHDR));
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
    }
    for (let i = 0; i < 3; i++) {
      bloomUp.push(glRig.createRT(bloomDown[2 - i].w, bloomDown[2 - i].h, glRig.useHDR));
    }

    rtW = w; rtH = h;
    glRig.rtW = w; glRig.rtH = h;
    if (sceneHooks.onResize) sceneHooks.onResize(glRig, w, h);
    state.resetHistory = true;
    hud.updatePerfReadout(glRig);
  }

  function ensureCanvasSize() {
    const sz = scaler.getSize(canvas);
    if (canvas.width !== sz.w || canvas.height !== sz.h) {
      canvas.width = sz.w;
      canvas.height = sz.h;
    }
    rebuildRTs(sz.w, sz.h);
  }

  function applyPalette(idx, silent = false) {
    const n = manifest.palettes.length;
    state.paletteIndex = ((idx % n) + n) % n;
    hud.syncPaletteUI();
    state.resetHistory = true;
    markDirty(3);
    const pal = manifest.palettes[state.paletteIndex];
    updateHubLinks(pal);
    if (!silent && !_embedParams.embed) {
      hud.toast(pal.label || pal.name, 1200);
    }
    _hdEmit('palette', { index: state.paletteIndex, id: pal.id, palette: pal });
  }

  function selectPreset(idx, silent = false) {
    const n = manifest.presets.length;
    state.presetIndex = ((idx % n) + n) % n;
    camRig.resetOffsets();
    hud.syncPresetUI();
    markDirty(4);
    if (!silent) hud.toast(`${manifest.presets[state.presetIndex].idx || (state.presetIndex + 1)} · ${manifest.presets[state.presetIndex].name}`, 1200);
    _hdEmit('preset', { index: state.presetIndex, key: manifest.presets[state.presetIndex].key, preset: manifest.presets[state.presetIndex] });
  }

  function toggleCompare() {
    const altIdx = manifest.comparePaletteIndex != null ? manifest.comparePaletteIndex : 1;
    if (state.paletteIndex === altIdx) applyPalette(state.prevPaletteBeforeCompare, true);
    else {
      state.prevPaletteBeforeCompare = state.paletteIndex;
      applyPalette(altIdx, true);
    }
    hud.toast(manifest.palettes[state.paletteIndex].label || manifest.palettes[state.paletteIndex].name, 1300);
  }

  function triggerEvent(id, opts) {
    const evList = manifest.events || [];
    const ev = id ? evList.find((e) => e.id === id) : evList[0];
    const resolvedId = ev ? ev.id : (id || 'default');
    const noCaption = Boolean(opts && opts.noCaption);
    const silent = Boolean(opts && opts.silent);
    const btn = document.getElementById('btnEvent');
    if (btn && (!ev || ev === evList[0])) {
      btn.classList.add('event-active');
      setTimeout(() => btn.classList.remove('event-active'), 1800);
    }
    const prevSuppress = _hdSuppressCaption;
    if (noCaption) _hdSuppressCaption = true;
    const origToast = hud.toast;
    if (silent || noCaption) hud.toast = () => {};
    try {
      if (sceneHooks.onEvent) sceneHooks.onEvent(resolvedId, { state, cam, hud, audioRig });
    } finally {
      _hdSuppressCaption = prevSuppress;
      hud.toast = origToast;
    }
    markDirty(3);
    audioRig.triggerEvent(resolvedId, { state, palette: manifest.palettes[state.paletteIndex] });
    _hdEmit('event', { id: resolvedId });
  }

  function toggleHUD(force, silent = false) {
    state.hudHidden = typeof force === 'boolean' ? force : !state.hudHidden;
    document.getElementById('hud').classList.toggle('hidden', state.hudHidden);
    if (state.hudHidden) hud.closeAllDrawers();
    const hint = document.getElementById('restoreHint');
    if (hint) {
      if (state.hudHidden && !silent && !_embedParams.embed) {
        hint.classList.add('show');
        setTimeout(() => hint.classList.remove('show'), 2600);
      } else {
        hint.classList.remove('show');
      }
    }
    _hdEmit('hud', { hidden: state.hudHidden });
    return state.hudHidden;
  }

  function setAudioEnabled(on, silent = false) {
    const actual = audioRig.setEnabled(Boolean(on), manifest.audioReverb);
    hud.syncAudioUI(actual);
    if (!silent) hud.toast(actual ? 'Audio ON' : 'Audio OFF', 1100);
    _hdEmit('audio', { enabled: actual });
    return actual;
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  }

  const actions = {
    applyPalette,
    selectPreset,
    toggleCompare,
    triggerEvent,
    resetCamera: () => { camRig.resetOffsets(); markDirty(3); },
    resizeNow: () => { ensureCanvasSize(); markDirty(2); },
    togglePause: () => {
      state.paused = !state.paused;
      if (!state.paused) lastNow = performance.now();
      markDirty(2);
      hud.syncTransportUI();
      hud.toast(state.paused ? 'Paused' : 'Resumed', 900);
    },
    toggleTour: () => {
      state.tour = !state.tour;
      state.tourTimer = 0;
      markDirty(2);
      hud.syncTransportUI();
      hud.toast(state.tour ? 'Cinematic tour ON' : 'Cinematic tour OFF', 1200);
    },
    toggleMotion: () => {
      state.motionOn = !state.motionOn;
      markDirty(2);
      hud.syncTransportUI();
      hud.toast(state.motionOn ? 'Motion ON' : 'Motion paused', 1100);
    },
    toggleAudio: () => setAudioEnabled(!audioRig.enabled, false),
    requestSnapshot: () => { state.capturePending = true; markDirty(2); },
    toggleFullscreen,
    toggleHUD,
    onParamChange: (k, v) => { markDirty(2); _hdEmit('param', { key: k, value: v }); }
  };

  // Expose thin public control API
  _signalApiHooks = {
    setParam: (k, v) => {
      if (!(k in state)) return false;
      state[k] = v;
      if (k === 'paused' && !v) lastNow = performance.now();
      if (k === 'suspended') {
        audioRig.handleVisibility(Boolean(v) || scaler.hidden);
        if (!v) { lastNow = performance.now(); state.resetHistory = true; markDirty(2); }
      } else {
        markDirty(2);
      }
      if (k === 'paused' || k === 'motionOn' || k === 'tour') hud.syncTransportUI();
      hud.syncSliders();
      hud.syncToggleButtons();
      _hdEmit('param', { key: k, value: v });
      return true;
    },
    trigger: (eventId, opts) => { triggerEvent(eventId, opts); return true; },
    setPalette: (idOrIdx, silent = false) => {
      const idx = typeof idOrIdx === 'number'
        ? idOrIdx
        : manifest.palettes.findIndex((p) => p.id === idOrIdx);
      if (idx < 0) return false;
      applyPalette(idx, silent);
      return true;
    },
    setPreset: (idxOrKey, silent = false) => {
      const idx = typeof idxOrKey === 'number'
        ? idxOrKey
        : manifest.presets.findIndex((p) => p.key === String(idxOrKey) || p.idx === String(idxOrKey));
      if (idx < 0) return false;
      selectPreset(idx, silent);
      return true;
    },
    setHudHidden: (hidden) => toggleHUD(Boolean(hidden), true),
    setAudio: (enabled) => setAudioEnabled(Boolean(enabled), true),
    dispose: disposeEngine,
    getState: () => ({
      worldId: __HD_WORLD_ID__,
      paused: state.paused,
      suspended: state.suspended,
      presetIndex: state.presetIndex,
      presetKey: manifest.presets[state.presetIndex] ? manifest.presets[state.presetIndex].key : null,
      presetName: manifest.presets[state.presetIndex] ? manifest.presets[state.presetIndex].name : null,
      paletteIndex: state.paletteIndex,
      paletteId: manifest.palettes[state.paletteIndex] ? manifest.palettes[state.paletteIndex].id : null,
      paletteName: manifest.palettes[state.paletteIndex] ? manifest.palettes[state.paletteIndex].name : null,
      opticsOn: state.opticsOn,
      filmGrain: state.filmGrain,
      motionOn: state.motionOn,
      tour: state.tour,
      hudHidden: state.hudHidden,
      audioEnabled: audioRig.enabled,
      exposure: state.exposure,
      bloom: state.bloom,
      dofStrength: state.dofStrength,
      motionBlur: state.motionBlur,
      timeScale: state.timeScale,
      moveSpeed: state.moveSpeed,
      resMode: scaler.resMode,
      rtW, rtH,
      useHDR: glRig.useHDR,
      fps: state.fpsDisplay
    })
  };

  const hud = hdCreateHUD(manifest, { state, scaler, actions });
  hud.build();

  // Apply embed query params immediately before boot frame 1
  if (_embedParams.hud === false) toggleHUD(true, true);
  if (_embedParams.audio === false) setAudioEnabled(false, true);
  if (_embedParams.embed && _embedParams.hud === null) {
    // Embed defaults to showing HUD only if hud=1 explicitly passed, otherwise keep clean
    toggleHUD(true, true);
  }

  // Pause rendering & suspend Web Audio cleanly when tab is hidden
  scaler.bindVisibility((hidden) => {
    audioRig.handleVisibility(hidden || state.suspended);
    if (!hidden && !state.suspended) {
      lastNow = performance.now();
      state.resetHistory = true;
      markDirty(2);
    }
    _hdEmit('visibility', { hidden });
  });

  // Navigation lifecycle & bfcache hygiene
  window.addEventListener('pagehide', (e) => {
    stopLoop();
    audioRig.handleVisibility(true);
    if (!e.persisted) disposeEngine();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && !disposed && progs) {
      state.resetHistory = true;
      markDirty(3);
      if (audioRig.enabled && !state.suspended && !scaler.hidden) audioRig.handleVisibility(false);
      startLoop();
    }
  });

  // Pointer & keyboard controls
  camRig.bindInput(canvas, {
    onDoubleClick: () => { if (state.hudHidden) toggleHUD(false); },
    onInteract: (closeMenu) => {
      markDirty(3);
      if (closeMenu) document.getElementById('presetWrap').classList.remove('open');
      if (state.tour) { state.tour = false; hud.syncTransportUI(); }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (e.target && e.target.tagName === 'INPUT') e.target.blur();
      hud.closeAllDrawers();
      return;
    }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
      const inClosedDrawer = e.target.closest('.drawer') && !e.target.closest('.drawer.open');
      const isRange = e.target.type === 'range';
      const isArrow = e.key.startsWith('Arrow');
      if (!inClosedDrawer && (!isRange || isArrow)) return;
      if (inClosedDrawer && typeof e.target.blur === 'function') e.target.blur();
    }
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); actions.togglePause(); }
    else if (k >= '1' && k <= '9') {
      const idx = Number(k) - 1;
      if (idx < manifest.presets.length) {
        state.tour = false; hud.syncTransportUI(); selectPreset(idx);
      }
    } else if (k === '0' && manifest.presets.length >= 10) {
      state.tour = false; hud.syncTransportUI(); selectPreset(9);
    } else if (k === 't') actions.toggleTour();
    else if (k === 'e') triggerEvent();
    else if (k === 'o') actions.toggleMotion();
    else if (k === 'k') toggleCompare();
    else if (k === 'r') { camRig.resetOffsets(); hud.toast('Camera reset', 1100); }
    else if (k === 'm') actions.toggleAudio();
    else if (k === 'p') actions.requestSnapshot();
    else if (k === 'f') toggleFullscreen();
    else if (k === 'h') toggleHUD();
    else if (k === '?') document.getElementById('btnHelp').click();
    else if (k === 'arrowleft')  { cam.targetUserYaw   += 0.06; markDirty(3); }
    else if (k === 'arrowright') { cam.targetUserYaw   -= 0.06; markDirty(3); }
    else if (k === 'arrowup')    { cam.targetUserPitch += 0.05; markDirty(3); }
    else if (k === 'arrowdown')  { cam.targetUserPitch -= 0.05; markDirty(3); }
    else {
      const ev = (manifest.events || []).find((item) => item.hotkey && item.hotkey.toLowerCase() === k);
      if (ev) triggerEvent(ev.id);
    }
  });
  window.addEventListener('resize', () => { if (progs) { ensureCanvasSize(); markDirty(2); } });

  function runAO(gBuf0Tex, gBuf1Tex) {
    const aoW = fboAO.w, aoH = fboAO.h;
    const uA = progs.ssao.uniforms;
    gl.useProgram(progs.ssao.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gBuf0Tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gBuf1Tex);
    gl.uniform1i(uA.uGBuf0, 0);
    gl.uniform1i(uA.uGBuf1, 1);
    gl.uniform2f(uA.uRes, rtW, rtH);
    gl.uniform3fv(uA.uCamPos, cam.pos);
    gl.uniformMatrix3fv(uA.uCamMat, false, cam.mat);
    gl.uniform1f(uA.uTanHalfFov, cam.tanHalfFov);
    gl.uniform1f(uA.uMaxDist, features.gtaoMaxDist);
    gl.uniform1f(uA.uWorldRadius, features.gtaoRadius);
    gl.uniform1f(uA.uStrength, features.gtaoStrength);
    glRig.drawPass(progs.ssao, fboAO.fb, aoW, aoH);

    const uB = progs.ssaoBlur.uniforms;
    gl.useProgram(progs.ssaoBlur.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboAO.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gBuf0Tex);
    gl.uniform1i(uB.uSrcAO, 0);
    gl.uniform1i(uB.uGBuf0, 1);
    gl.uniform2f(uB.uTexelAO, 1.0 / aoW, 1.0 / aoH);
    glRig.drawPass(progs.ssaoBlur, fboAOBlur.fb, aoW, aoH);
    return fboAOBlur.tex;
  }

  function renderFrame(now) {
    if (disposed) { rafId = 0; return; }
    rafId = requestAnimationFrame(renderFrame);
    if (scaler.hidden || state.suspended) return;

    const preset = manifest.presets[state.presetIndex];
    const pal = manifest.palettes[state.paletteIndex];

    // True GPU pause: when paused and camera easing settled with no dirty flags, emit 0 draw calls!
    if (state.paused && state.frameCount > 0 && !state.capturePending && state.dirtyFrames <= 0 && camRig.isSettled(preset)) {
      lastNow = now;
      return;
    }

    if (scaler.fpsCap > 0 && now - lastRenderTime < (1000.0 / scaler.fpsCap - 1.5)) return;

    const dtRaw = Math.min(0.1, Math.max(0.0, (now - lastNow) * 0.001));
    lastNow = now;
    lastRenderTime = now;

    if (state.paused && state.dirtyFrames > 0) state.dirtyFrames--;

    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth);
    const cssH = Math.max(1, rect.height || window.innerHeight);
    if (!state.paused && scaler.updateEma(dtRaw, cssW, cssH)) ensureCanvasSize();

    if (!state.paused) {
      state.fpsFrames++;
      state.fpsAccum += dtRaw;
      if (state.fpsAccum >= 0.45) {
        const fps = Math.round(state.fpsFrames / state.fpsAccum);
        state.fpsDisplay = fps;
        state.fpsFrames = 0; state.fpsAccum = 0;
        document.getElementById('fpsVal').textContent = `${fps} FPS`;
        document.getElementById('fpsDot').className = 'fps-dot' + (fps >= 45 ? '' : fps >= 26 ? ' warn' : ' low');
        hud.updatePerfReadout(glRig);
      }
    }

    const dtSim = state.paused ? 0.0 : dtRaw * state.timeScale;
    state.simTime += dtSim;

    if (state.tour && !state.paused) {
      state.tourTimer += dtRaw;
      if (state.tourTimer >= (manifest.tourIntervalSec || 12.0)) {
        state.tourTimer = 0;
        selectPreset(state.presetIndex + 1, false);
      }
    }

    camRig.step(dtRaw, dtSim, state, preset);
    hud.updateTelemetry(cam);

    if (sceneHooks.onTick) sceneHooks.onTick(dtRaw, dtSim, state, pal, cam);
    audioRig.update(dtRaw, state, pal);

    // Sub-pixel Halton jitter when TAA is active
    const jIdx = state.frameCount & 7;
    const jitX = state.opticsOn ? ((HALTON_2[jIdx] - 0.5) * 2.0 / Math.max(1, rtW)) : 0.0;
    const jitY = state.opticsOn ? ((HALTON_3[jIdx] - 0.5) * 2.0 / Math.max(1, rtH)) : 0.0;

    let colorTex = null, depthTex = null;
    if (features.renderMode === 'deferred' && typeof sceneHooks.renderDeferred === 'function') {
      const out = sceneHooks.renderDeferred({
        glRig, gl, progs, rtW, rtH, state, pal, cam, jitter: [jitX, jitY], assets: worldAssets, runAO
      });
      colorTex = out.colorTex;
      depthTex = out.depthTex;
    } else {
      const uS = progs.scene.uniforms;
      gl.useProgram(progs.scene.program);
      gl.uniform2f(uS.uRes, rtW, rtH);
      gl.uniform3fv(uS.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uS.uCamMat, false, cam.mat);
      gl.uniform1f(uS.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uS.uJitter, jitX, jitY);
      gl.uniform1f(uS.uTime, state.simTime);
      gl.uniform1f(uS.uFarDepth, opticsCfg.farDepth);
      gl.uniform1f(uS.uIsLDR, glRig.useHDR ? 0.0 : 1.0);
      if (sceneHooks.bindUniforms) {
        sceneHooks.bindUniforms({ gl, uniforms: uS, state, pal, cam, rtW, rtH, assets: worldAssets, resMode: scaler.resMode });
      }
      glRig.drawPass(progs.scene, fboSceneMRT.fb, rtW, rtH, 2);
      colorTex = fboSceneMRT.texes[0];
      depthTex = fboSceneMRT.texes[1];
    }

    const depthScale = glRig.useHDR ? 1.0 : opticsCfg.farDepth;

    // Pass 2: Reprojected YCoCg TAA
    const prevFbo = accumToggle ? fboAccumA : fboAccumB;
    const dstFbo  = accumToggle ? fboAccumB : fboAccumA;
    const uT = progs.temporal.uniforms;
    gl.useProgram(progs.temporal.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prevFbo.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.uniform1i(uT.uCurr, 0);
    gl.uniform1i(uT.uPrev, 1);
    gl.uniform1i(uT.uDepthTex, 2);
    gl.uniform2f(uT.uRes, rtW, rtH);
    gl.uniform3fv(uT.uCamPos, cam.pos);
    gl.uniformMatrix3fv(uT.uCamMat, false, cam.mat);
    gl.uniform1f(uT.uTanHalfFov, cam.tanHalfFov);
    gl.uniform2f(uT.uJitter, jitX, jitY);
    gl.uniform3fv(uT.uPrevCamPos, cam.prevPos);
    gl.uniformMatrix3fv(uT.uPrevCamMat, false, cam.prevMat);
    gl.uniform1f(uT.uPrevTanHalfFov, cam.prevTanHalfFov);
    gl.uniform1f(uT.uFarDepth, opticsCfg.farDepth);
    gl.uniform1f(uT.uDepthScale, depthScale);
    const velDamp = Math.max(0.08, 1.0 - Math.min(1.0, cam.camVel * 14.0));
    const effBlur = (cam.dragging ? state.motionBlur * 0.08 : state.motionBlur) * velDamp;
    gl.uniform1f(uT.uBlend, state.paused ? 0.0 : effBlur);
    gl.uniform1f(uT.uReset, state.resetHistory ? 1.0 : 0.0);
    gl.uniform1f(uT.uOpticsOn, state.opticsOn ? 1.0 : 0.0);
    gl.uniform1f(uT.uWrapZ, cam.wrapZ);
    glRig.drawPass(progs.temporal, dstFbo.fb, rtW, rtH);
    accumToggle = !accumToggle;
    state.resetHistory = false;
    camRig.commitHistory();

    // Pass 2B: Auto-focus DOF
    const effDof = state.opticsOn ? state.dofStrength : 0.0;
    let finalSceneTex = dstFbo.tex;
    if (effDof >= 0.01) {
      const uD = progs.dof.uniforms;
      gl.useProgram(progs.dof.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dstFbo.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.uniform1i(uD.uSrc, 0);
      gl.uniform1i(uD.uDepthTex, 1);
      gl.uniform2f(uD.uRes, rtW, rtH);
      gl.uniform1f(uD.uFocusDist, cam.focusDist);
      gl.uniform1f(uD.uDofStrength, effDof);
      gl.uniform1f(uD.uPresetDofScale, cam.dofScale);
      gl.uniform1f(uD.uDepthScale, depthScale);
      gl.uniform1f(uD.uSqueezeX, opticsCfg.dofSqueezeX);
      glRig.drawPass(progs.dof, fboDof.fb, rtW, rtH);
      finalSceneTex = fboDof.tex;
    }

    // Pass 3: Bloom Down
    const uBD = progs.bloomDown.uniforms;
    gl.useProgram(progs.bloomDown.program);
    let srcTex = finalSceneTex, srcW = rtW, srcH = rtH;
    const flareTint = pal.flareTint || opticsCfg.streakTint;
    for (let i = 0; i < bloomDown.length; i++) {
      const rt = bloomDown[i];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(uBD.uTex, 0);
      gl.uniform2f(uBD.uTexel, 1.0 / srcW, 1.0 / srcH);
      gl.uniform1f(uBD.uThreshold, opticsCfg.bloomThreshold);
      gl.uniform1f(uBD.uAnamorphicStreak, state.opticsOn ? opticsCfg.anamorphicStreak : 0.0);
      gl.uniform3fv(uBD.uStreakTint, flareTint);
      gl.uniform1i(uBD.uFirst, i === 0 ? 1 : 0);
      glRig.drawPass(progs.bloomDown, rt.fb, rt.w, rt.h);
      srcTex = rt.tex; srcW = rt.w; srcH = rt.h;
    }

    // Pass 4: Bloom Up
    const uBU = progs.bloomUp.uniforms;
    gl.useProgram(progs.bloomUp.program);
    let lowRT = bloomDown[3];
    for (let i = 0; i < 3; i++) {
      const highRT = bloomDown[2 - i];
      const outRT = bloomUp[i];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lowRT.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, highRT.tex);
      gl.uniform1i(uBU.uLow, 0);
      gl.uniform1i(uBU.uHigh, 1);
      gl.uniform2f(uBU.uTexel, 1.0 / lowRT.w, 1.0 / lowRT.h);
      gl.uniform1f(uBU.uWeight, opticsCfg.bloomWeight);
      gl.uniform1f(uBU.uAnamorphicSpread, state.opticsOn ? opticsCfg.anamorphicSpread : 0.0);
      glRig.drawPass(progs.bloomUp, outRT.fb, outRT.w, outRT.h);
      lowRT = outRT;
    }

    // Pass 5: ACES Filmic Composite
    const uC = progs.composite.uniforms;
    gl.useProgram(progs.composite.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, finalSceneTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lowRT.tex);
    gl.uniform1i(uC.uScene, 0);
    gl.uniform1i(uC.uBloom, 1);
    gl.uniform1f(uC.uExposure, state.exposure);
    gl.uniform1f(uC.uBloomStrength, state.bloom * 0.30);
    gl.uniform1f(uC.uIsLDR, glRig.useHDR ? 0.0 : 1.0);
    gl.uniform1f(uC.uTime, state.simTime);
    gl.uniform1f(uC.uFilmGrain, state.filmGrain ? 1.0 : 0.0);
    gl.uniform1f(uC.uOpticsOn, state.opticsOn ? 1.0 : 0.0);
    gl.uniform1f(uC.uCA, opticsCfg.ca);
    gl.uniform1f(uC.uVignette, opticsCfg.vignette);
    gl.uniform1f(uC.uHalation, opticsCfg.halation);
    gl.uniform1f(uC.uFlareStrength, opticsCfg.flareStrength);
    gl.uniform3fv(uC.uFlareTint, pal.flareTint || opticsCfg.flareTint);
    gl.uniform1f(uC.uExposureBoost, state.exposureBoost || 1.0);
    glRig.drawPass(progs.composite, null, canvas.width, canvas.height);

    if (state.capturePending) {
      state.capturePending = false;
      try {
        const a = document.createElement('a');
        a.download = `${__HD_WORLD_ID__}-${manifest.presets[state.presetIndex].idx || (state.presetIndex + 1)}-${Date.now()}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
        hud.toast('Saved PNG snapshot', 1400);
      } catch (err) {
        hud.toast('Snapshot failed', 1400);
      }
    }

    state.frameCount++;
    if (state.frameCount === 1) {
      reportBoot(100, 'Ready');
      const ov = document.getElementById('bootOverlay');
      if (ov) ov.classList.add('done');
      perf.tBootMs = Math.round(performance.now() - perf.tStart);
      hud.updatePerfReadout(glRig);
      _hdEmit('ready', { tBootMs: perf.tBootMs, useHDR: glRig.useHDR, rtW, rtH });
    }
  }

  // Assemble shader definitions (core post + world passes + optional GTAO)
  const defs = [];
  if (features.renderMode === 'single-pass') {
    if (!shaders.scene) { failBoot(new Error('World must register shaders.scene for single-pass mode.')); return; }
    defs.push({ key: 'scene', name: 'WORLD_SCENE_FS', src: shaders.scene });
  } else if (Array.isArray(shaders.passes)) {
    for (const p of shaders.passes) defs.push(p);
  }
  if (Array.isArray(shaders.bakePasses)) {
    for (const bp of shaders.bakePasses) defs.push(bp);
  }
  if (features.gtao) {
    defs.push({ key: 'ssao', name: 'HD_SSAO_FS', src: HD_SSAO_FS });
    defs.push({ key: 'ssaoBlur', name: 'HD_SSAO_BLUR_FS', src: HD_SSAO_BLUR_FS });
  }
  defs.push(
    { key: 'temporal',  name: 'HD_TEMPORAL_FS',   src: HD_TEMPORAL_FS },
    { key: 'dof',       name: 'HD_DOF_FS',        src: HD_DOF_FS },
    { key: 'bloomDown', name: 'HD_BLOOM_DOWN_FS', src: HD_BLOOM_DOWN_FS },
    { key: 'bloomUp',   name: 'HD_BLOOM_UP_FS',   src: HD_BLOOM_UP_FS },
    { key: 'composite', name: 'HD_COMPOSITE_FS',  src: HD_COMPOSITE_FS }
  );

  reportBoot(6, `Compiling ${defs.length} GPU shaders…`);
  requestAnimationFrame(() => {
    glRig.buildProgramsAsync(
      defs,
      (done, total, label) => {
        const pct = 8 + (done / Math.max(1, total)) * 68;
        reportBoot(pct, label);
      },
      (built) => {
        try {
          progs = built;
          if (sceneHooks.onBake) {
            reportBoot(80, 'Baking procedural PBR textures on GPU…');
            requestAnimationFrame(() => {
              try {
                const tBake = performance.now();
                worldAssets = sceneHooks.onBake(glRig, hud, built) || null;
                perf.tBakeMs = Math.round(performance.now() - tBake);
                if (Array.isArray(shaders.bakePasses)) {
                  for (const bp of shaders.bakePasses) {
                    if (built[bp.key] && built[bp.key].program) {
                      gl.deleteProgram(built[bp.key].program);
                      delete built[bp.key];
                    }
                  }
                }
                finishBoot();
              } catch (err) { failBoot(err); }
            });
          } else {
            finishBoot();
          }
        } catch (err) {
          failBoot(err);
        }
      },
      failBoot,
      perf
    );
  });

  function finishBoot() {
    reportBoot(94, 'Preparing first HDR frame…');
    let initPalIdx = 0;
    if (_embedParams.palette !== null) {
      const pIdx = typeof _embedParams.palette === 'number'
        ? _embedParams.palette
        : manifest.palettes.findIndex((p) => p.id === _embedParams.palette);
      if (pIdx >= 0 && pIdx < manifest.palettes.length) initPalIdx = pIdx;
    }
    if (_embedParams.preset !== null) {
      const prIdx = typeof _embedParams.preset === 'number'
        ? _embedParams.preset
        : manifest.presets.findIndex((p) => p.key === String(_embedParams.preset) || p.idx === String(_embedParams.preset));
      if (prIdx >= 0 && prIdx < manifest.presets.length) {
        state.presetIndex = prIdx;
        hud.syncPresetUI();
        camRig.snapToPreset(manifest.presets[prIdx]);
      }
    }
    applyPalette(initPalIdx, true);
    ensureCanvasSize();
    markDirty(3);
    startLoop();
  }
};
