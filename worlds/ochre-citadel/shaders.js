/* worlds/ochre-citadel/shaders.js (v2-v5 Architectural, Lighting & Performance Upgrade)
 *   1. OC_GBUFFER_FS — Exact battered brutalist monoliths (fixed taper clamp), slender tapered stelae,
 *                      colossal 256m alternating Gatehouse Lintel & Split Wedge Portal spans, deep
 *                      recessed wedge portals, colonnade arcades, canyon light gaps, dunes & cliffs.
 *   2. OC_SHADE_FS   — Fast biplanar/triplanar PBR sandstone/sand/bronze, crisp 14-step soft sun shadows,
 *                      rich cool-slate shadow bounce + warm sand overhang fill, zero sun-disk fog bleed,
 *                      clear Rayleigh+Mie sky & towering jagged Bastion Ridge horizon.
 *   3. OC_VOL_FS     — Ultra-fast 12-step half-res occluded diagonal dust shafts, crisp low blowing
 *                      sand veils (no milky soup!), and rolling ochre Dust Wall Surge.
 *   4. OC_ATMO_FS    — Fast 5-tap bilateral upsample, subtle thermal heat haze, sleek 3D winged skimmers
 *                      with fluttering blades, and sparse sunlit mineral motes.
 */
(() => {
  const SHARED_WORLD_GLSL = `
const float WRAP_Z = 1024.0;
const float BLOCK_Z = 128.0;
const float PI = 3.14159265;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Seamless periodic 2D value noise in Z (periodZ divides 1024)
float vnoiseWrap(vec2 p, float periodZ) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float z0 = mod(i.y, periodZ);
  float z1 = mod(i.y + 1.0, periodZ);
  float a = hash12(vec2(i.x, z0));
  float b = hash12(vec2(i.x + 1.0, z0));
  float c = hash12(vec2(i.x, z1));
  float d = hash12(vec2(i.x + 1.0, z1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float sdBox(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdChamferBox(vec3 p, vec3 b, float c) {
  vec3 q = abs(p) - b;
  float dBox = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
  float dEdge = (q.x + q.y + c) * 0.70710678;
  return max(dBox, dEdge);
}

// Exact battered (sloped trapezoidal) brutalist monolith/pylon — tapers cleanly to 0.18 m, grounded via baseDrop
float sdBatteredTower(vec3 p, vec3 halfBase, float slopeX, float slopeZ) {
  float h = halfBase.y;
  float yClamped = max(0.0, p.y);
  float bx = max(0.18, halfBase.x - yClamped * slopeX);
  float bz = max(0.18, halfBase.z - yClamped * slopeZ);
  float dx = (abs(p.x) - bx) * inversesqrt(1.0 + slopeX * slopeX);
  float dz = (abs(p.z) - bz) * inversesqrt(1.0 + slopeZ * slopeZ);
  float dy = max(-p.y, p.y - h);
  vec3 q = vec3(dx, dy, dz);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdBatteredGrounded(vec3 p, vec3 halfBase, float slopeX, float slopeZ, float baseDrop) {
  float h = halfBase.y;
  float yClamped = max(0.0, p.y);
  float bx = max(0.18, halfBase.x - yClamped * slopeX);
  float bz = max(0.18, halfBase.z - yClamped * slopeZ);
  float dx = (abs(p.x) - bx) * inversesqrt(1.0 + slopeX * slopeX);
  float dz = (abs(p.z) - bz) * inversesqrt(1.0 + slopeZ * slopeZ);
  float dy = max(-(p.y + baseDrop), p.y - h);
  vec3 q = vec3(dx, dy, dz);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float smax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

float sdCylinder(vec3 p, float r, float h) {
  vec2 d = abs(vec2(length(p.xz), p.y - h * 0.5)) - vec2(r, h * 0.5);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
}

float sdBatteredCyl(vec3 p, float rBase, float h, float slope, float baseDrop) {
  float r = max(0.25, rBase - max(0.0, p.y) * slope);
  float dR = (length(p.xz) - r) * inversesqrt(1.0 + slope * slope);
  float dY = max(-(p.y + baseDrop), p.y - h);
  return length(max(vec2(dR, dY), 0.0)) + min(max(dR, dY), 0.0);
}

// Fast seamless periodic sand dune + wall-banking drift height (exact wrap mod 1024 m)
float duneHeight(vec2 xz) {
  float ax = abs(xz.x);
  float zW = mod(xz.y, WRAP_Z);
  float ang1 = zW * (2.0 * PI * 8.0 / WRAP_Z) + xz.x * 0.032;
  float ang2 = zW * (2.0 * PI * 16.0 / WRAP_Z) - xz.x * 0.048 + 1.3;
  float ridge1 = 1.0 - abs(sin(ang1));
  float ridge2 = 1.0 - abs(sin(ang2));
  float nMed = vnoiseWrap(vec2(xz.x * 0.045, zW * (48.0 / WRAP_Z)), 48.0);

  // Outer rolling barchan dune sea beyond the flanking monoliths (persists cleanly to 480 m horizon)
  float outerMask = smoothstep(18.0, 52.0, ax);
  float outerH = outerMask * (1.8 + 8.5 * ridge1 * ridge1 + 3.6 * ridge2 + 3.5 * nMed);

  // Organic wind-blown sand tongues encroaching naturally onto outer promenade slabs (|x| = 9.5..24 m)
  float driftMask = smoothstep(9.5, 22.0, ax) * (1.0 - smoothstep(32.0, 54.0, ax));
  float tongueWave = 0.5 + 0.5 * sin(zW * (2.0 * PI * 24.0 / WRAP_Z) + sign(xz.x) * 1.1 + nMed * 2.5);
  float bankSlope = smoothstep(13.2, 24.5, ax) * 2.35;
  float driftH = driftMask * (tongueWave * 0.78 * smoothstep(9.5, 16.5, ax) + bankSlope * (0.55 + 0.45 * nMed));

  return -0.58 + outerH + driftH;
}

// Unified beveled heightfield terrain: central causeway slabs, drainage trench, curb steps & aeolian dunes
float causewayHeight(vec2 xz, out float isTrench) {
  float ax = abs(xz.x);
  // Crisp chamfered 4-step descent across |x| = 13.2..16.2 m (continuous bevel avoids grazing flicker)
  float stepU = clamp((ax - 13.2) / 0.68, 0.0, 4.0);
  float sIdx = floor(stepU);
  float sFrac = stepU - sIdx;
  float bevelStep = (sIdx + smoothstep(0.0, 0.16, sFrac)) * -0.18;
  float baseH = (ax <= 13.2) ? 0.0 : ((ax >= 16.2) ? -0.85 : max(-0.85, bevelStep));

  // Recessed ceremonial channel along |x| = 12.1 m
  isTrench = 1.0 - smoothstep(0.14, 0.34, abs(ax - 12.1));
  return baseH - isTrench * 0.16;
}

float terrainHeight(vec2 xz) {
  float tr;
  float ch = causewayHeight(xz, tr);
  float dh = duneHeight(xz);
  // Smooth sand-over-stone fillet eliminates jagged seam pixels where dunes lap onto steps
  return smax(ch, dh, 0.08);
}

// Fast macro shadow/occlusion SDF matching all 8 districts & 4 overhead spans
float mapMacroArch(vec3 p) {
  float zW = mod(p.z, WRAP_Z);
  float bIdx = floor(zW / BLOCK_Z);
  float zLoc = mod(zW, BLOCK_Z) - BLOCK_Z * 0.5;
  float ax = abs(p.x);
  float side = p.x >= 0.0 ? 1.0 : -1.0;

  float seed = hash12(vec2(bIdx, side * 1.7 + 3.0));
  int arch = int(mod(bIdx + (side > 0.0 ? 0.0 : 3.0), 8.0));

  float wallX = (arch == 2) ? 36.5 : ((arch == 5) ? 24.5 : (23.5 + seed * 2.5));
  float towerW = (arch == 2) ? 14.0 : ((arch == 4) ? 12.0 : (17.0 + seed * 6.0));
  float towerH = (arch == 0) ? (88.0 + seed * 14.0)
               : (arch == 1) ? (56.0 + seed * 12.0)
               : (arch == 2) ? (40.0 + seed * 10.0)
               : (arch == 3) ? (92.0 + seed * 16.0)
               : (arch == 4) ? (74.0 + seed * 14.0)
               : (arch == 5) ? (68.0 + seed * 10.0)
               : (arch == 6) ? (60.0 + seed * 12.0)
               :               (84.0 + seed * 14.0);
  float halfLen = (arch == 2) ? 26.0 : ((arch == 6) ? 46.0 : 50.0);

  vec3 tp = vec3(ax - (wallX + towerW), p.y, zLoc);
  float d = sdBatteredGrounded(tp, vec3(towerW, towerH, halfLen), 0.14, 0.06, 3.5);
  if (arch == 6) {
    // Wind-carved central notch lets dramatic sunlit beams pour through the ruined monolith!
    float dNotch = sdBox(vec3(ax - (wallX + 8.0), p.y - 36.0, zLoc), vec3(24.0, 26.0, 15.0));
    d = max(d, -dNotch);
  }

  // 4-Variant overhead spans every 256 m (spanIdx: 3=bridge, 2=split wedge, 1=aqueduct, 0=open plaza pylons)
  float spanIdx = floor(zW / 256.0);
  float zSpan = mod(zW, 256.0) - 128.0;
  float dSpanBound = abs(zSpan) - 16.0;
  if (dSpanBound < d) {
    int sp = int(mod(spanIdx, 4.0));
    if (sp == 3) {
      float dPier = sdBatteredGrounded(vec3(ax - 26.5, p.y, zSpan), vec3(6.6, 44.0, 12.5), 0.08, 0.10, 3.5);
      float dTop = sdBatteredTower(vec3(p.x, p.y - 30.0, zSpan), vec3(34.0, 13.0, 10.5), 0.0, 0.20);
      d = min(d, min(dPier, dTop));
    } else if (sp == 2) {
      float dPier = sdBatteredGrounded(vec3(ax - 26.5, p.y, zSpan), vec3(6.6, 46.0, 12.0), 0.08, 0.10, 3.5);
      float slitHalfW = max(3.8, 7.6 - max(0.0, p.y - 31.0) * 0.22);
      float dSlit = (slitHalfW - ax) * 0.976;
      float dTop = max(sdBatteredTower(vec3(ax - 24.5, p.y - 31.0, zSpan), vec3(20.5, 14.5, 10.0), 0.0, 0.20), dSlit);
      d = min(d, min(dPier, dTop));
    } else if (sp == 1) {
      float dPier = sdBatteredGrounded(vec3(ax - 25.5, p.y, zSpan), vec3(5.8, 50.0, 10.5), 0.07, 0.08, 3.5);
      float dDeck = sdBox(vec3(p.x, p.y - 47.0, zSpan), vec3(32.0, 2.2, 6.5));
      float dBot = sdBox(vec3(p.x, p.y - 38.5, zSpan), vec3(32.0, 1.8, 6.0));
      d = min(d, min(dPier, min(dDeck, dBot)));
    } else {
      float dPylon = sdBatteredGrounded(vec3(ax - 22.5, p.y, zSpan), vec3(4.8, 54.0, 5.2), 0.06, 0.06, 3.5);
      d = min(d, dPylon);
    }
  } else {
    d = min(d, dSpanBound);
  }
  return d;
}
`;

  /* =========================================================================
   * PASS 1: OC_GBUFFER_FS — Full-res 3-attachment MRT raymarcher
   * ========================================================================= */
  const OC_GBUFFER_FS = `#version 300 es
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outGBuf0;
layout(location = 1) out vec4 outGBuf1;
layout(location = 2) out vec4 outGBuf2;

uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;
${SHARED_WORLD_GLSL}

struct HitInfo {
  float d;
  float mat;
  float cavity;
  float seed;
  float emissive;
};

HitInfo mapArch(vec3 p) {
  float zW = mod(p.z, WRAP_Z);
  float bIdx = floor(zW / BLOCK_Z);
  float zLoc = mod(zW, BLOCK_Z) - BLOCK_Z * 0.5;
  float ax = abs(p.x);
  float side = p.x >= 0.0 ? 1.0 : -1.0;

  float seed = hash12(vec2(bIdx, side * 1.7 + 3.0));
  // 8 unique archetypes across 1024 m with +3 side offset => 16 distinct elevations (zero mirrored clones!)
  int arch = int(mod(bIdx + (side > 0.0 ? 0.0 : 3.0), 8.0));

  HitInfo res;
  res.d = 1e5;
  res.mat = 0.0;
  res.cavity = 1.0;
  res.seed = seed;
  res.emissive = 0.0;

  // ---- A. 4-VARIANT CEREMONIAL PROMENADE PROPS (every 32 m at |x| = 14.3 m, bedrock-grounded -3.5 m) ----
  float propCell = floor((zW + 16.0) / 32.0);
  float zPlinth = mod(zW + 16.0, 32.0) - 16.0;
  int propType = int(mod(propCell + (side > 0.0 ? 0.0 : 2.0), 4.0));
  float propTopY = (propType == 2) ? 13.8 : ((propType == 1) ? 9.0 : ((propType == 3) ? 4.8 : 8.6));
  float dPropBound = sdBox(vec3(ax - 14.3, p.y - (propTopY * 0.5 - 0.8), zPlinth), vec3(2.4, propTopY * 0.5 + 1.6, 2.8));
  if (dPropBound < res.d) {
    vec3 op = vec3(ax - 14.3, p.y + 0.75, zPlinth);
    if (propType == 0) {
      // 0: Tapered Monumental Stele (ashlar plinth + dark basalt obelisk + bronze inlay & amber crown)
      float dBase1 = sdBatteredGrounded(op, vec3(1.36, 0.98, 1.48), 0.20, 0.20, 2.75);
      float dBase2 = sdBatteredTower(op - vec3(0.0, 0.85, 0.0), vec3(0.88, 0.72, 0.98), 0.14, 0.14);
      float dShaft = sdBatteredTower(op - vec3(0.0, 1.48, 0.0), vec3(0.62, 5.45, 0.70), 0.068, 0.072);
      float dCap = sdBatteredTower(op - vec3(0.0, 6.88, 0.0), vec3(0.30, 0.54, 0.34), 0.15, 0.15);
      float isInlay = (op.x < -0.18 && abs(op.z) < 0.12 && op.y > 1.8 && op.y < 6.7) ? 1.0 : 0.0;
      if (dBase1 < res.d) { res.d = dBase1; res.mat = 1.0; res.cavity = 0.92; res.seed = 0.55; res.emissive = 0.0; }
      float dUpper = min(dBase2, dShaft);
      if (dUpper < res.d) {
        res.d = dUpper;
        res.mat = isInlay > 0.5 ? 5.0 : 6.0;
        res.cavity = isInlay > 0.5 ? 0.55 : 0.94;
        res.seed = 0.65;
        res.emissive = isInlay * smoothstep(6.7, 5.5, op.y) * 0.26;
      }
      if (dCap < res.d) {
        res.d = dCap; res.mat = 5.0; res.cavity = 0.92; res.seed = 0.85;
        res.emissive = smoothstep(0.24, 0.04, abs(op.y - 7.20));
      }
    } else if (propType == 1) {
      // 1: Twin-Fin Wind Vane & Sunken Ember Brazier Basin
      float dPed = sdBatteredGrounded(op, vec3(1.56, 1.65, 1.62), 0.14, 0.14, 2.75);
      float dBasinCut = sdBox(op - vec3(0.0, 1.68, 0.0), vec3(0.88, 0.42, 0.94));
      float dBraz = max(dPed, -dBasinCut);
      float dEmber = sdBox(op - vec3(0.0, 1.38, 0.0), vec3(0.72, 0.14, 0.78));
      float dFinL = sdBatteredTower(op - vec3(0.0, 1.55, -1.08), vec3(0.24, 5.65, 0.14), 0.02, 0.01);
      float dFinR = sdBatteredTower(op - vec3(0.0, 1.55,  1.08), vec3(0.24, 5.65, 0.14), 0.02, 0.01);
      float dCross = sdBox(op - vec3(0.0, 6.45, 0.0), vec3(0.14, 0.16, 1.15));
      float dVane = min(min(dFinL, dFinR), dCross);
      if (dBraz < res.d) {
        res.d = dBraz; res.mat = (op.y > 1.25) ? 6.0 : 1.0; res.cavity = (dBasinCut < 0.2) ? 0.42 : 0.92; res.seed = 0.40; res.emissive = 0.0;
      }
      if (dEmber < res.d) {
        res.d = dEmber; res.mat = 5.0; res.cavity = 0.95; res.seed = 0.9; res.emissive = 1.15;
      }
      if (dVane < res.d) {
        res.d = dVane; res.mat = 5.0; res.cavity = 0.90; res.seed = 0.78; res.emissive = 0.0;
      }
    } else if (propType == 2) {
      // 2: Tall Bronze Standard with Wind-Animated Fluttering Terracotta Cloth Banner
      float dBase = sdBatteredGrounded(op, vec3(1.15, 1.45, 1.15), 0.22, 0.22, 2.75);
      float dPole = sdBatteredCyl(op - vec3(0.0, 1.30, 0.0), 0.15, 11.4, 0.008, 0.2);
      float dArm = sdBox(op - vec3(-0.78, 11.65, 0.0), vec3(0.85, 0.09, 0.10));
      float dOrb = length(op - vec3(0.0, 12.85, 0.0)) - 0.22;
      float dMast = min(min(dPole, dArm), dOrb);
      // Fluttering cloth banner hanging from arm (y = 5.4..11.6 m)
      float drop = clamp((11.6 - op.y) / 6.2, 0.0, 1.0);
      float flutter = sin(op.y * 1.45 - uTime * 3.8 + propCell * 2.1) * (0.28 + 0.55 * drop);
      float swayX = cos(op.y * 0.95 - uTime * 2.6 + propCell) * 0.16 * drop;
      float dBanner = sdBox(vec3(op.x + 1.02 + swayX, op.y - 8.5, op.z + flutter * 0.38), vec3(0.56, 3.05, 0.052)) * 0.72;
      if (dBase < res.d) { res.d = dBase; res.mat = 1.0; res.cavity = 0.92; res.seed = 0.3; res.emissive = 0.0; }
      if (dMast < res.d) { res.d = dMast; res.mat = 5.0; res.cavity = 0.94; res.seed = 0.8; res.emissive = (dOrb < 0.06) ? 0.85 : 0.0; }
      if (dBanner < res.d) { res.d = dBanner; res.mat = 7.0; res.cavity = 0.88; res.seed = fract(propCell * 0.29); res.emissive = 0.0; }
    } else {
      // 3: Low Carved Limestone Milestone Slab & Dual Lantern Bollard
      float dBase = sdBatteredGrounded(op, vec3(1.18, 0.72, 1.85), 0.18, 0.12, 2.75);
      float dSlab = sdChamferBox(op - vec3(0.0, 2.10, 0.0), vec3(0.44, 1.55, 1.38), 0.14);
      float isGlyph = (abs(op.x) > 0.30 && abs(op.z) < 0.95 && abs(mod(op.y - 1.2, 0.72) - 0.36) < 0.08) ? 1.0 : 0.0;
      float dLantern = sdBox(vec3(op.x, op.y - 3.32, abs(op.z) - 1.08), vec3(0.48, 0.18, 0.18));
      if (dBase < res.d) { res.d = dBase; res.mat = 6.0; res.cavity = 0.92; res.seed = 0.45; res.emissive = 0.0; }
      if (dSlab < res.d) {
        res.d = dSlab;
        res.mat = (isGlyph > 0.5) ? 5.0 : 1.0;
        res.cavity = (isGlyph > 0.5) ? 0.52 : 0.95;
        res.seed = 0.62;
        res.emissive = 0.0;
      }
      if (dLantern < res.d) { res.d = dLantern; res.mat = 5.0; res.cavity = 0.9; res.seed = 0.8; res.emissive = 0.95; }
    }
  } else {
    res.d = min(res.d, dPropBound + 0.04);
  }

  // ---- B. 8 UNIQUE BRUTALIST DISTRICT ARCHETYPES (bedrock-grounded -3.5 m, mixed materials!) ----
  float wallX = (arch == 2) ? 36.5 : ((arch == 5) ? 24.5 : (23.5 + seed * 2.5));
  float towerW = (arch == 2) ? 14.0 : ((arch == 4) ? 12.0 : (17.0 + seed * 6.0));
  float towerH = (arch == 0) ? (88.0 + seed * 14.0)
               : (arch == 1) ? (56.0 + seed * 12.0)
               : (arch == 2) ? (40.0 + seed * 10.0)
               : (arch == 3) ? (92.0 + seed * 16.0)
               : (arch == 4) ? (74.0 + seed * 14.0)
               : (arch == 5) ? (68.0 + seed * 10.0)
               : (arch == 6) ? (60.0 + seed * 12.0)
               :               (84.0 + seed * 14.0);
  float halfLen = (arch == 2) ? 26.0 : ((arch == 6) ? 46.0 : 50.0);

  // District primary material (ashlar=1, basalt=6, fluted terracotta=7)
  float dTower = 1e5;
  float towerCav = 1.0;
  float towerEmiss = 0.0;
  float towerMat = (arch == 3) ? 6.0 : ((arch == 4) ? 7.0 : 1.0);

  if (arch == 4) {
    // ARCH 4: Clustered Fluted Terracotta Wind-Tower Silos + Dark Basalt Wind-Scoop Crowns
    for (int s = -1; s <= 1; s++) {
      float fs = float(s);
      float sH = towerH * (s == 0 ? 1.12 : (s < 0 ? 0.92 : 0.84));
      float sR = (s == 0 ? 12.2 : 10.0);
      vec3 sp = vec3(ax - (wallX + 13.5 + (s == 0 ? -2.0 : 2.0)), p.y, zLoc - fs * 29.0);
      float dSilo = sdBatteredCyl(sp, sR, sH, 0.045, 3.5);
      // Dark basalt recessed wind-scoop crown atop each silo
      float dScoop = sdBatteredCyl(sp - vec3(0.0, sH - 2.0, 0.0), sR * 0.80, 12.5, 0.02, 0.0);
      float dLouver = sdBox(vec3(sp.x + sR * 0.65, sp.y - (sH + 4.5), sp.z), vec3(3.6, 3.8, sR * 0.42));
      if (-dLouver > dScoop) { dScoop = max(dScoop, -dLouver); }
      if (dSilo < dTower) {
        dTower = dSilo;
        towerMat = (sp.y < 10.0) ? 1.0 : ((abs(mod(sp.y, 18.0) - 9.0) < 0.7) ? 6.0 : 7.0);
        towerCav = 0.92;
        towerEmiss = 0.0;
      }
      if (dScoop < dTower) {
        dTower = dScoop;
        towerMat = 6.0;
        towerCav = (-dLouver > dScoop - 0.5) ? 0.25 : 0.94;
        towerEmiss = (dLouver < 0.05 && abs(sp.z) < sR * 0.20) ? 0.22 : 0.0;
      }
    }
    // Connecting ashlar base podium linking the 3 wind silos
    float dPod = sdBatteredGrounded(vec3(ax - (wallX + 8.0), p.y, zLoc), vec3(10.0, 10.5, 48.0), 0.14, 0.08, 3.5);
    if (dPod < dTower) { dTower = dPod; towerMat = 1.0; towerCav = 0.90; towerEmiss = 0.0; }
  } else if (arch == 5) {
    // ARCH 5: 4-Tier Stepped Ziggurat (ochre -> terracotta -> basalt -> ashlar) + Deep Sanctuary Portal + Grand Stair
    for (int tier = 0; tier < 4; tier++) {
      float ft = float(tier);
      float y0 = ft * 16.0;
      float tH = (tier == 3) ? 20.0 : 17.5;
      float tW = max(10.0, 24.0 - ft * 3.8);
      float tLen = 50.0 - ft * 6.5;
      float dTier = sdBatteredGrounded(vec3(ax - (wallX + ft * 5.8 + tW), p.y - y0, zLoc), vec3(tW, tH, tLen), 0.12, 0.08, tier == 0 ? 3.5 : 0.5);
      if (dTier < dTower) {
        dTower = dTier;
        towerMat = (tier == 1) ? 7.0 : ((tier == 2) ? 6.0 : 1.0);
        towerCav = 0.94;
        towerEmiss = 0.0;
      }
      // Deep recessed dark-bronze sanctuary portal in top ziggurat tier (zero flat yellow rectangle!)
      if (tier == 3 && abs(zLoc) < 6.0 && p.y > y0 + 2.0 && p.y < y0 + 16.0) {
        float sanctX = wallX + ft * 5.8 + max(0.0, p.y - y0) * 0.12;
        float dSanct = sdBox(vec3(ax - (sanctX + 2.2), p.y - (y0 + 8.5), zLoc), vec3(3.4, 5.8, 3.8));
        if (-dSanct > dTower) {
          dTower = max(dTower, -dSanct);
          towerCav = 0.20;
          towerMat = 5.0;
          towerEmiss = smoothstep(0.9, 0.15, abs(zLoc)) * smoothstep(y0 + 14.0, y0 + 4.0, p.y) * 0.78;
        }
        float dSMul = sdBox(vec3(ax - (sanctX + 1.4), p.y - (y0 + 8.5), mod(zLoc + 1.2, 2.4) - 1.2), vec3(0.28, 5.8, 0.16));
        if (dSMul < dTower) { dTower = dSMul; towerMat = 6.0; towerCav = 0.75; towerEmiss = 0.0; }
      }
    }
    // Exterior ceremonial diagonal grand stair & basalt balustrade climbing inward facade
    float stairZ = p.y * 0.85 - 24.0;
    float dStair = sdBox(vec3(ax - (wallX - 0.8 + p.y * 0.36), p.y - 26.0, zLoc - stairZ), vec3(2.8, 26.5, 4.6)) * 0.68;
    float dBalustrade = sdBox(vec3(ax - (wallX - 1.4 + p.y * 0.36), p.y - 26.5, abs(zLoc - stairZ) - 4.4), vec3(2.0, 27.0, 0.65)) * 0.68;
    if (p.y < 52.0 && p.y > -2.0) {
      float dS = min(dStair, dBalustrade);
      if (dS < dTower) {
        dTower = dS;
        towerMat = (dBalustrade < dStair) ? 6.0 : 1.0;
        towerCav = 0.88;
        towerEmiss = 0.0;
      }
    }
  } else {
    // Shared main monolith mass for Archetypes 0, 1, 2, 3, 6, 7
    vec3 tp = vec3(ax - (wallX + towerW), p.y, zLoc);
    dTower = sdBatteredGrounded(tp, vec3(towerW, towerH, halfLen), 0.14, 0.06, 3.5);
    float faceX = wallX + max(0.0, p.y) * 0.14;

    if (arch == 0 && dTower < 11.5 && p.y > -0.5 && p.y < towerH + 2.0) {
      // ARCH 0: Grand Wedge Citadel — Deep 2-step beveled portal + bronze vertical mullions + hearth depth
      if (abs(zLoc) < 20.0 && p.y < 34.0) {
        float pHW1 = max(3.0, 11.2 - p.y * 0.18);
        float dCut1 = sdBox(vec3(ax - (faceX + 1.5), p.y - 13.0, zLoc), vec3(3.2, 13.2, pHW1));
        float pHW2 = max(1.8, 6.8 - p.y * 0.16);
        float dCut2 = sdBox(vec3(ax - (faceX + 4.2), p.y - 10.5, zLoc), vec3(3.8, 10.8, pHW2));
        float dPortal = min(dCut1, dCut2);
        if (-dPortal > dTower) {
          dTower = max(dTower, -dPortal);
          towerCav = (ax > faceX + 3.8) ? 0.22 : 0.44;
          if (ax > faceX + 6.8) {
            towerMat = 6.0;
            towerEmiss = smoothstep(1.25, 0.12, abs(zLoc)) * smoothstep(16.0, 2.0, p.y) * 0.78;
          }
        }
        // Recessed vertical bronze mullions inside portal gallery
        if (abs(zLoc) < pHW2 - 0.6 && p.y < 20.0 && p.y > 0.5) {
          float zMul = mod(zLoc + 1.2, 2.4) - 1.2;
          float dMul = sdBox(vec3(ax - (faceX + 4.6), p.y - 10.0, zMul), vec3(0.28, 10.2, 0.16));
          if (dMul < dTower) { dTower = dMul; towerMat = 5.0; towerCav = 0.72; }
        }
        // Dark basalt cantilevered chamfered lintel hood crowning the portal
        float dHood = sdChamferBox(vec3(ax - (faceX + 0.5), p.y - 27.6, zLoc), vec3(3.2, 2.2, 14.5), 0.70);
        if (dHood < dTower) { dTower = dHood; towerMat = 6.0; towerCav = 0.90; }
      }
      // Subtle horizontal basalt cornice band
      if (abs(mod(p.y + 4.0, 22.0) - 11.0) < 0.85 && p.y > 32.0 && p.y < towerH - 6.0) {
        float dBand = sdBox(vec3(ax - (faceX + 0.3), mod(p.y + 4.0, 22.0) - 11.0, zLoc), vec3(1.1, 0.85, halfLen - 2.0));
        if (dBand < dTower) { dTower = dBand; towerMat = 6.0; towerCav = 0.86; }
      }
    } else if (arch == 1 && dTower < 11.5 && p.y > -0.5 && p.y < towerH + 2.0) {
      // ARCH 1: Double-Tier Colonnade Sanctuary — Fluted Terracotta Drums + Upper Mullioned Gallery
      if (p.y < 14.8 && abs(zLoc) < halfLen - 3.5) {
        float zBay = mod(zLoc + 8.0, 16.0) - 8.0;
        float dBay = sdBox(vec3(ax - (faceX + 4.4), p.y - 6.6, zBay), vec3(5.8, 7.2, 5.4));
        if (-dBay > dTower) { dTower = max(dTower, -dBay); towerCav = 0.24; towerMat = 6.0; }
        // Fluted terracotta cylindrical column standing in each colonnade pier
        float dCol = sdBatteredCyl(vec3(ax - (faceX + 1.2), p.y, mod(zLoc, 16.0) - 8.0), 1.85, 14.2, 0.03, 3.5);
        if (dCol < dTower) { dTower = dCol; towerMat = 7.0; towerCav = 0.94; }
      }
      // Mid-story dark basalt cornice belt & dust sill
      float dBelt = sdChamferBox(vec3(ax - (faceX + 0.1), p.y - 16.2, zLoc), vec3(2.4, 1.4, halfLen - 1.0), 0.45);
      if (dBelt < dTower) { dTower = dBelt; towerMat = 6.0; towerCav = 0.90; }
      // Upper recessed clerestory arcade with bronze mullions
      if (p.y > 18.0 && p.y < 32.0 && abs(zLoc) < halfLen - 5.0) {
        float zUp = mod(zLoc + 6.0, 12.0) - 6.0;
        float dUpBay = sdBox(vec3(ax - (faceX + 3.2), p.y - 25.0, zUp), vec3(4.0, 6.2, 3.8));
        if (-dUpBay > dTower) {
          dTower = max(dTower, -dUpBay);
          towerCav = 0.28;
          towerMat = 7.0;
          towerEmiss = (ax > faceX + 6.2 && abs(zUp) < 1.2) ? 0.55 : 0.0;
        }
        float dUpMul = sdBox(vec3(ax - (faceX + 3.8), p.y - 25.0, zUp), vec3(0.32, 6.2, 0.18));
        if (dUpMul < dTower) { dTower = dUpMul; towerMat = 5.0; towerCav = 0.80; }
      }
    } else if (arch == 2) {
      // ARCH 2: Open Dune Amphitheater Recess — Stepped Terracotta & Ochre Seating Terraces seated cleanly on stone!
      for (int st = 0; st < 4; st++) {
        float fs = float(st);
        float dStep = sdBatteredGrounded(
          vec3(ax - (23.8 + fs * 3.4), p.y, zLoc),
          vec3(2.8, 2.2 + fs * 1.9, 30.0 - fs * 2.4), 0.08, 0.06, 3.5
        );
        if (dStep < dTower) {
          dTower = dStep;
          towerMat = (st == 1 || st == 3) ? 7.0 : 1.0;
          towerCav = 0.92;
        }
      }
    } else if (arch == 3 && dTower < 11.5 && p.y > -0.5 && p.y < towerH + 2.0) {
      // ARCH 3: Dark Basalt Fortress Keep — Tall Narrow Bronze-Mullioned Embrasure Slits + Crenellations
      float zBay = mod(zLoc + 8.0, 16.0) - 8.0;
      if (abs(zLoc) < halfLen - 5.0 && p.y > 14.0 && p.y < towerH - 12.0) {
        float dEmbr = sdBox(vec3(ax - (faceX + 2.6), p.y - (towerH * 0.48), zBay), vec3(4.0, towerH * 0.28, 1.35));
        if (-dEmbr > dTower) {
          dTower = max(dTower, -dEmbr);
          towerCav = 0.22;
          towerMat = 5.0;
          float lit = step(0.56, hash12(vec2(bIdx * 5.0, floor((zLoc + 50.0) / 16.0))));
          towerEmiss = lit * smoothstep(1.1, 0.25, abs(zBay)) * smoothstep(20.0, 42.0, p.y) * 0.85;
        }
        float dFin = sdBox(vec3(ax - (faceX + 1.8), p.y - (towerH * 0.48), zBay), vec3(0.32, towerH * 0.28, 0.18));
        if (dFin < dTower) { dTower = dFin; towerMat = 5.0; towerCav = 0.82; }
      }
      // Pale ashlar lower podium under stark dark basalt fortress wall
      if (p.y < 11.5) towerMat = 1.0;
      // Stepped crenellated crown fins along parapet
      if (p.y > towerH - 8.0 && abs(zBay) < 2.8) {
        float dMerlon = sdBatteredTower(vec3(ax - (faceX + 2.4), p.y - (towerH - 1.0), zBay), vec3(3.6, 8.5, 2.8), 0.08, 0.08);
        if (dMerlon < dTower) { dTower = dMerlon; towerMat = 6.0; towerCav = 0.94; }
      }
    } else if (arch == 6) {
      // ARCH 6: Wind-Buried Eroded Ruin Monolith — Broken Twin Halves + Exposed Basalt Ribs
      float dNotch = sdBox(vec3(ax - (wallX + 8.0), p.y - 36.0, zLoc), vec3(24.0, 26.0, 15.0));
      if (-dNotch > dTower) { dTower = max(dTower, -dNotch); towerCav = 0.55; towerMat = 7.0; }
      // Protruding broken dark basalt structural ribs inside the wind-carved ruin notch
      if (abs(zLoc) < 16.0 && p.y > 10.0 && p.y < 52.0) {
        float yRib = mod(p.y, 10.0) - 5.0;
        float dRuRib = sdBox(vec3(ax - (wallX + 11.5), yRib, zLoc), vec3(5.8, 0.95, 15.8));
        if (dRuRib < dTower) { dTower = dRuRib; towerMat = 6.0; towerCav = 0.78; }
      }
    } else if (arch == 7 && dTower < 11.5 && p.y > -0.5 && p.y < towerH + 2.0) {
      // ARCH 7: Exoskeleton Ribbed Vault Bastion — Projecting Basalt Flying Ribs + Terracotta Niches
      float zRib = mod(zLoc + 7.5, 15.0) - 7.5;
      float dNiche = sdBox(vec3(ax - (faceX + 2.8), p.y - 36.0, zRib), vec3(3.8, 26.0, 4.4));
      if (-dNiche > dTower) {
        dTower = max(dTower, -dNiche);
        towerMat = 7.0;
        towerCav = 0.36;
        towerEmiss = (abs(zRib) < 0.7 && p.y > 24.0 && p.y < 48.0) ? 0.42 : 0.0;
      }
      // Heavy projecting dark basalt exoskeleton buttress fins strapping the entire wall
      float dExoRib = sdBatteredGrounded(vec3(ax - (faceX - 0.8), p.y, zRib - 7.5), vec3(2.8, towerH + 5.5, 1.45), 0.02, 0.015, 3.5);
      float dExoRib2 = sdBatteredGrounded(vec3(ax - (faceX - 0.8), p.y, zRib + 7.5), vec3(2.8, towerH + 5.5, 1.45), 0.02, 0.015, 3.5);
      float dExo = min(dExoRib, dExoRib2);
      if (dExo < dTower) { dTower = dExo; towerMat = 6.0; towerCav = 0.94; }
    }

    // Monumental sloped plinth skirt (chamfered top edge eliminates flat sky-reflecting seam behind sand banks!)
    if (arch != 2) {
      vec3 plinthP = vec3(ax - (wallX + 2.0), p.y + 1.2, zLoc);
      float dPlinth = sdBatteredGrounded(plinthP, vec3(5.0, 4.8, halfLen + 2.5), 0.34, 0.12, 2.3);
      if (dPlinth < dTower) { dTower = dPlinth; towerMat = 1.0; towerCav = 0.92; towerEmiss = 0.0; }
    }
  }

  if (dTower < res.d) {
    res.d = dTower;
    res.mat = towerMat;
    res.cavity = towerCav;
    res.seed = seed;
    res.emissive = towerEmiss;
  }

  // Distinct upper skyline crowns with crisp cornice trim (zero plain flat crown boxes!)
  if (arch == 0) {
    vec3 cp = vec3(ax - (wallX + towerW + 6.5), p.y - towerH * 0.62, zLoc - side * 10.0);
    float dCrown = sdBatteredTower(cp, vec3(towerW * 0.56, towerH * 0.58, halfLen * 0.44), 0.09, 0.08);
    if (dCrown < res.d) {
      float band = abs(mod(cp.y, 14.0) - 7.0);
      res.d = dCrown;
      res.mat = (band < 0.7) ? 5.0 : 6.0;
      res.cavity = (band < 0.7) ? 0.65 : 0.96;
      res.seed = fract(seed + 0.37);
      res.emissive = (band < 0.45 && cp.y > towerH * 0.38 && abs(cp.z) < 6.0) ? 0.45 : 0.0;
    }
  } else if (arch == 3) {
    vec3 cp = vec3(ax - (wallX + towerW + 5.0), p.y - towerH * 0.68, zLoc + side * 14.0);
    float dCrown = sdBatteredTower(cp, vec3(towerW * 0.42, towerH * 0.50, halfLen * 0.30), 0.06, 0.06);
    float zRibC = mod(cp.z + 4.0, 8.0) - 4.0;
    if (dCrown < res.d) {
      res.d = dCrown;
      res.mat = (abs(zRibC) < 0.65 || abs(mod(cp.y, 12.0) - 6.0) < 0.75) ? 6.0 : 7.0;
      res.cavity = (abs(zRibC) < 0.65) ? 0.68 : 0.95;
      res.seed = fract(seed + 0.51);
      res.emissive = 0.0;
    }
  }

  // ---- C. 4-VARIANT 256 m OVERHEAD SPANS (zero awkward stubby horns!) ----
  float spanIdx = floor(zW / 256.0);
  float zSpan = mod(zW, 256.0) - 128.0;
  float dSpanBound = abs(zSpan) - 16.5;
  if (dSpanBound < res.d) {
    int sp = int(mod(spanIdx, 4.0));
    if (sp == 3) {
      // SPAN 3 (z=896): Coffered Monolithic Sky-Bridge — ashlar body, basalt parapet, bronze medallion
      float dTop = sdBatteredTower(vec3(p.x, p.y - 30.0, zSpan), vec3(34.0, 13.0, 10.5), 0.0, 0.20);
      float lintCav = 0.95; float lintMat = 1.0; float lintEmiss = 0.0;
      if (p.y > 28.5 && p.y < 33.8 && abs(p.x) < 20.0) {
        float bx = mod(p.x + 4.0, 8.0) - 4.0;
        float dCof = sdBox(vec3(bx, p.y - 30.2, zSpan), vec3(2.8, 1.5, 5.8));
        if (-dCof > dTop) { dTop = max(dTop, -dCof); lintCav = 0.28; lintMat = 6.0; }
      }
      if (abs(p.x) < 6.0 && p.y > 32.0 && p.y < 41.5) {
        float dMed = sdBox(vec3(p.x, p.y - 36.8, abs(zSpan) - 8.9), vec3(3.6, 2.6, 2.0));
        if (-dMed > dTop) { dTop = max(dTop, -dMed); lintCav = 0.34; lintMat = 5.0; lintEmiss = smoothstep(1.2, 0.15, abs(p.x)) * 0.65; }
      }
      float dParapet = sdBox(vec3(p.x, p.y - 43.4, zSpan), vec3(32.0, 1.2, 8.4));
      if (dParapet < dTop) { dTop = dParapet; lintMat = 6.0; lintCav = 0.90; }
      float dPier = sdBatteredGrounded(vec3(ax - 26.5, p.y, zSpan), vec3(6.6, 44.0, 12.5), 0.08, 0.10, 3.5);
      float dGate = min(dTop, dPier);
      if (dGate < res.d) {
        res.d = dGate; res.mat = (dTop <= dPier) ? lintMat : 1.0;
        res.cavity = (dTop <= dPier) ? lintCav : 0.90; res.seed = 0.42; res.emissive = (dTop <= dPier) ? lintEmiss : 0.0;
      }
    } else if (sp == 2) {
      // SPAN 2 (z=640): Split Cantilevered Twin-Wedge Portal — flush basalt cap bevels (zero stubby horns!)
      float slitHalfW = max(3.8, 7.6 - max(0.0, p.y - 31.0) * 0.22);
      float dSlit = (slitHalfW - ax) * 0.976;
      float dTop = max(sdBatteredTower(vec3(ax - 24.5, p.y - 31.0, zSpan), vec3(20.5, 14.5, 10.0), 0.0, 0.20), dSlit);
      float lintMat = 1.0; float lintCav = 0.95; float lintEmiss = 0.0;
      if (abs(dSlit) < 0.55 && p.y > 31.5 && p.y < 45.0) {
        lintMat = 5.0; lintCav = 0.72;
        // Restrained narrow amber guide-strip inset down the wedge seam (zero night/squall blowout!)
        lintEmiss = smoothstep(0.65, 0.12, abs(zSpan)) * 0.52;
      }
      if (p.y > 44.2 && p.y < 47.0 && ax > 4.2 && ax < 36.0) { lintMat = 6.0; }
      float dPier = sdBatteredGrounded(vec3(ax - 26.5, p.y, zSpan), vec3(6.6, 46.2, 12.0), 0.08, 0.10, 3.5);
      float dGate = min(dTop, dPier);
      if (dGate < res.d) {
        res.d = dGate; res.mat = (dTop <= dPier) ? lintMat : 6.0;
        res.cavity = (dTop <= dPier) ? lintCav : 0.90; res.seed = 0.48; res.emissive = (dTop <= dPier) ? lintEmiss : 0.0;
      }
    } else if (sp == 1) {
      // SPAN 1 (z=384): High Slotted Truss Aqueduct / Walk-Span (y = 38..49 m, 7 light-casting slots!)
      float dDeck = sdBox(vec3(p.x, p.y - 47.2, zSpan), vec3(32.0, 2.0, 6.2));
      float dBot  = sdBox(vec3(p.x, p.y - 38.6, zSpan), vec3(32.0, 1.6, 5.8));
      float sx = mod(p.x + 3.0, 6.0) - 3.0;
      float dStrut = (abs(p.x) < 22.0) ? sdBox(vec3(sx, p.y - 43.0, zSpan), vec3(0.95, 4.6, 4.8)) : 1e5;
      float dAqueduct = min(min(dDeck, dBot), dStrut);
      float dPier = sdBatteredGrounded(vec3(ax - 25.5, p.y, zSpan), vec3(5.8, 49.5, 10.5), 0.07, 0.08, 3.5);
      float dGate = min(dAqueduct, dPier);
      if (dGate < res.d) {
        res.d = dGate;
        res.mat = (dStrut < min(dDeck, dBot) && dStrut <= dPier) ? 7.0 : ((dDeck < dBot && dDeck <= dPier) ? 6.0 : 1.0);
        res.cavity = 0.92; res.seed = 0.61; res.emissive = 0.0;
      }
    } else {
      // SPAN 0 (z=128): Open Ceremonial Vista Plaza & Twin Gate Pylons (no overhead bridge — soaring sky!)
      float dPylon = sdBatteredGrounded(vec3(ax - 22.5, p.y, zSpan), vec3(4.8, 54.0, 5.2), 0.06, 0.06, 3.5);
      float dCrown = sdBatteredTower(vec3(ax - 22.5, p.y - 53.5, zSpan), vec3(2.2, 4.0, 2.4), 0.18, 0.18);
      float dGate = min(dPylon, dCrown);
      if (dGate < res.d) {
        res.d = dGate;
        res.mat = (dCrown < dPylon) ? 5.0 : ((p.y > 14.0 && p.y < 42.0) ? 6.0 : 1.0);
        res.cavity = 0.94; res.seed = 0.72;
        res.emissive = (dCrown < dPylon && p.y > 54.8 && p.y < 56.2) ? 0.92 : 0.0;
      }
    }
  } else {
    res.d = min(res.d, dSpanBound + 0.04);
  }

  // ---- D. OUTER MEGASTRUCTURES & ESCARPMENT CLIFFS (bedrock-grounded, mixed basalt/ochre skyline) ----
  float dOuterBound = 43.0 - ax;
  if (dOuterBound < res.d) {
    float zLoc2 = mod(zW + 64.0, BLOCK_Z) - BLOCK_Z * 0.5;
    float seed2 = hash12(vec2(floor(mod(zW + 64.0, WRAP_Z) / BLOCK_Z), side * 5.3 + 1.0));
    vec3 bp = vec3(ax - (66.0 + seed2 * 14.0), p.y, zLoc2);
    float dBack = sdBatteredGrounded(bp, vec3(22.0, 78.0 + seed2 * 44.0, 44.0), 0.13, 0.08, 3.5);
    if (dBack < res.d) {
      res.d = dBack;
      res.mat = (seed2 > 0.62) ? 6.0 : ((seed2 < 0.25) ? 7.0 : 1.0);
      res.cavity = 0.95; res.seed = seed2; res.emissive = 0.0;
    }

    float cliffWave = sin(zW * (2.0 * PI * 4.0 / WRAP_Z) + side * 1.4) * 18.0
                    + sin(zW * (2.0 * PI * 12.0 / WRAP_Z)) * 7.0;
    float pyShelf = max(-3.5, p.y) / 14.0;
    // Continuous smooth cliff ledges (eliminates discontinuous horizontal dashed white lines!)
    float shelfY = (floor(pyShelf) + smoothstep(0.0, 0.34, fract(pyShelf))) * 5.2;
    float cliffX = 122.0 + cliffWave + shelfY;
    float dCliff = max(max((cliffX - ax) * 0.78, p.y - (116.0 + 22.0 * sin(zW * (2.0 * PI * 6.0 / WRAP_Z) + side))), -3.5 - p.y);
    if (dCliff < res.d) {
      res.d = dCliff; res.mat = 4.0; res.cavity = 0.90; res.seed = 0.30; res.emissive = 0.0;
    }
  } else {
    res.d = min(res.d, dOuterBound + 0.05);
  }

  return res;
}

vec3 calcArchNormal(vec3 p, float t) {
  float eps = clamp(0.0035 * t, 0.012, 0.28);
  vec2 e = vec2(eps, -eps);
  return normalize(
    e.xyy * mapArch(p + e.xyy).d +
    e.yyx * mapArch(p + e.yyx).d +
    e.yxy * mapArch(p + e.yxy).d +
    e.xxx * mapArch(p + e.xxx).d
  );
}

vec3 calcTerrainNormal(vec2 xz, float t) {
  float eps = clamp(0.0025 * t, 0.02, 0.45);
  float hL = terrainHeight(xz - vec2(eps, 0.0));
  float hR = terrainHeight(xz + vec2(eps, 0.0));
  float hD = terrainHeight(xz - vec2(0.0, eps));
  float hU = terrainHeight(xz + vec2(0.0, eps));
  return normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
}

// Decoupled Pass A: zero-floor-drag architecture trace (reaches 480 m effortlessly from any pitch/altitude)
bool traceArch(vec3 ro, vec3 rd, float maxT, out float outT, out HitInfo outHit) {
  float t = 0.15;
  outHit.mat = 0.0; outHit.d = 1e5; outHit.cavity = 1.0; outHit.seed = 0.0; outHit.emissive = 0.0;
  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t;
    HitInfo h = mapArch(p);
    float eps = max(0.010, t * 0.0018);
    if (h.d < eps) {
      outT = t;
      outHit = h;
      return true;
    }
    t += max(0.025, h.d * 0.86);
    if (t > maxT) break;
  }
  outT = maxT;
  return false;
}

// Decoupled Pass B: heightfield terrain trace with distance-scaled over-relaxation & 6-step binary bisection
bool traceTerrain(vec3 ro, vec3 rd, float maxT, out float outT) {
  const float MAX_TERR_Y = 23.5;
  if (ro.y > MAX_TERR_Y && rd.y >= 0.0) { outT = maxT; return false; }

  float t = 0.12;
  if (ro.y > MAX_TERR_Y && rd.y < 0.0) {
    t = max(t, (MAX_TERR_Y - ro.y) / rd.y);
    if (t >= maxT) { outT = maxT; return false; }
  }

  float prevT = t;
  float prevH = (ro.y + rd.y * t) - terrainHeight((ro + rd * t).xz);
  if (prevH <= 0.0) { outT = t; return true; }

  for (int i = 0; i < 64; i++) {
    float dt = max(0.12, prevH * 0.72) + t * 0.017;
    t = min(maxT, t + dt);
    vec3 p = ro + rd * t;
    float h = p.y - terrainHeight(p.xz);
    if (h <= 0.0) {
      // 7-step binary bisection locks razor-clean dune crests & curb seams across 0..480 m
      float lo = prevT;
      float hi = t;
      for (int b = 0; b < 7; b++) {
        float mid = 0.5 * (lo + hi);
        vec3 mp = ro + rd * mid;
        if (mp.y - terrainHeight(mp.xz) > 0.0) lo = mid;
        else hi = mid;
      }
      outT = 0.5 * (lo + hi);
      return true;
    }
    if (t >= maxT) break;
    prevT = t;
    prevH = h;
  }

  // Exact analytic infinite floor fallback for ultra-grazing downward rays (guaranteed ZERO horizon cutoff!)
  if (rd.y < -0.00015 && ro.y > -0.85) {
    float tFloor = (-0.02 - ro.y) / rd.y;
    if (tFloor > 0.1 && tFloor < maxT) {
      outT = tFloor;
      return true;
    }
  }
  outT = maxT;
  return false;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));
  vec3 ro = uCamPos;

  // Bound downward architecture rays at lowest possible terrain bedrock (-0.95 m)
  float archMaxT = uFarDepth;
  if (rd.y < -0.001 && ro.y > -0.95) {
    float tBed = (-0.95 - ro.y) / rd.y;
    if (tBed > 0.1) archMaxT = min(archMaxT, tBed + 0.5);
  }

  float archT;
  HitInfo archHit;
  bool hitArch = traceArch(ro, rd, archMaxT, archT, archHit);

  float terrMaxT = hitArch ? archT : uFarDepth;
  float terrT;
  bool hitTerr = traceTerrain(ro, rd, terrMaxT, terrT);

  int hitKind = 0; // 0 = sky, 1 = arch, 2 = terrain
  float t = uFarDepth;
  HitInfo hit;
  hit.mat = 0.0; hit.d = 1e5; hit.cavity = 1.0; hit.seed = 0.0; hit.emissive = 0.0;

  if (hitTerr && (!hitArch || terrT < archT)) {
    hitKind = 2;
    t = terrT;
  } else if (hitArch) {
    hitKind = 1;
    t = archT;
    hit = archHit;
  }

  if (hitKind == 0) {
    float skyD = uIsLDR > 0.5 ? 1.0 : uFarDepth;
    outGBuf0 = vec4(skyD, 0.0, 1.0, 0.0);
    outGBuf1 = vec4(0.0, 1.0, 0.0, 0.0);
    outGBuf2 = vec4(0.0, 0.0, 1.0, 0.0);
    return;
  }

  vec3 p = ro + rd * t;
  vec3 n;
  float zW = mod(p.z, WRAP_Z);
  float sandDrift = 0.0;

  if (hitKind == 2) {
    float ax = abs(p.x);
    float tr;
    float ch = causewayHeight(p.xz, tr);
    float dh = duneHeight(p.xz);
    bool isSand = (dh > ch + 0.015) || (ax > 24.0);
    n = calcTerrainNormal(p.xz, t);
    if (isSand) {
      hit.mat = 3.0;
      hit.cavity = 1.0;
      hit.seed = 0.5;
      hit.emissive = 0.0;
      sandDrift = 1.0;
    } else {
      float bIdxC = floor(zW / BLOCK_Z);
      float zLocC = mod(zW, BLOCK_Z) - BLOCK_Z * 0.5;
      float archC = mod(bIdxC, 8.0);
      // District-varied flagstone coursing + expansion joints
      float slabScale = (archC < 2.0 || archC == 5.0) ? 0.125 : 0.16667;
      float stagC = mod(floor(zW * slabScale), 2.0) * 0.5;
      float jX = abs(fract(p.x * slabScale + stagC) - 0.5);
      float jZ = abs(fract(zW * slabScale + 0.5) - 0.5);
      float slabCav = smoothstep(0.008, 0.032, min(jX, jZ));
      float expJoint = smoothstep(0.06, 0.14, abs(fract(zW * 0.0625 + 0.5) - 0.5));
      hit.mat = 2.0;
      hit.cavity = mix(0.56, 1.0, slabCav) * (1.0 - tr * 0.44) * (0.76 + 0.24 * expJoint);
      hit.seed = 0.25 + 0.08 * archC;
      hit.emissive = 0.0;

      // Central bronze runner stripe + district-specific geometric plaza compass medallions!
      float isRunner = (ax < 0.34 || (ax < 1.8 && abs(fract(zW * 0.03125 + 0.5) - 0.5) < 0.018)) ? 1.0 : 0.0;
      float isCompass = 0.0;
      if ((archC == 0.0 || archC == 2.0 || archC == 5.0) && abs(zLocC) < 8.5 && ax < 8.5) {
        vec2 cp = vec2(p.x, zLocC);
        float cr = length(cp);
        float ang = atan(cp.y, cp.x);
        float ring1 = 1.0 - smoothstep(0.18, 0.38, abs(cr - 6.8));
        float ring2 = 1.0 - smoothstep(0.16, 0.32, abs(cr - 3.6));
        float star = 1.0 - smoothstep(0.06, 0.14, abs(sin(ang * 4.0))) * smoothstep(2.0, 6.8, cr);
        isCompass = max(max(ring1, ring2), star * step(cr, 6.8) * step(1.4, cr));
      }
      if (isRunner > 0.5 || isCompass > 0.5) {
        hit.mat = 5.0;
        hit.cavity = 0.86;
      }
      // Smooth sand-over-stone contact apron matching smax fillet (ZERO jagged edge pixels!)
      float seamApron = 1.0 - smoothstep(-0.08, 0.26, ch - dh);
      sandDrift = clamp(seamApron * 0.90, 0.0, 0.92);
      if (ax < 9.6) sandDrift *= 0.22;
    }
  } else {
    n = calcArchNormal(p, t);
    float nearSandBase = (p.y < 23.0) ? (1.0 - smoothstep(0.0, 1.8, abs(p.y - duneHeight(p.xz)))) : 0.0;
    // Gate ledgeDust above y=5.5 m so low plinth tops never glow white-blue directly behind sand banks!
    float ledgeDust = smoothstep(5.5, 11.0, p.y) * smoothstep(0.66, 0.96, n.y) * smoothstep(3.0, 26.0, abs(p.x) + p.y * 0.12);
    if (hit.mat == 1.0 || hit.mat == 4.0 || hit.mat == 6.0 || hit.mat == 7.0) {
      sandDrift = clamp(nearSandBase * 0.86 + ledgeDust * 0.34, 0.0, 0.90);
    }
  }

  vec2 uvMat = (abs(n.y) > 0.65) ? (p.xz * 0.0625) : vec2((abs(n.x) > abs(n.z) ? zW : p.x) * 0.045, p.y * 0.045);
  float rough = (hit.mat == 5.0) ? 0.30 : (hit.mat == 3.0 ? 0.72 : (hit.mat == 6.0 ? 0.78 : 0.86));

  if (uIsLDR > 0.5) {
    outGBuf0 = vec4(clamp(t / uFarDepth, 0.0, 1.0), 1.0, hit.mat / 8.0, hit.cavity);
    outGBuf1 = vec4(n * 0.5 + 0.5, sandDrift);
  } else {
    outGBuf0 = vec4(t, hit.mat, hit.cavity, hit.seed);
    outGBuf1 = vec4(n, sandDrift);
  }
  outGBuf2 = vec4(fract(uvMat), rough, hit.emissive);
}`;

  /* =========================================================================
   * PASS 2: OC_SHADE_FS — Crisp Daylight PBR + Cool-Slate Shadows + Bastion Ridge
   * ========================================================================= */
  const OC_SHADE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uGBuf0;
uniform sampler2D uGBuf1;
uniform sampler2D uGBuf2;
uniform sampler2D uAO;
uniform sampler2D uTexStoneD;
uniform sampler2D uTexStoneN;
uniform sampler2D uTexSandD;
uniform sampler2D uTexSandN;
uniform sampler2D uTexBasaltD;
uniform sampler2D uTexBasaltN;
uniform sampler2D uTexTerraD;
uniform sampler2D uTexTerraN;

uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;

uniform vec3  uSunDir;
uniform vec3  uSunCol;
uniform vec3  uSkyZenith;
uniform vec3  uSkyHorizon;
uniform vec3  uShadowCol;
uniform vec3  uBounceCol;
uniform vec3  uFogCol;
uniform vec3  uSandTint;
uniform vec3  uEmissiveCol;
uniform float uDustDensity;
uniform float uWind;
uniform float uShadowContrast;
uniform float uNightFactor;
uniform float uOvercast;
uniform float uStorm;
${SHARED_WORLD_GLSL}

// Jagged towering Bastion Ridge mountain wall with dramatic angular crags flanking the central pass!
float bastionRidge(float az, float freqScale, float phase) {
  // Asymmetric jagged flanking peaks framing a dramatic deep canyon notch right along -Z
  float passNotch = 1.0 - 0.38 * exp(-pow((az - 0.015) * 9.5, 2.0));
  float flankPeakL = 0.075 * exp(-pow((az + 0.16) * 5.2, 2.0));
  float flankPeakR = 0.085 * exp(-pow((az - 0.19) * 4.8, 2.0));
  // Sharp triangular ridge harmonics (1 - abs(sin)) for true craggy geological silhouettes
  float crag1 = 1.0 - abs(sin(az * 4.8 * freqScale + 0.4 + phase));
  float crag2 = 1.0 - abs(sin(az * 11.5 * freqScale - 1.2 + phase));
  float crag3 = 1.0 - abs(sin(az * 24.0 * freqScale + 2.1));
  float r = 0.058 + flankPeakL + flankPeakR + 0.054 * crag1 + 0.026 * crag2 + 0.011 * crag3;
  return max(0.024, r * passNotch);
}

// Split sky dome: includeDirectSun=false when computing aerial haze target (ZERO sun-disk bleed onto walls!)
vec3 shadeSkyDome(vec3 rd, bool includeRidge, bool includeDirectSun) {
  float y = clamp(rd.y, 0.0, 1.0);
  float sunDot = max(0.0, dot(rd, uSunDir));

  // Crisp Rayleigh zenith-to-horizon dust gradient
  vec3 col = mix(uSkyHorizon, uSkyZenith, pow(y, 0.42));

  // Broad atmospheric Mie glow
  float mieWide = pow(sunDot, 4.5) * (0.24 + 0.16 * uDustDensity) * (1.0 - 0.68 * uOvercast);
  col += uSunCol * (mieWide * 0.28);

  if (includeDirectSun) {
    float mieTight = pow(sunDot, 56.0) * (0.52 - 0.38 * uOvercast) * (1.0 - 0.55 * uStorm);
    float sunDisk = smoothstep(0.9986, 0.9996, sunDot) * (1.0 - 0.90 * uOvercast) * (1.0 - 0.85 * uStorm);
    col += uSunCol * (mieTight * 0.44 + sunDisk * 1.55);

    // High-altitude desert cirrus & mineral dust bands
    if (rd.y > 0.05) {
      vec2 cloudUv = rd.xz / (rd.y + 0.18);
      float c1 = vnoiseWrap(cloudUv * vec2(0.85, 2.2) + vec2(uTime * 0.007 * uWind, 0.0), 64.0);
      float wisp = smoothstep(0.48, 0.86, c1) * smoothstep(0.05, 0.28, rd.y) * smoothstep(0.92, 0.35, rd.y);
      vec3 wispCol = mix(uSkyHorizon * 1.12, uSunCol * 0.56, pow(sunDot, 3.0));
      col = mix(col, wispCol, wisp * (0.20 + 0.16 * uOvercast));
    }

    // Twin Moons with TRUE curved 3D spherical lunar terminator & crisp sub-pixel pinpoint stars!
    if (uNightFactor > 0.05) {
      vec3 m1Dir = normalize(vec3(-0.08, 0.34, -0.935));
      vec3 m2Dir = normalize(vec3( 0.09, 0.23, -0.968));
      float d1 = dot(rd, m1Dir);
      float d2 = dot(rd, m2Dir);
      float disk1 = smoothstep(0.99870, 0.99900, d1);
      float disk2 = smoothstep(0.99950, 0.99968, d2);
      // Local tangent coordinates on Moon 1 disk to compute realistic curved sphere phase shading
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), m1Dir));
      vec3 mUp = cross(m1Dir, mRight);
      vec3 dOff = rd - m1Dir * d1;
      vec2 mUv = vec2(dot(dOff, mRight), dot(dOff, mUp)) / 0.048;
      vec3 nMoon = normalize(vec3(mUv, sqrt(max(0.02, 1.0 - clamp(dot(mUv, mUv), 0.0, 1.0)))));
      float phase1 = smoothstep(-0.08, 0.55, dot(nMoon, normalize(vec3(-0.68, 0.55, 0.48))));
      float mare = 0.88 + 0.14 * sin(mUv.x * 5.2 + mUv.y * 3.1) * cos(mUv.y * 4.4 - mUv.x * 2.2);
      vec3 m2Off = rd - m2Dir * d2;
      vec2 m2Uv = vec2(dot(m2Off, mRight), dot(m2Off, mUp)) / 0.0285;
      vec3 nMoon2 = normalize(vec3(m2Uv, sqrt(max(0.02, 1.0 - clamp(dot(m2Uv, m2Uv), 0.0, 1.0)))));
      float phase2 = smoothstep(-0.10, 0.55, dot(nMoon2, normalize(vec3(-0.52, 0.60, 0.60))));
      col += vec3(0.84, 0.92, 1.06) * (disk1 * (0.09 + 1.32 * phase1 * mare) + pow(max(0.0, d1), 130.0) * 0.18) * uNightFactor;
      col += vec3(0.98, 0.82, 0.64) * (disk2 * (0.14 + 1.28 * phase2) + pow(max(0.0, d2), 240.0) * 0.14) * uNightFactor;

      if (rd.y > 0.08) {
        vec2 starGrid = rd.xz / max(0.10, rd.y) * 210.0;
        vec2 sId = floor(starGrid);
        vec2 sF = fract(starGrid) - 0.5;
        float st = hash12(sId);
        if (st > 0.968) {
          vec2 sOff = (vec2(hash12(sId + 19.3), hash12(sId + 47.1)) - 0.5) * 0.65;
          float sr = length(sF - sOff);
          float pin = smoothstep(0.14, 0.02, sr) * smoothstep(0.08, 0.30, rd.y);
          float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + st * 90.0);
          vec3 starTint = mix(vec3(0.74, 0.86, 1.0), vec3(1.0, 0.90, 0.76), fract(st * 37.0));
          col += starTint * pin * twinkle * (0.65 + 0.55 * fract(st * 13.0)) * uNightFactor;
        }
      }
    }
  }

  // Subtle horizon dust glow band (never milky whiteout!)
  float horBand = exp(-abs(rd.y) * (10.5 - 3.5 * clamp(uStorm, 0.0, 1.0)));
  col = mix(col, mix(uFogCol, uSunCol * 0.40, pow(sunDot, 4.0) * 0.45), horBand * clamp(0.38 + 0.38 * uStorm, 0.0, 0.88));

  // Colossal Jagged Bastion Ridge (visible & dramatic through crisp desert air!)
  if (includeRidge) {
    float az = atan(rd.x, -rd.z);
    float hFar = bastionRidge(az, 1.0, 0.0);
    float hNear = bastionRidge(az * 1.38 + 0.35, 1.28, 1.7) * 0.74;
    float eFar = smoothstep(hFar + 0.0032, hFar - 0.0016, rd.y);
    float eNear = smoothstep(hNear + 0.0026, hNear - 0.0014, rd.y);

    float slopeFar = (bastionRidge(az + 0.012, 1.0, 0.0) - hFar) * 48.0;
    float slopeNear = (bastionRidge(az * 1.38 + 0.362, 1.28, 1.7) - hNear / 0.74) * 48.0;
    float sunFaceFar = clamp(0.5 + slopeFar * sign(-uSunDir.x) * 0.65, 0.0, 1.0);
    float sunFaceNear = clamp(0.5 + slopeNear * sign(-uSunDir.x) * 0.72, 0.0, 1.0);

    vec3 ridgeFarCol = mix(uShadowCol * 1.35, uSunCol * 0.30 * uSandTint, sunFaceFar * (1.0 - 0.65 * uOvercast));
    ridgeFarCol = mix(ridgeFarCol, uFogCol * 0.92, clamp(0.42 + 0.18 * uDustDensity + 0.44 * uStorm, 0.0, 0.95));

    vec3 ridgeNearCol = mix(uShadowCol * 0.95, uSunCol * 0.25 * uSandTint, sunFaceNear * (1.0 - 0.60 * uOvercast));
    ridgeNearCol = mix(ridgeNearCol, uFogCol * 0.88, clamp(0.28 + 0.16 * uDustDensity + 0.50 * uStorm, 0.0, 0.94));

    // Melt lower mountain base smoothly into warm desert mist (ZERO cool-blue vertical slab cutoff at horizon!)
    float baseMist = exp(-max(0.0, rd.y) * 28.0);
    vec3 warmBase = mix(uFogCol, uSunCol * 0.38, pow(sunDot, 3.0) * 0.35);
    ridgeFarCol = mix(ridgeFarCol, warmBase, baseMist * 0.86);
    ridgeNearCol = mix(ridgeNearCol, warmBase, baseMist * 0.88);

    col = mix(col, ridgeFarCol, eFar * 0.96);
    col = mix(col, ridgeNearCol, eNear * 0.98);
  }

  return max(vec3(0.0), col);
}

// Fast 14-step analytical soft sun shadow ray against macro monoliths, 256m bridges & heightfield dunes
float traceSunShadow(vec3 ro, vec3 sunDir) {
  float t = 0.85;
  float sh = 1.0;
  for (int i = 0; i < 14; i++) {
    vec3 q = ro + sunDir * t;
    float h = mapMacroArch(q);
    // Include heightfield terrain self-shadowing so dune crests & curb banks ground crisply
    if (q.y < 23.5) {
      float hTerr = (q.y - terrainHeight(q.xz)) * 0.85;
      h = min(h, hTerr);
    }
    if (h < 0.06) return 0.0;
    sh = min(sh, 8.0 * h / t);
    t += clamp(h * 0.95, 1.2, 22.0);
    if (t > 165.0) break;
  }
  return clamp(sh, 0.0, 1.0);
}

// Fast triplanar PBR lookup (only called on materials that actually need it!)
void sampleTriplanar(sampler2D texD, sampler2D texN, vec3 p, vec3 n, float scale, out vec4 alb, out vec3 bumpN) {
  vec3 w = pow(abs(n), vec3(4.0));
  w /= max(1e-4, w.x + w.y + w.z);
  float zW = mod(p.z, WRAP_Z);
  vec2 uvX = vec2(zW, p.y) * scale;
  vec2 uvY = vec2(p.x, zW) * scale;
  vec2 uvZ = vec2(p.x, p.y) * scale;

  alb = texture(texD, uvX) * w.x + texture(texD, uvY) * w.y + texture(texD, uvZ) * w.z;

  vec3 nX = texture(texN, uvX).xyz * 2.0 - 1.0;
  vec3 nY = texture(texN, uvY).xyz * 2.0 - 1.0;
  vec3 nZ = texture(texN, uvZ).xyz * 2.0 - 1.0;
  bumpN = vec3(0.0, nX.y, nX.x) * w.x + vec3(nY.x, 0.0, nY.y) * w.y + vec3(nZ.x, nZ.y, 0.0) * w.z;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));

  vec4 g0 = texture(uGBuf0, vUv);
  vec4 g1 = texture(uGBuf1, vUv);
  vec4 g2 = texture(uGBuf2, vUv);

  float dist = uIsLDR > 0.5 ? (g0.x * uFarDepth) : g0.x;
  int matId = uIsLDR > 0.5 ? (g0.y > 0.5 ? int(g0.z * 8.0 + 0.5) : 0) : int(g0.y + 0.5);
  float cavity = uIsLDR > 0.5 ? g0.w : g0.z;
  float bSeed = uIsLDR > 0.5 ? 0.5 : g0.w;

  if (matId == 0 || dist >= uFarDepth * 0.995) {
    fragColor = vec4(shadeSkyDome(rd, true, true), 1.0);
    return;
  }

  vec3 p = uCamPos + rd * dist;
  vec3 nGeom = normalize((uIsLDR > 0.5 ? (g1.xyz * 2.0 - 1.0) : g1.xyz) + 1e-5);
  float sandDrift = g1.w;
  float emissive = g2.w;

  // Core Half-Res GTAO + carved structural cavity darkening
  float ao = texture(uAO, vUv).r;
  float occ = clamp(ao * mix(1.0, cavity, 0.88), 0.14, 1.0);

  // Macro geological strata + windward sand-blast scouring + vertical dry mineral patina streaks
  float zW = mod(p.z, WRAP_Z);
  float macroStrata = 0.86 + 0.16 * sin(p.y * 0.13 + bSeed * 6.28 + vnoiseWrap(vec2(p.x * 0.018, zW * (16.0 / WRAP_Z)), 16.0) * 2.2)
                    + 0.10 * vnoiseWrap(vec2(p.x * 0.025, zW * (32.0 / WRAP_Z)), 32.0);
  float dryStreak = 0.86 + 0.18 * vnoiseWrap(vec2((abs(nGeom.x) > abs(nGeom.z) ? zW : p.x) * 0.16, p.y * 0.018), 64.0);
  float basePatina = mix(0.78, 1.04, smoothstep(0.0, 26.0, p.y));
  float windScour = clamp(dot(nGeom, normalize(vec3(0.55, 0.10, 0.82))) * 0.5 + 0.5, 0.0, 1.0);
  float bumpFade = smoothstep(220.0, 20.0, dist);
  float fluteFade = smoothstep(180.0, 18.0, dist);
  // Grazing-angle AA suppresses ripple moiré on sand AND zebra shimmer on steep grazing basalt/stone walls!
  float grazingAA = smoothstep(0.04, 0.34, abs(dot(nGeom, rd)));
  float sandBumpAtt = smoothstep(130.0, 10.0, dist) * mix(0.24, 1.0, grazingAA);
  float wallBumpAtt = bumpFade * mix(0.22, 1.0, grazingAA);
  // Non-harmonic macro weathering breakup eliminates visible tiling on colossal 100 m walls
  float macroW = vnoiseWrap(vec2(p.x * 0.022 + p.y * 0.008, zW * (24.0 / WRAP_Z)), 24.0);

  vec3 alb;
  vec3 nPerturb;
  float rough = 0.85;
  float metallic = 0.0;
  float sparkle = 0.0;

  if (matId == 3) {
    // Pure wind-rippled desert sand with grazing-angle moiré AA & macro wind-shadow patches
    vec4 sandD; vec3 sandBump;
    sampleTriplanar(uTexSandD, uTexSandN, p, nGeom, 0.145, sandD, sandBump);
    float macroPatch = 0.90 + 0.20 * vnoiseWrap(vec2(p.x * 0.028, zW * (20.0 / WRAP_Z)), 20.0);
    alb = pow(sandD.rgb, vec3(2.2)) * uSandTint * macroPatch * (0.94 + 0.10 * macroStrata);
    nPerturb = sandBump * 0.44 * sandBumpAtt;
    rough = mix(0.72, 0.86, 1.0 - sandBumpAtt);
    sparkle = sandD.a * sandBumpAtt;
  } else if (matId == 5) {
    // Weathered patina bronze (warm brushed bronze + subtle verdigris mineral oxidation in crevices)
    vec4 brD; vec3 brBump;
    sampleTriplanar(uTexBasaltD, uTexBasaltN, p, nGeom, 0.11, brD, brBump);
    float patinaMask = smoothstep(0.42, 0.78, brD.r * 2.2) * (1.0 - occ * 0.35);
    vec3 bronzeBase = vec3(0.18, 0.12, 0.068) * (0.78 + 0.55 * brD.r);
    vec3 verdigris = vec3(0.09, 0.16, 0.14);
    alb = mix(bronzeBase, verdigris, patinaMask * 0.42);
    nPerturb = brBump * 0.22 * bumpFade;
    rough = mix(0.36, 0.58, patinaMask);
    metallic = mix(0.82, 0.44, patinaMask);
  } else if (matId == 6) {
    // Monolithic Fractured Volcanic Basalt (dual-octave breakup eliminates tiling!)
    vec4 bD; vec3 bBump;
    vec4 bD2; vec3 bBump2;
    sampleTriplanar(uTexBasaltD, uTexBasaltN, p, nGeom, 0.072, bD, bBump);
    sampleTriplanar(uTexBasaltD, uTexBasaltN, p + vec3(19.3, 11.7, 7.1), nGeom, 0.017, bD2, bBump2);
    vec3 basRaw = mix(bD.rgb, bD2.rgb, 0.38);
    vec3 basAlb = pow(basRaw, vec3(2.2)) * mix(vec3(0.86, 0.90, 0.98), vec3(1.06, 1.00, 0.94), windScour * 0.45);
    basAlb *= macroStrata * mix(0.88, 1.06, dryStreak) * (0.88 + 0.22 * macroW);
    float dustWash = exp(-max(0.0, p.y) * 0.085) * 0.34;
    basAlb = mix(basAlb, uSandTint * vec3(0.32, 0.24, 0.16), dustWash * (1.0 - sandDrift * 0.5));
    if (sandDrift > 0.03) {
      vec4 sandD; vec3 sandBump;
      sampleTriplanar(uTexSandD, uTexSandN, p, nGeom, 0.145, sandD, sandBump);
      alb = mix(basAlb, pow(sandD.rgb, vec3(2.2)) * uSandTint * 1.02, sandDrift);
      nPerturb = mix((bBump * 0.48 + bBump2 * 0.20) * wallBumpAtt, sandBump * 0.42 * sandBumpAtt, sandDrift);
      rough = mix(clamp(bD.a, 0.62, 0.92), 0.74, sandDrift);
      sparkle = sandD.a * sandDrift * sandBumpAtt;
    } else {
      alb = basAlb;
      nPerturb = (bBump * 0.48 + bBump2 * 0.20) * wallBumpAtt;
      rough = clamp(bD.a, 0.62, 0.92);
    }
  } else if (matId == 7) {
    // Weathered Fluted Terracotta / Sienna Carved Relief Stone (distance-attenuated fluting AA!)
    vec4 tD; vec3 tBump;
    sampleTriplanar(uTexTerraD, uTexTerraN, p, nGeom, 0.068, tD, tBump);
    vec3 terAlb = pow(tD.rgb, vec3(2.2)) * mix(uSandTint, vec3(1.06, 0.88, 0.78), 0.55) * macroStrata * basePatina * dryStreak * (0.90 + 0.18 * macroW);
    terAlb *= mix(0.92, 1.08, windScour * 0.6);
    if (sandDrift > 0.03) {
      vec4 sandD; vec3 sandBump;
      sampleTriplanar(uTexSandD, uTexSandN, p, nGeom, 0.145, sandD, sandBump);
      alb = mix(terAlb, pow(sandD.rgb, vec3(2.2)) * uSandTint * 1.02, sandDrift);
      nPerturb = mix(tBump * 0.68 * fluteFade, sandBump * 0.42 * sandBumpAtt, sandDrift);
      rough = mix(clamp(tD.a, 0.70, 0.96), 0.74, sandDrift);
      sparkle = sandD.a * sandDrift * sandBumpAtt;
    } else {
      alb = terAlb;
      nPerturb = tBump * 0.68 * fluteFade;
      rough = clamp(tD.a, 0.70, 0.96);
    }
  } else {
    // Monolithic Wind-Carved Sandstone (mat 1), Flagstone Causeway (mat 2), Canyon Escarpment (mat 4)
    // Dual-octave non-harmonic triplanar breakup -> ZERO tile grid / repeating pattern on massive walls!
    float sc1 = (matId == 2) ? 0.056 : ((matId == 4) ? 0.032 : 0.044);
    vec4 stoneD; vec3 stoneBump;
    vec4 stoneD2; vec3 stoneBump2;
    sampleTriplanar(uTexStoneD, uTexStoneN, p, nGeom, sc1, stoneD, stoneBump);
    sampleTriplanar(uTexStoneD, uTexStoneN, p + vec3(27.1, 13.9, 41.3), nGeom, sc1 * 0.27, stoneD2, stoneBump2);
    vec3 stRaw = mix(stoneD.rgb, stoneD2.rgb, matId == 2 ? 0.22 : 0.42);
    vec3 stBumpMix = mix(stoneBump, stoneBump2, matId == 2 ? 0.18 : 0.34);
    vec3 stoneAlb = pow(stRaw, vec3(2.2)) * uSandTint * macroStrata * basePatina * dryStreak * (0.88 + 0.24 * macroW);
    if (matId == 2) {
      stoneAlb *= vec3(1.02, 0.97, 0.90) * mix(0.92, 1.06, bSeed);
    } else if (matId == 4) {
      stoneAlb *= vec3(0.76, 0.56, 0.45);
    } else {
      stoneAlb *= mix(vec3(0.95, 0.90, 0.83), vec3(1.10, 1.00, 0.87), bSeed) * mix(0.94, 1.06, windScour);
    }
    if (sandDrift > 0.03) {
      vec4 sandD; vec3 sandBump;
      sampleTriplanar(uTexSandD, uTexSandN, p, nGeom, 0.145, sandD, sandBump);
      vec3 sandAlb = pow(sandD.rgb, vec3(2.2)) * uSandTint * 1.02;
      alb = mix(stoneAlb, sandAlb, sandDrift);
      nPerturb = mix(stBumpMix * 0.56 * wallBumpAtt, sandBump * 0.42 * sandBumpAtt, sandDrift);
      rough = mix(clamp(stoneD.a, 0.72, 0.96), 0.74, sandDrift);
      sparkle = sandD.a * sandDrift * sandBumpAtt;
    } else {
      alb = stoneAlb;
      nPerturb = stBumpMix * 0.56 * wallBumpAtt;
      rough = clamp(stoneD.a, 0.72, 0.96);
    }
  }

  vec3 N = normalize(nGeom + nPerturb);
  vec3 V = -rd;
  vec3 H = normalize(uSunDir + V);

  float ndl = max(0.0, dot(N, uSunDir));
  float sunVis = (ndl > 0.002 && dist < 320.0) ? traceSunShadow(p + nGeom * 0.16, uSunDir) : 1.0;
  float shadowSoft = mix(1.0, 0.36, uOvercast) * mix(1.0, 0.58, clamp(uStorm * 0.8, 0.0, 1.0));
  float directShadow = mix(1.0, sunVis, shadowSoft);

  float diff = ndl * directShadow;
  float ndh = max(0.0, dot(N, H));
  float ndv = max(0.0, dot(N, V));
  float specPow = mix(140.0, 14.0, rough * rough);
  float fres = mix(0.04, 0.85, metallic) + (1.0 - mix(0.04, 0.85, metallic)) * pow(1.0 - ndv, 5.0);
  float spec = min(2.2, pow(ndh, specPow) * fres * mix(0.28, 1.9, metallic)) * directShadow * smoothstep(0.0, 0.15, ndl);
  float sandGlint = pow(ndh, 110.0) * sparkle * smoothstep(75.0, 3.0, dist) * directShadow * 0.65;

  // Deep cool-slate sky hemisphere fill + subtle warm upward sand bounce under lintels/overhangs!
  float hemiUp = N.y * 0.5 + 0.5;
  float hemiDown = clamp(-N.y * 0.75 + 0.25, 0.0, 1.0);
  vec3 skyFill = mix(uShadowCol * 0.75, uShadowCol * 1.30, hemiUp);
  vec3 sandBounce = uBounceCol * hemiDown * (0.65 + 0.35 * (1.0 - uOvercast));
  float shFactor = 1.0 / max(0.55, uShadowContrast);
  vec3 ambient = (skyFill * 0.82 + sandBounce * 0.42) * shFactor * occ;

  // Suppress rim speckles on narrow horizontal recessed niche sills (e.g., Arch 7 bottom ledge)
  float rim = pow(1.0 - ndv, 4.0) * smoothstep(0.05, 0.85, dot(rd, uSunDir)) * smoothstep(0.08, 0.65, ndl) * (1.0 - smoothstep(0.65, 0.92, nGeom.y)) * (0.12 + 0.09 * uDustDensity);

  vec3 lit = alb * (uSunCol * diff * 0.96 + ambient);
  lit += mix(uSunCol, uSunCol * alb * 2.4, metallic) * (spec + sandGlint);
  lit += uSunCol * rim * (0.14 + 0.22 * directShadow) * occ;

  // Recessed portal slits & stelae braziers
  if (emissive > 0.01) {
    float flick = 0.88 + 0.12 * sin(uTime * 6.5 + p.z * 0.37);
    float emScale = mix(0.26, 1.75, max(uNightFactor, uStorm * 0.85));
    lit += uEmissiveCol * emissive * emScale * flick;
  }

  // Crisp height-stratified desert aerial perspective (ZERO milky soup, rich burnt-ochre storm surge tint!)
  float altFalloff = exp(-max(0.0, p.y) * 0.015);
  float dens = (0.00122 + 0.00108 * uDustDensity + 0.0072 * uStorm) * mix(0.45, 1.10, altFalloff);
  float fogAmt = 1.0 - exp(-dist * dens);
  float sunDot = max(0.0, dot(rd, uSunDir));
  vec3 hazeBase = shadeSkyDome(vec3(rd.x, max(0.015, rd.y), rd.z), false, false);
  vec3 stormOchre = mix(uFogCol, vec3(0.62, 0.32, 0.11), clamp(uStorm * 0.72, 0.0, 0.75) * (1.0 - uNightFactor));
  vec3 fogTarget = mix(stormOchre, hazeBase, mix(0.46, 0.24, clamp(uStorm, 0.0, 1.0)));
  fogTarget += uSunCol * pow(sunDot, 5.5) * (0.11 + 0.24 * uStorm) * (1.0 - 0.65 * uOvercast);

  vec3 col = mix(lit, fogTarget, clamp(fogAmt, 0.0, 0.94));

  float farFade = smoothstep(uFarDepth * 0.76, uFarDepth * 0.995, dist);
  vec3 farSky = shadeSkyDome(vec3(rd.x, max(-0.002, rd.y), rd.z), true, true);
  // Keep ground-level horizon blend warm & continuous so the road vanishes naturally into desert mist
  vec3 farTarget = mix(fogTarget, farSky, smoothstep(0.0, 0.040, max(0.0, rd.y)));
  col = mix(col, farTarget, farFade);

  fragColor = vec4(max(vec3(0.0), col), 1.0);
}`;

  /* =========================================================================
   * PASS 2B: OC_CRAFT_FS — Dedicated Full-Res Multi-Part Dragonfly Skimmers
   *          (2 archetypes: 4-wing Scout & 8-wing Heavy Carrier, multi-pane
   *           reflective canopy, mechanical wing hinges, analytic wingbeat
   *           motion blur, panel-seamed composite PBR, live sun-shadow pass-
   *           through, exhaust shimmer & merged HDR/LDR depth MRT!)
   * ========================================================================= */
  const OC_CRAFT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;

uniform sampler2D uLit;
uniform sampler2D uGBuf0;

uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;

uniform vec3  uSunDir;
uniform vec3  uSunCol;
uniform vec3  uSkyZenith;
uniform vec3  uSkyHorizon;
uniform vec3  uShadowCol;
uniform vec3  uBounceCol;
uniform vec3  uFogCol;
uniform float uDustDensity;
uniform float uStorm;
uniform float uNightFactor;
uniform float uOvercast;
uniform float uSkimmersOn;

// 5 persistent zero-teleport world-space craft slots
uniform vec3 uCraftPos[5];  // world-space position relative to camera's wrap period
uniform vec4 uCraftAtt[5];  // x=bankRad, y=yawRad, z=pitchRad, w=flapPhase
uniform vec4 uCraftMeta[5]; // x=type (0=scout, 1=carrier), y=scale, z=speed, w=slotSeed
${SHARED_WORLD_GLSL}

// Fast macro shadow query so craft visibly fly from cool monolith shadow into blazing sunlight
float traceCraftSunShadow(vec3 ro, vec3 sunDir) {
  float t = 1.2;
  float sh = 1.0;
  for (int i = 0; i < 10; i++) {
    float h = mapMacroArch(ro + sunDir * t);
    if (h < 0.12) return 0.0;
    sh = min(sh, 7.0 * h / t);
    t += clamp(h * 1.05, 2.2, 26.0);
    if (t > 150.0) break;
  }
  return clamp(sh, 0.0, 1.0);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Capsule helper for sleek tapered fuselages, spars & landing skids
float sdCapSeg(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-5, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Multi-part dragonfly aerospace hull SDF (craft local space: -Z forward nose, +Y up, +X right)
// cMat: 1=olive-obsidian composite armor, 2=multi-pane canopy glass, 3=dark turbine intake,
//       4=gunmetal wing-root turret hinge, 5=carbon wing spar, 6=cargo/keel gunmetal accent
float sdDragonflyHull(vec3 q, float cType, float flapPhase, out float cMat) {
  float isCarrier = step(0.5, cType);
  float d = 1e5;
  cMat = 1.0;

  // 1. Sleek faceted aerospace hull & slender tapered nose cone (-Z nose)
  float noseT = clamp(1.0 - max(0.0, -q.z - 0.5) * 0.25, 0.16, 1.0);
  float waistT = mix(1.0, 0.62, smoothstep(0.5, 2.0, q.z));
  float hullW = mix(0.46, 0.78, isCarrier) * noseT * waistT;
  float hullH = mix(0.30, 0.48, isCarrier) * mix(0.45, 1.0, noseT);
  float hullLen = mix(2.55, 3.35, isCarrier);
  float dCore = sdChamferBox(q - vec3(0.0, 0.02, -0.35), vec3(hullW, hullH, hullLen), mix(0.16, 0.22, isCarrier));
  // Sharp armored nose prow & pitot sensor needle
  float dProw = sdCapSeg(q, vec3(0.0, -0.02, -2.55), vec3(0.0, -0.06, -4.15 - isCarrier * 0.5), 0.11 * mix(1.0, 1.35, isCarrier));
  float dHull = min(dCore, dProw);
  if (dHull < d) { d = dHull; cMat = 1.0; }

  // 2. Recessed angled multi-pane tinted cockpit canopy (upper forward fuselage)
  vec3 cp = q - vec3(0.0, mix(0.24, 0.42, isCarrier), mix(-1.45, -1.95, isCarrier));
  cp.yz = rot2(0.28) * cp.yz;
  float dCanopy = sdChamferBox(cp, vec3(mix(0.32, 0.48, isCarrier), mix(0.18, 0.26, isCarrier), mix(0.95, 1.15, isCarrier)), 0.14);
  if (dCanopy < d) {
    float isFrame = (abs(cp.x) < 0.042 || abs(cp.z + 0.18) < 0.042 || abs(cp.z - 0.36) < 0.04) ? 1.0 : 0.0;
    d = dCanopy;
    cMat = (isFrame > 0.5) ? 4.0 : 2.0;
  }

  // 3. Dorsal armored engine spine & twin sleek recessed side turbine intakes
  float dSpine = sdChamferBox(q - vec3(0.0, mix(0.28, 0.48, isCarrier), mix(0.65, 0.80, isCarrier)),
                              vec3(mix(0.32, 0.56, isCarrier), mix(0.20, 0.30, isCarrier), mix(1.45, 2.20, isCarrier)), 0.12);
  if (dSpine < d) { d = dSpine; cMat = 1.0; }

  vec3 ip = vec3(abs(q.x) - mix(0.50, 0.84, isCarrier), q.y - mix(0.04, 0.10, isCarrier), q.z - 0.10);
  float dPod = sdChamferBox(ip, vec3(0.18, 0.17, mix(0.95, 1.35, isCarrier)), 0.06);
  float dIntakeHole = sdBox(ip - vec3(0.0, 0.0, -mix(0.92, 1.32, isCarrier)), vec3(0.13, 0.11, 0.22));
  float dIntake = max(dPod, -dIntakeHole);
  if (dIntake < d) { d = dIntake; cMat = (dIntakeHole < 0.08) ? 3.0 : 4.0; }

  // 4. Heavy Carrier extra ventral cargo keel pods
  if (isCarrier > 0.5) {
    vec3 kp = vec3(abs(q.x) - 0.68, q.y + 0.38, q.z - 0.35);
    float dKeel = sdChamferBox(kp, vec3(0.26, 0.22, 2.15), 0.10);
    if (dKeel < d) { d = dKeel; cMat = 6.0; }
  }

  // 5. Slender segmented tapered tail boom (+Z rear) + sleek swept needle V-tail fins (no chunky hammerhead!)
  for (int seg = 0; seg < 3; seg++) {
    float fs = float(seg);
    float zS = mix(2.2, 2.85, isCarrier) + fs * mix(1.02, 1.25, isCarrier);
    float rS = mix(0.26, 0.42, isCarrier) * (1.0 - fs * 0.26);
    float dSeg = sdChamferBox(q - vec3(0.0, 0.10 + fs * 0.05, zS), vec3(rS, rS * 0.78, mix(0.58, 0.72, isCarrier)), rS * 0.32);
    if (dSeg < d) { d = dSeg; cMat = (seg == 1) ? 4.0 : 1.0; }
  }
  float tailEndZ = mix(4.65, 5.75, isCarrier);
  vec3 vt = vec3(abs(q.x), q.y - 0.24, q.z - tailEndZ);
  vt.xy = rot2(-0.46) * vt.xy;
  float vtT = clamp(vt.x / mix(1.25, 1.9, isCarrier), 0.0, 1.0);
  float dVTail = sdBox(vt - vec3(mix(0.62, 0.96, isCarrier), 0.0, 0.32 * vtT), vec3(mix(0.68, 1.02, isCarrier), 0.032, mix(0.24, 0.34, isCarrier) * (1.0 - 0.65 * vtT)));
  if (dVTail < d) { d = dVTail; cMat = 5.0; }

  // 6. Underside swept landing skids
  vec3 sk = vec3(abs(q.x) - mix(0.36, 0.62, isCarrier), q.y + mix(0.42, 0.66, isCarrier), q.z);
  float dSkid = sdCapSeg(sk, vec3(0.0, 0.0, -1.25), vec3(0.0, 0.0, 1.05), 0.042);
  float dStrutF = sdCapSeg(sk, vec3(-0.08, 0.22, -0.70), vec3(0.0, 0.0, -0.70), 0.034);
  float dStrutB = sdCapSeg(sk, vec3(-0.08, 0.22, 0.50), vec3(0.0, 0.0, 0.50), 0.034);
  float dGear = min(dSkid, min(dStrutF, dStrutB));
  if (dGear < d) { d = dGear; cMat = 4.0; }

  // 7. Articulated rotary wing-root turrets (short faired hinge roots merging cleanly into full-span blur envelopes!)
  int nPairs = (cType > 0.5) ? 4 : 2;
  float turretX = (cType > 0.5) ? 0.74 : 0.44;
  float zStart = (cType > 0.5) ? -1.15 : -0.62;
  float zStep = (cType > 0.5) ? 1.12 : 1.18;

  for (int pair = 0; pair < 4; pair++) {
    if (pair >= nPairs) break;
    float fp = float(pair);
    float zRoot = zStart + fp * zStep;
    float rootY = mix(0.20, 0.36, isCarrier);
    // Compact armored knuckle turret & faired root cuff (NO truncated sawed-off bars!)
    vec3 hp = vec3(abs(q.x) - turretX, q.y - rootY, q.z - zRoot);
    float dTurret = sdCapSeg(hp, vec3(-0.14, 0.0, 0.0), vec3(0.42, 0.05, 0.06), mix(0.14, 0.20, isCarrier));
    if (dTurret < d) { d = dTurret; cMat = 4.0; }
  }

  return d;
}

// Physically accurate high-speed (50+ Hz) sinusoidal dwell-density wingbeat blur envelope!
// Renders crisp full-span translucent dark-carbon/amber dragonfly blur discs (visible against BOTH sky & stone!).
float evalWingBlurFan(vec3 q, float cType, float flapPhase) {
  float isCarrier = step(0.5, cType);
  float wingLen = (cType > 0.5) ? 7.4 : 5.8;
  float turretX = (cType > 0.5) ? 0.74 : 0.44;
  float zStart = (cType > 0.5) ? -1.15 : -0.62;
  float zStep = (cType > 0.5) ? 1.12 : 1.18;
  float rootY = mix(0.20, 0.36, isCarrier);
  float amp = (cType > 0.5) ? 0.21 : 0.26;
  int nPairs = (cType > 0.5) ? 4 : 2;

  float ax = abs(q.x) - (turretX + 0.08);
  if (ax < 0.0 || ax > wingLen) return 0.0;
  float fan = 0.0;
  for (int pair = 0; pair < 4; pair++) {
    if (pair >= nPairs) break;
    float fp = float(pair);
    float zRoot = zStart + fp * zStep;
    float spanMod = mix(1.0, 0.85, fp / max(1.0, float(nPairs)));
    float sLen = wingLen * spanMod;
    if (ax > sLen) continue;
    float wT = ax / sLen;
    float sweepZ = zRoot + wT * mix(0.65, 0.95, fp * 0.25);
    float dy = q.y - (rootY + ax * (0.08 + fp * 0.015));
    float dz = q.z - sweepZ;
    float halfArc = max(0.08, ax * amp);
    float yNorm = abs(dy) / halfArc;
    if (yNorm > 1.24) continue;
    // Tapered sleek chord (widest at mid-span, needle-tapered at tip!)
    float chord = mix(0.26, 0.44, sin(wT * 3.14159)) * (1.0 - 0.52 * wT * wT);
    float inZ = smoothstep(chord * 1.15, chord * 0.18, abs(dz));
    // Physics-accurate dwell arcs: crisp dark outer reversal blades + silky translucent inner haze
    float dwell = clamp(0.46 + 0.54 * smoothstep(0.48, 0.94, yNorm), 0.0, 1.0);
    float edgeFade = smoothstep(1.22, 0.86, yNorm);
    float rootFade = smoothstep(0.0, 0.10, wT);
    float tipFade = smoothstep(1.0, 0.82, wT);
    float microShimmer = 0.88 + 0.12 * sin(wT * 28.0 + flapPhase * 47.0 + fp * 1.9);
    fan += inZ * dwell * edgeFade * microShimmer * rootFade * (0.28 + 0.72 * tipFade);
  }
  return clamp(fan, 0.0, 1.0);
}

void main() {
  vec3 bg = texture(uLit, vUv).rgb;
  vec4 g0 = texture(uGBuf0, vUv);
  float sceneDist = uIsLDR > 0.5 ? (g0.x * uFarDepth) : g0.x;

  if (uSkimmersOn < 0.5) {
    outColor = vec4(bg, 1.0);
    outDepth = g0;
    return;
  }

  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));
  vec3 ro = uCamPos;

  vec3 col = bg;
  float bestT = sceneDist;
  bool hitSolid = false;

  // Render translucent heat shimmer & wingbeat fans behind solid hits
  vec3 hazeAcc = vec3(0.0);
  float fanAcc = 0.0;

  for (int i = 0; i < 5; i++) {
    vec3 center = uCraftPos[i];
    vec4 att = uCraftAtt[i];
    vec4 meta = uCraftMeta[i];
    float cType = meta.x;
    float sc = meta.y;
    float boundR = (cType > 0.5 ? 14.5 : 8.2);

    vec3 oc = ro - center;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - boundR * boundR;
    float disc = b * b - c;
    if (disc < 0.0) continue;
    float sq = sqrt(disc);
    float t0 = max(1.0, -b - sq);
    float t1 = min(bestT, -b + sq);
    if (t0 >= t1) continue;

    mat2 rBank = rot2(att.x);
    mat2 rYaw = rot2(att.y);
    mat2 rPitch = rot2(att.z);

    // Exhaust heat-plume & low-scout canyon dust downwash slipstream check (at closest approach)
    float tMid = clamp(-b, t0, t1);
    vec3 qMid = ((ro + rd * tMid) - center) / sc;
    qMid.xz = rYaw * qMid.xz;
    qMid.yz = rPitch * qMid.yz;
    qMid.xy = rBank * qMid.xy;

    if (qMid.z > 0.6 && qMid.z < 9.5) {
      float plumeR = length(qMid.xy);
      float plume = exp(-plumeR * plumeR * mix(1.4, 0.55, (qMid.z - 0.6) / 8.9))
                  * smoothstep(9.5, 1.4, qMid.z)
                  * (0.65 + 0.35 * sin(uTime * 19.0 - qMid.z * 3.5 + meta.w * 20.0));
      float downwash = smoothstep(26.0, 10.0, center.y) * (1.0 - step(0.5, cType));
      vec3 plumeCol = mix(uFogCol * 0.9, uSunCol * 0.58, 0.45);
      // Real convective heat-plume distortion shimmer on background pixels behind engine vents
      vec2 shOff = vec2(sin(uTime * 34.0 + qMid.z * 6.0), cos(uTime * 27.0 + qMid.z * 4.5)) * plume * 0.0024;
      col = mix(col, texture(uLit, clamp(vUv + shOff, vec2(0.001), vec2(0.999))).rgb, clamp(plume * 0.85, 0.0, 0.85));
      hazeAcc += plumeCol * plume * (0.065 + 0.15 * downwash) * exp(-tMid * 0.004);
    }

    // Analytic translucent dark-carbon wingbeat motion-blur disc (clearly readable against BOTH bright sky & dark walls!)
    float fanVal = evalWingBlurFan(qMid, cType, att.w);
    if (fanVal > 0.02) {
      float backLit = 0.20 + 0.80 * pow(max(0.0, dot(rd, uSunDir)), 2.2);
      float fogF = 1.0 - exp(-tMid * (0.0013 + 0.0010 * uDustDensity + 0.0068 * uStorm));
      // Translucent smoked-carbon blade density darkening bright sky while catching subtle golden Mie edge glint
      vec3 darkBlade = vec3(0.022, 0.020, 0.018) + uShadowCol * 0.25 + uSunCol * (0.14 * backLit * (1.0 - 0.6 * uOvercast));
      vec3 bladeCol = mix(darkBlade, uFogCol, clamp(fogF * 0.85, 0.0, 0.88));
      float aFan = clamp(fanVal * mix(0.66, 0.42, clamp(fogF, 0.0, 1.0)), 0.0, 0.72);
      col = mix(col, bladeCol, aFan);
      // Slight sunlit edge shimmer on outer wing arc
      hazeAcc += uSunCol * fanVal * backLit * 0.08 * (1.0 - fogF);
    }

    // Crisp full-res SDF raymarch for multi-part hull + hinges + canopy + wing spars
    float t = t0;
    for (int s = 0; s < 32; s++) {
      vec3 q = ((ro + rd * t) - center) / sc;
      q.xz = rYaw * q.xz;
      q.yz = rPitch * q.yz;
      q.xy = rBank * q.xy;
      float cMat = 1.0;
      float d = sdDragonflyHull(q, cType, att.w, cMat) * sc;
      if (d < max(0.018, t * 0.0008)) {
        float e = max(0.022, 0.0009 * t) / sc;
        float dm;
        vec3 n = normalize(vec3(
          sdDragonflyHull(q + vec3(e,0,0), cType, att.w, dm) - d / sc,
          sdDragonflyHull(q + vec3(0,e,0), cType, att.w, dm) - d / sc,
          sdDragonflyHull(q + vec3(0,0,e), cType, att.w, dm) - d / sc
        ));
        n.xy = transpose(rBank) * n.xy;
        n.yz = transpose(rPitch) * n.yz;
        n.xz = transpose(rYaw) * n.xz;

        vec3 hitP = ro + rd * t;
        float ndl = max(0.0, dot(n, uSunDir));
        float ndv = max(0.0, dot(n, -rd));
        vec3 H = normalize(uSunDir - rd);
        float ndh = max(0.0, dot(n, H));

        // Live monolith sun-shadow query so craft visibly fly through shadows & sunbeams!
        float sunVis = (ndl > 0.01 && t < 310.0) ? traceCraftSunShadow(hitP + n * 0.25, uSunDir) : 1.0;
        float shSoft = mix(1.0, 0.38, uOvercast) * mix(1.0, 0.55, clamp(uStorm, 0.0, 1.0));
        float directSh = mix(1.0, sunVis, shSoft);

        // Weathered olive-obsidian aerospace composite + panel seam etching
        float seamZ = 1.0 - smoothstep(0.02, 0.06, abs(fract(q.z * 0.72) - 0.5));
        float seamX = 1.0 - smoothstep(0.02, 0.06, abs(fract(q.x * 1.15) - 0.5));
        float panel = 1.0 - max(seamZ, seamX) * 0.26;
        float edgeWear = pow(1.0 - ndv, 3.2) * smoothstep(0.05, 0.65, ndl) * directSh;

        vec3 alb = vec3(0.055, 0.058, 0.046) * panel;
        float rough = 0.52;
        float metal = 0.28;
        if (cMat > 1.5 && cMat < 2.5) {
          // Multi-pane tinted armored glass canopy: sky Fresnel reflection + warm HUD glow!
          alb = vec3(0.018, 0.024, 0.028);
          rough = 0.08;
          metal = 0.85;
        } else if (cMat > 2.5 && cMat < 3.5) {
          // Deep recessed intake cavity
          alb = vec3(0.008, 0.008, 0.009);
          rough = 0.90;
          metal = 0.05;
        } else if (cMat > 3.5 && cMat < 4.5) {
          // Weathered gunmetal/bronze wing-root turret hinges & landing skids
          alb = vec3(0.11, 0.095, 0.072) * panel;
          rough = 0.34;
          metal = 0.78;
        } else if (cMat > 4.5 && cMat < 5.5) {
          // Swept carbon-composite wing spars & V-tail
          alb = vec3(0.032, 0.031, 0.028);
          rough = 0.36;
          metal = 0.52;
        } else if (cMat > 5.5) {
          // Heavy carrier armored gunmetal ventral keel
          alb = vec3(0.048, 0.046, 0.044) * panel;
          rough = 0.44;
          metal = 0.62;
        }

        vec3 hemi = mix(uBounceCol * 1.15, uShadowCol * 1.25, n.y * 0.5 + 0.5);
        vec3 craftCol = alb * (uSunCol * ndl * directSh * 1.05 + hemi * 0.75);

        float specPow = mix(180.0, 18.0, rough * rough);
        float fres = mix(0.04, 0.88, metal) + (1.0 - mix(0.04, 0.88, metal)) * pow(1.0 - ndv, 4.5);
        craftCol += uSunCol * pow(ndh, specPow) * fres * directSh * (0.45 + 1.4 * metal);
        craftCol += uSunCol * edgeWear * (0.14 + 0.24 * metal);

        // Canopy Fresnel sky reflection + warm interior instrument glow
        if (cMat > 1.5 && cMat < 2.5) {
          vec3 refl = reflect(rd, n);
          vec3 skyR = mix(uSkyHorizon, uSkyZenith, pow(clamp(refl.y, 0.0, 1.0), 0.45));
          craftCol += skyR * (0.35 + 0.65 * pow(1.0 - ndv, 3.0)) * 0.65;
          craftCol += vec3(1.4, 0.78, 0.24) * (0.28 + 0.72 * uNightFactor + 0.45 * clamp(uStorm, 0.0, 1.0)) * smoothstep(0.4, 0.9, abs(q.x) < 0.28 ? 1.0 : 0.2);
        }

        // Crisp subtle navigation beacons on wingtip/tail (night & storm atmospheric accent)
        float navOn = 0.42 + 0.88 * max(uNightFactor, clamp(uStorm, 0.0, 1.0));
        float strobe = 0.4 + 0.6 * step(0.84, fract(uTime * 1.35 + meta.w));
        if (q.z > (cType > 0.5 ? 5.2 : 4.2) && abs(q.x) < 0.25) {
          craftCol += vec3(1.6, 0.95, 0.42) * strobe * navOn;
        }
        if (cMat > 4.5 && cMat < 5.5 && abs(q.x) > (cType > 0.5 ? 6.0 : 4.3)) {
          craftCol += vec3(1.5, 0.42, 0.16) * navOn * 0.65;
        }

        // Desert aerial perspective fog matching exact world atmosphere
        float fog = 1.0 - exp(-t * (0.00126 + 0.00108 * uDustDensity + 0.0070 * uStorm));
        vec3 stormOchre = mix(uFogCol, vec3(0.62, 0.32, 0.11), clamp(uStorm * 0.72, 0.0, 0.75) * (1.0 - uNightFactor));
        col = mix(craftCol, stormOchre, clamp(fog, 0.0, 0.92));
        bestT = t;
        hitSolid = true;
        break;
      }
      t += max(0.035, d * 0.88);
      if (t > t1) break;
    }
  }

  col = col * (1.0 - fanAcc * 0.22) + hazeAcc;
  outColor = vec4(max(vec3(0.0), col), 1.0);

  if (hitSolid) {
    if (uIsLDR > 0.5) outDepth = vec4(clamp(bestT / uFarDepth, 0.0, 1.0), 1.0, 5.0 / 8.0, 1.0);
    else outDepth = vec4(bestT, 5.0, 1.0, 0.99);
  } else {
    outDepth = g0;
  }
}`;

  /* =========================================================================
   * PASS 3: OC_VOL_FS — Fast 12-step half-res occluded dust shafts & wispy sand veils
   * ========================================================================= */
  const OC_VOL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uGBuf0;
uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;

uniform vec3  uSunDir;
uniform vec3  uSunCol;
uniform vec3  uFogCol;
uniform float uDustDensity;
uniform float uWind;
uniform float uStorm;
uniform float uHorn;
uniform float uNightFactor;
uniform float uOvercast;
uniform float uShaftsOn;
uniform float uSandVeilsOn;
${SHARED_WORLD_GLSL}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Ultra-fast 3-probe analytic canyon occlusion for crisp diagonal sunbeams (5x faster than full raymarch!)
float probeCanyonShaft(vec3 p) {
  float t = 6.0;
  for (int i = 0; i < 3; i++) {
    vec3 q = p + uSunDir * t;
    float h = mapMacroArch(q);
    if (h < 0.4) return 0.0;
    t += max(12.0, h * 1.15);
    if (t > 110.0) break;
  }
  return 1.0;
}

void main() {
  if (uShaftsOn < 0.5 && uSandVeilsOn < 0.5 && uStorm < 0.02) {
    fragColor = vec4(0.0);
    return;
  }

  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));

  vec4 g0 = texture(uGBuf0, vUv);
  float sceneDist = uIsLDR > 0.5 ? (g0.x * uFarDepth) : g0.x;
  float maxDist = min(sceneDist, 195.0);

  float cosT = dot(rd, uSunDir);
  float phase = 0.24 + 0.85 * pow(max(0.0, cosT), 4.0) + 0.42 * pow(max(0.0, cosT), 14.0);
  phase *= (1.0 - 0.72 * uOvercast);

  float jitter = ign(gl_FragCoord.xy + fract(uTime * 13.7) * 71.0);
  const int STEPS = 12;
  vec3 accLight = vec3(0.0);
  float accAlpha = 0.0;

  float windScroll = uTime * (4.5 + 5.8 * uWind);
  float prevT = 1.2;

  for (int i = 0; i < STEPS; i++) {
    float u = (float(i) + jitter) / float(STEPS);
    float t = 1.2 + u * u * (maxDist - 1.2);
    float dt = max(0.3, t - prevT);
    prevT = t;
    if (t >= sceneDist - 0.3) break;

    vec3 p = uCamPos + rd * t;
    float zW = mod(p.z, WRAP_Z);

    // 1. Diagonal occluded volumetric dust light shafts slicing between monolith gaps & under spans
    if (uShaftsOn > 0.5 && p.y < 88.0) {
      float litSun = probeCanyonShaft(p);
      float hFade = exp(-max(0.0, p.y) * 0.018) * smoothstep(195.0, 22.0, t);
      float shaftD = (0.00112 * uDustDensity + 0.00068 * uStorm) * hFade * (1.0 - 0.65 * uNightFactor);
      vec3 shaftCol = mix(uFogCol * 0.62, uSunCol * 0.70, 0.80) * phase;
      accLight += shaftCol * litSun * shaftD * dt;
    }

    // 2. Crisp, wispy low-altitude blowing sand veils skimming 0..7 m across causeway & dunes
    if (uSandVeilsOn > 0.5 && p.y < 14.0) {
      float groundBand = exp(-max(0.0, p.y - 0.15) * (0.42 - 0.14 * min(1.0, uStorm)));
      vec2 vUv1 = vec2(p.x * 0.085 + windScroll * 0.095, zW * (32.0 / WRAP_Z) + uTime * 0.05);
      float n1 = vnoiseWrap(vUv1, 32.0);
      float streak = smoothstep(0.48, 0.90, n1) * groundBand;
      float hornPuff = uHorn * smoothstep(12.0, 24.0, abs(p.x)) * exp(-abs(p.y - 6.0) * 0.16) * n1 * 0.8;
      float vDens = (streak * (0.0022 + 0.0028 * uWind) + hornPuff * 0.009) * smoothstep(135.0, 6.0, t);
      vec3 veilCol = mix(uFogCol * 0.72, uSunCol * 0.44, 0.35 + 0.25 * clamp(cosT, 0.0, 1.0));
      accLight += veilCol * vDens * dt;
      accAlpha += vDens * dt * 0.45;
    }

    // 3. Approaching rolling dark-ochre Dust Wall Surge (E event or Dust Squall palette)
    if (uStorm > 0.04) {
      float wallDist = mix(165.0, 48.0, clamp(uStorm, 0.0, 1.0));
      float wallMask = smoothstep(wallDist - 24.0, wallDist + 36.0, t);
      if (wallMask > 0.01) {
        vec2 sUv = vec2(p.x * 0.030 + windScroll * 0.06, p.y * 0.026 - uTime * 0.14);
        float turb = vnoiseWrap(sUv, 64.0);
        float wDens = wallMask * (0.0026 + 0.0052 * turb) * uStorm * exp(-max(0.0, p.y - 32.0) * 0.015);
        vec3 wallCol = mix(mix(uFogCol, vec3(0.60, 0.30, 0.10), 0.55 * (1.0 - uNightFactor)) * 0.82, uSunCol * 0.44, 0.28 + 0.38 * pow(max(0.0, cosT), 3.0));
        accLight += wallCol * wDens * dt;
        accAlpha += wDens * dt * 0.62;
      }
    }
  }

  accLight = min(accLight, vec3(1.15));
  fragColor = vec4(accLight, clamp(accAlpha, 0.0, 0.74));
}`;

  /* =========================================================================
   * PASS 4: OC_ATMO_FS — Fast 5-tap Bilateral Upsample + Heat Haze + Dust Motes
   *         (Winged skimmers moved to dedicated full-res OC_CRAFT_FS pass!)
   * ========================================================================= */
  const OC_ATMO_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uLit;
uniform sampler2D uVol;
uniform sampler2D uGBuf0;

uniform vec2  uRes;
uniform vec2  uVolTexel;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;

uniform vec3  uSunDir;
uniform vec3  uSunCol;
uniform vec3  uFogCol;
uniform vec3  uShadowCol;
uniform float uDustDensity;
uniform float uWind;
uniform float uStorm;
uniform float uHorn;
uniform float uNightFactor;
uniform float uOvercast;
uniform float uHeatHazeOn;
${SHARED_WORLD_GLSL}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));

  vec4 gCenter = texture(uGBuf0, vUv);
  float dCenter = uIsLDR > 0.5 ? (gCenter.x * uFarDepth) : gCenter.x;

  // Subtle thermal heat haze shimmer over sunlit distant terraces & Bastion Ridge
  vec2 sampleUv = vUv;
  float heatStrength = (uHeatHazeOn > 0.5) ? (1.0 - uNightFactor) * (1.0 - 0.75 * uOvercast) : 0.0;
  if (heatStrength > 0.02) {
    float distMask = smoothstep(26.0, 150.0, dCenter);
    float bandMask = smoothstep(0.68, 0.20, vUv.y);
    float hWave1 = sin(vUv.y * 108.0 - uTime * 7.2 + vUv.x * 24.0);
    float hWave2 = cos(vUv.x * 76.0 + uTime * 5.0 - vUv.y * 60.0);
    vec2 heatOff = vec2(hWave1 * 0.00050, hWave2 * 0.00034) * heatStrength * distMask * bandMask;
    heatOff *= (1.0 + uHorn * 1.4);
    sampleUv = clamp(vUv + heatOff, vec2(0.001), vec2(0.999));
  }

  vec3 lit = texture(uLit, sampleUv).rgb;

  // Fast 5-tap depth-aware bilateral upsample of half-res volumetrics
  vec4 volSum = texture(uVol, vUv);
  float wSum = 1.0;
  vec2 offs[4] = vec2[4](
    vec2( uVolTexel.x,  uVolTexel.y),
    vec2(-uVolTexel.x,  uVolTexel.y),
    vec2( uVolTexel.x, -uVolTexel.y),
    vec2(-uVolTexel.x, -uVolTexel.y)
  );
  for (int i = 0; i < 4; i++) {
    vec2 suv = clamp(vUv + offs[i], vec2(0.001), vec2(0.999));
    vec4 gs = texture(uGBuf0, suv);
    float ds = uIsLDR > 0.5 ? (gs.x * uFarDepth) : gs.x;
    float w = exp(-abs(ds - dCenter) * 0.05) * 0.55;
    volSum += texture(uVol, suv) * w;
    wSum += w;
  }
  vec4 vol = volSum / max(1e-4, wSum);

  vec3 col = lit * (1.0 - vol.a * 0.45) + vol.rgb;

  // Ultra-fine sparse sunlit mineral dust motes
  if (uDustDensity > 0.25 || uStorm > 0.05) {
    float moteAcc = 0.0;
    for (int layer = 0; layer < 2; layer++) {
      float fl = float(layer);
      float sc = 64.0 + fl * 48.0;
      vec2 drift = vec2(uTime * (0.28 + 0.34 * uWind + fl * 0.14), -uTime * (0.04 + fl * 0.03));
      vec2 mp = (vUv * vec2(aspect, 1.0) + drift) * sc;
      vec2 id = floor(mp);
      vec2 f = fract(mp) - 0.5;
      float h = hash12(id + fl * 37.1);
      if (h > (0.976 - 0.022 * min(1.0, uStorm))) {
        vec2 off = vec2(hash12(id + 11.3) - 0.5, hash12(id + 23.7) - 0.5) * 0.65;
        float r = length(f - off);
        float speck = smoothstep(0.075, 0.015, r) * (0.4 + 0.6 * sin(uTime * 5.0 + h * 40.0));
        moteAcc += speck * (1.0 - fl * 0.4);
      }
    }
    float sunGlow = 0.35 + 0.65 * pow(max(0.0, dot(rd, uSunDir)), 3.0);
    col += mix(uFogCol, uSunCol, 0.65) * moteAcc * (0.18 + 0.32 * uStorm) * sunGlow * (1.0 - 0.6 * uNightFactor);
  }

  // Linear HDR soft-shoulder compression before ACES so blazing sun stays golden & unclipped
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  if (luma > 3.6) {
    float compressed = 3.6 + (luma - 3.6) / (1.0 + (luma - 3.6) * 0.38);
    col *= compressed / max(1e-4, luma);
  }

  fragColor = vec4(max(vec3(0.0), col), 1.0);
}`;

  const OC_BAKE_COMMON = `
const float TAU = 6.28318530718;
float hash2i(ivec2 c, int mask, uint seed) {
  uint ux = uint(c.x & mask);
  uint uy = uint(c.y & mask);
  uint h = (ux + uy * uint(mask + 1)) * 0x9e3779b9u + seed;
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  h = h ^ (h >> 16u);
  return float(h) * (1.0 / 4294967296.0);
}
float tileN(vec2 uv, int period, uint seed) {
  int mask = period - 1;
  vec2 gp = fract(uv) * float(period);
  vec2 fl = floor(gp);
  ivec2 i = ivec2(fl);
  vec2 f = gp - fl;
  vec2 s = f * f * (3.0 - 2.0 * f);
  float a = hash2i(i + ivec2(0,0), mask, seed);
  float b = hash2i(i + ivec2(1,0), mask, seed);
  float c = hash2i(i + ivec2(0,1), mask, seed);
  float d = hash2i(i + ivec2(1,1), mask, seed);
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}
float fbmTile(vec2 uv, int pA, uint sA, int pB, uint sB) {
  float val = 0.0;
  val += 0.50 * tileN(uv, pA, sA);
  val += 0.25 * tileN(uv * 2.0, pA, sA);
  val += 0.14 * tileN(uv * 4.0, pB, sB);
  val += 0.07 * tileN(uv * 8.0, pB, sB);
  val += 0.04 * tileN(uv * 16.0, pB, sB);
  return val;
}`;

  const OC_BAKE_STONE_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outDiff;
layout(location = 1) out vec4 outHeight;
` + OC_BAKE_COMMON + `
void main() {
  vec2 uv = vUv;
  float w1 = fbmTile(uv, 8, 1117u, 32, 2903u) - 0.5;
  float w2 = fbmTile(vec2(uv.x * 2.0 + 0.37, uv.y + 0.19), 16, 1337u, 64, 4242u) - 0.5;
  float sv = fract(uv.y + w1 * 0.095 + w2 * 0.032);

  float bed =
    sin(sv * TAU * 3.0 + 0.42) * 0.35 +
    sin(sv * TAU * 5.0 + 1.91) * 0.241 +
    sin(sv * TAU * 8.0 + 4.12) * 0.184 +
    sin(sv * TAU * 11.0 + 0.85) * 0.149 +
    sin(sv * TAU * 14.0 + 3.17) * 0.125 +
    sin(sv * TAU * 15.0 + 5.21) * 0.108;
  float strata = 0.5 + bed * 0.48 + 0.14 * sin(sv * TAU * 19.0 + 0.9) + 0.08 * cos(sv * TAU * 37.0);
  float ironBand = clamp(0.5 + 0.42 * sin(sv * TAU * 5.0 + 1.2) + 0.25 * cos(sv * TAU * 13.0 - 0.6), 0.0, 1.0);

  float lamina = 0.5 + 0.5 * sin((sv * 28.0 + uv.x * 2.0 + w2 * 1.6) * TAU);
  float macroPatch = fbmTile(uv, 8, 1117u, 64, 4242u);
  float medRock = fbmTile(uv * 2.0, 16, 1337u, 64, 4242u);
  float microGrain = tileN(uv * 5.0, 128, 9001u);
  float fineDust = tileN(uv * 11.0 + vec2(0.23, 0.61), 128, 9001u);

  float softLayer = max(0.0, 0.56 - strata) * 1.8;
  float pitNoise = tileN(vec2(uv.x * 4.0 + w1 * 0.2, uv.y * 8.0), 64, 4242u);
  float pit = max(0.0, (0.31 + softLayer * 0.12) - pitNoise) * 1.9;
  float fWave = abs(sin((uv.x * 3.0 + w1 * 1.45 + uv.y * 0.5) * TAU));
  float fissure = fWave < 0.022 ? (1.0 - fWave / 0.022) * 0.28 : 0.0;

  float vStreak = tileN(vec2(uv.x * 6.0 + w2 * 0.15, uv.y), 32, 2903u);
  float vStreakFine = tileN(vec2(uv.x * 14.0, uv.y), 64, 4242u);
  float varnish = max(0.0, 0.62 - (vStreak * 0.65 + vStreakFine * 0.35)) * 0.36;

  float bedCourse = fract(uv.y * 3.0);
  float hairH = min(bedCourse, 1.0 - bedCourse);
  float subtleJoint = hairH < 0.006 ? (0.93 + 0.07 * (hairH / 0.006)) : 1.0;

  float hVal = clamp(
    0.56 + (strata - 0.5) * 0.28 + (lamina - 0.5) * 0.08 + (macroPatch - 0.5) * 0.18 +
    (medRock - 0.5) * 0.11 + (microGrain - 0.5) * 0.11 + (fineDust - 0.5) * 0.06 -
    pit * 0.30 - fissure * 0.45,
    0.0, 1.0
  ) * subtleJoint;

  float tone = (0.86 + (strata - 0.5) * 0.20 + (macroPatch - 0.5) * 0.18 + (medRock - 0.5) * 0.09 -
    pit * 0.16 - fissure * 0.22 - varnish * 0.30) * (0.95 + 0.05 * subtleJoint);
  float ironWarm = ironBand * 0.28 + (1.0 - strata) * 0.14;
  vec3 baseC = vec3(
    224.0 + ironWarm * 14.0 - varnish * 38.0,
    186.0 - ironWarm * 22.0 - varnish * 34.0,
    138.0 - ironWarm * 34.0 - varnish * 26.0
  );
  float grainJ = (microGrain - 0.5) * 18.0 + (fineDust - 0.5) * 11.0;
  vec3 rgb = clamp((tone * baseC + vec3(grainJ, grainJ * 0.82, grainJ * 0.65)) / 255.0, 0.0, 1.0);
  float rough = clamp(0.88 - varnish * 0.10 + pit * 0.08 + (microGrain - 0.5) * 0.08, 0.0, 1.0);
  outDiff = vec4(rgb, rough);
  outHeight = vec4(hVal, hVal, hVal, 1.0);
}`;

  const OC_BAKE_BASALT_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outDiff;
layout(location = 1) out vec4 outHeight;
` + OC_BAKE_COMMON + `
void main() {
  vec2 uv = vUv;
  float w1 = fbmTile(uv, 8, 1901u, 64, 6101u) - 0.5;
  float macro = fbmTile(uv + w1 * 0.08, 16, 2203u, 64, 6101u);
  float micro = tileN(uv * 6.0, 128, 7919u);
  float pores = max(0.0, 0.34 - tileN(uv * 9.0, 128, 7919u)) * 2.1;

  float colWave = sin((uv.x * 5.0 + w1 * 0.85) * TAU);
  float cleave = abs(colWave) < 0.04 ? (1.0 - abs(colWave) / 0.04) * 0.24 : 0.0;
  float vein = max(0.0, 0.045 - abs(sin((uv.y * 4.0 + uv.x * 2.0 + w1 * 1.9) * TAU))) * 8.0;
  float dustTint = max(0.0, fbmTile(uv * 2.0 + vec2(0.5, 0.0), 16, 2203u, 64, 6101u) - 0.52) * 1.6;
  float streak = tileN(vec2(uv.x * 10.0 + w1 * 0.2, uv.y * 0.5), 64, 6101u);

  float hVal = clamp(0.56 + (macro - 0.5) * 0.24 + (micro - 0.5) * 0.14 - pores * 0.30 - cleave * 0.45 + vein * 0.05, 0.0, 1.0);
  float tone = 0.82 + (macro - 0.5) * 0.24 - (1.0 - streak) * 0.12 - pores * 0.14 - cleave * 0.22;
  vec3 rgb = clamp((tone * vec3(74.0 + dustTint * 36.0, 75.0 + dustTint * 28.0, 81.0 + dustTint * 16.0) +
    vec3(vein * 18.0 + (micro - 0.5) * 15.0, vein * 14.0 + (micro - 0.5) * 15.0, vein * 12.0 + (micro - 0.5) * 16.0)) / 255.0, 0.0, 1.0);
  float rough = clamp(0.76 + dustTint * 0.18 + pores * 0.12 - vein * 0.12 + (micro - 0.5) * 0.10, 0.0, 1.0);
  outDiff = vec4(rgb, rough);
  outHeight = vec4(hVal, hVal, hVal, 1.0);
}`;

  const OC_BAKE_TERRA_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outDiff;
layout(location = 1) out vec4 outHeight;
` + OC_BAKE_COMMON + `
void main() {
  vec2 uv = vUv;
  float bandFrac = fract(uv.y * 2.0);
  float isFrieze = (bandFrac < 0.10 || bandFrac > 0.96) ? 1.0 : 0.0;
  float friezeEdge = min(abs(bandFrac - 0.10), abs(bandFrac - 0.96));
  float friezeMask = clamp((0.03 - friezeEdge) / 0.03, 0.0, 1.0);

  float w = (fbmTile(uv, 16, 4871u, 64, 6529u) - 0.5) * 0.025;
  float macro = fbmTile(uv, 16, 4871u, 64, 6529u);
  float micro = tileN(uv * 6.0, 128, 9343u);
  float weather = tileN(vec2(uv.x * 6.0, uv.y * 0.75), 64, 6529u);
  float chip = max(0.0, 0.28 - tileN(uv * 7.0, 64, 6529u)) * 1.4;

  float fWave = sin((uv.x + w * 0.12) * TAU * 12.0);
  float flute = clamp(fWave * 1.15, -1.0, 1.0);
  float sharpFlute = flute < 0.0 ? -pow(-flute, 0.78) : pow(flute, 0.58);

  float chevU = abs(fract(uv.x * 12.0) - 0.5) * 2.0;
  float chev = isFrieze * (sin((chevU * 2.0 + bandFrac * 10.0) * 3.14159265) * 0.5 + 0.5);
  float relief = mix(0.52 + sharpFlute * 0.32, 0.44 + chev * 0.36, isFrieze);

  float hVal = clamp(relief + (macro - 0.5) * 0.14 + (micro - 0.5) * 0.10 - friezeMask * 0.16 - chip * 0.24, 0.0, 1.0);
  float grooveOcc = mix(0.72 + 0.28 * (sharpFlute * 0.5 + 0.5), 0.80 + chev * 0.20, isFrieze);
  float dustFill = max(0.0, (0.5 - sharpFlute) * 0.22) * (1.0 - 0.6 * isFrieze);
  float tone = (0.84 + (macro - 0.5) * 0.20 - (1.0 - weather) * 0.12 - chip * 0.18) * grooveOcc * (1.0 - friezeMask * 0.14);

  vec3 rgb = clamp((tone * vec3(192.0 + dustFill * 28.0, 104.0 + dustFill * 52.0, 68.0 + dustFill * 50.0) +
    vec3((micro - 0.5) * 16.0, (micro - 0.5) * 12.0, (micro - 0.5) * 10.0)) / 255.0, 0.0, 1.0);
  float rough = clamp(0.89 + chip * 0.06 + (micro - 0.5) * 0.08, 0.0, 1.0);
  outDiff = vec4(rgb, rough);
  outHeight = vec4(hVal, hVal, hVal, 1.0);
}`;

  const OC_BAKE_SAND_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outDiff;
layout(location = 1) out vec4 outHeight;
` + OC_BAKE_COMMON + `
void main() {
  vec2 uv = vUv;
  float drift = (tileN(uv, 32, 5151u) - 0.5) * 0.55 + (tileN(uv * 2.0, 32, 5151u) - 0.5) * 0.24;
  float phase = (uv.y * 18.0 + uv.x * 2.0 + drift) * TAU;
  float asym = sin(phase + 0.42 * sin(phase));
  float subPhase = (uv.y * 36.0 - uv.x * 4.0 + drift * 1.4) * TAU;
  float subRip = sin(subPhase) * 0.16;
  float grain = tileN(uv * 8.0, 128, 8282u);
  float sparkle = grain > 0.91 ? (grain - 0.91) * 10.5 : 0.0;

  float hVal = clamp(0.50 + asym * 0.34 + subRip * 0.10 + (grain - 0.5) * 0.08, 0.0, 1.0);
  float crest = 0.84 + asym * 0.11 + (grain - 0.5) * 0.06;
  vec3 rgb = clamp((crest * vec3(224.0, 178.0, 124.0)) / 255.0, 0.0, 1.0);
  float alpha = clamp(0.25 + sparkle * 0.75, 0.0, 1.0);
  outDiff = vec4(rgb, alpha);
  outHeight = vec4(hVal, hVal, hVal, 1.0);
}`;

  const OC_BAKE_NORM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uHeightTex;
uniform float uTexel;
uniform float uStrength;
void main() {
  float hL = texture(uHeightTex, fract(vUv - vec2(uTexel, 0.0))).r;
  float hR = texture(uHeightTex, fract(vUv + vec2(uTexel, 0.0))).r;
  float hD = texture(uHeightTex, fract(vUv - vec2(0.0, uTexel))).r;
  float hU = texture(uHeightTex, fract(vUv + vec2(0.0, uTexel))).r;
  float hC = texture(uHeightTex, vUv).r;
  vec3 n = normalize(vec3((hL - hR) * uStrength, (hD - hU) * uStrength, 1.0));
  fragColor = vec4(n * 0.5 + 0.5, hC);
}`;

  HDEngine.registerShaders({
    bakePasses: [
      { key: 'bakeStone',  name: 'OC_BAKE_STONE_FS',  src: OC_BAKE_STONE_FS },
      { key: 'bakeBasalt', name: 'OC_BAKE_BASALT_FS', src: OC_BAKE_BASALT_FS },
      { key: 'bakeTerra',  name: 'OC_BAKE_TERRA_FS',  src: OC_BAKE_TERRA_FS },
      { key: 'bakeSand',   name: 'OC_BAKE_SAND_FS',   src: OC_BAKE_SAND_FS },
      { key: 'bakeNorm',   name: 'OC_BAKE_NORM_FS',   src: OC_BAKE_NORM_FS }
    ],
    passes: [
      { key: 'gbuffer', name: 'OC_GBUFFER_FS', src: OC_GBUFFER_FS },
      { key: 'shade',   name: 'OC_SHADE_FS',   src: OC_SHADE_FS },
      { key: 'craft',   name: 'OC_CRAFT_FS',   src: OC_CRAFT_FS },
      { key: 'vol',     name: 'OC_VOL_FS',     src: OC_VOL_FS },
      { key: 'atmo',    name: 'OC_ATMO_FS',    src: OC_ATMO_FS }
    ]
  });
})();
