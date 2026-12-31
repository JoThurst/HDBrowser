/* Declarative glassmorphic HUD builder driven purely by a world's manifest. */
function hdCreateHUD(manifest, ctx) {
  const $ = (id) => document.getElementById(id);
  const { state, scaler, actions } = ctx;
  let toastTimer = null;

  const SVG_PLAY = '<polygon points="8 5 19 12 8 19 8 5"/>';
  const SVG_PAUSE = '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';
  const SVG_MUTED = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>';
  const SVG_AUDIO = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>';

  function toast(msg, ms = 1600) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  function makeEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function applyPaletteCSS(pal) {
    const root = document.documentElement.style;
    if (pal.accentCSS) {
      root.setProperty('--accent', pal.accentCSS);
      root.setProperty('--accent-soft', hexToAlpha(pal.accentCSS, 0.16));
      root.setProperty('--border-bright', hexToAlpha(pal.accentCSS, 0.44));
    }
    if (pal.accentCoolCSS) root.setProperty('--accent-cool', pal.accentCoolCSS);
  }

  function hexToAlpha(hex, alpha) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return `rgba(245,166,75,${alpha})`;
    return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
  }

  function syncPaletteUI() {
    const pal = manifest.palettes[state.paletteIndex];
    if (!pal) return;
    applyPaletteCSS(pal);
    const compareIdx = manifest.comparePaletteIndex != null ? manifest.comparePaletteIndex : 1;
    const isAlt = state.paletteIndex === compareIdx;
    const stateBtn = $('stateBtn');
    const readout = $('stateReadout');
    if (stateBtn) stateBtn.classList.toggle('alt', isAlt);
    if (readout) readout.textContent = pal.label || pal.name;
    document.querySelectorAll('#paletteGrid .swatch-btn').forEach((b, i) => {
      b.classList.toggle('active', i === state.paletteIndex);
    });
  }

  function syncPresetUI() {
    const p = manifest.presets[state.presetIndex];
    if (!p) return;
    $('presetIdx').textContent = p.idx || String(state.presetIndex + 1).padStart(2, '0');
    $('presetName').textContent = p.name;
    document.querySelectorAll('#presetList .preset-item').forEach((b, i) => {
      b.classList.toggle('active', i === state.presetIndex);
    });
  }

  function syncTransportUI() {
    $('icoPlay').innerHTML = state.paused ? SVG_PLAY : SVG_PAUSE;
    $('btnTour').classList.toggle('active', state.tour);
    $('btnMotion').classList.toggle('active', state.motionOn);
  }

  function syncAudioUI(on) {
    $('icoAudio').innerHTML = on ? SVG_AUDIO : SVG_MUTED;
    $('btnAudio').classList.toggle('active', on);
  }

  function syncToggleButtons() {
    document.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      const id = btn.dataset.toggleId;
      const spec = toggleLookup.get(id);
      if (!spec) return;
      const on = Boolean(state[spec.stateKey]);
      btn.classList.toggle('active', on);
      btn.textContent = `${spec.label}: ${on ? 'ON' : 'OFF'}`;
    });
  }

  function syncSliders() {
    document.querySelectorAll('[data-slider-key]').forEach((inp) => {
      const key = inp.dataset.sliderKey;
      const spec = sliderLookup.get(key);
      if (!spec) return;
      const v = Number(state[key]);
      inp.value = String(v);
      const valEl = $(`val_${key}`);
      if (valEl) valEl.textContent = spec.format(v);
    });
  }

  function updatePerfReadout(glRig) {
    const el = $('perfInfo');
    if (!el) return;
    const p = window._hdPerf || {};
    const bootTxt = p.tBootMs ? ` · Boot ${(p.tBootMs / 1000).toFixed(2)} s` : '';
    const hdrTxt = glRig.useHDR ? 'RGBA16F HDR' : 'RGBA8 LDR';
    const mp = ((glRig.rtW * glRig.rtH) / 1e6).toFixed(2);
    const capMp = (scaler.maxAutoPixels / 1e6).toFixed(1);
    el.textContent = `${glRig.rtW}×${glRig.rtH} (${mp} MP, ${scaler.renderScale.toFixed(2)}×) · ${hdrTxt}${bootTxt} · Auto cap ${capMp} MP`;
  }

  function updateTelemetry(cam) {
    const labels = manifest.telemetryLabels || ['ALT', 'PITCH', 'ZOOM'];
    $('telLbl0').textContent = labels[0];
    $('telLbl1').textContent = labels[1];
    $('telLbl2').textContent = labels[2];
    $('telVal0').textContent = `${cam.pos[1].toFixed(2)} m`;
    $('telVal1').textContent = `${cam.effPitchDeg >= 0 ? '+' : ''}${cam.effPitchDeg.toFixed(1)}°`;
    $('telVal2').textContent = `${cam.effZoom.toFixed(2)}×`;
  }

  function closeAllDrawers() {
    const ae = document.activeElement;
    if (ae && typeof ae.blur === 'function' && (ae.closest('#settingsDrawer') || ae.closest('#helpDrawer'))) {
      ae.blur();
    }
    $('settingsDrawer').classList.remove('open');
    $('helpDrawer').classList.remove('open');
    $('btnSettings').classList.remove('active');
    $('btnHelp').classList.remove('active');
    $('presetWrap').classList.remove('open');
    const ws = $('worldSwitchWrap');
    if (ws) {
      ws.classList.remove('open');
      const wsb = $('btnWorldSwitch');
      if (wsb) wsb.setAttribute('aria-expanded', 'false');
    }
  }

  const toggleLookup = new Map();
  const sliderLookup = new Map();

  function addSection(parent, title) {
    const wrap = makeEl('div');
    wrap.appendChild(makeEl('div', 'section-lbl')).appendChild(makeEl('span', '', title));
    const grp = makeEl('div', 'ctrl-group');
    wrap.appendChild(grp);
    parent.appendChild(wrap);
    return grp;
  }

  function addSlider(parent, spec) {
    sliderLookup.set(spec.stateKey, spec);
    const row = makeEl('div', 'slider-row');
    const head = makeEl('div', 'slider-head');
    head.appendChild(makeEl('span', '', spec.label));
    const val = makeEl('span', 'slider-val', spec.format(Number(state[spec.stateKey])));
    val.id = `val_${spec.stateKey}`;
    head.appendChild(val);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.id = `rng_${spec.stateKey}`;
    inp.min = String(spec.min);
    inp.max = String(spec.max);
    inp.step = String(spec.step);
    inp.value = String(state[spec.stateKey]);
    inp.dataset.sliderKey = spec.stateKey;
    inp.addEventListener('input', () => {
      const v = Number(inp.value);
      state[spec.stateKey] = v;
      val.textContent = spec.format(v);
      if (actions.onParamChange) actions.onParamChange(spec.stateKey, v);
    });
    row.appendChild(head);
    row.appendChild(inp);
    parent.appendChild(row);
  }

  function addToggle(parent, spec) {
    toggleLookup.set(spec.id, spec);
    const btn = makeEl('button', 'ghost-btn');
    btn.id = `tgl_${spec.id}`;
    btn.dataset.toggleId = spec.id;
    btn.addEventListener('click', () => {
      state[spec.stateKey] = !state[spec.stateKey];
      syncToggleButtons();
      toast(`${spec.label}: ${state[spec.stateKey] ? 'ON' : 'OFF'}`, 1200);
      if (actions.onParamChange) actions.onParamChange(spec.stateKey, state[spec.stateKey]);
    });
    parent.appendChild(btn);
  }

  function build() {
    // Brand
    $('brandWord').textContent = manifest.title || 'HDENGINE';
    $('brandVer').textContent = manifest.badge || '';
    const brandSvg = $('brandSvg');
    brandSvg.innerHTML = manifest.svgMark || (
      '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
      '<polygon points="14,3 25,23 3,23" stroke="rgba(242,236,226,0.34)" stroke-width="1.2"/>' +
      '<polygon points="14,8 21,23 7,23" fill="rgba(245,166,75,0.16)" stroke="#f5a64b" stroke-width="1.2"/>' +
      '</svg>'
    );

    if (manifest.eventLabel) {
      $('btnEvent').title = `${manifest.eventLabel} (E)`;
      $('btnEvent').setAttribute('aria-label', manifest.eventLabel);
    }
    if (manifest.motionLabel) {
      $('btnMotion').title = `${manifest.motionLabel} (O)`;
    }

    // Presets menu
    const pList = $('presetList');
    pList.innerHTML = '';
    const pCount = manifest.presets.length;
    $('presetRangeLbl').textContent = pCount >= 10 ? '1–9 · 0' : `1–${pCount}`;
    manifest.presets.forEach((p, i) => {
      const btn = makeEl('button', 'preset-item' + (i === state.presetIndex ? ' active' : ''));
      btn.appendChild(makeEl('span', 'p-key', p.key || String(i + 1)));
      const meta = makeEl('span', 'p-meta');
      meta.appendChild(makeEl('span', '', p.name));
      if (p.sub) meta.appendChild(makeEl('span', 'p-sub', p.sub));
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        actions.selectPreset(i);
        $('presetWrap').classList.remove('open');
      });
      pList.appendChild(btn);
    });

    // Settings drawer
    const sb = $('settingsBody');
    sb.innerHTML = '';

    const palGrp = addSection(sb, 'Palette & Features');
    const palGrid = makeEl('div', 'palette-grid');
    palGrid.id = 'paletteGrid';
    manifest.palettes.forEach((pal, i) => {
      const btn = makeEl('button', 'swatch-btn');
      const dot = makeEl('span', 'swatch-dot');
      dot.style.background = pal.swatch || '#888';
      btn.appendChild(dot);
      btn.appendChild(makeEl('span', '', pal.name));
      btn.addEventListener('click', () => actions.applyPalette(i));
      palGrid.appendChild(btn);
    });
    palGrp.appendChild(palGrid);

    const coreToggles = [
      { id: 'optics', stateKey: 'opticsOn', label: 'Cinema optics & TAA' },
      { id: 'grain',  stateKey: 'filmGrain', label: '35mm film grain' }
    ];
    for (const t of (manifest.toggles || [])) addToggle(palGrp, t);
    for (const t of coreToggles) addToggle(palGrp, t);

    if (manifest.events && manifest.events.length) {
      for (const ev of manifest.events) {
        const eb = makeEl('button', 'ghost-btn event-btn', ev.hotkey ? `${ev.label} (${ev.hotkey.toUpperCase()})` : ev.label);
        eb.id = `ev_${ev.id}`;
        eb.addEventListener('click', () => actions.triggerEvent(ev.id));
        palGrp.appendChild(eb);
      }
    }

    if (manifest.sliders && manifest.sliders.length) {
      const worldGrp = addSection(sb, manifest.slidersTitle || 'World Controls');
      for (const s of manifest.sliders) addSlider(worldGrp, s);
    }

    const camGrp = addSection(sb, 'Camera & Grade');
    [
      { stateKey: 'moveSpeed',  label: 'Motion speed',    min: 0.0, max: 2.5, step: 0.05, format: (v) => `${v.toFixed(2)}×` },
      { stateKey: 'timeScale',  label: 'Time scale',      min: 0.1, max: 2.5, step: 0.05, format: (v) => `${v.toFixed(2)}×` },
      { stateKey: 'exposure',   label: 'Exposure',        min: 0.45, max: 1.8, step: 0.02, format: (v) => `${v.toFixed(2)}×` },
      { stateKey: 'bloom',      label: 'HDR bloom',       min: 0.0, max: 1.4, step: 0.02, format: (v) => `${v.toFixed(2)}×` },
      { stateKey: 'dofStrength',label: 'Depth of field',  min: 0.0, max: 1.5, step: 0.05, format: (v) => `${Math.round(v * 100)}%` },
      { stateKey: 'motionBlur', label: 'Temporal blend',  min: 0.0, max: 0.65, step: 0.02, format: (v) => `${Math.round(v * 100)}%` },
      { stateKey: 'rollOffset', label: 'Camera roll',     min: -35, max: 35, step: 1, format: (v) => `${Math.round(v)}°` }
    ].forEach((s) => addSlider(camGrp, s));

    const perfGrp = addSection(sb, 'Performance & Quality');
    const resRow = makeEl('div', 'seg-row');
    resRow.id = 'resSeg';
    [['auto', 'Auto'], ['perf', 'Perf'], ['native', 'Native'], ['high', 'High']].forEach(([val, lbl]) => {
      const b = makeEl('button', 'seg-btn' + (scaler.resMode === val ? ' active' : ''), lbl);
      b.dataset.res = val;
      b.addEventListener('click', () => {
        scaler.resMode = val;
        resRow.querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('active', x === b));
        actions.resizeNow();
        toast(`Resolution · ${lbl}`, 1200);
      });
      resRow.appendChild(b);
    });
    perfGrp.appendChild(resRow);

    const fpsRow = makeEl('div', 'seg-row');
    fpsRow.id = 'fpsCapSeg';
    [[0, 'Display'], [90, '90'], [60, '60'], [30, '30']].forEach(([val, lbl]) => {
      const b = makeEl('button', 'seg-btn' + (scaler.fpsCap === val ? ' active' : ''), lbl);
      b.dataset.fps = String(val);
      b.addEventListener('click', () => {
        scaler.fpsCap = val;
        fpsRow.querySelectorAll('.seg-btn').forEach((x) => x.classList.toggle('active', x === b));
        toast(val ? `Target cap · ${val} FPS` : 'Display refresh rate', 1200);
      });
      fpsRow.appendChild(b);
    });
    perfGrp.appendChild(fpsRow);

    const perfInfo = makeEl('div', 'info-note', 'Initializing WebGL 2 HDR pipeline…');
    perfInfo.id = 'perfInfo';
    perfGrp.appendChild(perfInfo);

    // Help drawer
    const hb = $('helpBody');
    hb.innerHTML = '';
    const kbdGrp = addSection(hb, 'Camera & Interaction');
    const kbdList = makeEl('div', 'kbd-list');
    const rows = [
      ['Look / orbit view', 'Left drag'],
      ['Roll horizon', 'Right drag'],
      ['Pan offset', 'Shift + drag'],
      ['Zoom lens', 'Wheel / pinch'],
      ['Fine nudge', 'Arrow keys'],
      ['Camera presets', pCount >= 10 ? '1–9 · 0' : `1–${pCount}`],
      ['Pause / resume', 'Space'],
      ['Cinematic tour', 'T'],
      [manifest.eventLabel || 'Trigger event', 'E'],
      ['Compare palette', 'K'],
      [manifest.motionLabel || 'Toggle motion', 'O'],
      ['Reset camera', 'R'],
      ['Procedural audio', 'M'],
      ['Save PNG snapshot', 'P'],
      ['Fullscreen', 'F'],
      ['Hide / show HUD', 'H / dbl-click']
    ];
    rows.forEach(([label, key]) => {
      const r = makeEl('div', 'kbd-row');
      r.appendChild(makeEl('span', '', label));
      r.appendChild(makeEl('kbd', '', key));
      kbdList.appendChild(r);
    });
    kbdGrp.appendChild(kbdList);

    const craftGrp = addSection(hb, 'Inside the Engine');
    const box = makeEl('div', 'science-box');
    box.innerHTML = manifest.craftHtml ||
      '<strong>Zero textures. Zero libraries. Zero audio files.</strong><br><br>' +
      'Built on the reusable HDEngine single-file WebGL 2 + Web Audio core.';
    craftGrp.appendChild(box);

    // Quick World Switcher dropdown (relative paths keep standalone worlds 100% zero-URL)
    const prefetched = new Set();
    const prefetchOnce = (href) => {
      if (!href || prefetched.has(href)) return;
      const clean = href.split('#')[0].split('?')[0];
      if (!clean || prefetched.has(clean)) return;
      prefetched.add(clean);
      try {
        const lk = document.createElement('link');
        lk.rel = 'prefetch';
        lk.href = clean;
        document.head.appendChild(lk);
      } catch (_) {}
    };
    const wsWrap = $('worldSwitchWrap');
    const wsBtn = $('btnWorldSwitch');
    const wsMenu = $('worldSwitchMenu');
    const hubBtn = $('btnHub');
    if (hubBtn) {
      hubBtn.addEventListener('pointerenter', () => prefetchOnce(hubBtn.href));
      hubBtn.addEventListener('focus', () => prefetchOnce(hubBtn.href));
    }
    if (wsMenu && wsBtn && wsWrap) {
      wsMenu.innerHTML = '';
      const navWorlds = [
        { id: 'event-horizon', title: 'Event Horizon', era: 'EPOCH III', href: 'event-horizon.html' },
        { id: 'br2049',        title: 'Blade Runner 2049', era: 'EPOCH I', href: '../br2049.html' },
        { id: 'ochre-citadel', title: 'Ochre Citadel', era: 'EPOCH II', href: 'ochre-citadel.html' }
      ];
      navWorlds.forEach((item) => {
        const isCur = (typeof __HD_WORLD_ID__ !== 'undefined' && __HD_WORLD_ID__ === item.id);
        const a = makeEl('a', 'ws-item' + (isCur ? ' current' : ''));
        a.href = isCur ? '#' : item.href;
        a.setAttribute('role', 'menuitem');
        const lbl = makeEl('span', '', item.title);
        const era = makeEl('small', '', isCur ? 'ACTIVE' : item.era);
        a.appendChild(lbl);
        a.appendChild(era);
        if (isCur) {
          a.addEventListener('click', (e) => { e.preventDefault(); closeAllDrawers(); });
        } else {
          a.addEventListener('pointerenter', () => prefetchOnce(item.href));
          a.addEventListener('focus', () => prefetchOnce(item.href));
        }
        wsMenu.appendChild(a);
      });
      wsMenu.appendChild(makeEl('div', 'ws-sep'));
      const backHub = makeEl('a', 'ws-item');
      backHub.id = 'wsHubLink';
      backHub.href = hubBtn ? hubBtn.href : '../index.html';
      backHub.setAttribute('role', 'menuitem');
      backHub.appendChild(makeEl('span', '', '← Back to Hub'));
      backHub.appendChild(makeEl('small', '', 'GALLERY'));
      backHub.addEventListener('pointerenter', () => prefetchOnce(backHub.href));
      backHub.addEventListener('focus', () => prefetchOnce(backHub.href));
      wsMenu.appendChild(backHub);

      wsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !wsWrap.classList.contains('open');
        closeAllDrawers();
        wsWrap.classList.toggle('open', open);
        wsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    // Wire fixed buttons
    $('stateBtn').addEventListener('click', actions.toggleCompare);
    $('btnAudio').addEventListener('click', actions.toggleAudio);
    $('btnShot').addEventListener('click', actions.requestSnapshot);
    $('btnFull').addEventListener('click', actions.toggleFullscreen);
    $('btnHide').addEventListener('click', () => actions.toggleHUD());
    $('presetTrigger').addEventListener('click', () => $('presetWrap').classList.toggle('open'));
    $('btnPlay').addEventListener('click', actions.togglePause);
    $('btnTour').addEventListener('click', actions.toggleTour);
    $('btnEvent').addEventListener('click', () => actions.triggerEvent());
    $('btnMotion').addEventListener('click', actions.toggleMotion);
    $('btnReset').addEventListener('click', () => { actions.resetCamera(); toast('Camera reset', 1100); });
    $('btnSettings').addEventListener('click', () => {
      const open = !$('settingsDrawer').classList.contains('open');
      closeAllDrawers();
      $('settingsDrawer').classList.toggle('open', open);
      $('btnSettings').classList.toggle('active', open);
    });
    $('btnHelp').addEventListener('click', () => {
      const open = !$('helpDrawer').classList.contains('open');
      closeAllDrawers();
      $('helpDrawer').classList.toggle('open', open);
      $('btnHelp').classList.toggle('active', open);
    });
    $('closeSettings').addEventListener('click', closeAllDrawers);
    $('closeHelp').addEventListener('click', closeAllDrawers);
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#presetWrap')) $('presetWrap').classList.remove('open');
      if (wsWrap && !e.target.closest('#worldSwitchWrap')) {
        wsWrap.classList.remove('open');
        if (wsBtn) wsBtn.setAttribute('aria-expanded', 'false');
      }
    });

    syncPaletteUI();
    syncPresetUI();
    syncTransportUI();
    syncAudioUI(false);
    syncToggleButtons();
    syncSliders();
  }

  return {
    build, toast, closeAllDrawers,
    syncPaletteUI, syncPresetUI, syncTransportUI, syncAudioUI,
    syncToggleButtons, syncSliders, updatePerfReadout, updateTelemetry
  };
}
