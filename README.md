# HDBrowser

**Zero-dependency, single-file procedural WebGL 2 & Web Audio worlds.**

Every world compiles GLSL raymarching shaders, boot-baked procedural PBR textures, pure-vector Canvas 2D signage atlases, HDR post-processing (YCoCg TAA, auto-focus DOF, bloom pyramid, ACES filmic tone mapping), and procedural Web Audio synthesis into one self-contained `.html` file — **0 CDNs, 0 external fonts, 0 texture files, 0 audio files**.

## Live Showcase (GitHub Pages)

- **Demo Launcher Hub:** https://jothurst.github.io/HDBrowser/
- **Epoch I — Blade Runner 2049:** https://jothurst.github.io/HDBrowser/br2049.html
- **Epoch II — Ochre Citadel:** https://jothurst.github.io/HDBrowser/dist/ochre-citadel.html
- **Epoch III — Event Horizon:** https://jothurst.github.io/HDBrowser/dist/event-horizon.html
- **Template — Sandbox:** https://jothurst.github.io/HDBrowser/dist/sandbox.html
- **Archive — Borealis:** https://jothurst.github.io/HDBrowser/legacy/borealis.html

*(All three flagship worlds together are ~250 KB gzipped — smaller than a single PNG screenshot.)*

## Architecture

```text
HDBrowser/
├── index.html          # Generated Demo Launcher Hub (compiled from hub/* + worlds/catalog.json)
├── br2049.html         # Flagship World I (standalone + non-invasive HDEngine/postMessage shim)
├── core/               # Shared HDEngine runtime (scaler, GL pipeline, post stack, audio, HUD, bridge)
├── hub/                # Hub source template, CSS, and interactive Director controller
├── worlds/
│   ├── catalog.json    # Single source of truth for Hub metadata, palettes, presets & events
│   ├── ochre-citadel/  # Deferred GTAO brutalist desert world
│   ├── event-horizon/  # Single-pass Kerr geodesic black hole & 64³ MHD disk
│   └── sandbox/        # Minimal reference world
├── dist/               # Single-file built outputs (zero-dependency audited)
├── legacy/             # Preserved earlier prototypes (Borealis & mobile editions)
└── tools/build.mjs     # Zero-dependency bundler + static zero-URL/fillText auditor
```

## Build & Audit

```powershell
# Rebuild all HDEngine worlds, refresh Hub catalog sizes, and audit everything
node tools/build.mjs --all --hub --audit

# Build a single world
node tools/build.mjs --world ochre-citadel --audit
```

## Unified `HDEngine` Embed & `postMessage` API

All three flagship worlds (`br2049.html`, `dist/ochre-citadel.html`, `dist/event-horizon.html`) and `dist/sandbox.html` share the same query-string flags and bidirectional `window.postMessage` protocol:

### Query Parameters
- `?embed=1` — host-driven mode (suppresses restore hints & defaults HUD hidden)
- `&hud=0|1` — explicitly hide/show world HUD
- `&palette=<id|index>` — boot directly into a named palette (e.g. `rain`, `vegas`, `amber`, `squall`, `gold`, `blue`)
- `&preset=<key|index>` — boot snapped directly to a camera preset (`1`–`9`, `0`)
- `&scale=<0.4..1.5>` — optional resolution scale multiplier for embedded previews
- `&audio=0|1` — start muted (recommended for embeds)

### Inbound Commands (`{ ns: 'hdengine', type: 'cmd', id, action, payload }`)
| Action | Payload | Notes |
| :--- | :--- | :--- |
| `setPreset` | `{ value, silent }` | Camera preset key (`"1"`–`"0"`) or index |
| `setPalette` | `{ value, silent }` | Palette ID string or index |
| `setParam` | `{ key, value }` | Core keys (`paused`, `motionOn`, `exposure`, `bloom`, `dofStrength`, `timeScale`, `moveSpeed`, etc.) + world sliders/toggles |
| `trigger` | `{ eventId, silent, noCaption }` | BR2049: `flyby`, `lightning` · Ochre Citadel: `storm`, `horn` · Event Horizon: `flare`, `pulse` |
| `setCaption` | `{ text, sub, durationMs }` | Minimal translucent caption overlay (`durationMs: 0` = sticky) |
| `clearCaption` | `{}` | Clears caption overlay |
| `setHudHidden` | `{ hidden }` | Hide or restore native world HUD |
| `setAudio` | `{ enabled }` | Enable/mute procedural Web Audio (requires prior user gesture in browsers) |
| `getState` | `{}` | Replies with current world state, FPS, HDR flag, render size |

Every command replies `{ ns: 'hdengine', type: 'reply', id, ok, data }`. Worlds emit `{ ns: 'hdengine', type: 'event', worldId, topic, payload }` on `ready` (frame 1), `palette`, `preset`, `event`, `param`, `hud`, `audio`, and `caption`.

## Adding a New World

1. Copy `worlds/sandbox/` to `worlds/<id>/` and author `manifest.js`, `shaders.js`, optional `audio.js`, and optional `scene.js` (see [worlds/README.md](worlds/README.md)).
2. Add an entry to `worlds/catalog.json`.
3. Run `node tools/build.mjs --all --hub --audit`.
