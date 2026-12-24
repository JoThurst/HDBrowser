# Phase 1 Escalation Plan — `br2049.html` Instant-Boot + `v21` → `v30` (GPU PBR Material & Cinema Realism Overhaul)

> **Goal:** Eliminate the `30s` cold `file://` shader-compile stall down to **`<= 6s` (target `2.5–5.0s`)**, and dial architectural material realism up to maximum inside a single zero-dependency GPU-based HTML file.  
> **Deliverables:** Upgraded `c:\Code\HDBrowser\br2049.html` + synced `c:\Code\HDBrowser\br2049-mobile.html`  
> **Master Standards:** [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md) · **Tracking:** [ITERATION_LOG.md](ITERATION_LOG.md)

## Root Causes Diagnosed (v20)
1. **Load-Time Stall (`30.0s` cold `file://`):** Monolithic `2,435`-line `SCENE_FS` caused D3D11 FXC to spend `27.8s` compiling a single shader. Splitting into modular deferred passes (`GBUFFER_FS` + `SHADE_FS` + `ATMO_FS`) plus `KHR_parallel_shader_compile` drops compile time to `~2.5–5.0s` with zero UI freeze.
2. **CG / "Missing Realism" Buildings:** 2–3 octave inline `noise2`/`fbm3` cannot reproduce photographic concrete porosity, cracks, board grain, tie-rod rust bleeds, brushed metal wear, or wet asphalt micro-glint without exploding compile time. GPU-baked mipmapped `1024×1024` PBR texture atlases (`16×` AF, baked in `< 50 ms` at startup) + dual-lobe wet clearcoat GGX + half-res GTAO + rain-beaded glass + pure-vector Canvas2D cyberpunk sign/LED atlas solve both speed AND photorealism simultaneously.

## 10-Iteration Roadmap (`v21` → `v30`)
- **v21:** Instant-Boot Multi-Pass Deferred WebGL 2 Pipeline (`GBUFFER_FS` 3-MRT + `SHADE_FS` + `ATMO_FS`) + `KHR_parallel_shader_compile`. Gate: `tBoot <= 6.0s`, `>= 90 FPS`, `glErr=0`.
- **v22:** GPU-Synthesized Mipmapped PBR Material Texture Suite (`16×` AF): `texConcreteData/Norm`, `texMetalData/Norm`, `texRoadGlassData/Norm`, `texCloudNoise`, dual-scale anti-tiling UV blending.
- **v23:** Dual-Lobe Wet Clearcoat GGX PBR + Micro-Specular Asphalt & Cracked Sidewalk Slabs (+ dry silt in `Vegas Dust`).
- **v24:** Half-Res Screen-Space Contact Ambient Occlusion (`SSAO_FS` + Bilateral Blur).
- **v25:** Rain-Beaded Glass, Condensation Edges, Textured Cluttered Interiors & Kilometer Micro-Window Pinpoints (Ref 3/4).
- **v26:** Pure-Vector Canvas2D Cyberpunk Signage Atlas (`1024×1024`), Colossal Physical LED Pixel-Matrix Video Walls (Ref 4) & Localized Colored Fog Halation (Ref 1/2).
- **v27:** Sculptural `texCloudNoise` Backlit Volumetric Cloud Canyon (Ref 2), Refined 3D Scanline Joi Hologram (Ref 1) & Rooftop Antenna Needle Forests (Ref 3).
- **v28:** Solid Dark-Metallic Hero Banking Spinners (Ref 2/4), Curbside Micro-Life & Physically Backlit Rain.
- **v29:** Anamorphic Cinema Streaks, 35mm Film Halation, 5-Palette Re-Grade & Ruthless 12+ Shot Critique (`v29a` → `v29b`).
- **v30:** Final Cold-Load QA, Full Interaction Audit, `0` External URL Audit & Lightweight `br2049-mobile.html` Sync (`390×844`).
