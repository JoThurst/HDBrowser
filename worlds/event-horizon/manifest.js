HDEngine.registerManifest({
  title: 'EVENT HORIZON',
  subtitle: 'Relativistic Singularity & Accretion Disk',
  badge: 'SINGULARITY',
  description: 'Self-contained procedural WebGL 2 geodesic black hole simulation with relativistic accretion disk, Einstein lensing, and spatial Web Audio.',
  comparePaletteIndex: 1,
  eventLabel: 'Relativistic flare burst',
  motionLabel: 'Toggle slow orbit',
  slidersTitle: 'Relativistic Controls',
  telemetryLabels: ['ELEV', 'PITCH', 'ZOOM'],
  tourIntervalSec: 12,

  svgMark:
    '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
    '<circle cx="14" cy="14" r="5.6" fill="#040508" stroke="rgba(255,224,172,0.85)" stroke-width="1.2"/>' +
    '<ellipse cx="14" cy="14" rx="12.2" ry="3.3" transform="rotate(-14 14 14)" stroke="#f5a64b" stroke-width="1.35"/>' +
    '<path d="M7.6 12.2 A6.8 6.8 0 0 1 20.4 11.4" stroke="rgba(255,240,210,0.62)" stroke-width="1.05" stroke-linecap="round"/>' +
    '<path d="M8.6 16.8 A6.4 6.4 0 0 0 19.6 16.4" stroke="rgba(245,166,75,0.48)" stroke-width="0.95" stroke-linecap="round"/>' +
    '</svg>',

  features: {
    renderMode: 'single-pass',
    gtao: false
  },

  camera: {
    mode: 'orbit',
    target: [0, 0, 0],
    halfFovRad: Math.PI * 0.21
  },

  scaler: {
    maxAutoPixels: 2_600_000,
    initialMode: 'auto'
  },

  optics: {
    farDepth: 220.0,
    anamorphicStreak: 0.22,
    anamorphicSpread: 0.26,
    dofSqueezeX: 0.80,
    ca: 0.0022,
    vignette: 0.34,
    halation: 0.34,
    flareStrength: 0.28,
    bloomThreshold: 0.96,
    bloomWeight: 0.72
  },

  defaults: {
    exposure: 1.0,
    bloom: 0.52,
    dofStrength: 0.10,
    motionBlur: 0.09
  },

  audioReverb: { seconds: 5.0, decay: 2.6, wet: 0.68 },

  palettes: [
    {
      id: 'gold', name: 'Gold', label: '01 · Accretion Gold',
      swatch: 'linear-gradient(90deg,#080504 0%,#a84c14 48%,#ffbe68 82%,#fff5e0 100%)',
      diskHot:    [1.00, 0.93, 0.80],
      diskMid:    [1.00, 0.56, 0.19],
      diskCool:   [0.52, 0.14, 0.04],
      dopplerHi:  [0.84, 0.93, 1.00],
      dopplerLo:  [0.88, 0.28, 0.08],
      nebulaA:    [0.14, 0.09, 0.06],
      nebulaB:    [0.05, 0.08, 0.14],
      voidCol:    [0.004, 0.005, 0.009],
      flareTint:  [1.00, 0.76, 0.42],
      landmarkTint: [0.68, 0.82, 1.00],
      accentCSS: '#f5a64b',
      accentCoolCSS: '#8ec8ff'
    },
    {
      id: 'blue', name: 'Quasar', label: '02 · Quasar Blue',
      swatch: 'linear-gradient(90deg,#030712 0%,#144c8c 48%,#62beff 82%,#e8f8ff 100%)',
      diskHot:    [0.92, 0.98, 1.00],
      diskMid:    [0.28, 0.68, 1.00],
      diskCool:   [0.07, 0.18, 0.48],
      dopplerHi:  [0.88, 0.98, 1.00],
      dopplerLo:  [0.18, 0.34, 0.78],
      nebulaA:    [0.04, 0.10, 0.20],
      nebulaB:    [0.08, 0.05, 0.16],
      voidCol:    [0.003, 0.006, 0.014],
      flareTint:  [0.48, 0.84, 1.00],
      landmarkTint: [0.66, 0.88, 1.00],
      accentCSS: '#5cc4ff',
      accentCoolCSS: '#a8ecff'
    },
    {
      id: 'crimson', name: 'Redshift', label: '03 · Redshift',
      swatch: 'linear-gradient(90deg,#090204 0%,#78121c 48%,#e84824 82%,#ffd0a2 100%)',
      diskHot:    [1.00, 0.78, 0.56],
      diskMid:    [0.92, 0.24, 0.11],
      diskCool:   [0.34, 0.04, 0.04],
      dopplerHi:  [1.00, 0.72, 0.44],
      dopplerLo:  [0.48, 0.05, 0.06],
      nebulaA:    [0.14, 0.03, 0.04],
      nebulaB:    [0.06, 0.02, 0.05],
      voidCol:    [0.006, 0.002, 0.004],
      flareTint:  [1.00, 0.44, 0.24],
      landmarkTint: [1.00, 0.66, 0.52],
      accentCSS: '#f05a3c',
      accentCoolCSS: '#ffad78'
    },
    {
      id: 'pale', name: 'Dwarf', label: '04 · White Dwarf',
      swatch: 'linear-gradient(90deg,#050608 0%,#565c66 50%,#cbd2dc 82%,#ffffff 100%)',
      diskHot:    [1.00, 0.99, 0.96],
      diskMid:    [0.72, 0.76, 0.82],
      diskCool:   [0.22, 0.25, 0.32],
      dopplerHi:  [0.90, 0.95, 1.00],
      dopplerLo:  [0.54, 0.50, 0.46],
      nebulaA:    [0.08, 0.09, 0.11],
      nebulaB:    [0.05, 0.06, 0.09],
      voidCol:    [0.004, 0.004, 0.006],
      flareTint:  [0.88, 0.92, 1.00],
      landmarkTint: [0.84, 0.89, 0.96],
      accentCSS: '#d6dde8',
      accentCoolCSS: '#98adc8'
    },
    {
      id: 'violet', name: 'Nebula', label: '05 · Deep Nebula',
      swatch: 'linear-gradient(90deg,#06030d 0%,#3e1862 48%,#7d42c8 78%,#a6f4ff 100%)',
      diskHot:    [0.86, 0.98, 1.00],
      diskMid:    [0.52, 0.24, 0.84],
      diskCool:   [0.16, 0.05, 0.32],
      dopplerHi:  [0.56, 0.96, 1.00],
      dopplerLo:  [0.52, 0.12, 0.42],
      nebulaA:    [0.10, 0.04, 0.18],
      nebulaB:    [0.03, 0.11, 0.18],
      voidCol:    [0.004, 0.002, 0.010],
      flareTint:  [0.58, 0.88, 1.00],
      landmarkTint: [0.68, 0.62, 1.00],
      accentCSS: '#b078ff',
      accentCoolCSS: '#5ee8ff'
    },
    {
      id: 'emerald', name: 'Emerald', label: '06 · Emerald Pulsar',
      swatch: 'linear-gradient(90deg,#020a09 0%,#0b5a46 48%,#22c48c 80%,#e0fff4 100%)',
      diskHot:    [0.88, 1.00, 0.95],
      diskMid:    [0.14, 0.78, 0.56],
      diskCool:   [0.03, 0.22, 0.18],
      dopplerHi:  [0.64, 1.00, 0.92],
      dopplerLo:  [0.68, 0.46, 0.14],
      nebulaA:    [0.03, 0.13, 0.11],
      nebulaB:    [0.09, 0.07, 0.04],
      voidCol:    [0.002, 0.007, 0.007],
      flareTint:  [0.44, 1.00, 0.80],
      landmarkTint: [0.46, 0.94, 0.78],
      accentCSS: '#38d8a0',
      accentCoolCSS: '#98ffdf'
    },
    {
      id: 'solar', name: 'Corona', label: '07 · Solar Corona',
      swatch: 'linear-gradient(90deg,#090501 0%,#542e04 45%,#f5a814 78%,#fffbe6 100%)',
      diskHot:    [1.00, 0.98, 0.86],
      diskMid:    [0.98, 0.66, 0.08],
      diskCool:   [0.24, 0.10, 0.02],
      dopplerHi:  [1.00, 0.98, 0.88],
      dopplerLo:  [0.62, 0.22, 0.03],
      nebulaA:    [0.13, 0.08, 0.02],
      nebulaB:    [0.06, 0.04, 0.02],
      voidCol:    [0.005, 0.004, 0.002],
      flareTint:  [1.00, 0.88, 0.42],
      landmarkTint: [1.00, 0.86, 0.56],
      accentCSS: '#ffbf2e',
      accentCoolCSS: '#fff0ad'
    },
    {
      id: 'rose', name: 'Rose', label: '08 · Rose Supernova',
      swatch: 'linear-gradient(90deg,#06040e 0%,#68243a 48%,#de7476 80%,#fceddf 100%)',
      diskHot:    [1.00, 0.93, 0.88],
      diskMid:    [0.88, 0.42, 0.46],
      diskCool:   [0.28, 0.07, 0.16],
      dopplerHi:  [0.92, 0.86, 1.00],
      dopplerLo:  [0.66, 0.18, 0.24],
      nebulaA:    [0.13, 0.06, 0.09],
      nebulaB:    [0.06, 0.06, 0.15],
      voidCol:    [0.004, 0.003, 0.010],
      flareTint:  [1.00, 0.66, 0.68],
      landmarkTint: [0.96, 0.72, 0.82],
      accentCSS: '#ee888a',
      accentCoolCSS: '#dfd0ff'
    },
    {
      id: 'ultra', name: 'Ultra', label: '09 · Void Ultraviolet',
      swatch: 'linear-gradient(90deg,#03030c 0%,#1a2072 48%,#5c68f2 80%,#edf0ff 100%)',
      diskHot:    [0.92, 0.94, 1.00],
      diskMid:    [0.34, 0.40, 0.94],
      diskCool:   [0.07, 0.08, 0.34],
      dopplerHi:  [0.82, 0.86, 1.00],
      dopplerLo:  [0.24, 0.12, 0.56],
      nebulaA:    [0.05, 0.06, 0.18],
      nebulaB:    [0.09, 0.04, 0.16],
      voidCol:    [0.002, 0.002, 0.010],
      flareTint:  [0.64, 0.72, 1.00],
      landmarkTint: [0.68, 0.74, 1.00],
      accentCSS: '#7a88ff',
      accentCoolCSS: '#c8d0ff'
    },
    {
      id: 'infrared', name: 'Infrared', label: '10 · Infrared Dust',
      swatch: 'linear-gradient(90deg,#080504 0%,#461e12 46%,#b86234 80%,#f6ead4 100%)',
      diskHot:    [0.98, 0.91, 0.78],
      diskMid:    [0.74, 0.36, 0.18],
      diskCool:   [0.20, 0.08, 0.04],
      dopplerHi:  [0.98, 0.90, 0.74],
      dopplerLo:  [0.44, 0.14, 0.07],
      nebulaA:    [0.11, 0.06, 0.04],
      nebulaB:    [0.07, 0.05, 0.04],
      voidCol:    [0.006, 0.004, 0.003],
      flareTint:  [0.92, 0.62, 0.38],
      landmarkTint: [0.92, 0.76, 0.58],
      accentCSS: '#c97648',
      accentCoolCSS: '#f2e0c2'
    }
  ],

  presets: [
    { key: '1', idx: '01', name: 'Equatorial Drift', sub: 'Classic inclined lensed hero',     dist: 20.8, azim: 0.28,  elev: 0.18, orbitSpeed: 0.055, zoom: 1.08, roll: -6,  focusDist: 20.8, dofScale: 0.30, diskTilt: 5.5 },
    { key: '2', idx: '02', name: 'Edge-On Razor',    sub: 'Thin disk bisecting Einstein ring', dist: 31.0, azim: 0.00,  elev: 0.03, orbitSpeed: 0.025, zoom: 1.62, roll: -4,  focusDist: 31.0, dofScale: 0.28, diskTilt: -1.7 },
    { key: '3', idx: '03', name: 'Inner Rim',        sub: 'Close-up on photon ring & shear',   dist: 11.4, azim: 0.62,  elev: 0.21, orbitSpeed: 0.045, zoom: 1.12, roll: -9,  focusDist: 11.4, dofScale: 0.50, diskTilt: 6.5 },
    { key: '4', idx: '04', name: 'Einstein Arc',     sub: 'Lensed deep-field spiral & arcs',   dist: 29.0, azim: -1.18, elev: 0.12, orbitSpeed: 0.048, zoom: 1.52, roll: 5,   focusDist: 29.0, dofScale: 0.24, diskTilt: 1.8 },
    { key: '5', idx: '05', name: 'Polar Abyss',      sub: 'High overhead logarithmic spiral',  dist: 27.5, azim: 0.40,  elev: 1.08, orbitSpeed: 0.065, zoom: 0.84, roll: 0,   focusDist: 27.5, dofScale: 0.25, diskTilt: 14.0 },
    { key: '6', idx: '06', name: 'Doppler Approach', sub: 'Blueshifted approaching plasma',    dist: 19.6, azim: -0.35, elev: 0.14, orbitSpeed: 0.040, zoom: 1.16, roll: -9,  focusDist: 19.6, dofScale: 0.40, diskTilt: -10.5 },
    { key: '7', idx: '07', name: 'Far Drift',        sub: 'Immense expanse in deep void',      dist: 37.5, azim: 0.85,  elev: 0.26, orbitSpeed: 0.032, zoom: 0.88, roll: -3,  focusDist: 37.5, dofScale: 0.18, diskTilt: 9.0 },
    { key: '8', idx: '08', name: 'Telephoto Lens',   sub: 'Compressed photon-ring horizon',    dist: 32.0, azim: 0.15,  elev: 0.11, orbitSpeed: 0.028, zoom: 2.15, roll: -5,  focusDist: 32.0, dofScale: 0.85, diskTilt: 3.0 },
    { key: '9', idx: '09', name: 'Still Horizon',    sub: 'Contemplative locked observation',  dist: 22.0, azim: 0.18,  elev: 0.16, orbitSpeed: 0.000, zoom: 1.08, roll: -4,  focusDist: 22.0, dofScale: 0.24, diskTilt: 2.5 },
    { key: '0', idx: '00', name: 'Lensed Sweep',     sub: 'Wide orbital glide past tilted disk', dist: 24.5, azim: 1.35, elev: 0.34, orbitSpeed: 0.105, zoom: 0.96, roll: 7,   focusDist: 24.5, dofScale: 0.32, diskTilt: 22.0 }
  ],

  toggles: [
    { id: 'disk',    stateKey: 'diskOn',    label: 'Accretion disk',      default: true },
    { id: 'stars',   stateKey: 'starsOn',   label: 'Starfield & nebula',  default: true },
    { id: 'cosmos',  stateKey: 'cosmosOn',  label: 'Cosmic landmarks',    default: true },
    { id: 'doppler', stateKey: 'dopplerOn', label: 'Doppler beaming',     default: true },
    { id: 'debris',  stateKey: 'debrisOn',  label: 'Foreground debris',   default: true }
  ],

  sliders: [
    { stateKey: 'spin',           label: 'Black hole spin (a*)', min: 0.00, max: 0.96, step: 0.02, default: 0.72, format: (v) => v.toFixed(2) },
    { stateKey: 'diskTilt',       label: 'Disk inclination',     min: -35,  max: 60,   step: 0.5,  default: 5.5,  format: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}°` },
    { stateKey: 'gravity',        label: 'Gravity / lensing',    min: 0.4,  max: 1.6,  step: 0.02, default: 1.0,  format: (v) => `${v.toFixed(2)}×` },
    { stateKey: 'turbulence',     label: 'Disk turbulence',      min: 0.30, max: 1.80, step: 0.05, default: 1.0,  format: (v) => `${v.toFixed(2)}×` },
    { stateKey: 'plasmaSpeed',    label: 'Plasma speed',         min: 0.0,  max: 2.5,  step: 0.05, default: 1.0,  format: (v) => `${v.toFixed(2)}×` },
    { stateKey: 'diskBrightness', label: 'Disk brightness',      min: 0.3,  max: 1.8,  step: 0.02, default: 1.0,  format: (v) => `${Math.round(v * 100)}%` },
    { stateKey: 'diskScale',      label: 'Disk expanse',         min: 0.65, max: 1.50, step: 0.02, default: 1.0,  format: (v) => `${v.toFixed(2)}×` },
    { stateKey: 'nebulaDensity',  label: 'Nebula density',       min: 0.0,  max: 1.8,  step: 0.02, default: 1.0,  format: (v) => `${Math.round(v * 100)}%` }
  ],

  events: [
    { id: 'flare', label: 'Relativistic flare burst', hotkey: 'e' },
    { id: 'pulse', label: 'Gravitational wave pulse', hotkey: 'l' }
  ],

  craftHtml:
    '<strong>EVENT HORIZON · Kerr Geodesic &amp; MHD Renderer</strong><br><br>' +
    'Every pixel integrates a curved 3D null geodesic with Kerr frame-dragging spin coupling ' +
    '(<code>a* = 0.00..0.96</code>), shaping the event horizon into an asymmetric D-shadow with an inward-shifted ISCO, ' +
    'tidal plunge streamers, dual-order (<code>n = 1</code> / <code>n = 2</code>) photon sub-rings, and an optically thin inner corona. ' +
    'A procedural <code>64³</code> 3D MHD turbulence volume drives hardware-filtered plasma ropes, backlit midplane dust silhouettes, ' +
    'and deep-field Sérsic spiral galaxies bent through true gravitational magnification.<br><br>' +
    'Sweep <strong>Black hole spin (a*)</strong>, <strong>Disk turbulence</strong>, and <strong>Disk expanse</strong> in Settings, ' +
    'press <strong>E</strong> for a flare surge, <strong>L</strong> for a gravitational-wave pulse, or <strong>K</strong> to compare palettes.'
});
