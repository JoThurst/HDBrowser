/* Reusable GLSL ES 3.00 fullscreen quad & filmic post-processing passes.
 * World-agnostic: zero hardcoded city/rain/flyby/palette constants.
 */
const HD_QUAD_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/* Optional half-res contact AO (GTAO) for deferred worlds outputting (depth, matId) + normal */
const HD_SSAO_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uGBuf0;   // .x = linear hit distance, .y = material id (0 = sky)
uniform sampler2D uGBuf1;   // .xyz = world-space normal
uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform float uMaxDist;     // e.g. 110.0
uniform float uWorldRadius; // e.g. 1.65
uniform float uStrength;    // e.g. 0.24

float ignAO(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec4 g0 = texture(uGBuf0, vUv);
  float tC = g0.x;
  int matC = int(g0.y + 0.5);
  if (matC == 0 || tC > uMaxDist) { fragColor = vec4(1.0); return; }

  vec3 nC = normalize(texture(uGBuf1, vUv).xyz + 1e-5);
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndcC = vUv * 2.0 - 1.0; ndcC.x *= aspect;
  vec3 rdC = normalize(uCamMat * vec3(ndcC * uTanHalfFov, 1.0));
  vec3 pC = uCamPos + rdC * tC;

  float pxRad = clamp((uWorldRadius / max(1.2, tC * uTanHalfFov * 2.0)) * uRes.y * 0.5, 2.5, 26.0);
  vec2 texStep = (pxRad / uRes);
  float rot = ignAO(gl_FragCoord.xy) * 6.2831853;
  float ca = cos(rot), sa = sin(rot);
  mat2 R = mat2(ca, -sa, sa, ca);

  float occ = 0.0;
  float rangeMax = uWorldRadius * 1.7;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853981;
    float r = (i < 4) ? 0.52 : 1.0;
    vec2 suv = clamp(vUv + (R * vec2(cos(a), sin(a))) * r * texStep, vec2(0.001), vec2(0.999));
    vec4 gs = texture(uGBuf0, suv);
    if (int(gs.y + 0.5) == 0) continue;
    vec2 ndcS = suv * 2.0 - 1.0; ndcS.x *= aspect;
    vec3 rdS = normalize(uCamMat * vec3(ndcS * uTanHalfFov, 1.0));
    vec3 diff = (uCamPos + rdS * gs.x) - pC;
    float dist = length(diff);
    if (dist < 0.06 || dist > rangeMax) continue;
    float ndl = max(0.0, dot(nC, diff / dist) - 0.14);
    float falloff = smoothstep(rangeMax, rangeMax * 0.125, dist);
    occ += ndl * falloff;
  }
  float ao = clamp(1.0 - (occ * uStrength) * smoothstep(uMaxDist, uMaxDist * 0.38, tC), 0.22, 1.0);
  fragColor = vec4(ao, ao, ao, 1.0);
}`;

const HD_SSAO_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrcAO;
uniform sampler2D uGBuf0;
uniform vec2 uTexelAO;

void main() {
  float cDepth = texture(uGBuf0, vUv).x;
  float sum = 0.0, wSum = 0.0;
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec2 suv = clamp(vUv + vec2(float(x), float(y)) * uTexelAO, vec2(0.001), vec2(0.999));
      float d = texture(uGBuf0, suv).x;
      float wD = exp(-abs(d - cDepth) * 0.9);
      float wS = exp(-float(x * x + y * y) * 0.22);
      float w = wD * wS;
      sum += texture(uSrcAO, suv).r * w;
      wSum += w;
    }
  }
  float ao = sum / max(1e-4, wSum);
  fragColor = vec4(ao, ao, ao, 1.0);
}`;

/* Reprojected YCoCg variance-clamped TAA (Karis HDR-compressed) */
const HD_TEMPORAL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uCurr;
uniform sampler2D uPrev;
uniform sampler2D uDepthTex;
uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamMat;
uniform float uTanHalfFov;
uniform vec2  uJitter;
uniform vec3  uPrevCamPos;
uniform mat3  uPrevCamMat;
uniform float uPrevTanHalfFov;
uniform float uFarDepth;
uniform float uDepthScale;
uniform float uBlend;
uniform float uReset;
uniform float uOpticsOn;
uniform float uWrapZ; // 0.0 = no wrap; > 0 = periodic world Z wrap length

vec3 toYCoCg(vec3 c) {
  float Y  =  0.25 * c.r + 0.50 * c.g + 0.25 * c.b;
  float Co =  0.50 * c.r              - 0.50 * c.b;
  float Cg = -0.25 * c.r + 0.50 * c.g - 0.25 * c.b;
  return vec3(Y, Co, Cg);
}
vec3 fromYCoCg(vec3 ycc) {
  float r = ycc.x + ycc.y - ycc.z;
  float g = ycc.x         + ycc.z;
  float b = ycc.x - ycc.y - ycc.z;
  return max(vec3(0.0), vec3(r, g, b));
}
vec3 tonemapK(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  return c / (1.0 + l * 0.5);
}
vec3 invTonemapK(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  return c / max(0.04, 1.0 - l * 0.5);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uCurr, px, 0).rgb;
  if (uReset > 0.5) {
    fragColor = vec4(c, 1.0);
    return;
  }
  if (uOpticsOn < 0.5) {
    if (uBlend <= 0.001) { fragColor = vec4(c, 1.0); return; }
    vec3 pRaw = texture(uPrev, vUv).rgb;
    fragColor = vec4(mix(c, pRaw, uBlend), 1.0);
    return;
  }

  float rawDepth = texelFetch(uDepthTex, px, 0).x;
  float depth = rawDepth * uDepthScale;
  bool isSky = depth >= uFarDepth * 0.96;

  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));

  vec3 camDelta = uCamPos - uPrevCamPos;
  if (uWrapZ > 0.0) {
    if (camDelta.z >  uWrapZ * 0.5) camDelta.z -= uWrapZ;
    if (camDelta.z < -uWrapZ * 0.5) camDelta.z += uWrapZ;
  }
  vec3 relPrev = isSky ? rd : (camDelta + rd * min(depth, uFarDepth));
  vec3 vPrev = transpose(uPrevCamMat) * relPrev;
  if (vPrev.z <= 0.05) {
    fragColor = vec4(c, 1.0);
    return;
  }
  vec2 prevNdc = (vPrev.xy / vPrev.z) / max(0.05, uPrevTanHalfFov);
  prevNdc.x /= aspect;
  vec2 prevUv = prevNdc * 0.5 + 0.5;
  if (prevUv.x < 0.002 || prevUv.x > 0.998 || prevUv.y < 0.002 || prevUv.y > 0.998) {
    fragColor = vec4(c, 1.0);
    return;
  }

  ivec2 maxPx = ivec2(uRes) - 1;
  vec3 m1 = vec3(0.0), m2 = vec3(0.0);
  for (int oy = -1; oy <= 1; oy++) {
    for (int ox = -1; ox <= 1; ox++) {
      vec3 s = texelFetch(uCurr, clamp(px + ivec2(ox, oy), ivec2(0), maxPx), 0).rgb;
      vec3 ycc = toYCoCg(tonemapK(s));
      m1 += ycc;
      m2 += ycc * ycc;
    }
  }
  vec3 mean = m1 * (1.0 / 9.0);
  vec3 stdD = sqrt(max(vec3(0.0), m2 * (1.0 / 9.0) - mean * mean));
  vec3 bMin = mean - stdD * 1.25;
  vec3 bMax = mean + stdD * 1.25;

  vec3 prevRGB = texture(uPrev, prevUv).rgb;
  vec3 prevYCC = clamp(toYCoCg(tonemapK(prevRGB)), bMin, bMax);
  vec3 clampedPrev = invTonemapK(fromYCoCg(prevYCC));

  float histW = clamp(max(uBlend * 2.2, 0.72) * (isSky ? 0.85 : 1.0), 0.0, 0.86);
  fragColor = vec4(mix(c, clampedPrev, histW), 1.0);
}`;

/* Auto-focus DOF with configurable oval anamorphic squeeze (squeezeX=1.0 for spherical) */
const HD_DOF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrc;
uniform sampler2D uDepthTex;
uniform vec2  uRes;
uniform float uFocusDist;
uniform float uDofStrength;
uniform float uPresetDofScale;
uniform float uDepthScale;
uniform float uSqueezeX; // 0.54 = Panavision oval, 1.0 = spherical

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec3 c0 = texelFetch(uSrc, px, 0).rgb;
  float eff = uDofStrength * uPresetDofScale;
  if (eff < 0.01) {
    fragColor = vec4(c0, 1.0);
    return;
  }
  float d0 = texelFetch(uDepthTex, px, 0).x * uDepthScale;
  float coc0 = clamp(abs(d0 - uFocusDist) / max(4.0, d0 * 0.90 + uFocusDist * 0.45), 0.0, 1.0) * eff;
  float radius = min(4.8, coc0 * 4.2);
  if (radius < 0.25) {
    fragColor = vec4(c0, 1.0);
    return;
  }
  vec2 texel = 1.0 / max(vec2(1.0), uRes);
  vec2 shape = vec2(uSqueezeX, 1.0) * texel * radius;
  vec3 acc = c0;
  float wSum = 1.0;
  const float GOLDEN = 2.39996323;
  for (int i = 0; i < 12; i++) {
    float fi = float(i) + 0.5;
    float r = sqrt(fi / 12.0);
    float ang = fi * GOLDEN;
    vec2 off = vec2(cos(ang), sin(ang)) * r * shape;
    vec2 sUv = clamp(vUv + off, vec2(0.001), vec2(0.999));
    ivec2 sp = clamp(ivec2(sUv * uRes), ivec2(0), ivec2(uRes) - 1);
    vec3 sc = texelFetch(uSrc, sp, 0).rgb;
    float sd = texelFetch(uDepthTex, sp, 0).x * uDepthScale;
    float depthKeep = (sd < d0 - 2.0) ? smoothstep(0.0, 1.0, clamp((d0 - uFocusDist) * 0.08, 0.0, 1.0) * 0.35 + 0.15) : 1.0;
    float luma = dot(sc, vec3(0.2126, 0.7152, 0.0722));
    float hiW = 1.0 + 0.65 * smoothstep(0.6, 2.4, luma);
    float w = depthKeep * hiW * (1.0 - 0.18 * r);
    acc += sc * w;
    wSum += w;
  }
  fragColor = vec4(acc / max(1e-4, wSum), 1.0);
}`;

/* Firefly-safe HDR bloom downsample with configurable horizontal streak bias */
const HD_BLOOM_DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uAnamorphicStreak;
uniform vec3  uStreakTint;
uniform int uFirst;
void main() {
  vec2 t = uTexel;
  vec3 a = texture(uTex, vUv + vec2(-t.x, -t.y)).rgb;
  vec3 b = texture(uTex, vUv + vec2( t.x, -t.y)).rgb;
  vec3 c = texture(uTex, vUv + vec2(-t.x,  t.y)).rgb;
  vec3 d = texture(uTex, vUv + vec2( t.x,  t.y)).rgb;
  vec3 m = texture(uTex, vUv).rgb;
  vec3 sum = m * 0.40 + (a + b + c + d) * 0.15;
  if (uFirst == 1) {
    if (uAnamorphicStreak > 0.001) {
      vec3 streak = (
        texture(uTex, vUv + vec2( t.x * 4.0, 0.0)).rgb +
        texture(uTex, vUv + vec2(-t.x * 4.0, 0.0)).rgb
      ) * 0.14 + (
        texture(uTex, vUv + vec2( t.x * 8.5, 0.0)).rgb +
        texture(uTex, vUv + vec2(-t.x * 8.5, 0.0)).rgb
      ) * 0.07;
      sum += streak * uStreakTint * uAnamorphicStreak;
    }
    float lum = max(sum.r, max(sum.g, sum.b));
    float soft = clamp((lum - uThreshold) / max(0.001, lum + 0.25), 0.0, 1.0);
    sum *= soft * smoothstep(uThreshold * 0.65, uThreshold * 1.45, lum);
    sum = min(sum, vec3(6.0));
  }
  fragColor = vec4(sum, 1.0);
}`;

/* Configurable tent / anamorphic HDR bloom upsample */
const HD_BLOOM_UP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uLow;
uniform sampler2D uHigh;
uniform vec2 uTexel;
uniform float uWeight;
uniform float uAnamorphicSpread; // 0.0 = symmetric tent, 1.0 = horizontal bias
void main() {
  vec2 t = uTexel;
  vec3 sym = texture(uLow, vUv).rgb * 0.25;
  sym += (texture(uLow, vUv + vec2(-t.x, 0.0)).rgb +
          texture(uLow, vUv + vec2( t.x, 0.0)).rgb +
          texture(uLow, vUv + vec2(0.0, -t.y)).rgb +
          texture(uLow, vUv + vec2(0.0,  t.y)).rgb) * 0.125;
  sym += (texture(uLow, vUv + vec2(-t.x, -t.y)).rgb +
          texture(uLow, vUv + vec2( t.x, -t.y)).rgb +
          texture(uLow, vUv + vec2(-t.x,  t.y)).rgb +
          texture(uLow, vUv + vec2( t.x,  t.y)).rgb) * 0.0625;

  vec3 ana = texture(uLow, vUv).rgb * 0.22;
  ana += (texture(uLow, vUv + vec2(-t.x * 2.2, 0.0)).rgb +
          texture(uLow, vUv + vec2( t.x * 2.2, 0.0)).rgb) * 0.14;
  ana += (texture(uLow, vUv + vec2(-t.x, 0.0)).rgb +
          texture(uLow, vUv + vec2( t.x, 0.0)).rgb) * 0.10;
  ana += (texture(uLow, vUv + vec2(0.0, -t.y)).rgb +
          texture(uLow, vUv + vec2(0.0,  t.y)).rgb) * 0.08;
  ana += (texture(uLow, vUv + vec2(-t.x, -t.y)).rgb +
          texture(uLow, vUv + vec2( t.x, -t.y)).rgb +
          texture(uLow, vUv + vec2(-t.x,  t.y)).rgb +
          texture(uLow, vUv + vec2( t.x,  t.y)).rgb) * 0.035;

  vec3 h = texture(uHigh, vUv).rgb;
  fragColor = vec4(h + mix(sym, ana, clamp(uAnamorphicSpread, 0.0, 1.0)) * uWeight, 1.0);
}`;

/* Final ACES Filmic composite — zero world-specific uniforms */
const HD_COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uIsLDR;
uniform float uTime;
uniform float uFilmGrain;
uniform float uOpticsOn;
uniform float uCA;             // chromatic edge dispersion (default ~0.004)
uniform float uVignette;       // 0.0..1.0 corner darkening strength
uniform float uHalation;       // 0.0..1.0 warm film halation
uniform float uFlareStrength;  // 0.0..1.0 horizontal lens-coat flare glint
uniform vec3  uFlareTint;
uniform float uExposureBoost;  // optional world event boost (default 1.0)

vec3 acesFilm(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float dist2 = dot(centered, centered);

  vec2 ca = centered * dist2 * (uOpticsOn > 0.5 ? uCA : 0.0);
  vec3 col;
  col.r = texture(uScene, uv + ca).r;
  col.g = texture(uScene, uv).g;
  col.b = texture(uScene, uv - ca).b;

  vec3 bloom = texture(uBloom, uv).rgb;
  if (uIsLDR > 0.5) {
    col = col / max(vec3(0.05), vec3(1.0) - col * 0.30);
  }
  col += bloom * uBloomStrength;

  if (uOpticsOn > 0.5 && uFlareStrength > 0.001) {
    vec3 bW1 = texture(uBloom, clamp(uv + vec2( 0.036, 0.0), vec2(0.0), vec2(1.0))).rgb
             + texture(uBloom, clamp(uv + vec2(-0.036, 0.0), vec2(0.0), vec2(1.0))).rgb;
    vec3 bW2 = texture(uBloom, clamp(uv + vec2( 0.074, 0.0), vec2(0.0), vec2(1.0))).rgb
             + texture(uBloom, clamp(uv + vec2(-0.074, 0.0), vec2(0.0), vec2(1.0))).rgb;
    vec3 flareSrc = bW1 * 0.65 + bW2 * 0.35;
    float fLum = max(flareSrc.r, max(flareSrc.g, flareSrc.b));
    col += uFlareTint * smoothstep(0.65, 2.2, fLum) * (0.065 * uFlareStrength * uBloomStrength * 1.4);
  }

  if (uHalation > 0.001) {
    float maxB = max(bloom.r, max(bloom.g, bloom.b));
    col += bloom * vec3(1.0, 0.42, 0.22) * (0.085 * uHalation * smoothstep(0.32, 1.35, maxB)) * uBloomStrength * 2.2;
  }

  col *= uExposure * uExposureBoost;

  float vig = smoothstep(1.0, 0.22, dist2 * 1.18);
  col *= mix(1.0 - clamp(uVignette, 0.0, 0.75), 1.0, vig);

  col = max(vec3(0.0), col) + vec3(0.0008, 0.0010, 0.0014);
  col = acesFilm(col);
  col = pow(col, vec3(1.0 / 2.2));

  if (uFilmGrain > 0.5) {
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float gSeed = hash12(gl_FragCoord.xy + vec2(fract(uTime * 17.3) * 197.0, fract(uTime * 11.7) * 131.0));
    float g = (gSeed + hash12(gl_FragCoord.xy * 1.7 + uTime * 31.1) - 1.0);
    float gWeight = 0.022 * mix(1.0, 0.28, smoothstep(0.35, 0.92, luma));
    col += g * gWeight;
  }
  col += (hash12(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
