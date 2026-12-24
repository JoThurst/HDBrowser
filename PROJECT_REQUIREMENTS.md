# HDBrowser — Master Project Requirements & Strict Agent Guidelines

> **Status:** Active Specification  
> **Primary Focus (Phase 1):** `br2049.html` + `br2049-mobile.html` (Blade Runner 2049 Procedural Walking Cityscape)  
> **Queued Next (Phase 2):** `arrakeen.html` + `arrakeen-mobile.html` (Arrakeen City — Dune: Part Three / Messiah)  
> **Existing Baseline:** `index.html` + `mobile.html` (BOREALIS — Endless Aurora & Obsidian Fjord)

---

## 1. Vision & The Real Benchmark

HDBrowser exists to build **browser-based, single-file, zero-dependency real-time worlds** that push procedural WebGL 2 raymarching and procedural Web Audio to **feature-film visual fidelity**.

Our benchmark is **two-fold**:
1. **Engineering & Iteration Bar — ASTRA XX (v20)**: A self-contained HTML file (WebGL 2, zero external libraries, zero textures, zero audio files) whose extraordinary quality came from **relentless iteration** (~20 focused refinement passes, not a single one-shot generation).
2. **Cinematography & Atmosphere Bar — Denis Villeneuve / Roger Deakins**: Monumental brutalist scale, disciplined exposure and shadow ratios, authentic surface wetness and dust response, physically motivated volumetric light transport, and restrained palettes that evoke awe rather than gamey "shader demo" tricks.

### Candid Lessons from `index.html` (BOREALIS)
Building BOREALIS proved our architecture works (clean glassmorphic HUD, `RGBA16F` HDR pipeline, bloom pyramid, procedural convolution-reverb audio, zero external requests), **and** revealed exactly where a first-pass agent falls short when it stops too early:
- Compiling with zero console errors is **baseline hygiene**, never "done."
- Raw noise primitives without macro → meso → micro detail read as soft, blobby, or repetitive.
- Discontinuous shader cells and aggressive raymarch step factors create floating fragments and torn silhouettes.
- Unnormalized volumetric integrals blow out to clipped white and destroy contrast.
- Reaching ASTRA-grade realism requires **explicit reference-driven visual critiques** and **dedicated polish passes** on lighting ratios, silhouettes, reflections, and micro-detail.

---

## 2. Non-Negotiable Technical Requirements

Every flagship showcase added to `c:\Code\HDBrowser` MUST satisfy all of the following:

| Requirement | Standard | Verification |
|---|---|---|
| **Packaging** | Single self-contained `.html` file per flagship (`br2049.html`, `arrakeen.html`) plus matching lightweight edition (`br2049-mobile.html`, `arrakeen-mobile.html`). | Opens directly from disk or static HTTP server. |
| **Zero External Dependencies** | Zero JS/CSS libraries, zero PNG/EXR/HDR textures, zero MP3/WAV audio files, zero web fonts, zero CDNs. | `Select-String` finds zero `https?://` asset refs; browser network log shows **only** the single local HTML request (HTTP 200). |
| **Rendering Pipeline** | WebGL 2 (`GLSL ES 3.00`), fullscreen triangle (`gl_VertexID`), `RGBA16F` HDR FBOs with automatic safe `RGBA8` fallback. | `gl.checkFramebufferStatus` checked; zero WebGL warnings/errors. |
| **Post-Processing** | Multi-scale HDR bloom pyramid (firefly-safe tent/Dual-Kawase filter), physically motivated ACES Filmic tone mapping, subtle optical edge dispersion, gentle vignette, 1-LSB sky dithering, optional temporal stabilization (auto-dampened during camera motion to prevent ghosting). | No clipped whiteout skies, no 8-bit sky banding, no double-edge ghosting on sharp silhouettes. |
| **Procedural Web Audio** | 100% native Web Audio API: multi-voice environmental soundbeds, procedurally generated stereo convolution reverb IR, dynamic camera/event modulation, lazy-initialized on first user gesture. | Audio toggles cleanly via `M` and top-right icon with zero autoplay errors. |
| **Adaptive Performance** | Auto resolution scaling **ON by default** (EMA frame-time hysteresis), plus explicit `Auto` / `Perf` / `Native` / `High` presets and FPS caps (`Display`, `90`, `60`, `30`). | Targets fluid laptop frame rates while scaling up cleanly on discrete GPUs. |
| **Endless Procedural Traversal** | Seamless infinite motion using exact periodic or integer-cell-hashed camera-relative coordinates (no float32 jitter after hours of travel, no visible loop seams). | Visual continuity verified across large Z/X offsets. |
| **Mobile Companion** | Dedicated lightweight `*-mobile.html` sharing the same visual soul with tuned raymarch budgets, streamlined bloom, and touch-first controls (drag, pinch-zoom, double-tap HUD). | Tested live at `390×844` mobile viewport. |

---

## 3. Mandatory HUD & UX Contract

All flagship files share a cohesive, **ASTRA-grade minimalist glassmorphic interface** (hairline borders, translucent dark obsidian pills, inline SVGs, zero external fonts, never obstructing the hero composition):

- **Top-Left**: Custom inline SVG mark + wide-tracked title wordmark + clickable **world-state pill** (`K` instant visual comparison toggle).
- **Top-Right**: Live **`FPS`** pill with color-coded status dot + 4-icon action bar: Audio (`M`), Clean synchronous PNG Snapshot (`P`), Fullscreen (`F`), Hide HUD (`H`).
- **Bottom-Left**: Camera Views popover (`1–9, 0`) listing **10 curated theatrical presets** with key badges and short subtitles.
- **Bottom-Center**: Prominent cream Play/Pause (`Space`) button + Cinematic Tour (`T`), Signature World Event (`E`), Traversal Mode Toggle (`O`), Reset Camera (`R`), Visual Settings drawer, Controls & Craft (`?`) drawer.
- **Bottom-Right**: Live camera telemetry (altitude/eye height, pitch, zoom, heading or speed).
- **Visual Settings Drawer**: Palette selector (5 curated theatrical grades), look/atmosphere sliders, physics/simulation controls, camera roll, quality presets, FPS cap, live render resolution/HDR readout, and direct link to `*-mobile.html`.
- **Controls & Craft (`?`) Drawer**: Complete mouse/touch/keyboard reference, honest explanation of procedural systems, and curated experiments to try.
- **Interactions**: Left-drag look/orbit, right-drag roll, `Shift + drag` shift/pan, wheel/pinch zoom, arrow keys fine nudge, `Escape` closes drawers, double-click canvas restores hidden HUD, `V` toggles heavy atmospheric extras for clarity/perf comparison.

---

## 4. Photorealism Expectations & The Strict Anti-Slop Checklist

### Required Visual Pillars (All Must Pass)
1. **Dynamic Range & Exposure Discipline**: Deep, rich darks (true obsidian/wet-concrete blacks) contrasted against controlled, jewel-bright practical light cores. Bright signs/windows/suns peak cleanly in HDR and bloom softly—never bleaching the frame to flat white or grey.
2. **Macro → Meso → Micro Scale Hierarchy**: Every scene MUST read as believable **real-world scale**:
   - *Macro*: Monumental silhouettes establishing awe and depth separation.
   - *Meso*: Architectural ribs, slabs, recesses, overhangs, trusses, struts, ledges, conduits.
   - *Micro*: Formwork seams, surface streaks, individual lit/unlit interior rooms, puddle masks, ripple rings, dust grain, rain streaks.
3. **PBR Material Separation**: Wet asphalt, standing mirror puddles, raw brutalist concrete, brushed/oxidized metal, glowing frosted glass, and dry stone/sand MUST visibly differ in albedo, Fresnel reflectivity, roughness, and normal detail.
4. **True Volumetric Light Transport**: Smog, haze, dust, and light shafts respond to *actual* light direction, distance, and height—never a flat uniform fog wash.
5. **Silhouette Integrity**: Crisp, grounded architectural edges and peaks with zero raymarch overshoot, zero floating specks, zero torn stair-step edges, and zero discontinuous cell boxes.
6. **Grounded Reflections & Contact Shadows**: Raymarched or analytic reflections must show real surrounding geometry and emissive sources (occluded by buildings/cliffs), with ambient occlusion darkening crevices, curbs, bases, and ledges.
7. **Living Atmosphere**: Continuous organic motion even when camera travel is paused—rain, drifting steam, flickering fixtures, moving vehicles/ships, rippling puddles, shifting haze, or rolling dust veils.

### BANNED Visual Artifacts ("Instant Fail" Gates)
Any screenshot exhibiting ANY of the following **fails review** and MUST be fixed before advancing:
- **Flat untextured primitive boxes** pretending to be skyscrapers without recessed depth, structural ribs, window parallax, or rooftop detail.
- **Cartoonish rainbow "synthwave" neon soup** (oversaturated purple/cyan washing every wall equally with no dark concrete shadows).
- **Smooth/blobby geometry** lacking sharp bevels, hard architectural angles, or rock/concrete crispness.
- **Blown-out white clipping** across sky, water, or major light fields.
- **Floating raymarch fragments, detached specks, or discontinuous cell walls** along any silhouette.
- **Uniform foggy mud** washing out foreground black levels and contrast.
- **Noticeable periodic tiling / circular noise craters / stippled hatch bands / screen-space slice lines.**
- **Double-edge temporal ghosting** on crisp foreground silhouettes during normal playback.
- **Static dead world** where pausing traversal leaves the image feeling like a still JPG.

---

## 5. Strict Agent Operating Guidelines & Persistence Protocol

Future agents working in this repository MUST obey these rules strictly:

1. **The Persistence Mandate — Never Stop at v1**:
   - Building a compiling first version is **Iteration 1**, NOT completion.
   - Follow the structured multi-pass escalation roadmap in the active feature plan (`v1` → `v10+`).
   - Do not ask the user to accept mediocre early geometry, flat lighting, or fake reflections as "good enough for WebGL." Push the shader math harder, split complex detail into cleaner helper functions, and iterate relentlessly.
2. **Reference-Driven Critique Every Pass**:
   - Capture live browser screenshots at **native desktop (`1280×800`)** across multiple presets, palettes, and world events (plus `390×844` for mobile).
   - Compare directly against the pinned visual reference library in [BLADERUNNER_2049_PLAN.md](BLADERUNNER_2049_PLAN.md) Section 1B (4 uploaded stills covering scanline holograms, colored fog halation, backlit cloud canyons, coral stepped skylines, LED pixel-matrix walls, micro-window pinpoints, thin antenna masts, and solid hero Spinners).
   - **ACTUALLY INSPECT** every screenshot using `read_file` — never claim a page "looks good" based on code or subagent text alone.
   - Grade each pass honestly against Section 4's pillars and banned-artifact list, logging **exact defects spotted** in `ITERATION_LOG.md`.
3. **One Honest Problem List Over Marketing Fluff**:
   - Be ruthlessly self-critical. If a facade looks flat, a puddle reflection looks muddy, rain looks like diagonal lines pasted on screen, or lighting lacks Deakins contrast, write that down plainly and fix the root mathematical cause.
4. **Preserve Exact Working Architecture**:
   - Never break existing files (`index.html`, `mobile.html`) when building new showcases.
   - Keep zero external dependencies and clean error-free console/WebGL state at every milestone.
   - Keep `ITERATION_LOG.md` updated after every visual verification cycle so progress survives server restarts and new conversations.
5. **User References & Check-Ins**:
   - If the user provides reference stills, cinematography notes, or screenshots of specific artifacts, treat them as ground-truth targets for the next pass.
   - When an architectural trade-off or aesthetic fork arises (e.g., raymarch step budget vs facade complexity, or palette bias), escalate clearly with screenshots and concrete options rather than guessing.

---

## 6. Project Roadmap & Phase Ownership

| Phase | Deliverables | Status | Notes |
|---|---|---|---|
| **Baseline** | `index.html`, `mobile.html` (BOREALIS) | Complete | Reference foundation; lessons captured above. |
| **Phase 1 (Focus)** | `br2049.html`, `br2049-mobile.html` | **Planned — Ready to Build** | See [BLADERUNNER_2049_PLAN.md](BLADERUNNER_2049_PLAN.md). |
| **Phase 2 (Next)** | `arrakeen.html`, `arrakeen-mobile.html` | Queued Behind Phase 1 | See [ARRAKEEN_DUNE3_ROADMAP.md](ARRAKEEN_DUNE3_ROADMAP.md). |
| **Tracking** | `ITERATION_LOG.md` | Active | Updated after every visual verification pass. |
