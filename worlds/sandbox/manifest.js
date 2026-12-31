HDEngine.registerManifest({
  title: 'SANDBOX',
  subtitle: 'HDEngine Core Proof World',
  badge: 'CORE v1',
  description: 'Minimal self-contained single-pass WebGL 2 & Web Audio proof world validating the reusable HDEngine core.',
  comparePaletteIndex: 1,
  eventLabel: 'Light pulse & caption',
  motionLabel: 'Toggle slow orbit',
  slidersTitle: 'Sandbox Atmosphere',
  tourIntervalSec: 10,

  svgMark:
    '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
    '<rect x="11" y="4" width="6" height="19" rx="1" stroke="rgba(242,236,226,0.65)" stroke-width="1.2"/>' +
    '<ellipse cx="14" cy="14" rx="11" ry="4" stroke="#f5a64b" stroke-width="1.2"/>' +
    '<line x1="3" y1="23" x2="25" y2="23" stroke="rgba(79,214,232,0.7)" stroke-width="1"/>' +
    '</svg>',

  features: {
    renderMode: 'single-pass',
    gtao: false
  },

  camera: {
    mode: 'orbit',
    target: [0, 2.0, 0],
    halfFovRad: Math.PI * 0.19
  },

  scaler: {
    maxAutoPixels: 2_600_000,
    initialMode: 'auto'
  },

  optics: {
    farDepth: 220.0,
    anamorphicStreak: 0.25,
    anamorphicSpread: 0.20,
    dofSqueezeX: 0.85,
    ca: 0.0032,
    vignette: 0.36,
    halation: 0.45,
    flareStrength: 0.35,
    bloomThreshold: 0.90,
    bloomWeight: 0.82
  },

  defaults: {
    exposure: 1.0,
    bloom: 0.56,
    dofStrength: 0.40,
    motionBlur: 0.14
  },

  audioReverb: { seconds: 4.2, decay: 2.3, wet: 0.62 },

  palettes: [
    {
      id: 'dusk', name: 'Dusk', label: 'Dusk · Calm',
      swatch: 'linear-gradient(90deg,#09121e 0%,#284c68 55%,#f2a65a 100%)',
      skyTop: [0.012, 0.022, 0.048],
      skyHor: [0.095, 0.145, 0.220],
      fogCol: [0.080, 0.120, 0.180],
      sunCol: [1.00, 0.72, 0.42],
      accent: [0.22, 0.84, 1.00],
      flareTint: [0.52, 0.80, 1.00],
      accentCSS: '#f2a65a',
      accentCoolCSS: '#4fd6e8'
    },
    {
      id: 'amber', name: 'Amber', label: 'Amber · Dust',
      swatch: 'linear-gradient(90deg,#240e04 0%,#9e4816 55%,#ffbe64 100%)',
      skyTop: [0.055, 0.022, 0.010],
      skyHor: [0.380, 0.165, 0.052],
      fogCol: [0.320, 0.140, 0.046],
      sunCol: [1.00, 0.78, 0.36],
      accent: [1.00, 0.64, 0.22],
      flareTint: [1.00, 0.72, 0.36],
      accentCSS: '#ffad47',
      accentCoolCSS: '#ffd285'
    },
    {
      id: 'glacier', name: 'Glacier', label: 'Glacier · Mist',
      swatch: 'linear-gradient(90deg,#07161e 0%,#28697c 55%,#a8f0ff 100%)',
      skyTop: [0.010, 0.028, 0.046],
      skyHor: [0.090, 0.210, 0.270],
      fogCol: [0.080, 0.180, 0.235],
      sunCol: [0.80, 0.96, 1.00],
      accent: [0.40, 0.95, 0.90],
      flareTint: [0.58, 0.94, 1.00],
      accentCSS: '#72e8f2',
      accentCoolCSS: '#52f2b0'
    },
    {
      id: 'noir', name: 'Noir', label: 'Noir · Silver',
      swatch: 'linear-gradient(90deg,#050608 0%,#2f3540 55%,#d4dce8 100%)',
      skyTop: [0.008, 0.010, 0.014],
      skyHor: [0.058, 0.068, 0.086],
      fogCol: [0.048, 0.056, 0.072],
      sunCol: [0.95, 0.96, 1.00],
      accent: [0.76, 0.84, 0.96],
      flareTint: [0.80, 0.88, 1.00],
      accentCSS: '#cbd5e4',
      accentCoolCSS: '#8ea2bc'
    },
    {
      id: 'crimson', name: 'Crimson', label: 'Crimson · Eclipse',
      swatch: 'linear-gradient(90deg,#120508 0%,#6e1624 55%,#ff6a4f 100%)',
      skyTop: [0.028, 0.008, 0.012],
      skyHor: [0.220, 0.045, 0.058],
      fogCol: [0.180, 0.036, 0.048],
      sunCol: [1.00, 0.44, 0.28],
      accent: [1.00, 0.30, 0.38],
      flareTint: [1.00, 0.48, 0.36],
      accentCSS: '#ff6454',
      accentCoolCSS: '#ff96a8'
    }
  ],

  presets: [
    { key: '1', idx: '01', name: 'Hero Reflection',   sub: 'Balanced monolith & ring',   dist: 12.5, azim: 0.42,  elev: 0.20, orbitSpeed: 0.11, zoom: 1.0,  focusDist: 12.5, dofScale: 0.55 },
    { key: '2', idx: '02', name: 'Low Horizon',       sub: 'Grazing mirror water view',  dist: 9.8,  azim: -0.35, elev: 0.06, orbitSpeed: 0.06, zoom: 0.95, focusDist: 9.8,  dofScale: 0.75 },
    { key: '3', idx: '03', name: 'Overhead Ring',     sub: 'High geometric composition', dist: 15.0, azim: 0.95,  elev: 0.68, orbitSpeed: 0.14, zoom: 0.92, focusDist: 15.0, dofScale: 0.45 },
    { key: '4', idx: '04', name: 'Telephoto Study',   sub: 'Compressed sun & ridges',    dist: 20.0, azim: 0.18,  elev: 0.14, orbitSpeed: 0.05, zoom: 1.85, focusDist: 20.0, dofScale: 0.95 }
  ],

  toggles: [
    { id: 'ring', stateKey: 'showRing', label: 'Monolith ring', default: true }
  ],

  sliders: [
    { stateKey: 'haze', label: 'Horizon haze', min: 0.2, max: 1.8, step: 0.02, default: 1.0, format: (v) => `${Math.round(v * 100)}%` }
  ],

  events: [
    { id: 'pulse', label: 'Emit light pulse', hotkey: 'e' }
  ],

  craftHtml:
    '<strong>HDEngine Sandbox Proof World</strong><br><br>' +
    'Minimal single-pass raymarched scene proving the extracted reusable core: ' +
    'adaptive 4K-capped scaling, HDR/LDR fallback, YCoCg TAA, DOF, bloom, ACES composite, ' +
    'declarative HUD, Web Audio reverb rig, visibility pause, and optional <code>HDEngine</code> caption/signal hook.<br><br>' +
    'Try pressing <strong>E</strong> for a ripple pulse + sample caption, or <strong>K</strong> to compare palettes.'
});
