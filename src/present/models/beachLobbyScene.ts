// Dedicated Live 3D Beach Diorama for 《满杯海风》 (Brim & Breeze)
// Faithfully reconstructed in real-time Three.js + GLSL from 3D concept art `ref_3d_beach_lobby_v2`:
// - Unified 3D camera + horizon math (0.0px seam; distant island & sailboat sit directly ON the 3D ocean!)
// - Properly sRGB-encoded (`#include <colorspace_fragment>`) sunlit azure sky + sculpted flat-bottomed ACNH clouds
// - Real 3D perspective turquoise-aquamarine lagoon plane with genuine foreshortened hexagonal Voronoi caustics
//   and organic curved lacy shoreline surf foam
// - Silky creamy-champagne beach sand with glossy sky-reflecting wet-sand tide strip & dappled palm frond shadow
// - Rustic 3-plank weathered driftwood coaster + soft golden backlit caustic pool + studio-glass backlit golden beer
//   bottle (90 rising micro-bubbles, 160 condensation drops, foam meniscus, lime wedge, screen-printed crest)
//   flanked by a plump pink-ivory fluted scallop shell & cream starfish
// - Miniature anatomically intact articulated coral crab patrolling the wet tide with mirror reflection & footprints
// - Aspect-adaptive upper-left ringed palm trunk + feathered backlit botanical palm fronds on BOTH upper corners!

import * as THREE from 'three';
import { makeCanvas } from '../../platform/index';
import { heightCanvasToNormalTexture, makePalmShadowTexture } from '../look/materials';
import type { BlendedWeather } from '../look/weather';
import { BeachCrabActor } from './animalActors3d';
import {
  buildAcnhWildflowerGeo,
  buildSculptedAcnhSailboat,
  buildSculptedAcnhTerracePair,
  buildSculptedAcnhTreeCrownGeo,
  buildSculptedCoastalBoulderGeo,
  buildSculptedDriftwoodPlankGeo,
  buildSculptedFlutedScallopGeo,
  buildSculptedHardwoodTrunkGeo,
  buildSculptedLimeWedge,
  buildSculptedOrganicStarfishGeo,
  buildSculptedPalmFrond,
  buildSculptedPalmFrondGeos,
  buildSculptedPalmTrunkGeo,
  buildSculptedTropicalBushGeo,
  getAcnhCliffTextures,
  getAcnhFoliageTextures,
  getAcnhTurfTextures,
  getBeerFoamTextures,
  getDriftwoodTextures,
  getPalmBarkTextures,
  getPalmLeafletTextures,
  getScallopTextures,
  getStarfishTextures,
  makeAcnhMat,
  mergeSculptedGeos,
  placeSculptedGeo,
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
  // Break the repetitive silhouette with small sunlit turrets and a wispy underside.
  float skirt = sin(q.x * 12.0) * 0.027 + sin(q.x * 22.0 + 0.7) * 0.018;
  vec2 curl = vec2(sin(q.x*19.0+q.y*12.0),cos(q.x*31.0-q.y*13.0));
  d += .012*curl.x + .007*curl.y;
  d = min(d, length((q - vec2(0.66, 0.13)) * vec2(1.75, 2.0)));
  d = min(d, length((q - vec2(-0.37, 0.24)) * vec2(1.52, 1.95)));
  d += skirt * 0.52;
  float flatBottom = smoothstep(-0.25, -0.13, q.y + skirt);
  shade = clamp(0.22 + 0.71 * smoothstep(-0.19, 0.28, q.y + skirt - q.x * 0.09)
    + smoothstep(0.19, 0.41, d) * 0.19, 0.0, 1.0);
  // Overlapping scallops turn toward a high left light.
  float roll = sin(q.x*12.8 + q.y*4.3 + skirt*8.0)*.5+.5;
  float fringe = smoothstep(.26,.39,d);
  shade = clamp(shade*.82 + .16*roll + .11*fringe - .18*(1.0-flatBottom),0.,1.);
  return (1.0 - smoothstep(0.365, 0.418, d)) * flatBottom;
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
    float halo = exp(-sd * 5.0) * 0.22 + exp(-sd * 24.0) * 1.28;
    float disc = (1.0 - smoothstep(0.023, 0.025, sd)) * aboveHor;
    sky += uSunColor * halo * uSunStrength * (0.35 + 0.65 * aboveHor);
    sky = mix(sky, uSunColor * 2.2, disc * min(1.0, uSunStrength * 2.35));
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
  float drift = uTime * 0.0038;
  vec2 cp = vec2((uv.x - 0.5) * max(0.85, uAspect * 1.28), uv.y - hor);
  float cl = 0.0;
  float cShade = 1.0;
  float sh = 1.0;

  // Upper-left cozy cumulus peeking behind left palm trunk
  float c1 = puffCloud(cp, vec2(mod(-0.28 + drift * 0.35 + 0.9, 1.8) - 0.9, 0.36), 0.145, sh);
  if (c1 > cl) { cl = c1; cShade = sh; }
  // Lower-left airy puff gently above the distant green islet
  float c2 = puffCloud(cp, vec2(mod(-0.19 + drift * 0.28 + 0.9, 1.8) - 0.9, 0.058), 0.060, sh);
  if (c2 > cl) { cl = c2; cShade = sh; }
  // Right-horizon billowing cloud bank rising behind the sailboat
  float c3 = puffCloud(cp, vec2(mod(0.22 + drift * 0.32 + 0.9, 1.8) - 0.9, 0.053), 0.081, sh);
  if (c3 > cl) { cl = c3; cShade = sh; }
  // Upper-right wispy puff near top-right fronds
  float c4 = puffCloud(cp, vec2(mod(0.34 + drift * 0.42 + 0.9, 1.8) - 0.9, 0.33), 0.100, sh);
  if (c4 > cl) { cl = c4; cShade = sh; }

  // The low trade-wind bank has its own silhouette and slower parallax.
  float a = cp.x * 18.0 - uTime * 0.008;
  float bank = 0.008 + 0.006 * sin(a) + 0.004 * sin(2.6*a + 1.7) + 0.002 * sin(a*6.0);
  sky = mix(sky, uCloudTop, (1.0 - smoothstep(bank, bank+0.012, cp.y)) * 0.48 * (1.0 - uStarStrength));
  vec3 cloudCol = mix(uCloudShade * vec3(.74,.82,.98), uCloudTop, cShade);
  float nightDim = mix(1.0, 0.48, uStarStrength);
  sky = mix(sky, cloudCol * nightDim, cl * smoothstep(-0.01, 0.04, cp.y) * 0.94);

  // Soft sunlit coastal atmospheric mist just above horizon
  sky = mix(sky, mix(uSkyHorizon, vec3(0.95, 0.99, 1.0), 0.22 * (1.0 - uStarStrength)), exp(-t * 14.0) * 0.22 * aboveHor);

  // Below horizon fallback matches deep sea horizon color seamlessly (3D ocean plane renders cleanly over this!)
  vec3 outCol = mix(uSeaHorizon, sky, aboveHor);

  gl_FragColor = vec4(outCol, 1.0);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// 2. REAL 3D PERSPECTIVE TURQUOISE LAGOON SHADER (World-space Voronoi Caustics + Curving Surf Foam!)
// ──────────────────────────────────────────────────────────────────────────────
const skyTopRef = new THREE.Color('#3b9eff');
const skyMidRef = new THREE.Color('#74c8ff');
const skyHorRef = new THREE.Color('#bdeaff');
const seaDeepRef = new THREE.Color('#226eb6');
const seaMidRef = new THREE.Color('#1ba9bd');
const seaShallowRef = new THREE.Color('#4bdbcc');

const wetShade = new THREE.Color('#6b6e8a');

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
uniform float uLightX;
uniform float uGlitter;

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
  float midT = smoothstep(0.012, 0.195, depthT);
  float farT = smoothstep(0.18, 0.78, depthT);

  // Luminous sunlit Caribbean turquoise gradient (linear space!)
  vec3 shallowTint = mix(uSeaShallow, vec3(0.61, 0.84, 0.62), 0.30 * (1.0 - uNightMix));
  vec3 col = mix(shallowTint, uSeaMid, midT);
  col = mix(col, uSeaDeep, farT);

  // Vary the scale along the viewing ray to keep short glitter strokes legible at the horizon.
  float rangeZ = max(0.1, cameraPosition.z - wz);
  vec2 uvSea = vec2((wx-cameraPosition.x)/rangeZ, 1.0/rangeZ);
  float swell = noise(vec2(wx * 0.86 + uTime * 0.06, wz * 0.78 - uTime * 0.21));
  vec2 flow = uvSea * vec2(55.0, 274.0) + vec2(uTime * 0.08, uTime * 0.46);
  float cap = noise(flow + vec2(swell * 0.5, swell));
  float ripple = noise(flow * vec2(2.1, 3.5) - vec2(0.1, uTime * 0.65));
  col *= 0.72 + 0.27 * swell + 0.20 * cap;
  // Bands of darker water curl over sunlit sandbars.
  float ridge = sin(wz*2.54 + wx*0.69 - uTime*.94 + swell*4.1) * .5 + .5;
  col *= 1.0 - .17 * ridge * (1.0-farT);
  col += uSeaShallow * smoothstep(.84,1.,ridge) * (.06+.13*cap) * (1.-farT);
  col = mix(col, uSkyHorizon, 0.12 * smoothstep(0.50, 0.88, cap) * smoothstep(0.4, 3.0, seaDist));

  // One refracted, broken caustic layer under the water, fading before the deep channel.
  float causticZone = smoothstep(0.18, 1.3, seaDist) * (1.0 - smoothstep(2.8, 9.0, seaDist));
  if (causticZone > 0.005) {
    vec2 p = vec2(wx * 1.62, wz * 1.33 - uTime * 0.12);
    p += vec2(swell, cap * 0.21 + 0.13*sin(wx*5.0 + uTime)) * 0.57;
    float edge = voronoiEdge(p, uTime * 0.62);
    float lace = (1.0 - smoothstep(0.008, 0.095, edge)) * (0.27 + 0.73*smoothstep(0.22, 0.74, ripple));
    col += vec3(0.84, 1.0, 0.76) * lace * causticZone * (1.0 - uNightMix) * 0.42;
  }

  float path = exp(-pow(abs(uvSea.x-uLightX) / (0.020 + uvSea.y * 0.26), 2.0));
  float glints = smoothstep(0.76,0.87, ripple * 0.71 + cap * 0.29);
  float sunTrail = noise(flow * vec2(2.5,6.2) + vec2(cap*2.0,uTime*1.21));
  float twinkle = smoothstep(.59,.81,sunTrail + .10*ripple) * smoothstep(.25,.73,cap);
  vec3 skyGlint = mix(uSunColor, vec3(0.63,0.84,1.0), uNightMix);
  col += skyGlint * (path * (0.096 + twinkle*1.35) + glints * (0.27 + path * 2.1)) * uGlitter * smoothstep(0.10, 1.65, seaDist);

  // A thin scalloped lip, draining holes and a second broken wave.
  float laceNoise = fbm(vec2(wx * 3.1 + uTime * 0.20, seaDist * 3.8 - uTime * 0.36));
  float foamWave = seaDist + (laceNoise - 0.5) * 0.44 + sin(wx * 5.0 + uTime) * 0.065;
  float mainLip = smoothstep(-0.01, 0.04, foamWave) * (1.0 - smoothstep(0.10, 0.57, foamWave));
  float holes = noise(vec2(wx * 18.0, seaDist * 9.0 - uTime * 0.58));
  float lacyCut = mainLip * (1.0 - 0.79 * smoothstep(0.40, 0.67, holes) * smoothstep(0.1, 0.3, foamWave));
  float breaker = abs(foamWave - 0.98 + sin(wx*4.2 + uTime*0.7)*0.14);
  float foamAmt = clamp(lacyCut + (1.0 - smoothstep(0.015,0.12,breaker)) * smoothstep(0.37,0.64,laceNoise)*0.65, 0.0,1.0);
  float froth = noise(vec2(wx*33.,wz*38.+uTime*1.48)+laceNoise*3.);
  float flecks = smoothstep(.63,.78,froth)*smoothstep(.35,.58,holes);
  foamAmt = clamp(foamAmt + .74*flecks*(1.-smoothstep(.24,1.08,foamWave))
       *smoothstep(-.09,.06,foamWave),0.,1.);
  // A warm, translucent film shows the bottom through the holes in the receding wave.
  float bottom = (1.-smoothstep(.02,1.24,foamWave)) * (1.-uNightMix);
  col = mix(col, vec3(.92,.65,.41)*uFoamColor, bottom*(.66+.18*holes));
  float rim = 1.-smoothstep(.015,.05,abs(foamWave-.045));
  float tuft = smoothstep(.27,.68,laceNoise+.3*froth) * (1.-smoothstep(.12,.47,foamWave));
  col = mix(col, uFoamColor*(.87 + .34*froth + .33*tuft + .17*rim), foamAmt);

  // Soft atmospheric perspective blending cleanly into the sky horizon at z -> -45!
  float horFog = smoothstep(0.42, 1.0, clamp(seaDist / 41.0, 0.0, 1.0));
  col = mix(col, mix(uSeaDeep, uSkyHorizon, 0.32), horFog * 0.65);

  // Water strictly begins INSIDE/BEHIND the white lacy surf lip (ZERO raw blue hairline ahead of foam!)
  float waterAlpha = smoothstep(0.05, 0.23, foamWave);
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
  float tide = .08*sin(wx*5.1 + uTime*.75)+.034*sin(wx*13.0+uTime*.31);
  float band = smoothstep(-0.28, 0.01, shoreDist) * (1.0 - smoothstep(.72, 1.06, shoreDist + tide));
  if (band < 0.01) discard;

  // Slightly wider reflective mirror tide pool on the right side (under our coral crab, like ref_3d_beach_lobby_v2!)
  float rightPool = smoothstep(-0.4, 0.55, wx) * 0.35 + 0.65;
  float sheen = smoothstep(0.0, 0.65, 1.0 - abs(shoreDist - 0.32) * 1.15);
  float wash = .5+.5*sin(52.*shoreDist + 3.4*sin(wx*8.0) + uTime * 1.4);
  float edge = exp(-abs(shoreDist+tide-.71)*72.);
  vec3 col = mix(uWetSandBase, uSkyReflect, 0.11 + sheen * (0.26 + .024*wash));
  col += uSkyReflect * (.25*edge + .03*pow(wash,12.)*sheen);
  float alpha = band * rightPool * 0.66;

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// ──────────────────────────────────────────────────────────────────────────────
// 4. BACKLIT TRANSLUCENT HONEY-AMBER BEER LIQUID + STUDIO GLASS SHADERS (with sRGB colorspace!)
// ──────────────────────────────────────────────────────────────────────────────
// One turned profile drives the wall, drink, bubbles and condensation. The raised
// crown bead sits over a smaller retaining ring, separated by a shallow groove.
const LAGER_PROFILE: [number, number][] = [
  [.227, .000], [.243, .006], [.253, .019], [.257, .034],
  [.257, .062], [.254, .083], [.254, .98],
  [.253, 1.025], [.248, 1.070], [.236, 1.104], [.216, 1.137],
  [.181, 1.171], [.155, 1.197], [.141, 1.221], [.135, 1.248],
  [.120, 1.365], [.094, 1.680], [.088, 1.803],
  [.091, 1.824], [.105, 1.835], [.109, 1.849], [.106, 1.861],
  [.092, 1.876], [.091, 1.887], [.106, 1.899], [.112, 1.918],
  [.108, 1.935], [.099, 1.947], [.089, 1.950],
];
const FILL_HEIGHT = 1.54;
const WALL = .013;
const FILL_BASE = .076;
function lagerRadius(height: number): number {
  const p = LAGER_PROFILE;
  for (let i = 1; i < p.length; i++) {
    if (height > p[i][1]) continue;
    const [r, y] = p[i - 1];
    return r + (height - y) * (p[i][0] - r) / (p[i][1] - y);
  }
  return p[p.length - 1][0];
}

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
uniform float uNightMix;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;
uniform float uTime;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 1.9);

  float h = clamp((vLocalPos.y - .076) / 1.464, 0.0, 1.0);
  // Pale malt core, warmer on the far edges and at the heel.
  vec3 deep = vec3(.30, .073, .002);
  vec3 gold = mix(vec3(.91,.365,.011), vec3(1.18,.616,.054), smoothstep(.0,.84,h));
  float edge = pow(1. - ndv, .65);
  vec3 col = mix(gold, deep, edge*.92);
  float sun = smoothstep(.085, .18, vLocalPos.y);
  vec3 glint = vec3(.21,.162,.024) * (.76 + .24*sin(vLocalPos.x * 13. + uTime*.73));
  col += glint * pow(ndv, 2.) * (1.65 - sun*.81);
  col = mix(col,vec3(1.1,.796,.185),.58*smoothstep(.93,1.,h));
  col *= mix(vec3(1.), vec3(.45,.48,.72), uNightMix);
  float alpha = mix(.955,.996,fresnel);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`;

// Crisp crystal-clear studio glass bottle shader (clean refractive dark-cyan rim + razor studio highlight ribbons, ZERO milky fog!)
const BEER_GLASS_FRAG = /* glsl */ `
precision highp float;
uniform float uNightMix;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(vViewDir);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndv, 1.72);

  // Razor-crisp curved studio sunlight reflection ribbons along left & right glass silhouette
  vec3 L1 = normalize(vec3(-0.78, 0.36, 0.50));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 120.0);

  vec3 L2 = normalize(vec3(0.82, 0.24, 0.52));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 140.0) * 0.72;

  float y = vLocalPos.y;
  float neck = smoothstep(1.36,1.56,y);
  float crown = smoothstep(1.816,1.843,y);
  float lip = 1. - smoothstep(.005,.017,abs(y-1.932));
  float collar = 1. - smoothstep(.003,.012,abs(y-1.844));
  float cut = 1. - smoothstep(.003,.014,abs(y-1.875));
  float edge = smoothstep(.064,.75,1.-ndv);
  float grazing = smoothstep(.53,.96,1.-ndv);
  float heel = 1. - smoothstep(.002,.012,abs(y-.032));
  float heelGlass = 1. - smoothstep(.062,.087,y);
  float shoulder = smoothstep(1.06,1.115,y)*(1.-smoothstep(1.14,1.214,y));

  vec3 sky = vec3(.36,.78,.88);
  vec3 shade = vec3(.011,.072,.109);
  vec3 white = mix(vec3(1.72,1.69,1.53), vec3(.75,1.04,1.30), uNightMix);
  float refraction = edge*(.42+.52*neck)+grazing*.45;
  vec3 glassCol = mix(sky, shade, clamp(refraction+.40*crown+.66*cut,0.,.98));

  // Narrow bands of reflected sky break up on the shoulder and both crown rings.
  float stripe = smoothstep(.972,.999,dot(N,normalize(vec3(-.65,.035,.76))));
  float thin = smoothstep(.995,.9997,dot(N,normalize(vec3(.79,.035,.61))));
  float ribbon = (.32*stripe+.55*thin) * smoothstep(.06,.29,y);
  float printZone = smoothstep(.13,.22,y)*(1.-smoothstep(.84,.98,y));
  float rim = .74*lip + .54*collar + .65*heel*(1.-ndv*.57);
  float gleam = spec1*.68 + spec2*.55 + ribbon + rim + shoulder*.135;
  gleam *= 1.-.78*printZone;
  glassCol = mix(glassCol, mix(vec3(.19,.064,.014),vec3(.97,.59,.083),ndv),heelGlass*.83);
  glassCol = mix(glassCol, white, clamp(gleam,0.,1.));

  float alpha = .015 + fresnel * .48 + edge*(.22+neck*.52) + .14*neck
              + crown*.42 + cut*.64 + heel*.35 + shoulder*.085;
  alpha = min(.966, max(alpha+heelGlass*.25,gleam));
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
    const r = 0.5 + rnd() * 1.65;
    const pick = rnd();
    ctx.fillStyle =
      pick > 0.84
        ? 'rgba(255, 250, 236, 0.55)'
        : pick > 0.42
          ? 'rgba(224, 186, 134, 0.24)'
          : 'rgba(164, 106, 66, 0.34)';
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
  map.repeat.set(9.5, 13);

  const normalMap = heightCanvasToNormalTexture(cH, 1.35);
  normalMap.repeat.set(9.5, 13);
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

/** Fired-on enamel. The open space between the two inks reveals the beer. */
function makeBeerLabelTexture(): THREE.CanvasTexture {
  const c = makeCanvas(384, 480);
  const ctx = c.getContext('2d')!;
  const navy = '#102e54';
  const ivory = '#fffef1';
  const gold = '#f2ae23';
  ctx.translate(192, 0);
  const stroke = (ink: string, weight: number) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  const fill = (ink: string) => { ctx.fillStyle = ink; ctx.fill(); };
  const bead = (x: number, y: number, r: number, ink: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    fill(ink);
  };

  // Cream arch with a fan of rays and a bold, legible house mark.
  ctx.beginPath();
  ctx.moveTo(-191, 102);
  ctx.quadraticCurveTo(0, -23, 191, 102);
  ctx.lineTo(191, 213);
  ctx.quadraticCurveTo(80, 197, 48, 222);
  ctx.quadraticCurveTo(0, 243, -48, 222);
  ctx.quadraticCurveTo(-80, 197, -191, 213);
  ctx.closePath();
  fill(ivory);
  ctx.beginPath();
  ctx.moveTo(-190, 87);
  ctx.quadraticCurveTo(0, -40, 190, 87);
  stroke(ivory, 7);
  ctx.beginPath();
  ctx.moveTo(-190, 99);
  ctx.quadraticCurveTo(0, -27, 190, 99);
  stroke(gold, 5);
  for (let i = -4; i <= 4; i++) {
    const a = i * .27;
    ctx.beginPath();
    ctx.moveTo(18 * Math.sin(a), 83 - 18 * Math.cos(a));
    ctx.lineTo(32 * Math.sin(a), 83 - 32 * Math.cos(a));
    stroke(gold, 5);
  }
  bead(0, 80, 12, gold);
  ctx.save();
  ctx.scale(.86, 1);
  ctx.textAlign = 'center';
  ctx.font = '900 118px Georgia, "Times New Roman", serif';
  ctx.fillStyle = navy;
  ctx.fillText('Breeze', 0, 171, 386);
  ctx.restore();
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(22, 203);
    ctx.quadraticCurveTo(86, 183, 173, 194);
    stroke(navy, 4);
    for (let i = 0; i < 5; i++) {
      const x = 70 + i * 18;
      const y = 306 - i * 14;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 17, y - 13, x - 3, y - 36);
      ctx.quadraticCurveTo(x + 7, y - 22, x, y);
      fill(ivory);
      ctx.beginPath();
      ctx.moveTo(x, y + 5);
      ctx.quadraticCurveTo(x + 19, y - 5, x + 36, y + 6);
      ctx.quadraticCurveTo(x + 16, y + 15, x, y + 5);
      fill(ivory);
    }
    ctx.restore();
  }
  // Crown above the tide. A deep-blue foot and two wave cuts carry the coastal colours.
  ctx.beginPath();
  ctx.moveTo(-43, 295);
  ctx.lineTo(-59, 244);
  ctx.lineTo(-24, 267);
  ctx.lineTo(0, 226);
  ctx.lineTo(24, 267);
  ctx.lineTo(59, 244);
  ctx.lineTo(43, 295);
  ctx.closePath();
  ctx.lineJoin = 'round';
  stroke(navy, 10);
  fill(gold);
  for (const i of [-1, 0, 1]) {
    bead(i * 58, 218 + Math.abs(i) * 22, 9, navy);
    bead(i * 58, 218 + Math.abs(i) * 22, 5, ivory);
  }
  bead(0, 273, 9, ivory);
  ctx.fillStyle = navy;
  ctx.fillRect(-46, 303, 92, 8);
  ctx.beginPath();
  ctx.moveTo(-192, 302);
  ctx.quadraticCurveTo(0, 360, 192, 302);
  ctx.lineTo(192, 430);
  ctx.quadraticCurveTo(0, 459, -192, 430);
  ctx.closePath();
  stroke(ivory, 8);
  fill(navy);
  ctx.fillStyle = ivory;
  ctx.font = 'bold 55px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('L A G E R', 0, 391, 279);
  ctx.beginPath();
  ctx.moveTo(-108, 412);
  ctx.bezierCurveTo(-60, 392, -15, 431, 30, 413);
  ctx.quadraticCurveTo(76, 398, 108, 413);
  stroke(gold, 7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Spiral, cupped petals. Close each cross section around a fine rolled edge. */
function buildPlumeria(): THREE.BufferGeometry {
  const xyz: number[] = [], color: number[] = [], triangles: number[] = [];
  const rings = 10, sides = 10;
  const heart = new THREE.Color(0xd96717);
  const lemon = new THREE.Color(0xffcb42);
  const ivory = new THREE.Color(0xfff8e4);
  const blush = new THREE.Color(0xff8c75);
  const pigment = new THREE.Color();
  for (let k = 0; k < 5; k++) {
    const a = k * 2 * Math.PI / 5 + .24;
    const ca = Math.cos(a), sa = Math.sin(a);
    const length = .092 + .004 * Math.sin(4*k);
    for (let i = 0; i <= rings; i++) {
      const t = .5 - .5*Math.cos(i*Math.PI/rings);
      const body = Math.sqrt(t * (1-t)) * 2;
      const width = (.019+.026*t) * body;
      for (let j = 0; j < sides; j++) {
        const v = Math.cos(j * Math.PI * 2 / sides);
        const h = Math.sin(j * Math.PI * 2 / sides);
        const x = length*t;
        const z = width*v + .019*body*t;
        const y = .018*body + .013*t + width*(.19*h + .35*v + .24*v*v);
        xyz.push(x*ca - z*sa, y, x*sa + z*ca);
        pigment.copy(heart).lerp(lemon, THREE.MathUtils.smoothstep(t, 0, .31))
          .lerp(ivory, THREE.MathUtils.smoothstep(t + v*.09, .26, .66))
          .lerp(blush, THREE.MathUtils.smoothstep(t-v*.13, .74, 1)*.85);
        // The folded petal catches transmitted skylight even in the coaster's shadow.
        pigment.multiplyScalar(1.02 + .42*h);
        color.push(pigment.r,pigment.g,pigment.b);
        if (i === rings) continue;
        const p = (k*(rings+1)+i)*sides;
        const b = p+j, c = p+(j+1)%sides;
        if (i > 0) triangles.push(b,b+sides,c);
        if (i < rings-1) triangles.push(c,b+sides,c+sides);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color,3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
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
  private readonly moonlitSand = new THREE.Color(0x9db7e7);
  private readonly sandMat: THREE.MeshStandardMaterial;
  private readonly wetSandUniforms: Record<string, THREE.IUniform>;
  private readonly beachScatter: THREE.Mesh;
  private readonly coasterGroup: THREE.Group;
  private readonly bottleGroup: THREE.Group;
  private readonly beerUniforms = { uTime: { value: 0 }, uNightMix: { value: 0 } };
  private beerBubbles!: THREE.InstancedMesh;
  private readonly beerBubbleSpecs: BeerBubbleSpec[] = [];
  private readonly bubbleDummy = new THREE.Object3D();
  private readonly palmLeft: THREE.Group;
  private readonly palmRight: THREE.Group;
  private readonly palmShadowMesh: THREE.Mesh;
  private readonly sailboat: THREE.Group;
  private readonly island: THREE.Group;
  private readonly scallop: THREE.Group;
  private readonly starfish: THREE.Group;
  private readonly crab: BeachCrabActor;
  private readonly crabScreenTmp = new THREE.Vector3();

  private readonly horizonProbe = new THREE.Vector3(0, 0, -45);
  private mode: BeachBackdropMode = 'lobby';
  private viewW = 390;
  private viewH = 844;
  private clock = 0;

  constructor(envMap: THREE.Texture) {
    this.scene.environment = envMap;
    this.scene.fog = new THREE.Fog(0xc7edff, 10, 68);

    // 1. Live Procedural Sky + Volumetric ACNH Clouds + True Circular Sun/Moon/Stars
    this.bgUniforms = {
      uTime: { value: 0 },
      uAspect: { value: 0.462 },
      uHorizonY: { value: 0.48 },
      uSkyTop: { value: new THREE.Color('#3b9eff') },
      uSkyMid: { value: new THREE.Color('#74c8ff') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uSeaHorizon: { value: new THREE.Color('#226eb6') },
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
    this.keyLight.position.set(-4.1, 6.2, -3.45);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -3.2;
    this.keyLight.shadow.camera.right = 3.2;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -3.2;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 2.1;
    this.keyLight.shadow.normalBias = 0.005;
    this.keyLight.shadow.camera.far = 18;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(0xffebcc, 0.46);
    rim.position.set(2.5, 2.3, 5.0);
    this.scene.add(rim);

    this.hemiLight = new THREE.HemisphereLight(0xdcf5ff, 0xe0ba8c, 0.82);
    this.scene.add(this.hemiLight);

    // 3. REAL 3D PERSPECTIVE TURQUOISE LAGOON PLANE (y = 0, stretching seamlessly from shoreline z = -1.6 to horizon z = -46!)
    const oceanGeo = new THREE.PlaneGeometry(66, 48, 1, 12);
    oceanGeo.rotateX(-Math.PI / 2);
    // Let the thin advancing foam pass over the sloping sand even at high tide.
    // Only lift the last strip. Island, keel and horizon remain at sea level.
    const oceanPos = oceanGeo.getAttribute('position');
    for (let i = 0; i < oceanPos.count; i++) {
      oceanPos.setY(i, .053 * THREE.MathUtils.smoothstep(oceanPos.getZ(i), 16, 24));
    }
    this.oceanUniforms = {
      uTime: { value: 0 },
      uSeaDeep: { value: new THREE.Color('#198be0') },
      uSeaMid: { value: new THREE.Color('#1cc4cf') },
      uSeaShallow: { value: new THREE.Color('#4decd9') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uFoamColor: { value: new THREE.Color('#ffffff') },
      uSunColor: { value: new THREE.Color('#fff5cc') },
      uNightMix: { value: 0 },
      uLightX: { value: 0 },
      uGlitter: { value: 0 },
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
      // A low camera can see past a short, steep beach at the trough of a wave.
      // Extend only the last submerged row to keep dry-sand texel density intact.
      if (sp.getZ(i) < -4.74) sp.setZ(i, -7.4);
      const wz = sp.getZ(i) + 1.85;
      sp.setY(i, this.getSandY(wx, wz));
    }
    sandGeo.computeVertexNormals();

    const sandMat = new THREE.MeshStandardMaterial({
      map: sandTex.map,
      normalMap: sandTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0xfff1dd,
      envMapIntensity: 0.27,
      roughness: 0.90,
      metalness: 0.0,
    });
    this.sandMat = sandMat;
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
    // Follow the dune height. A flat horizontal receiver intersects the sloped beach.
    const shadeGeo = new THREE.PlaneGeometry(1.25, 1.09, 20, 16);
    shadeGeo.rotateX(-Math.PI / 2);
    const shade = shadeGeo.attributes.position;
    for (let i = 0; i < shade.count; i++) {
      shade.setY(i, this.getSandY(shade.getX(i) - 0.34, shade.getZ(i) + 1.56) + 0.012);
    }
    this.palmShadowMesh = new THREE.Mesh(shadeGeo, new THREE.MeshBasicMaterial({
      map: makePalmShadowTexture(), transparent: true, depthWrite: false,
    }));
    this.palmShadowMesh.position.set(-0.34, 0, 1.56);
    this.palmShadowMesh.renderOrder = 1;
    this.scene.add(this.palmShadowMesh);

    // 7. HERO SCULPTED 3-PLANK WEATHERED DRIFTWOOD COASTER (rounded organic planks + knots + normalMap + sand nestle!)
    const bottleX = -0.34;
    const bottleZ = 0.42;
    const groundY = this.getSandY(bottleX, bottleZ);
    this.coasterGroup = this.buildDriftwoodCoaster();
    this.coasterGroup.position.set(bottleX + 0.03, groundY - 0.016, bottleZ + 0.02);
    this.coasterGroup.rotation.set(-0.058, 0.46, -0.016);
    this.scene.add(this.coasterGroup);

    // 8. HERO SLENDER STUDIO-GLASS BACKLIT GOLDEN BEER BOTTLE + 90 FIZZY BUBBLES + SCULPTED JUICY LIME WEDGE!
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.setScalar(0.50);
    this.bottleGroup.position.set(bottleX - 0.02, groundY + 0.051, bottleZ + 0.01);
    this.bottleGroup.rotation.set(-0.034, 0.075, -0.066);
    this.scene.add(this.bottleGroup);

    // 9. SCULPTED PEARLESCENT FLUTED SCALLOP SHELL & PLUMP ORGANIC 5-ARM STARFISH tilted cleanly toward camera!
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(0.51);
    this.scallop.rotation.set(0.82, 0.24, 0.23);
    this.restOnSand(this.scallop, -0.095, 0.86);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(0.48);
    this.starfish.rotation.set(0.78, 0.315, 0);
    this.restOnSand(this.starfish, 0.108, 0.715);
    this.scene.add(this.starfish);

    // Small fragments of shell and fallen blossoms clustered along the high-water line.
    const fragments: THREE.BufferGeometry[] = [];
    const colors = [0xd38956, 0xffeee0, 0xfaac7b, 0xc08958];
    for (const [x, z, count] of [[-0.51, 0.92, 5], [0.18, 0.84, 6], [0.52, 0.33, 4], [0.34, 1.15, 3]]) {
      for (let j = 0; j < count; j++) {
        const px = x + 0.067 * Math.sin(j * 2.3 + x) + j * 0.018;
        const pz = z + 0.11 * Math.cos(j * 1.74 + z);
        const r = (0.019 + 0.006 * Math.sin(z * 13 + j)) / (1 + 0.38 * j);
        const chip = buildSculptedCoastalBoulderGeo(r, r * 0.58, r * 0.72, j + 4);
        const tint = new THREE.Color(colors[j % colors.length]);
        const c = chip.getAttribute('color');
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i)*tint.r, c.getY(i)*tint.g, c.getZ(i)*tint.b);
        chip.translate(px, this.getSandY(px, pz), pz);
        fragments.push(chip);
      }
    }
    const flower = buildPlumeria();
    flower.rotateX(0.41);
    flower.translate(0.304, this.getSandY(0.304, 0.84) + 0.020, 0.84);
    fragments.push(flower);
    this.beachScatter = new THREE.Mesh(mergeSculptedGeos(fragments), makeAcnhMat({ vertexColors: true, roughness: 0.84 }));
    this.beachScatter.castShadow = this.beachScatter.receiveShadow = true;
    this.scene.add(this.beachScatter);
    for (const g of fragments) g.dispose();

    // 9B. REAL RIGGED 3D CORAL CRAB PATROLLING THE GLOSSY WET TIDE STRIP (claws, tripod legs, footprints & tap jump!)
    this.crab = new BeachCrabActor();
    this.scene.add(this.crab.root);
    this.addTideReflection();

    // 10. DISTANT ACNH TERRACED-CLIFF TROPICAL ISLET (left) & CRISP WHITE SAILBOAT (right) — SITTING DIRECTLY ON y = 0 OCEAN!!
    this.island = this.buildDistantIsland();
    this.island.scale.setScalar(0.78);
    this.island.position.set(-3.84, -0.02, -21.2);
    this.scene.add(this.island);

    this.sailboat = this.buildSailboat();
    this.sailboat.scale.setScalar(0.94);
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

  /** Share the actual pose and skin. Compress the inverted silhouette toward
   * the feet, breaking it up as the water film thins over the sand. */
  private addTideReflection(): void {
    const { mesh, root, skeleton } = this.crab.rig;
    const mat = new THREE.MeshBasicMaterial({
      map: (mesh.material as THREE.MeshStandardMaterial).map,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: .29,
    });
    mat.onBeforeCompile = shader => {
      shader.uniforms.tideTime = this.wetSandUniforms.uTime;
      shader.uniforms.night = this.oceanUniforms.uNightMix;
      shader.vertexShader = 'varying float heightInSurf; uniform float tideTime;\n' +
        shader.vertexShader.replace('#include <project_vertex>', `
          #include <project_vertex>
          vec4 foot = projectionMatrix * modelViewMatrix * vec4(0.,0.,0.,1.);
          float rise = gl_Position.y/gl_Position.w - foot.y/foot.w;
          heightInSurf = max(0., transformed.y);
          gl_Position.y = (foot.y/foot.w - rise*.34)*gl_Position.w;
          float ripple = sin(rise*361. + tideTime*2.) + .6*sin(rise*692. - tideTime*1.5);
          gl_Position.x += gl_Position.w * ripple * (.0015 + heightInSurf*.006);
        `);
      shader.fragmentShader = 'varying float heightInSurf; uniform float night;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          outgoingLight = mix(outgoingLight, vec3(.77,.56,.40),.22) * (1.-night*.63);
          diffuseColor.a *= 1.-smoothstep(.06,.93,heightInSurf);
          #include <opaque_fragment>
        `);
    };
    const reflection = new THREE.SkinnedMesh(mesh.geometry, mat);
    reflection.bind(skeleton, mesh.bindMatrix);
    reflection.frustumCulled = false;
    reflection.renderOrder = 1.5;
    root.add(reflection);
  }

  /** Curving tropical beach shoreline Z(x) matching our 3D ocean shader! */
  private getShoreZ(x: number): number {
    return -1.62 + x * 0.24 + Math.sin(x * 0.85) * 0.12;
  }

  /** Smooth sculpted beach terrain elevation at any world (x, z) — meets water cleanly at y = 0 along shoreZ(x)! */
  private getSandY(x: number, worldZ: number): number {
    const shoreDist = worldZ - this.getShoreZ(x);
    if (shoreDist <= 0) {
      return Math.max(-0.11, shoreDist * 0.066);
    }
    const rise = Math.min(0.36, shoreDist * 0.056 + Math.pow(shoreDist, 1.35) * 0.007);
    const undulation = Math.sin(x * 1.15 + worldZ * 0.55) * 0.012 + Math.cos(x * 2.1 - worldZ * 1.2) * 0.006;
    return rise + undulation * THREE.MathUtils.smoothstep(shoreDist, 0, .45);
  }

  /** Positions left ringed trunk + upper-left & upper-right feathered fronds cleanly in the upper corners across ALL viewports! */
  private positionCornerPalms(aspect: number): void {
    // At z = 0.90 (dist 4.55 from cam z = 5.45), fov = 36 deg -> halfH = 4.55 * tan(18) = 1.478, halfW = halfH * aspect
    const halfW = 1.478 * Math.max(0.42, Math.min(0.75, aspect));
    this.palmLeft.position.set(-halfW * .926, 2.52, 0.90);
    this.palmRight.position.set(halfW * 1.21, 2.55, 0.90);
  }

  /** Builds a sculpted 3-plank weathered coastal driftwood coaster (organic rounded bevels, wood knots, normalMap, sand nestle & golden backlit glow)! */
  private buildDriftwoodCoaster(): THREE.Group {
    const grp = new THREE.Group();
    const wood = getDriftwoodTextures();
    const plankTints = [0xf4dbc8, 0xe5c5b0, 0xf3decd];

    // Soft grounded shadow under the coaster so it sits heavily in the creamy sand
    const baseShad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.62),
      new THREE.MeshBasicMaterial({
        map: makeSoftBlobTexture('rgba(79, 44, 30, 0.72)', 'rgba(107, 56, 31, 0.47)'),
        transparent: true,
        depthWrite: false,
      }),
    );
    baseShad.rotation.x = -Math.PI / 2;
    baseShad.position.set(0.012, 0.026, 0.012);
    baseShad.renderOrder = 1;
    grp.add(baseShad);

    // 3 uniquely sculpted weathered driftwood planks with rounded organic edges, wood grain & slight rustic misalignment!
    const zOffsets = [-0.152, 0.0, 0.154];
    const lengths = [0.68, 0.72, 0.66];
    const widths = [0.132, 0.138, 0.130];
    const thicks = [0.058, 0.063, 0.055];
    const yRot = [0.022, -0.015, 0.026];
    const xJit = [-0.014, 0.008, -0.006];

    // One UV-preserving batch. Bake the warm contact ring at the foot of the bottle
    // and darker ends into the same vertex colours as the individual wood stains.
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const plank = i < 3;
      const geo = plank
        ? buildSculptedDriftwoodPlankGeo(lengths[i], widths[i], thicks[i], 11 + i * 7)
        : buildSculptedDriftwoodPlankGeo(.39, .062, .024, 41);
      if (plank) geo.rotateY(yRot[i]).translate(xJit[i], .008, zOffsets[i]);
      else geo.rotateY(Math.PI/2).translate(i === 3 ? -.19 : .19, 0, 0);
      const tint = new THREE.Color(plank ? plankTints[i] : 0xa68968);
      const col = geo.getAttribute('color'), pos = geo.getAttribute('position');
      for (let j = 0; j < pos.count; j++) {
        const r = Math.hypot(pos.getX(j) + .04, pos.getZ(j) + .031);
        const occlusion = .48 + .52 * THREE.MathUtils.smoothstep(r, .112, .156);
        const edge = 1 - .23 * THREE.MathUtils.smoothstep(Math.abs(pos.getX(j)), .297, .35);
        const grain = .98 + .045 * Math.sin(pos.getZ(j)*196 + pos.getX(j)*13 + i);
        const light = edge * occlusion * grain;
        col.setXYZ(j, col.getX(j)*tint.r*light, col.getY(j)*tint.g*light, col.getZ(j)*tint.b*light);
      }
      parts.push(geo);
    }
    const woodMesh = new THREE.Mesh(mergeSculptedGeos(parts), makeAcnhMat({
      map: wood.map, normalMap: wood.normalMap, normalScale: new THREE.Vector2(.8,.8),
      vertexColors: true, roughness: .84,
    }, .05,.08));
    woodMesh.castShadow = woodMesh.receiveShadow = true;
    grp.add(woodMesh);
    for (const part of parts) part.dispose();

    // Soft wind-blown sand drift lip softly nestling the front-left plank edge into the beach!
    const sandDriftMat = makeAcnhMat({ color: 0xf4d7a4, roughness: 0.92 }, 0.03, 0.05);
    for (const [sx, sz, rx, rz] of [
      [-0.24, 0.21, 0.14, 0.06],
      [0.12, 0.22, 0.16, 0.05],
      [-0.31, -0.02, 0.07, 0.14],
    ] as Array<[number, number, number, number]>) {
      const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), sandDriftMat);
      drift.scale.set(rx, 0.012, rz);
      drift.position.set(sx, 0.0, sz);
      drift.receiveShadow = true;
      grp.add(drift);
    }

    // Soft feathered warm amber backlit caustic light pool refracted through the beer bottle onto the driftwood!
    const glowMat = new THREE.MeshBasicMaterial({
      map: makeRadialGlowTexture(),
      transparent: true,
      opacity: 0.53,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.44), glowMat);
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.set(0.044, 0.082, -0.018);
    glowPlane.renderOrder = 3;
    grp.add(glowPlane);

    return grp;
  }

  private buildBeerBottle(): THREE.Group {
    const grp = new THREE.Group();

    // Close the inside of the mouth so the first glass ridge has a visible thickness.
    const glassPts = [
      new THREE.Vector2(0, .021),
      new THREE.Vector2(.194, .005),
      ...LAGER_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      new THREE.Vector2(.077, 1.949),
      new THREE.Vector2(.070, 1.941),
      new THREE.Vector2(.070, 1.867),
    ];
    const glassGeo = new THREE.LatheGeometry(glassPts, 40);
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: BEER_VERT,
      fragmentShader: BEER_GLASS_FRAG,
      uniforms: this.beerUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.renderOrder = 6;
    grp.add(glassMesh);

    // Thick heavy sculpted refractive glass punt base cushion grounding the bottle onto the wood coaster
    const puntPts = [
      new THREE.Vector2(0, .024),
      new THREE.Vector2(.211, .001),
      new THREE.Vector2(.242, .019),
      new THREE.Vector2(.247, .038),
      new THREE.Vector2(.240, .082),
      new THREE.Vector2(.205, .074),
      new THREE.Vector2(0, .080),
    ];
    const baseRim = new THREE.Mesh(
      new THREE.LatheGeometry(puntPts, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0xe9cf88,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    baseRim.renderOrder = 2;
    baseRim.castShadow = true;
    grp.add(baseRim);

    // 2. Luminous Backlit Golden-Honey Lager Liquid Core!
    const liqPts = [
      new THREE.Vector2(0, FILL_BASE),
      new THREE.Vector2(.229, FILL_BASE),
      ...LAGER_PROFILE.filter(([, y]) => y > FILL_BASE && y < FILL_HEIGHT)
        .map(([r, y]) => new THREE.Vector2(r - WALL, y)),
      new THREE.Vector2(lagerRadius(FILL_HEIGHT) - WALL, FILL_HEIGHT),
      new THREE.Vector2(0, FILL_HEIGHT),
    ];
    const liqGeo = new THREE.LatheGeometry(liqPts, 36);
    const liqMat = new THREE.ShaderMaterial({
      vertexShader: BEER_VERT,
      fragmentShader: BEER_LIQUID_FRAG,
      uniforms: this.beerUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.castShadow = true;
    liqMesh.renderOrder = 3;
    grp.add(liqMesh);

    // 3. 90 Crisp Effervescent Fizzy Micro-Bubbles streaming gracefully upward inside the golden lager!
    const bubGeo = new THREE.SphereGeometry(1.0, 5, 3);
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
        y: .1 + rndB() * (FILL_HEIGHT - .12),
        speed: .16 + rndB() * .26,
        size: .002 + Math.pow(rndB(), 2) * .0054,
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
    const foamR = lagerRadius(FILL_HEIGHT) - WALL;
    const foamPts = [
      new THREE.Vector2(foamR, FILL_HEIGHT - .009),
      new THREE.Vector2(foamR + .001, FILL_HEIGHT + .008),
      new THREE.Vector2(foamR - .002, FILL_HEIGHT + .044),
      new THREE.Vector2(foamR - .010, FILL_HEIGHT + .051),
      new THREE.Vector2(.030, FILL_HEIGHT + .053),
      new THREE.Vector2(0, FILL_HEIGHT + .047),
    ];
    const foamGeo = new THREE.LatheGeometry(foamPts, 28);
    // Subtle organic foamy bump modulation on the top crest so it looks naturally poured!
    const fPos = foamGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fy = fPos.getY(i);
      const fz = fPos.getZ(i);
      if (fy > FILL_HEIGHT) {
        const ang = Math.atan2(fz, fx);
        const crestWave = (Math.sin(ang * 5.0) * 0.006 + Math.cos(ang * 3.0 + 0.8) * 0.005) * ((fy - FILL_HEIGHT) / .053);
        fPos.setY(i, fy + crestWave);
      }
    }
    foamGeo.computeVertexNormals();
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.castShadow = true;
    foamMesh.renderOrder = 5;
    grp.add(foamMesh);

    // The crest follows the cylindrical wall without covering the heel or shoulder.
    const labelGeo = new THREE.CylinderGeometry(.255, .255, .795, 36, 1, true, -1.17, 2.34);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      transparent: true,
      depthWrite: false,
      roughness: .46,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = .554;
    labelMesh.renderOrder = 5;
    grp.add(labelMesh);

    // 6. 160 Glistening Flattened Chilled Condensation Micro-Droplets & Tiny Drip Trails clinging to glass!
    const dropGeo = new THREE.SphereGeometry(0.0085, 5, 3);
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
    for (let i = 0; i < dropCount; i++) {
      let y = 0.12 + rnd() * 1.56;
      const ang = .065 + rnd() * (Math.PI - .13);
      if (y > .17 && y < .95 && Math.sin(ang) > .31) {
        y = .964 + rnd() * .74;
      }
      const r = lagerRadius(y);
      const isTeardrop = i % 7 === 0;
      const sc = isTeardrop ? .60 + rnd() * .51 : .25 + rnd() * .52;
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

    // Cut tip inside the opening and rind resting on the right-hand lip.
    const limeGrp = buildSculptedLimeWedge(.181, .71);
    limeGrp.position.set(-.006, 2.089, -.007);
    limeGrp.rotation.set(.07, -.57, -.30);
    limeGrp.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.renderOrder = 5;
    });
    grp.add(limeGrp);

    // Subtle crisp glass rim shadow collar right around the bottle neck opening so the glass mouth reads sharply!
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(.093, .014, 8, 36),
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
    rimRing.position.y = 1.934;
    rimRing.renderOrder = 7;
    grp.add(rimRing);

    return grp;
  }

  /** Settle actual tips on the grade after posing. Keep the contact shadow in beach space. */
  private restOnSand(group: THREE.Group, x: number, z: number): void {
    const geo = (group.children[0] as THREE.Mesh).geometry;
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    group.position.set(x, 0, z);
    group.updateMatrix();
    let lift = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(group.matrix);
      lift = Math.max(lift, this.getSandY(v.x, v.z) - v.y);
    }
    group.position.y = lift - .004;

    const shadow = new THREE.PlaneGeometry(.34, .238, 5, 4);
    shadow.rotateX(-Math.PI/2);
    const p = shadow.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i) + x, pz = p.getZ(i) + z + .03;
      p.setXYZ(i, px, this.getSandY(px, pz) + .003, pz);
    }
    // Invert only once at construction so the shadow follows the lobby visibility switch.
    group.updateMatrix();
    shadow.applyMatrix4(group.matrix.clone().invert());
    group.add(new THREE.Mesh(shadow, new THREE.MeshBasicMaterial({
      map: makeSoftBlobTexture('rgba(107,47,28,.58)', 'rgba(140,76,42,.21)'),
      transparent: true, depthWrite: false,
    })));
  }

  /** Continuous Parametric Sculpted Fluted Rosy-Ivory Bivalve Scallop Shell (11 sinusoidal ribs, pearlescent sheen)! */
  private buildScallopShell(): THREE.Group {
    const grp = new THREE.Group();
    const tex = getScallopTextures();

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
    const shellGeo = buildSculptedFlutedScallopGeo(0.24);
    shellGeo.rotateY(Math.PI);
    shellGeo.scale(.91,1,1.15);
    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    grp.add(shellMesh);
    return grp;
  }

  /** Continuous Parametric Sculpted Plump 5-Arm Sandy-Cream Sea Star (organic rounded tips & dermal bead NormalMap)! */
  private buildStarfish(): THREE.Group {
    const grp = new THREE.Group();
    const tex = getStarfishTextures();

    const starMat = makeAcnhMat(
      {
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.82, 0.82),
        color: 0xffdec2,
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
        normalScale: new THREE.Vector2(0.40, 0.40),
        color: 0x9cddab,
        vertexColors: true,
        roughness: 0.72,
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

    // Warm silky-smooth golden-sand coastal beach apron + far sandbar merged into 1 draw call!
    const apronGeo = new THREE.SphereGeometry(2.18, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    apronGeo.scale(1.22, 0.11, 0.70);
    const farSpitGeo = new THREE.SphereGeometry(1.18, 24, 9, 0, Math.PI * 2, 0, Math.PI * 0.5);
    farSpitGeo.scale(1.36, 0.085, 0.54);
    const sA = placeSculptedGeo(apronGeo, [0.42, 0.0, 0.04]);
    const sB = placeSculptedGeo(farSpitGeo, [2.22, 0.0, -0.32]);
    grp.add(new THREE.Mesh(mergeSculptedGeos([sA, sB]), sandMat));
    apronGeo.dispose();
    farSpitGeo.dispose();
    sA.dispose();
    sB.dispose();

    // 3 Terraced Sculpted ACNH Coastal Bluffs batched into 1 cliff DC + 1 turf DC!
    const terraces: Array<{ x: number; z: number; rx: number; rz: number; h: number; ribs: number; seed: number }> = [
      { x: -0.30, z: 0.0, rx: 1.48, rz: 0.96, h: 0.86, ribs: 14, seed: 3 },
      { x: 1.16, z: -0.18, rx: 1.08, rz: 0.78, h: 0.58, ribs: 12, seed: 9 },
      { x: 2.38, z: -0.32, rx: 0.74, rz: 0.54, h: 0.34, ribs: 10, seed: 17 },
    ];
    const cliffGeos: THREE.BufferGeometry[] = [];
    const turfGeos: THREE.BufferGeometry[] = [];
    for (const tc of terraces) {
      const { cliffGeo, turfGeo } = buildSculptedAcnhTerracePair(tc.rx, tc.rz, tc.h, tc.ribs, tc.seed);
      cliffGeos.push(placeSculptedGeo(cliffGeo, [tc.x, 0.02, tc.z]));
      turfGeos.push(placeSculptedGeo(turfGeo, [tc.x, 0.02, tc.z]));
      cliffGeo.dispose();
      turfGeo.dispose();
    }
    grp.add(new THREE.Mesh(mergeSculptedGeos(cliffGeos), cliffMat));
    grp.add(new THREE.Mesh(mergeSculptedGeos(turfGeos), turfMat));
    for (const g of cliffGeos) g.dispose();
    for (const g of turfGeos) g.dispose();

    // Iconic Curved Sculpted Ringed Coconut Palm perched on the left bluff crest (batched fronds -> 2 DC instead of 16!)
    const palmX = -0.16;
    const palmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(palmX, 0.94, 0.08),
      new THREE.Vector3(palmX + 0.06, 1.34, 0.10),
      new THREE.Vector3(palmX + 0.16, 1.74, 0.10),
      new THREE.Vector3(palmX + 0.22, 2.08, 0.08),
    ]);
    const palmTrunk = new THREE.Mesh(buildSculptedPalmTrunkGeo(palmCurve, 0.118, 0.068, 7, 10, 0.14), trunkMat);
    grp.add(palmTrunk);

    const crownPos = palmCurve.getPointAt(1.0);
    const frondBase = buildSculptedPalmFrondGeos(1.02, 11, 1.10);
    const dBladeGeos: THREE.BufferGeometry[] = [];
    const dSpineGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const rot: [number, number, number] = [0.06, (i / 8) * Math.PI * 2 + 0.22, i % 2 === 0 ? -0.08 : 0.14];
      const pos: [number, number, number] = [crownPos.x, crownPos.y, crownPos.z];
      dBladeGeos.push(placeSculptedGeo(frondBase.bladeGeo, pos, rot));
      dSpineGeos.push(placeSculptedGeo(frondBase.spineGeo, pos, rot));
    }
    frondBase.bladeGeo.dispose();
    frondBase.spineGeo.dispose();
    grp.add(new THREE.Mesh(mergeSculptedGeos(dBladeGeos), palmLeafMat));
    grp.add(new THREE.Mesh(mergeSculptedGeos(dSpineGeos), spineMat));
    for (const g of dBladeGeos) g.dispose();
    for (const g of dSpineGeos) g.dispose();

    const cocoMat = makeAcnhMat({ color: 0x996439, roughness: 0.74 }, 0.06, 0.08);
    const cocoBase = new THREE.SphereGeometry(0.074, 10, 8);
    const cocoGeos: THREE.BufferGeometry[] = [];
    for (const [cx, cy, cz] of [
      [-0.08, -0.09, 0.06],
      [0.08, -0.08, 0.05],
      [0.0, -0.11, -0.06],
    ] as Array<[number, number, number]>) {
      cocoGeos.push(placeSculptedGeo(cocoBase, [crownPos.x + cx, crownPos.y + cy, crownPos.z + cz], undefined, [0.94, 1.08, 0.94]));
    }
    cocoBase.dispose();
    grp.add(new THREE.Mesh(mergeSculptedGeos(cocoGeos), cocoMat));
    for (const g of cocoGeos) g.dispose();

    // Adorable Sculpted ACNH Broadleaf Trees + Ruffled Tropical Bushes batched into 1 trunk DC + 1 foliage DC!
    const treeTrunkGeos: THREE.BufferGeometry[] = [];
    const foliageGeos: THREE.BufferGeometry[] = [];
    const addAcnhTree = (tx: number, ty: number, tz: number, sc: number, seed: number) => {
      const tr = buildSculptedHardwoodTrunkGeo(0.52 * sc, 0.13 * sc, 0.08 * sc, seed);
      treeTrunkGeos.push(placeSculptedGeo(tr, [tx, ty, tz]));
      tr.dispose();

      const cr = buildSculptedAcnhTreeCrownGeo(sc, seed);
      foliageGeos.push(placeSculptedGeo(cr, [tx, ty + 0.28 * sc, tz]));
      cr.dispose();
    };
    addAcnhTree(0.74, 0.88, -0.09, 0.79, 1);
    addAcnhTree(1.36, 0.62, -0.18, 0.76, 5);
    addAcnhTree(2.26, 0.38, -0.30, 0.54, 11);

    for (const [bx, by, bz, bs] of [
      [-0.08, 0.96, 0.42, 0.36],
      [0.86, 0.72, 0.24, 0.28],
      [1.76, 0.56, 0.12, 0.24],
    ] as Array<[number, number, number, number]>) {
      const b = buildSculptedTropicalBushGeo(bs, bx * 7);
      foliageGeos.push(placeSculptedGeo(b, [bx, by, bz]));
      b.dispose();
    }
    grp.add(new THREE.Mesh(mergeSculptedGeos(treeTrunkGeos), treeWoodMat));
    grp.add(new THREE.Mesh(mergeSculptedGeos(foliageGeos), canopyMat));
    for (const g of treeTrunkGeos) g.dispose();
    for (const g of foliageGeos) g.dispose();

    // Smooth Coastal Boulders + 5-Petal Wildflowers merged into 1 single vertex-colored prop draw call!
    const vcMat = makeAcnhMat({ vertexColors: true, roughness: 0.72 }, 0.06, 0.08);
    const vcGeos: THREE.BufferGeometry[] = [];
    const rA = buildSculptedCoastalBoulderGeo(0.32, 0.18, 0.24, 4);
    const rB = buildSculptedCoastalBoulderGeo(0.22, 0.12, 0.18, 9);
    vcGeos.push(placeSculptedGeo(rA, [1.62, 0.12, 0.36]));
    vcGeos.push(placeSculptedGeo(rB, [2.58, 0.08, -0.08]));
    rA.dispose();
    rB.dispose();

    const flowers: Array<[number, number, number, number, number]> = [
      [-0.28, 1.05, 0.44, 0xffe456, 1.05],
      [-0.02, 1.01, 0.54, 0xfffaf0, 0.88],
      [0.72, 0.78, 0.30, 0xffe456, 0.92],
      [1.58, 0.68, 0.18, 0xffd5e4, 0.82],
    ];
    for (const [fx, fy, fz, col, fsc] of flowers) {
      const fl = buildAcnhWildflowerGeo(col, 0xff9a34);
      vcGeos.push(placeSculptedGeo(fl, [fx, fy, fz], undefined, [fsc, fsc, fsc]));
      fl.dispose();
    }
    grp.add(new THREE.Mesh(mergeSculptedGeos(vcGeos), vcMat));
    for (const g of vcGeos) g.dispose();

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
        emissiveIntensity: 0.16, // warm backlit sunlit tropical leaf translucency!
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
        new THREE.Vector3(-0.44, -1.35, -0.06),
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
        { pos: [0.02, 0.06, 0.02], rot: [0.16, -0.08, -0.06], len: 0.68, pairs: 12, sc: 1.06 },
        { pos: [0.06, 0.14, -0.04], rot: [0.08, 0.10, 0.16], len: 0.64, pairs: 11, sc: 1.02 },
        { pos: [-0.04, 0.02, 0.08], rot: [0.22, -0.20, -0.24], len: 0.58, pairs: 11, sc: 0.98 },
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
        { pos: [-0.02, 0.08, 0.02], rot: [0.16, -0.08, -0.02], len: 0.66, pairs: 12, sc: 1.08 },
        { pos: [0.02, -0.04, 0.06], rot: [0.22, -0.14, -0.34], len: 0.58, pairs: 11, sc: 1.02 },
        { pos: [0.04, 0.16, -0.04], rot: [0.08, 0.10, 0.14], len: 0.58, pairs: 11, sc: 1.00 },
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
    this.starfish.visible = this.beachScatter.visible = isLobby;
    this.palmLeft.visible = isLobby;
    this.palmRight.visible = isLobby;
    this.palmShadowMesh.visible = isLobby;
    this.crab.setMode(mode);
    this.crab.root.visible = true;
    this.crab.update(0.016, {
      getShoreZ: (x) => this.getShoreZ(x),
      getSandY: (x, z) => this.getSandY(x, z),
    });
  }

  /** Returns true when a lobby pointer/touch lands on the patrolling beach crab. */
  hitTestCrab(sx: number, sy: number): boolean {
    if (!this.crab.root.visible) return false;
    this.crab.getWorldCenter(this.crabScreenTmp).project(this.camera);
    const cx = (this.crabScreenTmp.x * 0.5 + 0.5) * this.viewW;
    const cy = (-this.crabScreenTmp.y * 0.5 + 0.5) * this.viewH;
    const hitR = Math.max(44, Math.min(72, this.viewW * 0.13));
    return Math.hypot(sx - cx, sy - cy) <= hitR;
  }

  /** Triggers the coral crab's cute startled jump & double claw wave! */
  pokeCrab(): void {
    this.crab.poke();
  }

  /** Returns the coral crab's current 2D screen position (useful for QA close-up inspection). */
  getCrabScreenPos(): [number, number] {
    this.crab.getWorldCenter(this.crabScreenTmp).project(this.camera);
    return [
      (this.crabScreenTmp.x * 0.5 + 0.5) * this.viewW,
      (-this.crabScreenTmp.y * 0.5 + 0.5) * this.viewH,
    ];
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

    this.bgUniforms.uSkyTop.value.copy(w.skyTop).lerp(skyTopRef, dayBoost * 0.72);
    this.bgUniforms.uSkyMid.value.copy(w.skyMid).lerp(skyMidRef, dayBoost * 0.72);
    this.bgUniforms.uSkyHorizon.value.copy(w.skyLow).lerp(skyHorRef, dayBoost * 0.65);
    this.scene.fog?.color.copy(this.bgUniforms.uSkyHorizon.value);
    this.bgUniforms.uCloudTop.value.copy(w.cloudTop).multiplyScalar(1.20);
    this.bgUniforms.uCloudShade.value.copy(w.cloudShade);
    this.bgUniforms.uSunColor.value.copy(w.sunColor);
    this.bgUniforms.uSunPos.value.set(w.sunX, w.sunY * 0.91);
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
    this.beerUniforms.uNightMix.value = w.starStrength;
    this.oceanUniforms.uLightX.value = (w.sunX * w.sunStrength + w.moonX * w.moonStrength)
      / Math.max(0.001, w.sunStrength + w.moonStrength)
      * Math.min(1.10, this.camera.aspect * 1.02) * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    this.oceanUniforms.uGlitter.value = Math.min(1, w.sunStrength * 2.1 + w.moonStrength * 0.5);

    this.bgUniforms.uSeaHorizon.value.copy(this.oceanUniforms.uSeaDeep.value);

    this.wetSandUniforms.uSkyReflect.value.copy(this.bgUniforms.uSkyHorizon.value);
    this.wetSandUniforms.uWetSandBase.value.set('#c47e56').lerp(wetShade, w.starStrength * 0.9);

    this.keyLight.color.copy(w.vistaSunColor);
    this.keyLight.intensity = w.vistaSunInt * (1.08 - .28*w.starStrength);
    this.keyLight.position.x = w.keyPos.x * 0.74;
    (this.palmShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.69 * dayBoost;
    this.hemiLight.intensity = w.vistaHemiInt * 0.85;
    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
    this.sandMat.color.setHex(0xfff1dd).lerp(this.moonlitSand, w.starStrength);
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;
    this.bgUniforms.uTime.value = this.clock;
    this.oceanUniforms.uTime.value = this.clock;
    this.wetSandUniforms.uTime.value = this.clock;
    this.beerUniforms.uTime.value = this.clock;

    // Gentle living sea-breeze camera drift with EXACT horizon alignment matching ref_3d_beach_lobby_v2!
    if (this.mode === 'lobby') {
      const swayX = Math.sin(this.clock * 0.42) * 0.032;
      const swayY = Math.cos(this.clock * 0.36) * 0.012;
      this.camera.position.set(0.0 + swayX, 1.16 + swayY, 5.45);
      this.camera.lookAt(0.0, 0.56, -4.6);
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
        if (b.y > FILL_HEIGHT - .015) {
          b.y = .1 + Math.max(0, b.y - FILL_HEIGHT + .015);
          b.angle = (b.angle + 1.37) % (Math.PI * 2);
        }
        const maxR = lagerRadius(b.y) - WALL - b.wobbleAmp * 1.42;
        const rad = maxR * b.radialFrac;
        const wob = Math.sin(this.clock * b.wobbleFreq + b.phase) * b.wobbleAmp;
        const bx = Math.cos(b.angle) * rad + wob;
        const bz = Math.sin(b.angle) * rad + Math.cos(this.clock * b.wobbleFreq * 0.8 + b.phase) * b.wobbleAmp;
        const grow = 0.72 + ((b.y - .1) / (FILL_HEIGHT - .1)) * 0.62;
        const sc = b.size * grow;
        this.bubbleDummy.position.set(bx, b.y, bz);
        this.bubbleDummy.scale.set(sc, sc * 1.14, sc);
        this.bubbleDummy.updateMatrix();
        this.beerBubbles.setMatrixAt(i, this.bubbleDummy.matrix);
      }
      this.beerBubbles.instanceMatrix.needsUpdate = true;
    }

    // Distant sailboat gently gliding & bobbing RIGHT ON the 3D ocean horizon!
    this.sailboat.position.x = 2.48 + Math.sin(this.clock * 0.14) * 0.55;
    this.sailboat.position.y = -0.055 + Math.sin(this.clock * 2.1) * 0.025;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.7) * 0.04;

    // Gentle tropical sea breeze sway on corner botanical palms & foreground dappled shadow
    const swayL = Math.sin(this.clock * 1.15) * 0.028;
    this.palmLeft.rotation.z = swayL;
    this.palmRight.rotation.z = Math.cos(this.clock * 1.08 + 0.5) * 0.028;
    this.palmShadowMesh.position.x = -0.34 + swayL * 0.9;

    // Live rigged 3D coral crab scuttling along the glossy wet tide strip & waving claws!
    this.crab.update(cdt, {
      getShoreZ: (x) => this.getShoreZ(x),
      getSandY: (x, z) => this.getSandY(x, z),
    });
  }

  render(renderer: THREE.WebGLRenderer): void {
    // The composer has already cleared the full-size HDR target.
    renderer.render(this.bgScene, this.bgCam);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
