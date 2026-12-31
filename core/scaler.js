/* Adaptive EMA resolution scaler with fast-start progressive boot,
 * 4K pixel-budget cap & visibility pause.
 */
function hdCreateScaler(opts = {}) {
  const maxAutoPixels = opts.maxAutoPixels || 2_600_000;
  const bootMaxPixels = Math.min(maxAutoPixels, opts.bootMaxPixels || 1_050_000);
  const minScale = opts.minScale || 0.45;
  const maxAutoDpr = opts.maxAutoDpr || 1.45;
  const maxHighDpr = opts.maxHighDpr || 2.0;

  let resMode = opts.initialMode || 'auto';
  let scaleMultiplier = opts.scaleMultiplier != null ? Math.max(0.4, Math.min(1.5, Number(opts.scaleMultiplier) || 1.0)) : 1.0;
  const initArea = Math.max(1, window.innerWidth * window.innerHeight);
  const bootCapScale = Math.sqrt(bootMaxPixels / initArea);
  let autoScale = Math.max(minScale, Math.min(Math.min(window.devicePixelRatio || 1, 0.68), bootCapScale));
  let renderScale = autoScale;
  let fpsCap = opts.initialFpsCap || 0;
  let emaMs = 16.7;
  let warmupLeft = 2.2;
  let cooldown = 0.25;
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
    const isWarmup = warmupLeft > 0;
    if (isWarmup) warmupLeft = Math.max(0, warmupLeft - dtRaw);
    const alpha = isWarmup ? 0.22 : 0.08;
    emaMs = emaMs * (1.0 - alpha) + (dtRaw * 1000.0) * alpha;
    cooldown -= dtRaw;
    if (resMode !== 'auto' || cooldown > 0) return false;
    const cap = computeAutoCap(cssW, cssH);
    let changed = false;
    if (autoScale > cap + 0.015) {
      autoScale = cap;
      changed = true;
    } else if (emaMs > (isWarmup ? 28.0 : 31.0) && autoScale > minScale + 0.05) {
      autoScale = Math.max(minScale, autoScale - (isWarmup ? 0.10 : 0.07));
      changed = true;
    } else if (emaMs < (isWarmup ? 15.5 : 14.0) && autoScale < cap - 0.03) {
      autoScale = Math.min(cap, autoScale + (isWarmup ? 0.10 : 0.05));
      changed = true;
    }
    if (changed) cooldown = isWarmup ? 0.35 : 1.2;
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
