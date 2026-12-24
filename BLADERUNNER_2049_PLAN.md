# Phase 1 Plan — `br2049.html` (Blade Runner 2049 Procedural Walking Cityscape)

> **Deliverables:** `c:\Code\HDBrowser\br2049.html` (flagship desktop) + `c:\Code\HDBrowser\br2049-mobile.html` (lightweight mobile/iGPU)  
> **Master Standards:** [PROJECT_REQUIREMENTS.md](PROJECT_REQUIREMENTS.md)  
> **Core Goal:** Walk endlessly at human eye-level down a monumental, rain-drenched, Roger Deakins–lit brutalist cyberpunk boulevard with mirror puddles, recessed architectural depth, volumetric smog and searchlights, towering translucent holograms, flying Spinner traffic, and Vangelis/Wallfisch-inspired procedural Web Audio.

---

## 1. Creative Direction & Roger Deakins Visual Bible

### What It MUST Feel Like
- **Monumental, oppressive, damp, cinematic neo-noir** — the overwhelming scale of *Blade Runner 2049* (Los Angeles 2049 rain streets, Wallace monolith silhouette, Las Vegas amber dust, Chinatown wet neon alleys).
- **Restraint beats rainbow clutter.** 70% of the frame should be rich wet charcoal concrete, deep shadow wells, slate-blue smog, and dark mirror asphalt. Glowing light sources (sodium streetlamps, recessed shop windows, vertical signage, sweeping searchlights, giant translucent holograms, Spinner headlights) act as **surgical islands of luminance and reflected color**.

### What It MUST NOT Feel Like
- NOT cheesy pink-and-cyan "outrun / vaporwave" grid neon.
- NOT flat rectangular boxes with random squares painted on them.
- NOT a bright foggy wash where blacks lift to milky grey.
- NOT a sterile empty street — steam grates, curbs, bollards, puddles, falling rain, glowing stalls, distant traffic, and overhead light beams must ground human scale immediately.

### Curated 5-Palette Grading System
| # | Palette | Atmosphere & Lighting Story | Key Accent Roles |
|---|---|---|---|
| 1 | **2049 Rain** *(Default)* | Cold slate-teal wet concrete, polluted dark amber-blue smog deck, high-contrast shadow troughs | Warm sodium/tungsten key, icy cyan scanline holo, crimson neon fog halation |
| 2 | **Vegas Dust** | Iconic 2049 radioactive burnt-orange dust atmosphere (`K` instant compare target) | Dense amber scattering, charcoal silhouettes, faint pale-gold sun break |
| 3 | **Coral Smog** *(Ref 3)* | Warm dusty coral-rose / salmon smog horizon dissolving 3–4 stepped skyline depth tiers | Deep indigo brutalist towers, electric-blue vertical banners, tiny amber pinpoints |
| 4 | **Chinatown Downpour** *(Ref 2)* | Dense wet market canyon alive with backlit cyan mist, crimson & magenta skyscraper signage | Intense multi-colored puddle reflections, sculptural glowing cloud banks |
| 5 | **Noir 1982** *(Ref 4)* | Pitch-black night void, colossal LED pixel-matrix facade wall, stark industrial dome glow | Crisp micro-window pinpoints, blazing white/red/blue Spinner flares |

---

## 1B. Reference Visual Breakdown & Design Impact

Four user-provided stills are pinned as **ground-truth art-direction targets** for `br2049.html` (compare live screenshots against these directly during `v4`–`v9` and `v13`–`v20` critiques):

| Ref | Pinned Source Path | Signature Visual Takeaways | Direct Shader / Asset Impact |
|---|---|---|---|
| **Ref 1** | `C:/Users/Jordan/.gemini/antigravity/brain/026ddfe9-21f6-4827-885d-800147652c14/.user_uploaded/media_1798069852415_fd76e0e3.jpg` | Rainy rooftop/street ledge; giant horizontal-scanline cyan hologram; crimson script neon pouring huge colored halation clouds into cold teal smog; dark brutalist facade with mounted glyph letters over backlit strip; thin foreground vertical steel pole/masts slicing across haze. | Drives **scanline-sliced translucent cyan hologram**, **large localized colored fog halation clouds** around bright signage, **dark backlit facade strips**, and **razor-thin foreground poles/masts** slicing across glowing smog. |
| **Ref 2** | `C:/Users/Jordan/.gemini/antigravity/brain/026ddfe9-21f6-4827-885d-800147652c14/.user_uploaded/media_1798069874723_d71f6928.jpg` | Deep vertical megacity canyon; sculptural drifting mid-altitude volumetric smog clouds backlit cyan from street level and warm red/magenta from tall vertical skyscraper signs; dark solid Spinner silhouette gliding through mist. | Drives **mid-altitude drifting volumetric cloud banks** lit dynamically by street/sign color bounce, deep vertical canyon framing, and **chunky dark metallic hero Spinner silhouette** suspended inside the mist. |
| **Ref 3** | `C:/Users/Jordan/.gemini/antigravity/brain/026ddfe9-21f6-4827-885d-800147652c14/.user_uploaded/media_1798069894672_5d0c5ea7.jpg` | Warm dusty coral-rose/salmon smog horizon dissolving 3–4 stepped skyline depth tiers; tall central tapered obelisk with electric-blue vertical Katakana banner; pixel-grid cyber-billboard; dense rooftop antenna needles; tiny amber/red micro-window pinpoints; boxy flying hover-craft. | Drives the **`Coral Smog` palette**, **3–4 stepped atmospheric skyline depth bands**, **central tapered obelisk with vertical electric-blue glyph banner**, **dense rooftop antenna needle forests**, and **tiny 1–2 px warm micro-window pinpoints**. |
| **Ref 4** | `C:/Users/Jordan/.gemini/antigravity/brain/026ddfe9-21f6-4827-885d-800147652c14/.user_uploaded/media_1798069905088_dc82c7be.jpg` | Pitch-black 1982 noir night void; colossal curved facade LED pixel-matrix billboard (visible grid of glowing micro-bulbs, dark structural mullions, perimeter chase lights); razor-tiny pinpoint building lights establishing kilometer scale; distant smoky industrial dome glow; solid hero Spinner banking past with blazing searchlight/thruster flares. | Drives the **`Noir 1982` palette**, **physical LED pixel-matrix video walls** (micro-bulbs + dark mullions + perimeter chase bulbs), **kilometer-scale 1–2 px window pinpoints**, **distant backlit industrial glow**, and **banking hero Spinner with blazing twin thrusters + red/blue strobe flares**. |

### Key Technical Upgrades Unlocked by These References
1. **Physical LED Video-Wall & Scanline Hologram Shader**: Giant billboards must render crisp procedural pixel-matrix bulbs, dark structural mullions, and animated perimeter chase lights (Ref 4) alongside translucent horizontal-scanline cyan holograms (Ref 1) — never flat glowing rectangles.
2. **Colored Local Volumetric Fog Halation & Cloud Plumes**: Add mid-altitude drifting sculptural smog banks (Ref 2) plus generous localized colored halation clouds spilling out of crimson, cyan, and electric-blue signage into adjacent fog (Ref 1, 2, 3).
3. **Scale-Selling Micro-Window Pinpoints & Antenna Needle Forests**: Seamless distance LOD transitioning from close recessed street-level window bays to razor-tiny 1–2 px amber/white/red pinpoint grids on mid/far towers (Ref 3, 4), topped with thin vertical poles, foreground masts, and rooftop antenna needles slicing across backlit haze (Ref 1, 3).
4. **Solid Hero SDF Spinners**: Beyond distant moving traffic light streams, raymarch 1–2 chunky dark metallic **hero Spinner silhouettes** with subtle panel bevels, glowing twin rear/belly thrusters, red/blue strobes, and blazing volumetric headlight flares (Ref 2, 3, 4).

---

## 2. Endless Procedural World Architecture (Macro → Meso → Micro)

### Seamless Endless Coordinate System
- Primary walking corridor runs down the `-Z` axis with camera position decomposed into **integer block index + fractional local offset** (or exact periodic world wrap `PERIOD = 1024.0` using integer-period hashes/cells) so precision stays razor-sharp even after walking for **hours**.
- Side alleys branch perpendicular to the boulevard between city blocks, revealing glowing cross-streets, steam pockets, and deep parallax recesses rather than solid continuous walls.

### Multi-Tier Architectural Grammar
1. **Macro Silhouette Layer (Scale: 150m–800m)**:
   - Far-horizon **colossal tapered brutalist pyramid/ziggurat megatowers** (Tyrell/Wallace scale) rising out of the smog deck with subtle diagonal structural ribs and sparse aviation warning strobes.
   - Mid-tier canyon-defining brutalist towers flanking left and right with **varied heights, setbacks, cantilevered upper volumes, and beveled chamfers** (deterministic block hash selects among ≥ 4 distinct tower archetypes so the skyline never feels copy-pasted).
   - Overhead **elevated skybridges, heavy monorail girders, and cross-street conduit trusses** framing upper perspective layers.
2. **Meso Facade Layer (Scale: 2m–30m)**:
   - **Recessed structural bay grids**: vertical concrete pilasters, horizontal spandrel slabs, deep-set window bays (actual geometric depth via SDF or ray-plane recess offset — NEVER flat sticker decals!).
   - **Street-level arcades & storefronts**: sheltered wet recessed colonnades, warm tungsten interior booths, slanted rain-slicked awnings, glowing vertical procedural lightbox signs (crisp procedural glyph strokes — zero garbled noise blobs!), and exterior HVAC/duct boxes + vertical pipe runs.
   - **Rooftop silhouette greebles**: dense forests of razor-thin vertical antenna needles, dish masts, cooling towers, blinking red aviation beacons, and ultra-thin foreground vertical poles slicing across backlit smog (Ref 1, 3).
3. **Micro Street-Level Layer (Scale: 5cm–2m)**:
   - **Raised beveled sidewalks & curbs** flanking a multi-lane wet asphalt boulevard.
   - **Street-scale anchors**: dark metallic bollards, crosswalk/lane-marking paint (worn & faded in patches), drainage grates venting rising lit steam plumes, streetlamps with physical hooded fixtures casting real downward pools of light.
   - **Procedural rain-stained concrete**: vertical dark water-runoff streaks below ledges, horizontal formwork panel seams, chipped curb darkening, dark recessed facade strips with mounted glyph letters over backlit bands (Ref 1), and strong ambient occlusion at wall-to-ground contacts.

---

## 3. Materials, Reflections & Volumetric Light Transport

### Wet Asphalt & Mirror Puddle PBR
- Procedural asphalt macro-variation + fine aggregate normal micro-bump.
- **Smooth puddle mask** driven by low-frequency height depressions near curbs and tire ruts:
  - *Damp asphalt*: roughness `~0.28–0.45`, subtle anisotropic specular streaks toward streetlights & signage.
  - *Standing puddles*: mirror-flat (`roughness ≈ 0.02`), slight dark water absorption, subtle chromatic oil-sheen edge tint, and **animated concentric raindrop ripple rings** spawned stochastically across the puddle mask!
- **Real Reflections**: Cast reflected rays off wet road/puddles to sample **true building silhouettes, lit interior window bays, glowing vertical signage, overhead holograms, and moving Spinner tail/headlights** — NOT a fake inverted gradient!

### Volumetric Smog, Cloud Banks, Searchlights & Billboards
- **Layered Polluted Smog & Sculptural Cloud Plumes**: Height-exponential street haze mixed with **sculptural drifting mid-altitude volumetric cloud banks** backlit cyan from street corridors and warm red/magenta/amber from skyscraper signs (Ref 2), plus 3–4 distinct stepped skyline depth silhouettes vanishing into horizon haze (Ref 3).
- **Colored Local Volumetric Fog Halation**: Bright crimson, cyan, and electric-blue signs radiate soft wide colored halation clouds directly into neighboring smog so light physically inhabits the damp air (Ref 1, 2, 3).
- **Real Volumetric Light Cones**: 2–3 sweeping aerial searchlights + streetlamp cones + Spinner headlight beams integrated along the camera ray with **soft Mie-like forward scatter** and subtle animated dust/rain density modulation.
- **Physical LED Pixel-Matrix Billboards & Scanline Holograms**:
  - **Colossal LED Video Walls (Ref 4)**: Built from visible grids of micro-bulbs, dark structural steel mullions, perimeter chase lights, and subtle high-contrast animated graphics/portraits/glyph bands.
  - **Translucent Scanline Holograms (Ref 1)**: Giant hovering translucent cyan/amber projections with razor-crisp **horizontal scanline slicing, chromatic aberration fringe, Fresnel edge glow, subtle glitch pulses, and additive volumetric spill** lighting nearby mist and wet ledges.
- **Window LOD — Recessed Bays to Micro-Pinpoints**: Close street-level window bays render deep recessed interiors with parallax and realistic occupancy (~20–35% lit); mid/far megatowers seamlessly transition into dense **1–2 px warm-amber, white, and red micro-window pinpoints** establishing true kilometer scale (Ref 3, 4).

### Living Rain, Steam & Solid Hero Spinner Traffic
- **Multi-Plane Parallax Rain**: 3–4 depth layers of fine angled falling rain streaks (near fast blurred streaks, mid crisp streaks, distant hazy veil) **selectively illuminated** when passing in front of lamps, holograms, or searchlights.
- **Sidewalk Steam Vents**: Rising turbulent wispy volumetric steam columns drifting out of street grates, tinted warmly/coolly by adjacent signage.
- **Solid Hero SDF Spinners + Aerial Traffic Lanes**: Dedicated high-altitude aerial lanes (red twin taillights receding, cool white/amber headlights approaching, boxy hover-crafts in mid-distance per Ref 3) **plus 1–2 chunky solid dark metallic SDF hero Spinners** banking smoothly past towering billboards/mist with glowing twin thrusters, red/blue strobes, and blazing volumetric headlight flares (Ref 2, 4).

---

## 4. Procedural Walking Camera, Interactive Modes & Presets

### Grounded Endless Walk (Default ON)
- Natural human pace (`~1.35 m/s` at eye height `1.72m`) with subtle double-frequency vertical stride bob, gentle lateral sway, slight horizon breathing, and damped manual free-look.
- **`O` key** toggles between **Walking** and **Standing in the Rain** (camera freezes position while rain, ripples, steam, holograms, searchlights, and Spinners continue endlessly).
- **`E` key — Spinner Low-Pass Flyby & Acid Squall**: Triggers a dramatic 12-second sequence where a twin-beam Spinner screams low down the boulevard with sweeping volumetric searchlights raking wet facades and puddles, brief power-grid flicker across nearby neon, intensified rain, and a Doppler turbine audio roar.
- **`K` key — Instant Atmosphere Compare**: Swaps instantly between **2049 Rain** (cold wet noir street) and **Vegas Dust** (radioactive burnt-orange haze) from the exact same street position and angle.

### 10 Curated Camera Presets (`1–9, 0`)
| Key | Name | Composition & Intent |
|---|---|---|
| `1` | **Boulevard Walk** *(Default)* | Human eye-level (`1.72m`) rain walk framed by brutalist facades, glowing storefronts, mirror puddles & towering distant pyramid monolith. |
| `2` | **Puddle Mirror** | Ultra-low (`0.22m`) curb angle showcasing razor-sharp puddle reflections & raindrop ripple rings. |
| `3` | **Alleyway Market** | Tight side-alley corridor dense with steam vents, hanging vertical lightboxes & wet awnings. |
| `4` | **Billboard Flyby** *(Ref 4)* | Mid-air noir framing alongside a colossal LED pixel-matrix facade wall as a hero Spinner banks past with blazing flares. |
| `5` | **Canyon Drop** *(Ref 2)* | High vertical canyon plunge looking down through cyan/magenta backlit drifting cloud banks onto a gliding dark Spinner. |
| `6` | **Rooftop Hologram** *(Ref 1)* | Rainy rooftop ledge framed past thin vertical steel poles toward a giant scanline cyan hologram & crimson neon halation. |
| `7` | **Coral Skyline** *(Ref 3)* | Elevated panoramic view of stepped towers, central obelisk banner, antenna needle forests & hover-craft in coral smog. |
| `8` | **Anamorphic Telephoto** | Compressed `2.1×` zoom stacking streetlamps, steam, signage & distant monoliths into dense layers. |
| `9` | **Rain Watch** | Stationary sheltered doorway viewpoint for meditative ambient rain & soundscape watching. |
| `0` | **Endless Patrol** | Slow moody nocturnal cruise hovering just above the wet boulevard centerline (`2.8m`). |

---

## 5. Procedural Web Audio Soundscape (Vangelis / Wallfisch Inspired)

Zero external audio files — 100% Web Audio API synthesized in real time:
1. **CS-80 Analog Brass / Pad Drone**: Detuned sawtooth/triangle voices through a slow-breathing resonant low-pass filter, pitched in a dark brooding minor/Lydian chord, routed into a **4.5s procedural dark-hall stereo convolution reverb**.
2. **Multi-Layer Rain Engine**:
   - Fine drizzle air hiss (high-shelf filtered noise).
   - Broadband asphalt patter (bandpass stereo noise dynamically modulated by squall intensity).
   - Stochastic close puddle drips & hollow metallic awning taps.
3. **Stride-Synchronized Wet Footsteps**: Filtered transient splashes synced to the walking camera bob phase (automatically muted when standing still with `O` or at elevated presets!).
4. **Megacity Sub-Rumble & Distant Foghorn**: Ultra-low industrial harmonic rumble plus occasional slow ominous distant brass foghorn swells.
5. **Doppler Spinner Flyby & Ballast Buzz**: Triggered automatically on `E` (and rare ambient distant passes) — swept bandpass turbine noise + resonant whine panning left-to-right with pitch Doppler shift.

---

## 6. 10-Iteration Visual Escalation Roadmap (`v1` → `v10`)

Each pass MUST be verified with live browser screenshots inspected via `read_file` and logged honestly in [ITERATION_LOG.md](ITERATION_LOG.md). **No skipping ahead past failing gates.**

| Pass | Milestone Focus | Strict Pass/Fail Visual Gate |
|---|---|---|
| **v1** | **Core Boulevard SDF, Block Archetypes & Walk Camera** | Clean endless street canyon, raised sidewalks, curbs, varied flanking tower heights, far pyramid monolith silhouette, working eye-level walk camera, zero shader errors, zero floating fragments. |
| **v2** | **Multi-Tier Brutalist Facades, Micro-Pinpoints & Antenna Needles** | Zero flat boxes: recessed window bays at street level seamlessly transitioning to dense 1–2 px warm amber/red pinpoint grids at distance (Ref 3, 4), structural ribs, arcades, skybridges, dense rooftop antenna needle forests & foreground poles (Ref 1, 3). |
| **v3** | **Wet Asphalt PBR, Puddle Reflections & Raindrop Ripples** | Distinct contrast between damp asphalt and mirror-flat puddles; puddles reflect actual buildings, lights & skyline; visible concentric animated raindrop ripple rings; clean contact AO at curbs/walls. |
| **v4** | **Volumetric Smog, Cloud Banks & Colored Signage Halation** | Deep dark foreground preserved; layered height-exponential smog + sculptural mid-altitude cyan/red backlit cloud plumes (Ref 2); localized colored fog halation around bright signs (Ref 1); streetlamps & sweeping searchlights slice cleanly without white clipping. |
| **v5** | **LED Pixel-Matrix Billboards, Scanline Holograms & Hero Spinners** | Crisp physical LED video walls with micro-bulbs, dark mullions & chase lights (Ref 4); translucent horizontal-scanline cyan holograms (Ref 1); vertical Katakana-style obelisk banners (Ref 3); 1–2 chunky solid dark metallic SDF hero Spinners with thruster/headlight flares + traffic lanes (Ref 2, 4). |
| **v6** | **Lit Multi-Plane Rain Streaks & Sidewalk Steam Vents** | Multi-depth angled rain streaks catch light realistically near lamps/holograms (invisible clutter in deep dark areas); rising turbulent steam columns drift smoothly from curb grates. |
| **v7** | **Anamorphic Bloom, Filmic Grading & 5 Ref-Aligned Palettes** | Subtle horizontal anamorphic streak/bloom on bright practicals; clean ACES grading; all 5 palettes (`2049 Rain`, `Vegas Dust`, `Coral Smog`, `Chinatown Downpour`, `Noir 1982`) match reference color/exposure stories faithfully. |
| **v8** | **Procedural Web Audio, Walk Sync & World Events (`E`/`K`)** | Audio bed sounds lush & cinematic; wet footsteps match walk bob & mute when standing/elevated; `E` triggers full Spinner low-pass + squall + Doppler audio; `K` swaps Rain ↔ Vegas Dust seamlessly. |
| **v9** | **Ruthless Photorealism Critique & Micro-Detail Polish** | Full multi-preset screenshot audit (`1, 2, 3, 4, 5, 6, 8` + palettes); fix every single remaining defect (silhouette aliasing, tiling, flat areas, exposure flaws, ghosting, lighting ratios) — repeat `v9b/v9c` as needed! |
| **v10** | **Adaptive Scaling, Full QA & `br2049-mobile.html`** | Verified auto-resolution scaling, `Perf`/`Native`/`High`, FPS caps, PNG snapshot (`P`), zero console errors, zero external requests; build & verify lightweight `br2049-mobile.html` at `390×844`. |

---

## 7. Performance & Shader Budget Architecture

To keep real-time raymarching smooth on laptops while looking theatrical on discrete GPUs:
- **Analytic + Hybrid Raymarching**: Intersect the ground plane (`y = 0`) and raised curb/sidewalk planes efficiently; use hierarchical bounding boxes / cell-stepping DDA across city blocks so rays never waste steps marching empty canyon air.
- **Distance-Aware LOD**: Drop micro facade bevels/ripple octaves smoothly past `60m–120m` into smog where detail falls sub-pixel.
- **Reflection Step Budget**: Cap puddle reflection rays cleanly (fast DDA/coarse march for silhouette + emissive window/signage sampling + sky/holo analytical falloff) to stay crisp without halving FPS.
- **Quality Presets**:
  - `Auto` *(default)*: Dynamic EMA scale (`0.55×`–`1.45×`) + adaptive volumetric/reflection step budgets.
  - `Perf`: `0.65×` scale, tighter rain/fog/reflection steps.
  - `Native`: `1.00×` scale, balanced theatrical steps.
  - `High`: Up to `min(DPR, 2.0)`, max ray/volumetric/rain steps & crisp reflection fidelity.
