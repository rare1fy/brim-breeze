// Dedicated Live 3D Beach Diorama for 《满杯海风》 (Brim & Breeze)
// Renders TWO real-time 60fps Three.js 3D camera stages (ZERO 2D scene background PNGs!):
//   1. 'splash' (U01): Sunlit turquoise ocean cove with shimmering caustics, rolling white surf foam,
//      distant palm island & bobbing pastel sailboat, golden sandy beach with scallop shell & starfish.
//   2. 'lobby'  (U02): Photographic low-angle beach macro diorama — chilled translucent amber-glass
//      Corona-style beer bottle tilted in a wet sand mound with 64 condensation water droplets, fresh
//      green lime wedge in its neck & sunrise-wave paper label, plus an adorable animated 3D coral sand
//      crab scuttling gently sideways across wet sand leaving footprints, framed by swaying palm fronds!

import * as THREE from 'three';
import { makeCanvas } from '../../platform/index';
import type { BlendedWeather } from '../look/weather';

export type BeachBackdropMode = 'splash' | 'lobby';

const SKY_OCEAN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

const SKY_OCEAN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uLobbyMix; // 0 = splash wide ocean vista, 1 = lobby low-angle beach macro horizon
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSeaDeep;
uniform vec3 uSeaShallow;
uniform vec3 uSunColor;
uniform vec2 uSunPos;
uniform float uSunStrength;
uniform vec2 uMoonPos;
uniform float uMoonStrength;
uniform float uStarStrength;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  float hor = mix(0.47, 0.55, uLobbyMix);
  // True pixel-square isotropic coordinates: guarantees 100.0% circular Sun, Moon & Stars on EVERY viewport aspect!
  vec2 pIso = vec2((uv.x - 0.5) * uAspect, uv.y - hor);

  if (uv.y >= hor) {
    float t = clamp((uv.y - hor) / max(0.01, 1.0 - hor), 0.0, 1.0);
    vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.42, t));
    sky = mix(sky, uSkyTop, smoothstep(0.35, 1.0, t));

    float aboveHor = smoothstep(-0.004, 0.010, uv.y - hor);

    // True circular rising/setting Sun disc + soft sunlit corona (ZERO oval stretch!)
    if (uSunStrength > 0.01) {
      vec2 sunIso = vec2(uSunPos.x * min(1.35, uAspect * 1.15), uSunPos.y * 0.85);
      float sd = length(pIso - sunIso);
      float halo = exp(-sd * 5.0) * 0.34 + exp(-sd * 14.0) * 0.25;
      float disc = (1.0 - smoothstep(0.036, 0.044, sd)) * aboveHor;
      sky += uSunColor * halo * uSunStrength * (0.4 + 0.6 * aboveHor);
      sky = mix(sky, uSunColor * 1.12, disc * uSunStrength * 0.90);
    }

    // True circular rising/setting Crescent Moon (ZERO oval stretch!)
    if (uMoonStrength > 0.01) {
      vec2 moonIso = vec2(uMoonPos.x * min(1.35, uAspect * 1.15), uMoonPos.y * 0.85);
      float dM = length(pIso - moonIso);
      float dCut = length(pIso - (moonIso + vec2(0.018, 0.008)));
      float crescent = (1.0 - smoothstep(0.036, 0.041, dM)) * smoothstep(0.029, 0.034, dCut) * aboveHor;
      float mGlow = exp(-dM * 9.0) * 0.26 * (0.35 + 0.65 * aboveHor);
      sky += vec3(0.95, 0.94, 0.80) * mGlow * uMoonStrength;
      sky = mix(sky, vec3(1.0, 0.97, 0.80), crescent * uMoonStrength * 0.96);
    }

    // Fluffy stylized ACNH cumulus clouds
    vec2 cuv = vec2(uv.x * max(1.6, uAspect * 3.2) + uTime * 0.014, (uv.y - hor) * 5.2);
    float c1 = fbm(cuv);
    float c2 = fbm(cuv * 1.9 + vec2(3.7, 1.4));
    float cloudMask = smoothstep(0.56, 0.72, c1 * 0.72 + c2 * 0.28) * smoothstep(0.02, 0.20, t) * (1.0 - smoothstep(0.75, 0.98, t));
    vec3 cloudCol = mix(vec3(0.96, 0.99, 1.0), uSunColor * 0.4 + vec3(0.68), 0.25);
    sky = mix(sky, cloudCol, cloudMask * 0.85);

    // Gentle crisp isotropic circular night stars when starry weather active
    if (uStarStrength > 0.05) {
      vec2 grid = vec2(uv.x * uAspect * 46.0, uv.y * 46.0);
      vec2 sg = floor(grid);
      vec2 sf = fract(grid) - 0.5;
      float hasStar = step(0.984, hash(sg));
      float dotMask = smoothstep(0.22, 0.03, length(sf));
      float tw = 0.55 + 0.45 * sin(uTime * 3.0 + hash(sg + 7.0) * 18.0);
      sky += vec3(1.0, 0.96, 0.84) * hasStar * dotMask * tw * uStarStrength * smoothstep(0.15, 0.65, t);
    }

    gl_FragColor = vec4(sky, 1.0);
  } else {
    float d = clamp((hor - uv.y) / max(0.01, hor), 0.0, 1.0);
    vec3 sea = mix(uSeaDeep, uSeaShallow, smoothstep(0.04, 0.75, d));

    // Animated caustic diamond shimmer + sunlit sparkle bands
    float persp = 1.0 / (0.12 + d * 1.6);
    vec2 wuv = vec2(uv.x * 8.0 * persp, d * 16.0 - uTime * 0.55);
    float rip = sin(wuv.y * 3.1 + sin(wuv.x * 1.4 + uTime * 1.1) * 1.2) * 0.5 + 0.5;
    float sparkle = pow(rip, 4.0) * (1.0 - d * 0.45);
    sea += mix(vec3(0.78, 0.99, 1.0), uSunColor, 0.45) * sparkle * 0.28;

    // Gentle rolling white surf wave crests near shoreline
    float surfWave = sin(uv.x * 10.0 + uTime * 1.5) * 0.012 + sin(uv.x * 21.0 - uTime * 0.9) * 0.005;
    float crest1 = smoothstep(0.018, 0.0, abs(d - (0.36 + surfWave + sin(uTime * 1.1) * 0.02)));
    float crest2 = smoothstep(0.024, 0.0, abs(d - (0.52 + surfWave * 0.7 + cos(uTime * 0.95) * 0.02)));
    sea = mix(sea, vec3(0.96, 0.99, 1.0), (crest1 * 0.48 + crest2 * 0.68));

    // Horizon atmospheric mist blend
    sea = mix(uSkyHorizon, sea, smoothstep(0.0, 0.08, d));
    gl_FragColor = vec4(sea, 1.0);
  }
}
`;

// Crystal-clear sunlit translucent golden lager shader (Beer-Lambert core transmission + Fresnel honey-amber edge glow!)
const BEER_LIQUID_VERT = /* glsl */ `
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
  float fresnel = pow(1.0 - ndv, 2.2);

  // Height gradient: warm rich amber base -> luminous backlit sunlit golden lager upper neck!
  float h = clamp((vLocalPos.y - 0.06) / 1.25, 0.0, 1.0);
  vec3 deepAmber = vec3(0.86, 0.44, 0.04);
  vec3 sunlitGold = vec3(1.00, 0.77, 0.16);
  vec3 paleChampagne = vec3(1.00, 0.90, 0.44);

  vec3 baseCol = mix(deepAmber, sunlitGold, smoothstep(0.0, 0.75, h));
  // Bright translucent core where beach sunlight shines straight through the chilled golden glass!
  vec3 coreGlow = mix(baseCol, paleChampagne, pow(ndv, 1.55) * 0.56);
  // Richer amber optical thickness along grazing edges + subtle meniscus rim near foam
  vec3 col = mix(coreGlow, deepAmber * 0.90, fresnel * 0.68);
  float meniscus = smoothstep(0.88, 1.0, h) * 0.26;
  col += vec3(1.0, 0.95, 0.74) * meniscus;
  // Crisp glass specular streak reflecting tropical sky light
  vec3 L = normalize(vec3(-0.55, 0.65, 0.52));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.52;
  col += vec3(1.0, 0.98, 0.90) * spec;

  // Crystal-clear translucency: ~0.52 in backlit center so ocean & rising bubbles gleam right through, ~0.85 at rim!
  float alpha = mix(0.52, 0.85, fresnel * 0.78 + (1.0 - h) * 0.15);
  gl_FragColor = vec4(col, alpha);
}
`;

const WATER_WASH_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_WASH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;
uniform float uTime;
uniform vec3 uShallow;
uniform vec3 uDeep;

void main() {
  // PlaneGeometry rotated -PI/2 around X puts vUv.y = 1 at the far seaward edge and 0 at the sandy shore.
  // Smoothly fade BOTH far seaward edge (vUv.y -> 1) and shoreline edge so there is NEVER a horizontal seam!
  float seaDist = vUv.y;
  float farFade = 1.0 - smoothstep(0.08, 0.72, seaDist);
  float nearFade = smoothstep(0.0, 0.14, seaDist);
  float wave = sin(vWorldPos.x * 1.9 + uTime * 1.3 + seaDist * 8.0) * 0.5 + 0.5;
  vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 0.62, seaDist));
  col += vec3(0.16, 0.24, 0.22) * pow(wave, 3.0) * (1.0 - seaDist * 0.7);
  float alpha = farFade * nearFade * 0.58;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const SURF_FOAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SURF_FOAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uWavePhase;

float hash2(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
    mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm2(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p *= 2.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  // Organic curving scalloped shoreline edge
  float curve = sin(vWorldPos.x * 1.15 + uTime * 0.7) * 0.10
              + sin(vWorldPos.x * 2.45 - uTime * 0.95) * 0.055
              + (fbm2(vec2(vWorldPos.x * 1.9, uTime * 0.25)) - 0.5) * 0.14;

  // vUv.y: 0 = sandward front, 1 = seaward back
  float y = vUv.y + curve;

  // Main bright lacy seafoam crest near front edge
  float lace = fbm2(vec2(vWorldPos.x * 5.8 + uTime * 0.22, vUv.y * 8.0 - uTime * 0.35));
  float frontEdge = smoothstep(0.10, 0.24, y) * (1.0 - smoothstep(0.28, 0.56, y));
  float foamLip = smoothstep(0.32, 0.64, frontEdge * 1.35 + lace * 0.45) * frontEdge;

  // Secondary receding bubble trail behind the crest
  float trailMask = smoothstep(0.22, 0.52, y) * (1.0 - smoothstep(0.68, 0.96, y));
  float bubbles = smoothstep(0.50, 0.74, fbm2(vec2(vWorldPos.x * 9.5, vUv.y * 12.0 + uTime * 0.4)));
  float trail = trailMask * bubbles * 0.55;

  // Subtle turquoise shallow-water glaze underneath foam
  float glaze = smoothstep(0.14, 0.45, y) * (1.0 - smoothstep(0.72, 1.0, y)) * 0.32;

  float alpha = clamp((foamLip * 0.92 + trail + glaze) * (0.78 + 0.22 * uWavePhase), 0.0, 0.95);
  if (alpha < 0.015) discard;

  vec3 col = mix(vec3(0.42, 0.88, 0.86), vec3(0.98, 0.995, 1.0), clamp((foamLip * 1.15 + trail * 0.85) / max(0.08, foamLip + trail + glaze), 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}
`;

function makeSandTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3d8a8';
  ctx.fillRect(0, 0, 256, 256);
  // Warm golden micro-sand grains & sunlit quartz sparkles
  let s = 1337;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 6200; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 0.6 + rnd() * 1.7;
    const pick = rnd();
    ctx.fillStyle =
      pick > 0.88
        ? 'rgba(255, 252, 238, 0.75)'
        : pick > 0.42
          ? 'rgba(222, 182, 122, 0.34)'
          : 'rgba(188, 140, 82, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeSandAlphaMap(): THREE.CanvasTexture {
  const c = makeCanvas(4, 128);
  const ctx = c.getContext('2d')!;
  // flipY=true: canvas y=0 -> uv.y=1 (far seaward edge z=-4.6); y=128 -> uv.y=0 (near beach z=+7.4)
  // Shoreline surf is around uv.y=0.68 (canvas y=41); smoothly dissolve underwater sand from y=44 up to y=18!
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, '#000000');
  g.addColorStop(0.14, '#000000');
  g.addColorStop(0.36, '#ffffff');
  g.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeBeerLabelTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d')!;
  // Warm matte beach cream-paper rounded label
  ctx.fillStyle = '#fbf3de';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle paper border
  ctx.strokeStyle = '#e8d7b6';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);

  // Rising golden tropical sun
  const cx = 128;
  const cy = 126;
  ctx.fillStyle = '#f5b53d';
  ctx.beginPath();
  ctx.arc(cx, cy, 42, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Sun rays
  ctx.strokeStyle = '#f5b53d';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.lineTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
    ctx.stroke();
  }

  // Twin teal ocean wave ribbons beneath sun
  const drawWave = (yBase: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(30, yBase);
    ctx.bezierCurveTo(75, yBase - 24, 108, yBase + 22, 146, yBase - 6);
    ctx.bezierCurveTo(175, yBase - 24, 200, yBase + 16, 226, yBase);
    ctx.stroke();
  };
  drawWave(152, '#3bb8a8');
  drawWave(184, '#6ad0c2');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLimeSliceTexture(): THREE.CanvasTexture {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4ea832';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e7f8c2';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fe053';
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
  readonly camera = new THREE.PerspectiveCamera(34, 0.56, 0.1, 60);

  private readonly bgScene = new THREE.Scene();
  private readonly bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private readonly bgUniforms: Record<string, THREE.IUniform>;

  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly surfMesh: THREE.Mesh;
  private readonly surfUniforms: Record<string, THREE.IUniform>;
  private readonly waterPlane: THREE.Mesh;
  private readonly waterUniforms: Record<string, THREE.IUniform>;
  private readonly bottleGroup: THREE.Group;
  private readonly beerLiquidUniforms = { uTime: { value: 0 } };
  private beerBubbles!: THREE.InstancedMesh;
  private readonly beerBubbleSpecs: BeerBubbleSpec[] = [];
  private readonly bubbleDummy = new THREE.Object3D();
  private readonly sandMound: THREE.Mesh;
  private readonly crab: CrabRig;
  private readonly palmLeft: THREE.Group;
  private readonly palmRight: THREE.Group;
  private readonly sailboat: THREE.Group;
  private readonly island: THREE.Group;
  private readonly scallop: THREE.Group;
  private readonly starfish: THREE.Group;

  private mode: BeachBackdropMode = 'lobby';
  private clock = 0;

  constructor(envMap: THREE.Texture) {
    this.scene.environment = envMap;

    // 1. Live Procedural Sky + Turquoise Ocean Backdrop Quad
    this.bgUniforms = {
      uTime: { value: 0 },
      uAspect: { value: 0.56 },
      uLobbyMix: { value: 1 },
      uSkyTop: { value: new THREE.Color('#39a5f5') },
      uSkyMid: { value: new THREE.Color('#74ccfa') },
      uSkyHorizon: { value: new THREE.Color('#ccf2ff') },
      uSeaDeep: { value: new THREE.Color('#1386cc') },
      uSeaShallow: { value: new THREE.Color('#42dfd2') },
      uSunColor: { value: new THREE.Color('#fff1bd') },
      uSunPos: { value: new THREE.Vector2(-0.20, 0.24) },
      uSunStrength: { value: 0.68 },
      uMoonPos: { value: new THREE.Vector2(-0.04, -0.15) },
      uMoonStrength: { value: 0 },
      uStarStrength: { value: 0 },
    };
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: SKY_OCEAN_VERT,
      fragmentShader: SKY_OCEAN_FRAG,
      uniforms: this.bgUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    bgQuad.frustumCulled = false;
    this.bgScene.add(bgQuad);

    // 2. Warm Sunlit Beach Lighting
    this.keyLight = new THREE.DirectionalLight(0xfff5de, 2.25);
    this.keyLight.position.set(-4.2, 6.2, 4.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -3.5;
    this.keyLight.shadow.camera.right = 3.5;
    this.keyLight.shadow.camera.top = 3.5;
    this.keyLight.shadow.camera.bottom = -3.5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 3.0;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(0xc2f6ff, 0.85);
    rim.position.set(3.5, 3.0, -4.5);
    this.scene.add(rim);

    this.hemiLight = new THREE.HemisphereLight(0xdaf6ff, 0xe8c48d, 0.92);
    this.scene.add(this.hemiLight);

    // 3. Undulating Golden Beach Sand Slope + Wet Shoreline Strip + Translucent Sea Wash
    const sandTex = makeSandTexture();
    const sandGeo = new THREE.PlaneGeometry(16, 12, 42, 32);
    sandGeo.rotateX(-Math.PI / 2);
    const sp = sandGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const z = sp.getZ(i);
      const slope = THREE.MathUtils.clamp((z + 1.8) * 0.085, -0.32, 0.44);
      const ripple = Math.sin(x * 1.4 + z * 0.7) * 0.032 + Math.cos(x * 2.5 - z * 1.8) * 0.016;
      sp.setY(i, slope + ripple);
    }
    sandGeo.computeVertexNormals();

    const sandMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      alphaMap: makeSandAlphaMap(),
      transparent: true,
      color: 0xfbe6be,
      roughness: 0.88,
      metalness: 0.0,
    });
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.position.set(0, -0.04, 1.4);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Translucent turquoise shallow shoreline wash with smooth far-edge alpha fade (ZERO hard horizon line!)
    const waterGeo = new THREE.PlaneGeometry(18, 7.5, 28, 16);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterUniforms = {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#42dfd2') },
      uDeep: { value: new THREE.Color('#1a98d4') },
    };
    const waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_WASH_VERT,
      fragmentShader: WATER_WASH_FRAG,
      uniforms: this.waterUniforms,
      transparent: true,
      depthWrite: false,
    });
    this.waterPlane = new THREE.Mesh(waterGeo, waterMat);
    this.waterPlane.position.set(0, -0.032, -4.05);
    this.waterPlane.renderOrder = 1;
    this.scene.add(this.waterPlane);

    // Organic curving lacy white seafoam ribbon licking the wet sand (custom GLSL shader!)
    const surfGeo = new THREE.PlaneGeometry(16, 1.35, 48, 8);
    surfGeo.rotateX(-Math.PI / 2);
    this.surfUniforms = {
      uTime: { value: 0 },
      uWavePhase: { value: 0.7 },
    };
    const surfMat = new THREE.ShaderMaterial({
      vertexShader: SURF_FOAM_VERT,
      fragmentShader: SURF_FOAM_FRAG,
      uniforms: this.surfUniforms,
      transparent: true,
      depthWrite: false,
    });
    this.surfMesh = new THREE.Mesh(surfGeo, surfMat);
    this.surfMesh.position.set(0, -0.008, -0.78);
    this.surfMesh.renderOrder = 2;
    this.scene.add(this.surfMesh);

    // 4. Subtle Naturally Recessed Beach Sand Nest around Bottle Base (blends seamlessly into beach sand!)
    const bottleX = -0.36;
    const bottleZ = 0.14;
    const bottleGroundY = this.getSandY(bottleX, bottleZ);
    const moundGeo = new THREE.SphereGeometry(0.28, 24, 14);
    moundGeo.scale(1.06, 0.11, 0.94);
    const moundMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xf7e1b2,
      roughness: 0.94,
    });
    this.sandMound = new THREE.Mesh(moundGeo, moundMat);
    this.sandMound.position.set(bottleX, bottleGroundY - 0.004, bottleZ);
    this.sandMound.receiveShadow = true;
    this.sandMound.castShadow = false;
    this.scene.add(this.sandMound);

    // 5. HERO 3D CHILLED TRANSLUCENT AMBER BEER BOTTLE + RISING CARBONATION BUBBLES + LIME WEDGE!
    // Positioned at a comfortable mid-distance so the whole sunny shoreline breathes naturally!
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.setScalar(0.49);
    this.bottleGroup.position.set(bottleX, bottleGroundY - 0.025, bottleZ);
    this.bottleGroup.rotation.set(0.04, 0.22, -0.10);
    this.scene.add(this.bottleGroup);

    // 6. MINIATURE ARTICULATED 3D BEACH CRAB PATROLLING ALONG THE WET SHORELINE (ZERO detached limbs!)
    this.crab = this.buildCoralCrab();
    this.crab.root.scale.setScalar(0.25);
    this.crab.root.position.set(0.45, this.getSandY(0.45, -0.18), -0.18);
    this.crab.root.rotation.y = -0.12;
    this.scene.add(this.crab.root);

    // 7. Foreground Sculpted Scallop Shell & 5-Arm Starfish grounded cleanly on beach sand
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(0.76);
    this.scallop.position.set(-0.74, this.getSandY(-0.74, 1.16) + 0.01, 1.16);
    this.scallop.rotation.set(0.18, 0.38, -0.08);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(0.76);
    this.starfish.position.set(0.72, this.getSandY(0.72, 1.12) + 0.015, 1.12);
    this.starfish.rotation.set(0.06, -0.35, 0.06);
    this.scene.add(this.starfish);

    // 8. Distant ACNH Palm Cove Island + Gently Bobbing Sailboat
    this.island = this.buildDistantIsland();
    this.island.scale.setScalar(0.66);
    this.island.position.set(-2.55, -0.08, -8.8);
    this.scene.add(this.island);

    this.sailboat = this.buildSailboat();
    this.sailboat.position.set(1.12, 0.02, -6.1);
    this.scene.add(this.sailboat);

    // 9. Swaying Upper-Corner Tropical Palm Fronds framing the shot
    this.palmLeft = this.buildCornerPalm(-1);
    this.palmLeft.position.set(-2.35, 2.55, -0.4);
    this.scene.add(this.palmLeft);

    this.palmRight = this.buildCornerPalm(1);
    this.palmRight.position.set(2.45, 2.62, -0.5);
    this.scene.add(this.palmRight);

    this.setMode('lobby');
  }

  /** Exact terrain elevation of the sculpted beach sand slope at any world (x, worldZ). */
  private getSandY(x: number, worldZ: number): number {
    const localZ = worldZ - 1.4;
    const slope = THREE.MathUtils.clamp((localZ + 1.8) * 0.085, -0.32, 0.44);
    const ripple = Math.sin(x * 1.4 + localZ * 0.7) * 0.032 + Math.cos(x * 2.5 - localZ * 1.8) * 0.016;
    return -0.04 + slope + ripple;
  }

  private buildBeerBottle(): THREE.Group {
    const grp = new THREE.Group();

    // Outer glass profile (LatheGeometry)
    const glassPts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.28, 0.0),
      new THREE.Vector2(0.295, 0.08),
      new THREE.Vector2(0.295, 0.82),
      new THREE.Vector2(0.285, 0.96),
      new THREE.Vector2(0.21, 1.14),
      new THREE.Vector2(0.128, 1.34),
      new THREE.Vector2(0.116, 1.66),
      new THREE.Vector2(0.132, 1.72),
      new THREE.Vector2(0.115, 1.76),
      new THREE.Vector2(0.095, 1.74),
    ];
    const glassGeo = new THREE.LatheGeometry(glassPts, 32);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4fcff,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.52,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.renderOrder = 6;
    grp.add(glassMesh);

    // Crystal-clear sunlit translucent golden lager liquid core (Beer-Lambert + Fresnel shader so ocean & bubbles gleam through!)
    const liqPts = [
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.268, 0.06),
      new THREE.Vector2(0.272, 0.84),
      new THREE.Vector2(0.255, 0.96),
      new THREE.Vector2(0.18, 1.13),
      new THREE.Vector2(0.106, 1.31),
      new THREE.Vector2(0.01, 1.31),
    ];
    const liqGeo = new THREE.LatheGeometry(liqPts, 28);
    const liqMat = new THREE.ShaderMaterial({
      vertexShader: BEER_LIQUID_VERT,
      fragmentShader: BEER_LIQUID_FRAG,
      uniforms: this.beerLiquidUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.renderOrder = 3;
    grp.add(liqMesh);

    // 54 live effervescent carbonation bubbles streaming continuously up through the translucent golden beer!
    const bubGeo = new THREE.SphereGeometry(1.0, 8, 8);
    const bubMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const bubCount = 54;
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
        radialFrac: 0.14 + rndB() * 0.72,
        y: 0.10 + rndB() * 1.18,
        speed: 0.24 + rndB() * 0.36,
        size: 0.0085 + rndB() * 0.0125,
        wobbleAmp: 0.008 + rndB() * 0.014,
        wobbleFreq: 2.2 + rndB() * 2.8,
        phase: rndB() * Math.PI * 2,
      });
    }
    grp.add(this.beerBubbles);

    // Frothy creamy beer foam collar + organic bubbly foam puffs at top of liquid
    const foamGeo = new THREE.CylinderGeometry(0.108, 0.116, 0.12, 22);
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      emissive: 0xfff3d8,
      emissiveIntensity: 0.22,
      roughness: 0.52,
    });
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.position.y = 1.35;
    foamMesh.renderOrder = 5;
    grp.add(foamMesh);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.042 + (i % 3) * 0.008, 10, 8), foamMat);
      puff.position.set(Math.cos(a) * 0.056, 1.39 + (i % 2) * 0.02, Math.sin(a) * 0.056);
      puff.renderOrder = 5;
      grp.add(puff);
    }

    // Compact lower-belly matte paper sunrise label (leaves upper golden beer & bubbles 100% open to view!)
    const labelGeo = new THREE.CylinderGeometry(0.301, 0.301, 0.36, 24, 1, true, -0.70, 1.40);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      roughness: 0.72,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.43;
    labelMesh.renderOrder = 5;
    grp.add(labelMesh);

    // 76 organically scattered fine glistening glass condensation micro-dewdrops (NO pearl-necklace spiral!)
    const dropGeo = new THREE.SphereGeometry(0.0088, 7, 7);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffdf6,
      roughness: 0.03,
      metalness: 0.0,
      transparent: true,
      opacity: 0.46,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const dropCount = 76;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const dummy = new THREE.Object3D();
    let seed = 42421;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < dropCount; i++) {
      // Cluster naturally across chilled shoulder & lower belly, avoiding center label print
      let y = 0.16 + rnd() * 1.38;
      const ang = rnd() * Math.PI * 2;
      if (y > 0.30 && y < 0.72 && Math.sin(ang) > 0.35) {
        y = 0.80 + rnd() * 0.58;
      }
      const r =
        y < 0.88
          ? 0.296
          : y < 1.28
            ? THREE.MathUtils.lerp(0.292, 0.128, (y - 0.88) / 0.40)
            : 0.119;
      const sc = 0.42 + rnd() * 0.78;
      dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      dummy.rotation.set(0, -ang, 0);
      // Flatten softly against the glass surface so each dewdrop hugs the bottle!
      dummy.scale.set(sc * 0.55, sc * 1.18, sc * 0.92);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    drops.renderOrder = 7;
    grp.add(drops);

    // Juicy fresh 3D Green Lime Wedge tucked cleanly in the bottle neck!
    const limeGrp = new THREE.Group();
    limeGrp.position.set(0.02, 1.74, 0.0);
    limeGrp.rotation.set(0.15, 0.32, -0.35);
    const limeWedgeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.068, 18, 1, false, 0, Math.PI);
    limeWedgeGeo.rotateZ(Math.PI / 2);
    const limeTex = makeLimeSliceTexture();
    const limeMat = new THREE.MeshStandardMaterial({ map: limeTex, roughness: 0.42 });
    const rindMat = new THREE.MeshStandardMaterial({ color: 0x3f9e2b, roughness: 0.54 });
    const limeMesh = new THREE.Mesh(limeWedgeGeo, [rindMat, limeMat, limeMat]);
    limeMesh.castShadow = true;
    limeGrp.add(limeMesh);
    grp.add(limeGrp);

    return grp;
  }

  private buildCoralCrab(): CrabRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf47556, roughness: 0.40 });
    const shellDark = new THREE.MeshStandardMaterial({ color: 0xe35f42, roughness: 0.44 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfdd8b8, roughness: 0.50 });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xffa49b, roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffef8, roughness: 0.22 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b271e, roughness: 0.18 });

    // Plump adorable round coral crab carapace + belly
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), shellMat);
    carapace.scale.set(1.24, 0.76, 0.92);
    carapace.position.y = 0.18;
    carapace.castShadow = true;
    body.add(carapace);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), bellyMat);
    belly.scale.set(1.12, 0.50, 0.85);
    belly.position.set(0, 0.115, 0.05);
    body.add(belly);

    // Cute rosy cheeks + sweet curved smile
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), blushMat);
      cheek.scale.set(1.2, 0.72, 0.5);
      cheek.position.set(side * 0.125, 0.185, 0.195);
      body.add(cheek);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 6, 14, Math.PI), darkMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.185, 0.222);
    body.add(smile);

    // Eye stalks rooted deep inside carapace sockets + cute blinking eyelids
    const eyelids: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), shellMat);
      socket.position.set(side * 0.082, 0.30, 0.088);
      body.add(socket);

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.13, 10), shellMat);
      stalk.position.set(side * 0.092, 0.36, 0.098);
      stalk.rotation.z = -side * 0.14;
      body.add(stalk);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), whiteMat);
      eye.position.set(side * 0.104, 0.43, 0.112);
      body.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), darkMat);
      pupil.position.set(side * 0.104, 0.434, 0.162);
      body.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), whiteMat);
      glint.position.set(side * 0.114, 0.448, 0.182);
      body.add(glint);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.061, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        shellMat,
      );
      lid.position.set(side * 0.104, 0.43, 0.112);
      lid.rotation.x = -Math.PI * 0.55;
      body.add(lid);
      eyelids.push(lid);
    }

    // Properly articulated hierarchical Claw Arms (Shoulder socket -> Upper Arm -> Elbow ball -> Forearm -> Hinged Pincer!)
    // ZERO floating or disconnected pieces at ANY rotation angle!
    const makeClaw = (side: number): { arm: THREE.Group; thumb: THREE.Group } => {
      const shoulder = new THREE.Group();
      // Plant shoulder pivot INSIDE the carapace shoulder!
      shoulder.position.set(side * 0.21, 0.165, 0.115);

      const joint0 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), shellDark);
      shoulder.add(joint0);

      // Upper arm extending cleanly from (0,0,0) -> (side*0.10, 0.035, 0.05)
      const upperLen = 0.115;
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, upperLen, 10), shellDark);
      upperArm.position.set(side * 0.052, 0.018, 0.025);
      upperArm.rotation.set(0.38, 0, -side * 1.24);
      shoulder.add(upperArm);

      // Elbow group at the exact tip of upperArm
      const elbow = new THREE.Group();
      elbow.position.set(side * 0.102, 0.036, 0.052);
      shoulder.add(elbow);

      const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), shellMat);
      elbow.add(elbowBall);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.09, 10), shellMat);
      forearm.position.set(side * 0.032, 0.036, 0.022);
      forearm.rotation.set(0.28, 0, -side * 0.72);
      elbow.add(forearm);

      // Plump rounded main claw mounted seamlessly on forearm tip
      const clawHead = new THREE.Group();
      clawHead.position.set(side * 0.068, 0.078, 0.044);
      elbow.add(clawHead);

      const pincerTop = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), shellMat);
      pincerTop.scale.set(1.18, 0.72, 0.85);
      pincerTop.position.set(side * 0.02, 0.016, 0.01);
      pincerTop.castShadow = true;
      clawHead.add(pincerTop);

      // Articulated hinged lower thumb pincer (opens & snaps playfully!)
      const thumb = new THREE.Group();
      thumb.position.set(side * 0.005, -0.022, 0.012);
      const pincerBot = new THREE.Mesh(new THREE.SphereGeometry(0.060, 12, 10), bellyMat);
      pincerBot.scale.set(1.08, 0.54, 0.72);
      pincerBot.position.set(side * 0.022, -0.012, 0.006);
      thumb.add(pincerBot);
      clawHead.add(thumb);

      return { arm: shoulder, thumb };
    };
    const leftC = makeClaw(-1);
    const rightC = makeClaw(1);
    body.add(leftC.arm, rightC.arm);

    // 6 Articulated 2-Segment Hierarchical Legs (Hip socket inside carapace -> Femur -> Knee ball -> Lower Tibia!)
    // Every pivot sits inside its parent socket so legs NEVER detach while scuttling!
    const legsLeft: CrabLegRig[] = [];
    const legsRight: CrabLegRig[] = [];
    const jointGeo = new THREE.SphereGeometry(0.024, 8, 8);
    const femurGeo = new THREE.CylinderGeometry(0.019, 0.023, 0.11, 8);
    const tibiaGeo = new THREE.ConeGeometry(0.020, 0.145, 8);

    const makeLeg = (side: number, zOff: number, splayY: number): CrabLegRig => {
      const hip = new THREE.Group();
      // Buried solidly inside the lower carapace edge!
      hip.position.set(side * 0.215, 0.125, zOff);
      hip.rotation.y = splayY;

      const hipBall = new THREE.Mesh(jointGeo, shellDark);
      hip.add(hipBall);

      // Femur runs outward + slightly upward from hip (0,0,0) -> (side*0.095, 0.032, 0)
      const femur = new THREE.Mesh(femurGeo, shellDark);
      femur.position.set(side * 0.048, 0.016, 0);
      femur.rotation.z = -side * 1.24;
      hip.add(femur);

      // Knee pivot at exact tip of femur
      const knee = new THREE.Group();
      knee.position.set(side * 0.095, 0.032, 0);
      hip.add(knee);

      const kneeBall = new THREE.Mesh(jointGeo, shellMat);
      kneeBall.scale.setScalar(0.92);
      knee.add(kneeBall);

      // Tapered lower leg reaching cleanly downward from knee onto the wet sand!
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

    // Tiny subtle wet-sand dimple trail behind the patrolling crab
    const fpGeo = new THREE.CircleGeometry(0.032, 8);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({ color: 0xbd9560, transparent: true, opacity: 0.36, depthWrite: false });
    const footprints: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.position.set((i + 1) * -0.18, 0.012, (i % 2 === 0 ? -0.08 : 0.08));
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

  private buildScallopShell(): THREE.Group {
    const grp = new THREE.Group();
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf7b8b8, roughness: 0.46 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff3e2, roughness: 0.50 });
    for (let i = -3; i <= 3; i++) {
      const rib = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 8), i % 2 === 0 ? pinkMat : creamMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = i * 0.22;
      rib.scale.set(0.85, 1.0, 0.45);
      rib.position.set(Math.sin(i * 0.22) * 0.05, 0.02, -Math.cos(i * 0.22) * 0.02);
      rib.castShadow = true;
      grp.add(rib);
    }
    return grp;
  }

  private buildStarfish(): THREE.Group {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xf6cf88, roughness: 0.68 });
    const dotMat = new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.55 });
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), mat);
    center.scale.set(1.1, 0.52, 1.1);
    grp.add(center);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 10), mat);
      arm.rotation.z = -Math.PI / 2;
      arm.rotation.y = a;
      arm.scale.set(0.65, 1.0, 1.0);
      arm.position.set(Math.cos(a) * 0.11, 0.0, -Math.sin(a) * 0.11);
      arm.castShadow = true;
      grp.add(arm);

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), dotMat);
      dot.position.set(Math.cos(a) * 0.09, 0.036, -Math.sin(a) * 0.09);
      grp.add(dot);
    }
    return grp;
  }

  private buildDistantIsland(): THREE.Group {
    const grp = new THREE.Group();
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xf0cf96, roughness: 0.85 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x62be60, roughness: 0.72 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xb98252, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ca94d, roughness: 0.65 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.65, 0.55, 16), sandMat);
    base.position.y = 0.2;
    grp.add(base);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.12, 16, 10), grassMat);
    cap.scale.set(1.0, 0.42, 0.85);
    cap.position.y = 0.48;
    grp.add(cap);

    // Distant cute palm tree
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.25, 8), trunkMat);
    trunk.position.set(-0.2, 1.08, 0);
    trunk.rotation.z = 0.14;
    grp.add(trunk);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), leafMat);
      frond.scale.set(1.6, 0.22, 0.52);
      frond.position.set(-0.28 + Math.cos(a) * 0.42, 1.68, Math.sin(a) * 0.42);
      frond.rotation.y = -a;
      frond.rotation.z = -0.35;
      grp.add(frond);
    }
    return grp;
  }

  private buildSailboat(): THREE.Group {
    const grp = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.15, 0.10, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.55 }),
    );
    hull.scale.set(1.5, 1.0, 0.65);
    hull.position.y = 0.05;
    grp.add(hull);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0.28, 0.02);
    sailShape.lineTo(0, 0.52);
    sailShape.closePath();
    const sail = new THREE.Mesh(
      new THREE.ExtrudeGeometry(sailShape, { depth: 0.015, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    );
    sail.position.set(0.02, 0.12, -0.008);
    grp.add(sail);

    const jibShape = new THREE.Shape();
    jibShape.moveTo(0, 0);
    jibShape.lineTo(-0.20, 0.02);
    jibShape.lineTo(0, 0.38);
    jibShape.closePath();
    const jib = new THREE.Mesh(
      new THREE.ExtrudeGeometry(jibShape, { depth: 0.012, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xffb799, roughness: 0.6 }),
    );
    jib.position.set(-0.01, 0.12, -0.006);
    grp.add(jib);
    return grp;
  }

  private buildCornerPalm(side: number): THREE.Group {
    const grp = new THREE.Group();
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x52b64d, roughness: 0.58 });
    const leafDark = new THREE.MeshStandardMaterial({ color: 0x3b9940, roughness: 0.62 });
    for (let i = 0; i < 5; i++) {
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6), i % 2 === 0 ? leafMat : leafDark);
      frond.scale.set(2.15, 0.14, 0.52);
      const ang = side < 0 ? -0.35 - i * 0.28 : Math.PI + 0.35 + i * 0.28;
      frond.rotation.z = ang;
      frond.rotation.y = side * (0.25 + i * 0.12);
      frond.position.set(-side * (0.65 + i * 0.18), -0.15 - i * 0.12, i * 0.08);
      grp.add(frond);
    }
    return grp;
  }

  setMode(mode: BeachBackdropMode): void {
    this.mode = mode;
    const isLobby = mode === 'lobby';
    this.bgUniforms.uLobbyMix.value = isLobby ? 1.0 : 0.0;
    this.bottleGroup.visible = isLobby;
    this.sandMound.visible = isLobby;
    // Show our cute miniature shoreline crab patrolling the beach on BOTH Splash AND Lobby!
    this.crab.root.visible = true;
    this.palmLeft.visible = isLobby;
    this.palmRight.visible = isLobby;
  }

  resize(w: number, h: number): void {
    const asp = Math.max(0.4, w / Math.max(1, h));
    this.bgUniforms.uAspect.value = asp;
    this.camera.aspect = asp;
    this.camera.fov = this.mode === 'lobby' ? 34 : 38;
    this.camera.updateProjectionMatrix();
  }

  applyWeather(w: BlendedWeather): void {
    this.bgUniforms.uSkyTop.value.copy(w.skyTop);
    this.bgUniforms.uSkyMid.value.copy(w.skyMid);
    this.bgUniforms.uSkyHorizon.value.copy(w.skyLow);
    this.bgUniforms.uSeaDeep.value.copy(w.seaFar);
    this.bgUniforms.uSeaShallow.value.copy(w.seaNear);
    this.waterUniforms.uDeep.value.copy(w.seaFar);
    this.waterUniforms.uShallow.value.copy(w.seaNear);
    this.bgUniforms.uSunColor.value.copy(w.sunColor);
    this.bgUniforms.uSunPos.value.set(w.sunX, w.sunY);
    this.bgUniforms.uSunStrength.value = w.sunStrength;
    this.bgUniforms.uMoonPos.value.set(w.moonX, w.moonY);
    this.bgUniforms.uMoonStrength.value = w.moonStrength;
    this.bgUniforms.uStarStrength.value = w.starStrength;

    this.keyLight.color.copy(w.vistaSunColor);
    this.keyLight.intensity = Math.max(1.35, w.vistaSunInt * 1.15);
    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
  }

  update(dt: number): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;
    this.bgUniforms.uTime.value = this.clock;
    this.beerLiquidUniforms.uTime.value = this.clock;

    // Gentle living sea-breeze camera drift (comfortable framing distance so bottle & shoreline breathe!)
    if (this.mode === 'lobby') {
      const swayX = Math.sin(this.clock * 0.45) * 0.045;
      const swayY = Math.cos(this.clock * 0.38) * 0.022;
      this.camera.position.set(0.02 + swayX, 1.24 + swayY, 5.45);
      this.camera.lookAt(0.0, 0.50, -0.35);
    } else {
      const swayX = Math.sin(this.clock * 0.35) * 0.07;
      this.camera.position.set(swayX, 1.60, 4.65);
      this.camera.lookAt(0, 0.52, -2.6);
    }

    // Rolling organic white shoreline surf wave breathing in and out
    const waveZ = Math.sin(this.clock * 1.15) * 0.16;
    this.surfMesh.position.z = -0.78 + waveZ;
    this.surfUniforms.uTime.value = this.clock;
    this.surfUniforms.uWavePhase.value = 0.5 + 0.5 * Math.sin(this.clock * 1.15 + 0.4);
    this.waterUniforms.uTime.value = this.clock;
    this.waterPlane.position.y = -0.032 + Math.sin(this.clock * 1.15) * 0.008;

    // Live effervescent carbonation bubbles streaming up inside the crystal-clear golden beer bottle!
    if (this.bottleGroup.visible) {
      for (let i = 0; i < this.beerBubbleSpecs.length; i++) {
        const b = this.beerBubbleSpecs[i];
        b.y += b.speed * cdt;
        if (b.y > 1.29) {
          b.y = 0.09 + ((b.y - 1.29) % 0.14);
          b.angle = (b.angle + 1.37) % (Math.PI * 2);
        }
        // Match inner bottle profile radius cleanly so bubbles stay 100% inside the beer liquid!
        const maxR =
          b.y < 0.85
            ? 0.235
            : b.y < 1.12
              ? THREE.MathUtils.lerp(0.235, 0.145, (b.y - 0.85) / 0.27)
              : THREE.MathUtils.lerp(0.145, 0.082, (b.y - 1.12) / 0.18);
        const rad = maxR * b.radialFrac;
        const wob = Math.sin(this.clock * b.wobbleFreq + b.phase) * b.wobbleAmp;
        const bx = Math.cos(b.angle) * rad + wob;
        const bz = Math.sin(b.angle) * rad + Math.cos(this.clock * b.wobbleFreq * 0.8 + b.phase) * b.wobbleAmp;
        // Gently expand as pressure drops near the top foam collar!
        const grow = 0.78 + ((b.y - 0.09) / 1.20) * 0.55;
        const sc = b.size * grow;
        this.bubbleDummy.position.set(bx, b.y, bz);
        this.bubbleDummy.scale.set(sc, sc * 1.08, sc);
        this.bubbleDummy.updateMatrix();
        this.beerBubbles.setMatrixAt(i, this.bubbleDummy.matrix);
      }
      this.beerBubbles.instanceMatrix.needsUpdate = true;
    }

    // Distant sailboat gently bobbing & gliding
    this.sailboat.position.x = 0.95 + Math.sin(this.clock * 0.14) * 0.44;
    this.sailboat.position.y = 0.02 + Math.sin(this.clock * 2.1) * 0.025;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.7) * 0.045;

    // Swaying corner palm fronds
    this.palmLeft.rotation.z = Math.sin(this.clock * 1.2) * 0.04;
    this.palmRight.rotation.z = Math.cos(this.clock * 1.15 + 0.5) * 0.04;

    // Miniature articulated 3D beach crab patrolling naturally back and forth right along the glistening wet shoreline!
    const cycleT = this.clock * 0.28;
    const patrolX = this.mode === 'lobby'
      ? 0.26 + Math.sin(cycleT) * 0.30
      : Math.sin(cycleT) * 0.58;
    const velX = Math.cos(cycleT);
    const moveMag = Math.min(1, Math.abs(velX) * 1.65);
    const shoreCurveZ = -0.18 + Math.sin(patrolX * 1.35) * 0.08;
    const sandY = this.getSandY(patrolX, shoreCurveZ);

    this.crab.root.position.set(patrolX, sandY + 0.004, shoreCurveZ);
    // Keep crab angled charmingly along the shoreline contour
    this.crab.root.rotation.y = -Math.cos(patrolX * 1.35) * 0.12;
    this.crab.body.position.y = Math.abs(Math.sin(this.clock * 11.0)) * 0.022 * moveMag;
    this.crab.body.rotation.z = Math.sin(this.clock * 11.0) * 0.055 * moveMag;

    // Playful articulated claw wave & thumb snap (extra cheerful during shoreline pauses!)
    const waveBoost = 1.0 + (1.0 - moveMag) * 0.8;
    this.crab.leftClaw.rotation.z = 0.08 + Math.sin(this.clock * 3.1) * 0.16 * waveBoost;
    this.crab.rightClaw.rotation.z = -0.08 - Math.sin(this.clock * 3.1 + 1.1) * 0.16 * waveBoost;
    this.crab.leftThumb.rotation.z = 0.12 + Math.max(0, Math.sin(this.clock * 4.2)) * 0.24;
    this.crab.rightThumb.rotation.z = -0.12 - Math.max(0, Math.sin(this.clock * 4.2 + 1.3)) * 0.24;

    // Alternating tripod-gait articulated hip & knee stepping (ZERO limb detachment!)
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

    // Periodic cute double eye-blink every ~4.5s
    const blinkMod = this.clock % 4.6;
    const blinkAmt = blinkMod < 0.16 ? Math.sin((blinkMod / 0.16) * Math.PI) : 0;
    for (const lid of this.crab.eyelids) {
      lid.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.55, 0.08, blinkAmt);
    }

    // Flip trailing sand footprint direction smoothly to match travel heading
    const dirSign = velX >= 0 ? 1 : -1;
    for (let i = 0; i < this.crab.footprints.length; i++) {
      this.crab.footprints[i].position.x = -dirSign * (0.28 + i * 0.18);
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    const prevAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(this.bgScene, this.bgCam);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = prevAuto;
  }
}
