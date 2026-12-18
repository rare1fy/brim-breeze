// Dedicated Live 3D Beach Diorama for 《满杯海风》
// Faithfully reconstructed in real-time Three.js + GLSL from 3D concept art `ref_3d_beach_lobby_v2`:
// - Unified 3D camera + horizon math (0.0px seam; distant island & sailboat sit directly ON the 3D ocean!)
// - Properly sRGB-encoded (`#include <colorspace_fragment>`) sunlit azure sky + sculpted flat-bottomed ACNH clouds
// - Real 3D perspective turquoise-aquamarine lagoon plane with genuine foreshortened hexagonal Voronoi caustics
//   and organic curved lacy shoreline surf foam
// - Silky creamy-champagne beach sand with glossy sky-reflecting wet-sand tide strip & dappled palm frond shadow
// - A working seaside stall on the landward side of a cove, with a mint-glass longneck
//   with rising bubbles, a lime wedge and a smiling crown
//   flanked by a plump pink-ivory fluted scallop shell & cream starfish
// - Miniature anatomically intact articulated coral crab patrolling the wet tide with mirror reflection & footprints
// - Aspect-adaptive upper-left ringed palm trunk + feathered backlit botanical palm fronds on BOTH upper corners!

import * as THREE from 'three';
import { makeCanvas } from '../../platform/index';
import { heightCanvasToNormalTexture, makePalmShadowTexture } from '../look/materials';
import type { BlendedWeather } from '../look/weather';
import { BeachCrabActor } from './animalActors3d';
import type { ShopView } from '../../core/shop';
import type { SkuModelFactory } from './skus3d';
import { pierPost, SeasideShop } from './seasideShop';
import { bulbs } from './shopCraft';
import { frameOpening, OpeningGlints } from './shopOpening';
import { buildGuestKeepsake } from './guestKeepsakes';
import { COVE_GLSL, beachY, buildShopCoast, projectSeaLight } from './shopCoast';
import {
  buildAcnhWildflowerGeo,
  buildSculptedAcnhSailboat,
  buildSculptedAcnhTerracePair,
  buildSculptedAcnhTreeCrownGeo,
  buildSculptedCoastalBoulderGeo,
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
uniform float uSkyPan;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSeaHorizon;
uniform vec3 uCloudTop;
uniform bool uCove;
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
float splashBank(vec2 q, float d, out float shade);
float puffCloud(vec2 p, vec2 c, float s, out float shade) {
  vec2 delta = p - c;
  if (uCove) delta.x -= 1.12 * floor(delta.x / 1.12 + .5);
  vec2 q = delta / s;
  q.x *= 0.82;
  shade = .5;
  float coverage = 0.;
  if (!uCove) {
  float d1 = length((q - vec2(0.0, 0.08)) * vec2(0.84, 1.24));
  float d2 = length((q - vec2(-0.48, -0.02)) * vec2(0.92, 1.32));
  float d3 = length((q - vec2(0.50, -0.04)) * vec2(0.90, 1.30));
  float d4 = length((q - vec2(0.18, 0.22)) * vec2(1.00, 1.16));
  float d5 = length((q - vec2(-0.24, 0.16)) * vec2(1.00, 1.24));
  float d6 = length((q - vec2(-0.78, -0.08)) * vec2(1.05, 1.45));
  float d = min(min(min(d1, d2), min(d3, d4)), min(d5, d6));
  coverage = splashBank(q,d,shade);
  } else {
    // A rounded, sunlit wall of cumulus. Use a smooth union at the base
    // of each turret, so the light rolls continuously between the lobes.
    vec2 p0 = q*vec2(.91,1.19);
    float core = length(p0-vec2(.04,.16))-.44;
    float left = length(p0-vec2(-.36,.073))-.32;
    float right = length(p0-vec2(.44,.01))-.27;
    float skirt = length((p0-vec2(-.036,-.073))*vec2(.34,1.5))-.29;
    float tuft = min(length(p0-vec2(-.67,-.04))-.185, length(p0-vec2(.25,.28))-.233);
    float edge = min(min(core,left), min(tuft,right))+.006*sin(28.*q.x + 19.*q.y);
    float shape = min(edge,skirt) - .068*pow(max(0.,1.-abs(edge-skirt)/.27),2.);
    float light = smoothstep(-.17,.36,p0.y-.18*p0.x);
    float lift = smoothstep(.0,.26,-edge)*smoothstep(-.21,.035,p0.y);
    shade = clamp(.11+.75*light+.21*lift+.1*smoothstep(-.08,0.,shape),0.,1.);
    coverage = 1.-smoothstep(-.025,.038,shape);
  }
  return coverage;
}

float splashBank(vec2 q, float d, out float shade) {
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
  if (uCove) {
    // Warm light scatters through the marine haze towards the sun.
    float haze = exp(-abs(pIso.x-uSunPos.x)*5.4) * (1.-smoothstep(.25,.83,t));
    sky = mix(sky,uSunColor,haze*uSunStrength*.47);
    sky *= 1. - vec3(.19,.046,.0)*t*(1.-uStarStrength);
  }

  float aboveHor = smoothstep(-0.008, 0.006, uv.y - hor);

  // True circular rising/setting Sun disc + airy coastal halo
  if (uSunStrength > 0.01) {
    float sd = length(pIso - uSunPos);
    float halo = exp(-sd * 5.0) * 0.22 + exp(-sd * 24.0) * 1.28;
    float disc = (1.0 - smoothstep(0.023, 0.025, sd)) * aboveHor;
    sky += uSunColor * halo * uSunStrength * (0.35 + 0.65 * aboveHor);
    sky = mix(sky, uSunColor * 2.2, disc * min(1.0, uSunStrength * 2.35));
  }

  // True circular rising/setting Crescent Moon
  if (uMoonStrength > 0.01) {
    float dM = length(pIso - uMoonPos);
    float dCut = length(pIso - (uMoonPos + vec2(0.017, 0.008)));
    float crescent = (1.0 - smoothstep(0.033, 0.038, dM)) * smoothstep(0.026, 0.031, dCut) * aboveHor;
    float mGlow = exp(-dM * 9.2) * 0.24 * (0.35 + 0.65 * aboveHor);
    sky += vec3(0.88, 0.86, 0.65) * mGlow * uMoonStrength;
    sky = mix(sky, vec3(1.0, 0.96, 0.72), crescent * uMoonStrength * 0.96);
  }

  // Crisp twinkling night stars
  if (uStarStrength > 0.05) {
    vec2 grid = vec2(uv.x * uAspect - uSkyPan, uv.y - hor) * 44.;
    vec2 sg = floor(grid);
    vec2 sf = fract(grid) - 0.5;
    float hasStar = step(0.984, hash(sg));
    float dotMask = smoothstep(0.22, 0.03, length(sf));
    float tw = 0.55 + 0.45 * sin(uTime * 3.0 + hash(sg + 7.0) * 18.0);
    sky += vec3(1.0, 0.94, 0.72) * hasStar * dotMask * tw * uStarStrength * smoothstep(0.12, 0.62, t);
  }

  // Sculpted volumetric ACNH cumulus clusters positioned cleanly like ref_3d_beach_lobby_v2!
  float drift = uTime * 0.0038;
  vec2 cp = vec2((pIso.x - uSkyPan) * max(.85 / uAspect, 1.28), pIso.y);
  float cl = 0.0;
  float cShade = 1.0;
  float sh = 1.0;

  // Upper-left cozy cumulus peeking behind left palm trunk
  float c1 = puffCloud(cp, vec2(mod(-0.28 + drift * 0.35 + 0.9, 1.8) - 0.9, uCove ? .155 : .36), 0.145, sh);
  if (c1 > cl) { cl = c1; cShade = sh; }
  // Lower-left airy puff gently above the distant green islet
  float c2 = puffCloud(cp, vec2(mod(-0.19 + drift * 0.28 + 0.9, 1.8) - 0.9, 0.058), 0.060, sh);
  if (c2 > cl) { cl = c2; cShade = sh; }
  // Right-horizon billowing cloud bank rising behind the sailboat
  float c3 = puffCloud(cp, vec2(mod(0.22 + drift * 0.32 + 0.9, 1.8) - 0.9, 0.053), uCove ? .128 : .081, sh);
  if (c3 > cl) { cl = c3; cShade = sh; }
  // Upper-right wispy puff near top-right fronds
  float c4 = puffCloud(cp, vec2(mod(0.34 + drift * 0.42 + 0.9, 1.8) - 0.9, uCove ? .192 : .33), 0.100, sh);
  if (c4 > cl) { cl = c4; cShade = sh; }
  if (uCove) {
    float c5 = puffCloud(cp, vec2(mod(.014 + drift*.33 +.9,1.8)-.9,.142),.053,sh);
    if (c5 > cl) { cl = c5; cShade = sh; }
    float c6 = puffCloud(cp, vec2(mod(.359 + drift*.25 +.9,1.8)-.9,.043),.093,sh);
    if (c6 > cl) { cl = c6; cShade = sh; }
  }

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
uniform vec2 uSunRay;
uniform vec2 uMoonRay;
uniform float uSunStrength;
uniform float uMoonStrength;
uniform float uGlitter;
uniform float uPier;
uniform vec3 uPierLamps[4];
uniform vec3 uPierTint;
${COVE_GLSL}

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

// A rough, horizontal sea spreads the reflected source into a vertical band.
// Only this broad envelope depends on the eye. Wave phase never does.
float lightPath(vec2 ray, vec2 light) {
  vec2 d = (ray - light) / vec2(.039 + ray.y*.077, .31);
  return exp(-dot(d,d)) * smoothstep(-.014,.022,light.y);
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
  float along = wx;
  if (uCove) {
    // Curl the same advancing crest from right to left around the spit.
    along = (wx - wz)*.73;
    seaDist = coveDistance(wx,wz) + sin(uTime*1.3 + along*.9)*.085 + sin(along*2.1-uTime)*.034;
  }

  // Evaluate derivatives before discarding any shoreline fragments. Suppress
  // subpixel ripples at grazing angles without rescaling the waves themselves.
  vec2 footprint = fwidth(vWorldPos.xz);
  float pixel = max(footprint.x, footprint.y);
  float fine = 1. - smoothstep(.016,.082,pixel);
  float medium = 1. - smoothstep(.066,.28,pixel);
  float broad = 1. - smoothstep(.32,1.1,pixel);

  // Discard dry sand region seamlessly past the wet waterline lip
  if (seaDist < -0.26) discard;

  // Distance depth curve: 0 at shoreline -> 1 at distant horizon (z = -45)
  float depthT = clamp(seaDist / 26.0, 0.0, 1.0);
  if (uCove) depthT = clamp(.091*seaDist + max(0.,-wz-1.)*.035, 0., 1.);
  float midT = smoothstep(0.012, 0.195, depthT);
  float farT = smoothstep(0.18, 0.78, depthT);

  // Luminous sunlit Caribbean turquoise gradient (linear space!)
  vec3 shallowTint = mix(uSeaShallow, vec3(0.61, 0.84, 0.62), 0.30 * (1.0 - uNightMix));
  vec3 col = mix(shallowTint, uSeaMid, midT);
  col = mix(col, uSeaDeep, farT);
  if (uCove) col += vec3(.014,.085,.053)*(1.-farT)*(.94-.82*uNightMix);

  // Swell, crests, caustics and glitter all travel in metres across the lagoon.
  float swell = mix(.5, noise(vec2(wx * .86 + uTime * .06, wz * .78 - uTime * .21)), broad);
  vec2 flow = vWorldPos.xz * vec2(4.16, 4.6) + vec2(.055, .29) * uTime;
  // Lower-frequency crests take over in the distance. Both layers use the
  // same surface coordinates so the hand-off has no moving texture boundary.
  float chop = mix(.5, noise(vec2(wx*1.73, wz*.97-uTime*.16) + swell*.7), broad);
  float cap = mix(chop, noise(flow + vec2(swell * .5, swell)), medium);
  float ripple = mix(chop, noise(flow * vec2(2.35, 2.8) - vec2(.1, uTime * .52)), fine);
  col *= 0.72 + 0.27 * swell + 0.20 * cap;
  // Bands of darker water curl over sunlit sandbars.
  float ridge = sin(wz*2.54 + wx*0.69 - uTime*.94 + swell*4.1) * .5 + .5;
  col *= 1.0 - .17 * ridge * (1.0-farT);
  col += uSeaShallow * smoothstep(.84,1.,ridge) * (.06+.13*cap) * (1.-farT);
  col = mix(col, uSkyHorizon, 0.12 * smoothstep(0.50, 0.88, cap) * smoothstep(0.4, 3.0, seaDist));
  if (uCove) {
    // The sandbar catches the light through the ripples. A deeper pool
    // behind the bar and cloud shadows break up the even depth gradient.
    float shoal = .5+.5*sin(seaDist*3.8 + .48*wz + swell*5.);
    col = mix(col, uSeaShallow, .29*shoal*(1.-farT));
    col *= .86+.29*smoothstep(.23,.73,swell)+.083*cap;
    float sky = smoothstep(.61,.87, .54*ripple+.46*cap);
    col = mix(col, uSkyHorizon, sky*(.27-.17*farT));
    col += vec3(.018,.072,.095)*smoothstep(.38,.84,farT)*(1.-uNightMix)*(.5+.78*cap);
  }

  // One refracted, broken caustic layer under the water, fading before the deep channel.
  float causticZone = smoothstep(0.18, 1.3, seaDist) * (1.0 - smoothstep(2.8, 9.0, seaDist));
  if (causticZone > 0.005) {
    vec2 p = vec2(wx * 1.62, wz * 1.33 - uTime * 0.12);
    p += vec2(swell, cap * 0.21 + 0.13*sin(wx*5.0 + uTime)) * 0.57;
    if (uCove) {
      p *= 1.88;
      p += .18*sin(3.1*p.yx + .4*uTime) + .10*sin(5.6*p.xy - uTime*.45);
    }
    float edge = voronoiEdge(p, uTime * 0.62);
    float lace = (1.0 - smoothstep(0.008, 0.095, edge)) * (0.27 + 0.73*smoothstep(0.22, 0.74, ripple));
    if (uCove) lace = (1.-smoothstep(.004,.112,edge))*smoothstep(.35,.75,ripple)*.42;
    col += vec3(0.84, 1.0, 0.76) * lace * causticZone * (1.0 - uNightMix) * .42 * fine;
  }

  float rangeZ = max(.1, cameraPosition.z - wz);
  vec2 ray = vec2(wx - cameraPosition.x, cameraPosition.y - vWorldPos.y) / rangeZ;
  float path = lightPath(ray, uSunRay) * uSunStrength + lightPath(ray, uMoonRay) * uMoonStrength;
  float glints = smoothstep(0.76,0.87, ripple * 0.71 + cap * 0.29);
  float sunTrail = mix(.5,noise(flow * vec2(2.1,3.5) + vec2(cap*1.15,uTime*.5)),fine);
  float twinkle = smoothstep(.59,.81,sunTrail + .10*ripple) * smoothstep(.25,.73,cap);
  vec3 skyGlint = mix(uSunColor, vec3(0.63,0.84,1.0), uNightMix);
  float glimmer = path * (.056 + twinkle*.85 + .29*smoothstep(.64,.91,cap)) + glints * (.17 + path) * (.45+.55*fine);
  col += skyGlint * glimmer * uGlitter * smoothstep(.10,1.65,seaDist);
  if (uCove && seaDist > .15) {
    // Ripples briefly align to scatter points of sunlight. Spacing and
    // star size are projected from the sea plane, including in close-ups.
    vec2 cell = vec2(wx, wz*.55)*3.7;
    vec2 id = floor(cell);
    vec2 pt = abs(fract(cell) - .21 - .58*hash22(id));
    float pulse = smoothstep(.88,1.,sin(uTime*3.9+hash(id)*60.));
    float flare = exp(-28.*length(pt)) + .75*exp(-8.*max(pt.x,pt.y)-50.*min(pt.x,pt.y));
    float spark = 4.8*flare*pulse*step(.78,hash(id+.31))*(1.-farT);
    col += skyGlint*uGlitter*(spark*.76*fine+(.13-.11*farT)*smoothstep(.64,.88,sunTrail)*smoothstep(.55,.78,cap));
  }
  if (uPier > .01 && wz>.3 && seaDist > .0) {
    // Trace back to the front rail through the mirrored viewing ray. A
    // capillary ripple breaks each reflected light into dancing ribbons.
    vec2 wave = vec2(swell-.5,ripple-.5)*.45 + (cap-.5)*.21;
    float streak = 0.;
    for(int i=0;i<4;i++) {
      vec3 lamp = uPierLamps[i];
      vec2 mirror = vec2(lamp.x-cameraPosition.x, cameraPosition.y+lamp.y-2.*vWorldPos.y);
      vec2 d = ray * (cameraPosition.z-lamp.z) - mirror + wave;
      streak += exp(-dot(d*d,vec2(32.,3.1)));
    }
    col += uPierTint * streak * (.17+1.87*smoothstep(.42,.73,ripple))*uPier;
  }

  // A thin scalloped lip, draining holes and a second broken wave.
  float laceNoise = fbm(vec2(along * 3.1 + uTime * 0.20, seaDist * 3.8 - uTime * 0.36));
  float foamWave = seaDist + (laceNoise - 0.5) * 0.44 + sin(along * 5.0 + uTime) * 0.065;
  if (uCove) foamWave += seaDist*.68;
  float mainLip = smoothstep(-0.01, 0.04, foamWave) * (1.0 - smoothstep(0.10, 0.57, foamWave));
  float holes = noise(vec2(along * 18.0, seaDist * 9.0 - uTime * 0.58));
  float lacyCut = mainLip * (1.0 - 0.79 * smoothstep(0.40, 0.67, holes) * smoothstep(0.1, 0.3, foamWave));
  float breaker = abs(foamWave - 0.98 + sin(wx*4.2 + uTime*0.7)*0.14);
  float foamAmt = clamp(lacyCut + (1.0 - smoothstep(0.015,0.12,breaker)) * smoothstep(0.37,0.64,laceNoise)*0.65, 0.0,1.0);
  float froth = noise(vec2(wx*33.,wz*38.+uTime*1.48)+laceNoise*3.);
  if (uCove) {
    // The backwash leaves detached, scalloped strings of white foam.
    float roll = .82 + .18*sin(along*2. + uTime*1.2) + (holes-.5)*.16;
    float back = abs(foamWave-roll);
    float trailing = smoothstep(.23,.56,laceNoise)*smoothstep(.29,.71,froth+.16*holes);
    foamAmt += (1.-smoothstep(.016,.155,back)) * trailing*.88;
    foamAmt += (1.-smoothstep(.03,.29,abs(foamWave-.28)))*smoothstep(.48,.61,froth)*.48;
  }
  float flecks = smoothstep(.63,.78,froth)*smoothstep(.35,.58,holes);
  foamAmt = clamp(foamAmt + .74*flecks*(1.-smoothstep(.24,1.08,foamWave))
       *smoothstep(-.09,.06,foamWave),0.,1.);
  // A warm, translucent film shows the bottom through the holes in the receding wave.
  float bottom = (1.-smoothstep(.02,1.24,foamWave)) * (1.-uNightMix);
  col = mix(col, vec3(.92,.65,.41)*uFoamColor, bottom*((uCove ? .49 : .66)+.18*holes));
  float rim = 1.-smoothstep(.015,.05,abs(foamWave-.045));
  float tuft = smoothstep(.27,.68,laceNoise+.3*froth) * (1.-smoothstep(.12,.47,foamWave));
  col = mix(col, uFoamColor*(.87 + .34*froth + .33*tuft + .17*rim), foamAmt);

  // Soft atmospheric perspective blending cleanly into the sky horizon at z -> -45!
  float horFog = smoothstep(0.42, 1.0, clamp(seaDist / 41.0, 0.0, 1.0));
  if (uCove) horFog = smoothstep(24.,47.,-wz);
  col = mix(col, mix(uSeaDeep, uSkyHorizon, 0.32), horFog * 0.65);

  // Water strictly begins INSIDE/BEHIND the white lacy surf lip (ZERO raw blue hairline ahead of foam!)
  float waterAlpha = smoothstep(0.05, 0.23, foamWave);
  float alpha = clamp(max(waterAlpha * 0.95, foamAmt * 0.98), 0.0, 1.0);
  if (uCove) alpha = mix(alpha,1.,smoothstep(.62,1.19,seaDist));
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
${COVE_GLSL}

void main() {
  float wx = vWorldPos.x;
  float wz = vWorldPos.z;
  float sz = -1.62 + wx * 0.24 + sin(wx * 0.85) * 0.12;
  // Positive shoreDist = shoreward onto the wet beach!
  float shoreDist = wz - sz;
  if (uCove) shoreDist = -coveDistance(wx,wz)*1.33;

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
// 4. Honey lager and painted mint glass
// ──────────────────────────────────────────────────────────────────────────────
// One turned profile drives the wall, drink, bubbles and condensation. The raised
// crown bead sits over a smaller retaining ring, separated by a shallow groove.
const BODY_RADIUS = .280;
const LAGER_PROFILE: [number, number][] = [
  [.225, .000], [.251, .006], [.270, .021], [.280, .045],
  [.282, .074], [BODY_RADIUS, .108], [BODY_RADIUS, .969],
  [.278, 1.014], [.269, 1.060], [.252, 1.100], [.227, 1.134],
  [.192, 1.163], [.166, 1.189], [.151, 1.216], [.143, 1.249],
  [.128, 1.374], [.106, 1.682], [.102, 1.783],
  [.106, 1.799], [.119, 1.812], [.122, 1.826], [.118, 1.839],
  [.107, 1.852], [.109, 1.862], [.125, 1.875], [.132, 1.895],
  [.132, 1.914], [.127, 1.932], [.115, 1.945], [.101, 1.950],
];
const FILL_HEIGHT = 1.505;
const WALL = .018;
const FILL_BASE = .09;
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
uniform float uTime;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
  float h = smoothstep(.10, 1.54, vLocalPos.y);
  vec3 honey = mix(vec3(1.,.31,.024), vec3(1.15,.66,.067), h);
  vec3 edge = mix(vec3(.81,.173,.015), vec3(1.,.40,.028), h);
  vec3 col = mix(edge, honey, smoothstep(.23,.81,facing));
  float warmth = .16 + .02*sin(uTime*1.3);
  col += vec3(.12,warmth,.028)*smoothstep(.72,1.,facing);
  col = mix(col,vec3(1.12,.83,.24),.65*smoothstep(1.40,1.51,vLocalPos.y));
  col *= mix(vec3(1.), vec3(.46,.52,.76), uNightMix);
  gl_FragColor = vec4(col,.96);
  #include <colorspace_fragment>
}
`;

// Short round brushstrokes follow the turned silhouette all the way up the neck.
const BEER_GLASS_FRAG = /* glsl */ `
precision highp float;
uniform float uNightMix;
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

float dab(vec2 p, vec2 center, vec2 radius) {
  vec2 d = (p - center) / radius;
  return 1. - smoothstep(.53,1.14,dot(d,d));
}

void main() {
  float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
  float y = vLocalPos.y;
  float x = vLocalPos.x / max(length(vLocalPos.xz), .001);
  float neck = smoothstep(1.46,1.60,y);
  float lip = smoothstep(1.786,1.822,y);
  float lipLight = 1. - smoothstep(.006,.030,abs(y-1.926));
  float lipShade = 1. - smoothstep(.006,.029,abs(y-1.856));
  float heel = 1. - smoothstep(.07,.116,y);
  float edge = 1. - smoothstep(.13,.62,facing);
  float paper = smoothstep(.12,.245,y)*(1.-smoothstep(.87,.976,y));

  vec3 mint = mix(vec3(.44,.96,.87), vec3(.04,.45,.48), edge);
  vec3 glass = mix(vec3(1.0,.85,.37), mint, max(neck,heel*.63));
  glass = mix(glass, vec3(.026,.30,.34), lipShade*.78);
  glass *= mix(vec3(1.),vec3(.32,.46,.68),uNightMix);

  vec2 p = vec2(x,y);
  float shoulder = dab(p,vec2(-.54,1.066),vec2(.193,.077));
  float fleck = dab(p,vec2(-.235,1.148),vec2(.088,.027));
  float stroke = dab(p,vec2(-.615,1.49),vec2(.165,.268));
  float stripe = dab(p,vec2(.708,1.002),vec2(.080,.124));
  float heelLight = dab(p,vec2(-.39,.057),vec2(.46,.020));
  float shine = shoulder*.89 + fleck*.87 + stroke*.81 + stripe*.46
              + heelLight*.72 + lipLight*.63;
  vec3 white = mix(vec3(1.1,1.07,.94), vec3(.70,.91,1.1), uNightMix);
  glass = mix(glass,white,min(1.,shine*1.44));
  float opacity = .048 + edge*.32 + neck*(.26+edge*.37)
                + lip*.36 + lipShade*.29 + heel*.41;
  gl_FragColor = vec4(glass, min(.96,max(shine,opacity)) * (1.-paper*.89));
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

/** A matching sun and two curling waves, legible at counter scale. */
function makeBeerLabelTexture(): THREE.CanvasTexture {
  const c = makeCanvas(192, 214);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff4d8';
  ctx.fillRect(0, 0, 192, 214);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ctx.fillStyle = '#ff9617';
  ctx.lineWidth = 9;
  ctx.translate(96, 97);
  ctx.beginPath();
  ctx.arc(0, 0, 36, Math.PI, Math.PI*2);
  ctx.fill();
  for (let i=0; i<7; i++) {
    const a = -(i+.5)*Math.PI/7;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a)*48, Math.sin(a)*48);
    ctx.lineTo(Math.cos(a)*65, Math.sin(a)*65);
    ctx.stroke();
  }
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#1fb4b3';
  for (const y of [26,62]) {
    ctx.beginPath();
    ctx.moveTo(-64,y);
    ctx.bezierCurveTo(-25,y-30,16,y+30,64,y-3);
    ctx.stroke();
  }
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
  private readonly rimLight = new THREE.DirectionalLight(0xffebcc, .46);
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly oceanUniforms: Record<string, THREE.IUniform>;
  private readonly moonlitSand = new THREE.Color(0x9db7e7);
  private readonly sandMat: THREE.MeshStandardMaterial;
  private readonly wetSandUniforms: Record<string, THREE.IUniform>;
  private readonly beachScatter: THREE.Mesh;
  private readonly splashShore = new THREE.Group();
  private readonly cove: THREE.Group;
  private readonly moveCove: (t:number, night:number) => void;
  private readonly shop: SeasideShop;
  private readonly stand = new THREE.Group();
  private readonly pierLamps = Array.from({ length: 4 }, () => new THREE.Vector3());
  private openingGlints?: OpeningGlints;
  private readonly pointer = new THREE.Vector2();
  private readonly ray = new THREE.Raycaster();
  private readonly focal = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly shot = new THREE.Vector3();
  private framing = 0;
  private shift = 0;
  private view?: ShopView;
  private reflection!: THREE.SkinnedMesh;
  private readonly bottleGroup: THREE.Group;
  private readonly beerUniforms = { uTime: { value: 0 }, uNightMix: { value: 0 } };
  private beerBubbles!: THREE.InstancedMesh;
  private readonly beerBubbleSpecs: BeerBubbleSpec[] = [];
  private readonly bubbleDummy = new THREE.Object3D();
  private readonly palmLeft: THREE.Group;
  private readonly palmRight: THREE.Group;
  private readonly palmShadowMesh: THREE.Mesh;
  private readonly sailboat: THREE.Group;
  private readonly toyBoat = new THREE.Mesh(buildGuestKeepsake('puppy'), makeAcnhMat({
    vertexColors: true, roughness: .55, envMapIntensity: .57,
  }));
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

  constructor(envMap: THREE.Texture, skuFactory: SkuModelFactory) {
    this.scene.environment = envMap;
    this.scene.fog = new THREE.Fog(0xc7edff, 10, 68);
    this.shop = new SeasideShop(skuFactory);
    this.stand.add(this.shop.root);
    this.stand.rotation.y = .51;
    this.scene.add(this.stand, this.splashShore);

    // 1. Live Procedural Sky + Volumetric ACNH Clouds + True Circular Sun/Moon/Stars
    this.bgUniforms = {
      uTime: { value: 0 },
      uAspect: { value: 0.462 },
      uHorizonY: { value: 0.48 },
      uSkyPan: { value: 0 },
      uSkyTop: { value: new THREE.Color('#3b9eff') },
      uSkyMid: { value: new THREE.Color('#74c8ff') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uSeaHorizon: { value: new THREE.Color('#226eb6') },
      uCloudTop: { value: new THREE.Color('#ffffff') },
      uCove: { value: false },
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

    this.rimLight.position.set(2.5, 2.3, 5.0);
    this.scene.add(this.rimLight);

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
      uCove: { value: false },
      uPier: { value: 0 },
      uPierLamps: { value: this.pierLamps },
      uPierTint: { value: new THREE.Color() },
      uTime: { value: 0 },
      uSeaDeep: { value: new THREE.Color('#198be0') },
      uSeaMid: { value: new THREE.Color('#1cc4cf') },
      uSeaShallow: { value: new THREE.Color('#4decd9') },
      uSkyHorizon: { value: new THREE.Color('#bdeaff') },
      uFoamColor: { value: new THREE.Color('#ffffff') },
      uSunColor: { value: new THREE.Color('#fff5cc') },
      uNightMix: { value: 0 },
      uSunRay: { value: new THREE.Vector2() },
      uMoonRay: { value: new THREE.Vector2() },
      uSunStrength: this.bgUniforms.uSunStrength,
      uMoonStrength: this.bgUniforms.uMoonStrength,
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
    this.splashShore.add(oceanMesh);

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
    this.splashShore.add(sandMesh);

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
      uCove: this.oceanUniforms.uCove,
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
    this.splashShore.add(wetSand);
    const coast = buildShopCoast(sandMat, wetMat, oceanMat);
    this.cove = coast.group;
    this.moveCove = coast.update;
    this.scene.add(this.cove);

    // 6. SOFT DAPPLED FEATHERED PALM-FROND SHADOW ON LOWER-LEFT FOREGROUND SAND!
    // Follow the dune height. A flat horizontal receiver intersects the sloped beach.
    const shadeGeo = new THREE.PlaneGeometry(3.8, 3.2, 24, 18);
    shadeGeo.rotateX(-Math.PI / 2);
    const shade = shadeGeo.attributes.position;
    for (let i = 0; i < shade.count; i++) {
      shade.setY(i, beachY(shade.getX(i) - 1.32, shade.getZ(i) + 1.18) + 0.012);
    }
    this.palmShadowMesh = new THREE.Mesh(shadeGeo, new THREE.MeshBasicMaterial({
      map: makePalmShadowTexture(), transparent: true, depthWrite: false,
    }));
    this.palmShadowMesh.position.set(-1.32, 0, 1.18);
    this.palmShadowMesh.renderOrder = 1;
    this.scene.add(this.palmShadowMesh);

    // The original bottle is now physically anchored to the evolving counter.
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.set(.395,.336,.395);
    this.bottleGroup.position.y = -.013;
    this.bottleGroup.rotation.y = -.48;
    this.shop.bottleAnchor.add(this.bottleGroup);

    // 9. SCULPTED PEARLESCENT FLUTED SCALLOP SHELL & PLUMP ORGANIC 5-ARM STARFISH tilted cleanly toward camera!
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(1.06);
    this.scallop.rotation.set(.45, 0.24, 0.23);
    this.restOnSand(this.scallop, -1.14, 2.34);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(.74);
    this.starfish.rotation.set(0.78, 0.315, 0);
    this.restOnSand(this.starfish, -.83, 2.23);
    this.scene.add(this.starfish);

    // Small fragments of shell and fallen blossoms clustered along the high-water line.
    const fragments: THREE.BufferGeometry[] = [];
    const colors = [0xd38956, 0xffeee0, 0xfaac7b, 0xc08958];
    for (const [x, z, count] of [[-1.57, 2.38, 5], [-.65, 2.04, 6], [.92, -.65, 4], [-.42, 1.68, 3]]) {
      for (let j = 0; j < count; j++) {
        const px = x + 0.067 * Math.sin(j * 2.3 + x) + j * 0.018;
        const pz = z + 0.11 * Math.cos(j * 1.74 + z);
        const r = (0.019 + 0.006 * Math.sin(z * 13 + j)) / (1 + 0.38 * j);
        const chip = buildSculptedCoastalBoulderGeo(r, r * 0.58, r * 0.72, j + 4);
        const tint = new THREE.Color(colors[j % colors.length]);
        const c = chip.getAttribute('color');
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i)*tint.r, c.getY(i)*tint.g, c.getZ(i)*tint.b);
        chip.translate(px, beachY(px, pz), pz);
        fragments.push(chip);
      }
    }
    const flower = buildPlumeria();
    flower.rotateX(0.41);
    flower.translate(-1.47, beachY(-1.47, 2.15) + .012, 2.15);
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
    this.toyBoat.visible = false;
    this.cove.add(this.toyBoat);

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
    const reflection = this.reflection = new THREE.SkinnedMesh(mesh.geometry, mat);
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

  /** Keep the foreground trunk outside the play area as the viewport widens. */
  private positionCornerPalms(aspect: number): void {
    const span = 6.8 * Math.max(.46, aspect);
    this.palmLeft.scale.setScalar(2.21);
    this.palmLeft.position.set(-.45*span, 5.10, 3.13);
    this.palmRight.scale.setScalar(2.34);
    this.palmRight.position.set(.56*span, 5.34, 3.13);
  }

  private buildBeerBottle(): THREE.Group {
    const grp = new THREE.Group();

    // Close the inside of the mouth so the first glass ridge has a visible thickness.
    const glassPts = [
      new THREE.Vector2(0, .021),
      new THREE.Vector2(.194, .005),
      ...LAGER_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
      new THREE.Vector2(.087, 1.949),
      new THREE.Vector2(.080, 1.941),
      new THREE.Vector2(.080, 1.867),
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
      new THREE.Vector2(.219, .001),
      new THREE.Vector2(.254, .024),
      new THREE.Vector2(.268, .044),
      new THREE.Vector2(.263, .091),
      new THREE.Vector2(.220, .080),
      new THREE.Vector2(0, .080),
    ];
    const baseRim = new THREE.Mesh(
      new THREE.LatheGeometry(puntPts, 32),
      new THREE.MeshStandardMaterial({
        color: 0xffdb8a,
        roughness: .45,
        transparent: true,
        opacity: .5,
        depthWrite: false,
      }),
    );
    baseRim.renderOrder = 2;
    baseRim.castShadow = true;
    grp.add(baseRim);

    // 2. Luminous Backlit Golden-Honey Lager Liquid Core!
    const liqPts = [
      new THREE.Vector2(0, FILL_BASE),
      new THREE.Vector2(.243, FILL_BASE),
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

    // A few large pearls travel through the honey instead of a noisy white fizz.
    const bubGeo = new THREE.SphereGeometry(1, 8, 5);
    const bubMat = new THREE.MeshBasicMaterial({
      color: 0xfff8cc,
      transparent: true,
      opacity: .65,
      depthWrite: false,
    });
    const bubCount = 16;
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
        radialFrac: .11 + rndB() * .59,
        y: .1 + rndB() * (FILL_HEIGHT - .12),
        speed: .13 + rndB() * .16,
        size: .008 + rndB() * .009,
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
        normalScale: new THREE.Vector2(.34, .34),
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
    const labelGeo = new THREE.CylinderGeometry(BODY_RADIUS + .002, BODY_RADIUS + .002, .80, 36, 1, true, -1.17, 2.34);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      transparent: true,
      depthWrite: false,
      roughness: .72,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = .554;
    labelMesh.renderOrder = 5;
    grp.add(labelMesh);

    // Group the cool beads into a few pairs, leaving the face and lettering clear.
    const beads = [
      [.25, 1.124, .018], [.49, 1.098, .012],
      [.86, 1.01, .016], [-.79, .956, .015], [-.81, .914, .010],
      [.64, .169, .014], [.51, .14, .009],
    ];
    const drops = new THREE.InstancedMesh(bubGeo, bubMat, beads.length);
    const dummy = new THREE.Object3D();
    beads.forEach(([angle, y, r], i) => {
      const radius = lagerRadius(y);
      dummy.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      dummy.rotation.y = angle;
      dummy.scale.set(r, r * 1.18, r * .42);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    });
    drops.renderOrder = 7;
    grp.add(drops);

    // Cut tip inside the opening and rind resting on the right-hand lip.
    const limeGrp = buildSculptedLimeWedge(.208, .79);
    limeGrp.position.set(.002, 2.100, -.007);
    limeGrp.rotation.set(.07, -.57, -.30);
    limeGrp.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.renderOrder = 5;
    });
    grp.add(limeGrp);

    // A milky rolled lip keeps the opening visible against the high clouds.
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(.107, .018, 8, 36),
      new THREE.MeshStandardMaterial({
        color: 0xd3fff3,
        roughness: .42,
        transparent: true,
        opacity: .63,
        depthWrite: false,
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
      lift = Math.max(lift, beachY(v.x, v.z) - v.y);
    }
    group.position.y = lift - .004;

    const shadow = new THREE.PlaneGeometry(.34, .238, 5, 4);
    shadow.rotateX(-Math.PI/2);
    const p = shadow.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i) + x, pz = p.getZ(i) + z + .03;
      p.setXYZ(i, px, beachY(px, pz) + .003, pz);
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
    if (this.mode !== mode) this.framing = 0;
    this.mode = mode;
    const lobby = mode === 'lobby';
    this.cove.visible = this.stand.visible = this.oceanUniforms.uCove.value = lobby;
    this.bgUniforms.uCove.value = lobby;
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.far = lobby ? 51 : 68;
    if (lobby) this.rimLight.position.set(-3.9, 2.85, -5.1);
    else this.rimLight.position.set(2.5, 2.3, 5.0);
    this.splashShore.visible = !lobby;
    this.scallop.visible = this.starfish.visible = this.beachScatter.visible = lobby;
    this.palmLeft.visible = this.palmShadowMesh.visible = lobby;
    this.palmRight.visible = lobby && this.camera.aspect > .82;
    this.island.scale.setScalar(lobby ? 1.88 : .78);
    this.island.position.set(lobby ? -1.2 : -3.84, -.02, lobby ? -27 : -21.2);
    this.sailboat.scale.setScalar(lobby ? 1.22 : .94);
    this.sailboat.position.z = lobby ? -23.8 : -23;
    this.keyLight.position.z = lobby ? 2.95 : -3.45;
    this.crab.setMode(mode);
    this.crab.root.visible = this.reflection.visible = true;
    this.crab.root.scale.setScalar(1);
  }

  private shopBlend = 1;
  setShop(view: ShopView, blend = 1): void {
    this.shopBlend = blend;
    if (view === this.view) return;
    const wasDeck = this.view?.built.pier !== undefined;
    this.view = view;
    this.shop.sync(view);
    // Keep the same camera, coast and tide as the café grows. The platform
    // extends toward the sea, and its top surface lifts clear of the wash.
    const deck = view.built.pier !== undefined;
    // Follow the contour of the dry sand clear of the new landing steps.
    if (wasDeck !== deck) {
      const dir = deck ? 1 : -1;
      for (const shell of [this.scallop, this.starfish]) {
        const p = shell.position;
        const y = beachY(p.x, p.z);
        p.x -= .35 * dir;
        p.z += .20 * dir;
        p.y += beachY(p.x, p.z) - y;
      }
    }
    const scale = deck ? .574 : view.tier === 3 ? .758 : view.tier === 2 ? .952 : 1;
    this.stand.scale.setScalar(scale);
    this.stand.position.set(deck ? -.32 : -.38, .118 + (deck ? .55 * scale : 0), 0);
    this.stand.updateMatrix();
    if (deck && view.built.lantern != null) {
      this.pierLamps.forEach((lamp, i) => lamp.fromArray(pierPost(i)).applyMatrix4(this.stand.matrix));
      this.oceanUniforms.uPierTint.value.setHex(bulbs[view.built.lantern]);
    }
    this.bottleGroup.visible = view.focus !== 'intro' && view.focus !== 'menu';
    this.toyBoat.visible = view.focus === 'lobby' && view.gifts.includes('puppy');
  }

  hitShop(x: number, y: number): string | null {
    if (this.mode !== 'lobby' || !this.view) return null;
    if (this.toyBoat.visible) {
      this.crabScreenTmp.copy(this.toyBoat.position);
      this.crabScreenTmp.y += .18;
      this.crabScreenTmp.project(this.camera);
      const cx = (this.crabScreenTmp.x + 1)*.5*this.viewW;
      const cy = (1 - this.crabScreenTmp.y)*.5*this.viewH;
      if (Math.hypot(x-cx,y-cy) < Math.max(21, this.viewW*.062)) return 'puppy';
    }
    this.pointer.set(2*x/this.viewW - 1, 1 - 2*y/this.viewH);
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.shop.hit(this.ray);
  }

  /** Frame the requested display in the clear part of the screen. A shifted
   * lens keeps the horizon level and leaves the bottom sheet below the focus. */
  private frameShop(dt: number): void {
    const v = this.view;
    const intro = v?.focus === 'intro';
    const t = v?.intro ?? 0;
    const detail = v && !intro ? this.shop.focus(v) : null;
    this.palmLeft.visible = !detail && !intro;
    this.palmRight.visible = !detail && !intro && this.camera.aspect > .82;
    this.focal.set(0, 1.13, 0);
    let width = 4.59, angle = .216, shift = 0, yaw = 0;
    if (this.openingGlints) this.openingGlints.visible = false;
    if (intro) {
      ({ width, angle, yaw, shift } = frameOpening(t, this.focal, this.stand.matrix));
      if (!this.openingGlints) {
        this.openingGlints = new OpeningGlints();
        this.stand.add(this.openingGlints);
      }
      this.openingGlints.at(t);
    } else if (detail && v) {
      this.focal.set(detail.x, detail.y, detail.z).applyMatrix4(this.stand.matrix);
      width = detail.width * this.stand.scale.x;
      angle = v.focus === 'menu' ? .21 : v.focus === 'guest' ? .16 : .25;
      shift = v.focus === 'guest' ? .30 : .43;
    } else if (v?.focus === 'build') {
      // Whole-store upgrades need a wide shot above the editing drawer.
      shift = .36;
      this.focal.y = 1.38;
    }
    const camera = this.camera;
    const aspect = Math.min(camera.aspect, .535);
    const distance = width / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * aspect);
    const sway = Math.min(width*.006, .023);
    this.eye.set(this.focal.x + Math.sin(this.clock*.42)*sway + Math.sin(yaw)*Math.cos(angle)*distance,
      this.focal.y + Math.sin(angle)*distance + Math.cos(this.clock*.36)*sway*.5,
      this.focal.z + Math.cos(yaw)*Math.cos(angle)*distance);

    const k = this.framing && !intro ? 1-Math.exp(-dt*10.5*THREE.MathUtils.smoothstep(this.shopBlend, 0, 1)) : 1;
    this.framing = 1;
    camera.position.lerp(this.eye,k);
    this.shot.lerp(this.focal,k);
    this.shift += k*(shift - this.shift);
    camera.lookAt(this.shot);
    camera.projectionMatrix.elements[9] = -this.shift;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private placeCrab(): void {
    const v = this.view;
    if (this.mode !== 'lobby' || !v) return;
    const root = this.crab.root;
    const walk = root.position.x - .46;
    const intro = v.focus === 'intro';
    const deck = v.built.pier !== undefined;
    root.visible = intro || v.focus === 'lobby';
    this.reflection.visible = !intro && !deck;
    root.scale.setScalar(deck ? 1.18 : 1.43);
    if (intro) {
      const step = THREE.MathUtils.smoothstep(v.intro, 1.89, 3.38);
      root.position.set(-1.66 + step*.87, 0, 1.06 - step*.15).applyMatrix4(this.stand.matrix);
      root.position.y = beachY(root.position.x, root.position.z) + .006;
      root.scale.setScalar(.98);
      root.rotation.y += .36;
    } else if (deck) {
      root.position.set(-.38+walk*.52, .006, 3.16).applyMatrix4(this.stand.matrix);
    } else {
      const x = (v.tier === 3 ? 1.16 : 1.05) + walk*.86;
      const z = .98-walk*.47;
      root.position.set(x, beachY(x,z)+.006,z);
    }
  }

  /** Returns true when a lobby pointer/touch lands on the patrolling beach crab. */
  hitTestCrab(sx: number, sy: number): boolean {
    if (!this.crab.root.visible) return false;
    this.crab.getWorldCenter(this.crabScreenTmp).project(this.camera);
    const cx = (this.crabScreenTmp.x * 0.5 + 0.5) * this.viewW;
    const cy = (-this.crabScreenTmp.y * 0.5 + 0.5) * this.viewH;
    const hitR = this.mode === 'lobby'
      ? Math.max(24, Math.min(39, this.viewW*.073))
      : Math.max(44, Math.min(72, this.viewW*.13));
    return Math.hypot(sx - cx, sy - cy) <= hitR;
  }

  /** Triggers the coral crab's cute startled jump & double claw wave! */
  pokeCrab(): void {
    this.crab.poke();
  }

  readonly capture = __DEV__ ? {
    /** Returns the coral crab's current 2D screen position (useful for QA close-up inspection). */
    getCrabScreenPos: (): [number, number] => {
      this.crab.getWorldCenter(this.crabScreenTmp).project(this.camera);
      return [
        (this.crabScreenTmp.x * 0.5 + 0.5) * this.viewW,
        (-this.crabScreenTmp.y * 0.5 + 0.5) * this.viewH,
      ];
    },
  } : undefined;

  resize(w: number, h: number): void {
    this.viewW = Math.max(2, Math.round(w));
    this.viewH = Math.max(2, Math.round(h));
    const asp = Math.max(0.4, this.viewW / this.viewH);
    this.bgUniforms.uAspect.value = asp;
    this.camera.aspect = asp;
    this.camera.fov = this.mode === 'lobby' ? 49 : 38;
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
    this.bgUniforms.uSunStrength.value = w.sunStrength;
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
    const span = 2 / this.camera.projectionMatrix.elements[5];
    const horizontal = span * Math.min(1.10, this.camera.aspect * 1.02);
    this.oceanUniforms.uSunRay.value.set(w.sunX * horizontal, w.sunY * .91 * .86 * span);
    this.oceanUniforms.uMoonRay.value.set(w.moonX * horizontal, w.moonY * .86 * span);
    this.oceanUniforms.uGlitter.value = Math.min(1, w.sunStrength * 2.1 + w.moonStrength * 0.5);

    this.bgUniforms.uSeaHorizon.value.copy(this.oceanUniforms.uSeaDeep.value);

    this.wetSandUniforms.uSkyReflect.value.copy(this.bgUniforms.uSkyHorizon.value);
    this.wetSandUniforms.uWetSandBase.value.set('#c47e56').lerp(wetShade, w.starStrength * 0.9);

    this.keyLight.color.copy(w.vistaSunColor);
    this.keyLight.intensity = w.vistaSunInt * (1.08 - .28*w.starStrength);
    const lobby = this.mode === 'lobby';
    this.rimLight.intensity = lobby ? .56+1.14*dayBoost : .46;
    this.rimLight.color.setHex(lobby ? 0xffdc98 : 0xffebcc);
    if (lobby) this.rimLight.color.lerp(this.moonlitSand, w.starStrength);
    this.keyLight.position.x = this.mode === 'lobby' ? 4.85 + w.keyPos.x * .22 : w.keyPos.x * .74;
    (this.palmShadowMesh.material as THREE.MeshBasicMaterial).opacity = .81 * dayBoost;
    this.hemiLight.intensity = w.vistaHemiInt * (lobby ? .69 : .85);
    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
    this.sandMat.color.setHex(0xfff1dd).lerp(this.moonlitSand, w.starStrength);
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;
    this.bgUniforms.uTime.value = this.clock;
    this.oceanUniforms.uTime.value = this.clock;
    this.oceanUniforms.uPier.value = this.mode === 'lobby' && this.view?.built.lantern !== undefined
      ? this.oceanUniforms.uNightMix.value : 0;
    this.wetSandUniforms.uTime.value = this.clock;
    this.beerUniforms.uTime.value = this.clock;

    // Gentle living sea-breeze camera drift with EXACT horizon alignment matching ref_3d_beach_lobby_v2!
    if (this.mode === 'lobby') {
      this.shop.update(cdt, this.clock, this.oceanUniforms.uNightMix.value);
      this.moveCove(this.clock, this.oceanUniforms.uNightMix.value);
      this.frameShop(cdt);
    } else {
      const swayX = Math.sin(this.clock * 0.35) * 0.05;
      this.camera.position.set(swayX, 1.02, 5.10);
      this.camera.lookAt(0.0, 0.86, -4.6);
    }

    // Project exact 3D ocean horizon point (0, 0, -45) into normalized screen Y so sky meets 3D ocean with ZERO seam!
    this.camera.updateMatrixWorld();
    projectSeaLight(this.camera, this.oceanUniforms.uSunRay.value, this.bgUniforms.uSunPos.value);
    projectSeaLight(this.camera, this.oceanUniforms.uMoonRay.value, this.bgUniforms.uMoonPos.value);
    const basis = this.camera.matrixWorld.elements;
    this.bgUniforms.uSkyPan.value = this.mode === 'lobby'
      ? Math.atan2(basis[8], basis[10]) * this.camera.projectionMatrix.elements[5] * .5 : 0;
    this.horizonProbe.set(0, this.mode === 'lobby' ? .038 : 0, -47.5).project(this.camera);
    this.bgUniforms.uHorizonY.value = THREE.MathUtils.clamp(this.horizonProbe.y * 0.5 + 0.5, .25, .995);

    // Live effervescent carbonation micro-bubbles streaming continuously up inside the slender glowing golden beer!
    if (this.mode === 'lobby' && this.bottleGroup.visible) {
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
    this.sailboat.position.x = (this.mode === 'lobby' ? 5.48 : 2.48) + Math.sin(this.clock * 0.14) * 0.55;
    this.sailboat.position.y = -0.055 + Math.sin(this.clock * 2.1) * 0.025;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.7) * 0.04;
    if (this.toyBoat.visible) {
      this.toyBoat.position.set(1.27 + Math.sin(this.clock*.4)*.13, -.025 + Math.sin(this.clock*2.3)*.006, 2.97);
      this.toyBoat.rotation.set(.035*Math.cos(this.clock*2), -.31 + .2*Math.cos(this.clock*.4), .09*Math.sin(this.clock*2.23));
    }

    // Gentle tropical sea breeze sway on corner botanical palms & foreground dappled shadow
    const swayL = Math.sin(this.clock * 1.15) * 0.028;
    this.palmLeft.rotation.z = swayL;
    this.palmRight.rotation.z = Math.cos(this.clock * 1.08 + 0.5) * 0.028;
    this.palmShadowMesh.position.x = -1.32 + swayL * .9;

    // Live rigged 3D coral crab scuttling along the glossy wet tide strip & waving claws!
    this.crab.update(cdt, {
      getShoreZ: (x) => this.getShoreZ(x),
      getSandY: (x, z) => this.getSandY(x, z),
    });
    this.placeCrab();
  }

  refreshLocale(): void {
    // 3D bottle label and shop signage are now text-free artwork.
  }

  render(renderer: THREE.WebGLRenderer): void {
    // The composer has already cleared the full-size HDR target.
    renderer.render(this.bgScene, this.bgCam);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
