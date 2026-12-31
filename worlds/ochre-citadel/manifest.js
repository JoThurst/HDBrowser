HDEngine.registerManifest({
  title: 'OCHRE CITADEL',
  subtitle: 'Monumental Architectural Desert',
  badge: 'SECTOR 01',
  description: 'Self-contained procedural WebGL 2 & Web Audio showcase of monumental desert brutalism, deferred GTAO shadows, volumetric mineral dust shafts, and endless sandstone causeways.',
  comparePaletteIndex: 2,
  eventLabel: 'Dust wall surge',
  motionLabel: 'Toggle corridor glide',
  slidersTitle: 'Desert & Light',
  tourIntervalSec: 12,
  telemetryLabels: ['ALT', 'PITCH', 'ZOOM'],

  svgMark:
    '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
    '<polygon points="3,24 9,5 19,5 25,24" stroke="rgba(242,236,226,0.45)" stroke-width="1.2"/>' +
    '<polygon points="10,24 12.5,11 15.5,11 18,24" fill="rgba(232,164,84,0.22)" stroke="#e8a454" stroke-width="1.2"/>' +
    '<line x1="2" y1="24" x2="26" y2="24" stroke="rgba(242,236,226,0.7)" stroke-width="1.2"/>' +
    '<circle cx="14" cy="7.5" r="1.4" fill="#ffd494"/>' +
    '</svg>',

  features: {
    renderMode: 'deferred',
    gtao: true,
    gtaoMaxDist: 150.0,
    gtaoRadius: 2.4,
    gtaoStrength: 0.38
  },

  camera: {
    mode: 'corridor',
    wrapZ: 1024.0,
    startZ: 984.0,
    halfFovRad: Math.PI * 0.21
  },

  scaler: {
    maxAutoPixels: 2_600_000,
    initialMode: 'auto'
  },

  optics: {
    farDepth: 480.0,
    anamorphicStreak: 0.14,
    anamorphicSpread: 0.16,
    streakTint: [1.0, 0.88, 0.68],
    dofSqueezeX: 0.92,
    ca: 0.0022,
    vignette: 0.36,
    halation: 0.34,
    flareStrength: 0.26,
    flareTint: [1.0, 0.84, 0.56],
    bloomThreshold: 1.15,
    bloomWeight: 0.68
  },

  defaults: {
    exposure: 1.0,
    bloom: 0.44,
    dofStrength: 0.32,
    motionBlur: 0.14
  },

  audioReverb: { seconds: 5.0, decay: 2.2, wet: 0.62 },

  palettes: [
    {
      id: 'noon',
      name: 'High Noon',
      label: 'High Noon · Clear',
      swatch: 'linear-gradient(90deg,#233246 0%,#b8864e 55%,#f4d8a6 100%)',
      sunCol: [2.60, 2.12, 1.48],
      skyZenith: [0.10, 0.22, 0.43],
      skyHorizon: [0.74, 0.57, 0.38],
      shadowCol: [0.09, 0.16, 0.29],
      bounceCol: [0.24, 0.14, 0.06],
      fogCol: [0.68, 0.53, 0.35],
      sandTint: [1.02, 0.94, 0.84],
      emissiveCol: [2.10, 1.05, 0.32],
      flareTint: [1.00, 0.88, 0.66],
      sunAzim: -0.84,
      sunElevScale: 0.95,
      dustBase: 0.85,
      nightFactor: 0.0,
      squallFactor: 0.0,
      overcastFactor: 0.0,
      accentCSS: '#e8a85a',
      accentCoolCSS: '#7ba6c7'
    },
    {
      id: 'amber',
      name: 'Low Gold',
      label: 'Low Gold · Dusk',
      swatch: 'linear-gradient(90deg,#1a1426 0%,#9e441c 55%,#ffb254 100%)',
      sunCol: [3.05, 1.54, 0.62],
      skyZenith: [0.09, 0.10, 0.22],
      skyHorizon: [0.84, 0.40, 0.15],
      shadowCol: [0.09, 0.11, 0.23],
      bounceCol: [0.32, 0.13, 0.04],
      fogCol: [0.72, 0.38, 0.16],
      sandTint: [1.10, 0.84, 0.66],
      emissiveCol: [2.45, 1.12, 0.30],
      flareTint: [1.00, 0.66, 0.30],
      sunAzim: -0.98,
      sunElevScale: 0.48,
      dustBase: 1.08,
      nightFactor: 0.0,
      squallFactor: 0.0,
      overcastFactor: 0.0,
      accentCSS: '#f08b3e',
      accentCoolCSS: '#7f89b8'
    },
    {
      id: 'squall',
      name: 'Dust Squall',
      label: 'Dust Squall · Wall',
      swatch: 'linear-gradient(90deg,#2c1206 0%,#8f4416 55%,#de8e3e 100%)',
      sunCol: [1.95, 1.08, 0.42],
      skyZenith: [0.24, 0.11, 0.05],
      skyHorizon: [0.64, 0.33, 0.12],
      shadowCol: [0.14, 0.08, 0.05],
      bounceCol: [0.28, 0.13, 0.04],
      fogCol: [0.58, 0.30, 0.11],
      sandTint: [1.08, 0.80, 0.56],
      emissiveCol: [3.10, 1.28, 0.32],
      flareTint: [1.00, 0.66, 0.28],
      sunAzim: -0.68,
      sunElevScale: 0.72,
      dustBase: 1.85,
      nightFactor: 0.0,
      squallFactor: 1.0,
      overcastFactor: 0.0,
      accentCSS: '#e88d3a',
      accentCoolCSS: '#c9884c'
    },
    {
      id: 'twilight',
      name: 'Twin Moons',
      label: 'Twin Moons · Night',
      swatch: 'linear-gradient(90deg,#050914 0%,#1a2e4d 55%,#8db4dc 100%)',
      sunCol: [0.62, 0.84, 1.28],
      skyZenith: [0.008, 0.016, 0.044],
      skyHorizon: [0.048, 0.082, 0.148],
      shadowCol: [0.022, 0.040, 0.080],
      bounceCol: [0.045, 0.055, 0.082],
      fogCol: [0.042, 0.068, 0.122],
      sandTint: [0.74, 0.84, 1.00],
      emissiveCol: [3.80, 1.65, 0.46],
      flareTint: [0.68, 0.86, 1.00],
      sunAzim: -0.60,
      sunElevScale: 0.86,
      dustBase: 0.55,
      nightFactor: 1.0,
      squallFactor: 0.0,
      overcastFactor: 0.0,
      accentCSS: '#8cb8e8',
      accentCoolCSS: '#f2a44e'
    },
    {
      id: 'overcast',
      name: 'Mineral Haze',
      label: 'Mineral Haze · Slate',
      swatch: 'linear-gradient(90deg,#1f242a 0%,#66635c 55%,#bfb9ae 100%)',
      sunCol: [1.30, 1.24, 1.16],
      skyZenith: [0.20, 0.23, 0.27],
      skyHorizon: [0.54, 0.52, 0.48],
      shadowCol: [0.14, 0.17, 0.21],
      bounceCol: [0.20, 0.18, 0.15],
      fogCol: [0.49, 0.46, 0.42],
      sandTint: [0.85, 0.84, 0.82],
      emissiveCol: [2.40, 1.24, 0.46],
      flareTint: [0.90, 0.88, 0.84],
      sunAzim: -0.84,
      sunElevScale: 0.88,
      dustBase: 1.05,
      nightFactor: 0.0,
      squallFactor: 0.0,
      overcastFactor: 1.0,
      accentCSS: '#c8c0b2',
      accentCoolCSS: '#8e9aa6'
    }
  ],

  presets: [
    { key: '1', idx: '01', name: 'Grand Causeway',  sub: 'Symmetrical monumental approach',   alt: 7.5,  lat: 0.0,   pitch: 0.04,  yaw: 0.00,  roll: 0.0,  zoom: 1.00, speed: 5.2,  focusDist: 66,  dofScale: 0.24 },
    { key: '2', idx: '02', name: 'Terrace Walk',    sub: 'Eye-level stelae & sand drifts',    alt: 2.3,  lat: -8.6,  pitch: 0.08,  yaw: -0.14, roll: 0.0,  zoom: 1.06, speed: 3.0,  focusDist: 28,  dofScale: 0.40 },
    { key: '3', idx: '03', name: 'Colonnade Shade', sub: 'Deep arcade edge vs sun shafts',    alt: 4.2,  lat: 10.6,  pitch: 0.06,  yaw: 0.19,  roll: 0.0,  zoom: 1.12, speed: 2.8,  focusDist: 36,  dofScale: 0.38 },
    { key: '4', idx: '04', name: 'Bastion Crest',   sub: 'Sweeping overlook & ridge wall',    alt: 68.0, lat: -12.0, pitch: -0.14, yaw: -0.07, roll: 0.0,  zoom: 0.96, speed: 8.5,  focusDist: 120, dofScale: 0.20 },
    { key: '5', idx: '05', name: 'Skimmer Flight',  sub: 'Banked glide beside winged craft',  alt: 64.0, lat: 6.0,   pitch: -0.06, yaw: 0.04,  roll: -5.5, zoom: 0.96, speed: 12.0, focusDist: 86,  dofScale: 0.26 },
    { key: '6', idx: '06', name: 'Portal Monolith', sub: 'Low upward wedge lintel framing',   alt: 3.4,  lat: -3.2,  pitch: 0.24,  yaw: -0.06, roll: 0.0,  zoom: 0.86, speed: 3.4,  focusDist: 46,  dofScale: 0.34 },
    { key: '7', idx: '07', name: 'Heat Horizon',    sub: 'Ultra-wide kilometer desert scale', alt: 17.5, lat: 0.0,   pitch: -0.02, yaw: 0.00,  roll: 0.0,  zoom: 0.72, speed: 6.0,  focusDist: 98,  dofScale: 0.18 },
    { key: '8', idx: '08', name: 'Telephoto Ridge', sub: 'Compressed 2.0× monolith stack',    alt: 14.5, lat: -4.0,  pitch: 0.04,  yaw: -0.03, roll: 0.0,  zoom: 2.05, speed: 4.4,  focusDist: 145, dofScale: 0.60 },
    { key: '9', idx: '09', name: 'Still Courtyard', sub: 'Static architectural meditation',   alt: 5.4,  lat: 5.6,   pitch: 0.07,  yaw: 0.11,  roll: 0.0,  zoom: 1.02, speed: 0.0,  focusDist: 52,  dofScale: 0.28 },
    { key: '0', idx: '00', name: 'Dune Drift',      sub: 'Low skim over rippled sand edges',  alt: 1.45, lat: 11.2,  pitch: 0.02,  yaw: -0.09, roll: 0.0,  zoom: 1.15, speed: 3.6,  focusDist: 20,  dofScale: 0.50 }
  ],

  toggles: [
    { id: 'shafts',    stateKey: 'shaftsOn',    label: 'Dust light shafts',   default: true },
    { id: 'sandVeils', stateKey: 'sandVeilsOn', label: 'Blowing sand veils',  default: true },
    { id: 'skimmers',  stateKey: 'skimmersOn',  label: 'Winged skimmers',     default: true },
    { id: 'heatHaze',  stateKey: 'heatHazeOn',  label: 'Thermal heat haze',   default: true }
  ],

  sliders: [
    { stateKey: 'sunElev',        label: 'Sun elevation',   min: 0.08, max: 0.95, step: 0.01, default: 0.34, format: (v) => `${Math.round(8 + v * 66)}°` },
    { stateKey: 'dustDensity',    label: 'Dust density',    min: 0.20, max: 1.80, step: 0.02, default: 0.90, format: (v) => `${Math.round(v * 100)}%` },
    { stateKey: 'windIntensity',  label: 'Wind intensity',  min: 0.00, max: 1.80, step: 0.02, default: 0.85, format: (v) => `${Math.round(v * 100)}%` },
    { stateKey: 'shadowContrast', label: 'Shadow contrast', min: 0.60, max: 1.50, step: 0.02, default: 1.12, format: (v) => `${v.toFixed(2)}×` }
  ],

  events: [
    { id: 'storm', label: 'Dust wall surge',   hotkey: 'e' },
    { id: 'horn',  label: 'Citadel horn call', hotkey: 'l' }
  ],

  craftHtml:
    '<strong>Zero textures. Zero libraries. Zero audio files.</strong><br><br>' +
    '<strong>Ochre Citadel</strong> runs on HDEngine&rsquo;s deferred WebGL 2 pipeline: ' +
    'decoupled architecture + heightfield terrain raymarching across <strong>8 distinct monumental districts</strong> ' +
    '(16 asymmetric elevations) and <strong>4 unique 256 m overhead spans</strong> wrapped seamlessly over a <code>1024 m</code> endless corridor.<br><br>' +
    'Boot-baked seamless procedural PBR textures separate pale carved <strong>ochre limestone ashlar</strong>, ' +
    'dark <strong>volcanic board-formed basalt</strong>, deeply <strong>fluted terracotta relief stone</strong>, ' +
    'weathered patina <strong>bronze</strong>, and wind-rippled quartz <strong>sand</strong>.<br><br>' +
    'Press <strong>E</strong> for a Dust Wall Surge, <strong>L</strong> for the Citadel Horn, ' +
    '<strong>K</strong> to compare High Noon &harr; Dust Squall, or <strong>M</strong> for procedural canyon brass &amp; desert wind audio.'
});
