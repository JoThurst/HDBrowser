(() => {
  'use strict';

  const catalog = window.__HD_CATALOG__ || { worlds: [], flagshipTotals: {} };
  const worlds = catalog.worlds || [];
  const flagships = worlds.filter((w) => w.tier === 'flagship').sort((a, b) => (a.order || 99) - (b.order || 99));
  const archives = worlds.filter((w) => w.tier !== 'flagship').sort((a, b) => (a.order || 99) - (b.order || 99));

  const $ = (id) => document.getElementById(id);
  const stageSection = $('stage');
  const stageWrap = $('stageWrap');
  const stageBgFallback = $('stageBgFallback');
  const visualLayers = [$('stageVisualA'), $('stageVisualB')];
  const stageVideo = $('stageVideo');
  const stageFrame = $('stageFrame');
  const liveDot = $('liveDot');
  const liveText = $('liveText');
  const heroEyebrow = $('heroEyebrow');
  const heroTitle = $('heroTitle');
  const heroSub = $('heroSub');
  const heroSpec = $('heroSpec');
  const heroLaunchBtn = $('heroLaunchBtn');
  const heroLaunchLbl = $('heroLaunchLbl');
  const heroLiveBtn = $('heroLiveBtn');
  const heroLiveLbl = $('heroLiveLbl');
  const heroStoryBtn = $('heroStoryBtn');
  const dirWorlds = $('dirWorlds');
  const dirPalettes = $('dirPalettes');
  const dirPresetLbl = $('dirPresetLbl');
  const dirLiveBtn = $('dirLiveBtn');
  const dirLiveLbl = $('dirLiveLbl');
  const dirEventBtn = $('dirEventBtn');
  const dirEventLbl = $('dirEventLbl');
  const dirCaptionBtn = $('dirCaptionBtn');
  const dirOrbitBtn = $('dirOrbitBtn');
  const dirHint = $('dirHint');
  const dirGazeBtn = $('dirGazeBtn');

  const prefersReducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const allowVideoMotion = !prefersReducedMotion && !saveData;

  function parseInitialHash() {
    const out = { worldId: null, paletteId: null, presetKey: null };
    try {
      const h = (window.location.hash || '').replace(/^#/, '');
      if (!h || !h.includes('world=')) return out;
      const q = new URLSearchParams(h);
      if (q.get('world')) out.worldId = q.get('world');
      if (q.get('palette')) out.paletteId = q.get('palette');
      if (q.get('preset')) out.presetKey = q.get('preset');
    } catch (_) {}
    return out;
  }

  const initHash = parseInitialHash();
  let activeWorld =
    flagships.find((w) => w.id === initHash.worldId) ||
    flagships.find((w) => w.id === catalog.defaultStageWorld) ||
    flagships[0];
  let activePaletteId = (activeWorld && initHash.paletteId && (activeWorld.palettes || []).some((p) => p.id === initHash.paletteId))
    ? initHash.paletteId
    : (activeWorld ? activeWorld.defaultPalette : null);
  let activePresetIdx = 0;
  if (activeWorld) {
    const presets = activeWorld.presets || [];
    const wantKey = initHash.presetKey || String(activeWorld.defaultPreset || '1');
    activePresetIdx = Math.max(0, presets.findIndex((p) => String(p.key) === String(wantKey)));
  }

  let visualIdx = 0;
  let visualReqSeq = 0;
  let videoTimer = null;
  let videoWorldId = null;
  let liveMode = false;
  let cmdSeq = 1;
  let stageReady = false;
  let stageInView = true;
  let captionShown = false;
  let eventCycle = 0;
  let fpsPollTimer = null;
  let loadTimeout = null;
  let loadTickTimer = null;
  let disposeTimer = null;
  let loadStartAt = 0;
  let toastTimer = null;
  const selectedCardPal = new Map();
  const prefetchedHtml = new Set();
  const preloadedImgs = new Set();

  const stageLoader = $('stageLoader');
  const slLabel = $('slLabel');
  const slPct = $('slPct');
  const slElapsed = $('slElapsed');
  const slFill = $('slFill');

  function fmtKB(bytes) {
    if (!bytes) return '—';
    return `${(bytes / 1024).toFixed(bytes >= 100 * 1024 ? 0 : 1)} KB`;
  }

  function showToast(msg, ms = 1800) {
    const el = $('hubToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  function setStageAccent(hex) {
    if (!hex) return;
    document.documentElement.style.setProperty('--stage-accent', hex);
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (m) {
      const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
      document.documentElement.style.setProperty('--stage-accent-soft', `rgba(${r},${g},${b},0.16)`);
    }
  }

  function heroPreviewUrl(world) {
    return `hub/previews/${world.id}/hero.webp`;
  }

  function palettePreviewUrl(world, palId) {
    if (!palId || palId === world.defaultPalette) return heroPreviewUrl(world);
    return `hub/previews/${world.id}/pal-${palId}.webp`;
  }

  function presetPreviewUrl(world, presetKey) {
    if (!presetKey || String(presetKey) === String(world.defaultPreset || '1')) return heroPreviewUrl(world);
    return `hub/previews/${world.id}/pre-${presetKey}.webp`;
  }

  function preloadImage(src) {
    if (!src || preloadedImgs.has(src)) return;
    preloadedImgs.add(src);
    const im = new Image();
    im.decoding = 'async';
    im.src = src;
    if (typeof im.decode === 'function') im.decode().catch(() => {});
  }

  function prefetchWorldHtml(href) {
    if (!href) return;
    const clean = href.split('#')[0].split('?')[0];
    if (!clean || prefetchedHtml.has(clean)) return;
    prefetchedHtml.add(clean);
    try {
      const lk = document.createElement('link');
      lk.rel = 'prefetch';
      lk.href = clean;
      document.head.appendChild(lk);
    } catch (_) {}
  }

  function syncUrlHash() {
    if (!activeWorld || !history.replaceState) return;
    const q = new URLSearchParams({ world: activeWorld.id });
    if (activePaletteId && activePaletteId !== activeWorld.defaultPalette) q.set('palette', activePaletteId);
    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx];
    if (pr && String(pr.key) !== String(activeWorld.defaultPreset || '1')) q.set('preset', String(pr.key));
    try {
      history.replaceState(null, '', `#${q.toString()}`);
    } catch (_) {}
  }

  function setLiveStatus(mode, text) {
    liveDot.className = 'live-dot' + (mode === 'ok' ? ' ok' : mode === 'motion' ? ' motion' : mode === 'off' ? ' off' : '');
    liveText.textContent = text;
  }

  function updateStageHint() {
    if (liveMode) {
      const orb = stageSection.classList.contains('orbiting');
      dirHint.innerHTML = orb
        ? 'Orbit active · drag/wheel controls 3D view · press <strong>Esc</strong> or click <strong>Unlock Scroll</strong>'
        : 'Live WebGL 2 active · click <strong>Orbit</strong> to drag/zoom 3D · <strong>Exit Live 3D</strong> to free GPU';
    } else {
      dirHint.innerHTML = allowVideoMotion
        ? 'Instant preview · zero WebGL load until you launch or enable <strong>Live 3D</strong>'
        : 'Instant preview · zero WebGL load until you launch';
    }
  }

  // Double-buffered instant crossfade visual stage (<16ms frame swap, zero flash!)
  function showVisual(url, altText, fallbackSwatch) {
    const req = ++visualReqSeq;
    if (stageBgFallback && fallbackSwatch) stageBgFallback.style.background = fallbackSwatch;

    const currentLayer = visualLayers[visualIdx];
    const nextIdx = 1 - visualIdx;
    const nextLayer = visualLayers[nextIdx];

    if (currentLayer.dataset.src === url && !currentLayer.classList.contains('has-error')) {
      currentLayer.classList.add('active');
      return;
    }

    const applySwap = (imgEl) => {
      if (req !== visualReqSeq) return;
      imgEl.classList.remove('has-error');
      imgEl.alt = altText || '';
      imgEl.dataset.src = url;
      imgEl.classList.add('active');
      currentLayer.classList.remove('active');
      visualIdx = nextIdx;
    };

    const probe = new Image();
    probe.decoding = 'async';
    probe.onload = () => {
      if (req !== visualReqSeq) return;
      nextLayer.src = url;
      if (typeof nextLayer.decode === 'function') {
        nextLayer.decode().then(() => applySwap(nextLayer)).catch(() => applySwap(nextLayer));
      } else {
        applySwap(nextLayer);
      }
    };
    probe.onerror = () => {
      if (req !== visualReqSeq) return;
      nextLayer.classList.add('has-error');
    };
    probe.src = url;
  }

  function stopVideo() {
    if (videoTimer) { clearTimeout(videoTimer); videoTimer = null; }
    stageVideo.classList.remove('ready');
    try { stageVideo.pause(); } catch (_) {}
  }

  function scheduleVideoForActiveWorld() {
    stopVideo();
    if (!allowVideoMotion || liveMode || !stageInView || document.hidden || !activeWorld) return;
    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx];
    const isDefaultState =
      activePaletteId === activeWorld.defaultPalette &&
      (!pr || String(pr.key) === String(activeWorld.defaultPreset || '1'));
    if (!isDefaultState) {
      setLiveStatus('ok', 'INSTANT');
      return;
    }

    const wId = activeWorld.id;
    videoTimer = setTimeout(() => {
      if (!allowVideoMotion || liveMode || !stageInView || document.hidden || !activeWorld || activeWorld.id !== wId) return;
      if (videoWorldId !== wId) {
        stageVideo.innerHTML = '';
        const srcWebm = document.createElement('source');
        srcWebm.src = `hub/previews/${wId}/loop.webm`;
        srcWebm.type = 'video/webm';
        const srcMp4 = document.createElement('source');
        srcMp4.src = `hub/previews/${wId}/loop.mp4`;
        srcMp4.type = 'video/mp4';
        stageVideo.appendChild(srcWebm);
        stageVideo.appendChild(srcMp4);
        stageVideo.load();
        videoWorldId = wId;
      }
      const playPromise = stageVideo.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    }, 320);
  }

  stageVideo.addEventListener('playing', () => {
    if (!liveMode && allowVideoMotion && activeWorld) {
      stageVideo.classList.add('ready');
      setLiveStatus('motion', 'MOTION · 0 GPU');
    }
  });

  // Live 3D opt-in controls
  function startStageLoader(worldTitle) {
    loadStartAt = performance.now();
    if (slLabel) slLabel.textContent = `Fetching ${worldTitle}…`;
    if (slPct) slPct.textContent = '2%';
    if (slElapsed) slElapsed.textContent = '0.0s';
    if (slFill) slFill.style.width = '2%';
    if (stageLoader) stageLoader.classList.add('show');
    if (loadTickTimer) clearInterval(loadTickTimer);
    loadTickTimer = setInterval(() => {
      if (stageReady || !liveMode) { clearInterval(loadTickTimer); loadTickTimer = null; return; }
      const sec = ((performance.now() - loadStartAt) / 1000).toFixed(1);
      if (slElapsed) slElapsed.textContent = `${sec}s`;
    }, 100);
  }

  function updateStageLoader(pct, label) {
    const c = Math.max(0, Math.min(100, Math.round(pct)));
    if (slFill) slFill.style.width = `${c}%`;
    if (slPct) slPct.textContent = `${c}%`;
    if (label && slLabel) slLabel.textContent = label;
    if (slElapsed) slElapsed.textContent = `${((performance.now() - loadStartAt) / 1000).toFixed(1)}s`;
    setLiveStatus('boot', `BOOTING ${c}%`);
  }

  function stopStageLoader() {
    if (loadTickTimer) { clearInterval(loadTickTimer); loadTickTimer = null; }
    if (slFill) slFill.style.width = '100%';
    if (slPct) slPct.textContent = '100%';
    if (stageLoader) stageLoader.classList.remove('show');
  }

  function sendCmd(action, payload = {}) {
    if (!stageFrame || !stageFrame.contentWindow) return;
    try {
      stageFrame.contentWindow.postMessage({
        ns: 'hdengine',
        type: 'cmd',
        id: cmdSeq++,
        action,
        payload
      }, '*');
    } catch (_) {}
  }

  function getPreviewScale() {
    const budget = window.innerWidth <= 760 ? 380_000 : 880_000;
    const area = Math.max(1, window.innerWidth * window.innerHeight);
    return Number(Math.max(0.45, Math.min(0.85, Math.sqrt(budget / area))).toFixed(2));
  }

  function setOrbitMode(on) {
    const active = Boolean(on) && liveMode;
    stageSection.classList.toggle('orbiting', active);
    if (dirOrbitBtn) {
      dirOrbitBtn.classList.toggle('active', active);
      dirOrbitBtn.textContent = active ? 'Unlock Scroll' : 'Orbit';
    }
    updateStageHint();
  }

  function disableLiveMode(silent) {
    if (!liveMode) return;
    liveMode = false;
    stageReady = false;
    if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
    if (fpsPollTimer) { clearInterval(fpsPollTimer); fpsPollTimer = null; }
    stopStageLoader();
    setOrbitMode(false);
    captionShown = false;
    dirCaptionBtn.classList.remove('active');

    // Ask embedded engine to release WebGL 2 context cleanly before unloading iframe
    sendCmd('dispose');
    stageFrame.classList.remove('ready');
    if (disposeTimer) clearTimeout(disposeTimer);
    disposeTimer = setTimeout(() => {
      disposeTimer = null;
      if (!liveMode) {
        try { stageFrame.contentWindow?.location.replace('about:blank'); } catch (_) {}
        stageFrame.removeAttribute('src');
      }
    }, 45);

    stageSection.classList.remove('is-live');
    dirLiveBtn.classList.remove('active');
    dirLiveLbl.textContent = 'Live 3D';
    heroLiveBtn.classList.remove('active');
    heroLiveLbl.textContent = 'Live 3D Preview';
    setLiveStatus('ok', 'INSTANT');
    updateStageHint();
    scheduleVideoForActiveWorld();
    if (!silent) showToast('Returned to instant preview (GPU freed)');
  }

  function enableLiveMode() {
    if (!activeWorld) return;
    if (disposeTimer) { clearTimeout(disposeTimer); disposeTimer = null; }
    stopVideo();
    liveMode = true;
    stageReady = false;
    captionShown = false;
    dirCaptionBtn.classList.remove('active');
    setOrbitMode(false);

    stageSection.classList.add('is-live');
    stageFrame.classList.remove('ready');
    $('stageFallback').classList.remove('show');
    dirLiveBtn.classList.add('active');
    dirLiveLbl.textContent = 'Exit Live 3D';
    heroLiveBtn.classList.add('active');
    heroLiveLbl.textContent = 'Exit Live 3D';
    setLiveStatus('boot', `LOADING ${(activeWorld.shortTitle || activeWorld.title).toUpperCase()}`);
    startStageLoader(activeWorld.shortTitle || activeWorld.title);
    updateStageHint();

    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx];
    const params = new URLSearchParams({
      embed: '1',
      preview: '1',
      hud: '0',
      audio: '0',
      scale: String(getPreviewScale())
    });
    if (activePaletteId) params.set('palette', activePaletteId);
    if (pr && pr.key) params.set('preset', String(pr.key));

    stageFrame.src = `${activeWorld.path}?${params.toString()}`;
    if (loadTimeout) clearTimeout(loadTimeout);
    loadTimeout = setTimeout(() => {
      if (liveMode && !stageReady) {
        if (slLabel) slLabel.textContent = 'Still compiling on GPU — or launch fullscreen';
        setLiveStatus('off', 'STILL COMPILING…');
      }
    }, 18000);
  }

  function updateHeroCopy() {
    if (!activeWorld) return;
    heroEyebrow.textContent = activeWorld.era || activeWorld.pipeline;
    heroTitle.textContent = activeWorld.title;
    heroSub.textContent = activeWorld.subtitle;
    const raw = fmtKB(activeWorld.stats && activeWorld.stats.rawBytes);
    const gz = fmtKB(activeWorld.stats && activeWorld.stats.gzipBytes);
    heroSpec.textContent = `${activeWorld.pipeline} · ${raw} raw / ${gz} gzip · ${activeWorld.presetCount || 0} views`;

    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx];
    const q = new URLSearchParams();
    if (activePaletteId) q.set('palette', activePaletteId);
    if (pr && String(pr.key) !== String(activeWorld.defaultPreset || '1')) q.set('preset', String(pr.key));
    const qs = q.toString();
    heroLaunchBtn.href = `${activeWorld.path}${qs ? `?${qs}` : ''}`;
    heroLaunchLbl.textContent = `Launch ${activeWorld.shortTitle || activeWorld.title}`;

    const pal = (activeWorld.palettes || []).find((p) => p.id === activePaletteId) || (activeWorld.palettes || [])[0];
    setStageAccent((pal && pal.accentCSS) || activeWorld.accentCSS);

    document.querySelectorAll('.world-card').forEach((c) => {
      c.classList.toggle('is-stage', c.dataset.worldId === activeWorld.id);
    });
  }

  function renderDirectorBar() {
    if (!activeWorld) return;
    dirWorlds.innerHTML = '';
    flagships.forEach((w, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dir-world-btn' + (w.id === activeWorld.id ? ' active' : '');
      const num = document.createElement('span');
      num.className = 'dir-num';
      num.textContent = String(idx + 1).padStart(2, '0');
      btn.appendChild(num);
      btn.appendChild(document.createTextNode(w.shortTitle || w.title));
      btn.addEventListener('pointerenter', () => {
        preloadImage(heroPreviewUrl(w));
        prefetchWorldHtml(w.path);
      });
      btn.addEventListener('click', () => selectStageWorld(w.id, w.defaultPalette));
      dirWorlds.appendChild(btn);
    });

    dirPalettes.innerHTML = '';
    const pals = activeWorld.palettes || [];
    const maxPals = window.innerWidth <= 760 ? Math.min(5, pals.length) : pals.length;
    pals.slice(0, maxPals).forEach((pal) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dir-pal-dot' + (pal.id === activePaletteId ? ' active' : '');
      b.style.background = pal.swatch;
      b.title = `Palette: ${pal.name}`;
      b.setAttribute('aria-label', `Switch palette to ${pal.name}`);
      b.addEventListener('pointerenter', () => preloadImage(palettePreviewUrl(activeWorld, pal.id)));
      b.addEventListener('click', () => {
        activePaletteId = pal.id;
        dirPalettes.querySelectorAll('.dir-pal-dot').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        updateHeroCopy();
        syncUrlHash();
        if (liveMode) {
          sendCmd('setPalette', { value: pal.id, silent: true });
        } else {
          showVisual(palettePreviewUrl(activeWorld, pal.id), `${activeWorld.title} — ${pal.name}`, pal.swatch);
          scheduleVideoForActiveWorld();
        }
      });
      dirPalettes.appendChild(b);
    });

    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx] || presets[0];
    if (pr) dirPresetLbl.textContent = `${pr.idx} · ${pr.name}`;

    const evs = activeWorld.events || [];
    const ev = evs[eventCycle % Math.max(1, evs.length)];
    dirEventLbl.textContent = ev ? ev.label : 'Event';
    dirEventBtn.style.display = evs.length ? '' : 'none';
  }

  function selectStageWorld(worldId, paletteOverride, presetKeyOverride) {
    const next = flagships.find((w) => w.id === worldId);
    if (!next) return;
    if (liveMode) disableLiveMode(true);

    activeWorld = next;
    activePaletteId = paletteOverride || next.defaultPalette || (next.palettes && next.palettes[0] && next.palettes[0].id);
    const presets = next.presets || [];
    const defKey = presetKeyOverride != null ? String(presetKeyOverride) : String(next.defaultPreset || '1');
    activePresetIdx = Math.max(0, presets.findIndex((p) => String(p.key) === defKey));
    eventCycle = 0;

    const pal = (next.palettes || []).find((p) => p.id === activePaletteId) || (next.palettes || [])[0];
    const pr = presets[activePresetIdx];
    const imgUrl = (pr && String(pr.key) !== String(next.defaultPreset || '1'))
      ? presetPreviewUrl(next, pr.key)
      : palettePreviewUrl(next, activePaletteId);

    updateHeroCopy();
    renderDirectorBar();
    showVisual(imgUrl, `${next.title} — ${next.subtitle}`, pal && pal.swatch);
    syncUrlHash();
    setLiveStatus('ok', 'INSTANT');
    updateStageHint();
    scheduleVideoForActiveWorld();
  }

  function stepPreset(delta) {
    if (!activeWorld) return;
    const presets = activeWorld.presets || [];
    if (!presets.length) return;
    activePresetIdx = (activePresetIdx + delta + presets.length) % presets.length;
    const pr = presets[activePresetIdx];
    dirPresetLbl.textContent = `${pr.idx} · ${pr.name}`;
    updateHeroCopy();
    syncUrlHash();
    if (liveMode) {
      sendCmd('setPreset', { value: pr.key, silent: true });
    } else {
      const pal = (activeWorld.palettes || []).find((p) => p.id === activePaletteId);
      const url = (String(pr.key) === String(activeWorld.defaultPreset || '1'))
        ? palettePreviewUrl(activeWorld, activePaletteId)
        : presetPreviewUrl(activeWorld, pr.key);
      showVisual(url, `${activeWorld.title} — ${pr.name}`, pal && pal.swatch);
      scheduleVideoForActiveWorld();
    }
  }

  function syncPauseState() {
    const off = document.hidden || !stageInView;
    if (liveMode && stageReady) {
      sendCmd('setParam', { key: 'suspended', value: off });
      if (off) setLiveStatus('boot', 'STAGE PAUSED');
      else sendCmd('getState');
    } else {
      if (off) stopVideo();
      else scheduleVideoForActiveWorld();
    }
  }

  window.addEventListener('message', (e) => {
    if (!liveMode) return;
    const msg = e && e.data;
    if (!msg || msg.ns !== 'hdengine') return;
    if (e.source !== stageFrame.contentWindow) return;

    if (msg.type === 'event' && msg.topic === 'bootProgress') {
      const p = msg.payload || {};
      updateStageLoader(p.pct != null ? p.pct : 0, p.label || 'Compiling GPU shaders…');
    } else if (msg.type === 'event' && msg.topic === 'ready') {
      stageReady = true;
      if (loadTimeout) { clearTimeout(loadTimeout); loadTimeout = null; }
      stopStageLoader();
      stageFrame.classList.add('ready');
      const hdr = msg.payload && msg.payload.useHDR ? 'HDR' : 'LDR';
      setLiveStatus('ok', `LIVE · ${hdr}`);
      syncPauseState();
      if (fpsPollTimer) clearInterval(fpsPollTimer);
      fpsPollTimer = setInterval(() => {
        if (liveMode && stageReady && stageInView && !document.hidden) sendCmd('getState');
      }, 1500);
    } else if (msg.type === 'reply' && msg.ok && msg.data && typeof msg.data.fps === 'number') {
      if (liveMode && stageInView && !document.hidden) {
        const mode = msg.data.useHDR ? 'HDR' : 'LDR';
        const fps = msg.data.fps > 0 ? `${msg.data.fps} FPS` : '-- FPS';
        setLiveStatus('ok', `LIVE · ${fps} · ${mode}`);
      }
    }
  });

  // Gentle mouse parallax on instant stage (GPU-composited translate3d, skipped on reduced-motion)
  if (!prefersReducedMotion) {
    let pxTgt = 0, pyTgt = 0, pxCur = 0, pyCur = 0, rafPar = 0;
    const tickPar = () => {
      pxCur += (pxTgt - pxCur) * 0.08;
      pyCur += (pyTgt - pyCur) * 0.08;
      stageSection.style.setProperty('--px', `${pxCur.toFixed(2)}px`);
      stageSection.style.setProperty('--py', `${pyCur.toFixed(2)}px`);
      if (Math.abs(pxTgt - pxCur) > 0.05 || Math.abs(pyTgt - pyCur) > 0.05) {
        rafPar = requestAnimationFrame(tickPar);
      } else {
        rafPar = 0;
      }
    };
    stageSection.addEventListener('pointermove', (e) => {
      if (liveMode || e.pointerType !== 'mouse') return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) - 0.5;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) - 0.5;
      pxTgt = -nx * 14;
      pyTgt = -ny * 10;
      if (!rafPar) rafPar = requestAnimationFrame(tickPar);
    }, { passive: true });
    stageSection.addEventListener('pointerleave', () => {
      pxTgt = 0; pyTgt = 0;
      if (!rafPar) rafPar = requestAnimationFrame(tickPar);
    }, { passive: true });
  }

  // Click empty stage area in Instant mode to launch right in
  stageWrap.addEventListener('click', (e) => {
    if (liveMode || e.target.closest('button, a')) return;
    if (heroLaunchBtn && heroLaunchBtn.href) {
      window.location.href = heroLaunchBtn.href;
    }
  });

  // Wire controls
  heroLaunchBtn.addEventListener('pointerenter', () => activeWorld && prefetchWorldHtml(activeWorld.path));
  heroLaunchBtn.addEventListener('focus', () => activeWorld && prefetchWorldHtml(activeWorld.path));

  const toggleLive = () => { if (liveMode) disableLiveMode(false); else enableLiveMode(); };
  dirLiveBtn.addEventListener('click', toggleLive);
  heroLiveBtn.addEventListener('click', toggleLive);

  $('dirPrevPreset').addEventListener('click', () => stepPreset(-1));
  $('dirNextPreset').addEventListener('click', () => stepPreset(1));

  dirEventBtn.addEventListener('click', () => {
    if (!liveMode || !activeWorld || !(activeWorld.events || []).length) return;
    const evs = activeWorld.events;
    const ev = evs[eventCycle % evs.length];
    eventCycle++;
    sendCmd('trigger', { eventId: ev.id, silent: true, noCaption: false });
    dirEventLbl.textContent = evs[eventCycle % evs.length].label;
    showToast(`Triggered: ${ev.label}`);
  });

  dirCaptionBtn.addEventListener('click', () => {
    if (!liveMode || !activeWorld) return;
    captionShown = !captionShown;
    dirCaptionBtn.classList.toggle('active', captionShown);
    if (captionShown && activeWorld.sampleCaption) {
      stageSection.classList.add('gazing');
      dirGazeBtn.classList.add('active');
      dirGazeBtn.textContent = 'UI';
      sendCmd('setCaption', {
        text: activeWorld.sampleCaption.text,
        sub: activeWorld.sampleCaption.sub,
        durationMs: 0
      });
      showToast('Caption pushed via HDEngine.setCaption()');
    } else {
      sendCmd('clearCaption');
      stageSection.classList.remove('gazing');
      dirGazeBtn.classList.remove('active');
      dirGazeBtn.textContent = 'Gaze';
    }
  });

  dirOrbitBtn.addEventListener('click', () => {
    if (!liveMode) return;
    const next = !stageSection.classList.contains('orbiting');
    setOrbitMode(next);
    showToast(next ? '3D orbit enabled — Esc to unlock scroll' : 'Page scrolling unlocked');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stageSection.classList.contains('orbiting')) {
      setOrbitMode(false);
      showToast('Page scrolling unlocked');
    }
  });

  dirGazeBtn.addEventListener('click', () => {
    const on = stageSection.classList.toggle('gazing');
    dirGazeBtn.classList.toggle('active', on);
    dirGazeBtn.textContent = on ? 'UI' : 'Gaze';
  });

  function renderFootprint() {
    const t = catalog.flagshipTotals || {};
    const strip = $('footprintStrip');
    strip.innerHTML = '';
    [
      { val: fmtKB(t.rawBytes), lbl: 'All 3 Raw' },
      { val: fmtKB(t.gzipBytes), lbl: 'All 3 Gzip' },
      { val: fmtKB(t.brotliBytes), lbl: 'All 3 Brotli' }
    ].forEach((item) => {
      const d = document.createElement('div');
      d.className = 'fp-item';
      const v = document.createElement('span'); v.className = 'fp-val'; v.textContent = item.val;
      const l = document.createElement('span'); l.className = 'fp-lbl'; l.textContent = item.lbl;
      d.appendChild(v); d.appendChild(l);
      strip.appendChild(d);
    });
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }
  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(okMsg); } catch (_) { showToast('Copy blocked'); }
    ta.remove();
  }

  function renderFlagships() {
    const grid = $('flagshipGrid');
    grid.innerHTML = '';
    flagships.forEach((w) => {
      const card = document.createElement('article');
      card.className = 'world-card' + (activeWorld && activeWorld.id === w.id ? ' is-stage' : '');
      card.dataset.worldId = w.id;

      // Real-engine 16:9 thumbnail linked directly to Launch
      const mediaLink = document.createElement('a');
      mediaLink.className = 'card-media';
      mediaLink.href = `${w.path}?palette=${encodeURIComponent(w.defaultPalette)}`;
      mediaLink.setAttribute('aria-label', `Launch ${w.title}`);
      mediaLink.addEventListener('pointerenter', () => prefetchWorldHtml(w.path));
      mediaLink.addEventListener('focus', () => prefetchWorldHtml(w.path));

      const thumb = document.createElement('img');
      thumb.src = heroPreviewUrl(w);
      thumb.alt = `${w.title} — ${w.subtitle}`;
      thumb.loading = 'lazy';
      thumb.decoding = 'async';
      thumb.onerror = () => { thumb.style.opacity = '0'; };

      const overlay = document.createElement('div');
      overlay.className = 'card-media-overlay';
      const pill = document.createElement('span');
      pill.className = 'card-launch-pill';
      pill.textContent = 'Enter World →';
      overlay.appendChild(pill);
      mediaLink.appendChild(thumb);
      mediaLink.appendChild(overlay);
      card.appendChild(mediaLink);

      const banner = document.createElement('div');
      banner.className = 'card-banner';
      const defPal = (w.palettes || []).find((p) => p.id === w.defaultPalette) || (w.palettes || [])[0];
      banner.style.background = (defPal && defPal.swatch) || w.accentCSS;
      card.appendChild(banner);

      const body = document.createElement('div');
      body.className = 'card-body';

      const top = document.createElement('div');
      top.className = 'card-top';
      const mw = document.createElement('div');
      mw.className = 'card-mark-wrap';
      const mk = document.createElement('div');
      mk.className = 'card-mark';
      mk.innerHTML = w.svgMark || '';
      const titles = document.createElement('div');
      const era = document.createElement('div'); era.className = 'card-era'; era.textContent = w.era || '';
      const tt = document.createElement('h3'); tt.className = 'card-title'; tt.textContent = w.title;
      const sub = document.createElement('div'); sub.className = 'card-sub'; sub.textContent = w.subtitle;
      titles.appendChild(era); titles.appendChild(tt); titles.appendChild(sub);
      mw.appendChild(mk); mw.appendChild(titles);

      const sz = document.createElement('div');
      sz.className = 'size-pill';
      sz.textContent = fmtKB(w.stats && w.stats.rawBytes);
      const gz = document.createElement('small'); gz.textContent = `${fmtKB(w.stats && w.stats.gzipBytes)} gz`;
      sz.appendChild(gz);
      top.appendChild(mw); top.appendChild(sz);
      body.appendChild(top);

      const pipe = document.createElement('div');
      pipe.className = 'pipeline-badge';
      pipe.textContent = w.pipeline;
      body.appendChild(pipe);

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = w.description;
      body.appendChild(desc);

      if (w.highlights && w.highlights.length) {
        const ul = document.createElement('ul');
        ul.className = 'card-highlights';
        w.highlights.forEach((h) => {
          const li = document.createElement('li'); li.textContent = h; ul.appendChild(li);
        });
        body.appendChild(ul);
      }

      const palRow = document.createElement('div');
      palRow.className = 'card-palettes';
      const launchLink = document.createElement('a');
      selectedCardPal.set(w.id, w.defaultPalette);
      (w.palettes || []).forEach((p) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'pal-chip' + (p.id === w.defaultPalette ? ' active' : '');
        dot.style.background = p.swatch;
        dot.title = `${p.name} (click to preview)`;
        dot.setAttribute('aria-label', `${w.title} palette ${p.name}`);
        dot.addEventListener('pointerenter', () => preloadImage(palettePreviewUrl(w, p.id)));
        dot.addEventListener('click', () => {
          selectedCardPal.set(w.id, p.id);
          palRow.querySelectorAll('.pal-chip').forEach((x) => x.classList.remove('active'));
          dot.classList.add('active');
          banner.style.background = p.swatch;
          const nextUrl = `${w.path}?palette=${encodeURIComponent(p.id)}`;
          launchLink.href = nextUrl;
          mediaLink.href = nextUrl;
          thumb.src = palettePreviewUrl(w, p.id);
          if (activeWorld && activeWorld.id === w.id) {
            activePaletteId = p.id;
            updateHeroCopy();
            renderDirectorBar();
            syncUrlHash();
            if (liveMode) sendCmd('setPalette', { value: p.id, silent: true });
            else {
              showVisual(palettePreviewUrl(w, p.id), `${w.title} — ${p.name}`, p.swatch);
              scheduleVideoForActiveWorld();
            }
          }
        });
        palRow.appendChild(dot);
      });
      body.appendChild(palRow);

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      launchLink.className = 'c-btn primary';
      launchLink.href = `${w.path}?palette=${encodeURIComponent(w.defaultPalette)}`;
      launchLink.innerHTML = '<span>Launch</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>';
      launchLink.addEventListener('pointerenter', () => prefetchWorldHtml(w.path));
      launchLink.addEventListener('focus', () => prefetchWorldHtml(w.path));

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'c-btn';
      previewBtn.textContent = 'Preview Stage';
      previewBtn.addEventListener('click', () => {
        const palId = selectedCardPal.get(w.id) || w.defaultPalette;
        selectStageWorld(w.id, palId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      const dlLink = document.createElement('a');
      dlLink.className = 'c-btn';
      dlLink.href = w.path;
      dlLink.download = w.downloadName || `${w.id}.html`;
      dlLink.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Download</span>';

      const embedBtn = document.createElement('button');
      embedBtn.type = 'button';
      embedBtn.className = 'c-btn';
      embedBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg><span>Copy Embed</span>';
      embedBtn.addEventListener('click', () => {
        const base = (catalog.pagesUrl || '').replace(/\/?$/, '/');
        const palId = selectedCardPal.get(w.id) || w.defaultPalette;
        const embedSrc = `${base}${w.path}?embed=1&hud=0&palette=${palId}`;
        const openTag = '<' + 'iframe';
        const closeTag = '</' + 'iframe>';
        const snippet = `${openTag} src="${embedSrc}" width="960" height="540" style="border:0;border-radius:12px" allow="fullscreen; autoplay" loading="lazy">${closeTag}`;
        copyText(snippet, `Copied ${w.shortTitle || w.title} embed snippet`);
      });

      actions.appendChild(launchLink);
      actions.appendChild(previewBtn);
      actions.appendChild(dlLink);
      actions.appendChild(embedBtn);
      body.appendChild(actions);

      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  function renderStoryCard() {
    const sm = catalog.storyMode || {};
    const card = $('storyCard');
    card.className = 'story-card' + (sm.enabled ? ' enabled' : '');
    if (sm.enabled && sm.href) {
      heroStoryBtn.style.display = 'inline-flex';
      heroStoryBtn.href = sm.href;
    }

    const left = document.createElement('div');
    const st = document.createElement('div');
    st.className = 'story-status' + (sm.enabled ? ' live' : '');
    st.textContent = sm.enabled ? 'PLAYABLE NOW · INTERACTIVE CHRONICLE' : 'NEXT CHAPTER · FEAT/STORY-MODE';
    const h2 = document.createElement('h2');
    h2.textContent = (sm.title || 'The Long Meridian').toUpperCase();
    const sub = document.createElement('div');
    sub.className = 'story-subtitle';
    sub.textContent = sm.subtitle || 'A Chronicle in Three Epochs';
    const p = document.createElement('p');
    p.className = 'story-desc';
    p.textContent = sm.description || '';

    const cta = document.createElement('div');
    cta.className = 'story-cta-row';
    if (sm.enabled) {
      const a = document.createElement('a');
      a.className = 'btn-primary';
      a.href = sm.href || 'story.html';
      a.innerHTML = '<span>Begin the Chronicle</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
      cta.appendChild(a);
    } else {
      const badge = document.createElement('span');
      badge.className = 'btn-ghost';
      badge.style.cursor = 'default';
      badge.textContent = 'Coming in Story Branch';
      cta.appendChild(badge);
    }
    const spanNote = document.createElement('span');
    spanNote.className = 'story-span-note';
    const storySize = sm.stats && sm.stats.exists ? ` · ${fmtKB(sm.stats.gzipBytes)} gz engine + prose` : '';
    spanNote.textContent = `${sm.span || '2049 CE → 412,000 AG'}${storySize}`;
    cta.appendChild(spanNote);

    left.appendChild(st); left.appendChild(h2); left.appendChild(sub); left.appendChild(p); left.appendChild(cta);

    const tl = document.createElement('div');
    tl.className = 'epoch-timeline';
    [
      { date: 'EPOCH I · 2049 CE', name: 'The Rain Meridian', world: 'Blade Runner 2049 · noir memory smuggling' },
      { date: 'EPOCH II · 10,191 AG', name: 'The Ochre Hegemony', world: 'Ochre Citadel · imperial calculus & desert storm' },
      { date: 'EPOCH III · 412,000 AG', name: 'The Horizon Vault', world: 'Event Horizon · deep-time Kerr singularity' }
    ].forEach((ep) => {
      const item = document.createElement('div');
      item.className = 'epoch-item';
      const d = document.createElement('div'); d.className = 'epoch-date'; d.textContent = ep.date;
      const n = document.createElement('div'); n.className = 'epoch-name'; n.textContent = ep.name;
      const w = document.createElement('div'); w.className = 'epoch-world'; w.textContent = ep.world;
      item.appendChild(d); item.appendChild(n); item.appendChild(w);
      tl.appendChild(item);
    });

    card.innerHTML = '';
    card.appendChild(left);
    card.appendChild(tl);
  }

  function renderArchive() {
    const grid = $('archiveGrid');
    grid.innerHTML = '';
    archives.forEach((w) => {
      const card = document.createElement('article');
      card.className = 'archive-card';

      const info = document.createElement('div');
      info.className = 'archive-info';
      const hd = document.createElement('div'); hd.className = 'archive-head';
      const iconWrap = document.createElement('span'); iconWrap.innerHTML = w.svgMark || '';
      const t = document.createElement('h3'); t.className = 'archive-title'; t.textContent = w.title;
      hd.appendChild(iconWrap); hd.appendChild(t);

      const d = document.createElement('p'); d.className = 'archive-desc'; d.textContent = w.description;
      const m = document.createElement('div'); m.className = 'archive-meta';
      m.textContent = `${w.era} · ${fmtKB(w.stats && w.stats.rawBytes)} raw / ${fmtKB(w.stats && w.stats.gzipBytes)} gz`;
      info.appendChild(hd); info.appendChild(d); info.appendChild(m);

      const acts = document.createElement('div');
      acts.className = 'archive-actions';
      const launch = document.createElement('a'); launch.className = 'c-btn primary'; launch.href = w.path; launch.textContent = 'Launch';
      launch.addEventListener('pointerenter', () => prefetchWorldHtml(w.path));
      const dl = document.createElement('a'); dl.className = 'c-btn'; dl.href = w.path; dl.download = w.downloadName || `${w.id}.html`; dl.textContent = 'Download';
      acts.appendChild(launch); acts.appendChild(dl);

      card.appendChild(info); card.appendChild(acts);
      grid.appendChild(card);
    });
  }

  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = $(btn.dataset.copyTarget);
      if (el) copyText(el.innerText.trim(), 'Snippet copied to clipboard');
    });
  });

  if (catalog.repoUrl) {
    $('navRepoLink').href = catalog.repoUrl;
    $('footerRepoLink').href = catalog.repoUrl;
  }
  $('footerStamp').textContent = catalog.builtAt ? `Catalog built ${catalog.builtAt}` : '';

  window.addEventListener('scroll', () => {
    $('siteNav').classList.toggle('scrolled', window.scrollY > 36);
  }, { passive: true });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        stageInView = en.isIntersecting && en.intersectionRatio > 0.08;
        syncPauseState();
      });
    }, { threshold: [0, 0.08, 0.25] });
    io.observe(stageSection);
  }
  document.addEventListener('visibilitychange', syncPauseState);
  window.addEventListener('resize', () => renderDirectorBar());

  // Cleanly handle returning to Hub from a world via browser Back/Forward hash changes
  window.addEventListener('hashchange', () => {
    const h = parseInitialHash();
    if (h.worldId && flagships.some((w) => w.id === h.worldId)) {
      selectStageWorld(h.worldId, h.paletteId || undefined, h.presetKey || undefined);
    }
  });

  // Cleanly tear down live embed if navigating away
  window.addEventListener('pagehide', () => {
    stopVideo();
    if (liveMode) sendCmd('dispose');
  });

  // Boot instant UI (<50ms, ZERO WebGL contexts created!)
  renderFootprint();
  renderFlagships();
  renderStoryCard();
  renderArchive();
  if (activeWorld) {
    const pr = (activeWorld.presets || [])[activePresetIdx];
    selectStageWorld(activeWorld.id, activePaletteId, pr && pr.key);
  }

  // Idle preload remaining hero WebPs + active world HTML for zero-latency switching & launch
  const idleWarm = () => {
    flagships.forEach((w) => preloadImage(heroPreviewUrl(w)));
    if (!saveData && activeWorld) prefetchWorldHtml(activeWorld.path);
  };
  if ('requestIdleCallback' in window) requestIdleCallback(idleWarm, { timeout: 1200 });
  else setTimeout(idleWarm, 600);
})();
