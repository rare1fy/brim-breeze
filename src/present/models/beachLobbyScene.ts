// Dedicated Live 3D Beach Diorama for 《满杯海风》 (Brim & Breeze)
// Faithfully reconstructed in real-time Three.js + GLSL from 3D concept art `ref_3d_beach_lobby_v2`:
// - Unified 3D camera + horizon math (0.0px seam; distant island & sailboat sit directly ON the 3D ocean!)
// - Properly sRGB-encoded (`#include <colorspace_fragment>`) sunlit azure sky + sculpted flat-bottomed ACNH clouds
// - Real 3D perspective turquoise-aquamarine lagoon plane with genuine foreshortened hexagonal Voronoi caustics
//   and organic curved lacy shoreline surf foam
// - Silky creamy-champagne beach sand with glossy sky-reflecting wet-sand tide strip & dappled palm frond shadow
// - Rustic 3-plank weathered driftwood coaster + soft golden backlit caustic pool + studio-glass backlit golden beer
//   bottle (72 rising micro-bubbles, 110 condensation drops, creamy foam meniscus, lime wedge, sunrise-wave label)
//   flanked by a plump pink-ivory fluted scallop shell & cream starfish
// - Miniature anatomically intact articulated coral crab patrolling the wet tide with mirror reflection & footprints
// - Aspect-adaptive upper-left ringed palm trunk + feathered backlit botanical palm fronds on BOTH upper corners!

import * as THREE from 'three';
import { makeCanvas } from '../../platform/index';
import type { BlendedWeather } from '../look/weather';

export type BeachBackdropMode = 'splash' | 'lobby';

// ──────────────────────────────────────────────────────────────────────────────
// 1. SKY BACKDROP SHADER (Full-screen sky + sculpted ACNH clouds + true circular Sun/Moon/Stars)
//    Horizon Y (`uHorizonY`) is dynamically projected from exact 3D world point (0, 0, -45) every frame!
// ──────────────────────────────────────────────────────────────────────────────
const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uHorizonY;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSeaHorizon;
uniform vec3 uCloudTop;
uniform vec3 uCloudShade;
uniform vec3 uSunColor;
uniform vec2 uSunPos;
uniform float uSunStrength;
uniform vec2 uMoonPos;
uniform float uMoonStrength;
uniform float uStarStrength;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// Crisp flat-bottomed ACNH / Pixar volumetric cumulus cloud cluster
float puffCloud(vec2 p, vec2 c, float s, out float shade) {
  vec2 q = (p - c) / s;
  q.x *= 0.82;
  float d1 = length((q - vec2(0.0, 0.08)) * vec2(0.84, 1.24));
  float d2 = length((q - vec2(-0.48, -0.02)) * vec2(0.92, 1.32));
  float d3 = length((q - vec2(0.50, -0.04)) * vec2(0.90, 1.30));
  float d4 = length((q - vec2(0.18, 0.22)) * vec2(1.00, 1.16));
  float d5 = length((q - vec2(-0.24, 0.16)) * vec2(1.00, 1.24));
  float d6 = length((q - vec2(-0.78, -0.08)) * vec2(1.05, 1.45));
  float d = min(min(min(d1, d2), min(d3, d4)), min(d5, d6));
  float flatBottom = smoothstep(-0.24, -0.06, q.y);
  shade = smoothstep(-0.18, 0.28, q.y);
  return (1.0 - smoothstep(0.36, 0.46, d)) * flatBottom;
}

void main() {
  vec2 uv = vUv;
  float hor = uHorizonY;
  vec2 pIso = vec2((uv.x - 0.5) * uAspect, uv.y - hor);

  float t = clamp((uv.y - hor) / max(0.01, 1.0 - hor), 0.0, 1.0);
  // Luminous airy azure sky gradient (uniforms are linear THREE.Color -> encoded cleanly via colorspace_fragment!)
  vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.44, t));
  sky = mix(sky, uSkyTop, smoothstep(0.36, 1.0, t));

  float aboveHor = smoothstep(-0.008, 0.006, uv.y - hor);

  // True circular rising/setting Sun disc + airy coastal halo
  if (uSunStrength > 0.01) {
    vec2 sunIso = vec2(uSunPos.x * min(1.10, uAspect * 1.02), uSunPos.y * 0.86);
    float sd = length(pIso - sunIso);
    float halo = exp(-sd * 5.0) * 0.22 + exp(-sd * 16.0) * 0.18;
    float disc = (1.0 - smoothstep(0.030, 0.039, sd)) * aboveHor;
    sky += uSunColor * halo * uSunStrength * (0.35 + 0.65 * aboveHor);
    sky = mix(sky, uSunColor * 1.15, disc * uSunStrength * 0.86);
  }

  // True circular rising/setting Crescent Moon
  if (uMoonStrength > 0.01) {
    vec2 moonIso = vec2(uMoonPos.x * min(1.10, uAspect * 1.02), uMoonPos.y * 0.86);
    float dM = length(pIso - moonIso);
    float dCut = length(pIso - (moonIso + vec2(0.017, 0.008)));
    float crescent = (1.0 - smoothstep(0.033, 0.038, dM)) * smoothstep(0.026, 0.031, dCut) * aboveHor;
    float mGlow = exp(-dM * 9.2) * 0.24 * (0.35 + 0.65 * aboveHor);
    sky += vec3(0.88, 0.86, 0.65) * mGlow * uMoonStrength;
    sky = mix(sky, vec3(1.0, 0.96, 0.72), crescent * uMoonStrength * 0.96);
  }

  // Crisp twinkling night stars
  if (uStarStrength > 0.05) {
    vec2 grid = vec2(uv.x * uAspect * 44.0, uv.y * 44.0);
    vec2 sg = floor(grid);
    vec2 sf = fract(grid) - 0.5;
    float hasStar = step(0.984, hash(sg));
    float dotMask = smoothstep(0.22, 0.03, length(sf));
    float tw = 0.55 + 0.45 * sin(uTime * 3.0 + hash(sg + 7.0) * 18.0);
    sky += vec3(1.0, 0.94, 0.72) * hasStar * dotMask * tw * uStarStrength * smoothstep(0.12, 0.62, t);
  }

  // Sculpted volumetric ACNH cumulus clusters positioned cleanly like ref_3d_beach_lobby_v2!
  float drift = mod(uTime * 0.0038, 1.8);
  vec2 cp = vec2((uv.x - 0.5) * max(0.85, uAspect * 1.28), uv.y - hor);
  float cl = 0.0;
  float cShade = 1.0;
  float sh = 1.0;

  // Upper-left cozy cumulus peeking behind left palm trunk
  float c1 = puffCloud(cp, vec2(mod(-0.28 + drift * 0.35 + 0.9, 1.8) - 0.9, 0.36), 0.145, sh);
  if (c1 > cl) { cl = c1; cShade = sh; }
  // Lower-left airy puff gently above the distant green islet
  float c2 = puffCloud(cp, vec2(mod(-0.10 + drift * 0.28 + 0.9, 1.8) - 0.9, 0.07), 0.105, sh);
  if (c2 > cl) { cl = c2; cShade = sh; }
  // Right-horizon billowing cloud bank rising behind the sailboat
  float c3 = puffCloud(cp, vec2(mod(0.32 + drift * 0.32 + 0.9, 1.8) - 0.9, 0.095), 0.145, sh);
  if (c3 > cl) { cl = c3; cShade = sh; }
  // Upper-right wispy puff near top-right fronds
  float c4 = puffCloud(cp, vec2(mod(0.34 + drift * 0.42 + 0.9, 1.8) - 0.9, 0.33), 0.100, sh);
  if (c4 > cl) { cl = c4; cShade = sh; }

  vec3 cloudCol = mix(uCloudShade, uCloudTop, cShade);
  float nightDim = mix(1.0, 0.48, uStarStrength);
  sky = mix(sky, cloudCol * nightDim, cl * smoothstep(-0.01, 0.04, cp.y) * 0.94);

  // Soft sunlit coastal atmospheric mist just above horizon
  sky = mix(sky, mix(uSkyHorizon, vec3(0.95, 0.99, 1.0), 0.22), exp(-t * 14.0) * 0.22 * aboveHor);

  // Below horizon fallback matches deep sea horizon color seamlessly (3D ocean plane renders cleanly over this!)
  vec3 outCol = mix(uSeaHorizon, sky, aboveHor);

  gl_FragColor = vec4(outCol, 1.0);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// 2. REAL 3D PERSPECTIVE TURQUOISE LAGOON SHADER (World-space Voronoi Caustics + Curving Surf Foam!)
// ──────────────────────────────────────────────────────────────────────────────
const OCEAN_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OCEAN_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
uniform float uTime;
uniform vec3 uSeaDeep;
uniform vec3 uSeaMid;
uniform vec3 uSeaShallow;
uniform vec3 uSkyHorizon;
uniform vec3 uFoamColor;
uniform vec3 uSunColor;
uniform float uNightMix;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
vec2 hash22(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p *= 2.08;
    a *= 0.5;
  }
  return v;
}

// Crisp animated hexagonal Voronoi sunlight caustic web (f2 - f1 ridge distance!)
float voronoiEdge(vec2 x, float t) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md1 = 8.0;
  float md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.40 * sin(t * 0.90 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return sqrt(md2) - sqrt(md1);
}

// Natural curving tropical shoreline matching ref_3d_beach_lobby_v2 (slightly deeper on left, gently curving forward on right)
float shoreLineZ(float x, float t) {
  float waveBreath = sin(t * 1.15 + x * 0.42) * 0.14 + sin(t * 0.72 - x * 0.78) * 0.05;
  float curve = -1.62 + x * 0.24 + sin(x * 0.85) * 0.12;
  return curve + waveBreath;
}

void main() {
  float wx = vWorldPos.x;
  float wz = vWorldPos.z;
  float sz = shoreLineZ(wx, uTime);
  // Positive dist = out to sea; negative dist = onto dry beach sand!
  float seaDist = sz - wz;

  // Discard dry sand region seamlessly past the wet waterline lip
  if (seaDist < -0.26) discard;

  // Distance depth curve: 0 at shoreline -> 1 at distant horizon (z = -45)
  float depthT = clamp(seaDist / 26.0, 0.0, 1.0);
  float midT = smoothstep(0.02, 0.24, depthT);
  float farT = smoothstep(0.18, 0.78, depthT);

  // Luminous sunlit Caribbean turquoise gradient (linear space!)
  vec3 shallowTint = mix(uSeaShallow, vec3(0.24, 0.86, 0.72), 0.28 * (1.0 - uNightMix));
  vec3 col = mix(shallowTint, uSeaMid, midT);
  col = mix(col, uSeaDeep, farT);

  // Gentle organic sunlit swells & horizon ripples (soft, luminous, ZERO harsh diagonal stripes!)
  float swell = noise(vec2(wx * 0.55 + uTime * 0.08, wz * 0.32 - uTime * 0.26));
  col *= 0.92 + 0.15 * swell;

  // Subtle sun glints on mid-far lagoon surface
  float ripple = sin(wz * 2.1 - uTime * 1.15 + noise(vec2(wx * 0.7, wz * 0.35)) * 3.8);
  float glint = smoothstep(0.93, 0.996, ripple) * smoothstep(0.45, 0.78, noise(vec2(wx * 0.45 - uTime * 0.05, wz * 0.25)));
  col = mix(col, mix(uFoamColor, uSunColor, 0.35), glint * 0.30 * smoothstep(0.05, 0.28, depthT) * (1.0 - smoothstep(0.55, 0.95, depthT)));

  // ── SIGNATURE 3D PERSPECTIVE HEXAGONAL VORONOI SUNLIGHT CAUSTICS ON SHALLOW SANDBED!! ──
  float causticZone = smoothstep(0.25, 1.15, seaDist) * (1.0 - smoothstep(6.2, 16.5, seaDist));
  if (causticZone > 0.005) {
    vec2 cUv = vec2(wx * 1.08, wz * 0.84 - uTime * 0.14);
    float e1 = voronoiEdge(cUv, uTime * 0.85);
    float e2 = voronoiEdge(cUv * 1.48 + vec2(3.1, -1.7), uTime * 0.68);
    float web1 = smoothstep(0.135, 0.015, e1);
    float web2 = smoothstep(0.115, 0.012, e2) * 0.40;
    float caustic = clamp(web1 + web2, 0.0, 1.0) * causticZone * (1.0 - uNightMix * 0.74);
    // Warm sunlit creamy-mint caustics dancing brightly on crystal turquoise water!
    vec3 causticGlow = mix(vec3(0.88, 0.98, 0.68), uSunColor, 0.38);
    col += causticGlow * caustic * 0.62;
  }

  // ── LACY WHITE FOAMING SURF BREAK ALONG THE CURVING SHORELINE! ──
  float laceNoise = fbm(vec2(wx * 3.1 + uTime * 0.20, seaDist * 3.8 - uTime * 0.36));
  float fineBubbles = fbm(vec2(wx * 7.8 - uTime * 0.14, seaDist * 7.2 + uTime * 0.24));
  float foamWave = seaDist + (laceNoise - 0.5) * 0.42;
  // Crisp snowy scalloped frothy surf lip curling naturally onto the wet beach sand!
  float mainLip = smoothstep(-0.04, 0.14, foamWave) * (1.0 - smoothstep(0.28, 0.68, foamWave));
  float lacyCut = smoothstep(0.22, 0.56, mainLip * 1.48 + laceNoise * 0.38 + fineBubbles * 0.18) * mainLip;
  // Secondary gentle rolling breaker foam ripple slightly further out in the shallows
  float secWave = seaDist - 1.12 + sin(wx * 1.35 - uTime * 0.85) * 0.16 + (laceNoise - 0.5) * 0.28;
  float secFoam = smoothstep(-0.06, 0.05, secWave) * (1.0 - smoothstep(0.09, 0.34, secWave)) * smoothstep(0.34, 0.66, laceNoise) * 0.66;
  // Frothy bubbly lacy trail right behind the surf crest
  float veil = smoothstep(0.14, 0.52, foamWave) * (1.0 - smoothstep(0.75, 1.42, foamWave)) * smoothstep(0.42, 0.72, fineBubbles) * 0.44;

  float foamAmt = clamp(lacyCut * 1.08 + secFoam + veil, 0.0, 0.99);
  col = mix(col, uFoamColor, foamAmt);

  // Soft atmospheric perspective blending cleanly into the sky horizon at z -> -45!
  float horFog = smoothstep(0.68, 1.0, clamp(seaDist / 41.0, 0.0, 1.0));
  col = mix(col, mix(uSeaDeep, uSkyHorizon, 0.32), horFog * 0.65);

  // Water strictly begins INSIDE/BEHIND the white lacy surf lip (ZERO raw blue hairline ahead of foam!)
  float waterAlpha = smoothstep(0.10, 0.40, foamWave);
  float alpha = clamp(max(waterAlpha * 0.95, foamAmt * 0.98), 0.0, 1.0);
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// 3. GLOSSY SKY-REFLECTING WET-SAND TIDE STRIP SHADER (follows exact curving shoreLineZ!)
// ──────────────────────────────────────────────────────────────────────────────
const WET_SAND_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
uniform float uTime;
uniform vec3 uSkyReflect;
uniform vec3 uWetSandBase;

void main() {
  float wx = vWorldPos.x;
  float wz = vWorldPos.z;
  float sz = -1.62 + wx * 0.24 + sin(wx * 0.85) * 0.12;
  // Positive shoreDist = shoreward onto the wet beach!
  float shoreDist = wz - sz;

  // Glossy sky-reflecting wet strip strongest right under the crab & just in front of the surf foam!
  float band = smoothstep(-0.18, 0.14, shoreDist) * (1.0 - smoothstep(0.42, 1.38, shoreDist));
  if (band < 0.01) discard;

  // Slightly wider reflective mirror tide pool on the right side (under our coral crab, like ref_3d_beach_lobby_v2!)
  float rightPool = smoothstep(-0.4, 0.55, wx) * 0.35 + 0.65;
  float sheen = smoothstep(0.0, 0.65, 1.0 - abs(shoreDist - 0.32) * 1.15);
  vec3 col = mix(uWetSandBase, uSkyReflect, 0.36 + sheen * 0.26);
  float alpha = band * rightPool * 0.62;

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// 4. BACKLIT TRANSLUCENT HONEY-AMBER BEER LIQUID + STUDIO GLASS SHADERS (with sRGB colorspace!)
// ──────────────────────────────────────────────────────────────────────────────
const BEER_VERT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BEER_LIQUID_FRAG = /* glsl */ `
precision highp float;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;
uniform float uTime;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 1.9);

  float h = clamp((vLocalPos.y - 0.06) / 1.24, 0.0, 1.0);
  // Rich backlit Pixar golden-honey lager (calibrated linear space -> vibrant honey amber after sRGB encoding!)
  vec3 deepCaramel = vec3(0.30, 0.050, 0.001);
  vec3 honeyAmber = vec3(0.74, 0.195, 0.003);
  vec3 sunlitGold = vec3(0.98, 0.43, 0.014);
  vec3 brightCore = vec3(1.00, 0.66, 0.055);

  vec3 baseCol = mix(honeyAmber, sunlitGold, smoothstep(0.0, 0.78, h));
  // Glowing sunlit translucent honey core where beach light pours through the center of the bottle!
  vec3 col = mix(baseCol, brightCore, pow(ndv, 1.40) * 0.64);
  // Rich caramelized Beer-Lambert rim thickness along glass walls
  col = mix(col, deepCaramel, fresnel * 0.76);

  // Subtle shimmering vertical internal sunlit caustic streak
  float shimmer = 0.5 + 0.5 * sin(vLocalPos.x * 16.0 + uTime * 1.4);
  col += vec3(0.20, 0.11, 0.01) * pow(ndv, 2.2) * shimmer * 0.30;

  // Bright creamy-gold meniscus right under the foam collar
  float meniscus = smoothstep(0.88, 1.0, h);
  col = mix(col, vec3(1.0, 0.78, 0.24), meniscus * 0.55);

  // Rich luminous translucency (~0.84 core -> 0.97 edges) so honey color stays juicy while bubbles sparkle crisply!
  float alpha = mix(0.84, 0.97, fresnel * 0.78 + (1.0 - h) * 0.10);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// Crisp crystal-clear studio glass bottle shader (visible neck silhouette + razor-crisp vertical specular stripes!)
const BEER_GLASS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.6);

  // Razor-crisp curved studio specular reflection strips along left & right glass edges (never milky!)
  vec3 L1 = normalize(vec3(-0.76, 0.34, 0.55));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 92.0);

  vec3 L2 = normalize(vec3(0.80, 0.22, 0.54));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 110.0) * 0.65;

  // Extra crystalline glass visibility on the empty upper neck & lip so lime wedge feels solidly seated!
  float neckBoost = smoothstep(1.26, 1.46, vLocalPos.y);
  float lipRim = smoothstep(1.66, 1.75, vLocalPos.y) * 0.44;

  vec3 glassCol = mix(vec3(0.76, 0.92, 1.0), vec3(1.0, 0.99, 0.96), clamp(spec1 + spec2 + fresnel * 0.50, 0.0, 1.0));
  float alpha = clamp(
    0.04 + fresnel * (0.42 + neckBoost * 0.28) + spec1 * 0.85 + spec2 * 0.55 + lipRim,
    0.0,
    0.92
  );

  gl_FragColor = vec4(glassCol, alpha);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// PROCEDURAL PBR TEXTURES
// ──────────────────────────────────────────────────────────────────────────────

/** Silky sunlit pastel champagne beach sand (ZERO harsh horizontal stripes, delicate tactile quartz grain!). */
function makeCreamySandTexture(): THREE.CanvasTexture {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3d9a8';
  ctx.fillRect(0, 0, 512, 512);

  // Ultra-soft organic low-contrast dune blotches (tileable subtle depth, zero zebra stripes!)
  const grad = ctx.createRadialGradient(256, 256, 40, 256, 256, 280);
  grad.addColorStop(0, 'rgba(255, 245, 224, 0.14)');
  grad.addColorStop(1, 'rgba(218, 178, 124, 0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  let s = 2337;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 22000; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 0.5 + rnd() * 1.15;
    const pick = rnd();
    ctx.fillStyle =
      pick > 0.84
        ? 'rgba(255, 250, 236, 0.55)'
        : pick > 0.42
          ? 'rgba(224, 186, 134, 0.24)'
          : 'rgba(196, 152, 102, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.5, 5.5);
  return tex;
}

/** Weathered coastal driftwood plank texture with warm taupe-grey grain & soft age cracks. */
function makeDriftwoodTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c2a686';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = Math.sin(y * 0.22) * 14 + Math.cos(y * 0.58) * 7;
    const r = Math.min(255, Math.max(0, Math.round(188 + v)));
    const g = Math.min(255, Math.max(0, Math.round(160 + v * 0.85)));
    const b = Math.min(255, Math.max(0, Math.round(130 + v * 0.72)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.strokeStyle = 'rgba(98, 74, 52, 0.28)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const y0 = 5 + i * 8;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(75, y0 + (i % 2 ? 3 : -3), 175, y0 + (i % 2 ? -3 : 3), 256, y0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Soft feathered radial amber light pool cast onto the driftwood coaster beneath the backlit bottle (ZERO hard circle!). */
function makeRadialGlowTexture(): THREE.CanvasTexture {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 206, 86, 0.82)');
  g.addColorStop(0.42, 'rgba(255, 174, 46, 0.42)');
  g.addColorStop(0.78, 'rgba(255, 146, 28, 0.10)');
  g.addColorStop(1.0, 'rgba(255, 140, 20, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft feathered radial shadow texture for grounded contact shadows & crab wet-sand reflection. */
function makeSoftBlobTexture(rgbaInner: string, rgbaOuter: string): THREE.CanvasTexture {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0.0, rgbaInner);
  g.addColorStop(0.55, rgbaOuter);
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Delicate feathered tropical palm-frond shadow dappled onto the lower-left foreground sand! */
function makePalmShadowTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.filter = 'blur(5px)';
  ctx.fillStyle = 'rgba(130, 90, 52, 0.30)';

  const drawFrondShadow = (ox: number, oy: number, angle: number, len: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    // Thin stem
    ctx.fillRect(0, -3, len, 6);
    // Feathered narrow leaflets on both sides
    for (let i = 1; i <= 8; i++) {
      const t = i / 8.5;
      const lx = t * len;
      const leafLen = (32 + Math.sin(t * Math.PI) * 34);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(lx, 0);
        ctx.rotate(side * 0.72);
        ctx.beginPath();
        ctx.ellipse(leafLen * 0.5, 0, leafLen * 0.52, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  };

  drawFrondShadow(8, 244, -0.82, 185);
  drawFrondShadow(12, 248, -0.38, 170);
  drawFrondShadow(-8, 224, -1.16, 155);
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

function makeBeerLabelTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d')!;
  // Warm textured deckle-cream paper label (matching ref_3d_beach_lobby_v2!)
  ctx.fillStyle = '#f8efd8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e7d6b3';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 244);

  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#f3a92a';
  ctx.beginPath();
  ctx.arc(cx, cy, 42, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f3a92a';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 53, cy + Math.sin(a) * 53);
    ctx.lineTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 70);
    ctx.stroke();
  }

  const drawWave = (yBase: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(28, yBase);
    ctx.bezierCurveTo(72, yBase - 24, 108, yBase + 22, 146, yBase - 6);
    ctx.bezierCurveTo(176, yBase - 24, 202, yBase + 16, 228, yBase);
    ctx.stroke();
  };
  drawWave(156, '#2bb0a0');
  drawWave(190, '#62c8ba');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLimeSliceTexture(): THREE.CanvasTexture {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#489f2c';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ecf9ca';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fe24e';
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + 0.08;
    const a1 = ((i + 1) / 8) * Math.PI * 2 - 0.08;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.arc(64, 64, 48, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a sculpted, gracefully arched, sunlit multi-leaflet botanical palm frond! */
function buildBotanicalPalmFrond(
  length: number,
  leafMat: THREE.Material,
  leafBacklitMat: THREE.Material,
  spineMat: THREE.Material,
  pairs = 9,
): THREE.Group {
  const grp = new THREE.Group();
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    spinePts.push(new THREE.Vector3(t * length, Math.sin(t * Math.PI * 0.78) * (length * 0.16) - t * t * (length * 0.34), 0));
  }
  const curve = new THREE.CatmullRomCurve3(spinePts);
  const spineMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, length * 0.015, 6, false), spineMat);
  grp.add(spineMesh);

  // Tapered pointed banana-blade leaflet geometry (slender, graceful, pointed tip!)
  const leafletGeo = new THREE.ConeGeometry(length * 0.056, length * 0.34, 6);
  leafletGeo.rotateZ(-Math.PI / 2);
  leafletGeo.scale(1.0, 0.24, 0.85);
  leafletGeo.translate(length * 0.16, 0, 0);

  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / (pairs - 1)) * 0.85;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t);
    const pitch = Math.atan2(tang.y, tang.x);
    const env = Math.sin(t * Math.PI * 0.92);
    const scLen = 0.62 + env * 0.88;
    const scWid = 0.68 + env * 0.40;

    for (const side of [-1, 1] as const) {
      const m = new THREE.Mesh(leafletGeo, (i + (side > 0 ? 1 : 0)) % 3 === 0 ? leafBacklitMat : leafMat);
      m.position.set(p.x, p.y - 0.004, side * 0.010);
      m.rotation.set(side * 0.24, -side * (1.06 - t * 0.28), pitch - 0.14);
      m.scale.set(scLen, 1.0, scWid);
      grp.add(m);
    }
  }
  const tipP = curve.getPointAt(1.0);
  const tip = new THREE.Mesh(leafletGeo, leafBacklitMat);
  tip.position.set(tipP.x - 0.02, tipP.y, 0);
  tip.rotation.set(0, 0, -0.72);
  tip.scale.set(0.85, 0.9, 0.70);
  grp.add(tip);
  return grp;
}

interface CrabLegRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface CrabRig {
  root: THREE.Group;
  body: THREE.Group;
  leftClaw: THREE.Group;
  rightClaw: THREE.Group;
  leftThumb: THREE.Group;
  rightThumb: THREE.Group;
  legsLeft: CrabLegRig[];
  legsRight: CrabLegRig[];
  eyelids: THREE.Mesh[];
  footprints: THREE.Mesh[];
}

interface BeerBubbleSpec {
  angle: number;
  radialFrac: number;
  y: number;
  speed: number;
  size: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
}

export class BeachLobbyScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 0.462, 0.1, 80);

  private readonly bgScene = new THREE.Scene();
  private readonly bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private readonly bgUniforms: Record<string, THREE.IUniform>;

  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly oceanUniforms: Record<string, THREE.IUniform>;
  private readonly wetSandUniforms: Record<string, THREE.IUniform>;
  private readonly coasterGroup: THREE.Group;
  private readonly bottleGroup: THREE.Group;
  private readonly beerLiquidUniforms = { uTime: { value: 0 } };
  private beerBubbles!: THREE.InstancedMesh;
  private readonly beerBubbleSpecs: BeerBubbleSpec[] = [];
  private readonly bubbleDummy = new THREE.Object3D();
  private readonly crab: CrabRig;
  private readonly palmLeft: THREE.Group;
  private readonly palmRight: THREE.Group;
  private readonly palmShadowMesh: THREE.Mesh;
  private readonly sailboat: THREE.Group;
  private readonly island: THREE.Group;
  private readonly scallop: THREE.Group;
  private readonly starfish: THREE.Group;

  private readonly horizonProbe = new THREE.Vector3(0, 0, -45);
  private mode: BeachBackdropMode = 'lobby';
  private viewW = 390;
  private viewH = 844;
  private clock = 0;

  constructor(envMap: THREE.Texture) {
    this.scene.environment = envMap;

    // 1. Live Procedural Sky + Volumetric ACNH Clouds + True Circular Sun/Moon/Stars
    this.bgUniforms = {
      uTime: { value: 0 },
      uAspect: { value: 0.462 },
      uHorizonY: { value: 0.48 },
      uSkyTop: { value: new THREE.Color('#3b9eff') },
      uSkyMid: { value: new THREE.Color('#74c8ff') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uSeaHorizon: { value: new THREE.Color('#198be0') },
      uCloudTop: { value: new THREE.Color('#ffffff') },
      uCloudShade: { value: new THREE.Color('#c8e0fb') },
      uSunColor: { value: new THREE.Color('#fff5cc') },
      uSunPos: { value: new THREE.Vector2(-0.22, 0.28) },
      uSunStrength: { value: 0.28 },
      uMoonPos: { value: new THREE.Vector2(-0.04, -0.15) },
      uMoonStrength: { value: 0 },
      uStarStrength: { value: 0 },
    };
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.bgUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    bgQuad.frustumCulled = false;
    this.bgScene.add(bgQuad);

    // 2. Warm Balanced Pixar Coastal Sunlight (creamy sunlit champagne beach, crisp shadows!)
    this.keyLight = new THREE.DirectionalLight(0xfff6e6, 1.72);
    this.keyLight.position.set(-4.2, 6.2, 4.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -3.2;
    this.keyLight.shadow.camera.right = 3.2;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -3.2;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(0xc2f6ff, 0.58);
    rim.position.set(3.8, 2.8, -4.8);
    this.scene.add(rim);

    this.hemiLight = new THREE.HemisphereLight(0xdcf5ff, 0xe0ba8c, 0.82);
    this.scene.add(this.hemiLight);

    // 3. REAL 3D PERSPECTIVE TURQUOISE LAGOON PLANE (y = 0, stretching seamlessly from shoreline z = -1.6 to horizon z = -46!)
    const oceanGeo = new THREE.PlaneGeometry(66, 48, 2, 2);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanUniforms = {
      uTime: { value: 0 },
      uSeaDeep: { value: new THREE.Color('#198be0') },
      uSeaMid: { value: new THREE.Color('#1cc4cf') },
      uSeaShallow: { value: new THREE.Color('#4decd9') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uFoamColor: { value: new THREE.Color('#ffffff') },
      uSunColor: { value: new THREE.Color('#fff5cc') },
      uNightMix: { value: 0 },
    };
    const oceanMat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: this.oceanUniforms,
      transparent: true,
      depthWrite: false,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, 0.0, -23.5);
    oceanMesh.renderOrder = 2;
    this.scene.add(oceanMesh);

    // 4. SILKY CREAMY-CHAMPAGNE BEACH SAND SLOPE (seamlessly meets the water at shoreLineZ(x)!)
    const sandTex = makeCreamySandTexture();
    const sandGeo = new THREE.PlaneGeometry(18, 9.5, 48, 36);
    sandGeo.rotateX(-Math.PI / 2);
    const sp = sandGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const wx = sp.getX(i);
      const wz = sp.getZ(i) + 1.85;
      sp.setY(i, this.getSandY(wx, wz));
    }
    sandGeo.computeVertexNormals();

    const sandMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xf7e1b5,
      roughness: 0.92,
      metalness: 0.0,
    });
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.position.set(0, 0, 1.85);
    sandMesh.receiveShadow = true;
    sandMesh.renderOrder = 0;
    this.scene.add(sandMesh);

    // 5. GLOSSY SKY-REFLECTING WET-SAND MIRROR TIDE STRIP (follows exact curving shoreline!)
    const wetGeo = new THREE.PlaneGeometry(14, 3.6, 40, 14);
    wetGeo.rotateX(-Math.PI / 2);
    const wp = wetGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const wx = wp.getX(i);
      const wz = wp.getZ(i) - 0.95;
      wp.setY(i, this.getSandY(wx, wz) + 0.005);
    }
    this.wetSandUniforms = {
      uTime: { value: 0 },
      uSkyReflect: { value: new THREE.Color('#c8ecff') },
      uWetSandBase: { value: new THREE.Color('#deb98a') },
    };
    const wetMat = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: WET_SAND_FRAG,
      uniforms: this.wetSandUniforms,
      transparent: true,
      depthWrite: false,
    });
    const wetSand = new THREE.Mesh(wetGeo, wetMat);
    wetSand.position.set(0, 0, -0.95);
    wetSand.renderOrder = 1;
    this.scene.add(wetSand);

    // 6. SOFT DAPPLED FEATHERED PALM-FROND SHADOW ON LOWER-LEFT FOREGROUND SAND!
    this.palmShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 2.15),
      new THREE.MeshBasicMaterial({
        map: makePalmShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.palmShadowMesh.rotation.x = -Math.PI / 2;
    this.palmShadowMesh.position.set(-0.62, this.getSandY(-0.62, 2.38) + 0.018, 2.38);
    this.palmShadowMesh.renderOrder = 1;
    this.scene.add(this.palmShadowMesh);

    // 7. HERO RUSTIC 3-PLANK WEATHERED DRIFTWOOD COASTER (matches ref_3d_beach_lobby_v2!)
    const bottleX = -0.34;
    const bottleZ = 0.42;
    const groundY = this.getSandY(bottleX, bottleZ);
    this.coasterGroup = this.buildDriftwoodCoaster();
    this.coasterGroup.position.set(bottleX + 0.03, groundY + 0.005, bottleZ + 0.02);
    this.coasterGroup.rotation.set(0.04, 0.24, -0.02);
    this.scene.add(this.coasterGroup);

    // 8. HERO STUDIO-GLASS BACKLIT GOLDEN BEER BOTTLE + 72 RISING BUBBLES + LIME WEDGE!
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.setScalar(0.49);
    this.bottleGroup.position.set(bottleX - 0.02, groundY + 0.042, bottleZ + 0.01);
    this.bottleGroup.rotation.set(0.02, 0.22, -0.105);
    this.scene.add(this.bottleGroup);

    // 9. PLUMP PINK-IVORY FLUTED SCALLOP SHELL & CREAM STARFISH nestled beside the driftwood coaster!
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(0.58);
    this.scallop.position.set(bottleX + 0.26, this.getSandY(bottleX + 0.26, bottleZ + 0.16) + 0.018, bottleZ + 0.16);
    this.scallop.rotation.set(0.32, 0.35, -0.16);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(0.58);
    this.starfish.position.set(bottleX + 0.44, this.getSandY(bottleX + 0.44, bottleZ + 0.08) + 0.028, bottleZ + 0.08);
    this.starfish.rotation.set(0.18, -0.38, 0.08);
    this.scene.add(this.starfish);

    // 10. MINIATURE ARTICULATED 3D CORAL CRAB ON GLOSSY WET TIDE STRIP (with mirror reflection & footprints!)
    this.crab = this.buildCoralCrab();
    this.crab.root.scale.setScalar(0.28);
    this.crab.root.position.set(0.42, this.getSandY(0.42, -0.78), -0.78);
    this.crab.root.rotation.y = -0.10;
    this.scene.add(this.crab.root);

    // 11. DISTANT ACNH TERRACED-CLIFF TROPICAL ISLET (left) & CRISP WHITE SAILBOAT (right) — SITTING DIRECTLY ON y = 0 OCEAN!!
    this.island = this.buildDistantIsland();
    this.island.scale.setScalar(1.32);
    this.island.position.set(-4.72, -0.02, -21.2);
    this.scene.add(this.island);

    this.sailboat = this.buildSailboat();
    this.sailboat.scale.setScalar(1.38);
    this.sailboat.position.set(2.95, 0.0, -23.0);
    this.scene.add(this.sailboat);

    // 12. SCULPTED BOTANICAL CORNER PALMS (Left curved ringed trunk + feathered backlit fronds on BOTH upper corners!)
    this.palmLeft = this.buildCornerPalm(-1);
    this.scene.add(this.palmLeft);

    this.palmRight = this.buildCornerPalm(1);
    this.scene.add(this.palmRight);

    this.positionCornerPalms(0.462);
    this.setMode('lobby');
  }

  /** Curving tropical beach shoreline Z(x) matching our 3D ocean shader! */
  private getShoreZ(x: number): number {
    return -1.62 + x * 0.24 + Math.sin(x * 0.85) * 0.12;
  }

  /** Smooth sculpted beach terrain elevation at any world (x, z) — meets water cleanly at y = 0 along shoreZ(x)! */
  private getSandY(x: number, worldZ: number): number {
    const shoreDist = worldZ - this.getShoreZ(x);
    if (shoreDist <= 0) {
      return Math.max(-0.24, shoreDist * 0.14);
    }
    const rise = Math.min(0.36, shoreDist * 0.056 + Math.pow(shoreDist, 1.35) * 0.007);
    const undulation = Math.sin(x * 1.15 + worldZ * 0.55) * 0.012 + Math.cos(x * 2.1 - worldZ * 1.2) * 0.006;
    return rise + undulation;
  }

  /** Positions left ringed trunk + upper-left & upper-right feathered fronds cleanly in the upper corners across ALL viewports! */
  private positionCornerPalms(aspect: number): void {
    // At z = 0.90 (dist 4.55 from cam z = 5.45), fov = 36 deg -> halfH = 4.55 * tan(18) = 1.478, halfW = halfH * aspect
    const halfW = 1.478 * Math.max(0.42, Math.min(0.75, aspect));
    this.palmLeft.position.set(-halfW * 1.02, 2.48, 0.90);
    this.palmRight.position.set(halfW * 1.08, 2.46, 0.90);
  }

  /** Builds a rustic weathered 3-plank beach driftwood coaster with soft feathered golden backlit glow! */
  private buildDriftwoodCoaster(): THREE.Group {
    const grp = new THREE.Group();
    const woodTex = makeDriftwoodTexture();
    const plankMats = [
      new THREE.MeshStandardMaterial({ map: woodTex, color: 0xcab294, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ map: woodTex, color: 0xbfa382, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ map: woodTex, color: 0xd0b99c, roughness: 0.83 }),
    ];

    // Soft grounded shadow under the coaster so it sits heavily in the creamy sand
    const baseShad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.58),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(128, 92, 54, 0.42)', 'rgba(128, 92, 54, 0.14)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    baseShad.rotation.x = -Math.PI / 2;
    baseShad.position.set(0.03, 0.002, 0.03);
    baseShad.renderOrder = 1;
    grp.add(baseShad);

    const zOffsets = [-0.148, 0.0, 0.148];
    const lengths = [0.66, 0.70, 0.64];
    const yRot = [0.018, -0.014, 0.022];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.BoxGeometry(lengths[i], 0.038, 0.126);
      const plank = new THREE.Mesh(geo, plankMats[i]);
      plank.position.set((i - 1) * 0.012, 0.028, zOffsets[i]);
      plank.rotation.y = yRot[i];
      plank.castShadow = true;
      plank.receiveShadow = true;
      grp.add(plank);
    }

    const battenMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x9c7e5e, roughness: 0.90 });
    for (const bx of [-0.18, 0.18]) {
      const batten = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.36), battenMat);
      batten.position.set(bx, 0.008, 0);
      batten.castShadow = true;
      grp.add(batten);
    }

    // Soft feathered warm amber backlit caustic light pool right under the golden beer bottle!
    const glowMat = new THREE.MeshBasicMaterial({
      map: makeRadialGlowTexture(),
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.42), glowMat);
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.set(-0.04, 0.049, -0.01);
    glowPlane.renderOrder = 3;
    grp.add(glowPlane);

    return grp;
  }

  private buildBeerBottle(): THREE.Group {
    const grp = new THREE.Group();

    // 1. Studio-grade crystal-clear outer glass shell (visible neck + twin curved vertical specular bands!)
    const glassPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.285, 0.0),
      new THREE.Vector2(0.298, 0.07),
      new THREE.Vector2(0.298, 0.80),
      new THREE.Vector2(0.286, 0.95),
      new THREE.Vector2(0.205, 1.14),
      new THREE.Vector2(0.128, 1.34),
      new THREE.Vector2(0.118, 1.66),
      new THREE.Vector2(0.135, 1.72),
      new THREE.Vector2(0.118, 1.76),
      new THREE.Vector2(0.095, 1.73),
    ];
    const glassGeo = new THREE.LatheGeometry(glassPts, 36);
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: BEER_VERT,
      fragmentShader: BEER_GLASS_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.renderOrder = 6;
    grp.add(glassMesh);

    // Thick clear glass punt base rim grounding the bottle solidly onto the wood coaster
    const baseRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.275, 0.285, 0.065, 24),
      new THREE.MeshStandardMaterial({ color: 0xb9680c, roughness: 0.18, metalness: 0.05, transparent: true, opacity: 0.55 }),
    );
    baseRim.position.y = 0.032;
    baseRim.castShadow = true;
    grp.add(baseRim);

    // 2. Luminous backlit golden-amber lager liquid core!
    const liqPts = [
      new THREE.Vector2(0.01, 0.055),
      new THREE.Vector2(0.272, 0.055),
      new THREE.Vector2(0.276, 0.82),
      new THREE.Vector2(0.258, 0.95),
      new THREE.Vector2(0.180, 1.13),
      new THREE.Vector2(0.110, 1.32),
      new THREE.Vector2(0.01, 1.32),
    ];
    const liqGeo = new THREE.LatheGeometry(liqPts, 32);
    const liqMat = new THREE.ShaderMaterial({
      vertexShader: BEER_VERT,
      fragmentShader: BEER_LIQUID_FRAG,
      uniforms: this.beerLiquidUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.renderOrder = 3;
    grp.add(liqMesh);

    // 3. 72 crisp effervescent micro-bubbles streaming continuously upward through the glowing amber lager!
    const bubGeo = new THREE.SphereGeometry(1.0, 8, 8);
    const bubMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const bubCount = 72;
    this.beerBubbles = new THREE.InstancedMesh(bubGeo, bubMat, bubCount);
    this.beerBubbles.renderOrder = 4;
    this.beerBubbleSpecs.length = 0;
    let bSeed = 91827;
    const rndB = () => {
      bSeed = (bSeed * 16807) % 2147483647;
      return (bSeed - 1) / 2147483646;
    };
    for (let i = 0; i < bubCount; i++) {
      this.beerBubbleSpecs.push({
        angle: rndB() * Math.PI * 2,
        radialFrac: 0.12 + rndB() * 0.76,
        y: 0.09 + rndB() * 1.20,
        speed: 0.22 + rndB() * 0.34,
        size: 0.0055 + rndB() * 0.0095,
        wobbleAmp: 0.006 + rndB() * 0.012,
        wobbleFreq: 2.0 + rndB() * 2.8,
        phase: rndB() * Math.PI * 2,
      });
    }
    grp.add(this.beerBubbles);

    // 4. Smooth creamy frothy beer foam collar tucked cleanly INSIDE the glass neck!
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xfffbf0,
      emissive: 0xfff1d4,
      emissiveIntensity: 0.24,
      roughness: 0.56,
    });
    const foamCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.114, 0.11, 24), foamMat);
    foamCollar.position.y = 1.36;
    foamCollar.renderOrder = 5;
    grp.add(foamCollar);

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.026 + (i % 3) * 0.005, 8, 8), foamMat);
      puff.position.set(Math.cos(a) * 0.068, 1.405 + (i % 2) * 0.012, Math.sin(a) * 0.068);
      puff.renderOrder = 5;
      grp.add(puff);
    }

    // 5. Matte cream paper sunrise-wave label wrapped around the lower belly
    const labelGeo = new THREE.CylinderGeometry(0.303, 0.303, 0.40, 28, 1, true, -0.74, 1.48);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      roughness: 0.78,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.44;
    labelMesh.renderOrder = 5;
    grp.add(labelMesh);

    // 6. 110 glistening chilled condensation micro-dewdrops across glass shoulder, belly & neck!
    const dropGeo = new THREE.SphereGeometry(0.0072, 6, 6);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const dropCount = 110;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const dummy = new THREE.Object3D();
    let seed = 42421;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < dropCount; i++) {
      let y = 0.14 + rnd() * 1.48;
      const ang = rnd() * Math.PI * 2;
      if (y > 0.23 && y < 0.66 && Math.sin(ang) > 0.28) {
        y = 0.74 + rnd() * 0.64;
      }
      const r =
        y < 0.86
          ? 0.300
          : y < 1.30
            ? THREE.MathUtils.lerp(0.294, 0.130, (y - 0.86) / 0.44)
            : 0.121;
      const sc = 0.45 + rnd() * 0.90;
      dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(sc * 0.50, sc * 1.24, sc * 0.88);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    drops.renderOrder = 7;
    grp.add(drops);

    // 7. Juicy 3D Green Lime Wedge tucked solidly HALFWAY INTO the glass bottle mouth!
    const limeGrp = new THREE.Group();
    limeGrp.position.set(0.03, 1.69, 0.0);
    limeGrp.rotation.set(0.14, 0.26, -0.44);
    const limeWedgeGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.068, 20, 1, false, 0, Math.PI);
    limeWedgeGeo.rotateZ(Math.PI / 2);
    const limeTex = makeLimeSliceTexture();
    const limeMat = new THREE.MeshStandardMaterial({ map: limeTex, roughness: 0.36 });
    const rindMat = new THREE.MeshStandardMaterial({ color: 0x3b9a28, roughness: 0.48 });
    const limeMesh = new THREE.Mesh(limeWedgeGeo, [rindMat, limeMat, limeMat]);
    limeMesh.castShadow = true;
    limeMesh.renderOrder = 5;
    limeGrp.add(limeMesh);
    grp.add(limeGrp);

    return grp;
  }

  private buildCoralCrab(): CrabRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf46d4e, roughness: 0.34 });
    const shellDark = new THREE.MeshStandardMaterial({ color: 0xdf5638, roughness: 0.42 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfdd5b2, roughness: 0.48 });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xffa49b, roughness: 0.52 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffef8, roughness: 0.18 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2f1e18, roughness: 0.16 });

    // Soft feathered wet-sand contact shadow & warm coral tide mirror reflection right beneath the crab!
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.56),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(116, 86, 58, 0.36)', 'rgba(116, 86, 58, 0.10)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.008, 0.02);
    shadowDisc.renderOrder = 2;
    root.add(shadowDisc);

    const wetRefl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.44),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(244, 114, 82, 0.32)', 'rgba(244, 114, 82, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    wetRefl.rotation.x = -Math.PI / 2;
    wetRefl.position.set(0, 0.010, 0.16);
    wetRefl.renderOrder = 2;
    root.add(wetRefl);

    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), shellMat);
    carapace.scale.set(1.24, 0.78, 0.92);
    carapace.position.y = 0.18;
    carapace.castShadow = true;
    body.add(carapace);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), bellyMat);
    belly.scale.set(1.12, 0.50, 0.85);
    belly.position.set(0, 0.115, 0.05);
    body.add(belly);

    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), blushMat);
      cheek.scale.set(1.2, 0.72, 0.5);
      cheek.position.set(side * 0.125, 0.185, 0.195);
      body.add(cheek);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 6, 14, Math.PI), darkMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.185, 0.222);
    body.add(smile);

    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), shellMat);
      socket.position.set(side * 0.080, 0.30, 0.088);
      body.add(socket);

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.13, 10), shellMat);
      stalk.position.set(side * 0.090, 0.36, 0.098);
      stalk.rotation.z = -side * 0.12;
      body.add(stalk);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), whiteMat);
      eye.position.set(side * 0.100, 0.435, 0.112);
      body.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 10), darkMat);
      pupil.position.set(side * 0.100, 0.438, 0.165);
      body.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), whiteMat);
      glint.position.set(side * 0.112, 0.452, 0.186);
      body.add(glint);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        shellMat,
      );
      lid.position.set(side * 0.100, 0.435, 0.112);
      lid.rotation.x = -Math.PI * 0.55;
      body.add(lid);
      eyelids.push(lid);
    }

    const makeClaw = (side: number): { arm: THREE.Group; thumb: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.21, 0.175, 0.115);

      shoulder.add(new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), shellDark));
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, 0.12, 10), shellDark);
      upperArm.position.set(side * 0.052, 0.022, 0.024);
      upperArm.rotation.set(0.36, 0, -side * 1.18);
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.set(side * 0.105, 0.044, 0.050);
      shoulder.add(elbow);
      elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), shellMat));

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.030, 0.095, 10), shellMat);
      forearm.position.set(side * 0.034, 0.042, 0.022);
      forearm.rotation.set(0.24, 0, -side * 0.68);
      elbow.add(forearm);

      const clawHead = new THREE.Group();
      clawHead.position.set(side * 0.072, 0.088, 0.042);
      elbow.add(clawHead);

      const pincerTop = new THREE.Mesh(new THREE.SphereGeometry(0.102, 14, 12), shellMat);
      pincerTop.scale.set(1.20, 0.74, 0.88);
      pincerTop.position.set(side * 0.02, 0.018, 0.01);
      pincerTop.castShadow = true;
      clawHead.add(pincerTop);

      const thumb = new THREE.Group();
      thumb.position.set(side * 0.005, -0.024, 0.012);
      const pincerBot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bellyMat);
      pincerBot.scale.set(1.08, 0.54, 0.72);
      pincerBot.position.set(side * 0.024, -0.012, 0.006);
      thumb.add(pincerBot);
      clawHead.add(thumb);

      return { arm: shoulder, thumb };
    };
    const leftC = makeClaw(-1);
    const rightC = makeClaw(1);
    body.add(leftC.arm, rightC.arm);

    const legsLeft: CrabLegRig[] = [];
    const legsRight: CrabLegRig[] = [];
    const jointGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const femurGeo = new THREE.CylinderGeometry(0.020, 0.024, 0.11, 8);
    const tibiaGeo = new THREE.ConeGeometry(0.021, 0.145, 8);

    const makeLeg = (side: number, zOff: number, splayY: number): CrabLegRig => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.215, 0.125, zOff);
      hip.rotation.y = splayY;
      hip.add(new THREE.Mesh(jointGeo, shellDark));

      const femur = new THREE.Mesh(femurGeo, shellDark);
      femur.position.set(side * 0.048, 0.016, 0);
      femur.rotation.z = -side * 1.24;
      hip.add(femur);

      const knee = new THREE.Group();
      knee.position.set(side * 0.095, 0.032, 0);
      hip.add(knee);
      const kneeBall = new THREE.Mesh(jointGeo, shellMat);
      kneeBall.scale.setScalar(0.92);
      knee.add(kneeBall);

      const tibia = new THREE.Mesh(tibiaGeo, shellMat);
      tibia.rotation.z = Math.PI + side * 0.34;
      tibia.position.set(side * 0.026, -0.068, 0);
      knee.add(tibia);

      body.add(hip);
      return { hip, knee };
    };

    for (let i = 0; i < 3; i++) {
      const zOff = (i - 1) * 0.088;
      const splay = (1 - i) * 0.28;
      legsLeft.push(makeLeg(-1, zOff, -splay));
      legsRight.push(makeLeg(1, zOff, splay));
    }

    const fpGeo = new THREE.CircleGeometry(0.036, 8);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({ color: 0xac8354, transparent: true, opacity: 0.42, depthWrite: false });
    const footprints: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.position.set((i + 1) * 0.18, 0.012, i % 2 === 0 ? -0.08 : 0.08);
      fp.renderOrder = 2;
      root.add(fp);
      footprints.push(fp);
    }

    return {
      root,
      body,
      leftClaw: leftC.arm,
      rightClaw: rightC.arm,
      leftThumb: leftC.thumb,
      rightThumb: rightC.thumb,
      legsLeft,
      legsRight,
      eyelids,
      footprints,
    };
  }

  /** Plump domed fluted pastel pink-and-cream scallop shell with soft contact shadow! */
  private buildScallopShell(): THREE.Group {
    const grp = new THREE.Group();
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf8b2b4, roughness: 0.42 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff3e2, roughness: 0.46 });

    const shad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.38),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(132, 92, 54, 0.36)', 'rgba(132, 92, 54, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shad.rotation.x = -Math.PI / 2;
    shad.position.set(0.02, -0.012, 0.02);
    grp.add(shad);

    // Plump subtle inner dome supporting crisp alternating pink/cream raised scallop flutes!
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), pinkMat);
    dome.scale.set(1.06, 0.42, 0.96);
    dome.position.set(0, -0.008, 0.02);
    dome.castShadow = true;
    grp.add(dome);

    for (let i = -3; i <= 3; i++) {
      const a = i * 0.21;
      const rib = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.28, 8), i % 2 === 0 ? pinkMat : creamMat);
      rib.rotation.x = Math.PI / 2 - 0.14;
      rib.rotation.z = a;
      rib.scale.set(0.86, 1.0, 0.62);
      rib.position.set(Math.sin(a) * 0.052, 0.036, -Math.cos(a) * 0.02);
      rib.castShadow = true;
      grp.add(rib);
    }
    return grp;
  }

  /** Plump tactile 5-arm creamy-sand starfish with beaded dots & grounded contact shadow! */
  private buildStarfish(): THREE.Group {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xf7d798, roughness: 0.62 });
    const dotMat = new THREE.MeshStandardMaterial({ color: 0xfff9e6, roughness: 0.50 });

    const shad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.46),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(132, 92, 54, 0.34)', 'rgba(132, 92, 54, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shad.rotation.x = -Math.PI / 2;
    shad.position.set(0.02, -0.020, 0.02);
    grp.add(shad);

    const center = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), mat);
    center.scale.set(1.12, 0.58, 1.12);
    center.castShadow = true;
    grp.add(center);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.26, 10), mat);
      arm.rotation.z = -Math.PI / 2;
      arm.rotation.y = a;
      arm.scale.set(0.72, 1.0, 1.0);
      arm.position.set(Math.cos(a) * 0.115, 0.008, -Math.sin(a) * 0.115);
      arm.castShadow = true;
      grp.add(arm);

      for (const frac of [0.065, 0.125]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), dotMat);
        dot.position.set(Math.cos(a) * frac, 0.046 - frac * 0.10, -Math.sin(a) * frac);
        grp.add(dot);
      }
    }
    return grp;
  }

  /** Rich ACNH terraced terracotta-cliff grassy tropical islet grounded cleanly at y = 0! */
  private buildDistantIsland(): THREE.Group {
    const grp = new THREE.Group();
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xf4daa6, roughness: 0.86 });
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0xeba56a, roughness: 0.80 });
    const cliffShade = new THREE.MeshStandardMaterial({ color: 0xd4874d, roughness: 0.84 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x7acc54, roughness: 0.68 });
    const grassBright = new THREE.MeshStandardMaterial({ color: 0x94dc5c, roughness: 0.66 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xbe8654, roughness: 0.80 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4baa48, roughness: 0.60 });
    const leafBright = new THREE.MeshStandardMaterial({ color: 0x70ca56, roughness: 0.58 });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xa4dc6c, roughness: 0.60 });

    // Warm compact sandy beach apron hugging the terracotta cliffs (keeps open turquoise bay behind bottle!)
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.05, 0.20, 20), sandMat);
    apron.scale.set(1.38, 1.0, 0.72);
    apron.position.set(0.48, 0.07, 0);
    grp.add(apron);

    const farSpit = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.05, 0.11, 14), sandMat);
    farSpit.scale.set(1.35, 1.0, 0.55);
    farSpit.position.set(2.15, 0.04, -0.32);
    grp.add(farSpit);

    // Sculpted warm ACNH terracotta-ochre tiered coastal cliff blocks
    const cliff1 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 0.78, 11), cliffMat);
    cliff1.scale.set(1.25, 1.0, 0.78);
    cliff1.position.set(-0.28, 0.44, 0);
    grp.add(cliff1);

    const cliff2 = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.06, 0.52, 10), cliffShade);
    cliff2.scale.set(1.22, 1.0, 0.74);
    cliff2.position.set(1.15, 0.30, -0.18);
    grp.add(cliff2);

    const cliff3 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.74, 0.28, 9), cliffMat);
    cliff3.scale.set(1.30, 1.0, 0.68);
    cliff3.position.set(2.35, 0.18, -0.32);
    grp.add(cliff3);

    // Lush rounded grassy meadow caps atop each terraced cliff
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(1.24, 16, 10), grassBright);
    cap1.scale.set(1.24, 0.32, 0.80);
    cap1.position.set(-0.28, 0.84, 0);
    grp.add(cap1);

    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(0.92, 14, 10), grassMat);
    cap2.scale.set(1.20, 0.30, 0.76);
    cap2.position.set(1.15, 0.56, -0.18);
    grp.add(cap2);

    const cap3 = new THREE.Mesh(new THREE.SphereGeometry(0.60, 12, 8), grassMat);
    cap3.scale.set(1.28, 0.26, 0.66);
    cap3.position.set(2.35, 0.33, -0.32);
    grp.add(cap3);

    // Iconic curved ringed coconut palm standing on the left cliff crest
    const palmX = -0.58;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088 - t * 0.02, 0.108 - t * 0.02, 0.22, 8),
        i % 2 === 0 ? trunkMat : cliffShade,
      );
      seg.position.set(palmX + Math.sin(t * 1.1) * 0.16, 0.96 + i * 0.19, 0.06);
      seg.rotation.z = -0.16 - t * 0.14;
      grp.add(seg);
    }
    const crownPos = new THREE.Vector3(palmX + 0.18, 2.06, 0.06);
    for (let i = 0; i < 6; i++) {
      const frond = buildBotanicalPalmFrond(0.92, leafMat, leafBright, spineMat, 6);
      frond.position.copy(crownPos);
      frond.rotation.set(0.06, (i / 6) * Math.PI * 2, -0.10);
      grp.add(frond);
    }
    // Two cute coconuts under the crown
    const cocoMat = new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.78 });
    for (const cx of [-0.07, 0.07]) {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), cocoMat);
      coco.position.set(crownPos.x + cx, crownPos.y - 0.09, crownPos.z + 0.04);
      grp.add(coco);
    }

    // Adorable multi-lobe ACNH rounded green trees stepping down the terraced peninsula
    const addAcnhTree = (tx: number, ty: number, tz: number, sc: number) => {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * sc, 0.11 * sc, 0.44 * sc, 8), trunkMat);
      tr.position.set(tx, ty + 0.22 * sc, tz);
      grp.add(tr);
      const puffs: Array<[number, number, number, number]> = [
        [0, 0.58, 0, 0.34],
        [-0.24, 0.46, 0.06, 0.27],
        [0.24, 0.46, 0.06, 0.27],
        [0, 0.45, 0.18, 0.24],
      ];
      for (const [px, py, pz, r] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r * sc, 10, 8), py > 0.5 ? leafBright : leafMat);
        m.position.set(tx + px * sc, ty + py * sc, tz + pz * sc);
        grp.add(m);
      }
    };
    addAcnhTree(0.45, 0.86, -0.05, 1.06);
    addAcnhTree(1.32, 0.60, -0.16, 0.82);
    addAcnhTree(2.20, 0.36, -0.28, 0.56);

    // Sunny yellow coastal blooms dotting the green grassy bluffs
    const flMat = new THREE.MeshBasicMaterial({ color: 0xffe458 });
    for (const [fx, fy, fz] of [
      [-0.22, 1.04, 0.36],
      [0.06, 1.00, 0.44],
      [0.88, 0.74, 0.22],
      [1.62, 0.68, 0.16],
    ]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.062, 6, 6), flMat);
      fl.position.set(fx, fy, fz);
      grp.add(fl);
    }

    return grp;
  }

  /** Crisp miniature white tropical sailboat sitting right ON the 3D ocean horizon with soft water reflection! */
  private buildSailboat(): THREE.Group {
    const grp = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.16, 0.10, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48 }),
    );
    hull.scale.set(1.52, 1.0, 0.62);
    hull.position.y = 0.04;
    grp.add(hull);

    // Subtle soft white water reflection right below hull
    const refl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.28),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(255, 255, 255, 0.42)', 'rgba(255, 255, 255, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    refl.rotation.x = -Math.PI / 2;
    refl.position.set(0, 0.008, 0.18);
    refl.renderOrder = 3;
    grp.add(refl);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.014, 0.64, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8c3a5, roughness: 0.7 }),
    );
    mast.position.set(0.0, 0.36, 0);
    grp.add(mast);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0.28, 0.02);
    sailShape.lineTo(0, 0.56);
    sailShape.closePath();
    const sail = new THREE.Mesh(
      new THREE.ExtrudeGeometry(sailShape, { depth: 0.014, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 }),
    );
    sail.position.set(0.018, 0.11, -0.007);
    grp.add(sail);

    const jibShape = new THREE.Shape();
    jibShape.moveTo(0, 0);
    jibShape.lineTo(-0.22, 0.02);
    jibShape.lineTo(0, 0.44);
    jibShape.closePath();
    const jib = new THREE.Mesh(
      new THREE.ExtrudeGeometry(jibShape, { depth: 0.012, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.55 }),
    );
    jib.position.set(-0.014, 0.11, -0.006);
    grp.add(jib);
    return grp;
  }

  /** Sculpted corner palm framing: upper-left curved ringed trunk + feathered sunlit fronds on BOTH upper corners! */
  private buildCornerPalm(side: number): THREE.Group {
    const grp = new THREE.Group();
    const leafRich = new THREE.MeshStandardMaterial({ color: 0x52a634, roughness: 0.52, side: THREE.DoubleSide });
    const leafBacklit = new THREE.MeshStandardMaterial({ color: 0x93d442, roughness: 0.46, side: THREE.DoubleSide });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xb4e264, roughness: 0.50, side: THREE.DoubleSide });

    if (side < 0) {
      // Warm sculpted tactile ringed coconut palm trunk curving cleanly up out of the upper-left corner!
      const barkA = new THREE.MeshStandardMaterial({ color: 0xdda876, roughness: 0.76 });
      const barkB = new THREE.MeshStandardMaterial({ color: 0xc68e5c, roughness: 0.80 });
      const ringGeo = new THREE.CylinderGeometry(0.118, 0.132, 0.135, 14);
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const seg = new THREE.Mesh(ringGeo, i % 2 === 0 ? barkA : barkB);
        seg.position.set(-0.18 + t * 0.24, -0.76 + t * 0.90, -0.06);
        seg.rotation.z = -0.28 + t * 0.08;
        grp.add(seg);
      }

      // Lush short-cropped arched fronds tucked neatly along the top-left edge (keeps open cerulean sky behind Logo!)
      const cfgs = [
        { pos: [0.02, 0.02, 0.02], rot: [0.12, -0.06, 0.02], len: 0.58 },
        { pos: [0.08, 0.10, -0.04], rot: [0.06, 0.08, 0.22], len: 0.56 },
        { pos: [-0.02, 0.08, 0.06], rot: [0.18, -0.18, -0.14], len: 0.52 },
      ];
      for (const c of cfgs) {
        const f = buildBotanicalPalmFrond(c.len, leafRich, leafBacklit, spineMat, 7);
        f.position.set(c.pos[0], c.pos[1], c.pos[2]);
        f.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
        grp.add(f);
      }
    } else {
      // Feathered sunlit backlit palm fronds tucked cleanly into the upper-right sky corner (NEVER poking behind Logo!)
      const mirror = new THREE.Group();
      mirror.scale.x = -1;
      const cfgs = [
        { pos: [-0.02, 0.04, 0.02], rot: [0.14, -0.08, -0.14], len: 0.58 },
        { pos: [0.02, -0.08, 0.06], rot: [0.18, -0.14, -0.38], len: 0.54 },
        { pos: [0.04, 0.10, -0.04], rot: [0.06, 0.10, 0.08], len: 0.52 },
      ];
      for (const c of cfgs) {
        const f = buildBotanicalPalmFrond(c.len, leafRich, leafBacklit, spineMat, 7);
        f.position.set(c.pos[0], c.pos[1], c.pos[2]);
        f.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
        mirror.add(f);
      }
      grp.add(mirror);
    }
    return grp;
  }

  setMode(mode: BeachBackdropMode): void {
    this.mode = mode;
    const isLobby = mode === 'lobby';
    this.coasterGroup.visible = isLobby;
    this.bottleGroup.visible = isLobby;
    this.scallop.visible = isLobby;
    this.starfish.visible = isLobby;
    this.crab.root.visible = true;
    this.palmLeft.visible = isLobby;
    this.palmRight.visible = isLobby;
    this.palmShadowMesh.visible = isLobby;
  }

  resize(w: number, h: number): void {
    this.viewW = Math.max(2, Math.round(w));
    this.viewH = Math.max(2, Math.round(h));
    const asp = Math.max(0.4, this.viewW / this.viewH);
    this.bgUniforms.uAspect.value = asp;
    this.camera.aspect = asp;
    this.camera.fov = this.mode === 'lobby' ? 36 : 38;
    this.camera.updateProjectionMatrix();
    this.positionCornerPalms(asp);
  }

  applyWeather(w: BlendedWeather): void {
    // Preserve radiant Pixar turquoise-cerulean palette during bright daytime, while adapting seamlessly to sunset/rain/night!
    const dayBoost = Math.max(0, 1 - w.starStrength * 1.4 - w.petalStrength * 1.1 - w.rainStrength * 1.1);
    const skyTopRef = new THREE.Color('#3b9eff');
    const skyMidRef = new THREE.Color('#74c8ff');
    const skyHorRef = new THREE.Color('#bdeaff');
    const seaDeepRef = new THREE.Color('#198be0');
    const seaMidRef = new THREE.Color('#1cc4cf');
    const seaShallowRef = new THREE.Color('#4decd9');

    this.bgUniforms.uSkyTop.value.copy(w.skyTop).lerp(skyTopRef, dayBoost * 0.72);
    this.bgUniforms.uSkyMid.value.copy(w.skyMid).lerp(skyMidRef, dayBoost * 0.72);
    this.bgUniforms.uSkyHorizon.value.copy(w.skyLow).lerp(skyHorRef, dayBoost * 0.65);
    this.bgUniforms.uCloudTop.value.copy(w.cloudTop);
    this.bgUniforms.uCloudShade.value.copy(w.cloudShade);
    this.bgUniforms.uSunColor.value.copy(w.sunColor);
    this.bgUniforms.uSunPos.value.set(w.sunX, w.sunY);
    this.bgUniforms.uSunStrength.value = w.sunStrength;
    this.bgUniforms.uMoonPos.value.set(w.moonX, w.moonY);
    this.bgUniforms.uMoonStrength.value = w.moonStrength;
    this.bgUniforms.uStarStrength.value = w.starStrength;

    this.oceanUniforms.uSeaDeep.value.copy(w.seaFar).lerp(seaDeepRef, dayBoost * 0.85);
    this.oceanUniforms.uSeaMid.value.copy(w.seaMid).lerp(seaMidRef, dayBoost * 0.88);
    this.oceanUniforms.uSeaShallow.value.copy(w.seaNear).lerp(seaShallowRef, dayBoost * 0.85);
    this.oceanUniforms.uSkyHorizon.value.copy(this.bgUniforms.uSkyHorizon.value);
    this.oceanUniforms.uFoamColor.value.copy(w.foamColor);
    this.oceanUniforms.uSunColor.value.copy(w.sunColor);
    this.oceanUniforms.uNightMix.value = w.starStrength;

    this.bgUniforms.uSeaHorizon.value.copy(this.oceanUniforms.uSeaDeep.value);

    this.wetSandUniforms.uSkyReflect.value.copy(this.bgUniforms.uSkyHorizon.value);
    this.wetSandUniforms.uWetSandBase.value.set('#deb98a').lerp(new THREE.Color('#6b6e8a'), w.starStrength * 0.55);

    this.keyLight.color.copy(w.vistaSunColor);
    this.keyLight.intensity = Math.max(1.10, Math.min(1.82, w.vistaSunInt * 0.74));
    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;
    this.bgUniforms.uTime.value = this.clock;
    this.oceanUniforms.uTime.value = this.clock;
    this.wetSandUniforms.uTime.value = this.clock;
    this.beerLiquidUniforms.uTime.value = this.clock;

    // Gentle living sea-breeze camera drift with EXACT horizon alignment matching ref_3d_beach_lobby_v2!
    if (this.mode === 'lobby') {
      const swayX = Math.sin(this.clock * 0.42) * 0.032;
      const swayY = Math.cos(this.clock * 0.36) * 0.012;
      this.camera.position.set(0.0 + swayX, 0.88 + swayY, 5.45);
      this.camera.lookAt(0.0, 0.80, -4.6);
    } else {
      const swayX = Math.sin(this.clock * 0.35) * 0.05;
      this.camera.position.set(swayX, 1.02, 5.10);
      this.camera.lookAt(0.0, 0.86, -4.6);
    }

    // Project exact 3D ocean horizon point (0, 0, -45) into normalized screen Y so sky meets 3D ocean with ZERO seam!
    this.camera.updateMatrixWorld();
    this.horizonProbe.set(0, 0, -45).project(this.camera);
    this.bgUniforms.uHorizonY.value = THREE.MathUtils.clamp(this.horizonProbe.y * 0.5 + 0.5, 0.25, 0.75);

    // Live effervescent carbonation micro-bubbles streaming continuously up inside the glowing golden beer!
    if (this.bottleGroup.visible) {
      for (let i = 0; i < this.beerBubbleSpecs.length; i++) {
        const b = this.beerBubbleSpecs[i];
        b.y += b.speed * cdt;
        if (b.y > 1.30) {
          b.y = 0.08 + ((b.y - 1.30) % 0.14);
          b.angle = (b.angle + 1.37) % (Math.PI * 2);
        }
        const maxR =
          b.y < 0.84
            ? 0.242
            : b.y < 1.12
              ? THREE.MathUtils.lerp(0.242, 0.150, (b.y - 0.84) / 0.28)
              : THREE.MathUtils.lerp(0.150, 0.086, (b.y - 1.12) / 0.18);
        const rad = maxR * b.radialFrac;
        const wob = Math.sin(this.clock * b.wobbleFreq + b.phase) * b.wobbleAmp;
        const bx = Math.cos(b.angle) * rad + wob;
        const bz = Math.sin(b.angle) * rad + Math.cos(this.clock * b.wobbleFreq * 0.8 + b.phase) * b.wobbleAmp;
        const grow = 0.76 + ((b.y - 0.08) / 1.22) * 0.58;
        const sc = b.size * grow;
        this.bubbleDummy.position.set(bx, b.y, bz);
        this.bubbleDummy.scale.set(sc, sc * 1.10, sc);
        this.bubbleDummy.updateMatrix();
        this.beerBubbles.setMatrixAt(i, this.bubbleDummy.matrix);
      }
      this.beerBubbles.instanceMatrix.needsUpdate = true;
    }

    // Distant sailboat gently gliding & bobbing RIGHT ON the 3D ocean horizon!
    this.sailboat.position.x = 2.95 + Math.sin(this.clock * 0.14) * 0.55;
    this.sailboat.position.y = 0.0 + Math.sin(this.clock * 2.1) * 0.025;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.7) * 0.04;

    // Gentle tropical sea breeze sway on corner botanical palms & foreground dappled shadow
    const swayL = Math.sin(this.clock * 1.15) * 0.028;
    this.palmLeft.rotation.z = swayL;
    this.palmRight.rotation.z = Math.cos(this.clock * 1.08 + 0.5) * 0.028;
    this.palmShadowMesh.rotation.z = swayL * 0.6;

    // Miniature articulated 3D coral crab patrolling smoothly right along the glossy wet shoreline!
    const cycleT = this.clock * 0.26;
    const patrolX = this.mode === 'lobby'
      ? 0.42 + Math.sin(cycleT) * 0.20
      : Math.sin(cycleT) * 0.55;
    const velX = Math.cos(cycleT);
    const moveMag = Math.min(1, Math.abs(velX) * 1.65);
    const shoreZ = this.getShoreZ(patrolX) + 0.62;
    const sandY = this.getSandY(patrolX, shoreZ);

    this.crab.root.position.set(patrolX, sandY + 0.006, shoreZ);
    this.crab.root.rotation.y = -0.14 + Math.cos(patrolX * 1.1) * 0.06;
    this.crab.body.position.y = Math.abs(Math.sin(this.clock * 11.0)) * 0.022 * moveMag;
    this.crab.body.rotation.z = Math.sin(this.clock * 11.0) * 0.055 * moveMag;

    const waveBoost = 1.0 + (1.0 - moveMag) * 0.85;
    this.crab.leftClaw.rotation.z = 0.12 + Math.sin(this.clock * 3.1) * 0.18 * waveBoost;
    this.crab.rightClaw.rotation.z = -0.12 - Math.sin(this.clock * 3.1 + 1.1) * 0.18 * waveBoost;
    this.crab.leftThumb.rotation.z = 0.14 + Math.max(0, Math.sin(this.clock * 4.2)) * 0.24;
    this.crab.rightThumb.rotation.z = -0.14 - Math.max(0, Math.sin(this.clock * 4.2 + 1.3)) * 0.24;

    for (let i = 0; i < 3; i++) {
      const phL = this.clock * 14.0 + i * 2.15;
      const phR = phL + Math.PI;
      const stepL = Math.sin(phL) * moveMag;
      const liftL = Math.max(0, Math.cos(phL)) * moveMag;
      this.crab.legsLeft[i].hip.rotation.z = liftL * 0.34;
      this.crab.legsLeft[i].hip.rotation.y = -(1 - i) * 0.28 + stepL * 0.24;
      this.crab.legsLeft[i].knee.rotation.z = -liftL * 0.28;

      const stepR = Math.sin(phR) * moveMag;
      const liftR = Math.max(0, Math.cos(phR)) * moveMag;
      this.crab.legsRight[i].hip.rotation.z = -liftR * 0.34;
      this.crab.legsRight[i].hip.rotation.y = (1 - i) * 0.28 - stepR * 0.24;
      this.crab.legsRight[i].knee.rotation.z = liftR * 0.28;
    }

    const blinkMod = this.clock % 4.6;
    const blinkAmt = blinkMod < 0.16 ? Math.sin((blinkMod / 0.16) * Math.PI) : 0;
    for (const lid of this.crab.eyelids) {
      lid.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.55, 0.08, blinkAmt);
    }

    const dirSign = velX >= 0 ? 1 : -1;
    for (let i = 0; i < this.crab.footprints.length; i++) {
      this.crab.footprints[i].position.x = -dirSign * (0.28 + i * 0.18);
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    const prevAuto = renderer.autoClear;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.viewW, this.viewH);
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(this.bgScene, this.bgCam);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAuto;
  }
}
