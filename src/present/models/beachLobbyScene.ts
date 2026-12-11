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
import { heightCanvasToNormalTexture } from '../look/materials';
import type { BlendedWeather } from '../look/weather';
import {
  buildAcnhWildflower,
  buildSculptedAcnhSailboat,
  buildSculptedAcnhTerracePair,
  buildSculptedAcnhTreeCrownGeo,
  buildSculptedCrabCarapaceGeo,
  buildSculptedCrabPincerGeo,
  buildSculptedDriftwoodPlankGeo,
  buildSculptedFlutedScallopGeo,
  buildSculptedLimeWedge,
  buildSculptedOrganicStarfishGeo,
  buildSculptedPalmFrond,
  buildSculptedPalmTrunkGeo,
  buildSculptedTaperedTubeGeo,
  getAcnhCliffTextures,
  getAcnhFoliageTextures,
  getAcnhTurfTextures,
  getBeerFoamTextures,
  getCrabCarapaceTextures,
  getDriftwoodTextures,
  getPalmBarkTextures,
  getPalmLeafletTextures,
  getScallopTextures,
  getStarfishTextures,
  makeAcnhMat,
} from './acnhSculpt';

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

  float h = clamp((vLocalPos.y - 0.06) / 1.32, 0.0, 1.0);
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

// Crisp crystal-clear studio glass bottle shader (clean refractive dark-cyan rim + razor studio highlight ribbons, ZERO milky fog!)
const BEER_GLASS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 2.8);

  // Razor-crisp curved studio sunlight reflection ribbons along left & right glass silhouette
  vec3 L1 = normalize(vec3(-0.78, 0.36, 0.50));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 120.0);

  vec3 L2 = normalize(vec3(0.82, 0.24, 0.52));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 140.0) * 0.72;

  // Crisp refractive teal-slate glass edge contour on empty neck & rolled crown lip (reads cleanly even against white clouds!)
  float neckZone = smoothstep(1.36, 1.54, vLocalPos.y);
  float lipRing = smoothstep(1.86, 1.93, vLocalPos.y) * (1.0 - smoothstep(1.945, 1.96, vLocalPos.y));
  float edgeRefract = pow(1.0 - ndv, 2.2) * (0.42 + 0.58 * neckZone);
  float deepRim = pow(1.0 - ndv, 3.8);

  vec3 skyTint = vec3(0.62, 0.86, 0.98);
  vec3 darkGlass = vec3(0.11, 0.30, 0.42);
  vec3 specWhite = vec3(1.0, 0.99, 0.96);
  vec3 baseGlass = mix(skyTint, darkGlass, clamp(edgeRefract * 0.72 + deepRim * 0.55 + lipRing * 0.45, 0.0, 0.92));
  vec3 glassCol = mix(baseGlass, specWhite, clamp(spec1 * 1.15 + spec2 * 0.92 + lipRing * 0.38, 0.0, 1.0));

  float alpha = clamp(
    0.04 + fresnel * (0.46 + neckZone * 0.36) + deepRim * 0.30 + spec1 * 0.92 + spec2 * 0.68 + lipRing * 0.76,
    0.0,
    0.95
  );

  gl_FragColor = vec4(glassCol, alpha);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// PROCEDURAL PBR TEXTURES
// ──────────────────────────────────────────────────────────────────────────────

/** Silky sunlit pastel champagne beach sand + subtle tactile quartz grain NormalMap (ZERO harsh zebra stripes!). */
function makeCreamySandTextures(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d')!;
  const cH = makeCanvas(512, 512);
  const hc = cH.getContext('2d')!;

  ctx.fillStyle = '#f3d9a8';
  ctx.fillRect(0, 0, 512, 512);
  hc.fillStyle = '#808080';
  hc.fillRect(0, 0, 512, 512);

  // Ultra-soft organic low-contrast dune blotches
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

    if (i < 9500) {
      hc.fillStyle = pick > 0.55 ? 'rgba(176,176,176,0.34)' : 'rgba(92,92,92,0.32)';
      hc.fillRect(x, y, 1.5, 1.5);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5.5, 5.5);

  const normalMap = heightCanvasToNormalTexture(cH, 1.35);
  normalMap.repeat.set(5.5, 5.5);
  return { map, normalMap };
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
  ctx.clearRect(0, 0, 256, 256);

  // Artisanal deckle-edge cream cotton paper shape with gentle subtle organic border
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 240, 14);
  ctx.clip();

  const paperG = ctx.createLinearGradient(0, 0, 256, 256);
  paperG.addColorStop(0.0, '#fbf3df');
  paperG.addColorStop(0.55, '#f6ebd0');
  paperG.addColorStop(1.0, '#ebdab7');
  ctx.fillStyle = paperG;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate cotton-paper fiber texture speckles
  let ps = 8123;
  const rnd = () => {
    ps = (ps * 16807) % 2147483647;
    return (ps - 1) / 2147483646;
  };
  for (let i = 0; i < 620; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255, 252, 242, 0.42)' : 'rgba(196, 174, 134, 0.22)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 1.8, 1.8);
  }

  // Soft warm embossed inner border
  ctx.strokeStyle = 'rgba(218, 194, 150, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 228, 10);
  ctx.stroke();

  const cx = 128;
  const cy = 126;
  const sunG = ctx.createRadialGradient(cx, cy - 12, 4, cx, cy, 46);
  sunG.addColorStop(0.0, '#ffc746');
  sunG.addColorStop(1.0, '#ee9b24');
  ctx.fillStyle = sunG;
  ctx.beginPath();
  ctx.arc(cx, cy, 40, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f2a428';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 51, cy + Math.sin(a) * 51);
    ctx.lineTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    ctx.stroke();
  }

  const drawWave = (yBase: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, yBase);
    ctx.bezierCurveTo(72, yBase - 22, 108, yBase + 20, 146, yBase - 6);
    ctx.bezierCurveTo(176, yBase - 22, 202, yBase + 15, 226, yBase);
    ctx.stroke();
  };
  drawWave(156, '#29a99a');
  drawWave(190, '#62c8ba');
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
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

    // 4. SILKY CREAMY-CHAMPAGNE BEACH SAND SLOPE WITH TACTILE QUARTZ NORMAL MAP!
    const sandTex = makeCreamySandTextures();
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
      map: sandTex.map,
      normalMap: sandTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0xf7e1b5,
      roughness: 0.90,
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

    // 7. HERO SCULPTED 3-PLANK WEATHERED DRIFTWOOD COASTER (rounded organic planks + knots + normalMap + sand nestle!)
    const bottleX = -0.34;
    const bottleZ = 0.42;
    const groundY = this.getSandY(bottleX, bottleZ);
    this.coasterGroup = this.buildDriftwoodCoaster();
    this.coasterGroup.position.set(bottleX + 0.03, groundY + 0.004, bottleZ + 0.02);
    this.coasterGroup.rotation.set(0.04, 0.24, -0.02);
    this.scene.add(this.coasterGroup);

    // 8. HERO SLENDER STUDIO-GLASS BACKLIT GOLDEN BEER BOTTLE + 90 FIZZY BUBBLES + SCULPTED JUICY LIME WEDGE!
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.setScalar(0.50);
    this.bottleGroup.position.set(bottleX - 0.02, groundY + 0.044, bottleZ + 0.01);
    this.bottleGroup.rotation.set(0.02, 0.22, -0.105);
    this.scene.add(this.bottleGroup);

    // 9. SCULPTED PEARLESCENT FLUTED SCALLOP SHELL & PLUMP ORGANIC 5-ARM STARFISH tilted cleanly toward camera!
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(0.62);
    this.scallop.position.set(bottleX + 0.27, this.getSandY(bottleX + 0.27, bottleZ + 0.18) + 0.036, bottleZ + 0.18);
    this.scallop.rotation.set(0.74, 0.32, -0.14);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(0.50);
    this.starfish.position.set(bottleX + 0.42, this.getSandY(bottleX + 0.42, bottleZ + 0.22) + 0.022, bottleZ + 0.22);
    this.starfish.rotation.set(0.46, -0.34, 0.14);
    this.scene.add(this.starfish);

    // 10. SCULPTED ACNH ARTICULATED CORAL CRAB ON GLOSSY WET TIDE STRIP (crescent pincers + curved legs + mirror reflection!)
    this.crab = this.buildCoralCrab();
    this.crab.root.scale.setScalar(0.32);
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
    this.palmLeft.position.set(-halfW * 0.96, 2.44, 0.90);
    this.palmRight.position.set(halfW * 1.04, 2.54, 0.90);
  }

  /** Builds a sculpted 3-plank weathered coastal driftwood coaster (organic rounded bevels, wood knots, normalMap, sand nestle & golden backlit glow)! */
  private buildDriftwoodCoaster(): THREE.Group {
    const grp = new THREE.Group();
    const wood = getDriftwoodTextures();
    const plankTints = [0xd8c3a6, 0xceb596, 0xe0ccb2];

    // Soft grounded shadow under the coaster so it sits heavily in the creamy sand
    const baseShad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.62),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(122, 86, 48, 0.44)', 'rgba(122, 86, 48, 0.14)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    baseShad.rotation.x = -Math.PI / 2;
    baseShad.position.set(0.03, 0.002, 0.03);
    baseShad.renderOrder = 1;
    grp.add(baseShad);

    // 3 uniquely sculpted weathered driftwood planks with rounded organic edges, wood grain & slight rustic misalignment!
    const zOffsets = [-0.152, 0.0, 0.154];
    const lengths = [0.68, 0.72, 0.66];
    const widths = [0.132, 0.138, 0.130];
    const thicks = [0.046, 0.050, 0.044];
    const yRot = [0.022, -0.015, 0.026];
    const xJit = [-0.014, 0.008, -0.006];

    for (let i = 0; i < 3; i++) {
      const mat = makeAcnhMat(
        {
          map: wood.map,
          normalMap: wood.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          color: plankTints[i],
          vertexColors: true,
          roughness: 0.84,
        },
        0.05,
        0.08,
      );
      const geo = buildSculptedDriftwoodPlankGeo(lengths[i], widths[i], thicks[i], 11 + i * 7);
      const plank = new THREE.Mesh(geo, mat);
      plank.position.set(xJit[i], 0.008, zOffsets[i]);
      plank.rotation.y = yRot[i];
      plank.castShadow = true;
      plank.receiveShadow = true;
      grp.add(plank);
    }

    // Sculpted weathered cross-battens tucked cleanly underneath the 3 planks
    const battenMat = makeAcnhMat(
      {
        map: wood.map,
        normalMap: wood.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        color: 0xa68968,
        vertexColors: true,
        roughness: 0.88,
      },
      0.04,
      0.08,
    );
    const battenGeo = buildSculptedDriftwoodPlankGeo(0.39, 0.062, 0.024, 41);
    battenGeo.rotateY(Math.PI * 0.5);
    for (const bx of [-0.19, 0.19]) {
      const batten = new THREE.Mesh(battenGeo, battenMat);
      batten.position.set(bx, 0.0, 0);
      batten.castShadow = true;
      grp.add(batten);
    }

    // Soft wind-blown sand drift lip softly nestling the front-left plank edge into the beach!
    const sandDriftMat = makeAcnhMat({ color: 0xf4d7a4, roughness: 0.92 }, 0.03, 0.05);
    for (const [sx, sz, rx, rz] of [
      [-0.24, 0.21, 0.14, 0.06],
      [0.12, 0.22, 0.16, 0.05],
      [-0.31, -0.02, 0.07, 0.14],
    ] as Array<[number, number, number, number]>) {
      const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), sandDriftMat);
      drift.scale.set(rx, 0.022, rz);
      drift.position.set(sx, 0.0, sz);
      drift.receiveShadow = true;
      grp.add(drift);
    }

    // Soft feathered warm amber backlit caustic light pool refracted through the beer bottle onto the driftwood!
    const glowMat = new THREE.MeshBasicMaterial({
      map: makeRadialGlowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.44), glowMat);
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.set(-0.04, 0.060, -0.01);
    glowPlane.renderOrder = 3;
    grp.add(glowPlane);

    return grp;
  }

  private buildBeerBottle(): THREE.Group {
    const grp = new THREE.Group();

    // 1. Classic Slender Long-Neck Beach Lager Glass Bottle (matching ref_3d_beach_lobby_v2 silhouette!)
    const glassPts = [
      new THREE.Vector2(0.008, 0.0),
      new THREE.Vector2(0.228, 0.0),
      new THREE.Vector2(0.244, 0.045),
      new THREE.Vector2(0.244, 0.78),
      new THREE.Vector2(0.236, 0.94),
      new THREE.Vector2(0.186, 1.12),
      new THREE.Vector2(0.126, 1.30),
      new THREE.Vector2(0.102, 1.48),
      new THREE.Vector2(0.095, 1.84),
      new THREE.Vector2(0.114, 1.90),
      new THREE.Vector2(0.112, 1.94),
      new THREE.Vector2(0.094, 1.95),
      new THREE.Vector2(0.078, 1.91),
    ];
    const glassGeo = new THREE.LatheGeometry(glassPts, 40);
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

    // Thick heavy sculpted refractive glass punt base cushion grounding the bottle onto the wood coaster
    const puntPts = [
      new THREE.Vector2(0.008, 0.0),
      new THREE.Vector2(0.226, 0.0),
      new THREE.Vector2(0.240, 0.036),
      new THREE.Vector2(0.236, 0.088),
      new THREE.Vector2(0.185, 0.072),
      new THREE.Vector2(0.008, 0.082),
    ];
    const baseRim = new THREE.Mesh(
      new THREE.LatheGeometry(puntPts, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xd07e14,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.68,
      }),
    );
    baseRim.castShadow = true;
    grp.add(baseRim);

    // 2. Luminous Backlit Golden-Honey Lager Liquid Core!
    const liqPts = [
      new THREE.Vector2(0.008, 0.068),
      new THREE.Vector2(0.220, 0.068),
      new THREE.Vector2(0.224, 0.80),
      new THREE.Vector2(0.214, 0.94),
      new THREE.Vector2(0.166, 1.12),
      new THREE.Vector2(0.112, 1.29),
      new THREE.Vector2(0.094, 1.39),
      new THREE.Vector2(0.008, 1.39),
    ];
    const liqGeo = new THREE.LatheGeometry(liqPts, 36);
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

    // 3. 90 Crisp Effervescent Fizzy Micro-Bubbles streaming gracefully upward inside the golden lager!
    const bubGeo = new THREE.SphereGeometry(1.0, 8, 8);
    const bubMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff5d0,
      emissive: 0xffde88,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const bubCount = 90;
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
        radialFrac: 0.14 + rndB() * 0.76,
        y: 0.09 + rndB() * 1.28,
        speed: 0.20 + rndB() * 0.34,
        size: 0.0032 + Math.pow(rndB(), 1.8) * 0.0072,
        wobbleAmp: 0.005 + rndB() * 0.010,
        wobbleFreq: 2.2 + rndB() * 2.8,
        phase: rndB() * Math.PI * 2,
      });
    }
    grp.add(this.beerBubbles);

    // 4. Sculpted Organic Micro-Bubble Beer Foam Head tucked cleanly INSIDE the slender glass neck!
    const foamTex = getBeerFoamTextures();
    const foamMat = makeAcnhMat(
      {
        map: foamTex.map,
        normalMap: foamTex.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        color: 0xffffff,
        emissive: 0xfff0cc,
        emissiveIntensity: 0.18,
        roughness: 0.62,
      },
      0.06,
      0.06,
    );
    const foamPts = [
      new THREE.Vector2(0.095, 1.375),
      new THREE.Vector2(0.096, 1.405),
      new THREE.Vector2(0.092, 1.462),
      new THREE.Vector2(0.088, 1.492),
      new THREE.Vector2(0.068, 1.508),
      new THREE.Vector2(0.036, 1.512),
      new THREE.Vector2(0.002, 1.504),
    ];
    const foamGeo = new THREE.LatheGeometry(foamPts, 28);
    // Subtle organic foamy bump modulation on the top crest so it looks naturally poured!
    const fPos = foamGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fy = fPos.getY(i);
      const fz = fPos.getZ(i);
      if (fy > 1.45) {
        const ang = Math.atan2(fz, fx);
        const crestWave = (Math.sin(ang * 5.0) * 0.006 + Math.cos(ang * 3.0 + 0.8) * 0.005) * ((fy - 1.45) / 0.062);
        fPos.setY(i, fy + crestWave);
      }
    }
    foamGeo.computeVertexNormals();
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.renderOrder = 5;
    grp.add(foamMesh);

    // 5. Artisanal Deckle-Edged Cotton Paper Sunrise-Wave Label wrapped cleanly around the belly
    const labelGeo = new THREE.CylinderGeometry(0.249, 0.249, 0.44, 32, 1, true, -0.78, 1.56);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      transparent: true,
      roughness: 0.84,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.44;
    labelMesh.renderOrder = 5;
    grp.add(labelMesh);

    // 6. 160 Glistening Flattened Chilled Condensation Micro-Droplets & Tiny Drip Trails clinging to glass!
    const dropGeo = new THREE.SphereGeometry(0.0068, 8, 6);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.02,
      metalness: 0.0,
      transparent: true,
      opacity: 0.66,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const dropCount = 160;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const dummy = new THREE.Object3D();
    let seed = 42421;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const bottleOuterR = (y: number) => {
      if (y < 0.80) return 0.246;
      if (y < 0.94) return THREE.MathUtils.lerp(0.246, 0.238, (y - 0.80) / 0.14);
      if (y < 1.30) return THREE.MathUtils.lerp(0.238, 0.128, (y - 0.94) / 0.36);
      if (y < 1.48) return THREE.MathUtils.lerp(0.128, 0.104, (y - 1.30) / 0.18);
      return 0.097;
    };
    for (let i = 0; i < dropCount; i++) {
      let y = 0.12 + rnd() * 1.56;
      const ang = rnd() * Math.PI * 2;
      // Keep the cotton paper label front crisp & clean
      if (y > 0.20 && y < 0.68 && Math.sin(ang) > 0.24) {
        y = 0.72 + rnd() * 0.76;
      }
      const r = bottleOuterR(y);
      const isTeardrop = i % 7 === 0;
      const sc = isTeardrop ? 0.95 + rnd() * 0.65 : 0.38 + rnd() * 0.72;
      dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      dummy.rotation.set(0, -ang, 0);
      // Flattened hemispherical water beads hugging the curved glass surface!
      dummy.scale.set(sc * 0.38, sc * (isTeardrop ? 1.55 : 1.15), sc * 0.86);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    drops.renderOrder = 7;
    grp.add(drops);

    // 7. TRUE SCULPTED 3D JUICY CRESCENT LIME WEDGE wedged solidly HALFWAY DOWN INTO the glass bottle neck!
    // Lower citrus tip plunges right inside the R=0.095 mouth opening; curved green peel arches gracefully up-right!
    const limeGrp = buildSculptedLimeWedge(0.205, 0.56);
    limeGrp.position.set(0.012, 1.825, 0.008);
    limeGrp.rotation.set(0.12, -0.20, 0.42);
    limeGrp.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.renderOrder = 5;
    });
    grp.add(limeGrp);

    // Subtle crisp glass rim shadow collar right around the bottle neck opening so the glass mouth reads sharply!
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.104, 0.012, 10, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xdaf4ff,
        roughness: 0.08,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.52,
      }),
    );
    rimRing.rotation.x = Math.PI * 0.5;
    rimRing.position.y = 1.925;
    rimRing.renderOrder = 7;
    grp.add(rimRing);

    return grp;
  }

  /** Sculpted Adorable ACNH Coral Crab (heart-oval carapace, true curved crescent pincer claws, curved articulated legs)! */
  private buildCoralCrab(): CrabRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const crabTex = getCrabCarapaceTextures();
    const shellMat = new THREE.MeshPhysicalMaterial({
      map: crabTex.map,
      normalMap: crabTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      vertexColors: true,
      roughness: 0.32,
      clearcoat: 0.38,
      clearcoatRoughness: 0.28,
    });
    const limbMat = makeAcnhMat({ color: 0xf26745, roughness: 0.36 }, 0.09, 0.08);
    const jointMat = makeAcnhMat({ color: 0xd94d2e, roughness: 0.40 }, 0.06, 0.08);
    const clawMat = new THREE.MeshPhysicalMaterial({
      color: 0xf86f49,
      vertexColors: true,
      roughness: 0.30,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
    });
    const bellyMat = makeAcnhMat({ color: 0xfcd5b0, roughness: 0.48 }, 0.06, 0.06);
    const blushMat = makeAcnhMat({ color: 0xffa69e, roughness: 0.52 }, 0.04, 0.04);
    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xfffef8, roughness: 0.14, clearcoat: 0.8 });
    const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x2a1a14, roughness: 0.12, clearcoat: 0.9 });

    // Soft feathered wet-sand contact shadow & glossy coral tide mirror reflection right beneath the crab!
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.60),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(116, 84, 54, 0.36)', 'rgba(116, 84, 54, 0.10)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.008, 0.02);
    shadowDisc.renderOrder = 2;
    root.add(shadowDisc);

    const wetRefl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.48),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(246, 114, 78, 0.36)', 'rgba(246, 114, 78, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    wetRefl.rotation.x = -Math.PI / 2;
    wetRefl.position.set(0, 0.010, 0.18);
    wetRefl.renderOrder = 2;
    root.add(wetRefl);

    // 1. Sculpted Organic Heart-Oval ACNH Carapace + Plump Apricot-Cream Belly
    const carapace = new THREE.Mesh(buildSculptedCrabCarapaceGeo(), shellMat);
    carapace.castShadow = true;
    carapace.receiveShadow = true;
    body.add(carapace);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 12), bellyMat);
    belly.scale.set(1.14, 0.48, 0.86);
    belly.position.set(0, 0.12, 0.05);
    body.add(belly);

    // Soft rosy cheek dimples & crisp cute curved smile nestled snugly on the front brow
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), blushMat);
      cheek.scale.set(1.25, 0.70, 0.45);
      cheek.position.set(side * 0.132, 0.182, 0.214);
      body.add(cheek);
    }
    const smileCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.052, 0.184, 0.236),
      new THREE.Vector3(-0.024, 0.165, 0.246),
      new THREE.Vector3(0.0, 0.160, 0.249),
      new THREE.Vector3(0.024, 0.165, 0.246),
      new THREE.Vector3(0.052, 0.184, 0.236),
    ]);
    const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 12, 0.0105, 8, false), darkMat);
    body.add(smile);

    // 2. Sculpted Tapered Eye Stalks + Glossy Expressive ACNH Eyes with Catchlights
    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1] as const) {
      const stalkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.082, 0.32, 0.095),
        new THREE.Vector3(side * 0.094, 0.375, 0.108),
        new THREE.Vector3(side * 0.102, 0.432, 0.118),
      ]);
      const stalk = new THREE.Mesh(buildSculptedTaperedTubeGeo(stalkCurve, 0.036, 0.024, 8, 10), limbMat);
      stalk.castShadow = true;
      body.add(stalk);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), whiteMat);
      eye.position.set(side * 0.104, 0.448, 0.122);
      eye.castShadow = true;
      body.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), darkMat);
      pupil.position.set(side * 0.104, 0.452, 0.178);
      body.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), whiteMat);
      glint.position.set(side * 0.118, 0.468, 0.204);
      body.add(glint);

      const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), whiteMat);
      glint2.position.set(side * 0.092, 0.438, 0.206);
      body.add(glint2);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.071, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        limbMat,
      );
      lid.position.set(side * 0.104, 0.448, 0.122);
      lid.rotation.x = -Math.PI * 0.55;
      body.add(lid);
      eyelids.push(lid);
    }

    // 3. Sculpted Articulated Arms + TRUE CURVED CRESCENT PINCER CLAWS (crisp unmistakable open V-notch!)
    const makeClaw = (side: -1 | 1): { arm: THREE.Group; thumb: THREE.Group } => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.225, 0.185, 0.115);

      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.075, 0.018, 0.038),
        new THREE.Vector3(side * 0.135, 0.074, 0.062),
      ]);
      const armMesh = new THREE.Mesh(buildSculptedTaperedTubeGeo(armCurve, 0.038, 0.034, 10, 10), jointMat);
      armMesh.castShadow = true;
      shoulder.add(armMesh);

      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.040, 10, 8), limbMat);
      elbow.position.set(side * 0.088, 0.028, 0.044);
      shoulder.add(elbow);

      const clawHead = new THREE.Group();
      clawHead.position.set(side * 0.130, 0.072, 0.058);
      // Both claws held symmetrically outward-upward so the crisp two-jaw V-notch silhouette pops cleanly against the sea!
      clawHead.rotation.set(0.06, side * 0.12, side < 0 ? 0.30 : -0.34);
      clawHead.scale.setScalar(side < 0 ? 1.16 : 1.12);
      shoulder.add(clawHead);

      // 1. Plump rounded coral claw palm joining both opposing pincer fingers seamlessly!
      const palmGeo = new THREE.SphereGeometry(0.066, 14, 12);
      palmGeo.scale(1.14, 1.02, 0.88);
      const palmMesh = new THREE.Mesh(palmGeo, limbMat);
      palmMesh.position.set(side * 0.022, 0.044, 0.014);
      palmMesh.castShadow = true;
      clawHead.add(palmMesh);

      // 2. Sculpted curved OUTER pincer finger
      const outerGeo = buildSculptedCrabPincerGeo(side, false);
      const outerMesh = new THREE.Mesh(outerGeo, clawMat);
      outerMesh.castShadow = true;
      clawHead.add(outerMesh);

      // 3. Sculpted opposing curved INNER pincer finger (articulated snapping jaw forming crisp symmetric V-mouth!)
      const thumb = new THREE.Group();
      thumb.position.set(side * 0.002, 0.056, 0.014);
      const innerGeo = buildSculptedCrabPincerGeo(side, true);
      const innerMesh = new THREE.Mesh(innerGeo, clawMat);
      innerMesh.castShadow = true;
      thumb.add(innerMesh);
      clawHead.add(thumb);

      return { arm: shoulder, thumb };
    };
    const leftC = makeClaw(-1);
    const rightC = makeClaw(1);
    body.add(leftC.arm, rightC.arm);

    // 4. Sculpted Curved Articulated Tapered Walking Legs cleanly resting on the glossy wet sand!
    const legsLeft: CrabLegRig[] = [];
    const legsRight: CrabLegRig[] = [];
    const jointGeo = new THREE.SphereGeometry(0.028, 10, 8);

    const makeLeg = (side: -1 | 1, zOff: number, splayY: number): CrabLegRig => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.235, 0.135, zOff);
      hip.rotation.y = splayY;
      hip.add(new THREE.Mesh(jointGeo, jointMat));

      const femurCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.058, 0.028, 0),
        new THREE.Vector3(side * 0.112, 0.036, 0),
      ]);
      const femur = new THREE.Mesh(buildSculptedTaperedTubeGeo(femurCurve, 0.030, 0.024, 8, 8), jointMat);
      femur.castShadow = true;
      hip.add(femur);

      const knee = new THREE.Group();
      knee.position.set(side * 0.112, 0.036, 0);
      hip.add(knee);
      const kneeBall = new THREE.Mesh(jointGeo, limbMat);
      kneeBall.scale.setScalar(0.95);
      knee.add(kneeBall);

      const tibiaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.044, -0.068, 0.012),
        new THREE.Vector3(side * 0.062, -0.158, 0.020),
      ]);
      const tibia = new THREE.Mesh(buildSculptedTaperedTubeGeo(tibiaCurve, 0.031, 0.015, 10, 8), limbMat);
      tibia.castShadow = true;
      knee.add(tibia);

      body.add(hip);
      return { hip, knee };
    };

    for (let i = 0; i < 3; i++) {
      const zOff = (i - 1) * 0.088;
      const splay = (1 - i) * 0.30;
      legsLeft.push(makeLeg(-1, zOff, -splay));
      legsRight.push(makeLeg(1, zOff, splay));
    }

    // Soft sculpted wet-sand paw prints trailing behind the crab
    const fpGeo = new THREE.CircleGeometry(0.038, 10);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({ color: 0xa47b4e, transparent: true, opacity: 0.44, depthWrite: false });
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

  /** Continuous Parametric Sculpted Fluted Rosy-Ivory Bivalve Scallop Shell (11 sinusoidal ribs, pearlescent sheen)! */
  private buildScallopShell(): THREE.Group {
    const grp = new THREE.Group();
    const tex = getScallopTextures();

    const shad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.42),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(128, 88, 50, 0.36)', 'rgba(128, 88, 50, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shad.rotation.x = -Math.PI / 2 - 0.68;
    shad.position.set(0.02, -0.042, 0.02);
    grp.add(shad);

    const shellMat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.0,
      clearcoat: 0.48,
      clearcoatRoughness: 0.24,
    });
    const shellMesh = new THREE.Mesh(buildSculptedFlutedScallopGeo(0.24), shellMat);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    grp.add(shellMesh);
    return grp;
  }

  /** Continuous Parametric Sculpted Plump 5-Arm Sandy-Cream Sea Star (organic rounded tips & dermal bead NormalMap)! */
  private buildStarfish(): THREE.Group {
    const grp = new THREE.Group();
    const tex = getStarfishTextures();

    const shad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.50, 0.50),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(128, 88, 50, 0.34)', 'rgba(128, 88, 50, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    shad.rotation.x = -Math.PI / 2 - 0.58;
    shad.position.set(0.02, -0.054, 0.02);
    grp.add(shad);

    const starMat = makeAcnhMat(
      {
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        vertexColors: true,
        roughness: 0.68,
      },
      0.08,
      0.08,
    );
    const starMesh = new THREE.Mesh(buildSculptedOrganicStarfishGeo(0.25), starMat);
    starMesh.castShadow = true;
    starMesh.receiveShadow = true;
    grp.add(starMesh);
    return grp;
  }

  /** Authentic ACNH Sculpted Terraced Terracotta-Cliff Tropical Islet (fluted cliffs + overhanging scalloped turf + leaf-textured trees)! */
  private buildDistantIsland(): THREE.Group {
    const grp = new THREE.Group();
    const cliffTex = getAcnhCliffTextures();
    const turfTex = getAcnhTurfTextures();
    const foliageTex = getAcnhFoliageTextures();
    const barkTex = getPalmBarkTextures();
    const leafTex = getPalmLeafletTextures();

    const sandMat = makeAcnhMat({ color: 0xf7dfaa, roughness: 0.86 }, 0.04, 0.06);
    const cliffMat = makeAcnhMat(
      {
        map: cliffTex.map,
        normalMap: cliffTex.normalMap,
        normalScale: new THREE.Vector2(0.46, 0.46),
        vertexColors: true,
        roughness: 0.78,
      },
      0.06,
      0.08,
    );
    const turfMat = makeAcnhMat(
      {
        map: turfTex.map,
        normalMap: turfTex.normalMap,
        normalScale: new THREE.Vector2(0.40, 0.40),
        vertexColors: true,
        roughness: 0.70,
      },
      0.10,
      0.07,
    );
    const canopyMat = makeAcnhMat(
      {
        map: foliageTex.map,
        normalMap: foliageTex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        vertexColors: true,
        roughness: 0.66,
      },
      0.10,
      0.08,
    );
    const trunkMat = makeAcnhMat(
      {
        map: barkTex.map,
        normalMap: barkTex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        vertexColors: true,
        roughness: 0.82,
      },
      0.06,
      0.08,
    );
    const treeWoodMat = makeAcnhMat({ color: 0xb67b4b, roughness: 0.82 }, 0.06, 0.08);
    const palmLeafMat = makeAcnhMat(
      {
        map: leafTex.map,
        normalMap: leafTex.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        vertexColors: true,
        emissive: new THREE.Color(0x3a6e10),
        emissiveIntensity: 0.16,
        roughness: 0.50,
        side: THREE.DoubleSide,
      },
      0.08,
      0.06,
    );
    const spineMat = makeAcnhMat({ color: 0x9cd85c, roughness: 0.56 }, 0.05, 0.05);

    // Warm silky-smooth golden-sand coastal beach apron hugging the rounded terracotta bluffs
    const apronGeo = new THREE.SphereGeometry(2.18, 48, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    apronGeo.scale(1.22, 0.11, 0.70);
    const apron = new THREE.Mesh(apronGeo, sandMat);
    apron.position.set(0.42, 0.0, 0.04);
    grp.add(apron);

    const farSpitGeo = new THREE.SphereGeometry(1.18, 36, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    farSpitGeo.scale(1.36, 0.085, 0.54);
    const farSpit = new THREE.Mesh(farSpitGeo, sandMat);
    farSpit.position.set(2.22, 0.0, -0.32);
    grp.add(farSpit);

    // 3 Terraced Sculpted ACNH Coastal Bluffs (fluted terracotta cliff walls + overhanging scalloped clover turf caps!)
    const terraces: Array<{ x: number; z: number; rx: number; rz: number; h: number; ribs: number; seed: number }> = [
      { x: -0.30, z: 0.0, rx: 1.48, rz: 0.96, h: 0.86, ribs: 14, seed: 3 },
      { x: 1.16, z: -0.18, rx: 1.08, rz: 0.78, h: 0.58, ribs: 12, seed: 9 },
      { x: 2.38, z: -0.32, rx: 0.74, rz: 0.54, h: 0.34, ribs: 10, seed: 17 },
    ];
    for (const tc of terraces) {
      const { cliffGeo, turfGeo } = buildSculptedAcnhTerracePair(tc.rx, tc.rz, tc.h, tc.ribs, tc.seed);
      const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
      cliffMesh.position.set(tc.x, 0.02, tc.z);
      const turfMesh = new THREE.Mesh(turfGeo, turfMat);
      turfMesh.position.set(tc.x, 0.02, tc.z);
      grp.add(cliffMesh, turfMesh);
    }

    // Iconic Curved Sculpted Ringed Coconut Palm perched on the left bluff crest!
    const palmX = -0.62;
    const palmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(palmX, 0.94, 0.08),
      new THREE.Vector3(palmX + 0.06, 1.34, 0.10),
      new THREE.Vector3(palmX + 0.16, 1.74, 0.10),
      new THREE.Vector3(palmX + 0.22, 2.08, 0.08),
    ]);
    const palmTrunk = new THREE.Mesh(buildSculptedPalmTrunkGeo(palmCurve, 0.118, 0.068, 7, 12, 0.14), trunkMat);
    grp.add(palmTrunk);

    const crownPos = palmCurve.getPointAt(1.0);
    for (let i = 0; i < 6; i++) {
      const frond = buildSculptedPalmFrond(0.98, palmLeafMat, spineMat, 7, 1.08);
      frond.position.copy(crownPos);
      frond.rotation.set(0.08, (i / 6) * Math.PI * 2 + 0.22, -0.06);
      grp.add(frond);
    }
    const cocoMat = makeAcnhMat({ color: 0x996439, roughness: 0.74 }, 0.06, 0.08);
    for (const [cx, cy, cz] of [
      [-0.08, -0.09, 0.06],
      [0.08, -0.08, 0.05],
      [0.0, -0.11, -0.06],
    ] as Array<[number, number, number]>) {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), cocoMat);
      coco.scale.set(0.94, 1.08, 0.94);
      coco.position.set(crownPos.x + cx, crownPos.y + cy, crownPos.z + cz);
      grp.add(coco);
    }

    // Adorable Sculpted ACNH Broadleaf Trees stepping down the terraced peninsula (flared trunks + bumpy leaf-textured crowns!)
    const addAcnhTree = (tx: number, ty: number, tz: number, sc: number, seed: number) => {
      const trPts = [
        new THREE.Vector2(0.14 * sc, 0),
        new THREE.Vector2(0.10 * sc, 0.12 * sc),
        new THREE.Vector2(0.085 * sc, 0.34 * sc),
        new THREE.Vector2(0.105 * sc, 0.48 * sc),
      ];
      const tr = new THREE.Mesh(new THREE.LatheGeometry(trPts, 12), treeWoodMat);
      tr.position.set(tx, ty, tz);
      grp.add(tr);

      const crown = new THREE.Mesh(buildSculptedAcnhTreeCrownGeo(sc, seed), canopyMat);
      crown.position.set(tx, ty + 0.08 * sc, tz);
      grp.add(crown);
    };
    addAcnhTree(0.46, 0.88, -0.06, 1.12, 1);
    addAcnhTree(1.36, 0.62, -0.18, 0.86, 5);
    addAcnhTree(2.26, 0.38, -0.30, 0.60, 11);

    // Sculpted Fluffy ACNH Shrubs & 5-Petal Sunny Yellow Coastal Wildflowers dotting the green bluffs!
    for (const [bx, by, bz, bs] of [
      [-0.08, 0.96, 0.42, 0.42],
      [0.86, 0.72, 0.24, 0.34],
      [1.76, 0.56, 0.12, 0.28],
    ] as Array<[number, number, number, number]>) {
      const bush = new THREE.Mesh(buildSculptedAcnhTreeCrownGeo(bs, bx * 7), canopyMat);
      bush.scale.set(1.15, 0.72, 1.0);
      bush.position.set(bx, by - 0.12 * bs, bz);
      grp.add(bush);
    }

    const flowers: Array<[number, number, number, number, number]> = [
      [-0.28, 1.05, 0.44, 0xffe456, 1.05],
      [-0.02, 1.01, 0.54, 0xfffaf0, 0.88],
      [0.72, 0.78, 0.30, 0xffe456, 0.92],
      [1.58, 0.68, 0.18, 0xffd5e4, 0.82],
    ];
    for (const [fx, fy, fz, col, fsc] of flowers) {
      const fl = buildAcnhWildflower(col, 0xff9a34);
      fl.position.set(fx, fy, fz);
      fl.scale.setScalar(fsc);
      grp.add(fl);
    }

    return grp;
  }

  /** Sculpted Double-Ended ACNH Sailboat with Wind-Billowed 3D Cloth Sails sitting right ON the 3D ocean horizon! */
  private buildSailboat(): THREE.Group {
    const grp = buildSculptedAcnhSailboat({
      stripeColor: 0x3ec2b8,
      jibColor: 0xf4f9ff,
      flagColor: 0xff7b63,
    });

    // Soft sunlit white water reflection right beneath the curved keel
    const refl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.30),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(255, 255, 255, 0.46)', 'rgba(255, 255, 255, 0.08)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    refl.rotation.x = -Math.PI / 2;
    refl.position.set(0, 0.008, 0.18);
    refl.renderOrder = 3;
    grp.add(refl);
    return grp;
  }

  /** Lush Sculpted Botanical Corner Palms: continuous curved ringed coconut bark trunk + broad backlit V-folded fronds! */
  private buildCornerPalm(side: number): THREE.Group {
    const grp = new THREE.Group();
    const leafTex = getPalmLeafletTextures();
    const barkTex = getPalmBarkTextures();

    const leafMat = makeAcnhMat(
      {
        map: leafTex.map,
        normalMap: leafTex.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        vertexColors: true,
        emissive: new THREE.Color(0x4a7d12),
        emissiveIntensity: 0.24, // warm backlit sunlit tropical leaf translucency!
        roughness: 0.44,
        side: THREE.DoubleSide,
      },
      0.10,
      0.06,
    );
    const spineMat = makeAcnhMat({ color: 0xa4df56, roughness: 0.48 }, 0.06, 0.05);

    if (side < 0) {
      // Continuous sculpted ringed coconut palm trunk curving gracefully into the upper-left corner (ZERO Lego cans!)
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, -0.88, -0.06),
        new THREE.Vector3(-0.14, -0.48, -0.05),
        new THREE.Vector3(-0.04, -0.10, -0.03),
        new THREE.Vector3(0.06, 0.26, -0.01),
      ]);
      const barkMat = makeAcnhMat(
        {
          map: barkTex.map,
          normalMap: barkTex.normalMap,
          normalScale: new THREE.Vector2(1.0, 1.0),
          vertexColors: true,
          roughness: 0.80,
        },
        0.06,
        0.08,
      );
      const trunk = new THREE.Mesh(buildSculptedPalmTrunkGeo(trunkCurve, 0.142, 0.118, 9, 18, 0.14), barkMat);
      grp.add(trunk);

      // Broad silky sunlit arched botanical palm fronds framing the top-left azure sky (leaves open sky for Logo!)
      const cfgs = [
        { pos: [0.02, 0.06, 0.02], rot: [0.16, -0.08, -0.06], len: 0.66, pairs: 9, sc: 1.05 },
        { pos: [0.06, 0.14, -0.04], rot: [0.08, 0.10, 0.16], len: 0.62, pairs: 8, sc: 1.0 },
        { pos: [-0.04, 0.02, 0.08], rot: [0.22, -0.20, -0.24], len: 0.56, pairs: 8, sc: 0.96 },
      ];
      for (const c of cfgs) {
        const f = buildSculptedPalmFrond(c.len, leafMat, spineMat, c.pairs, c.sc);
        f.position.set(c.pos[0], c.pos[1], c.pos[2]);
        f.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
        grp.add(f);
      }
    } else {
      // Broad silky backlit tropical palm fronds framing the upper-right sky cleanly (ZERO overlap with Logo!)
      const mirror = new THREE.Group();
      mirror.scale.x = -1;
      const cfgs = [
        { pos: [-0.02, 0.08, 0.02], rot: [0.16, -0.08, -0.02], len: 0.64, pairs: 9, sc: 1.06 },
        { pos: [0.02, -0.04, 0.06], rot: [0.22, -0.14, -0.34], len: 0.56, pairs: 8, sc: 1.00 },
        { pos: [0.04, 0.16, -0.04], rot: [0.08, 0.10, 0.14], len: 0.56, pairs: 8, sc: 0.98 },
      ];
      for (const c of cfgs) {
        const f = buildSculptedPalmFrond(c.len, leafMat, spineMat, c.pairs, c.sc);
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

    // Live effervescent carbonation micro-bubbles streaming continuously up inside the slender glowing golden beer!
    if (this.bottleGroup.visible) {
      for (let i = 0; i < this.beerBubbleSpecs.length; i++) {
        const b = this.beerBubbleSpecs[i];
        b.y += b.speed * cdt;
        if (b.y > 1.37) {
          b.y = 0.09 + ((b.y - 1.37) % 0.14);
          b.angle = (b.angle + 1.37) % (Math.PI * 2);
        }
        const maxR =
          b.y < 0.80
            ? 0.200
            : b.y < 1.12
              ? THREE.MathUtils.lerp(0.200, 0.146, (b.y - 0.80) / 0.32)
              : THREE.MathUtils.lerp(0.146, 0.080, (b.y - 1.12) / 0.25);
        const rad = maxR * b.radialFrac;
        const wob = Math.sin(this.clock * b.wobbleFreq + b.phase) * b.wobbleAmp;
        const bx = Math.cos(b.angle) * rad + wob;
        const bz = Math.sin(b.angle) * rad + Math.cos(this.clock * b.wobbleFreq * 0.8 + b.phase) * b.wobbleAmp;
        const grow = 0.72 + ((b.y - 0.09) / 1.28) * 0.62;
        const sc = b.size * grow;
        this.bubbleDummy.position.set(bx, b.y, bz);
        this.bubbleDummy.scale.set(sc, sc * 1.14, sc);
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
    this.crab.leftClaw.rotation.z = 0.14 + Math.sin(this.clock * 3.1) * 0.16 * waveBoost;
    this.crab.rightClaw.rotation.z = -0.10 - Math.sin(this.clock * 3.1 + 1.1) * 0.16 * waveBoost;
    // Open inner jaw OUTWARD away from outer jaw (negative Z on left claw, positive Z on right claw -> always crisp V-notch!)
    this.crab.leftThumb.rotation.z = -(0.08 + Math.max(0, Math.sin(this.clock * 4.2)) * 0.22);
    this.crab.rightThumb.rotation.z = 0.08 + Math.max(0, Math.sin(this.clock * 4.2 + 1.3)) * 0.22;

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
