const EH_BAKE_MHD_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 fragColor;
uniform float uSliceZ;

float hashCell(ivec3 c, int mask, uint seed) {
  uint ux = uint(c.x & mask);
  uint uy = uint(c.y & mask);
  uint uz = uint(c.z & mask);
  uint idx = ux + uy * uint(mask + 1) + uz * uint((mask + 1) * (mask + 1));
  uint h = idx * 0x9e3779b9u + seed;
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  h = h ^ (h >> 16u);
  return float(h) * (1.0 / 4294967296.0);
}

float pNoise(vec3 p, int period, uint seed) {
  int mask = period - 1;
  vec3 gp = p * float(period);
  vec3 fl = floor(gp);
  ivec3 i = ivec3(fl);
  vec3 f = gp - fl;
  vec3 w = f * f * (3.0 - 2.0 * f);

  float n000 = hashCell(i + ivec3(0,0,0), mask, seed);
  float n100 = hashCell(i + ivec3(1,0,0), mask, seed);
  float n010 = hashCell(i + ivec3(0,1,0), mask, seed);
  float n110 = hashCell(i + ivec3(1,1,0), mask, seed);
  float n001 = hashCell(i + ivec3(0,0,1), mask, seed);
  float n101 = hashCell(i + ivec3(1,0,1), mask, seed);
  float n011 = hashCell(i + ivec3(0,1,1), mask, seed);
  float n111 = hashCell(i + ivec3(1,1,1), mask, seed);

  float nx00 = mix(n000, n100, w.x);
  float nx10 = mix(n010, n110, w.x);
  float nx01 = mix(n001, n101, w.x);
  float nx11 = mix(n011, n111, w.x);
  float nxy0 = mix(nx00, nx10, w.y);
  float nxy1 = mix(nx01, nx11, w.y);
  return mix(nxy0, nxy1, w.z);
}

void main() {
  vec3 uvw = vec3(vUv, uSliceZ);

  // R: Smooth multi-octave periodic macro turbulence
  float m8  = pNoise(uvw, 8,  1013u);
  float m16 = pNoise(uvw, 16, 2029u);
  float m32 = pNoise(uvw, 32, 4093u);
  float rVal = 0.50 * m8 + 0.32 * m16 + 0.18 * m32;

  // G: Domain-warped ridged magnetic curl filaments
  vec3 warped = vec3(
    fract(uvw.x + (rVal - 0.5) * (14.0 / 64.0)),
    uvw.y,
    fract(uvw.z + (m16 - 0.5) * (14.0 / 64.0))
  );
  float r16 = 1.0 - abs(2.0 * pNoise(warped, 16, 7919u) - 1.0);
  float r32 = 1.0 - abs(2.0 * pNoise(warped, 32, 12347u) - 1.0);
  float gVal = clamp(pow(max(0.0, 0.62 * r16 + 0.38 * r32), 1.35), 0.0, 1.0);

  // B: High-frequency crisp micro MHD plasma wisps
  float c16 = 1.0 - abs(2.0 * pNoise(uvw, 16, 19391u) - 1.0);
  float c32 = 1.0 - abs(2.0 * pNoise(uvw, 32, 31337u) - 1.0);
  ivec3 vi = ivec3(floor(uvw * 64.0));
  uint hFine = uint(vi.x * 374761393 + vi.y * 668265263 + vi.z * 2147483647) * 1274126177u;
  hFine = hFine ^ uint(vi.x * 131 + vi.z * 257);
  float fFine = float(hFine) * (1.0 / 4294967296.0);
  float bVal = clamp(0.42 * c16 * c16 + 0.44 * c32 * c32 + 0.14 * fFine, 0.0, 1.0);

  // A: Independent clumpy dust absorption & stellar speckle grain
  float d8  = pNoise(uvw, 8,  43997u);
  float d16 = pNoise(uvw, 16, 55109u);
  float d32 = pNoise(uvw, 32, 65521u);
  float aVal = 0.40 * d8 + 0.36 * d16 + 0.24 * d32;

  fragColor = vec4(rVal, gVal, bVal, aVal);
}`;

HDEngine.registerShaders({
  bakePasses: [
    { key: 'bakeMhd', name: 'EH_BAKE_MHD_FS', src: EH_BAKE_MHD_FS }
  ],
  scene: `#version 300 es
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 fragDepth;

uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform float uTime;
uniform float uFarDepth;
uniform float uIsLDR;

// World parameters
uniform highp sampler3D uTurb3D; // Baked 64^3 periodic RGBA8 MHD turbulence volume
uniform mat3  uDiskMat;          // World -> Disk-local rotation matrix
uniform float uGravity;          // 0.4..1.6 lensing & horizon scale
uniform float uSpin;             // 0.00..0.96 dimensionless Kerr spin parameter a*
uniform float uTurbulence;       // 0.30..1.80 MHD turbulence & filament contrast
uniform float uDiskPhase;        // Accumulated plasma rotation phase
uniform float uDiskBright;   // 0.3..1.8 brightness scalar
uniform float uDiskScale;    // 0.65..1.50 outer expanse multiplier
uniform float uNebulaDens;   // 0.0..1.8 nebula density
uniform float uDiskOn;       // 0 or 1
uniform float uStarsOn;      // 0 or 1
uniform float uCosmosOn;     // 0 or 1 (galaxies, nebula nursery, globular cluster)
uniform float uDopplerOn;    // 0 or 1
uniform float uDebrisOn;     // 0 or 1
uniform float uFlareAge;     // Seconds since E flare burst
uniform float uWaveAge;      // Seconds since L gravitational wave pulse
uniform int   uMaxSteps;     // Quality-scaled geodesic integration budget

// Palette uniforms
uniform vec3  uDiskHot;
uniform vec3  uDiskMid;
uniform vec3  uDiskCool;
uniform vec3  uDopplerHi;
uniform vec3  uDopplerLo;
uniform vec3  uNebulaA;
uniform vec3  uNebulaB;
uniform vec3  uVoidCol;
uniform vec3  uLandmarkTint;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// High-accuracy Abramowitz & Stegun erf(x) approximation (max err < 5e-4)
float erfApprox(float x) {
  float a = abs(x);
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float t2 = t * t;
  return sign(x) * (1.0 - 1.0 / (t2 * t2));
}

// Exact analytical integral of exp(-y^2 / (2*H^2)) along linear segment y0 -> y1 of length segLen
float gaussianSlabPath(float y0, float y1, float segLen, float H) {
  float invS2H = 0.70710678 / max(0.02, H);
  float u0 = y0 * invS2H;
  float u1 = y1 * invS2H;
  float du = abs(u1 - u0);
  if (du > 0.004) {
    return (segLen / du) * 0.886226925 * abs(erfApprox(u1) - erfApprox(u0));
  }
  float um = 0.5 * (u0 + u1);
  return segLen * exp(-um * um);
}

// Evaluate hardware-trilinear 3D MHD plasma, ISCO tidal plunge streamers, Planckian Doppler blackbody,
// backlit dark midplane dust veins, intense lensed back-swirls & living reconnection micro-flashes
void evalDiskMedia(
  vec3 p, vec3 rayDirLocal, float rad, float rs, float rHoriz, float rInner, float rOuter,
  float rayBend, vec2 camDirXZ, float horizCam, float transSoFar,
  out float sigmaExt, out vec3 srcCol
) {
  float turb = clamp(uTurbulence, 0.30, 1.80);
  float uRad = clamp((rad - rInner) / max(0.01, rOuter - rInner), 0.0, 1.0);

  // Smooth transition from main disk across ISCO into the relativistic plunge region (rHoriz..rInner)
  float inDisk = smoothstep(rInner * 0.88, rInner * 1.08, rad);
  float plungeT = clamp((rad - rHoriz * 1.03) / max(0.05, rInner - rHoriz * 1.03), 0.0, 1.0);
  float plungeMask = (1.0 - inDisk) * smoothstep(0.0, 0.16, plungeT);

  // Two-zone immense radial profile:
  //   1) Blazing dense relativistic inner torus (tightens & heats up with Kerr spin a*)
  //   2) Colossal sweeping outer spiral tidal expanse (~11..27.5 rs at 1.0x)
  float innerSpan = mix(3.85, 3.35, uSpin) * mix(0.84, 1.16, clamp((uDiskScale - 0.65) / 0.85, 0.0, 1.0));
  float innerZone = exp(-max(0.0, rad - rInner) / innerSpan);
  float outerEnv = smoothstep(0.14, 0.46, uRad) * pow(max(0.0, 1.0 - uRad), 1.44) * smoothstep(1.0, 0.84, uRad);
  float outerBlend = smoothstep(0.18, 0.52, uRad);
  float radialBase = inDisk * (innerZone * 1.06 + outerEnv * 0.54);

  // Dual-phase periodic Keplerian + Kerr frame-dragging shear (100% seamless Cartesian rotation)
  float baseRot = -uDiskPhase * (0.28 + 0.14 * uSpin);
  float omega = (2.6 + 1.45 * uSpin) / pow(max(rad, 1.25), 1.18);
  float logR = log(max(rad, 0.75));

  float ph0 = fract(uDiskPhase * 0.095);
  float ph1 = fract(uDiskPhase * 0.095 + 0.5);
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  float w1 = 1.0 - abs(2.0 * ph1 - 1.0);

  // C-inf strictly monotonic logarithmic twist + rapid inward tidal stretching across the ISCO plunge gap
  float plungeStretch = (1.0 - inDisk) * (1.0 - plungeT) * 3.4;
  float monoTwist = -2.85 * logR + 22.0 / (rad + 3.0) - plungeStretch;
  float fineTwist = -4.25 * logR + 30.0 / (rad + 3.0) - plungeStretch * 1.45;
  float tw0 = monoTwist - omega * (ph0 - 0.5) * 4.2 + baseRot;
  float tw1 = monoTwist - omega * (ph1 - 0.5) * 4.2 + baseRot;
  vec2 q0 = rot2(tw0) * p.xz;
  vec2 q1 = rot2(tw1) * p.xz;

  // Hardware-trilinear 3D MHD volume lookups with explicit analytical LOD (zero 2x2 quad mip artifacts + fast compile!)
  float uvMacro = mix(0.056, 0.028, outerBlend);
  float yScale  = mix(0.28, 0.15, outerBlend);
  vec4 mhd0 = textureLod(uTurb3D, vec3(q0 * uvMacro, p.y * yScale), 0.35);
  vec4 mhd1 = textureLod(uTurb3D, vec3(q1 * uvMacro, p.y * yScale), 0.35);
  vec4 mhd  = mhd0 * w0 + mhd1 * w1;

  float macro = mhd.r;

  // Grand sweeping outer spiral tidal arms (seamless Cartesian harmonics warped by macro turbulence)
  vec2 q0n = rot2((macro - 0.5) * (1.65 + 0.35 * turb)) * (q0 / max(0.001, rad));
  vec2 q1n = rot2((macro - 0.5) * (1.65 + 0.35 * turb)) * (q1 / max(0.001, rad));
  float arm2 = 0.5 + 0.5 * ((q0n.x * q0n.x - q0n.y * q0n.y) * w0 + (q1n.x * q1n.x - q1n.y * q1n.y) * w1);
  float arm3 = 0.5 + 0.5 * (
    (q0n.x * (q0n.x * q0n.x - 3.0 * q0n.y * q0n.y)) * w0 +
    (q1n.x * (q1n.x * q1n.x - 3.0 * q1n.y * q1n.y)) * w1
  );
  float tidalArms = smoothstep(0.28, 0.92, arm2 * 0.66 + arm3 * 0.34);

  // Fine domain-warped braided MHD plasma ropes (meso curl G + micro wisps B from 3D LUT)
  float warp = (macro - 0.5) * 2.85 * mix(0.65, 1.25, clamp(turb - 0.3, 0.0, 1.5) / 1.5);
  float uvFine = mix(0.118, 0.058, outerBlend);
  vec2 qf0 = rot2(fineTwist - omega * (ph0 - 0.5) * 3.1 + baseRot * 0.8 + warp * 0.42) * p.xz;
  vec2 qf1 = rot2(fineTwist - omega * (ph1 - 0.5) * 3.1 + baseRot * 0.8 + warp * 0.42) * p.xz;
  vec4 fine0 = textureLod(uTurb3D, vec3(qf0 * uvFine + vec2(0.17, -0.31), p.y * mix(0.42, 0.22, outerBlend) + warp * 0.08), 0.15);
  vec4 fine1 = textureLod(uTurb3D, vec3(qf1 * uvFine + vec2(0.17, -0.31), p.y * mix(0.42, 0.22, outerBlend) + warp * 0.08), 0.15);
  vec4 fine  = fine0 * w0 + fine1 * w1;

  float ridgeRaw = clamp(fine.g * 0.66 + fine.b * 0.54 + mhd.g * 0.22, 0.0, 1.35);
  float ridgePow = mix(1.35, 2.55, clamp((turb - 0.3) / 1.5, 0.0, 1.0));
  float ridge = clamp(pow(clamp(ridgeRaw, 0.0, 1.0), ridgePow) * (0.88 + 0.48 * turb), 0.0, 1.42);

  float laneA = 0.5 + 0.5 * sin(logR * 11.4 + macro * 5.8 + fine.g * 1.4);
  float laneB = 0.5 + 0.5 * sin(rad * 1.55 - macro * 4.2 + fine.b * 3.4);
  float innerLanes = mix(mix(0.42, 0.14, clamp(turb * 0.8, 0.0, 1.0)), 1.56, pow(laneA * 0.56 + laneB * 0.44, 1.25));
  float outerStreamers = mix(0.06, 1.88, tidalArms * (0.35 + 0.65 * laneA));
  float lanes = mix(innerLanes, outerStreamers, outerBlend);

  float cloudMask = smoothstep(0.20, 0.86, macro * 0.56 + ridge * 0.52);
  float innerCollar = 1.0 + (1.35 + 0.35 * uSpin) * exp(-max(0.0, rad - rInner) * 0.62);

  // Tenuous magnetized tidal plunge streamers peeling off the ISCO and spiraling straight into the horizon!
  float plungeFilaments = plungeMask * pow(clamp(ridgeRaw, 0.0, 1.0), 2.35) * pow(plungeT, 1.15) * (0.45 + 0.85 * arm2) * (0.55 + 0.45 * turb);
  float plasmaDens = radialBase * lanes * mix(0.14, 1.58, cloudMask) * mix(0.48, 1.72, ridge) * innerCollar
                   + plungeFilaments * 0.86;

  // Far-side gravitational lensing caustic mask (zero seam, dampened when occluded behind opaque foreground disk)
  float farSide = horizCam * smoothstep(2.0, -4.0, dot(p.xz, camDirXZ));
  float bendAmp = smoothstep(0.08, 0.80, rayBend);
  float unoccluded = smoothstep(0.18, 0.68, transSoFar);
  float lensedSwirl = clamp(bendAmp * mix(0.42, 1.0, farSide) * unoccluded, 0.0, 1.0);

  // Backlit dark midplane dust absorption veins (delicate broken silhouettes so blazing inner belt shines through at 0 deg!)
  float dustZone = smoothstep(0.14, 0.38, uRad) * (1.0 - smoothstep(0.86, 1.0, uRad)) * inDisk;
  float dustField = mix(mhd.a, fine.a, 0.48);
  float midPlaneMask = exp(-pow(p.y / mix(0.032, 0.12, pow(uRad, 1.40)), 2.0));
  float dustVein = smoothstep(0.54, 0.80, 1.0 - dustField) * dustZone * midPlaneMask * mix(0.55, 1.15, clamp(turb * 0.75, 0.0, 1.1));

  // Firm inner-mid optical depth occludes lower arch & photon ring; tenuous semi-translucent outer apron lets Edge-On core blaze cleanly!
  float coreOpacity = inDisk * (innerZone * mix(5.0, 0.65, smoothstep(0.0, 0.62, uRad)) + outerEnv * 0.16) * (0.48 + 0.88 * cloudMask);
  float dustExt = dustVein * mix(0.72, 0.95, outerBlend);
  sigmaExt = coreOpacity + plasmaDens * mix(0.92, 0.56, outerBlend) + dustExt;

  // Living magnetic reconnection micro-flashes pulsing organically along the ISCO collar (alive even when paused!)
  float microWave = 0.5 + 0.5 * sin(uTime * 1.45 + logR * 6.5 - dot(q0n, vec2(3.1, -2.4)));
  float microFlare = smoothstep(0.68, 0.92, fine.b * (0.65 + 0.55 * microWave))
                   * exp(-max(0.0, rad - rInner) * 0.68) * inDisk * (0.28 + 0.24 * uSpin) * turb;

  // Relativistic flare burst shockwave (E): magnetic reconnection surge spiraling out through the immense expanse
  float flareCrest = 0.0;
  if (uFlareAge < 8.4) {
    float flareEnv = smoothstep(0.0, 0.24, uFlareAge) * exp(-uFlareAge * 0.38);
    float rFront = rInner + uFlareAge * 3.85;
    vec2 spDir = rot2(-2.2 * logR - uFlareAge * 1.65) * (p.xz / max(0.001, rad));
    float spiralArc = 0.58 + 0.42 * spDir.x;
    float radialCrest = exp(-pow((rad - rFront) / (1.05 + uFlareAge * 0.48), 2.0));
    float innerSurge = exp(-max(0.0, rad - rInner) * 0.36) * exp(-uFlareAge * 0.85) * 0.74;
    flareCrest = flareEnv * (radialCrest * spiralArc * 1.48 + innerSurge) * (0.55 + 0.65 * ridge);
  }

  // Two-zone Shakura-Sunyaev blackbody temperature profile + plunge tidal heating (before horizon redshift)
  float tempInner = innerZone * (1.04 + 0.14 * uSpin);
  float tempOuter = pow(max(0.0, 1.0 - uRad), 0.96) * mix(0.46, 0.22, outerBlend);
  float temp = max(tempInner, tempOuter) * inDisk + plungeMask * (0.82 * plungeT + 0.18);
  temp *= mix(0.46, 1.38, ridge * 0.62 + cloudMask * 0.28);
  temp += lensedSwirl * ridge * 0.32 + microFlare * 0.48 + flareCrest * 0.58;

  // Exact gravitational redshift dimming plunging tendrils right into darkness at rHoriz!
  float gravShift = sqrt(clamp(1.0 - rHoriz / max(rad, rHoriz * 1.015), 0.0, 1.0));

  // Relativistic Doppler beaming (Kerr spin boosts orbital velocity near contracted prograde ISCO!)
  float doppler = 1.0;
  float dopplerTint = 0.0;
  if (uDopplerOn > 0.5) {
    vec3 velDir = vec3(-p.z, 0.0, p.x) / max(0.001, rad);
    // Inward radial infall component across the plunge zone
    vec3 radIn = -vec3(p.x, 0.0, p.z) / max(0.001, rad);
    vec3 flowDir = normalize(mix(velDir, velDir * 0.72 + radIn * 0.69, plungeMask * (1.0 - plungeT)));
    float betaOrb = sqrt((0.50 + 0.16 * uSpin) * rs / max(rad, rHoriz * 1.15));
    float beta = clamp(mix(betaOrb, max(betaOrb, 0.58), plungeMask * 0.5), 0.0, 0.64);
    float gamma = inversesqrt(max(0.14, 1.0 - beta * beta));
    float cosTheta = dot(flowDir, -rayDirLocal);
    float D = 1.0 / (gamma * (1.0 - beta * cosTheta));
    doppler = D * gravShift;
    dopplerTint = clamp((D - 1.0) * 1.75, -1.0, 1.0);
  } else {
    doppler = mix(0.42, 1.0, gravShift);
  }

  // Palette-calibrated Planckian blackbody shift: T_obs shifts physically with relativistic Doppler D * gravShift
  float obsTemp = clamp(temp * pow(max(0.20, doppler), 0.78), 0.0, 1.65);

  vec3 col = mix(uDiskCool * 0.55, uDiskCool, smoothstep(0.0, 0.12, obsTemp));
  col = mix(col, uDiskMid, smoothstep(0.08, 0.52, obsTemp));
  col = mix(col, uDiskHot, smoothstep(0.58, 1.14, obsTemp));
  col += mix(uDiskHot, uDopplerHi, 0.32) * smoothstep(1.06, 1.54, obsTemp) * (0.36 + 0.44 * ridge);

  if (uDopplerOn > 0.5) {
    float lum = max(col.r, max(col.g, col.b));
    if (dopplerTint > 0.0) {
      col = mix(col, uDopplerHi * lum, dopplerTint * 0.46);
    } else {
      col = mix(col, uDopplerLo * lum, (-dopplerTint) * 0.58);
    }
  }

  if (flareCrest > 0.005) {
    vec3 flareCol = mix(uDiskHot, uDopplerHi, 0.45);
    col = mix(col, flareCol, clamp(flareCrest * 0.55, 0.0, 0.68));
  }

  // Relativistic specific-intensity boost I_obs ~ D^2.55 with disciplined ACES shoulder (preserves detail at a*=0.96)
  float beam = uDopplerOn > 0.5 ? pow(clamp(doppler, 0.28, 1.76), 2.50) : pow(max(0.25, gravShift), 1.6);
  beam = beam / (1.0 + 0.36 * max(0.0, beam - 1.0));

  float swirlBoost = 1.0 + lensedSwirl * mix(-0.08, 1.48, pow(clamp(ridge, 0.0, 1.0), 1.15) * (0.45 + 0.55 * innerZone));
  float outerLift = 1.0 + outerEnv * 0.28;
  float flareBoost = 1.0 + flareCrest * 0.95 + microFlare * 0.55;

  float emitFrac = (plasmaDens * 1.44) / max(0.002, sigmaExt);
  // Crisp backlit dust relief without opaque brown smog across the equator
  float dustDarken = 1.0 - clamp(dustVein * mix(0.56, 0.72, outerBlend), 0.0, 0.76);
  float horizonKill = smoothstep(0.0, 0.14, gravShift);
  srcCol = col * clamp(emitFrac, 0.04, 1.58) * dustDarken * beam * swirlBoost * outerLift * flareBoost * horizonKill * 1.14 * uDiskBright;
}

// Sparse, crisp orbital luminous micro-debris & plasma sparks (near-camera fade + strict circular window)
vec3 evalDebrisShell(vec3 pHit, vec3 pCamLocal, float shellR, float seed, float spinRate) {
  float latMask = exp(-pow(pHit.y / (shellR * 0.22), 2.0));
  if (latMask < 0.02) return vec3(0.0);

  // Smoothly fade motes passing very close to the camera lens so they never bloat into fuzzy bokeh balls
  float camDist = length(pHit - pCamLocal);
  float nearFade = smoothstep(2.4, 6.2, camDist);
  if (nearFade < 0.01) return vec3(0.0);

  vec3 d = normalize(pHit);
  d.xz = rot2(-uDiskPhase * spinRate) * d.xz;

  vec3 ad = abs(d);
  vec2 uv;
  float faceId;
  if (ad.x >= ad.y && ad.x >= ad.z) {
    uv = d.yz / ad.x;
    faceId = d.x > 0.0 ? 0.0 : 1.0;
  } else if (ad.y >= ad.x && ad.y >= ad.z) {
    uv = d.xz / ad.y;
    faceId = d.y > 0.0 ? 2.0 : 3.0;
  } else {
    uv = d.xy / ad.z;
    faceId = d.z > 0.0 ? 4.0 : 5.0;
  }

  float gridScale = 28.0 + seed * 10.0;
  vec2 grid = (uv * 0.5 + 0.5) * gridScale;
  vec2 cell = floor(grid);
  vec2 f = fract(grid);

  vec3 rnd = hash33(vec3(cell, faceId * 23.7 + seed * 41.3));
  if (rnd.x > 0.048) return vec3(0.0);

  vec2 ctr = 0.24 + 0.52 * rnd.yz;
  float dist = length(f - ctr);
  float win = smoothstep(0.18, 0.04, dist);
  if (win <= 0.001) return vec3(0.0);

  float rSpark = mix(0.012, 0.024, rnd.x / 0.048);
  float glow = exp(-pow(dist / rSpark, 2.4)) * win;
  float twinkle = 0.68 + 0.32 * sin(uTime * (1.7 + rnd.y * 3.2) + rnd.z * TAU);
  float mag = pow(hash12(cell + seed * 17.1), 2.2);

  vec3 sparkCol = mix(uDiskMid, uDiskHot, smoothstep(0.2, 0.85, mag));
  return sparkCol * glow * latMask * nearFade * twinkle * (0.42 + 1.38 * mag) * uDiskBright;
}

// Cube-face projected crisp pinpoint starfield with lensing-aware AA & zero square cell clipping
vec3 sampleStarLayer(vec3 d, float scale, float density, float minR, float maxR, float brightness, bool withGlint, float pxAng) {
  vec3 ad = abs(d);
  vec2 uv;
  float faceId;
  if (ad.x >= ad.y && ad.x >= ad.z) {
    uv = d.yz / ad.x;
    faceId = d.x > 0.0 ? 0.0 : 1.0;
  } else if (ad.y >= ad.x && ad.y >= ad.z) {
    uv = d.xz / ad.y;
    faceId = d.y > 0.0 ? 2.0 : 3.0;
  } else {
    uv = d.xy / ad.z;
    faceId = d.z > 0.0 ? 4.0 : 5.0;
  }

  vec2 grid = (uv * 0.5 + 0.5) * scale;
  vec2 cell = floor(grid);
  vec2 f = fract(grid);

  vec3 rnd = hash33(vec3(cell, faceId * 19.37 + scale * 0.17));
  if (rnd.x > density) return vec3(0.0);

  vec2 center = 0.24 + 0.52 * rnd.yz; // Min distance to any cell edge >= 0.24
  float dist = length(f - center);
  // Strict circular window vanishes completely by dist=0.20 (< 0.24) -> mathematically impossible to form boxes!
  float win = smoothstep(0.20, 0.05, dist);
  if (win <= 0.001) return vec3(0.0);

  float sizeT = pow(rnd.x / max(density, 0.001), 2.8);
  float aaMin = clamp(pxAng * scale * 0.42, 0.010, 0.048);
  float rStar = max(aaMin, mix(minR, maxR, sizeT));
  // Preserve energy cleanly when AA widens sub-pixel stars under strong demagnification
  float aaEnergy = clamp(mix(minR, maxR, sizeT) / rStar, 0.35, 1.0);
  float core = exp(-pow(dist / rStar, 2.35)) * win * aaEnergy;

  float halo = 0.0;
  if (withGlint && sizeT > 0.72) {
    halo = exp(-pow(dist / (rStar * 2.15), 1.6)) * smoothstep(0.19, 0.04, dist) * 0.14;
  }

  float mag = pow(hash12(cell + faceId * 31.7 + scale), 3.6);
  float temp = hash12(cell * 1.37 + faceId * 7.13);
  vec3 tint = mix(vec3(1.00, 0.76, 0.52), vec3(0.98, 0.97, 0.96), smoothstep(0.0, 0.55, temp));
  tint = mix(tint, vec3(0.70, 0.86, 1.00), smoothstep(0.55, 1.0, temp));

  return tint * (core + halo) * (0.18 + brightness * mag);
}

// Observatory-grade distant galaxy: Sersic golden bulge, uTurb3D flocculent dusty arms, H-II star knots & stellar speckle
vec3 evalDeepFieldGalaxy(
  vec3 rd, vec3 ctr, float angRadius, float tiltY, float rotAng,
  float armTight, float edgeOn, vec3 coreCol, vec3 armCol, float intensity, float seed
) {
  if (dot(rd, ctr) < cos(angRadius * 1.35)) return vec3(0.0);

  vec3 refUp = abs(ctr.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tU = normalize(cross(refUp, ctr));
  vec3 tV = cross(ctr, tU);
  vec2 p = rot2(rotAng) * (vec2(dot(rd, tU), dot(rd, tV)) / max(0.001, angRadius));

  vec2 q = vec2(p.x, p.y / max(0.09, tiltY));
  float r = length(q);
  float env = smoothstep(1.22, 0.24, r);
  if (env <= 0.001) return vec3(0.0);

  // Sersic / de Vaucouleurs golden-ivory bulge with crisp unresolved nucleus
  float bulgeR = length(vec2(p.x * 1.18, p.y / max(0.24, mix(tiltY, 0.30, edgeOn))));
  float sersic = exp(-3.55 * pow(bulgeR + 0.015, 0.56)) * smoothstep(1.15, 0.22, bulgeR);
  float nucleus = exp(-bulgeR * bulgeR * 240.0) * 1.05;
  float bulge = sersic * 1.08 + nucleus;

  // Hardware-filtered 3D flocculent spiral structure + fine stellar grain (zero smooth metallic silver stripes!)
  float logRg = log(max(0.05, r));
  vec2 qn = rot2(-armTight * logRg) * (q / max(0.001, r));
  vec4 gMacro = textureLod(uTurb3D, vec3(qn * 0.22 + seed, r * 0.36 + seed * 0.7), 0.35);
  vec4 gFine  = textureLod(uTurb3D, vec3(q * 0.85 + vec2(gMacro.r * 0.28, -gMacro.a * 0.24), seed * 1.3 + r * 0.30), 0.15);

  vec2 qw = rot2((gMacro.r - 0.5) * 2.55 + (gFine.a - 0.5) * 0.95) * qn;
  float arm2 = 0.5 + 0.5 * (qw.x * qw.x - qw.y * qw.y);
  float arm3 = 0.5 + 0.5 * (qw.x * (qw.x * qw.x - 3.0 * qw.y * qw.y));
  float arms = smoothstep(0.30, 0.94, mix(arm2, arm2 * 0.62 + arm3 * 0.38, 0.46));

  // Unresolved stellar speckle & tiny warm rose-amber H-II star-forming knots embedded along arm ridges
  float speckle = mix(0.42, 1.50, gFine.b) * mix(0.55, 1.38, gFine.g);
  float hiiKnot = smoothstep(0.66, 0.90, gFine.b * (0.55 + 0.68 * arms)) * smoothstep(0.14, 0.44, r) * env;

  float expDisk = exp(-r * 2.85) * env;
  float spiralEmit = expDisk * smoothstep(0.05, 0.28, r) * mix(0.28, 1.28, arms) * speckle * (1.0 - edgeOn * 0.45);
  float edgeHalo = edgeOn * exp(-pow(p.y / 0.064, 2.0)) * exp(-abs(p.x) * 2.25) * env * 0.78;

  // Dark silhouetted dust lanes: inner spiral concave edge + crisp equatorial spindle dust belt
  float dustBelt = exp(-pow(p.y / (0.036 + 0.024 * r), 2.0)) * smoothstep(0.04, 0.22, abs(p.x)) * smoothstep(1.08, 0.36, abs(p.x));
  float spiralDust = smoothstep(0.40, 0.82, (1.0 - arm2) * (0.58 + 0.78 * (1.0 - gFine.a))) * smoothstep(0.14, 0.50, r) * env;
  float dustTau = mix(spiralDust * 1.28, dustBelt * 2.45 * (0.65 + 0.55 * gFine.a), edgeOn);
  float ext = exp(-dustTau);

  vec3 hiiCol = mix(vec3(1.00, 0.56, 0.46), uDiskMid, 0.38);
  vec3 diskTint = mix(armCol, coreCol, exp(-r * 2.4) * 0.66);
  vec3 col = coreCol * bulge + diskTint * (spiralEmit + edgeHalo) + hiiCol * hiiKnot * 0.66;
  return col * ext * intensity;
}

// Deep-field micro-galaxy cluster (7 tiny distant ellipticals & tilted spirals that shear into miniature Einstein arcs!)
vec3 evalGalaxyCluster(vec3 rd, vec3 ctr, vec3 warmCol, vec3 coolCol) {
  if (dot(rd, ctr) < 0.945) return vec3(0.0);

  vec3 refUp = abs(ctr.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tU = normalize(cross(refUp, ctr));
  vec3 tV = cross(ctr, tU);
  vec2 uv = vec2(dot(rd, tU), dot(rd, tV));

  vec3 sum = vec3(0.0);
  int nGal = 7;
  for (int i = 0; i < 7; i++) {
    if (i >= nGal) break;
    float fi = float(i);
    vec2 ofs = (vec2(hash12(vec2(fi, 13.7)), hash12(vec2(fi, 41.3))) - 0.5) * 0.22;
    vec2 d = uv - ofs;
    float ang = hash12(vec2(fi, 73.1)) * PI;
    float radG = mix(0.014, 0.032, hash12(vec2(fi, 29.9)));
    float tilt = mix(0.24, 0.72, hash12(vec2(fi, 61.7)));
    vec2 lp = rot2(ang) * (d / radG);
    vec2 q = vec2(lp.x, lp.y / tilt);
    float r = length(q);
    if (r < 1.25) {
      float env = smoothstep(1.22, 0.20, r);
      float sers = exp(-3.4 * pow(r + 0.02, 0.58)) * env;
      float nuc = exp(-r * r * 140.0) * 0.85;
      float isBlue = step(0.48, hash12(vec2(fi, 97.3)));
      float dust = isBlue > 0.5 ? (1.0 - 0.45 * exp(-pow(lp.y / 0.09, 2.0)) * smoothstep(0.15, 0.5, abs(lp.x))) : 1.0;
      vec3 gCol = mix(warmCol, mix(coolCol, warmCol, exp(-r * 2.5) * 0.65), isBlue);
      sum += gCol * (sers * 0.72 + nuc) * dust * mix(0.32, 0.58, hash12(vec2(fi, 5.3)));
    }
  }
  return sum;
}

// Localized emission nebula nursery powered by uTurb3D: velvety fractal gas, dark dust pillars & pinpoint OB stars
vec3 evalNebulaNursery(vec3 rd, vec3 ctr, float angRadius, vec3 warmCol, vec3 coolCol, float dens) {
  if (dot(rd, ctr) < cos(angRadius * 1.42)) return vec3(0.0);

  vec3 refUp = abs(ctr.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tU = normalize(cross(refUp, ctr));
  vec3 tV = cross(ctr, tU);
  vec2 p = rot2(0.48) * (vec2(dot(rd, tU), dot(rd, tV)) / max(0.001, angRadius));
  vec2 pe = vec2(p.x * 0.78, p.y * 1.24);
  float r = length(pe);
  if (r > 1.32) return vec3(0.0);

  vec4 t1 = textureLod(uTurb3D, vec3(p * 0.24 + vec2(0.18, -0.31), 0.22), 0.5);
  vec4 t2 = textureLod(uTurb3D, vec3(p * 0.52 + vec2(-0.42, 0.27) + t1.rg * 0.16, 0.64), 0.25);
  float rWarp = r + (t1.r - 0.5) * 0.84 + (t2.r - 0.5) * 0.30;
  float mask = smoothstep(1.06, 0.20, rWarp) * smoothstep(1.30, 0.72, r);
  if (mask <= 0.001) return vec3(0.0);

  float gas = smoothstep(0.24, 0.84, t1.r * 0.52 + t2.r * 0.34 + t2.g * 0.22);

  // Soft silhouetted dark molecular dust pillars carved against ionized gas
  vec2 pilP = rot2(-0.42) * p;
  float pilField = textureLod(uTurb3D, vec3(pilP.x * 0.42 + t1.r * 0.14, pilP.y * 0.22, 0.48), 0.35).a;
  float pillarMask = smoothstep(0.48, 0.78, pilField) * smoothstep(-0.82, 0.25, pilP.y) * smoothstep(0.72, 0.10, pilP.y) * smoothstep(0.68, 0.14, abs(pilP.x + 0.12));

  vec3 cloudCol = mix(coolCol, warmCol, smoothstep(0.22, 0.82, t2.a));
  vec3 col = cloudCol * (gas * 0.38 + pow(gas, 2.2) * 0.24) * mask;
  col *= (1.0 - 0.84 * pillarMask);

  // Crisp embedded young OB star knots
  int nOb = 8;
  for (int i = 0; i < 8; i++) {
    if (i >= nOb) break;
    float fi = float(i);
    vec2 sp = (vec2(hash12(vec2(fi, 11.7)), hash12(vec2(fi, 29.3))) - 0.5) * 0.86;
    float d = length(p - sp);
    if (d < 0.024) {
      float core = exp(-d * d * 20000.0) * smoothstep(0.023, 0.007, d);
      col += mix(vec3(0.78, 0.92, 1.00), vec3(1.00, 0.95, 0.88), hash12(vec2(fi, 43.1))) * core * (1.0 - 0.78 * pillarMask) * 0.88;
    }
  }
  return col * dens;
}

// Sparkling spherical globular star cluster: Sersic golden core + uTurb3D resolved star grain + 20 bright pinpoint stars
vec3 evalGlobularCluster(vec3 rd, vec3 ctr, float angRadius, vec3 tintCore, vec3 tintRim) {
  if (dot(rd, ctr) < cos(angRadius * 1.45)) return vec3(0.0);

  vec3 refUp = abs(ctr.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tU = normalize(cross(refUp, ctr));
  vec3 tV = cross(ctr, tU);
  vec2 p = vec2(dot(rd, tU), dot(rd, tV)) / max(0.001, angRadius);
  float r = length(p);
  float env = smoothstep(1.14, 0.12, r);
  if (env <= 0.001) return vec3(0.0);

  // Silky unresolved golden core + fine unresolved stellar speckle grain from uTurb3D
  float grain = textureLod(uTurb3D, vec3(p * 1.85, 0.37), 0.1).b;
  float speckle = smoothstep(0.54, 0.90, grain) * exp(-r * r * 5.2) * env;
  float coreGlow = (exp(-r * r * 42.0) * 0.78 + exp(-r * r * 7.2) * 0.14) * env * env;
  vec3 col = mix(tintRim, tintCore, smoothstep(0.55, 0.06, r)) * (coreGlow + speckle * 0.58);

  const float GOLDEN = 2.39996323;
  int nStars = 20;
  for (int i = 0; i < 20; i++) {
    if (i >= nStars) break;
    float fi = float(i);
    float u = hash12(vec2(fi, 7.13));
    float radS = 0.04 + 0.90 * pow(u, 2.05);
    float ang = fi * GOLDEN + u * 0.42;
    vec2 sp = vec2(cos(ang), sin(ang)) * radS;
    float d = length(p - sp);
    if (d < 0.042) {
      float mag = 0.52 + 1.50 * pow(hash12(vec2(fi, 53.9)), 1.9);
      float spark = exp(-d * d * 10500.0) * smoothstep(0.040, 0.011, d);
      float temp = hash12(vec2(fi, 91.7));
      vec3 sCol = mix(tintCore, mix(vec3(1.0, 0.96, 0.90), tintRim, 0.55), temp);
      col += sCol * spark * mag * 0.92 * env;
    }
  }
  return col;
}

// Einstein-lensed deep cosmic backdrop powered 100% by uTurb3D (fast boot + deep-field observatory realism)
vec3 shadeBackdrop(vec3 rd, float lensMag, float pxAng) {
  vec3 col = uVoidCol * 0.22;
  if (uStarsOn < 0.5) return col;

  // Sculpted diagonal galactic plane with varied longitudinal density & dark molecular dust rifts
  vec3 galN = normalize(vec3(0.38, 0.78, -0.49));
  vec3 galU = normalize(cross(vec3(0.0, 1.0, 0.0), galN));
  vec3 galV = cross(galN, galU);

  float lat = dot(rd, galN);
  float lonX = dot(rd, galU);
  float lonZ = dot(rd, galV);
  vec3 galP = vec3(lonX, lat * 2.2, lonZ);

  float bandCore = exp(-pow(lat * 6.2, 2.0));
  float bandWide = exp(-pow(lat * 2.9, 2.0));

  vec4 gA = textureLod(uTurb3D, galP * 0.28 + vec3(0.17, -0.09, 0.23), 0.55);
  vec4 gB = textureLod(uTurb3D, galP * 0.62 + vec3(-0.34, 0.21, -0.12) + gA.r * 0.14, 0.30);
  float lonVar = mix(0.36, 1.24, smoothstep(0.22, 0.80, textureLod(uTurb3D, vec3(lonX, 0.0, lonZ) * 0.22 + vec3(0.41, 0.0, -0.23), 0.9).r));

  float dustRift = smoothstep(0.38, 0.72, gB.a) * exp(-pow((lat - (gA.r - 0.5) * 0.08) * 14.5, 2.0));

  float knots = smoothstep(0.28, 0.82, gA.r * 0.56 + gB.r * 0.34 + gB.g * 0.18);
  vec3 nebTint = mix(uNebulaB, uNebulaA, smoothstep(0.26, 0.78, gB.r));
  vec3 coreGlow = mix(uNebulaA, uDiskMid * 0.40 + uNebulaA, 0.35);

  vec3 nebCol = nebTint * bandWide * knots * 0.40
              + coreGlow * bandCore * pow(knots, 1.45) * 0.58;
  nebCol *= lonVar * (1.0 - 0.82 * dustRift);
  col += nebCol * uNebulaDens;

  // Toggleable deep-space celestial landmarks positioned across distinct 360-deg sky quadrants
  // (Hero Preset 01 & Edge-On Preset 02 stay pure and unclipped; Preset 04 frames the grand Einstein-lensed spiral!)
  if (uCosmosOn > 0.5) {
    vec3 galCoreWarm = mix(vec3(1.00, 0.80, 0.56), uDiskHot, 0.26);
    vec3 galArmCool  = mix(uLandmarkTint, uDopplerHi, 0.36);

    // 1) Distant Sersic spiral galaxy positioned directly behind Preset 04 (azim -1.18) -> star-studded Einstein arcs!
    col += evalDeepFieldGalaxy(
      rd, normalize(vec3(0.935, -0.075, -0.346)), 0.088, 0.40, 0.56,
      4.3, 0.0, galCoreWarm, mix(galArmCool, galCoreWarm, 0.34), 0.70 * mix(0.85, 1.25, clamp(lensMag - 0.7, 0.0, 1.0)), 0.17
    );

    // 2) Distant edge-on lenticular spindle w/ razor dark dust belt (~120 deg quadrant)
    col += evalDeepFieldGalaxy(
      rd, normalize(vec3(-0.86, 0.16, 0.48)), 0.082, 0.18, -0.36,
      2.6, 1.0, mix(vec3(1.00, 0.88, 0.70), uDiskHot, 0.24), mix(uNebulaA * 2.6, uDiskMid * 0.58, 0.50), 0.74, 0.53
    );

    // 3) Deep-field 7-galaxy distant cluster (~225 deg quadrant -> authentic miniature multi-galaxy Einstein arcs!)
    col += evalGalaxyCluster(
      rd, normalize(vec3(0.54, 0.15, 0.83)),
      galCoreWarm, mix(galArmCool, vec3(0.70, 0.84, 1.00), 0.45)
    ) * mix(0.85, 1.45, clamp(lensMag - 0.8, 0.0, 1.0));

    // 4) Soft velvety emission nebula nursery with dark dust pillars & embedded young OB stars (upper-left Preset 01/07)
    vec3 nursWarm = mix(uNebulaA * 2.9, uDiskMid * 0.50, 0.44);
    vec3 nursCool = mix(uNebulaB * 3.1, uLandmarkTint * 0.36, 0.40);
    col += evalNebulaNursery(
      rd, normalize(vec3(-0.62, 0.24, -0.75)), 0.24, nursWarm, nursCool, 0.40 + 0.50 * uNebulaDens
    );

    // 5) Sparkling spherical globular star cluster (~265 deg opposing quadrant)
    col += evalGlobularCluster(
      rd, normalize(vec3(0.94, 0.22, 0.26)), 0.084,
      mix(vec3(1.00, 0.90, 0.74), uDiskHot, 0.22),
      mix(uLandmarkTint, uDopplerHi, 0.28)
    );
  }

  // Gravitational magnification gently brightens stars crossing near the Einstein ring while keeping them crisp pinpoints
  float starMag = mix(1.0, lensMag, 0.48);
  float bandStarBoost = 1.0 + bandCore * (0.85 + 0.55 * lonVar) * uNebulaDens;
  col += sampleStarLayer(rd, 78.0,  0.042, 0.022, 0.048, 2.25, true,  pxAng) * 1.06 * starMag;
  col += sampleStarLayer(rd, 150.0, 0.068, 0.024, 0.052, 1.45, false, pxAng) * 0.90 * bandStarBoost * starMag;
  col += sampleStarLayer(rd, 280.0, 0.075, 0.028, 0.058, 0.85, false, pxAng) * 0.50 * bandStarBoost * starMag;
  return col;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rdWorld = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));
  vec3 roWorld = uCamPos;

  // Transform ray into disk-local frame (disk midplane is y = 0, BH at origin)
  vec3 pCamLocal = uDiskMat * roWorld;
  vec3 p = pCamLocal;
  vec3 v = uDiskMat * rdWorld;

  float rs = mix(0.62, 1.32, clamp((uGravity - 0.4) / 1.2, 0.0, 1.0));
  float spin = clamp(uSpin, 0.0, 0.96);
  // Kerr outer event horizon r_+ shrinks smoothly with spin a*; prograde ISCO contracts inward
  float rHoriz = rs * mix(1.02, 0.74, spin * 0.68);
  float rInner = max(rHoriz * 1.55, mix(2.72, 1.98, spin * 0.80) * rs);
  float rOuter = 27.5 * clamp(uDiskScale, 0.65, 1.50);
  float escapeR = max(74.0, max(length(pCamLocal) + 20.0, rOuter * 2.15));

  vec3 initialDir = normalize(v);
  float camHorizLen = length(pCamLocal.xz);
  vec2 camDirXZ = pCamLocal.xz / max(0.001, camHorizLen);
  float horizCam = smoothstep(1.5, 5.0, camHorizLen);

  // Exact conserved specific angular momentum h = |p x v| (impact parameter b)
  vec3 Lvec = cross(p, v);
  float h2 = dot(Lvec, Lvec);
  float bImpact = sqrt(h2);
  float bCrit = 2.5980762 * rs;

  // Kerr frame-dragging spin-orbit coupling:
  // Prograde rays (Lvec.y > 0, bright Doppler side) skim closer -> authentic subtle D-shaped shadow flattening;
  // Polar views (Lvec.y = 0) stay perfectly circular, matching exact Kerr general relativity!
  float spinSign = Lvec.y / max(0.001, bImpact);
  float cSpin = 0.28 * spin * rs * spinSign;
  float bEff = max(0.25 * rs, bImpact - cSpin);
  float hEff2 = bEff * bEff;

  // Gravitational-wave quadrupole strain perturbation (L event)
  float waveActive = uWaveAge < 6.4 ? (smoothstep(0.0, 0.14, uWaveAge) * exp(-uWaveAge * 0.52)) : 0.0;
  float waveFrontR = 1.8 + uWaveAge * 5.4;
  float screenAng = atan(ndc.y, ndc.x);
  float quadHarm = cos(2.0 * screenAng - uWaveAge * 2.8);
  float waveBand = waveActive > 0.001
    ? exp(-pow((bImpact - waveFrontR) / (1.35 + uWaveAge * 0.28), 2.0)) * waveActive
    : 0.0;
  float waveOsc = waveBand * sin((bImpact - waveFrontR) * 3.4 - uWaveAge * 5.0);

  // Modulate effective lensing slightly during wave passage (ripples Einstein ring & lensed arches!)
  float gravMod = 1.0 + waveOsc * 0.18 * (0.65 + 0.35 * quadHarm);
  float kGrav = -1.5 * rs * gravMod * hEff2;

  // Exact analytical Kerr critical curve root of b^3 - b0 * (b - cSpin)^2 = 0 (2 Newton steps -> <1e-4 err)
  float b0 = bCrit * sqrt(max(0.5, gravMod));
  float bCritSpin = max(1.10 * rs, b0 - 1.85 * cSpin);
  for (int k = 0; k < 2; k++) {
    float bm = bCritSpin - cSpin;
    float fC = bCritSpin * bCritSpin * bCritSpin - b0 * bm * bm;
    float dfC = 3.0 * bCritSpin * bCritSpin - 2.0 * b0 * bm;
    bCritSpin -= fC / max(0.1, dfC);
  }

  // Gentle IGN phase jitter (analytical erf slab needs minimal jitter -> zero close-up stipple!)
  float jitter0 = ign(gl_FragCoord.xy + fract(uTime * 1.37) * 29.0);

  vec3 accumCol = vec3(0.0);
  float trans = 1.0;
  float depthNum = 0.0;
  float depthDen = 0.0;
  float travel = 0.0;
  bool captured = false;
  bool passedPeriapsis = false;
  float transAtPeriapsis = 1.0;
  vec3 periPos = p;
  vec3 periVel = v;

  float r2 = dot(p, p);
  float r = sqrt(r2);
  vec3 acc = (kGrav / (r2 * r2 * r)) * p;

  int steps = uMaxSteps;
  for (int i = 0; i < 128; i++) {
    if (i >= steps) break;

    // Smooth adaptive outer stepping: tight near photon sphere (r^-5 gravity), wider in vast outer field
    float vLen = length(v);
    float outerSteep = smoothstep(10.0, 28.0, r);
    float dtMul = mix(0.076, 0.118, outerSteep);
    float dtCap = mix(0.72, 3.25, outerSteep);
    float dtBase = clamp((dtMul * r) / max(1.0, vLen), 0.020, dtCap);
    if (uDiskOn > 0.5 && abs(p.y) < mix(0.82, 1.65, smoothstep(10.0, rOuter, r)) && r < rOuter + 1.5) {
      float slabCap = mix(0.28, 0.90, smoothstep(11.5, rOuter, r));
      dtBase = min(dtBase, slabCap / max(1.0, vLen));
    }
    float dt = (i == 0) ? dtBase * (0.72 + 0.28 * jitter0) : dtBase;

    vec3 pPrev = p;
    vec3 vPrev = v;
    float rPrev = r;
    vec3 vHalf = v + 0.5 * acc * dt;
    p = p + vHalf * dt;

    float r2Next = dot(p, p);
    float rNext = sqrt(r2Next);
    float segLen = length(p - pPrev);

    if (rNext < rHoriz) {
      captured = true;
      break;
    }

    vec3 accNext = (kGrav / (r2Next * r2Next * rNext)) * p;
    v = vHalf + 0.5 * accNext * dt;
    acc = accNext;

    if (!passedPeriapsis && dot(pPrev, vPrev) <= 0.0 && dot(p, v) > 0.0) {
      passedPeriapsis = true;
      transAtPeriapsis = trans;
      periPos = p;
      periVel = v;
    }

    // Crisp foreground/halo orbital micro-debris crossing shells (single unified call -> lean HLSL compile!)
    if (uDebrisOn > 0.5 && trans > 0.04) {
      float rDeb = 0.0, dSeed = 1.0, dSpin = 0.52, dGain = 1.0;
      if ((rPrev - 7.4) * (rNext - 7.4) <= 0.0) {
        rDeb = 7.4;
      } else if ((rPrev - 11.6) * (rNext - 11.6) <= 0.0) {
        rDeb = 11.6; dSeed = 2.0; dSpin = 0.28; dGain = 0.78;
      }
      if (rDeb > 0.0) {
        float fS = clamp((rDeb - rPrev) / ((rNext - rPrev) + (rNext >= rPrev ? 1e-5 : -1e-5)), 0.0, 1.0);
        accumCol += trans * evalDebrisShell(mix(pPrev, p, fS), pCamLocal, rDeb, dSeed, dSpin) * dGain;
      }
    }

    // Volumetric analytical Gaussian slab integration (extends smoothly across ISCO plunge gap + inner corona)
    if (uDiskOn > 0.5 && min(pPrev.y, p.y) < 1.95 && max(pPrev.y, p.y) > -1.95) {
      float fMid;
      if (pPrev.y * p.y <= 0.0) {
        fMid = clamp(abs(pPrev.y) / max(1e-5, abs(pPrev.y - p.y)), 0.0, 1.0);
      } else {
        fMid = abs(pPrev.y) < abs(p.y) ? 0.30 : 0.70;
      }
      vec3 pMid = mix(pPrev, p, fMid);
      float rad = length(pMid.xz);

      if (rad > rHoriz * 1.03 && rad < rOuter) {
        float uRad = clamp((rad - rInner) / max(0.01, rOuter - rInner), 0.0, 1.0);
        float H = mix(0.062, 0.38, pow(uRad, 1.72));
        float gPath = gaussianSlabPath(pPrev.y, p.y, segLen, H);
        // Smooth near-lens clearance fade prevents smog washout if camera enters outer disk at 1.5x scale
        float camClear = smoothstep(0.9, 4.4, length(pMid - pCamLocal));
        gPath *= camClear;

        if (gPath > 1e-4) {
          vec3 rayDirLocal = normalize(vHalf);
          float rayBend = clamp(1.0 - dot(rayDirLocal, initialDir), 0.0, 2.0);
          float sigmaExt;
          vec3 srcCol;
          evalDiskMedia(pMid, rayDirLocal, rad, rs, rHoriz, rInner, rOuter, rayBend, camDirXZ, horizCam, trans, sigmaExt, srcCol);

          float tau = sigmaExt * gPath;
          float stepAlpha = 1.0 - exp(-tau);
          if (stepAlpha > 1e-4) {
            accumCol += trans * srcCol * stepAlpha;
            float wD = trans * stepAlpha;
            depthNum += (travel + segLen * fMid) * wD;
            depthDen += wD;
            trans *= (1.0 - stepAlpha);
            if (trans < 0.008) break;
          }
        }

        // Whisper-subtle optically thin inner magnetospheric Compton corona (zero shadow/star fogging)
        if (rad < rInner * 3.1 && abs(pMid.y) < 1.55) {
          float corRad = exp(-pow((rad - rInner * 1.15) / (rInner * 1.15), 2.0));
          float corVert = exp(-pow(pMid.y / mix(0.42, 0.72, uRad), 2.0));
          float corWisp = 0.55 + 0.45 * textureLod(uTurb3D, pMid * 0.09 + vec3(0.0, uDiskPhase * 0.02, 0.0), 1.0).r;
          vec3 corCol = mix(uDiskMid, uDopplerHi, 0.28 + 0.20 * spin);
          accumCol += trans * corCol * (corRad * corVert * corWisp * segLen * camClear * 0.015 * uDiskBright);
        }
      }
    }

    travel += segLen;
    r = rNext;
    r2 = r2Next;
    if (r > escapeR && dot(p, v) > 0.0) break;
  }

  float hitDepth = uFarDepth;
  if (depthDen > 0.08) {
    hitDepth = depthNum / depthDen;
  } else if (captured) {
    hitDepth = max(1.0, length(roWorld) - 1.5 * rs);
  }

  // Dual-order relativistic photon sub-rings (razor n=2 critical curve + turbulent Doppler n=1 demagnified ring)
  float db = (bImpact - bCritSpin) / rs;
  float pxDb = max(0.013, fwidth(db) * 1.10);
  if (!captured && uDiskOn > 0.5 && db > -pxDb && db < 0.36) {
    // n=2 razor exponential critical curve hugging exact Kerr shadow boundary
    float ringN2 = exp(-pow(max(0.0, db) / max(0.017, pxDb * 1.05), 1.95)) * smoothstep(-pxDb * 0.55, pxDb * 0.40, db);

    // n=1 slightly offset demagnified turbulent sub-ring carrying live MHD swirl modulation
    vec3 pRingUV = vec3(rot2(-uDiskPhase * 0.95) * periPos.xz * 0.16, periPos.y * 0.22);
    float ringTurb = 0.62 + 0.72 * textureLod(uTurb3D, pRingUV, 0.4).g;
    float ringN1 = exp(-pow(max(0.0, db - 0.022) / 0.072, 1.55)) * smoothstep(0.004, 0.032, db) * 0.24 * ringTurb;

    float phDoppler = 1.0;
    vec3 phCol = mix(uDiskMid, uDiskHot, 0.76);
    if (uDopplerOn > 0.5) {
      vec3 tanP = normalize(vec3(-periPos.z, 0.0, periPos.x) + vec3(1e-5, 0.0, 0.0));
      float side = dot(tanP, -normalize(periVel));
      phDoppler = mix(0.56, 1.65 + 0.22 * spin, side * 0.5 + 0.5);
      phCol = mix(uDopplerLo, mix(uDiskHot, uDopplerHi, 0.48), smoothstep(-0.6, 0.7, side));
    }

    float evSurge = 1.0;
    if (uFlareAge < 5.0) {
      evSurge += smoothstep(0.0, 0.16, uFlareAge) * exp(-uFlareAge * 0.85) * 1.35;
    }
    if (waveActive > 0.01) {
      evSurge += waveActive * exp(-uWaveAge * 1.6) * (0.45 + 0.35 * quadHarm);
    }

    // Strict physical occlusion behind optically thick foreground disk plasma
    float occl = passedPeriapsis ? pow(transAtPeriapsis, 1.68) : trans;
    accumCol += occl * phCol * (ringN2 * 1.42 + ringN1) * phDoppler * evSurge * uDiskBright;
  }

  // Compute escaped sky direction unconditionally for valid 2x2 Jacobian lensing magnification derivatives
  vec3 rdExit = normalize(transpose(uDiskMat) * v);
  if (abs(waveOsc) > 0.001) {
    vec3 radAxis = normalize(cross(rdExit, uCamMat[2]) + vec3(1e-5));
    rdExit = normalize(rdExit + radAxis * (waveOsc * 0.068 * (0.5 + 0.5 * quadHarm)));
  }
  vec3 dExitX = dFdx(rdExit), dExitY = dFdy(rdExit);
  vec3 dInitX = dFdx(rdWorld), dInitY = dFdy(rdWorld);
  float pxAngExit = max(1e-5, sqrt(0.5 * (dot(dExitX, dExitX) + dot(dExitY, dExitY))));
  float pxAngInit = max(1e-5, sqrt(0.5 * (dot(dInitX, dInitX) + dot(dInitY, dInitY))));
  float lensMag = clamp(pow(pxAngInit / pxAngExit, 0.52), 0.72, 2.15);

  if (!captured && trans > 0.008) {
    accumCol += trans * shadeBackdrop(rdExit, lensMag, pxAngExit);
  }

  // Razor-delicate dual-harmonic optical spacetime caustic shimmer along expanding L wavefront
  if (waveBand > 0.005) {
    float rippleLead = exp(-pow((bImpact - waveFrontR) / 0.14, 2.0));
    float rippleEcho = exp(-pow((bImpact - (waveFrontR - 0.85)) / 0.18, 2.0)) * 0.38;
    float rippleHarm = 0.28 + 0.72 * (0.5 + 0.5 * cos(2.0 * screenAng - uWaveAge * 2.8));
    vec3 waveCol = mix(uDopplerHi, uDiskHot, 0.25);
    accumCol += waveCol * (rippleLead + rippleEcho) * rippleHarm * waveActive * (captured ? 0.025 : 0.115);
  }

  fragColor = vec4(max(vec3(0.0), accumCol), 1.0);
  float outD = uIsLDR > 0.5 ? clamp(hitDepth / uFarDepth, 0.0, 1.0) : hitDepth;
  fragDepth = vec4(outD, 0.0, 0.0, 1.0);
}`
});
