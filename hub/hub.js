(() => {
  'use strict';

  const catalog = window.__HD_CATALOG__ || { worlds: [], flagshipTotals: {} };
  const worlds = catalog.worlds || [];
  const flagships = worlds.filter((w) => w.tier === 'flagship').sort((a, b) => (a.order || 99) - (b.order || 99));
  const archives = worlds.filter((w) => w.tier !== 'flagship').sort((a, b) => (a.order || 99) - (b.order || 99));

  const $ = (id) => document.getElementById(id);
  const stageFrame = $('stageFrame');
  const stageSection = $('stage');
  const liveDot = $('liveDot');
  const liveText = $('liveText');
  const heroEyebrow = $('heroEyebrow');
  const heroTitle = $('heroTitle');
  const heroSub = $('heroSub');
  const heroSpec = $('heroSpec');
  const heroLaunchBtn = $('heroLaunchBtn');
  const heroStoryBtn = $('heroStoryBtn');
  const dirWorlds = $('dirWorlds');
  const dirPalettes = $('dirPalettes');
  const dirPresetLbl = $('dirPresetLbl');
  const dirEventBtn = $('dirEventBtn');
  const dirEventLbl = $('dirEventLbl');
  const dirCaptionBtn = $('dirCaptionBtn');
  const dirOrbitBtn = $('dirOrbitBtn');
  const dirHint = $('dirHint');
  const dirGazeBtn = $('dirGazeBtn');

  let activeWorld = flagships.find((w) => w.id === catalog.defaultStageWorld) || flagships[0];
  let activePaletteId = activeWorld ? activeWorld.defaultPalette : null;
  let activePresetIdx = 0;
  let cmdSeq = 1;
  let stageReady = false;
  let stageInView = true;
  let captionShown = false;
  let eventCycle = 0;
  let fpsPollTimer = null;
  let loadTimeout = null;
  let loadTickTimer = null;
  let loadStartAt = 0;
  let toastTimer = null;
  const selectedCardPal = new Map();

  const stageLoader = $('stageLoader');
  const slLabel = $('slLabel');
  const slPct = $('slPct');
  const slElapsed = $('slElapsed');
  const slFill = $('slFill');

  function startStageLoader(worldTitle) {
    loadStartAt = performance.now();
    if (slLabel) slLabel.textContent = `Fetching ${worldTitle}…`;
    if (slPct) slPct.textContent = '2%';
    if (slElapsed) slElapsed.textContent = '0.0s';
    if (slFill) slFill.style.width = '2%';
    if (stageLoader) stageLoader.classList.add('show');
    if (loadTickTimer) clearInterval(loadTickTimer);
    loadTickTimer = setInterval(() => {
      if (stageReady) { clearInterval(loadTickTimer); loadTickTimer = null; return; }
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

  function setLiveStatus(mode, text) {
    liveDot.className = 'live-dot' + (mode === 'ok' ? ' ok' : mode === 'off' ? ' off' : '');
    liveText.textContent = text;
  }

  function getPreviewScale() {
    const budget = window.innerWidth <= 760 ? 420_000 : 1_150_000;
    const area = Math.max(1, window.innerWidth * window.innerHeight);
    return Number(Math.max(0.45, Math.min(0.85, Math.sqrt(budget / area))).toFixed(2));
  }

  function setOrbitMode(on) {
    const active = Boolean(on);
    stageSection.classList.toggle('orbiting', active);
    if (dirOrbitBtn) {
      dirOrbitBtn.classList.toggle('active', active);
      dirOrbitBtn.textContent = active ? 'Unlock Scroll' : 'Orbit';
    }
    if (dirHint) {
      dirHint.innerHTML = active
        ? 'Orbit active &middot; drag/wheel controls 3D view &middot; press <strong>Esc</strong> or click <strong>Unlock Scroll</strong> to scroll page'
        : 'Scroll freely &middot; click <strong>Orbit</strong> to drag/zoom 3D view &middot; 1 active WebGL 2 context';
    }
  }

  function updateHeroCopy() {
    if (!activeWorld) return;
    heroEyebrow.textContent = activeWorld.era || activeWorld.pipeline;
    heroTitle.textContent = activeWorld.title;
    heroSub.textContent = activeWorld.subtitle;
    const raw = fmtKB(activeWorld.stats && activeWorld.stats.rawBytes);
    const gz = fmtKB(activeWorld.stats && activeWorld.stats.gzipBytes);
    heroSpec.textContent = `${activeWorld.pipeline} · ${raw} raw / ${gz} gzip · ${activeWorld.presetCount || 0} views`;
    const launchQuery = activePaletteId ? `?palette=${encodeURIComponent(activePaletteId)}` : '';
    heroLaunchBtn.href = `${activeWorld.path}${launchQuery}`;

    const pal = (activeWorld.palettes || []).find((p) => p.id === activePaletteId) || (activeWorld.palettes || [])[0];
    setStageAccent((pal && pal.accentCSS) || activeWorld.accentCSS);

    document.querySelectorAll('.world-card').forEach((c) => {
      c.classList.toggle('is-stage', c.dataset.worldId === activeWorld.id);
    });
  }

  function renderDirectorBar() {
    if (!activeWorld) return;
    // Worlds
    dirWorlds.innerHTML = '';
    flagships.forEach((w, idx) => {
      const btn = document.createElement('button');
      btn.className = 'dir-world-btn' + (w.id === activeWorld.id ? ' active' : '');
      const num = document.createElement('span');
      num.className = 'dir-num';
      num.textContent = String(idx + 1).padStart(2, '0');
      btn.appendChild(num);
      btn.appendChild(document.createTextNode(w.shortTitle || w.title));
      btn.addEventListener('click', () => loadStageWorld(w.id, w.defaultPalette));
      dirWorlds.appendChild(btn);
    });

    // Palettes (show up to 6 on mobile cleanly, all on desktop)
    dirPalettes.innerHTML = '';
    const pals = activeWorld.palettes || [];
    const maxPals = window.innerWidth <= 760 ? Math.min(5, pals.length) : pals.length;
    pals.slice(0, maxPals).forEach((pal) => {
      const b = document.createElement('button');
      b.className = 'dir-pal-dot' + (pal.id === activePaletteId ? ' active' : '');
      b.style.background = pal.swatch;
      b.title = `Palette: ${pal.name}`;
      b.setAttribute('aria-label', `Switch palette to ${pal.name}`);
      b.addEventListener('click', () => {
        activePaletteId = pal.id;
        sendCmd('setPalette', { value: pal.id, silent: true });
        dirPalettes.querySelectorAll('.dir-pal-dot').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        updateHeroCopy();
      });
      dirPalettes.appendChild(b);
    });

    // Preset label
    const presets = activeWorld.presets || [];
    const pr = presets[activePresetIdx] || presets[0];
    if (pr) dirPresetLbl.textContent = `${pr.idx} · ${pr.name}`;

    // Signature event label
    const evs = activeWorld.events || [];
    const ev = evs[eventCycle % Math.max(1, evs.length)];
    dirEventLbl.textContent = ev ? ev.label : 'Event';
    dirEventBtn.style.display = evs.length ? '' : 'none';
  }

  function loadStageWorld(worldId, paletteOverride) {
    const next = flagships.find((w) => w.id === worldId);
    if (!next) return;
    activeWorld = next;
    activePaletteId = paletteOverride || next.defaultPalette || (next.palettes && next.palettes[0] && next.palettes[0].id);
    const presets = next.presets || [];
    const defKey = String(next.defaultPreset || '1');
    activePresetIdx = Math.max(0, presets.findIndex((p) => p.key === defKey));
    captionShown = false;
    dirCaptionBtn.classList.remove('active');
    setOrbitMode(false);
    stageReady = false;

    stageFrame.classList.remove('ready');
    $('stageFallback').classList.remove('show');
    setLiveStatus('boot', `LOADING ${(next.shortTitle || next.title).toUpperCase()}`);
    startStageLoader(next.shortTitle || next.title);
    updateHeroCopy();
    renderDirectorBar();

    if (loadTimeout) clearTimeout(loadTimeout);
    const params = new URLSearchParams({
      embed: '1',
      hud: '0',
      audio: '0',
      scale: String(getPreviewScale())
    });
    if (activePaletteId) params.set('palette', activePaletteId);
    if (next.defaultPreset) params.set('preset', String(next.defaultPreset));

    // Cleanly reset frame src before loading next world so only 1 WebGL context exists
    stageFrame.src = 'about:blank';
    requestAnimationFrame(() => {
      stageFrame.src = `${next.path}?${params.toString()}`;
    });

    loadTimeout = setTimeout(() => {
      if (!stageReady) {
        if (slLabel) slLabel.textContent = 'Still compiling on GPU — you can also browse below';
        setLiveStatus('off', 'STILL COMPILING…');
      }
    }, 18000);
  }

  function syncPauseState() {
    if (!stageReady) return;
    const shouldPause = document.hidden || !stageInView;
    sendCmd('setParam', { key: 'paused', value: shouldPause });
    if (shouldPause) setLiveStatus('boot', 'STAGE PAUSED');
    else sendCmd('getState');
  }

  window.addEventListener('message', (e) => {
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
        if (stageReady && stageInView && !document.hidden) sendCmd('getState');
      }, 1500);
    } else if (msg.type === 'reply' && msg.ok && msg.data && typeof msg.data.fps === 'number') {
      if (stageInView && !document.hidden) {
        const mode = msg.data.useHDR ? 'HDR' : 'LDR';
        const fps = msg.data.fps > 0 ? `${msg.data.fps} FPS` : '-- FPS';
        setLiveStatus('ok', `LIVE · ${fps} · ${mode}`);
      }
    }
  });

  // Preset steppers
  function stepPreset(delta) {
    if (!activeWorld) return;
    const presets = activeWorld.presets || [];
    if (!presets.length) return;
    activePresetIdx = (activePresetIdx + delta + presets.length) % presets.length;
    const pr = presets[activePresetIdx];
    dirPresetLbl.textContent = `${pr.idx} · ${pr.name}`;
    sendCmd('setPreset', { value: pr.key, silent: true });
  }
  $('dirPrevPreset').addEventListener('click', () => stepPreset(-1));
  $('dirNextPreset').addEventListener('click', () => stepPreset(1));

  // Signature event trigger
  dirEventBtn.addEventListener('click', () => {
    if (!activeWorld || !(activeWorld.events || []).length) return;
    const evs = activeWorld.events;
    const ev = evs[eventCycle % evs.length];
    eventCycle++;
    sendCmd('trigger', { eventId: ev.id, silent: true, noCaption: false });
    const nextEv = evs[eventCycle % evs.length];
    dirEventLbl.textContent = nextEv.label;
    showToast(`Triggered: ${ev.label}`);
  });

  // Caption demo
  dirCaptionBtn.addEventListener('click', () => {
    if (!activeWorld) return;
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

  // Orbit / unlock scroll toggle (prevents iframe from hijacking page wheel scroll)
  if (dirOrbitBtn) {
    dirOrbitBtn.addEventListener('click', () => {
      const next = !stageSection.classList.contains('orbiting');
      setOrbitMode(next);
      showToast(next ? '3D orbit enabled — Esc to unlock scroll' : 'Page scrolling unlocked');
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stageSection.classList.contains('orbiting')) {
      setOrbitMode(false);
      showToast('Page scrolling unlocked');
    }
  });

  // Gaze mode (hide hero copy)
  dirGazeBtn.addEventListener('click', () => {
    const on = stageSection.classList.toggle('gazing');
    dirGazeBtn.classList.toggle('active', on);
    dirGazeBtn.textContent = on ? 'UI' : 'Gaze';
  });

  // Render footprint summary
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
      const v = document.createElement('span');
      v.className = 'fp-val';
      v.textContent = item.val;
      const l = document.createElement('span');
      l.className = 'fp-lbl';
      l.textContent = item.lbl;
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

  // Render flagship gallery cards
  function renderFlagships() {
    const grid = $('flagshipGrid');
    grid.innerHTML = '';
    flagships.forEach((w) => {
      const card = document.createElement('article');
      card.className = 'world-card' + (activeWorld && activeWorld.id === w.id ? ' is-stage' : '');
      card.dataset.worldId = w.id;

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
      const era = document.createElement('div');
      era.className = 'card-era';
      era.textContent = w.era || '';
      const tt = document.createElement('h3');
      tt.className = 'card-title';
      tt.textContent = w.title;
      const sub = document.createElement('div');
      sub.className = 'card-sub';
      sub.textContent = w.subtitle;
      titles.appendChild(era); titles.appendChild(tt); titles.appendChild(sub);
      mw.appendChild(mk); mw.appendChild(titles);

      const sz = document.createElement('div');
      sz.className = 'size-pill';
      sz.textContent = fmtKB(w.stats && w.stats.rawBytes);
      const gz = document.createElement('small');
      gz.textContent = `${fmtKB(w.stats && w.stats.gzipBytes)} gz`;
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
          const li = document.createElement('li');
          li.textContent = h;
          ul.appendChild(li);
        });
        body.appendChild(ul);
      }

      const palRow = document.createElement('div');
      palRow.className = 'card-palettes';
      const launchLink = document.createElement('a');
      selectedCardPal.set(w.id, w.defaultPalette);
      (w.palettes || []).forEach((p) => {
        const dot = document.createElement('button');
        dot.className = 'pal-chip' + (p.id === w.defaultPalette ? ' active' : '');
        dot.style.background = p.swatch;
        dot.title = `${p.name} (click to preview)`;
        dot.setAttribute('aria-label', `${w.title} palette ${p.name}`);
        dot.addEventListener('click', () => {
          selectedCardPal.set(w.id, p.id);
          palRow.querySelectorAll('.pal-chip').forEach((x) => x.classList.remove('active'));
          dot.classList.add('active');
          banner.style.background = p.swatch;
          launchLink.href = `${w.path}?palette=${encodeURIComponent(p.id)}`;
          if (activeWorld && activeWorld.id === w.id) {
            activePaletteId = p.id;
            sendCmd('setPalette', { value: p.id, silent: true });
            updateHeroCopy();
            renderDirectorBar();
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

      const previewBtn = document.createElement('button');
      previewBtn.className = 'c-btn';
      previewBtn.textContent = 'Preview Stage';
      previewBtn.addEventListener('click', () => {
        const palId = selectedCardPal.get(w.id) || w.defaultPalette;
        loadStageWorld(w.id, palId);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      const dlLink = document.createElement('a');
      dlLink.className = 'c-btn';
      dlLink.href = w.path;
      dlLink.download = w.downloadName || `${w.id}.html`;
      dlLink.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Download</span>';

      const embedBtn = document.createElement('button');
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

  // Render Story Mode banner (reacts automatically to catalog.storyMode.enabled!)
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
      const hd = document.createElement('div');
      hd.className = 'archive-head';
      const iconWrap = document.createElement('span');
      iconWrap.innerHTML = w.svgMark || '';
      const t = document.createElement('h3');
      t.className = 'archive-title';
      t.textContent = w.title;
      hd.appendChild(iconWrap); hd.appendChild(t);

      const d = document.createElement('p');
      d.className = 'archive-desc';
      d.textContent = w.description;
      const m = document.createElement('div');
      m.className = 'archive-meta';
      m.textContent = `${w.era} · ${fmtKB(w.stats && w.stats.rawBytes)} raw / ${fmtKB(w.stats && w.stats.gzipBytes)} gz`;

      info.appendChild(hd); info.appendChild(d); info.appendChild(m);

      const acts = document.createElement('div');
      acts.className = 'archive-actions';
      const launch = document.createElement('a');
      launch.className = 'c-btn primary';
      launch.href = w.path;
      launch.textContent = 'Launch';
      const dl = document.createElement('a');
      dl.className = 'c-btn';
      dl.href = w.path;
      dl.download = w.downloadName || `${w.id}.html`;
      dl.textContent = 'Download';
      acts.appendChild(launch); acts.appendChild(dl);

      card.appendChild(info); card.appendChild(acts);
      grid.appendChild(card);
    });
  }

  // Copy buttons in API section
  document.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const el = $(btn.dataset.copyTarget);
      if (el) copyText(el.innerText.trim(), 'Snippet copied to clipboard');
    });
  });

  // Repo links & footer stamp
  if (catalog.repoUrl) {
    $('navRepoLink').href = catalog.repoUrl;
    $('footerRepoLink').href = catalog.repoUrl;
  }
  $('footerStamp').textContent = catalog.builtAt ? `Catalog built ${catalog.builtAt}` : '';

  // Sticky nav & IntersectionObserver stage pause hygiene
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

  // Boot UI & load initial live stage
  renderFootprint();
  renderFlagships();
  renderStoryCard();
  renderArchive();
  if (activeWorld) loadStageWorld(activeWorld.id, activeWorld.defaultPalette);
})();
