# Handoff — Phase 2: *The Long Meridian* Story Mode (`feat/story-mode`)

## Branch & Deployment State
- **`master`** (`e638626`): Live Phase 1 release on GitHub (`https://github.com/JoThurst/HDBrowser`) & GitHub Pages (`https://jothurst.github.io/HDBrowser/`), including parallelized BR2049 shader compilation (`-41%` boot time), determinate `0–100%` boot loaders, live Hub `bootProgress` card, and standalone `< HUB` back buttons (`auto-hidden` in `?embed=1`).
- **`feat/story-mode`**: Synced with `master` `e638626`. Merging PR #1 into `master` deploys `story.html` and activates the Story Mode card live on the Hub.

---

## Verified `HDEngine` Embed & `postMessage` Protocol

### Query Parameters (Supported by All 3 Flagship Worlds)
- `?embed=1` — enables host-driven mode (suppresses restore hints; defaults HUD hidden)
- `&hud=0|1` — explicitly hide/show native HUD
- `&palette=<id|index>` — boots directly in the specified palette
- `&preset=<key|index>` — snaps camera directly to the specified preset on frame 1
- `&scale=<0.4..1.5>` — optional pixel-cap multiplier for smooth embedded performance
- `&audio=0|1` — starts muted (`audio=0` recommended on iframe mount)

### Inbound Host → Iframe Commands
```js
iframe.contentWindow.postMessage({
  ns: 'hdengine',
  type: 'cmd',
  id: nextId++,
  action: 'setPalette', // setPreset | setPalette | setParam | trigger | setCaption | clearCaption | setHudHidden | setAudio | getState
  payload: { value: 'vegas', silent: true }
}, '*');
```
Every command replies with:
```js
{ ns: 'hdengine', type: 'reply', id, ok: true|false, data }
```

### Outbound Iframe → Host Events
```js
{ ns: 'hdengine', type: 'event', worldId, topic, payload }
```
- `topic: 'bootProgress'` — fires continuously during shader compilation & procedural atlas baking (`{ pct, label, elapsedMs }`)
- `topic: 'ready'` — fires immediately after frame 1 renders (`{ tBootMs, useHDR, rtW, rtH }`)
- `topic: 'palette'`, `'preset'`, `'event'`, `'param'`, `'hud'`, `'audio'`, `'caption'`

---

## Verified World Specs & Cue IDs

### Epoch I — `br2049.html` (`worldId: 'br2049'`)
- **Palettes:** `'rain'`, `'vegas'`, `'wallace'`, `'chinatown'`, `'blackout'`
- **Presets (`key`):** `'1'` Boulevard Walk, `'2'` Puddle Mirror, `'3'` Alleyway Market, `'4'` Megatower Spire, `'5'` Skybridge Overlook, `'6'` Hologram Plaza, `'7'` Spinner Lane, `'8'` Anamorphic Tele, `'9'` Rain Watch, `'0'` Endless Patrol
- **Core Params:** `paused`, `motionOn` (alias `walking`), `moveSpeed` (alias `walkSpeed`), `timeScale`, `exposure`, `bloom`, `dofStrength`, `motionBlur`, `rollOffset`, `opticsOn`, `filmGrain`
- **World Params:** `smog` (`0.25..1.8`), `rain` (`0..1.8`), `wetness` (`0..1.5`), `holo` (`0..1.8`), `waterPhysics`, `lensDrops`, `blimpOn`, `lightningOn`
- **Events:** `'flyby'`, `'lightning'` (supports `{ silent: true, noCaption: true }`)

### Epoch II — `dist/ochre-citadel.html` (`worldId: 'ochre-citadel'`)
- **Palettes:** `'noon'`, `'amber'`, `'squall'`, `'twilight'`, `'overcast'`
- **Presets (`key`):** `'1'` Grand Causeway, `'2'` Terrace Walk, `'3'` Colonnade Shade, `'4'` Bastion Crest, `'5'` Skimmer Flight, `'6'` Portal Monolith, `'7'` Heat Horizon, `'8'` Telephoto Ridge, `'9'` Still Courtyard, `'0'` Dune Drift
- **Core Params:** `paused`, `motionOn`, `moveSpeed`, `timeScale`, `exposure`, `bloom`, `dofStrength`, `motionBlur`, `rollOffset`, `opticsOn`, `filmGrain`
- **World Params:** `sunElev` (`0.08..0.95`), `dustDensity` (`0.2..1.8`), `windIntensity` (`0..1.8`), `shadowContrast` (`0.6..1.5`), `shaftsOn`, `sandVeilsOn`, `skimmersOn`, `heatHazeOn`
- **Events:** `'storm'`, `'horn'` (pass `{ silent: true, noCaption: true }` to prevent competing built-in captions)

### Epoch III — `dist/event-horizon.html` (`worldId: 'event-horizon'`)
- **Palettes:** `'gold'`, `'blue'`, `'crimson'`, `'pale'`, `'violet'`, `'emerald'`, `'solar'`, `'rose'`, `'ultra'`, `'infrared'`
- **Presets (`key`):** `'1'` Equatorial Drift, `'2'` Edge-On Razor, `'3'` Inner Rim, `'4'` Einstein Arc, `'5'` Polar Abyss, `'6'` Doppler Approach, `'7'` Far Drift, `'8'` Telephoto Lens, `'9'` Still Horizon, `'0'` Lensed Sweep
- **Core Params:** `paused`, `motionOn`, `moveSpeed`, `timeScale`, `exposure`, `bloom`, `dofStrength`, `motionBlur`, `rollOffset`, `opticsOn`, `filmGrain`
- **World Params:** `spin` (`0..0.96`), `diskTilt` (`-35..60`), `gravity` (`0.4..1.6`), `turbulence` (`0.3..1.8`), `plasmaSpeed` (`0..2.5`), `diskBrightness` (`0.3..1.8`), `diskScale` (`0.65..1.5`), `nebulaDensity` (`0..1.8`), `diskOn`, `starsOn`, `cosmosOn`, `dopplerOn`, `debrisOn`
- **Events:** `'flare'`, `'pulse'` (pass `{ silent: true, noCaption: true }` to prevent competing built-in captions)

---

## Audio & WebGL Context Lifecycle Notes
- **Single active WebGL 2 context:** When transitioning across epochs, fade in the full-screen Epoch Title Card, set the outgoing iframe's `src = 'about:blank'`, remove it from the DOM, wait a tick, then mount the new iframe and wait for `topic === 'ready'` (with a safe timeout fallback) before fading out the Epoch Title Card.
- **Audio user gesture:** Always mount iframes with `audio=0`. Only send `setAudio({ enabled: true })` after the user clicks Begin / Audio toggle (`M`). Because each epoch mounts a fresh iframe, re-send `setAudio({ enabled: audioEnabled })` inside the `ready` handler so sound continues smoothly across epochs.
- **Story Mode Hub Activation:** Set `storyMode.enabled = true` in `worlds/catalog.json` and run `node tools/build.mjs --all --hub --story --audit`.
