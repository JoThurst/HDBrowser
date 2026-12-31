(() => {
  'use strict';

  const C = window.HD_CHRONICLE;
  const SAVE_KEY = 'hdbrowser_long_meridian_v1';
  const $ = (id) => document.getElementById(id);

  const state = {
    started: false,
    currentNodeId: C.startNode,
    activeWorldId: null,
    axes: { memory: 0, diaspora: 0, synthesis: 0 },
    flags: [],
    history: [],
    unlockedEpochs: [1],
    discoveredEndings: [],
    audioOn: false,
    gazing: false
  };

  let iframe = null;
  let worldReady = false;
  let readyWaiters = [];
  let cmdSeq = 1;
  let cueTimers = [];
  let transitionBusy = false;

  /* ================= PERSISTENCE ================= */
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.currentNodeId && C.nodes[parsed.currentNodeId] ? parsed : null;
    } catch (_) { return null; }
  }

  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        currentNodeId: state.currentNodeId,
        axes: state.axes,
        flags: state.flags,
        history: state.history,
        unlockedEpochs: state.unlockedEpochs,
        discoveredEndings: state.discoveredEndings
      }));
    } catch (_) {}
  }

  /* ================= POSTMESSAGE DIRECTOR ================= */
  function clearCueTimers() {
    for (const t of cueTimers) clearTimeout(t);
    cueTimers = [];
  }

  function sendCmd(action, payload = {}) {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage({
        ns: 'hdengine',
        type: 'cmd',
        id: cmdSeq++,
        action,
        payload
      }, '*');
    } catch (_) {}
  }

  function resolvePalette(spec) {
    if (!spec) return null;
    if (spec !== 'axis-reactive') return spec;
    const { memory, diaspora, synthesis } = state.axes;
    if (synthesis >= 2 && synthesis >= memory && synthesis >= diaspora) return 'crimson';
    if (diaspora >= 2 && diaspora >= memory) return 'blue';
    if (memory >= 2) return 'violet';
    return 'gold';
  }

  function applyDirectorCues(node) {
    clearCueTimers();
    const d = node.director || {};
    const pal = resolvePalette(d.palette);
    if (pal) sendCmd('setPalette', { value: pal, silent: true });
    if (d.preset !== undefined) sendCmd('setPreset', { value: String(d.preset), silent: true });
    if (d.params) {
      for (const [k, v] of Object.entries(d.params)) {
        sendCmd('setParam', { key: k, value: v });
      }
    }
    if (d.caption) {
      sendCmd('setCaption', {
        text: d.caption.text || '',
        sub: d.caption.sub || '',
        durationMs: d.caption.durationMs != null ? d.caption.durationMs : 4200
      });
    } else {
      sendCmd('clearCaption');
    }
    for (const ev of (d.events || [])) {
      const id = typeof ev === 'string' ? ev : ev.id;
      const delay = typeof ev === 'object' && ev.delayMs ? ev.delayMs : 0;
      if (delay > 0) {
        cueTimers.push(setTimeout(() => sendCmd('trigger', { eventId: id, silent: true, noCaption: true }), delay));
      } else {
        sendCmd('trigger', { eventId: id, silent: true, noCaption: true });
      }
    }
  }

  window.addEventListener('message', (e) => {
    const msg = e && e.data;
    if (!msg || msg.ns !== 'hdengine') return;
    if (!iframe || e.source !== iframe.contentWindow) return;
    if (msg.type === 'event' && msg.topic === 'bootProgress') {
      const p = msg.payload || {};
      const lbl = p.label || 'Compiling GPU shaders…';
      const pct = p.pct != null ? `${Math.round(p.pct)}% · ` : '';
      if ($('ecStatus')) $('ecStatus').textContent = `${pct}${lbl}`;
    } else if (msg.type === 'event' && msg.topic === 'ready') {
      worldReady = true;
      const list = readyWaiters.splice(0, readyWaiters.length);
      for (const fn of list) fn();
    }
  });

  function mountWorld(worldId, initialDirector = {}) {
    const worldCfg = C.worlds[worldId];
    if (!worldCfg) return Promise.resolve();
    const stage = $('worldStage');

    // Strict single-active-WebGL discipline: tear down outgoing iframe completely first
    if (iframe) {
      try { iframe.src = 'about:blank'; } catch (_) {}
      iframe.remove();
      iframe = null;
    }
    worldReady = false;
    state.activeWorldId = worldId;

    return new Promise((resolve) => {
      const scale = window.innerWidth <= 720 ? 0.65 : 0.85;
      const pal = resolvePalette(initialDirector.palette);
      const q = new URLSearchParams({ embed: '1', hud: '0', audio: '0', scale: String(scale) });
      if (pal) q.set('palette', pal);
      if (initialDirector.preset !== undefined) q.set('preset', String(initialDirector.preset));

      const frame = document.createElement('iframe');
      frame.title = `${worldCfg.label} — Live Stage`;
      frame.setAttribute('allow', 'fullscreen; autoplay');
      frame.src = `${worldCfg.path}?${q.toString()}`;
      iframe = frame;

      const done = () => {
        if (state.audioOn) sendCmd('setAudio', { enabled: true });
        resolve();
      };
      const fallbackTimer = setTimeout(done, 25000);
      readyWaiters.push(() => {
        clearTimeout(fallbackTimer);
        done();
      });

      // Defer append one frame so outgoing WebGL context releases cleanly
      requestAnimationFrame(() => stage.appendChild(frame));
    });
  }

  /* ================= UI HELPERS ================= */
  function setAccent(hex) {
    if (!hex) return;
    document.documentElement.style.setProperty('--accent', hex);
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (m) {
      document.documentElement.style.setProperty(
        '--accent-soft',
        `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},0.15)`
      );
    }
  }

  function showEpochCard({ overline, date, title, sub, showProgress, showActions }) {
    document.body.classList.add('card-open');
    $('ecOverline').textContent = overline || '';
    $('ecDate').textContent = date || '';
    $('ecTitle').textContent = title || '';
    $('ecSub').textContent = sub || '';
    $('ecProgress').classList.toggle('hidden', !showProgress);
    $('ecActions').style.display = showActions ? 'flex' : 'none';
    $('epochCard').classList.add('show');
  }

  function hideEpochCard() {
    $('epochCard').classList.remove('show');
    document.body.classList.remove('card-open');
  }

  function toggleGaze(force) {
    state.gazing = typeof force === 'boolean' ? force : !state.gazing;
    document.body.classList.toggle('gazing', state.gazing);
    $('btnGaze').classList.toggle('active', state.gazing);
    $('btnGaze').textContent = state.gazing ? 'Story' : 'Gaze';
  }

  function toggleAudio(force) {
    state.audioOn = typeof force === 'boolean' ? force : !state.audioOn;
    $('btnAudio').classList.toggle('active', state.audioOn);
    $('audioLbl').textContent = state.audioOn ? 'Audio On' : 'Audio Off';
    sendCmd('setAudio', { enabled: state.audioOn });
  }

  function closeDrawers() {
    $('logDrawer').classList.remove('open');
    $('chaptersDrawer').classList.remove('open');
    $('btnLog').classList.remove('active');
    $('btnChapters').classList.remove('active');
  }

  function renderAxes(container) {
    container.innerHTML = '';
    C.axes.forEach((ax) => {
      const val = Math.max(-5, Math.min(5, state.axes[ax.key] || 0));
      const pct = ((val + 5) / 10) * 100;
      const row = document.createElement('div');
      row.className = 'axis-row';
      const head = document.createElement('div');
      head.className = 'axis-head';
      head.innerHTML = `<span>${ax.labelLeft}</span><span>${val >= 0 ? '+' : ''}${val}</span><span>${ax.labelRight}</span>`;
      const track = document.createElement('div');
      track.className = 'axis-track';
      const fill = document.createElement('div');
      fill.className = 'axis-fill';
      const left = Math.min(50, pct);
      const width = Math.max(4, Math.abs(pct - 50));
      fill.style.left = `${left}%`;
      fill.style.width = `${width}%`;
      track.appendChild(fill);
      row.appendChild(head);
      row.appendChild(track);
      container.appendChild(row);
    });
  }

  function renderRelics(container) {
    container.innerHTML = '';
    if (!state.flags.length) {
      const empty = document.createElement('span');
      empty.className = 'tl-chip';
      empty.textContent = 'None carried yet';
      container.appendChild(empty);
      return;
    }
    state.flags.forEach((f) => {
      const chip = document.createElement('span');
      chip.className = 'relic-chip';
      chip.textContent = C.relicLabels[f] || f;
      container.appendChild(chip);
    });
  }

  function renderDrawers() {
    renderAxes($('drawerAxes'));
    renderRelics($('drawerRelics'));
    const pathEl = $('drawerPath');
    pathEl.innerHTML = '';
    state.history.forEach((nid) => {
      const n = C.nodes[nid];
      if (!n) return;
      const li = document.createElement('li');
      li.textContent = `${n.step} · ${n.title}`;
      pathEl.appendChild(li);
    });

    const chList = $('chaptersList');
    chList.innerHTML = '';
    C.epochs.forEach((ep) => {
      const unlocked = state.unlockedEpochs.includes(ep.id);
      const b = document.createElement('button');
      b.className = 'ch-card';
      b.disabled = !unlocked;
      b.innerHTML = `<div class="ch-date">${ep.code}${unlocked ? '' : ' · LOCKED'}</div><div class="ch-title">${ep.title}</div><div class="ch-sub">${ep.sub}</div>`;
      b.addEventListener('click', () => {
        closeDrawers();
        goToNode(ep.startNode, { epochTransition: ep.id });
      });
      chList.appendChild(b);
    });
  }

  function renderSummary(node) {
    if (!state.discoveredEndings.includes(node.title)) {
      state.discoveredEndings.push(node.title);
      persist();
    }
    $('sumOverline').textContent = `CHRONICLE COMPLETE · ENDING ${node.endingNumber || 1} OF 4`;
    $('sumTitle').textContent = node.title;
    $('sumEpilogue').textContent = (node.body || []).join(' ');
    renderAxes($('sumAxes'));
    renderRelics($('sumRelics'));
    const tl = $('sumTimeline');
    tl.innerHTML = '';
    state.history.slice(-14).forEach((nid) => {
      const n = C.nodes[nid];
      if (!n) return;
      const chip = document.createElement('span');
      chip.className = 'tl-chip';
      chip.textContent = `${n.step} ${n.title}`;
      tl.appendChild(chip);
    });
    $('sumDiscovered').textContent = `Endings discovered: ${state.discoveredEndings.length} / 4`;
    document.body.classList.add('summary-open');
    $('summaryOverlay').classList.add('show');
  }

  function renderNodeUI(node) {
    const ep = C.epochs.find((e) => e.id === node.epoch) || C.epochs[0];
    setAccent(ep.accent);
    $('sbEpochText').textContent = ep.code;
    $('nodeLocation').textContent = node.location;
    $('nodeStep').textContent = node.step;
    $('nodeTitle').textContent = node.title;

    const body = $('nodeBody');
    body.innerHTML = '';
    (node.body || []).forEach((para) => {
      const p = document.createElement('p');
      p.textContent = para;
      body.appendChild(p);
    });

    const echoEl = $('nodeEcho');
    const matchedEcho = (node.echoes || []).find((e) => state.flags.includes(e.flag));
    if (matchedEcho) {
      echoEl.textContent = matchedEcho.text;
      echoEl.style.display = 'block';
    } else {
      echoEl.style.display = 'none';
    }

    const choicesEl = $('nodeChoices');
    choicesEl.innerHTML = '';
    (node.choices || []).forEach((ch, idx) => {
      const btn = document.createElement('button');
      const hasEcho = ch.echoTag && state.flags.includes(ch.echoTag);
      btn.className = 'choice-btn' + (hasEcho ? ' is-echo' : '');
      const key = document.createElement('span');
      key.className = 'c-key';
      key.textContent = String(idx + 1);
      const copy = document.createElement('span');
      copy.className = 'c-copy';
      const lbl = document.createElement('span');
      lbl.className = 'c-label';
      lbl.textContent = ch.label;
      copy.appendChild(lbl);
      if (ch.hint || hasEcho) {
        const meta = document.createElement('span');
        meta.className = 'c-meta';
        if (hasEcho) {
          const tag = document.createElement('span');
          tag.className = 'c-tag';
          tag.textContent = `ECHO · ${ch.echoLabel || ch.echoTag}`;
          meta.appendChild(tag);
        }
        if (ch.hint) {
          const h = document.createElement('span');
          h.textContent = ch.hint;
          meta.appendChild(h);
        }
        copy.appendChild(meta);
      }
      btn.appendChild(key);
      btn.appendChild(copy);
      btn.addEventListener('click', () => choose(ch));
      choicesEl.appendChild(btn);
    });

    renderDrawers();
    $('storyPanel').scrollTop = 0;
  }

  function applyEffects(effects) {
    if (!effects) return;
    if (effects.axes) {
      for (const [k, delta] of Object.entries(effects.axes)) {
        state.axes[k] = (state.axes[k] || 0) + Number(delta || 0);
      }
    }
    if (Array.isArray(effects.flags)) {
      for (const f of effects.flags) {
        if (!state.flags.includes(f)) state.flags.push(f);
      }
    }
  }

  async function goToNode(nodeId, opts = {}) {
    if (transitionBusy) return;
    const node = C.nodes[nodeId];
    if (!node) return;
    state.currentNodeId = nodeId;
    if (state.history[state.history.length - 1] !== nodeId) state.history.push(nodeId);
    if (!state.unlockedEpochs.includes(node.epoch)) state.unlockedEpochs.push(node.epoch);
    persist();

    document.body.classList.remove('summary-open');
    $('summaryOverlay').classList.remove('show');
    if (state.gazing) toggleGaze(false);

    const needWorldSwap = state.activeWorldId !== node.world || Boolean(opts.epochTransition);
    if (needWorldSwap) {
      transitionBusy = true;
      const ep = C.epochs.find((e) => e.id === node.epoch) || C.epochs[0];
      setAccent(ep.accent);
      showEpochCard({
        overline: ep.overline,
        date: ep.date,
        title: ep.title,
        sub: ep.sub,
        showProgress: true,
        showActions: false
      });
      $('ecStatus').textContent = `Loading ${C.worlds[node.world].label}…`;
      await new Promise((r) => setTimeout(r, 380));
      await mountWorld(node.world, node.director || {});
      renderNodeUI(node);
      applyDirectorCues(node);
      await new Promise((r) => setTimeout(r, 550));
      hideEpochCard();
      transitionBusy = false;
    } else {
      const panel = $('storyPanel');
      panel.classList.add('swapping');
      setTimeout(() => {
        renderNodeUI(node);
        applyDirectorCues(node);
        panel.classList.remove('swapping');
      }, 240);
    }

    if (node.isEnding) {
      setTimeout(() => renderSummary(node), 1100);
    }
  }

  function choose(ch) {
    if (transitionBusy) return;
    applyEffects(ch.effects);
    goToNode(ch.next, { epochTransition: ch.transition && ch.transition.epoch });
  }

  function startNewRun() {
    state.started = true;
    state.currentNodeId = C.startNode;
    state.axes = { memory: 0, diaspora: 0, synthesis: 0 };
    state.flags = [];
    state.history = [];
    goToNode(C.startNode, { epochTransition: 1 });
  }

  /* ================= EVENTS & BOOT ================= */
  $('btnBegin').addEventListener('click', startNewRun);
  $('btnReplay').addEventListener('click', startNewRun);
  $('btnSummaryGaze').addEventListener('click', () => toggleGaze(true));
  $('btnGaze').addEventListener('click', () => toggleGaze());
  $('btnAudio').addEventListener('click', () => toggleAudio());
  $('btnLog').addEventListener('click', () => {
    const open = !$('logDrawer').classList.contains('open');
    closeDrawers();
    $('logDrawer').classList.toggle('open', open);
    $('btnLog').classList.toggle('active', open);
  });
  $('btnChapters').addEventListener('click', () => {
    const open = !$('chaptersDrawer').classList.contains('open');
    closeDrawers();
    $('chaptersDrawer').classList.toggle('open', open);
    $('btnChapters').classList.toggle('active', open);
  });
  $('closeLog').addEventListener('click', closeDrawers);
  $('closeChapters').addEventListener('click', closeDrawers);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeDrawers(); return; }
    const k = e.key.toLowerCase();
    if (k === 'h') { toggleGaze(); return; }
    if (k === 'm') { toggleAudio(); return; }
    if (k === 'l') { $('btnLog').click(); return; }
    if (state.started && !transitionBusy && !document.body.classList.contains('card-open') && !document.body.classList.contains('summary-open')) {
      if (k >= '1' && k <= '4') {
        const node = C.nodes[state.currentNodeId];
        const idx = Number(k) - 1;
        if (node && node.choices && node.choices[idx]) choose(node.choices[idx]);
      } else if (k === ' ' || k === 'enter') {
        const node = C.nodes[state.currentNodeId];
        if (node && node.choices && node.choices.length === 1) {
          e.preventDefault();
          choose(node.choices[0]);
        }
      }
    }
  });

  // Expose tiny debug hook for automated verification
  window.__HD_STORY__ = {
    getState: () => ({
      currentNodeId: state.currentNodeId,
      activeWorldId: state.activeWorldId,
      worldReady,
      axes: Object.assign({}, state.axes),
      flags: [...state.flags],
      history: [...state.history],
      discoveredEndings: [...state.discoveredEndings],
      iframeCount: document.querySelectorAll('#worldStage iframe').length
    }),
    jumpTo: (id) => goToNode(id, { epochTransition: C.nodes[id] ? C.nodes[id].epoch : undefined })
  };

  // Boot title screen
  const saved = loadSave();
  if (saved) {
    state.unlockedEpochs = saved.unlockedEpochs || [1];
    state.discoveredEndings = saved.discoveredEndings || [];
    const btnCont = $('btnContinue');
    btnCont.style.display = 'inline-flex';
    btnCont.addEventListener('click', () => {
      state.started = true;
      state.currentNodeId = saved.currentNodeId;
      state.axes = saved.axes || { memory: 0, diaspora: 0, synthesis: 0 };
      state.flags = saved.flags || [];
      state.history = saved.history || [];
      goToNode(saved.currentNodeId, { epochTransition: C.nodes[saved.currentNodeId].epoch });
    });
  }
  showEpochCard({
    overline: 'A CHRONICLE IN THREE EPOCHS',
    date: '2049 CE → 412,000 AG',
    title: C.title,
    sub: 'One forbidden index. Three dying skies. Four hundred thousand years of human choice.',
    showProgress: false,
    showActions: true
  });
})();
