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
uniform float uLobbyMix; // 0 = splash wide ocean vista, 1 = lobby low-angle beach macro horizon
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uSeaDeep;
uniform vec3 uSeaShallow;
uniform vec3 uSunColor;
uniform vec2 uSunPos;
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
  float hor = mix(0.47, 0.57, uLobbyMix);

  if (uv.y >= hor) {
    float t = clamp((uv.y - hor) / max(0.01, 1.0 - hor), 0.0, 1.0);
    vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.42, t));
    sky = mix(sky, uSkyTop, smoothstep(0.35, 1.0, t));

    // Soft sunlit glow
    vec2 sp = vec2(uSunPos.x, mix(hor + 0.14, hor + 0.24, uSunPos.y));
    float sd = length((uv - sp) * vec2(0.62, 1.0));
    sky += uSunColor * exp(-sd * 4.5) * 0.36;

    // Fluffy stylized ACNH cumulus clouds
    vec2 cuv = vec2(uv.x * 2.5 + uTime * 0.014, (uv.y - hor) * 5.2);
    float c1 = fbm(cuv);
    float c2 = fbm(cuv * 1.9 + vec2(3.7, 1.4));
    float cloudMask = smoothstep(0.56, 0.72, c1 * 0.72 + c2 * 0.28) * smoothstep(0.02, 0.20, t) * (1.0 - smoothstep(0.75, 0.98, t));
    vec3 cloudCol = mix(vec3(0.96, 0.99, 1.0), uSunColor * 0.4 + vec3(0.68), 0.25);
    sky = mix(sky, cloudCol, cloudMask * 0.85);

    // Gentle night stars when starry weather active
    if (uStarStrength > 0.05) {
      vec2 sg = floor(uv * vec2(65.0, 110.0));
      float st = step(0.988, hash(sg));
      float tw = 0.55 + 0.45 * sin(uTime * 3.0 + hash(sg + 7.0) * 18.0);
      sky += vec3(1.0, 0.96, 0.82) * st * tw * uStarStrength * smoothstep(0.15, 0.65, t);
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

interface CrabRig {
  root: THREE.Group;
  body: THREE.Group;
  leftClaw: THREE.Group;
  rightClaw: THREE.Group;
  legsLeft: THREE.Mesh[];
  legsRight: THREE.Mesh[];
  footprints: THREE.Mesh[];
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
  private readonly waterPlane: THREE.Mesh;
  private readonly bottleGroup: THREE.Group;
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
      uLobbyMix: { value: 1 },
      uSkyTop: { value: new THREE.Color('#39a5f5') },
      uSkyMid: { value: new THREE.Color('#74ccfa') },
      uSkyHorizon: { value: new THREE.Color('#ccf2ff') },
      uSeaDeep: { value: new THREE.Color('#1386cc') },
      uSeaShallow: { value: new THREE.Color('#42dfd2') },
      uSunColor: { value: new THREE.Color('#fff1bd') },
      uSunPos: { value: new THREE.Vector2(0.76, 0.65) },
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
      color: 0xfbe6be,
      roughness: 0.88,
      metalness: 0.0,
    });
    const sandMesh = new THREE.Mesh(sandGeo, sandMat);
    sandMesh.position.set(0, -0.18, 1.4);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Translucent turquoise shallow shoreline wash
    const waterGeo = new THREE.PlaneGeometry(18, 8.5, 28, 16);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x35d6cc,
      roughness: 0.16,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    this.waterPlane = new THREE.Mesh(waterGeo, waterMat);
    this.waterPlane.position.set(0, -0.02, -4.4);
    this.scene.add(this.waterPlane);

    // Rolling white seafoam ribbon licking the wet sand
    const surfGeo = new THREE.PlaneGeometry(14, 0.78, 36, 4);
    surfGeo.rotateX(-Math.PI / 2);
    const surfMat = new THREE.MeshBasicMaterial({
      color: 0xf7fdff,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.surfMesh = new THREE.Mesh(surfGeo, surfMat);
    this.surfMesh.position.set(0, 0.018, -0.82);
    this.scene.add(this.surfMesh);

    // 4. Sculpted Wet Sand Mound around Bottle Base
    const moundGeo = new THREE.SphereGeometry(0.50, 22, 14);
    moundGeo.scale(1.18, 0.34, 1.02);
    const moundMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      color: 0xf2d097,
      roughness: 0.90,
    });
    this.sandMound = new THREE.Mesh(moundGeo, moundMat);
    this.sandMound.position.set(-0.44, 0.03, 0.14);
    this.sandMound.receiveShadow = true;
    this.sandMound.castShadow = true;
    this.scene.add(this.sandMound);

    // 5. HERO 3D CHILLED CORONA-STYLE AMBER GLASS BEER BOTTLE + LIME WEDGE + CONDENSATION DROPLETS!
    this.bottleGroup = this.buildBeerBottle();
    this.bottleGroup.scale.setScalar(0.75);
    this.bottleGroup.position.set(-0.44, -0.06, 0.16);
    this.bottleGroup.rotation.set(0.05, 0.22, -0.18);
    this.scene.add(this.bottleGroup);

    // 6. HERO ANIMATED 3D CORAL SAND CRAB WITH FOOTPRINTS!
    this.crab = this.buildCoralCrab();
    this.crab.root.scale.setScalar(0.74);
    this.crab.root.position.set(0.46, 0.06, 0.48);
    this.crab.root.rotation.y = -0.26;
    this.scene.add(this.crab.root);

    // 7. Foreground Sculpted Scallop Shell & 5-Arm Starfish
    this.scallop = this.buildScallopShell();
    this.scallop.scale.setScalar(0.85);
    this.scallop.position.set(-0.74, 0.12, 1.10);
    this.scallop.rotation.set(0.18, 0.38, -0.08);
    this.scene.add(this.scallop);

    this.starfish = this.buildStarfish();
    this.starfish.scale.setScalar(0.85);
    this.starfish.position.set(0.76, 0.11, 1.06);
    this.starfish.rotation.set(0.06, -0.35, 0.06);
    this.scene.add(this.starfish);

    // 8. Distant ACNH Palm Cove Island + Gently Bobbing Sailboat
    this.island = this.buildDistantIsland();
    this.island.scale.setScalar(0.78);
    this.island.position.set(-2.2, -0.04, -7.8);
    this.scene.add(this.island);

    this.sailboat = this.buildSailboat();
    this.sailboat.position.set(1.05, 0.02, -5.6);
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
      roughness: 0.08,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.5,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.renderOrder = 4;
    grp.add(glassMesh);

    // Warm sunlit golden lager liquid core inside bottle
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
    const liqMat = new THREE.MeshPhysicalMaterial({
      color: 0xf2a51a,
      emissive: 0xc96d08,
      emissiveIntensity: 0.24,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.92,
    });
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.castShadow = true;
    grp.add(liqMesh);

    // Frothy creamy beer foam collar at top of liquid
    const foamGeo = new THREE.CylinderGeometry(0.106, 0.112, 0.11, 22);
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xfff1cc,
      emissiveIntensity: 0.14,
      roughness: 0.62,
    });
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.position.y = 1.35;
    grp.add(foamMesh);

    // Curved matte paper beach-sunrise label on front belly
    const labelGeo = new THREE.CylinderGeometry(0.301, 0.301, 0.46, 24, 1, true, -0.78, 1.56);
    const labelMat = new THREE.MeshStandardMaterial({
      map: makeBeerLabelTexture(),
      roughness: 0.72,
      metalness: 0.0,
    });
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.50;
    grp.add(labelMesh);

    // 64 instanced glistening 3D condensation droplets clinging to chilled bottle glass!
    const dropGeo = new THREE.SphereGeometry(0.016, 7, 7);
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
    });
    const dropCount = 64;
    const drops = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dropCount; i++) {
      const y = 0.14 + ((i * 0.618033) % 1) * 1.48;
      const ang = (i * 2.39996) % (Math.PI * 2);
      const r = y < 0.88 ? 0.30 : y < 1.25 ? THREE.MathUtils.lerp(0.295, 0.132, (y - 0.88) / 0.37) : 0.122;
      const sc = 0.55 + ((i * 17) % 10) * 0.095;
      dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      dummy.scale.set(sc, sc * 1.28, sc);
      dummy.updateMatrix();
      drops.setMatrixAt(i, dummy.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    drops.renderOrder = 5;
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

    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf4795b, roughness: 0.42 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.52 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffef8, roughness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3b271e, roughness: 0.20 });

    // Plump adorable round coral crab body
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), shellMat);
    carapace.scale.set(1.22, 0.78, 0.92);
    carapace.position.y = 0.18;
    carapace.castShadow = true;
    body.add(carapace);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), bellyMat);
    belly.scale.set(1.12, 0.52, 0.85);
    belly.position.set(0, 0.11, 0.06);
    body.add(belly);

    // Tall cute eye stalks + glossy white eyeballs + dark pupils
    for (const side of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.14, 10), shellMat);
      stalk.position.set(side * 0.088, 0.36, 0.10);
      stalk.rotation.z = -side * 0.14;
      body.add(stalk);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), whiteMat);
      eye.position.set(side * 0.102, 0.43, 0.115);
      body.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), darkMat);
      pupil.position.set(side * 0.102, 0.435, 0.165);
      body.add(pupil);
    }

    // Sweet curved smile
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.010, 6, 14, Math.PI), darkMat);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.185, 0.22);
    body.add(smile);

    // Articulated waving claws
    const makeClaw = (side: number) => {
      const cg = new THREE.Group();
      cg.position.set(side * 0.25, 0.18, 0.12);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.16, 10), shellMat);
      arm.rotation.z = side * 0.85;
      arm.position.set(side * 0.07, 0.04, 0.04);
      cg.add(arm);

      const pincerTop = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), shellMat);
      pincerTop.scale.set(1.15, 0.72, 0.85);
      pincerTop.position.set(side * 0.17, 0.12, 0.08);
      pincerTop.castShadow = true;
      cg.add(pincerTop);

      const pincerBot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bellyMat);
      pincerBot.scale.set(1.0, 0.55, 0.75);
      pincerBot.position.set(side * 0.15, 0.065, 0.09);
      cg.add(pincerBot);
      return cg;
    };
    const leftClaw = makeClaw(-1);
    const rightClaw = makeClaw(1);
    body.add(leftClaw, rightClaw);

    // 6 cute scuttling legs (3 left, 3 right)
    const legGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.18, 8);
    const legsLeft: THREE.Mesh[] = [];
    const legsRight: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const zOff = (i - 1) * 0.09;
      const ll = new THREE.Mesh(legGeo, shellMat);
      ll.position.set(-0.26, 0.09, zOff);
      ll.rotation.z = 0.68;
      body.add(ll);
      legsLeft.push(ll);

      const lr = new THREE.Mesh(legGeo, shellMat);
      lr.position.set(0.26, 0.09, zOff);
      lr.rotation.z = -0.68;
      body.add(lr);
      legsRight.push(lr);
    }

    // Little sandy footprint dimples trailing beside the crab!
    const fpGeo = new THREE.CircleGeometry(0.026, 10);
    fpGeo.rotateX(-Math.PI / 2);
    const fpMat = new THREE.MeshBasicMaterial({ color: 0xc49c68, transparent: true, opacity: 0.45, depthWrite: false });
    const footprints: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const fp = new THREE.Mesh(fpGeo, fpMat);
      fp.position.set(0.18 + i * 0.11, -0.02, 0.08 + (i % 2) * 0.09);
      root.add(fp);
      footprints.push(fp);
    }

    return { root, body, leftClaw, rightClaw, legsLeft, legsRight, footprints };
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
    this.crab.root.visible = isLobby;
    this.palmLeft.visible = isLobby;
    this.palmRight.visible = isLobby;
  }

  resize(w: number, h: number): void {
    this.camera.aspect = Math.max(0.4, w / Math.max(1, h));
    this.camera.fov = this.mode === 'lobby' ? 35 : 38;
    this.camera.updateProjectionMatrix();
  }

  applyWeather(w: BlendedWeather): void {
    this.bgUniforms.uSkyTop.value.copy(w.skyTop);
    this.bgUniforms.uSkyMid.value.copy(w.skyMid);
    this.bgUniforms.uSkyHorizon.value.copy(w.skyLow);
    this.bgUniforms.uSeaDeep.value.copy(w.seaFar);
    this.bgUniforms.uSeaShallow.value.copy(w.seaNear);
    this.bgUniforms.uSunColor.value.copy(w.sunColor);
    this.bgUniforms.uSunPos.value.set(0.5 + w.sunX, w.sunY);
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

    // Gentle living sea-breeze camera drift
    if (this.mode === 'lobby') {
      const swayX = Math.sin(this.clock * 0.45) * 0.05;
      const swayY = Math.cos(this.clock * 0.38) * 0.025;
      this.camera.position.set(0.04 + swayX, 1.18 + swayY, 4.88);
      this.camera.lookAt(-0.02, 0.66, 0.0);
    } else {
      const swayX = Math.sin(this.clock * 0.35) * 0.08;
      this.camera.position.set(swayX, 1.65, 4.45);
      this.camera.lookAt(0, 0.60, -2.8);
    }

    // Rolling white shoreline surf wave breathing in and out
    const waveZ = Math.sin(this.clock * 1.25) * 0.24;
    this.surfMesh.position.z = -0.82 + waveZ;
    (this.surfMesh.material as THREE.MeshBasicMaterial).opacity = 0.62 + 0.28 * (0.5 + 0.5 * Math.sin(this.clock * 1.25 + 0.4));
    this.waterPlane.position.y = -0.02 + Math.sin(this.clock * 1.25) * 0.015;

    // Distant sailboat gently bobbing & gliding
    this.sailboat.position.x = 0.95 + Math.sin(this.clock * 0.14) * 0.44;
    this.sailboat.position.y = 0.02 + Math.sin(this.clock * 2.1) * 0.025;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.7) * 0.045;

    // Swaying corner palm fronds
    this.palmLeft.rotation.z = Math.sin(this.clock * 1.2) * 0.04;
    this.palmRight.rotation.z = Math.cos(this.clock * 1.15 + 0.5) * 0.04;

    // Animated adorable 3D coral sand crab scuttling gently sideways & waving claws!
    const scuttleCycle = Math.sin(this.clock * 0.58);
    const scuttleSpeed = Math.abs(Math.cos(this.clock * 0.58));
    this.crab.root.position.x = 0.42 + scuttleCycle * 0.16;
    this.crab.body.position.y = Math.abs(Math.sin(this.clock * 8.0)) * 0.022 * scuttleSpeed;
    this.crab.body.rotation.z = Math.sin(this.clock * 8.0) * 0.045 * scuttleSpeed;
    this.crab.leftClaw.rotation.z = Math.sin(this.clock * 2.4) * 0.18 + 0.14;
    this.crab.rightClaw.rotation.z = -Math.sin(this.clock * 2.4 + 0.9) * 0.18 - 0.14;
    for (let i = 0; i < 3; i++) {
      const ph = this.clock * 12.0 + i * 2.1;
      this.crab.legsLeft[i].rotation.z = 0.68 + Math.sin(ph) * 0.24 * scuttleSpeed;
      this.crab.legsRight[i].rotation.z = -0.68 - Math.cos(ph) * 0.24 * scuttleSpeed;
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
