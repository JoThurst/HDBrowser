/* worlds/ochre-citadel/scene.js
 * Boot-time seamless procedural sandstone & wind-rippled sand PBR baker (zero fillText, zero URLs),
 * deferred MRT/FBO orchestration (GBUFFER -> Core GTAO -> SHADE -> half-res VOL -> ATMO),
 * live dust-wall surge & citadel horn state animations.
 */
(() => {
  const STORM_CAPTIONS = [
    ['WALL FRONT INBOUND', 'VISIBILITY · 120 M'],
    ['HOLD THE CAUSEWAY', 'MINERAL SQUALL SURGE'],
    ['SECTOR 01 · DUST FRONT', 'SHELTER UNDER LINTEL']
  ];
  const HORN_CAPTIONS = [
    ['CITADEL HORN · FIRST WATCH', 'SECTOR 01 APPROACH'],
    ['THE MONOLITHS ANSWER', 'GRAND CAUSEWAY OPEN']
  ];

  // Fast deterministic PRNG + tileable periodic value noise for seamless 512x512 bakes
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeTileGrid(size, seed) {
    const rng = makeRng(seed);
    const g = new Float32Array(size * size);
    for (let i = 0; i < g.length; i++) g[i] = rng();
    return g;
  }

  function sampleTile(g, size, u, v) {
    const x = ((u % 1) + 1) % 1 * size;
    const y = ((v % 1) + 1) % 1 * size;
    const x0 = Math.floor(x) % size;
    const y0 = Math.floor(y) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = g[y0 * size + x0];
    const b = g[y0 * size + x1];
    const c = g[y1 * size + x0];
    const d = g[y1 * size + x1];
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  }

  function fbmTile(gA, sA, gB, sB, u, v) {
    let val = 0.0;
    val += 0.50 * sampleTile(gA, sA, u, v);
    val += 0.25 * sampleTile(gA, sA, u * 2.0, v * 2.0);
    val += 0.14 * sampleTile(gB, sB, u * 4.0, v * 4.0);
    val += 0.07 * sampleTile(gB, sB, u * 8.0, v * 8.0);
    val += 0.04 * sampleTile(gB, sB, u * 16.0, v * 16.0);
    return val;
  }

  function buildNormalCanvas(height, size, strength) {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const mask = size - 1;
    for (let y = 0; y < size; y++) {
      const ym = (y - 1) & mask;
      const yp = (y + 1) & mask;
      for (let x = 0; x < size; x++) {
        const xm = (x - 1) & mask;
        const xp = (x + 1) & mask;
        const hL = height[y * size + xm];
        const hR = height[y * size + xp];
        const hD = height[ym * size + x];
        const hU = height[yp * size + x];
        let nx = (hL - hR) * strength;
        let ny = (hD - hU) * strength;
        let nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);
        nx *= inv; ny *= inv; nz *= inv;
        const idx = (y * size + x) * 4;
        d[idx]     = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
        d[idx + 3] = Math.max(0, Math.min(255, Math.round(height[y * size + x] * 255)));
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  // Material 1/2/4: Monolithic Wind-Carved Desert Sandstone (ZERO brick/grid/pinhole look!)
  // Features organic domain-warped sedimentary bedding, natural iron-oxide bands, eroded tafoni pitting,
  // soft vertical desert-varnish mineral streaks, and ultra-faint irregular hairline dressed seams.
  function bakeSandstoneTextures(glRig) {
    const N = 512;
    const g8   = makeTileGrid(8,   1117);
    const g16  = makeTileGrid(16,  1337);
    const g32  = makeTileGrid(32,  2903);
    const g64  = makeTileGrid(64,  4242);
    const g128 = makeTileGrid(128, 9001);
    const height = new Float32Array(N * N);

    const cvD = document.createElement('canvas');
    cvD.width = N; cvD.height = N;
    const ctxD = cvD.getContext('2d');
    const imgD = ctxD.createImageData(N, N);
    const d = imgD.data;

    // Subtle irregular horizontal bedding-band profile (non-periodic feel inside tile)
    const bedLut = new Float32Array(N);
    const ironLut = new Float32Array(N);
    const rngBed = makeRng(6113);
    const harmonics = [];
    for (let h = 0; h < 6; h++) {
      harmonics.push({ f: 2 + Math.floor(rngBed() * 14), p: rngBed() * Math.PI * 2, a: 0.35 / (1 + h * 0.45) });
    }
    for (let i = 0; i < N; i++) {
      const v = i / N;
      let b = 0.0;
      for (const h of harmonics) b += Math.sin(v * Math.PI * 2.0 * h.f + h.p) * h.a;
      bedLut[i] = 0.5 + b * 0.48 + 0.14 * Math.sin(v * Math.PI * 2.0 * 19.0 + 0.9) + 0.08 * Math.cos(v * Math.PI * 2.0 * 37.0);
      ironLut[i] = Math.max(0.0, Math.min(1.0, 0.5 + 0.42 * Math.sin(v * Math.PI * 2.0 * 5.0 + 1.2) + 0.25 * Math.cos(v * Math.PI * 2.0 * 13.0 - 0.6)));
    }

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;

        // Multi-scale domain warp so sedimentary strata undulate organically (zero straight stripe rulers!)
        const w1 = fbmTile(g8, 8, g32, 32, u, v) - 0.5;
        const w2 = fbmTile(g16, 16, g64, 64, u * 2.0 + 0.37, v * 1.0 + 0.19) - 0.5;
        const sv = (((v + w1 * 0.095 + w2 * 0.032) % 1) + 1) % 1;
        const svIdx = Math.min(N - 1, Math.floor(sv * N));
        const strata = bedLut[svIdx];
        const ironBand = ironLut[svIdx];

        // Fine cross-bedded sandstone lamina ripple
        const lamina = 0.5 + 0.5 * Math.sin((sv * 28.0 + u * 2.0 + w2 * 1.6) * Math.PI * 2.0);
        const macroPatch = fbmTile(g8, 8, g64, 64, u, v);
        const medRock = fbmTile(g16, 16, g64, 64, u * 2.0, v * 2.0);
        const microGrain = sampleTile(g128, 128, u * 5.0, v * 5.0);
        const fineDust = sampleTile(g128, 128, u * 11.0 + 0.23, v * 11.0 + 0.61);

        // Natural wind-carved tafoni pitting clustered along softer sedimentary beds
        const softLayer = Math.max(0.0, 0.56 - strata) * 1.8;
        const pitNoise = sampleTile(g64, 64, u * 4.0 + w1 * 0.2, v * 8.0);
        const pit = Math.max(0.0, (0.31 + softLayer * 0.12) - pitNoise) * 1.9;
        // Occasional hairline vertical/diagonal geological fissure (organic, NOT a grid!)
        const fWave = Math.abs(Math.sin((u * 3.0 + w1 * 1.45 + v * 0.5) * Math.PI * 2.0));
        const fissure = fWave < 0.022 ? (1.0 - fWave / 0.022) * 0.28 : 0.0;

        // Soft irregular desert-varnish / dry mineral streaks bleeding vertically from upper rock
        const vStreak = sampleTile(g32, 32, u * 6.0 + w2 * 0.15, v * 1.0);
        const vStreakFine = sampleTile(g64, 64, u * 14.0, v * 1.0);
        const varnish = Math.max(0.0, 0.62 - (vStreak * 0.65 + vStreakFine * 0.35)) * 0.36;

        // Whisper-subtle natural dressed-stone hairlines (ONLY 5% dip — monolithic stone feel, zero tiles!)
        const bedCourse = ((v * 3.0) % 1);
        const hairH = Math.min(bedCourse, 1.0 - bedCourse);
        const subtleJoint = hairH < 0.006 ? (0.93 + 0.07 * (hairH / 0.006)) : 1.0;

        const hVal = Math.max(0.0, Math.min(1.0,
          0.56
          + (strata - 0.5) * 0.28
          + (lamina - 0.5) * 0.08
          + (macroPatch - 0.5) * 0.18
          + (medRock - 0.5) * 0.11
          + (microGrain - 0.5) * 0.11
          + (fineDust - 0.5) * 0.06
          - pit * 0.30
          - fissure * 0.45
        )) * subtleJoint;
        height[y * N + x] = hVal;

        const tone = (0.86
          + (strata - 0.5) * 0.20
          + (macroPatch - 0.5) * 0.18
          + (medRock - 0.5) * 0.09
          - pit * 0.16
          - fissure * 0.22
          - varnish * 0.30) * (0.95 + 0.05 * subtleJoint);

        // Rich multi-mineral sandstone palette: pale buff ochre blended with warm iron-oxide sienna strata
        const ironWarm = ironBand * 0.28 + (1.0 - strata) * 0.14;
        const baseR = 224 + ironWarm * 14 - varnish * 38;
        const baseG = 186 - ironWarm * 22 - varnish * 34;
        const baseB = 138 - ironWarm * 34 - varnish * 26;
        const grainJ = (microGrain - 0.5) * 18 + (fineDust - 0.5) * 11;

        const r = Math.max(0, Math.min(255, Math.round(tone * baseR + grainJ)));
        const g = Math.max(0, Math.min(255, Math.round(tone * baseG + grainJ * 0.82)));
        const b = Math.max(0, Math.min(255, Math.round(tone * baseB + grainJ * 0.65)));
        const rough = Math.max(0, Math.min(255, Math.round((0.88 - varnish * 0.10 + pit * 0.08 + (microGrain - 0.5) * 0.08) * 255)));

        const idx = (y * N + x) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = rough;
      }
    }
    ctxD.putImageData(imgD, 0, 0);
    const cvN = buildNormalCanvas(height, N, 7.6);
    return {
      texStoneD: glRig.createTiledTexFromCanvas(cvD, true),
      texStoneN: glRig.createTiledTexFromCanvas(cvN, true)
    };
  }

  // Material 6: Monolithic Fractured Volcanic Basalt (ZERO pour-lift grid / tie-rod dots!)
  function bakeBasaltTextures(glRig) {
    const N = 512;
    const g8   = makeTileGrid(8,   1901);
    const g16  = makeTileGrid(16,  2203);
    const g64  = makeTileGrid(64,  6101);
    const g128 = makeTileGrid(128, 7919);
    const height = new Float32Array(N * N);

    const cvD = document.createElement('canvas');
    cvD.width = N; cvD.height = N;
    const ctxD = cvD.getContext('2d');
    const imgD = ctxD.createImageData(N, N);
    const d = imgD.data;

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        const w1 = fbmTile(g8, 8, g64, 64, u, v) - 0.5;
        const macro = fbmTile(g16, 16, g64, 64, u + w1 * 0.08, v + w1 * 0.08);
        const micro = sampleTile(g128, 128, u * 6.0, v * 6.0);
        const pores = Math.max(0.0, 0.34 - sampleTile(g128, 128, u * 9.0, v * 9.0)) * 2.1;

        // Subtle organic vertical columnar cleavage & mineral veining (zero waffle grid!)
        const colWave = Math.sin((u * 5.0 + w1 * 0.85) * Math.PI * 2.0);
        const cleave = Math.abs(colWave) < 0.04 ? (1.0 - Math.abs(colWave) / 0.04) * 0.24 : 0.0;
        const vein = Math.max(0.0, 0.045 - Math.abs(Math.sin((v * 4.0 + u * 2.0 + w1 * 1.9) * Math.PI * 2.0))) * 8.0;
        const dustTint = Math.max(0.0, fbmTile(g16, 16, g64, 64, u * 2.0 + 0.5, v * 2.0) - 0.52) * 1.6;
        const streak = sampleTile(g64, 64, u * 10.0 + w1 * 0.2, v * 0.5);

        const hVal = Math.max(0.0, Math.min(1.0,
          0.56 + (macro - 0.5) * 0.24 + (micro - 0.5) * 0.14 - pores * 0.30 - cleave * 0.45 + vein * 0.05
        ));
        height[y * N + x] = hVal;

        const tone = (0.82 + (macro - 0.5) * 0.24 - (1.0 - streak) * 0.12 - pores * 0.14 - cleave * 0.22);
        // Deep volcanic charcoal-slate with faint warm mineral dust & iron veins
        const r = Math.max(0, Math.min(255, Math.round(tone * (74 + dustTint * 36) + vein * 18 + (micro - 0.5) * 15)));
        const g = Math.max(0, Math.min(255, Math.round(tone * (75 + dustTint * 28) + vein * 14 + (micro - 0.5) * 15)));
        const b = Math.max(0, Math.min(255, Math.round(tone * (81 + dustTint * 16) + vein * 12 + (micro - 0.5) * 16)));
        const rough = Math.max(0, Math.min(255, Math.round((0.76 + dustTint * 0.18 + pores * 0.12 - vein * 0.12 + (micro - 0.5) * 0.10) * 255)));

        const idx = (y * N + x) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = rough;
      }
    }
    ctxD.putImageData(imgD, 0, 0);
    const cvN = buildNormalCanvas(height, N, 7.6);
    return {
      texBasaltD: glRig.createTiledTexFromCanvas(cvD, true),
      texBasaltN: glRig.createTiledTexFromCanvas(cvN, true)
    };
  }

  // Material 7: Weathered Fluted Terracotta / Sienna Carved Relief Stone (aged mineral grooves!)
  function bakeTerracottaTextures(glRig) {
    const N = 512;
    const g16 = makeTileGrid(16, 4871);
    const g64 = makeTileGrid(64, 6529);
    const g128 = makeTileGrid(128, 9343);
    const height = new Float32Array(N * N);

    const cvD = document.createElement('canvas');
    cvD.width = N; cvD.height = N;
    const ctxD = cvD.getContext('2d');
    const imgD = ctxD.createImageData(N, N);
    const d = imgD.data;

    for (let y = 0; y < N; y++) {
      const v = y / N;
      const bandF = v * 2.0;
      const bandFrac = bandF - Math.floor(bandF);
      const isFrieze = (bandFrac < 0.10 || bandFrac > 0.96);
      const friezeEdge = Math.min(Math.abs(bandFrac - 0.10), Math.abs(bandFrac - 0.96));
      const friezeMask = Math.max(0.0, Math.min(1.0, (0.03 - friezeEdge) / 0.03));

      for (let x = 0; x < N; x++) {
        const u = x / N;
        const w = (fbmTile(g16, 16, g64, 64, u, v) - 0.5) * 0.025;
        const macro = fbmTile(g16, 16, g64, 64, u, v);
        const micro = sampleTile(g128, 128, u * 6.0, v * 6.0);
        const weather = sampleTile(g64, 64, u * 6.0, v * 0.75);
        const chip = Math.max(0.0, 0.28 - sampleTile(g64, 64, u * 7.0, v * 7.0)) * 1.4;

        // Aged architectural vertical fluting subtly warped & dust-filled in grooves
        const fWave = Math.sin((u + w * 0.12) * Math.PI * 2.0 * 12.0);
        const flute = Math.max(-1.0, Math.min(1.0, fWave * 1.15));
        const sharpFlute = flute < 0.0 ? -Math.pow(-flute, 0.78) : Math.pow(flute, 0.58);

        const chevU = Math.abs((((u * 12.0) % 1) + 1) % 1 - 0.5) * 2.0;
        const chev = isFrieze ? (Math.sin((chevU * 2.0 + bandFrac * 10.0) * Math.PI) * 0.5 + 0.5) : 0.0;
        const relief = isFrieze ? (0.44 + chev * 0.36) : (0.52 + sharpFlute * 0.32);

        const hVal = Math.max(0.0, Math.min(1.0,
          relief + (macro - 0.5) * 0.14 + (micro - 0.5) * 0.10 - friezeMask * 0.16 - chip * 0.24
        ));
        height[y * N + x] = hVal;

        const grooveOcc = isFrieze ? (0.80 + chev * 0.20) : (0.72 + 0.28 * (sharpFlute * 0.5 + 0.5));
        const dustFill = Math.max(0.0, (0.5 - sharpFlute) * 0.22) * (1.0 - (isFrieze ? 0.6 : 0.0));
        const tone = (0.84 + (macro - 0.5) * 0.20 - (1.0 - weather) * 0.12 - chip * 0.18) * grooveOcc * (1.0 - friezeMask * 0.14);

        // Rich weathered desert terracotta dusted lightly with ochre sand inside grooves
        const r = Math.max(0, Math.min(255, Math.round(tone * (192 + dustFill * 28) + (micro - 0.5) * 16)));
        const g = Math.max(0, Math.min(255, Math.round(tone * (104 + dustFill * 52) + (micro - 0.5) * 12)));
        const b = Math.max(0, Math.min(255, Math.round(tone * (68 + dustFill * 50) + (micro - 0.5) * 10)));
        const rough = Math.max(0, Math.min(255, Math.round((0.89 + chip * 0.06 + (micro - 0.5) * 0.08) * 255)));

        const idx = (y * N + x) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = rough;
      }
    }
    ctxD.putImageData(imgD, 0, 0);
    const cvN = buildNormalCanvas(height, N, 7.8);
    return {
      texTerraD: glRig.createTiledTexFromCanvas(cvD, true),
      texTerraN: glRig.createTiledTexFromCanvas(cvN, true)
    };
  }

  function bakeSandTextures(glRig) {
    const N = 512;
    const g32 = makeTileGrid(32, 5151);
    const g128 = makeTileGrid(128, 8282);
    const height = new Float32Array(N * N);

    const cvD = document.createElement('canvas');
    cvD.width = N; cvD.height = N;
    const ctxD = cvD.getContext('2d');
    const imgD = ctxD.createImageData(N, N);
    const d = imgD.data;

    for (let y = 0; y < N; y++) {
      const v = y / N;
      for (let x = 0; x < N; x++) {
        const u = x / N;
        // Seamless asymmetric aeolian wind ripples with organic phase drift
        const drift = (sampleTile(g32, 32, u, v) - 0.5) * 0.55 +
                      (sampleTile(g32, 32, u * 2.0, v * 2.0) - 0.5) * 0.24;
        const phase = (v * 18.0 + u * 2.0 + drift) * Math.PI * 2.0;
        // Skewed wave (gentle windward rise, sharper leeward slip-face)
        const asym = Math.sin(phase + 0.42 * Math.sin(phase));
        const subPhase = (v * 36.0 - u * 4.0 + drift * 1.4) * Math.PI * 2.0;
        const subRip = Math.sin(subPhase) * 0.16;
        const grain = sampleTile(g128, 128, u * 8.0, v * 8.0);
        const sparkle = grain > 0.91 ? (grain - 0.91) * 10.5 : 0.0;

        const hVal = Math.max(0.0, Math.min(1.0, 0.50 + asym * 0.34 + subRip * 0.10 + (grain - 0.5) * 0.08));
        height[y * N + x] = hVal;

        const crest = 0.84 + asym * 0.11 + (grain - 0.5) * 0.06;
        const r = Math.max(0, Math.min(255, Math.round(crest * 224)));
        const g = Math.max(0, Math.min(255, Math.round(crest * 178)));
        const b = Math.max(0, Math.min(255, Math.round(crest * 124)));
        const a = Math.max(0, Math.min(255, Math.round(Math.min(1.0, 0.25 + sparkle * 0.75) * 255)));

        const idx = (y * N + x) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = a;
      }
    }
    ctxD.putImageData(imgD, 0, 0);
    const cvN = buildNormalCanvas(height, N, 5.2);
    return {
      texSandD: glRig.createTiledTexFromCanvas(cvD, true),
      texSandN: glRig.createTiledTexFromCanvas(cvN, true)
    };
  }

  // Deferred FBOs owned by ochre-citadel
  let fboGBuf = null;
  let fboLit = null;
  let fboCraft = null; // 2-MRT: [0]=lit+craft RGB, [1]=merged depth
  let fboVol = null;
  let fboOut = null;

  // Persistent zero-teleport high-speed winged skimmer flight scheduler (v40)
  // Fast outbound interceptors (-Z), oncoming head-on flyby scout (+Z), climbing/diving patrol,
  // and brisk heavy armored carrier — ZERO lingering/hovering frozen behind the camera!
  const WRAP_Z = 1024.0;
  const craftSlots = [
    { craftType: 0, scale: 1.00, baseX: -5.2, baseY: 20.0, swayAmp: 5.8, swayFreq: 0.58, bobAmp: 3.4, phase: 0.3, dirZ: -1, speed: 42.0, zOffInit: -64,  flapPhase: 0.0, slotSeed: 0.13, x: -5.2, y: 20.0, z: 920, bank: 0, yaw: 0, pitch: 0 },
    { craftType: 0, scale: 0.96, baseX:  7.8, baseY: 27.0, swayAmp: 5.0, swayFreq: 0.65, bobAmp: 4.2, phase: 2.2, dirZ: -1, speed: 48.0, zOffInit: -185, flapPhase: 1.7, slotSeed: 0.37, x:  7.8, y: 27.0, z: 799, bank: 0, yaw: 0, pitch: 0 },
    { craftType: 0, scale: 1.04, baseX:  1.8, baseY: 23.0, swayAmp: 6.2, swayFreq: 0.48, bobAmp: 2.8, phase: 4.1, dirZ: +1, speed: 34.0, zOffInit: -310, flapPhase: 3.1, slotSeed: 0.61, x:  1.8, y: 23.0, z: 674, bank: 0, yaw: 0, pitch: 0 },
    { craftType: 0, scale: 0.98, baseX: -6.4, baseY: 32.0, swayAmp: 5.4, swayFreq: 0.52, bobAmp: 9.0, phase: 1.1, dirZ: -1, speed: 36.0, zOffInit: -135, flapPhase: 0.8, slotSeed: 0.79, x: -6.4, y: 32.0, z: 849, bank: 0, yaw: 0, pitch: 0 },
    { craftType: 1, scale: 1.56, baseX:  4.6, baseY: 58.0, swayAmp: 4.8, swayFreq: 0.28, bobAmp: 3.6, phase: 3.6, dirZ: -1, speed: 27.5, zOffInit: -245, flapPhase: 2.4, slotSeed: 0.93, x:  4.6, y: 58.0, z: 739, bank: 0, yaw: 0, pitch: 0 }
  ];
  let craftsSeeded = false;
  const craftPosBuf = new Float32Array(5 * 3);
  const craftAttBuf = new Float32Array(5 * 4);
  const craftMetaBuf = new Float32Array(5 * 4);

  function wrapZDelta(dz) {
    if (dz > WRAP_Z * 0.5) dz -= WRAP_Z;
    if (dz < -WRAP_Z * 0.5) dz += WRAP_Z;
    return dz;
  }

  function stepCrafts(dtSim, simTime, cam, state) {
    const camZ = cam.pos[2];
    if (!craftsSeeded) {
      for (const c of craftSlots) {
        c.z = ((camZ + c.zOffInit) % WRAP_Z + WRAP_Z) % WRAP_Z;
      }
      craftsSeeded = true;
    }
    let nearestDist = 1e6;
    let nearestPan = 0.0;
    let nearestDoppler = 1.0;
    let nearestType = 0;

    for (let i = 0; i < craftSlots.length; i++) {
      const c = craftSlots[i];
      if (!state.paused) {
        c.z = ((c.z + c.dirZ * c.speed * dtSim) % WRAP_Z + WRAP_Z) % WRAP_Z;
        c.flapPhase += dtSim * (c.craftType > 0 ? 1.0 : 1.15);
      }

      const dz = wrapZDelta(c.z - camZ);
      // Strict zero-pop-in recycling strictly behind camera OR deep past 380-460 m desert fog!
      if (c.dirZ < 0) {
        if (dz > 44.0) {
          c.z = ((camZ - (365.0 + ((i * 41.3 + simTime * 13.7) % 80.0))) % WRAP_Z + WRAP_Z) % WRAP_Z;
        } else if (dz < -435.0) {
          // Overtake cleanly from behind camera's shoulder!
          c.z = ((camZ + (28.0 + ((i * 19.7 + simTime * 7.3) % 24.0))) % WRAP_Z + WRAP_Z) % WRAP_Z;
        }
      } else {
        // Oncoming head-on traffic flies +Z past camera and respawns far in horizon haze (-370..-445 m)
        if (dz > 40.0 || dz < -445.0) {
          c.z = ((camZ - (375.0 + ((i * 29.1 + simTime * 11.3) % 70.0))) % WRAP_Z + WRAP_Z) % WRAP_Z;
        }
      }

      const sway = Math.sin(simTime * c.swayFreq + c.phase);
      const vx = c.swayAmp * c.swayFreq * Math.cos(simTime * c.swayFreq + c.phase);
      const bobFreq = c.swayFreq * 0.78;
      const bob = Math.sin(simTime * bobFreq + c.phase * 1.4) * c.bobAmp;
      const vy = c.bobAmp * bobFreq * Math.cos(simTime * bobFreq + c.phase * 1.4);

      c.x = c.baseX + sway * c.swayAmp;
      // Keep climbing/diving scout safely above causeway/props (min 15.5 m)
      c.y = Math.max(15.5, c.baseY + bob);

      const vz = c.dirZ * c.speed;
      const forwardSpeed = Math.max(1.0, Math.abs(vz));
      // Exact heading/bank/pitch aligned to local -Z forward nose (supports BOTH outbound -Z & oncoming +Z!)
      if (c.dirZ < 0) {
        c.yaw = -Math.atan2(vx, forwardSpeed);
        c.bank = Math.max(-0.58, Math.min(0.58, vx * (c.craftType > 0 ? 0.048 : 0.078)));
      } else {
        c.yaw = Math.PI + Math.atan2(vx, forwardSpeed);
        c.bank = Math.max(-0.58, Math.min(0.58, -vx * 0.078));
      }
      c.pitch = Math.max(-0.24, Math.min(0.24, -vy / forwardSpeed * 0.65));

      const relZ = wrapZDelta(c.z - camZ);
      const worldZAligned = camZ + relZ;
      craftPosBuf[i * 3 + 0] = c.x;
      craftPosBuf[i * 3 + 1] = c.y;
      craftPosBuf[i * 3 + 2] = worldZAligned;

      craftAttBuf[i * 4 + 0] = c.bank;
      craftAttBuf[i * 4 + 1] = c.yaw;
      craftAttBuf[i * 4 + 2] = c.pitch;
      craftAttBuf[i * 4 + 3] = c.flapPhase + c.slotSeed * 6.283;

      craftMetaBuf[i * 4 + 0] = c.craftType;
      craftMetaBuf[i * 4 + 1] = c.scale;
      craftMetaBuf[i * 4 + 2] = c.speed;
      craftMetaBuf[i * 4 + 3] = c.slotSeed;

      // Track nearest craft for stereo Doppler audio sync
      const dx = c.x - cam.pos[0];
      const dy = c.y - cam.pos[1];
      const d = Math.hypot(dx, dy, relZ);
      if (d < nearestDist) {
        nearestDist = d;
        nearestPan = Math.max(-1.0, Math.min(1.0, dx / Math.max(8.0, d * 0.65)));
        const approachSign = (relZ < 0 ? 1 : -1) * c.dirZ; // positive = approaching camera
        nearestDoppler = Math.max(0.72, Math.min(1.36, 1.0 + approachSign * (c.speed / 120.0)));
        nearestType = c.craftType;
      }
    }
    state.nearestCraft = { dist: nearestDist, pan: nearestPan, doppler: nearestDoppler, type: nearestType, active: !!state.skimmersOn };
  }

  let stormCapIdx = 0;
  let hornCapIdx = 0;

  function hash12JS(px, py) {
    let x = ((px * 0.1031) % 1 + 1) % 1;
    let y = ((py * 0.1031) % 1 + 1) % 1;
    let z = x;
    const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
    x += d; y += d; z += d;
    return ((((x + y) * z) % 1) + 1) % 1;
  }

  function vnoiseWrapJS(px, py, periodZ) {
    const ix = Math.floor(px), iy = Math.floor(py);
    const fx = px - ix, fy = py - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const z0 = ((iy % periodZ) + periodZ) % periodZ;
    const z1 = ((iy + 1) % periodZ + periodZ) % periodZ;
    const a = hash12JS(ix, z0);
    const b = hash12JS(ix + 1, z0);
    const c = hash12JS(ix, z1);
    const d = hash12JS(ix + 1, z1);
    return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
  }

  function smoothstepJS(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function smaxJS(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  }

  // Exact JS mirror of GLSL terrainHeight(xz) so low camera presets & Shift+drag never dip inside sand
  function terrainHeightJS(x, z) {
    const WRAP_Z = 1024.0;
    const ax = Math.abs(x);
    const zW = ((z % WRAP_Z) + WRAP_Z) % WRAP_Z;
    const ang1 = zW * (2.0 * Math.PI * 8.0 / WRAP_Z) + x * 0.032;
    const ang2 = zW * (2.0 * Math.PI * 16.0 / WRAP_Z) - x * 0.048 + 1.3;
    const ridge1 = 1.0 - Math.abs(Math.sin(ang1));
    const ridge2 = 1.0 - Math.abs(Math.sin(ang2));
    const nMed = vnoiseWrapJS(x * 0.045, zW * (48.0 / WRAP_Z), 48.0);
    const outerMask = smoothstepJS(18.0, 52.0, ax);
    const outerH = outerMask * (1.8 + 8.5 * ridge1 * ridge1 + 3.6 * ridge2 + 3.5 * nMed);
    const driftMask = smoothstepJS(9.5, 22.0, ax) * (1.0 - smoothstepJS(32.0, 54.0, ax));
    const tongueWave = 0.5 + 0.5 * Math.sin(zW * (2.0 * Math.PI * 24.0 / WRAP_Z) + Math.sign(x) * 1.1 + nMed * 2.5);
    const bankSlope = smoothstepJS(13.2, 24.5, ax) * 2.35;
    const driftH = driftMask * (tongueWave * 0.78 * smoothstepJS(9.5, 16.5, ax) + bankSlope * (0.55 + 0.45 * nMed));
    const duneH = -0.58 + outerH + driftH;

    const stepU = Math.max(0, Math.min(4.0, (ax - 13.2) / 0.68));
    const sIdx = Math.floor(stepU);
    const sFrac = stepU - sIdx;
    const bevelStep = (sIdx + smoothstepJS(0.0, 0.16, sFrac)) * -0.18;
    const baseH = (ax <= 13.2) ? 0.0 : ((ax >= 16.2) ? -0.85 : Math.max(-0.85, bevelStep));
    const trench = 1.0 - smoothstepJS(0.14, 0.34, Math.abs(ax - 12.1));
    const causewayH = baseH - trench * 0.16;
    return smaxJS(causewayH, duneH, 0.08);
  }

  function computeSunDir(state, pal) {
    const elevCtrl = state.sunElev != null ? state.sunElev : 0.42;
    const scale = pal && pal.sunElevScale != null ? pal.sunElevScale : 1.0;
    const elevRad = (0.10 + elevCtrl * 0.96) * scale;
    const az = pal && pal.sunAzim != null ? pal.sunAzim : -0.78;
    const ce = Math.cos(elevRad);
    const se = Math.sin(elevRad);
    // Sun shines from ahead-left/right (-Z with cross-canyon azimuth so pillars throw bold diagonal shafts)
    return [Math.sin(az) * ce, Math.max(0.06, se), -Math.cos(az) * ce];
  }

  HDEngine.registerScene({
    onBake(glRig) {
      const stone = bakeSandstoneTextures(glRig);
      const sand = bakeSandTextures(glRig);
      const basalt = bakeBasaltTextures(glRig);
      const terra = bakeTerracottaTextures(glRig);
      return {
        texStoneD: stone.texStoneD,
        texStoneN: stone.texStoneN,
        texSandD: sand.texSandD,
        texSandN: sand.texSandN,
        texBasaltD: basalt.texBasaltD,
        texBasaltN: basalt.texBasaltN,
        texTerraD: terra.texTerraD,
        texTerraN: terra.texTerraN
      };
    },

    onResize(glRig, w, h) {
      const depthFmt = glRig.extColorFloat ? 'RGBA32F' : (glRig.useHDR ? 'RGBA16F' : 'RGBA8');
      const hdrFmt = glRig.useHDR ? 'RGBA16F' : 'RGBA8';
      fboGBuf = glRig.createMRT(w, h, [
        { fmt: depthFmt, nearest: true },
        { fmt: hdrFmt, nearest: true },
        { fmt: hdrFmt, nearest: true }
      ]);
      fboLit = glRig.createRT(w, h, glRig.useHDR);
      fboCraft = glRig.createMRT(w, h, [
        { fmt: hdrFmt, nearest: true },
        { fmt: depthFmt, nearest: true }
      ]);
      fboVol = glRig.createRT(Math.max(80, w >> 1), Math.max(50, h >> 1), glRig.useHDR);
      fboOut = glRig.createRT(w, h, glRig.useHDR);
      if (!fboGBuf || !fboLit || !fboCraft || !fboVol || !fboOut) {
        throw new Error('Ochre Citadel deferred FBO allocation failed.');
      }
    },

    onDestroyRTs(glRig) {
      [fboGBuf, fboLit, fboCraft, fboVol, fboOut].forEach((rt) => glRig.destroyRT(rt));
      fboGBuf = fboLit = fboCraft = fboVol = fboOut = null;
    },

    onTick(dtRaw, dtSim, state, pal, cam) {
      if (state.stormAge === undefined) state.stormAge = 99.0;
      if (state.hornAge === undefined) state.hornAge = 99.0;
      if (!state.paused) {
        state.stormAge += dtSim;
        state.hornAge += dtSim;
      }

      // Smooth 14-second dust wall surge envelope
      let sEnv = 0.0;
      if (state.stormAge < 14.5) {
        const rise = Math.min(1.0, state.stormAge / 2.8);
        const fall = Math.max(0.0, 1.0 - Math.max(0.0, state.stormAge - 7.5) / 7.0);
        sEnv = rise * rise * (3.0 - 2.0 * rise) * fall * fall * (3.0 - 2.0 * fall);
      }
      state.stormIntensity = sEnv;

      // Citadel horn resonance envelope (~5.8s)
      let hEnv = 0.0;
      if (state.hornAge < 6.0) {
        const a = Math.min(1.0, state.hornAge / 0.55);
        const d = Math.exp(-Math.max(0.0, state.hornAge - 0.55) * 0.72);
        hEnv = a * d;
      }
      state.hornIntensity = hEnv;

      // Subtle micro exposure dip during peak dust wall
      state.exposureBoost = 1.0 - sEnv * 0.10;

      // Subtle acoustic tremor during Citadel Horn peak (only when not dragging)
      if (hEnv > 0.02 && !cam.dragging && !state.paused) {
        cam.userPitch += Math.sin(state.simTime * 31.0) * 0.00055 * hEnv;
      }

      // Low-camera ground clearance guard: never clip inside dune tongues or causeway steps
      const minCamY = terrainHeightJS(cam.pos[0], cam.pos[2]) + 0.55;
      if (cam.pos[1] < minCamY) cam.pos[1] = minCamY;

      // Advance persistent world-space winged skimmers & update stereo Doppler telemetry
      stepCrafts(dtSim, state.simTime, cam, state);
    },

    onEvent(id, { state, hud }) {
      if (id === 'storm') {
        state.stormAge = 0.0;
        const [line, sub] = STORM_CAPTIONS[stormCapIdx++ % STORM_CAPTIONS.length];
        HDEngine.setCaption(line, sub, 5200);
        hud.toast('Dust wall surge inbound', 1500);
      } else if (id === 'horn') {
        state.hornAge = 0.0;
        const [line, sub] = HORN_CAPTIONS[hornCapIdx++ % HORN_CAPTIONS.length];
        HDEngine.setCaption(line, sub, 4400);
        hud.toast('Citadel horn sounding', 1400);
      }
    },

    renderDeferred({ glRig, gl, progs, rtW, rtH, state, pal, cam, jitter, assets, runAO }) {
      const sunDir = computeSunDir(state, pal);
      const isLDR = glRig.useHDR ? 0.0 : 1.0;
      const farDepth = 480.0;
      const dustScale = (state.dustDensity != null ? state.dustDensity : 0.95) * (pal.dustBase != null ? pal.dustBase : 1.0);
      const windVal = (state.windIntensity != null ? state.windIntensity : 0.85) + (pal.squallFactor || 0.0) * 0.75 + (state.stormIntensity || 0.0) * 1.1;
      const stormVal = Math.min(1.5, (pal.squallFactor || 0.0) * 0.78 + (state.stormIntensity || 0.0));
      const hornVal = state.hornIntensity || 0.0;

      // PASS 1: G-BUFFER (3-attachment MRT)
      const uG = progs.gbuffer.uniforms;
      gl.useProgram(progs.gbuffer.program);
      gl.uniform2f(uG.uRes, rtW, rtH);
      gl.uniform3fv(uG.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uG.uCamMat, false, cam.mat);
      gl.uniform1f(uG.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uG.uJitter, jitter[0], jitter[1]);
      gl.uniform1f(uG.uTime, state.simTime);
      gl.uniform1f(uG.uFarDepth, farDepth);
      gl.uniform1f(uG.uIsLDR, isLDR);
      glRig.drawPass(progs.gbuffer, fboGBuf.fb, rtW, rtH, 3);

      // PASS 2: CORE HALF-RES GTAO + BILATERAL BLUR
      const aoTex = runAO(fboGBuf.texes[0], fboGBuf.texes[1]);

      // PASS 3: DEFERRED PBR SHADING + SKY + BASTION RIDGE + SOFT SUN SHADOWS
      const uS = progs.shade.uniforms;
      gl.useProgram(progs.shade.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboGBuf.texes[0]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fboGBuf.texes[1]);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fboGBuf.texes[2]);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, aoTex);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, assets.texStoneD);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, assets.texStoneN);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, assets.texSandD);
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, assets.texSandN);
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, assets.texBasaltD);
      gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, assets.texBasaltN);
      gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, assets.texTerraD);
      gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, assets.texTerraN);
      gl.uniform1i(uS.uGBuf0, 0);
      gl.uniform1i(uS.uGBuf1, 1);
      gl.uniform1i(uS.uGBuf2, 2);
      gl.uniform1i(uS.uAO, 3);
      gl.uniform1i(uS.uTexStoneD, 4);
      gl.uniform1i(uS.uTexStoneN, 5);
      gl.uniform1i(uS.uTexSandD, 6);
      gl.uniform1i(uS.uTexSandN, 7);
      gl.uniform1i(uS.uTexBasaltD, 8);
      gl.uniform1i(uS.uTexBasaltN, 9);
      gl.uniform1i(uS.uTexTerraD, 10);
      gl.uniform1i(uS.uTexTerraN, 11);
      gl.uniform2f(uS.uRes, rtW, rtH);
      gl.uniform3fv(uS.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uS.uCamMat, false, cam.mat);
      gl.uniform1f(uS.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uS.uJitter, jitter[0], jitter[1]);
      gl.uniform1f(uS.uTime, state.simTime);
      gl.uniform1f(uS.uFarDepth, farDepth);
      gl.uniform1f(uS.uIsLDR, isLDR);
      gl.uniform3fv(uS.uSunDir, sunDir);
      gl.uniform3fv(uS.uSunCol, pal.sunCol);
      gl.uniform3fv(uS.uSkyZenith, pal.skyZenith);
      gl.uniform3fv(uS.uSkyHorizon, pal.skyHorizon);
      gl.uniform3fv(uS.uShadowCol, pal.shadowCol);
      gl.uniform3fv(uS.uBounceCol, pal.bounceCol);
      gl.uniform3fv(uS.uFogCol, pal.fogCol);
      gl.uniform3fv(uS.uSandTint, pal.sandTint);
      gl.uniform3fv(uS.uEmissiveCol, pal.emissiveCol);
      gl.uniform1f(uS.uDustDensity, dustScale);
      gl.uniform1f(uS.uWind, windVal);
      gl.uniform1f(uS.uShadowContrast, state.shadowContrast != null ? state.shadowContrast : 1.06);
      gl.uniform1f(uS.uNightFactor, pal.nightFactor || 0.0);
      gl.uniform1f(uS.uOvercast, pal.overcastFactor || 0.0);
      gl.uniform1f(uS.uStorm, stormVal);
      glRig.drawPass(progs.shade, fboLit.fb, rtW, rtH);

      // PASS 3B: DEDICATED FULL-RES MULTI-PART DRAGONFLY SKIMMERS (writes RGB + merged depth MRT)
      const uC = progs.craft.uniforms;
      gl.useProgram(progs.craft.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboLit.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fboGBuf.texes[0]);
      gl.uniform1i(uC.uLit, 0);
      gl.uniform1i(uC.uGBuf0, 1);
      gl.uniform2f(uC.uRes, rtW, rtH);
      gl.uniform3fv(uC.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uC.uCamMat, false, cam.mat);
      gl.uniform1f(uC.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uC.uJitter, jitter[0], jitter[1]);
      gl.uniform1f(uC.uTime, state.simTime);
      gl.uniform1f(uC.uFarDepth, farDepth);
      gl.uniform1f(uC.uIsLDR, isLDR);
      gl.uniform3fv(uC.uSunDir, sunDir);
      gl.uniform3fv(uC.uSunCol, pal.sunCol);
      gl.uniform3fv(uC.uSkyZenith, pal.skyZenith);
      gl.uniform3fv(uC.uSkyHorizon, pal.skyHorizon);
      gl.uniform3fv(uC.uShadowCol, pal.shadowCol);
      gl.uniform3fv(uC.uBounceCol, pal.bounceCol);
      gl.uniform3fv(uC.uFogCol, pal.fogCol);
      gl.uniform1f(uC.uDustDensity, dustScale);
      gl.uniform1f(uC.uStorm, stormVal);
      gl.uniform1f(uC.uNightFactor, pal.nightFactor || 0.0);
      gl.uniform1f(uC.uOvercast, pal.overcastFactor || 0.0);
      gl.uniform1f(uC.uSkimmersOn, state.skimmersOn ? 1.0 : 0.0);
      gl.uniform3fv(uC['uCraftPos[0]'] || uC.uCraftPos, craftPosBuf);
      gl.uniform4fv(uC['uCraftAtt[0]'] || uC.uCraftAtt, craftAttBuf);
      gl.uniform4fv(uC['uCraftMeta[0]'] || uC.uCraftMeta, craftMetaBuf);
      glRig.drawPass(progs.craft, fboCraft.fb, rtW, rtH, 2);

      // PASS 4: HALF-RES VOLUMETRIC DUST SHAFTS, BLOWING SAND VEILS & DUST WALL (uses merged craft depth!)
      const uV = progs.vol.uniforms;
      gl.useProgram(progs.vol.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboCraft.texes[1]);
      gl.uniform1i(uV.uGBuf0, 0);
      gl.uniform2f(uV.uRes, fboVol.w, fboVol.h);
      gl.uniform3fv(uV.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uV.uCamMat, false, cam.mat);
      gl.uniform1f(uV.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uV.uJitter, jitter[0], jitter[1]);
      gl.uniform1f(uV.uTime, state.simTime);
      gl.uniform1f(uV.uFarDepth, farDepth);
      gl.uniform1f(uV.uIsLDR, isLDR);
      gl.uniform3fv(uV.uSunDir, sunDir);
      gl.uniform3fv(uV.uSunCol, pal.sunCol);
      gl.uniform3fv(uV.uFogCol, pal.fogCol);
      gl.uniform1f(uV.uDustDensity, dustScale);
      gl.uniform1f(uV.uWind, windVal);
      gl.uniform1f(uV.uStorm, stormVal);
      gl.uniform1f(uV.uHorn, hornVal);
      gl.uniform1f(uV.uNightFactor, pal.nightFactor || 0.0);
      gl.uniform1f(uV.uOvercast, pal.overcastFactor || 0.0);
      gl.uniform1f(uV.uShaftsOn, state.shaftsOn ? 1.0 : 0.0);
      gl.uniform1f(uV.uSandVeilsOn, state.sandVeilsOn ? 1.0 : 0.0);
      glRig.drawPass(progs.vol, fboVol.fb, fboVol.w, fboVol.h);

      // PASS 5: FULL-RES BILATERAL VOL COMPOSITE + HEAT HAZE + DUST MOTES (merged craft color & depth!)
      const uA = progs.atmo.uniforms;
      gl.useProgram(progs.atmo.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboCraft.texes[0]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fboVol.tex);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fboCraft.texes[1]);
      gl.uniform1i(uA.uLit, 0);
      gl.uniform1i(uA.uVol, 1);
      gl.uniform1i(uA.uGBuf0, 2);
      gl.uniform2f(uA.uRes, rtW, rtH);
      gl.uniform2f(uA.uVolTexel, 1.0 / fboVol.w, 1.0 / fboVol.h);
      gl.uniform3fv(uA.uCamPos, cam.pos);
      gl.uniformMatrix3fv(uA.uCamMat, false, cam.mat);
      gl.uniform1f(uA.uTanHalfFov, cam.tanHalfFov);
      gl.uniform2f(uA.uJitter, jitter[0], jitter[1]);
      gl.uniform1f(uA.uTime, state.simTime);
      gl.uniform1f(uA.uFarDepth, farDepth);
      gl.uniform1f(uA.uIsLDR, isLDR);
      gl.uniform3fv(uA.uSunDir, sunDir);
      gl.uniform3fv(uA.uSunCol, pal.sunCol);
      gl.uniform3fv(uA.uFogCol, pal.fogCol);
      gl.uniform3fv(uA.uShadowCol, pal.shadowCol);
      gl.uniform1f(uA.uDustDensity, dustScale);
      gl.uniform1f(uA.uWind, windVal);
      gl.uniform1f(uA.uStorm, stormVal);
      gl.uniform1f(uA.uHorn, hornVal);
      gl.uniform1f(uA.uNightFactor, pal.nightFactor || 0.0);
      gl.uniform1f(uA.uOvercast, pal.overcastFactor || 0.0);
      gl.uniform1f(uA.uHeatHazeOn, state.heatHazeOn ? 1.0 : 0.0);
      glRig.drawPass(progs.atmo, fboOut.fb, rtW, rtH);

      return { colorTex: fboOut.tex, depthTex: fboCraft.texes[1] };
    }
  });
})();
