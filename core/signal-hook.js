/* Thin optional signal & caption hook — invisible/zero-cost when unused.
 * Public surface exposed on window.HDEngine for future story beats, audio FFT,
 * tabletop triggers, or live telemetry bridges without modifying core files.
 */
const _hdInternal = {
  manifest: null,
  shaders: null,
  audioFactory: null,
  sceneHooks: null,
  bootFn: null
};

const _hdListeners = new Map();
let _captionTimer = null;
let _hdSuppressCaption = false;
let _hdEmbedMode = false;
let _signalApiHooks = {
  setParam: null,
  trigger: null,
  setPalette: null,
  setPreset: null,
  setHudHidden: null,
  setAudio: null,
  getState: null,
  dispose: null
};

function _hdParseEmbedParams() {
  const out = { embed: false, preview: false, hud: null, palette: null, preset: null, scale: null, audio: null };
  try {
    const q = new URLSearchParams(window.location.search || '');
    if (q.get('embed') === '1' || q.get('embed') === 'true') out.embed = true;
    if (q.get('preview') === '1' || q.get('preview') === 'true') out.preview = true;
    const hud = q.get('hud');
    if (hud === '0' || hud === 'false') out.hud = false;
    else if (hud === '1' || hud === 'true') out.hud = true;
    const pal = q.get('palette');
    if (pal !== null && pal !== '') out.palette = /^\d+$/.test(pal) ? Number(pal) : pal;
    const pre = q.get('preset');
    if (pre !== null && pre !== '') out.preset = /^\d+$/.test(pre) && pre.length === 1 ? pre : (/^\d+$/.test(pre) ? Number(pre) : pre);
    const sc = q.get('scale');
    if (sc !== null && sc !== '') {
      const n = Number(sc);
      if (Number.isFinite(n) && n > 0) out.scale = Math.max(0.4, Math.min(1.5, n));
    }
    const aud = q.get('audio');
    if (aud === '0' || aud === 'false') out.audio = false;
    else if (aud === '1' || aud === 'true') out.audio = true;
  } catch (_) {}
  _hdEmbedMode = out.embed;
  return out;
}

function _hdPostEvent(topic, payload) {
  try {
    if (window.parent && window.parent !== window) {
      const worldId = (typeof __HD_WORLD_ID__ !== 'undefined') ? __HD_WORLD_ID__ : 'unknown';
      window.parent.postMessage({
        ns: 'hdengine',
        type: 'event',
        worldId,
        topic,
        payload
      }, '*');
    }
  } catch (_) {}
}

function _hdEmit(topic, payload) {
  const list = _hdListeners.get(topic);
  if (list) {
    for (const fn of list) {
      try { fn(payload); } catch (err) { console.error('[HDEngine] listener error:', err); }
    }
  }
  _hdPostEvent(topic, payload);
}

const HDEngine = {
  version: '1.1.0',

  // World registration API (called inside worlds/<id>/*)
  registerManifest(manifest) { _hdInternal.manifest = manifest; },
  registerShaders(shaders) { _hdInternal.shaders = shaders; },
  registerAudio(factory) { _hdInternal.audioFactory = factory; },
  registerScene(hooks) { _hdInternal.sceneHooks = hooks; },

  // Runtime signal API (usable by external scripts, timelines, iframes, or consoles)
  setParam(key, value) {
    if (_signalApiHooks.setParam) return _signalApiHooks.setParam(key, value);
    return false;
  },
  trigger(eventId, payload) {
    if (_signalApiHooks.trigger) return _signalApiHooks.trigger(eventId, payload);
    return false;
  },
  setPalette(idOrIndex, silent = false) {
    if (_signalApiHooks.setPalette) return _signalApiHooks.setPalette(idOrIndex, silent);
    return false;
  },
  setPreset(indexOrKey, silent = false) {
    if (_signalApiHooks.setPreset) return _signalApiHooks.setPreset(indexOrKey, silent);
    return false;
  },
  setHudHidden(hidden) {
    if (_signalApiHooks.setHudHidden) return _signalApiHooks.setHudHidden(Boolean(hidden));
    return false;
  },
  setAudio(enabled) {
    if (_signalApiHooks.setAudio) return _signalApiHooks.setAudio(Boolean(enabled));
    return false;
  },
  getState() {
    return _signalApiHooks.getState ? _signalApiHooks.getState() : null;
  },
  dispose() {
    if (_signalApiHooks.dispose) return _signalApiHooks.dispose();
    return false;
  },
  on(topic, fn) {
    if (!_hdListeners.has(topic)) _hdListeners.set(topic, new Set());
    _hdListeners.get(topic).add(fn);
    return () => _hdListeners.get(topic).delete(fn);
  },

  // Minimal translucent story / vignette caption overlay
  setCaption(text, sub = '', durationMs = 4800) {
    if (_hdSuppressCaption) return;
    const layer = document.getElementById('captionLayer');
    const tEl = document.getElementById('captionText');
    const sEl = document.getElementById('captionSub');
    if (!layer || !tEl || !sEl) return;
    if (_captionTimer) { clearTimeout(_captionTimer); _captionTimer = null; }
    tEl.textContent = text || '';
    sEl.textContent = sub || '';
    sEl.style.display = sub ? '' : 'none';
    if (!text && !sub) {
      layer.classList.remove('show');
      return;
    }
    layer.classList.add('show');
    if (durationMs > 0) {
      _captionTimer = setTimeout(() => {
        layer.classList.remove('show');
        _captionTimer = null;
      }, durationMs);
    }
    _hdEmit('caption', { text, sub, durationMs });
  },
  clearCaption() {
    if (_captionTimer) { clearTimeout(_captionTimer); _captionTimer = null; }
    const layer = document.getElementById('captionLayer');
    if (layer) layer.classList.remove('show');
    _hdEmit('caption', { text: '', sub: '', durationMs: 0 });
  },

  _boot() {
    if (typeof _hdInternal.bootFn === 'function') _hdInternal.bootFn();
  }
};

// Bidirectional postMessage bridge for iframe hosts (Hub & Story Mode)
window.addEventListener('message', (e) => {
  const msg = e && e.data;
  if (!msg || msg.ns !== 'hdengine' || msg.type !== 'cmd') return;
  const { id, action, payload } = msg;
  const p = payload && typeof payload === 'object' ? payload : {};
  let ok = true;
  let data = null;
  try {
    switch (action) {
      case 'setPreset':
        ok = HDEngine.setPreset(p.value, Boolean(p.silent));
        data = HDEngine.getState();
        break;
      case 'setPalette':
        ok = HDEngine.setPalette(p.value, Boolean(p.silent));
        data = HDEngine.getState();
        break;
      case 'setParam':
        ok = HDEngine.setParam(p.key, p.value);
        data = { key: p.key, value: p.value, ok };
        break;
      case 'trigger':
        ok = HDEngine.trigger(p.eventId, p);
        data = { eventId: p.eventId };
        break;
      case 'setCaption':
        HDEngine.setCaption(p.text || '', p.sub || '', p.durationMs != null ? p.durationMs : 4800);
        break;
      case 'clearCaption':
        HDEngine.clearCaption();
        break;
      case 'setHudHidden': {
        const hudHidden = Boolean(HDEngine.setHudHidden(Boolean(p.hidden)));
        ok = true;
        data = { hudHidden };
        break;
      }
      case 'setAudio':
        data = { audio: Boolean(HDEngine.setAudio(Boolean(p.enabled))) };
        break;
      case 'getState':
        data = HDEngine.getState();
        ok = Boolean(data);
        break;
      case 'dispose':
        ok = Boolean(HDEngine.dispose());
        data = { disposed: ok };
        break;
      default:
        ok = false;
        data = { error: `Unknown action: ${action}` };
    }
  } catch (err) {
    ok = false;
    data = { error: String(err && err.message ? err.message : err) };
  }
  if (e.source && typeof e.source.postMessage === 'function') {
    try {
      e.source.postMessage({ ns: 'hdengine', type: 'reply', id, ok, data }, '*');
    } catch (_) {}
  }
});

window.HDEngine = HDEngine;
