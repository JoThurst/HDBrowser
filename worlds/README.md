# HDEngine — World Authoring Guide

Each folder under `worlds/<id>/` compiles with `core/` into a **single, zero-dependency, self-contained `.html` file** under `dist/<id>.html`.

## Quick Start

```powershell
# Build & audit one world
node tools/build.mjs --world sandbox --audit

# Build & audit all worlds
node tools/build.mjs --all --audit
```

The bundler checks for:
- `0` `http://` or `https://` URLs
- `0` external `<script>` / `<img>` / `<link>` / `<audio>` / `<iframe>` refs
- `0` `.fillText()` calls (use vector paths for baked Canvas 2D atlases)
- Raw & gzipped file sizes + line count

---

## Minimal World Layout

```text
worlds/<id>/
├── manifest.js   # Required — title, SVG mark, palettes, presets, toggles, sliders, events, optics, camera mode
├── shaders.js    # Required — HDEngine.registerShaders({ scene }) OR { passes: [...] } for deferred
├── audio.js      # Optional — HDEngine.registerAudio(({ ctx, master, reverb, createNoiseSource }) => ...)
└── scene.js      # Optional — HDEngine.registerScene({ onBake, onTick, bindUniforms, renderDeferred, onEvent, onResize, onDestroyRTs })
```

---

## Choosing a Render Mode

### 1. `single-pass` (Fastest for Cosmic, Aurora, Desert Vistas, Interiors)
In `manifest.js`:
```js
features: { renderMode: 'single-pass', gtao: false }
```
Your `shaders.js` registers `{ scene: GLSL_STRING }` writing **two MRT outputs**:
```glsl
layout(location = 0) out vec4 fragColor; // linear HDR color
layout(location = 1) out vec4 fragDepth; // hit distance (or clamp(d / uFarDepth, 0, 1) when uIsLDR > 0.5)
```
Core automatically provides `uRes`, `uCamPos`, `uCamMat`, `uTanHalfFov`, `uJitter`, `uTime`, `uFarDepth`, `uIsLDR` and runs:
**Scene → YCoCg TAA → Auto-Focus DOF → Bloom Pyramid → ACES Composite + Film Grain**.

### 2. `deferred` (For Dense Architecture, Cities, Multi-Layer Passes)
In `manifest.js`:
```js
features: { renderMode: 'deferred', gtao: true, gtaoMaxDist: 110.0, gtaoRadius: 1.65, gtaoStrength: 0.24 }
```
- `shaders.js` registers `{ passes: [{ key, name, src }, ...] }`.
- `scene.js` implements:
  - `onResize(glRig, w, h)` — allocate world MRT/FBOs using `glRig.createRT` / `glRig.createMRT`.
  - `onDestroyRTs(glRig)` — free them.
  - `renderDeferred({ glRig, gl, progs, rtW, rtH, state, pal, cam, jitter, assets, runAO })` — optionally call `const aoTex = runAO(gBuf0Tex, gBuf1Tex)`, and return `{ colorTex, depthTex }`.
- Core runs the exact same **TAA → DOF → Bloom → ACES** tail.

---

## Camera Modes

Set `camera.mode` in `manifest.js`:
- `'orbit'` — circles `camera.target` using preset `{ dist, azim, elev, orbitSpeed, focusDist, dofScale }`.
- `'corridor'` — travels along `-Z` with optional `camera.wrapZ` (e.g., `1024.0`) using preset `{ alt, lat, pitch, yaw, roll, speed, focusDist, dofScale }`.

---

## Optional Runtime Hook (`window.HDEngine`)

Zero visual clutter when unused; available to story scripts, RPG controls, audio FFT bridges, or automation:
- `HDEngine.setCaption(text, sub, durationMs)` / `HDEngine.clearCaption()`
- `HDEngine.setParam(key, value)`
- `HDEngine.trigger(eventId)`
- `HDEngine.setPalette(idOrIndex)` / `HDEngine.setPreset(idxOrKey)`
- `HDEngine.getState()` / `HDEngine.on(topic, fn)`

---

## Honest Checklist Before Calling a New World "Done"
- Core handles plumbing, HUD, scaling (capped at `2.6 MP` in `Auto`), HDR/LDR fallback, `visibilitychange` pause, and post-processing.
- **Per-world iteration (`v1` → `v5–v10`)** is still needed for: silhouette scale hierarchy, lighting/exposure ratios, volumetric scatter, material contrast, procedural atlases, and audio tuning.
- Always inspect live screenshots at desktop (`1280×800`), mobile (`390×844`), and ideally 4K + Firefox!
