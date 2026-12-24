# Phase 2 Roadmap — `arrakeen.html` (Arrakeen City — Dune: Part Three)

> **Status:** **Queued Behind Phase 1 (`br2049.html` + `br2049-mobile.html`) Sign-Off**  
> **Planned Deliverables:** `c:\Code\HDBrowser\arrakeen.html` + `c:\Code\HDBrowser\arrakeen-mobile.html`  
> **Master Standards:** [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md)

---

## 1. Purpose
Do **NOT** start implementing `arrakeen.html` until Phase 1 (`br2049.html`) passes its `v10` visual and QA gates and receives user approval. This document preserves the creative direction, technical approach, and requirements so Phase 2 starts seamlessly with zero lost context.

---

## 2. Visual Vision — Monumental Scorched Brutalism
Inspired by *Dune* / *Dune: Part Two* / *Dune: Part Three (Messiah)* cinematography (Denis Villeneuve / Greig Fraser):
- **Scale Beyond Comprehension**: Kilometers-wide sloped brutalist Imperial sandstone architecture (Arrakeen Grand Citadel, Paul's towering monolithic palace walls, vast terraced ceremonial plazas, gargantuan recessed wedge portals, colossal battered buttresses) anchored by the jagged towering **Shield Wall** mountain range.
- **Scorching Atmospheric Physics**:
  - Rayleigh + heavy mineral-dust Mie scattering under a blazing low pale-gold desert sun (creating crisp directional light shafts carving across monumental walls and deep cool-slate shadows).
  - Ground-hugging blowing sand veils gliding continuously across stone terraces and dunes.
  - Subtle shimmering thermal **heat haze distortion** rising off sun-baked plazas toward the distant Shield Wall.
- **Living Desert World**:
  - Distant & midground **ornithopter silhouettes** gliding/banking across sunlit canyon dust lanes with subtle wingbeat shimmer.
  - Sparse monumental banner standards/braziers or drifting ceremonial dust plumes anchoring human scale inside vast plazas (tiny stairways, colossal colonnades, massive wind-carved dune drifts abutting straight brutalist slabs).
  - Crisp wind-rippled sand micro-normals colliding naturally with sharp sculpted rock & concrete geometry.

---

## 3. Planned Signature Systems

### Endless Traversal & Presets (`1–9, 0`)
- Seamless **ceremonial approach / elevated aerial glide** along monumental causeways flanked by giant brutalist monoliths and terraced sandstone cliffs leading endlessly toward successive citadel plazas and Shield Wall gaps.
- Planned presets: `01 Imperial Approach`, `02 Plaza Level`, `03 Colonnade Shadow`, `04 Shield Wall Rim`, `05 Ornithopter Flight`, `06 Citadel Crest`, `07 Heat Horizon` (ultra-wide), `08 Telephoto Monoliths`, `09 Still Terrace`, `00 Dune Drift`.

### Interactive Events & Palettes
- **`E` Key — Coriolis Spice Sandstorm Surge**: Approaching towering wall of ochre dust, rapidly falling solar visibility, roaring multi-band desert wind, intense amber backlit scatter, shimmering airborne spice-gold motes.
- **`K` Key — Instant Compare**: High-Noon Scorching Clarity ↔ Golden Coriolis Dust Storm (or Solar Eclipse / Blue Hour over Arrakeen).
- **5 Curated Palettes**: `Imperial Noon`, `Spice Gold`, `Coriolis Storm`, `Two Moons Night`, `Caladan Haze` (cool stark overcast slate-sand).

### Procedural Web Audio (Hans Zimmer–Inspired)
- Deep bowed-metal / sub-bass Imperial horn drones (`D1` / `A1` / `F2` detuned brassy harmonics) in a cavernous 5s procedural canyon convolution reverb.
- Expressive breathy procedural desert duduk-like formant lead swells (sparse, reverent, slow).
- Layered dry desert wind whistling across angled sandstone edges + fine sand-grain hiss on terraces.
- Faint rhythmic distant percussive pulse & fluttering ornithopter wing-rotor passbys.

---

## 4. Planned Technical Notes & Carry-Over
- Reuse the hardened **HDBrowser core framework** proven in `br2049.html` (glassmorphic HUD, `RGBA16F` HDR + `RGBA8` fallback, auto-resolution EMA scaler, ACES filmic grading, PNG snapshot, audio engine boilerplate).
- Key shader focus unique to Arrakeen: **monumental hard-edged sloped SDF planes** (avoiding curved/blobby approximations), **single-scatter dust light shafts & deep shadowed sandstone ambient occlusion**, and **sharp wind-rippled sand vs carved stone PBR contrast**.
- Execute the same disciplined `v1` → `v10` visual verification & screenshot critique loop logged in [ITERATION_LOG.md](ITERATION_LOG.md).
