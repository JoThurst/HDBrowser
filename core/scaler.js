/* Adaptive EMA resolution scaler with 4K pixel-budget cap & visibility pause.
 * Auto caps internal pixel count (~2.6M px by default, ~1440p equivalent on 4K)
 * so 4K monitors stay smooth, while High / Capture allow native/DPR scaling.
 */
function hdCreateScaler(opts = {}) {
  const maxAutoPixels = opts.maxAutoPixels || 2_600_000;
  const minScale = opts.minScale || 0.45;
  const maxAutoDpr = opts.maxAutoDpr || 1.45;
  const maxHighDpr = opts.maxHighDpr || 2.0;

  let resMode = opts.initialMode || 'auto';
  let scaleMultiplier = opts.scaleMultiplier != null ? Math.max(0.4, Math.min(1.5, Number(opts.scaleMultiplier) || 1.0)) : 1.0;
  let autoScale = Math.min(window.devicePixelRatio || 1, 1.05);
  let renderScale = autoScale;
  let fpsCap = opts.initialFpsCap || 0;
  let emaMs = 16.7;
  let cooldown = 0;
  let hidden = Boolean(document.hidden);

  function computeAutoCap(cssW, cssH) {
    const dpr = window.devicePixelRatio || 1;
    const area = Math.max(1, cssW * cssH);
    const pxCapScale = Math.sqrt(maxAutoPixels / area);
    return Math.max(minScale, Math.min(Math.min(dpr, maxAutoDpr), pxCapScale) * scaleMultiplier);
  }

  function getTargetScale(cssW, cssH) {
    const dpr = window.devicePixelRatio || 1;
    switch (resMode) {
      case 'perf':   return Math.max(minScale, Math.min(0.65, computeAutoCap(cssW, cssH) * 0.85));
      case 'native': return Math.max(minScale, Math.min(dpr, 1.0) * scaleMultiplier);
      case 'high':   return Math.min(dpr, maxHighDpr);
      default: {
        const cap = computeAutoCap(cssW, cssH);
        return Math.max(minScale, Math.min(cap, autoScale * scaleMultiplier));
      }
    }
  }

  function updateEma(dtRaw, cssW, cssH) {
    emaMs = emaMs * 0.92 + (dtRaw * 1000.0) * 0.08;
    cooldown -= dtRaw;
    if (resMode !== 'auto' || cooldown > 0) return false;
    const cap = computeAutoCap(cssW, cssH);
    let changed = false;
    if (autoScale > cap + 0.005) {
      autoScale = cap;
      changed = true;
    } else if (emaMs > 28.0 && autoScale > minScale + 0.05) {
      autoScale = Math.max(minScale, autoScale - 0.05);
      changed = true;
    } else if (emaMs < 15.0 && autoScale < cap - 0.01) {
      autoScale = Math.min(cap, autoScale + 0.04);
      changed = true;
    }
    if (changed) cooldown = 0.75;
    return changed;
  }

  function getSize(canvas) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth);
    const cssH = Math.max(1, rect.height || window.innerHeight);
    renderScale = getTargetScale(cssW, cssH);
    const w = Math.max(160, Math.round(cssW * renderScale));
    const h = Math.max(100, Math.round(cssH * renderScale));
    return { cssW, cssH, w, h, scale: renderScale, autoCap: computeAutoCap(cssW, cssH) };
  }

  function bindVisibility(onChange) {
    const handler = () => {
      hidden = Boolean(document.hidden);
      if (onChange) onChange(hidden);
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }

  return {
    get resMode() { return resMode; },
    set resMode(v) { resMode = v; cooldown = 0; },
    get autoScale() { return autoScale; },
    get renderScale() { return renderScale; },
    get fpsCap() { return fpsCap; },
    set fpsCap(v) { fpsCap = Number(v) || 0; },
    get emaMs() { return emaMs; },
    get hidden() { return hidden; },
    get maxAutoPixels() { return maxAutoPixels; },
    computeAutoCap,
    getTargetScale,
    updateEma,
    getSize,
    bindVisibility
  };
}
