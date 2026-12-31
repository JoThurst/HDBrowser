HDEngine.registerShaders({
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

uniform vec3  uSkyTop;
uniform vec3  uSkyHor;
uniform vec3  uFogCol;
uniform vec3  uSunCol;
uniform vec3  uAccent;
uniform float uHaze;
uniform float uShowRing;
uniform float uPulseAge;

const vec3 SUN_DIR = normalize(vec3(-0.22, 0.16, -0.96));

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Returns vec2(dist, matId): 1 = monolith, 2 = halo ring
vec2 mapScene(vec3 p) {
  vec3 q = p - vec3(0.0, 2.35, 0.0);
  float dMono = sdRoundBox(q, vec3(0.76, 2.45, 0.42), 0.055);
  // Subtle recessed architectural seam band on monolith faces
  float seam = abs(fract(q.y * 0.85) - 0.5);
  dMono += (1.0 - smoothstep(0.015, 0.055, seam)) * 0.018;

  vec2 res = vec2(dMono, 1.0);
  if (uShowRing > 0.5) {
    vec3 rp = p - vec3(0.0, 2.55, 0.0);
    rp.xy = rot2(0.32 + sin(uTime * 0.25) * 0.06) * rp.xy;
    rp.xz = rot2(uTime * 0.22) * rp.xz;
    float dRing = sdTorus(rp, vec2(2.65, 0.042));
    if (dRing < res.x) res = vec2(dRing, 2.0);
  }
  return res;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(0.004, -0.004);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

float ridgeHeight(float az) {
  float h = 0.045
    + 0.040 * sin(az * 3.0 + 0.8)
    + 0.025 * sin(az * 7.0 - 1.2)
    + 0.012 * cos(az * 13.0 + 2.4);
  return max(0.015, h);
}

vec3 shadeSky(vec3 rd) {
  float y = clamp(rd.y, 0.0, 1.0);
  vec3 col = mix(uSkyHor, uSkyTop, pow(y, 0.52));

  float sunDot = max(0.0, dot(rd, SUN_DIR));
  col += uSunCol * pow(sunDot, 12.0) * 0.22 * uHaze;
  col += uSunCol * pow(sunDot, 180.0) * 1.45;
  col += uSunCol * smoothstep(0.9965, 0.9988, sunDot) * 2.4;

  // Distant horizon mountain silhouette layer
  float az = atan(rd.x, -rd.z);
  float rFar = ridgeHeight(az);
  float rNear = ridgeHeight(az * 1.7 + 1.9) * 0.68;
  float mFar = smoothstep(rFar + 0.004, rFar - 0.002, rd.y);
  float mNear = smoothstep(rNear + 0.003, rNear - 0.002, rd.y);
  col = mix(col, mix(uFogCol * 0.52, uSkyHor * 0.42, 0.35), mFar * 0.85);
  col = mix(col, uFogCol * 0.22, mNear * 0.92);

  // Subtle horizon mist glow band
  float band = exp(-abs(rd.y) * 12.0) * uHaze;
  col += mix(uFogCol, uSunCol * 0.45, pow(sunDot, 3.0)) * band * 0.42;
  return col;
}

float waterHeight(vec2 xz) {
  float r = length(xz);
  float w = 0.0;
  w += sin(r * 2.1 - uTime * 1.15) * 0.011 * exp(-r * 0.035);
  w += sin(xz.x * 1.4 + xz.y * 0.9 + uTime * 0.7) * 0.005;
  w += cos(xz.x * 2.8 - xz.y * 2.3 - uTime * 0.95) * 0.003;
  if (uPulseAge < 6.5) {
    float front = uPulseAge * 3.8;
    w += sin((r - front) * 5.0) * exp(-abs(r - front) * 1.2) * exp(-uPulseAge * 0.55) * 0.045;
  }
  return w;
}

vec3 waterNormal(vec2 xz) {
  float e = 0.06;
  float hL = waterHeight(xz - vec2(e, 0.0));
  float hR = waterHeight(xz + vec2(e, 0.0));
  float hD = waterHeight(xz - vec2(0.0, e));
  float hU = waterHeight(xz + vec2(0.0, e));
  return normalize(vec3(hL - hR, 2.0 * e, hD - hU));
}

float traceObjects(vec3 ro, vec3 rd, float maxT, out float matId) {
  float t = 0.02;
  matId = 0.0;
  for (int i = 0; i < 64; i++) {
    vec2 h = mapScene(ro + rd * t);
    if (h.x < 0.0025) {
      matId = h.y;
      return t;
    }
    t += h.x;
    if (t > maxT) break;
  }
  return -1.0;
}

vec3 shadeObject(vec3 p, vec3 n, vec3 rd, float matId) {
  if (matId > 1.5) {
    float pulseBoost = uPulseAge < 4.5 ? (1.0 + exp(-uPulseAge * 1.2) * 1.6) : 1.0;
    return uAccent * (1.85 * pulseBoost);
  }
  vec3 v = -rd;
  vec3 h = normalize(SUN_DIR + v);
  float ndl = max(0.0, dot(n, SUN_DIR));
  float ndv = max(0.0, dot(n, v));
  float spec = pow(max(0.0, dot(n, h)), 64.0);
  float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);

  vec3 base = vec3(0.028, 0.032, 0.038);
  vec3 reflDir = reflect(rd, n);
  vec3 env = shadeSky(vec3(reflDir.x, max(0.0, reflDir.y), reflDir.z));
  float baseGlow = smoothstep(1.2, 0.0, p.y) * 0.14;
  float ringLight = uShowRing > 0.5 ? (0.30 / (0.35 + abs(p.y - 2.55) * 1.3)) : 0.0;

  vec3 col = base * (0.28 + 1.3 * ndl) * uSunCol;
  col += env * fres * 0.72;
  col += uSunCol * spec * 1.35;
  col += uAccent * (ringLight * 0.42 + baseGlow);
  if (uPulseAge < 4.5) {
    float wave = exp(-abs(p.y - uPulseAge * 2.2) * 2.4) * exp(-uPulseAge * 0.7);
    col += uAccent * wave * 1.6;
  }
  return col;
}

void main() {
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 ndc = (vUv * 2.0 - 1.0) + uJitter;
  ndc.x *= aspect;
  vec3 rd = normalize(uCamMat * vec3(ndc * uTanHalfFov, 1.0));
  vec3 ro = uCamPos;

  float tWater = (rd.y < -0.0005 && ro.y > 0.0) ? (-ro.y / rd.y) : -1.0;
  float maxT = tWater > 0.0 ? min(tWater, uFarDepth) : uFarDepth;

  float matId = 0.0;
  float tObj = traceObjects(ro, rd, maxT, matId);

  vec3 col;
  float hitDepth = uFarDepth;

  if (tObj > 0.0) {
    vec3 p = ro + rd * tObj;
    vec3 n = calcNormal(p);
    col = shadeObject(p, n, rd, matId);
    float fog = 1.0 - exp(-tObj * 0.014 * uHaze);
    col = mix(col, uFogCol, fog * 0.72);
    hitDepth = tObj;
  } else if (tWater > 0.0 && tWater < uFarDepth) {
    vec3 wp = ro + rd * tWater;
    vec3 wn = waterNormal(wp.xz);
    vec3 rrd = reflect(rd, wn);
    rrd.y = max(0.002, rrd.y);

    float rMat = 0.0;
    float tRefl = traceObjects(wp + vec3(0.0, 0.01, 0.0), rrd, 48.0, rMat);
    vec3 reflCol;
    if (tRefl > 0.0) {
      vec3 rp = wp + rrd * tRefl;
      vec3 rn = calcNormal(rp);
      reflCol = shadeObject(rp, rn, rrd, rMat);
    } else {
      reflCol = shadeSky(rrd);
    }

    float fres = clamp(0.06 + 0.94 * pow(1.0 - max(0.0, dot(wn, -rd)), 4.2), 0.06, 0.96);
    float distR = length(wp.xz);
    vec3 waterBase = uFogCol * 0.07;
    col = mix(waterBase, reflCol, fres);

    // Subtle expanding light pulse wave across mirror plane
    if (uPulseAge < 6.5) {
      float front = uPulseAge * 3.8;
      float ring = exp(-pow((distR - front) * 1.9, 2.0)) * exp(-uPulseAge * 0.48);
      col += uAccent * ring * 2.15;
    }

    float sunSpec = pow(max(0.0, dot(reflect(rd, wn), SUN_DIR)), 140.0);
    col += uSunCol * sunSpec * 1.6;

    // Grounded contact darkening around monolith base
    float contact = smoothstep(0.65, 1.95, length(wp.xz * vec2(1.0, 1.5)));
    col *= mix(0.45, 1.0, contact);

    float fog = 1.0 - exp(-tWater * 0.018 * uHaze);
    float edgeFade = smoothstep(uFarDepth * 0.68, uFarDepth * 0.98, tWater);
    col = mix(col, uFogCol, fog * 0.88);
    col = mix(col, shadeSky(vec3(rd.x, max(0.0, rd.y), rd.z)), edgeFade);
    hitDepth = tWater;
  } else {
    col = shadeSky(rd);
  }

  fragColor = vec4(max(vec3(0.0), col), 1.0);
  float outD = uIsLDR > 0.5 ? clamp(hitDepth / uFarDepth, 0.0, 1.0) : hitDepth;
  fragDepth = vec4(outD, 0.0, 0.0, 1.0);
}`
});
