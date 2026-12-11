// Animal Crossing: New Horizons (动森) High-Craft Botanical Island Vista & 4-Mood Dynamic Weather/Time Pass!
// Features:
// - Sculpted 3D ACNH Coconut Palm Trees (ringed curved bark trunk, 9 feather-notched V-folded arched fronds in 2 tiers,
//   center sprout, 3 capped coconuts) + Botanical Textured Peach Fruit Trees (forked trunk, 18-lobe leaf-textured
//   canopy crown — ZERO bare cheap balls! — 5 heart-cleft blush peaches with twin leaves, grassy hillock & daisies)
// - Pastel mint-and-cream striped scalloped beach cafe awning valance
// - Smooth real-time cross-fading GLSL Sky, Puffy Clouds, Sunset Sun, Crescent Moon, Twinkling Stars + Shooting Stars,
//   Turquoise/Moonlit Ocean, Animated Raindrop Ripples & Live 3D Rain / Sakura Petals / Fireflies!

import * as THREE from 'three';
import {
  bakeAndMerge,
  type BakePart,
  type SalonMaterialBank,
} from './materials';
import type { BlendedWeather } from './weather';
import {
  buildSculptedAcnhSailboat,
  buildSculptedAcnhTerracePair,
  buildSculptedPalmFrond,
  buildSculptedPalmTrunkGeo,
  getAcnhCliffTextures,
  getAcnhFoliageTextures,
  getAcnhTurfTextures,
  getPalmBarkTextures,
  getPalmLeafletTextures,
  makeAcnhMat,
} from '../models/acnhSculpt';

/** Builds a plump sculpted heart-cleft Animal Crossing Peach fruit with blush gradient + tiny twin leaves! */
function buildSculptedPeachParts(cx: number, cy: number, cz: number, parts: BakePart[]): void {
  const cheekGeo = new THREE.SphereGeometry(0.115, 10, 10);
  // Twin slightly overlapping cheeks create the iconic adorable cleft peach silhouette!
  parts.push({
    geo: cheekGeo,
    color: 0xff9a8c,
    ao: [-0.11, 0.11, 0.86, 1.0],
    pos: [cx - 0.036, cy, cz],
    scale: [0.88, 1.08, 0.94],
  });
  parts.push({
    geo: cheekGeo,
    color: 0xffb296,
    ao: [-0.11, 0.11, 0.88, 1.0],
    pos: [cx + 0.036, cy, cz],
    scale: [0.88, 1.08, 0.94],
  });
  // Cute tiny pointed bottom peach tip
  const tipGeo = new THREE.ConeGeometry(0.056, 0.075, 8);
  tipGeo.rotateX(Math.PI);
  parts.push({ geo: tipGeo, color: 0xffc69c, pos: [cx, cy - 0.095, cz] });
  // Tiny green stem leaf perched on top
  const tinyLeaf = new THREE.SphereGeometry(0.052, 8, 6);
  tinyLeaf.scale(1.45, 0.32, 0.72);
  parts.push({ geo: tinyLeaf, color: 0x6ac654, pos: [cx + 0.05, cy + 0.11, cz + 0.02], rot: [0.15, 0.25, 0.45] });
  cheekGeo.dispose();
  tipGeo.dispose();
  tinyLeaf.dispose();
}

/** Builds ONE rich island cove cluster split into 2 crisp meshes:
 *  1) Matte sculpted trunks, feather-notched palm fronds, coconuts, peaches, grassy hillock & wildflowers
 *  2) Leaf-textured multi-cluster Animal Crossing peach tree botanical canopy!
 */
function buildRichAcnhIslandCluster(
  dir: 1 | -1,
  matteMat: THREE.MeshStandardMaterial,
  canopyMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const solidParts: BakePart[] = [];

  // ── 1. Authentic Sculpted ACNH Terracotta Fluted Cliff Bluff + Overhanging Scalloped Clover Turf Cap! ──
  const cliffTex = getAcnhCliffTextures();
  const turfTex = getAcnhTurfTextures();
  const barkTex = getPalmBarkTextures();
  const leafTex = getPalmLeafletTextures();

  const { cliffGeo, turfGeo } = buildSculptedAcnhTerracePair(1.74, 1.32, 0.34, 10, dir > 0 ? 5 : 13);
  const cliffMat = makeAcnhMat(
    {
      map: cliffTex.map,
      normalMap: cliffTex.normalMap,
      normalScale: new THREE.Vector2(0.44, 0.44),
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
      normalScale: new THREE.Vector2(0.38, 0.38),
      vertexColors: true,
      roughness: 0.70,
    },
    0.10,
    0.07,
  );
  const cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
  cliffMesh.position.set(-dir * 0.55, -1.72, -0.35);
  const turfMesh = new THREE.Mesh(turfGeo, turfMat);
  turfMesh.position.set(-dir * 0.55, -1.72, -0.35);
  group.add(cliffMesh, turfMesh);

  // Smooth sculpted golden sand apron hugging the waterline under the rounded terracotta cliff
  const apronGeo = new THREE.SphereGeometry(2.14, 48, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  apronGeo.scale(1.06, 0.08, 0.76);
  solidParts.push({
    geo: apronGeo,
    color: 0xf4d596,
    ao: [0, 0.16, 0.88, 1.0],
    pos: [-dir * 0.55, -1.75, -0.30],
  });
  apronGeo.dispose();

  // Cute round scalloped leafy shoreline shrubs (fresh ACNH spring green!)
  const shrubGeo = new THREE.SphereGeometry(0.28, 12, 10);
  const shrubCfgs: Array<[number, number, number, number, number]> = [
    [-dir * 0.48, -1.16, -0.18, 1.25, 0x3c9a40],
    [-dir * 0.85, -1.10, -0.10, 1.05, 0x5aad48],
    [-dir * 1.24, -1.14, -0.22, 1.18, 0x358f3c],
    [dir * 0.24, -1.24, -0.12, 0.82, 0x4fa745],
  ];
  for (const [sx, sy, sz, sc, col] of shrubCfgs) {
    solidParts.push({ geo: shrubGeo, color: col, ao: [-0.28, 0.28, 0.80, 1.0], pos: [sx, sy, sz], scale: [sc * 1.15, sc * 0.82, sc] });
  }
  shrubGeo.dispose();

  // Adorable tiny white & butter-yellow blooming island wildflowers on the mound!
  const petalGeo = new THREE.SphereGeometry(0.042, 6, 6);
  const flCenterGeo = new THREE.SphereGeometry(0.036, 6, 6);
  const flowerSpots: Array<[number, number, number, number]> = [
    [-dir * 0.22, -1.12, 0.12, 0xfffaf0],
    [-dir * 0.62, -1.04, 0.16, 0xffd8e4],
    [-dir * 1.04, -1.08, 0.10, 0xfffaf0],
  ];
  for (const [fx, fy, fz, pCol] of flowerSpots) {
    solidParts.push({ geo: flCenterGeo, color: 0xffd24c, pos: [fx, fy + 0.015, fz] });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      solidParts.push({
        geo: petalGeo,
        color: pCol,
        pos: [fx + Math.cos(a) * 0.055, fy, fz + Math.sin(a) * 0.055],
        scale: [1.0, 0.55, 1.0],
      });
    }
  }
  petalGeo.dispose();
  flCenterGeo.dispose();

  // ── 2. High-Craft Continuous Sculpted Ringed-Bark Coconut Palm Tree + Broad V-Folded Botanical Fronds! ──
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(dir * 0.04, -1.32, 0.08),
    new THREE.Vector3(dir * 0.18, -0.68, 0.08),
    new THREE.Vector3(dir * 0.30, -0.02, 0.08),
    new THREE.Vector3(dir * 0.36, 0.58, 0.08),
  ]);
  const palmBarkMat = makeAcnhMat(
    {
      map: barkTex.map,
      normalMap: barkTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      vertexColors: true,
      roughness: 0.80,
    },
    0.06,
    0.08,
  );
  const palmTrunkMesh = new THREE.Mesh(buildSculptedPalmTrunkGeo(trunkCurve, 0.168, 0.105, 8, 14, 0.14), palmBarkMat);
  group.add(palmTrunkMesh);

  const crownPt = trunkCurve.getPointAt(1.0);
  const crownX = crownPt.x + dir * 0.02;
  const crownY = crownPt.y + 0.06;
  const crownZ = crownPt.z;

  // 3 Plump Coconuts with cute dark cap dots tucked snugly under the palm crown
  const cocoGeo = new THREE.SphereGeometry(0.125, 12, 10);
  const capGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.025, 8);
  for (const [ox, oy, oz] of [
    [-0.12, -0.07, 0.12],
    [0.12, -0.06, 0.11],
    [0.0, -0.12, -0.07],
  ] as [number, number, number][]) {
    solidParts.push({
      geo: cocoGeo,
      color: 0x9f6b40,
      ao: [-0.12, 0.12, 0.78, 1.0],
      pos: [crownX + ox, crownY + oy, crownZ + oz],
      scale: [0.95, 1.08, 0.95],
    });
    solidParts.push({ geo: capGeo, color: 0x6e472a, pos: [crownX + ox, crownY + oy + 0.11, crownZ + oz] });
  }
  cocoGeo.dispose();
  capGeo.dispose();

  // 9 Layered Sculpted V-Folded Arched Botanical Palm Fronds (lower lush emerald tier + upper backlit lime tier!)
  const palmLeafLowMat = makeAcnhMat(
    {
      map: leafTex.map,
      normalMap: leafTex.normalMap,
      normalScale: new THREE.Vector2(0.70, 0.70),
      color: 0xdff2d8,
      vertexColors: true,
      emissive: new THREE.Color(0x285a0c),
      emissiveIntensity: 0.12,
      roughness: 0.50,
      side: THREE.DoubleSide,
    },
    0.08,
    0.06,
  );
  const palmLeafHighMat = makeAcnhMat(
    {
      map: leafTex.map,
      normalMap: leafTex.normalMap,
      normalScale: new THREE.Vector2(0.70, 0.70),
      color: 0xf4ffd8,
      vertexColors: true,
      emissive: new THREE.Color(0x467e14),
      emissiveIntensity: 0.18,
      roughness: 0.46,
      side: THREE.DoubleSide,
    },
    0.10,
    0.05,
  );
  const spineMat = makeAcnhMat({ color: 0x9ed85e, roughness: 0.54 }, 0.05, 0.05);

  const lowerAngles = [-0.35, 0.85, 2.05, 3.25, 4.55];
  for (let i = 0; i < lowerAngles.length; i++) {
    const f = buildSculptedPalmFrond(1.48, palmLeafLowMat, spineMat, 8, 1.06);
    f.position.set(crownX, crownY + 0.04, crownZ);
    f.rotation.set(0.06, lowerAngles[i], -0.10);
    group.add(f);
  }
  const upperAngles = [0.22, 1.65, 3.05, 4.65];
  for (let i = 0; i < upperAngles.length; i++) {
    const f = buildSculptedPalmFrond(1.26, palmLeafHighMat, spineMat, 7, 0.98);
    f.position.set(crownX, crownY + 0.13, crownZ);
    f.rotation.set(0.05, upperAngles[i], 0.18);
    group.add(f);
  }
  // Cute tiny upright center sprout curl at apex of palm crown
  const sproutGeo = new THREE.ConeGeometry(0.055, 0.28, 7);
  solidParts.push({ geo: sproutGeo, color: 0x84c25a, pos: [crownX, crownY + 0.24, crownZ], rot: [0.1, 0, -dir * 0.14] });
  sproutGeo.dispose();

  // ── 3. High-Craft Animal Crossing Botanical Peach Fruit Tree ──
  const pTreeX = -dir * 1.12;
  const pTreeZ = -0.45;
  // Tapered organic flared trunk + two cute short Y-branches
  const trunkPts = [
    new THREE.Vector2(0.28, -0.62),
    new THREE.Vector2(0.21, -0.42),
    new THREE.Vector2(0.16, 0.08),
    new THREE.Vector2(0.18, 0.56),
    new THREE.Vector2(0.13, 0.66),
  ];
  const pTrunkGeo = new THREE.LatheGeometry(trunkPts, 14);
  solidParts.push({
    geo: pTrunkGeo,
    color: 0xb67d4f,
    ao: [-0.62, 0.66, 0.78, 1.0],
    pos: [pTreeX, -0.74, pTreeZ],
  });
  const branchGeo = new THREE.CylinderGeometry(0.075, 0.105, 0.42, 10);
  solidParts.push({ geo: branchGeo, color: 0xaa7246, pos: [pTreeX - 0.16, -0.10, pTreeZ], rot: [0, 0, 0.55] });
  solidParts.push({ geo: branchGeo, color: 0xaa7246, pos: [pTreeX + 0.16, -0.08, pTreeZ], rot: [0, 0, -0.52] });
  pTrunkGeo.dispose();
  branchGeo.dispose();

  // 5 Adorable Heart-Cleft Blush Peaches hanging visibly on the front of the leafy crown!
  const peachSpots: Array<[number, number, number]> = [
    [-0.44, 0.06, 0.50],
    [0.36, 0.12, 0.52],
    [-0.04, 0.46, 0.54],
    [-0.36, 0.44, 0.42],
    [0.42, 0.42, 0.38],
  ];
  for (const [fx, fy, fz] of peachSpots) {
    buildSculptedPeachParts(pTreeX + fx, fy, pTreeZ + fz, solidParts);
  }

  // Build Textured 15-Lobe Botanical Leaf Canopy (uses upgraded ACNH scalloped leaf texture + normalMap!)
  const puffGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const canopyNodes: Array<[number, number, number, number, number, number]> = [
    // Lush lower scalloped leafy skirt ring
    [-0.56, 0.02, 0.04, 1.02, 0.86, 0.92],
    [0.56, 0.04, 0.04, 1.02, 0.86, 0.92],
    [-0.22, -0.04, 0.24, 0.96, 0.82, 0.88],
    [0.24, -0.02, 0.22, 0.96, 0.82, 0.88],
    [0.0, 0.02, -0.22, 1.12, 0.90, 0.95],
    // Rich mid cloud lobes (classic ACNH triple-cloud botanical fullness!)
    [-0.44, 0.30, 0.14, 0.96, 0.90, 0.92],
    [0.44, 0.32, 0.14, 0.96, 0.90, 0.92],
    [0.0, 0.26, 0.28, 0.94, 0.86, 0.88],
    [-0.64, 0.22, -0.06, 0.84, 0.82, 0.84],
    [0.64, 0.24, -0.06, 0.84, 0.82, 0.84],
    // Sunlit plump crown top tufts
    [-0.22, 0.56, 0.08, 0.88, 0.86, 0.88],
    [0.22, 0.58, 0.08, 0.88, 0.86, 0.88],
    [0.0, 0.68, 0.04, 0.94, 0.84, 0.90],
    [-0.36, 0.48, -0.14, 0.82, 0.80, 0.84],
    [0.36, 0.50, -0.14, 0.82, 0.80, 0.84],
  ];

  // Merge canopy while preserving UVs and applying gentle top-to-bottom leafy sunlight vertex colors!
  const uvGeos: THREE.BufferGeometry[] = [];
  const tmpCol = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const [cx, cy, cz, sx, sy, sz] of canopyNodes) {
    const g = puffGeo.index ? puffGeo.toNonIndexed() : puffGeo.clone();
    m4.compose(new THREE.Vector3(pTreeX + cx, cy, pTreeZ + cz), q, new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m4);
    const posAttr = g.attributes.position;
    const cols = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const yNorm = THREE.MathUtils.clamp((posAttr.getY(i) + 0.35) / 1.38, 0, 1);
      // Joyful ACNH spring apple-lime crown top -> vivid fresh emerald underside!
      tmpCol.setRGB(
        THREE.MathUtils.lerp(0.10, 0.36, yNorm),
        THREE.MathUtils.lerp(0.30, 0.68, yNorm),
        THREE.MathUtils.lerp(0.08, 0.16, yNorm),
      );
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    uvGeos.push(g);
  }
  puffGeo.dispose();

  // Concatenate canopy geometries cleanly preserving position, normal, uv, color (1 draw call!)
  const totalVerts = uvGeos.reduce((s, g) => s + g.attributes.position.count, 0);
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const g of uvGeos) {
    const cnt = g.attributes.position.count;
    posArr.set(g.attributes.position.array as Float32Array, off * 3);
    normArr.set(g.attributes.normal.array as Float32Array, off * 3);
    uvArr.set(g.attributes.uv.array as Float32Array, off * 2);
    colArr.set(g.attributes.color.array as Float32Array, off * 3);
    off += cnt;
    g.dispose();
  }
  const mergedCanopy = new THREE.BufferGeometry();
  mergedCanopy.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  mergedCanopy.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  mergedCanopy.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  mergedCanopy.setAttribute('color', new THREE.BufferAttribute(colArr, 3));

  const solidMesh = new THREE.Mesh(bakeAndMerge(solidParts), matteMat);
  const canopyMesh = new THREE.Mesh(mergedCanopy, canopyMat);
  group.add(solidMesh, canopyMesh);

  return group;
}

export class MiamiSeasideVista {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 120);

  private readonly oceanUniforms: Record<string, { value: any }>;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunKey: THREE.DirectionalLight;
  private readonly skyFill: THREE.DirectionalLight;
  private readonly islandLeft: THREE.Group;
  private readonly islandRight: THREE.Group;
  private readonly awningGroup = new THREE.Group();
  private readonly fairyGroup = new THREE.Group();
  private readonly fairyBulbMats: THREE.MeshBasicMaterial[] = [];
  private readonly fairyHalos: THREE.Sprite[] = [];
  private readonly glowTex: THREE.CanvasTexture;
  private readonly sailboat: THREE.Group;
  private readonly gulls: Array<{ grp: THREE.Group; leftW: THREE.Mesh; rightW: THREE.Mesh; phase: number; baseY: number; speed: number }> = [];
  private readonly skyQuad: THREE.Mesh;
  private readonly awningMat: THREE.MeshStandardMaterial;

  // Live 3D Vista Weather Layers (Rain streaks + Sakura petals + Night fireflies — only 2 draw calls!)
  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPosAttr: THREE.BufferAttribute;
  private readonly rainData: Array<{ x: number; y: number; z: number; spd: number; len: number }> = [];

  private readonly ambientPoints: THREE.Points;
  private readonly ambientMat: THREE.PointsMaterial;
  private readonly ambientPosAttr: THREE.BufferAttribute;
  private readonly ambientData: Array<{ x: number; y: number; z: number; ph: number; spd: number }> = [];

  private clock = 0;
  private builtAwningSpan = 0;
  private curRain = 0;
  private curPetal = 0;
  private curFirefly = 0;

  constructor(mats: SalonMaterialBank) {
    this.hemiLight = new THREE.HemisphereLight(0xf6fdff, 0xa8d6dc, 1.06);
    this.scene.add(this.hemiLight);
    this.sunKey = new THREE.DirectionalLight(0xfffaf0, 1.18);
    this.sunKey.position.set(-3.5, 6.5, 8.0);
    this.scene.add(this.sunKey);
    this.skyFill = new THREE.DirectionalLight(0xf6fbff, 0.30);
    this.skyFill.position.set(4.5, 3.0, 6.0);
    this.scene.add(this.skyFill);

    this.awningMat = mats.matteDessert;
    this.glowTex = mats.glowTex;

    // 1. Dynamic 4-Mood Animal Crossing Sky, Clouds, Sun/Crescent Moon/Stars/Shooting Stars, Ocean & Rain Ripples Shader
    this.oceanUniforms = {
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uSkyTop: { value: new THREE.Color(0x62c4fb) },
      uSkyMid: { value: new THREE.Color(0xa4e3fd) },
      uSkyLow: { value: new THREE.Color(0xe3f9ff) },
      uCloudTop: { value: new THREE.Color(0xffffff) },
      uCloudShade: { value: new THREE.Color(0xdfeffa) },
      uCloudCover: { value: 1.0 },
      uSeaFar: { value: new THREE.Color(0x4bc3dc) },
      uSeaMid: { value: new THREE.Color(0x58d4d2) },
      uSeaNear: { value: new THREE.Color(0x9ef0e6) },
      uFoamColor: { value: new THREE.Color(0xffffff) },
      uSandColor: { value: new THREE.Color(0xf6e2bd) },
      uSunStrength: { value: 0.68 },
      uSunColor: { value: new THREE.Color(0xfff8dc) },
      uSunPos: { value: new THREE.Vector2(-0.20, 0.24) },
      uMoonStrength: { value: 0.0 },
      uMoonPos: { value: new THREE.Vector2(-0.04, -0.15) },
      uStarStrength: { value: 0.0 },
      uRainStrength: { value: 0.0 },
    };

    const oceanMat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.999, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAspect;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyLow;
        uniform vec3 uCloudTop;
        uniform vec3 uCloudShade;
        uniform float uCloudCover;
        uniform vec3 uSeaFar;
        uniform vec3 uSeaMid;
        uniform vec3 uSeaNear;
        uniform vec3 uFoamColor;
        uniform vec3 uSandColor;
        uniform float uSunStrength;
        uniform vec3 uSunColor;
        uniform vec2 uSunPos;
        uniform float uMoonStrength;
        uniform vec2 uMoonPos;
        uniform float uStarStrength;
        uniform float uRainStrength;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        // ACNH-style cloud: wide, flat-bottomed, soft-edged puff. Returns coverage; 'shade' gets 0 at the
        // flat underside and 1 at the sunlit crown so each cloud carries its own grey-blue belly.
        float puffCloud(vec2 p, vec2 c, float s, out float shade) {
          vec2 q = (p - c) / s;
          q.x *= 0.72;
          float d1 = length((q - vec2(0.0, 0.05)) * vec2(0.78, 1.30));
          float d2 = length((q - vec2(-0.52, -0.04)) * vec2(0.90, 1.45));
          float d3 = length((q - vec2(0.55, -0.05)) * vec2(0.88, 1.40));
          float d4 = length((q - vec2(0.20, 0.17)) * vec2(1.00, 1.25));
          float d5 = length((q - vec2(-0.25, 0.12)) * vec2(1.05, 1.35));
          float d = min(min(min(d1, d2), min(d3, d4)), d5);
          float flatBottom = smoothstep(-0.26, -0.12, q.y);
          shade = smoothstep(-0.18, 0.30, q.y);
          return (1.0 - smoothstep(0.36, 0.56, d)) * flatBottom;
        }

        void main() {
          vec2 uv = vUv;
          float horizonY = 0.48;
          // True pixel-square isotropic coordinates: guarantees 100.0% circular Sun, Moon & Stars on EVERY viewport aspect!
          vec2 pIso = vec2((uv.x - 0.5) * uAspect, uv.y - horizonY);
          // Cloud framing coordinates (wider panoramic drift)
          vec2 p = vec2((uv.x - 0.5) * max(1.0, uAspect * 0.56), uv.y - horizonY);

          // ── DYNAMIC SKY GRADIENT (linear space uniforms from Three.Color!) ──
          float skyT = clamp((uv.y - horizonY) / (1.0 - horizonY), 0.0, 1.0);
          vec3 sky = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.48, skyT));
          sky = mix(sky, uSkyTop, smoothstep(0.42, 1.0, skyT));

          // ── TWINKLING ANIMAL CROSSING STARS & PERIODIC SHOOTING STAR (Isotropic circular stars!) ──
          if (uStarStrength > 0.01 && uv.y > horizonY) {
            vec2 sUv = vec2(uv.x * uAspect * 18.0, uv.y * 18.0);
            vec2 sGrid = floor(sUv);
            vec2 sCell = fract(sUv) - 0.5;
            float rnd = hash(sGrid);
            if (rnd > 0.72) {
              vec2 j = vec2(hash(sGrid + 13.7) - 0.5, hash(sGrid + 7.3) - 0.5) * 0.48;
              float dist = length(sCell - j);
              float tw = 0.55 + 0.45 * sin(uTime * (2.6 + rnd * 3.8) + rnd * 40.0);
              float star = smoothstep(0.11, 0.012, dist) * tw * smoothstep(0.06, 0.35, skyT);
              sky += vec3(1.0, 0.96, 0.80) * star * uStarStrength * 1.15;
            }
            // Occasional gentle pastel shooting star gliding diagonally across the upper sky!
            float meteorCycle = mod(uTime * 0.28, 1.0);
            if (meteorCycle < 0.24) {
              float mt = meteorCycle / 0.24;
              vec2 head = vec2((-0.34 + mt * 0.68) * min(1.8, uAspect), 0.36 - mt * 0.14);
              vec2 dirM = normalize(vec2(0.68, -0.14));
              vec2 rel = pIso - head;
              float proj = dot(rel, dirM);
              float perp = length(rel - dirM * proj);
              float tail = smoothstep(-0.20, 0.0, proj) * (1.0 - smoothstep(0.0, 0.015, proj));
              float streak = smoothstep(0.008, 0.001, perp) * tail * sin(mt * 3.14159);
              sky += vec3(1.0, 0.95, 0.74) * streak * uStarStrength * 1.5;
            }
          }

          // Horizon clip mask so rising/setting Sun & Moon emerge cleanly OUT of / sink cleanly INTO the ocean!
          float aboveHorizon = smoothstep(-0.004, 0.010, uv.y - horizonY);

          // ── TRUE CIRCULAR SUN DISC & WARM ATMOSPHERIC CORONA (Isotropic pIso, ZERO oval distortion!) ──
          vec2 sunIso = vec2(uSunPos.x * min(1.85, uAspect), uSunPos.y);
          float dSun = length(pIso - sunIso);
          if (uSunStrength > 0.01) {
            float halo = exp(-dSun * 4.4) * 0.32 + exp(-dSun * 11.5) * 0.28;
            float disc = (1.0 - smoothstep(0.064, 0.078, dSun)) * aboveHorizon;
            sky += uSunColor * halo * uSunStrength * (0.45 + 0.55 * aboveHorizon);
            sky = mix(sky, uSunColor * 1.16, disc * uSunStrength * 0.94);
          }

          // ── TRUE CIRCULAR CRESCENT MOON (Isotropic pIso, rises/sets smoothly across the starry night sky!) ──
          vec2 moonIso = vec2(uMoonPos.x * min(1.85, uAspect), uMoonPos.y);
          if (uMoonStrength > 0.01) {
            float dM = length(pIso - moonIso);
            float dCut = length(pIso - (moonIso + vec2(0.032, 0.014)));
            float crescent = (1.0 - smoothstep(0.064, 0.072, dM)) * smoothstep(0.052, 0.060, dCut) * aboveHorizon;
            float mGlow = exp(-dM * 7.2) * 0.28 * (0.35 + 0.65 * aboveHorizon);
            sky += vec3(0.95, 0.94, 0.80) * mGlow * uMoonStrength;
            sky = mix(sky, vec3(1.0, 0.97, 0.80), crescent * uMoonStrength * 0.98);
          }

          // ── SOFT FLAT-BOTTOMED CLOUDS (white crowns, grey-blue bellies, edges melt into the sky) ──
          float drift = mod(uTime * (0.008 + uRainStrength * 0.008), 2.2);
          float cScale = mix(0.92, 1.30, clamp((uCloudCover - 0.75) / 0.75, 0.0, 1.0));
          float cl = 0.0;
          float cShade = 1.0;
          float sh;
          float c1 = puffCloud(p, vec2(mod(-0.36 + drift, 2.2) - 1.1, 0.27), 0.19 * cScale, sh); if (c1 > cl) { cl = c1; cShade = sh; }
          float c2 = puffCloud(p, vec2(mod(0.30 + drift * 0.72, 2.2) - 1.1, 0.22), 0.23 * cScale, sh); if (c2 > cl) { cl = c2; cShade = sh; }
          float c3 = puffCloud(p, vec2(mod(0.86 + drift * 0.55, 2.2) - 1.1, 0.14), 0.15 * cScale, sh); if (c3 > cl) { cl = c3; cShade = sh; }
          float c4 = puffCloud(p, vec2(mod(-0.88 + drift * 0.60, 2.2) - 1.1, 0.12), 0.14 * cScale, sh); if (c4 > cl) { cl = c4; cShade = sh; }
          float c5 = puffCloud(p, vec2(mod(0.05 + drift * 0.40, 2.2) - 1.1, 0.075), 0.09 * cScale, sh); if (c5 > cl) { cl = c5; cShade = sh; }
          if (uRainStrength > 0.05) {
            float c6 = puffCloud(p, vec2(mod(0.02 + drift * 0.65, 2.2) - 1.1, 0.31), 0.26, sh) * uRainStrength;
            if (c6 > cl) { cl = c6; cShade = sh; }
          }
          vec3 cloudCol = mix(uCloudShade, uCloudTop, cShade);
          // Clouds near the horizon sink into the haze
          float cloudFade = smoothstep(0.0, 0.10, p.y);
          sky = mix(sky, cloudCol, cl * cloudFade * mix(0.92, 0.96, uRainStrength));

          vec3 col = sky;

          // ── SEA: deep teal at the horizon → turquoise → glassy shallows over sand, white surf, wet sand ──
          if (uv.y < horizonY) {
            float depth = clamp((horizonY - uv.y) / horizonY, 0.0, 1.0);
            float perspZ = 1.0 / (0.06 + depth * 0.85);
            float perspX = (uv.x - 0.5) * (1.25 + perspZ * 0.18);

            vec3 sea = mix(uSeaFar, uSeaMid, smoothstep(0.0, 0.40, depth));
            sea = mix(sea, uSeaNear, smoothstep(0.38, 0.66, depth));

            // Large slow tonal swells (keeps the body of water calm and smooth, no white speckle)
            float swell = noise(vec2(perspX * 2.2 + uTime * 0.05, perspZ * 1.1 - uTime * 0.22));
            sea *= 0.97 + 0.07 * swell;

            // Sparse thin wavy highlight lines (ACNH's long white glints), thinner toward the horizon
            float lineField = sin(perspZ * 5.5 - uTime * 0.9 + noise(vec2(perspX * 3.0, perspZ * 0.8 + uTime * 0.1)) * 4.0);
            float lineMask = noise(vec2(perspX * 1.6 - uTime * 0.04, perspZ * 0.7));
            float glintLine = smoothstep(0.965, 0.995, lineField) * smoothstep(0.55, 0.75, lineMask) * (0.25 + depth * 0.75);
            sea = mix(sea, uFoamColor, glintLine * (0.55 - uRainStrength * 0.30));

            // Live Sun / Moon ocean reflection path tracking the exact celestial X coordinate!
            float sunRef = uSunStrength * smoothstep(-0.06, 0.06, uSunPos.y) * 0.72;
            float moonRef = uMoonStrength * smoothstep(-0.06, 0.06, uMoonPos.y) * 0.65;
            if (sunRef > 0.03) {
              float pathX = 0.5 + (sunIso.x / max(0.4, uAspect));
              float spread = 0.045 + depth * 0.13;
              float band = exp(-pow(abs(uv.x - pathX) / spread, 1.7));
              float streak = smoothstep(0.55, 0.85, noise(vec2(uv.x * 60.0, perspZ * 3.0 - uTime * 0.8)));
              sea += uSunColor * (band * 0.11 + band * streak * 0.34) * sunRef * (1.0 - depth * 0.35);
            }
            if (moonRef > 0.03) {
              float pathX = 0.5 + (moonIso.x / max(0.4, uAspect));
              float spread = 0.042 + depth * 0.12;
              float band = exp(-pow(abs(uv.x - pathX) / spread, 1.7));
              float streak = smoothstep(0.55, 0.85, noise(vec2(uv.x * 60.0, perspZ * 3.0 - uTime * 0.7)));
              sea += vec3(0.95, 0.96, 0.84) * (band * 0.10 + band * streak * 0.32) * moonRef * (1.0 - depth * 0.35);
            }

            // Animated circular raindrop ripples during rain
            if (uRainStrength > 0.05) {
              vec2 rUv = vec2(uv.x * 16.0, depth * 10.0);
              vec2 rId = floor(rUv);
              vec2 rF = fract(rUv) - 0.5;
              float rPh = fract(uTime * 1.15 + hash(rId) * 6.28);
              float rDist = abs(length(rF * vec2(1.0, 2.2)) - rPh * 0.42);
              float ripple = smoothstep(0.05, 0.008, rDist) * (1.0 - rPh) * (1.0 - depth * 0.4);
              sea = mix(sea, uFoamColor, ripple * 0.40 * uRainStrength);
            }

            // Shoreline: glassy shallow band → thick white surf with a soft trailing edge → wet sand → dry sand
            float wob = sin(uv.x * 9.0 + uTime * 0.7) * 0.014 + sin(uv.x * 23.0 - uTime * 1.1) * 0.006;
            float surge = sin(uTime * 0.55) * 0.012;
            float shoreLine = 0.73 + wob + surge;
            vec3 shallow = mix(uSeaNear, uSandColor, 0.35) * 1.06;
            sea = mix(sea, shallow, smoothstep(shoreLine - 0.10, shoreLine - 0.01, depth));
            float foamCore = smoothstep(shoreLine - 0.030, shoreLine - 0.012, depth) * (1.0 - smoothstep(shoreLine + 0.010, shoreLine + 0.022, depth));
            float foamTrail = smoothstep(shoreLine - 0.085, shoreLine - 0.030, depth) * 0.35;
            float foam2 = smoothstep(shoreLine - 0.150, shoreLine - 0.135, depth) * (1.0 - smoothstep(shoreLine - 0.125, shoreLine - 0.108, depth)) * 0.55;
            sea = mix(sea, uFoamColor, clamp(foamCore + foamTrail + foam2, 0.0, 1.0));

            float sandMask = smoothstep(shoreLine + 0.006, shoreLine + 0.022, depth);
            float wet = 1.0 - smoothstep(shoreLine + 0.02, shoreLine + 0.09, depth);
            vec3 sandCol = uSandColor * mix(1.0, 0.80, wet) * (0.97 + 0.05 * swell);
            col = mix(sea, sandCol, sandMask);

            // Twin sandy coves under the left & right tree islands
            float coveL = smoothstep(0.33, 0.07, uv.x + depth * 0.42) * smoothstep(0.26, 0.03, depth);
            float coveR = smoothstep(0.67, 0.93, uv.x - depth * 0.42) * smoothstep(0.26, 0.03, depth);
            float cove = clamp(coveL + coveR, 0.0, 1.0);
            float grassCap = smoothstep(0.15, 0.02, depth) * cove;
            vec3 grassCol = mix(vec3(0.13, 0.36, 0.08), vec3(0.05, 0.16, 0.12), uMoonStrength * 0.65);
            vec3 penCol = mix(uSandColor, grassCol, grassCap * 0.80);
            col = mix(col, penCol, smoothstep(0.28, 0.65, cove));
          }

          // Horizon haze: a soft bright band where sea meets sky
          float haze = exp(-abs(uv.y - horizonY) * 18.0);
          col = mix(col, uSkyLow, haze * 0.28);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), oceanMat);
    this.skyQuad.frustumCulled = false;
    this.skyQuad.renderOrder = -10;
    this.scene.add(this.skyQuad);

    // 2. Mint-and-Cream Striped Scalloped Beach Cafe Awning Valance across the top!
    this.scene.add(this.awningGroup);

    // 3. Rich High-Craft Botanical ACNH Palm & Peach Fruit Tree Islands flanking left & right!
    const leafTex = getAcnhFoliageTextures();
    const canopyMat = makeAcnhMat(
      {
        map: leafTex.map,
        normalMap: leafTex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: 0xffffff,
        roughness: 0.66,
        vertexColors: true,
      },
      0.10,
      0.08,
    );

    this.islandLeft = buildRichAcnhIslandCluster(1, mats.matteDessert, canopyMat);
    this.islandLeft.position.set(-2.38, 0.16, -8.5);
    this.islandLeft.scale.setScalar(0.86);

    this.islandRight = buildRichAcnhIslandCluster(-1, mats.matteDessert, canopyMat);
    this.islandRight.position.set(2.38, 0.16, -8.5);
    this.islandRight.scale.setScalar(0.86);

    this.scene.add(this.islandLeft, this.islandRight);

    // 3.5. Living Seaside Charm: Pastel Wooden Sailboat, Gliding White Seagulls & Cozy Awning Fairy Lights!
    this.sailboat = this.buildPastelSailboat(mats.matteDessert);
    this.sailboat.position.set(-1.1, -0.34, -9.2);
    this.scene.add(this.sailboat);

    const gullMat = new THREE.MeshBasicMaterial({ color: 0xfffef8 });
    const wingGeo = new THREE.BoxGeometry(0.11, 0.016, 0.036);
    wingGeo.translate(0.055, 0, 0);
    for (let i = 0; i < 3; i++) {
      const grp = new THREE.Group();
      const leftW = new THREE.Mesh(wingGeo, gullMat);
      leftW.scale.x = -1;
      const rightW = new THREE.Mesh(wingGeo, gullMat);
      grp.add(leftW, rightW);
      grp.position.set(-2.4 + i * 1.4, 0.62 + (i % 2) * 0.18, -8.8);
      grp.scale.setScalar(0.82 - i * 0.12);
      this.scene.add(grp);
      this.gulls.push({ grp, leftW, rightW, phase: i * 1.9, baseY: 0.56 + i * 0.14, speed: 0.24 + i * 0.05 });
    }
    this.scene.add(this.fairyGroup);

    // 4. Live 3D Slanted Rain Streaks across the beach vista (visible smoothly during Rainy Mint!)
    const rainCount = 64;
    const rainArr = new Float32Array(rainCount * 2 * 3);
    let rs = 99421;
    const rndR = () => {
      rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
      return rs / 4294967296;
    };
    for (let i = 0; i < rainCount; i++) {
      this.rainData.push({
        x: (rndR() - 0.5) * 11.5,
        y: (rndR() - 0.5) * 3.8,
        z: -6.2 - rndR() * 2.4,
        spd: 3.4 + rndR() * 2.0,
        len: 0.24 + rndR() * 0.16,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(rainArr, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xeaf8ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.renderOrder = 4;
    this.scene.add(this.rainLines);

    // 5. Live 3D Drifting Sakura Petals / Butter-Yellow Fireflies in the beach cove!
    const ambCount = 30;
    const ambArr = new Float32Array(ambCount * 3);
    for (let i = 0; i < ambCount; i++) {
      const x = (rndR() - 0.5) * 9.5;
      const y = -1.1 + rndR() * 2.4;
      const z = -6.8 - rndR() * 1.8;
      this.ambientData.push({ x, y, z, ph: rndR() * Math.PI * 2, spd: 0.45 + rndR() * 0.45 });
      ambArr[i * 3] = x;
      ambArr[i * 3 + 1] = y;
      ambArr[i * 3 + 2] = z;
    }
    const ambGeo = new THREE.BufferGeometry();
    this.ambientPosAttr = new THREE.BufferAttribute(ambArr, 3);
    ambGeo.setAttribute('position', this.ambientPosAttr);
    this.ambientMat = new THREE.PointsMaterial({
      map: mats.glowTex,
      color: 0xffb8cf,
      size: 0.20,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(ambGeo, this.ambientMat);
    this.ambientPoints.visible = false;
    this.ambientPoints.renderOrder = 5;
    this.scene.add(this.ambientPoints);

    this.camera.position.set(0, 0.30, 1.5);
    this.camera.lookAt(0, 0.22, -8.0);
  }

  /** Applies smooth real-time blended Animal Crossing weather & time-of-day uniforms to sky, sea, trees & particles! */
  applyWeather(w: BlendedWeather): void {
    this.oceanUniforms.uSkyTop.value.copy(w.skyTop);
    this.oceanUniforms.uSkyMid.value.copy(w.skyMid);
    this.oceanUniforms.uSkyLow.value.copy(w.skyLow);
    this.oceanUniforms.uCloudTop.value.copy(w.cloudTop);
    this.oceanUniforms.uCloudShade.value.copy(w.cloudShade);
    this.oceanUniforms.uCloudCover.value = w.cloudCover;
    this.oceanUniforms.uSeaFar.value.copy(w.seaFar);
    this.oceanUniforms.uSeaMid.value.copy(w.seaMid);
    this.oceanUniforms.uSeaNear.value.copy(w.seaNear);
    this.oceanUniforms.uFoamColor.value.copy(w.foamColor);
    this.oceanUniforms.uSandColor.value.copy(w.sandColor);
    this.oceanUniforms.uSunStrength.value = w.sunStrength;
    this.oceanUniforms.uSunColor.value.copy(w.sunColor);
    this.oceanUniforms.uSunPos.value.set(w.sunX, w.sunY);
    this.oceanUniforms.uMoonStrength.value = w.moonStrength;
    this.oceanUniforms.uMoonPos.value.set(w.moonX, w.moonY);
    this.oceanUniforms.uStarStrength.value = w.starStrength;
    this.oceanUniforms.uRainStrength.value = w.rainStrength;

    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
    this.hemiLight.intensity = w.vistaHemiInt;
    this.sunKey.color.copy(w.vistaSunColor);
    this.sunKey.intensity = w.vistaSunInt;
    this.sunKey.position.set(w.keyPos.x * 1.1, Math.max(3.5, w.keyPos.y * 0.8), 6.0);

    this.curRain = w.rainStrength;
    this.curPetal = w.petalStrength;
    this.curFirefly = w.fireflyStrength;
  }

  /** Builds a sculpted Animal Crossing double-ended pastel wooden sailboat with wind-billowed 3D cloth sails! */
  private buildPastelSailboat(_mat: THREE.MeshStandardMaterial): THREE.Group {
    const grp = buildSculptedAcnhSailboat({
      stripeColor: 0x5eddc4,
      jibColor: 0xffb296,
      flagColor: 0xff6e96,
    });
    grp.scale.setScalar(0.90);
    return grp;
  }

  /** Builds a cute 1-draw-call pastel mint-and-cream striped scalloped beach cafe awning valance + sunset/night fairy bulbs! */
  private rebuildAwning(spanHalfW: number): void {
    while (this.awningGroup.children.length > 0) this.awningGroup.remove(this.awningGroup.children[0]);
    while (this.fairyGroup.children.length > 0) this.fairyGroup.remove(this.fairyGroup.children[0]);
    this.fairyBulbMats.length = 0;
    this.fairyHalos.length = 0;

    const parts: BakePart[] = [];
    const stripeW = 0.64;
    const count = Math.ceil((spanHalfW * 2 + 1.2) / stripeW);
    const startX = -((count - 1) * stripeW) * 0.5;

    const slopeGeo = new THREE.BoxGeometry(stripeW - 0.008, 0.86, 0.12);
    const tabGeo = new THREE.CylinderGeometry(stripeW * 0.495, stripeW * 0.495, 0.12, 16);
    tabGeo.rotateX(Math.PI * 0.5);

    // Coral & cream cafe stripes: one warm accent at the top instead of yet more mint
    const mintCol = 0xf29a80;
    const creamCol = 0xfdf6e8;
    const mintRim = 0xdc7c66;
    const creamRim = 0xe8d8bc;

    for (let i = 0; i < count; i++) {
      const x = startX + i * stripeW;
      const isMint = i % 2 === 0;
      const col = isMint ? mintCol : creamCol;
      const rimCol = isMint ? mintRim : creamRim;
      parts.push({
        geo: slopeGeo,
        color: col,
        ao: [-0.43, 0.43, 0.94, 1.0],
        pos: [x, 1.72, -7.2],
        rot: [-0.14, 0, 0],
      });
      parts.push({
        geo: tabGeo,
        color: col,
        ao: [-0.32, 0.32, 0.88, 1.0],
        pos: [x, 1.28, -7.10],
      });
      parts.push({
        geo: tabGeo,
        color: rimCol,
        ao: [-0.32, 0.32, 0.80, 0.96],
        pos: [x, 1.235, -7.15],
        scale: [1.02, 1.02, 0.85],
      });
    }

    slopeGeo.dispose();
    tabGeo.dispose();
    this.awningGroup.add(new THREE.Mesh(bakeAndMerge(parts), this.awningMat));
    // Hide duplicate 3D awning so the pixel-perfect NB3 scalloped beach awning in HUD owns the top safe-area cleanly!
    this.awningGroup.visible = false;

    // Physically anchored beach-cafe festoon string lights tied directly between the LEFT and RIGHT palm trunks!
    // Zero floating ends in mid-air: rope knots wrap around both wooden palm trunks right below the coconuts,
    // sagging in a natural single catenary arc cleanly over the sunset/starry bay!
    const leftAnchorX = this.islandLeft.position.x + 0.33 * 0.86;
    const rightAnchorX = this.islandRight.position.x - 0.33 * 0.86;
    const anchorY = this.islandLeft.position.y + 0.34 * 0.86; // ~0.45, right under the palm coconuts!
    const anchorZ = this.islandLeft.position.z + 0.08 * 0.86; // ~-8.43, exact trunk Z plane!
    const spanW = Math.max(2.2, rightAnchorX - leftAnchorX);
    const sagDepth = Math.min(0.32, spanW * 0.082);

    // Physical hemp-rope knot collars hugging BOTH palm trunks
    const knotGeo = new THREE.TorusGeometry(0.115, 0.024, 7, 14);
    knotGeo.rotateX(Math.PI * 0.5);
    const knotMat = new THREE.MeshStandardMaterial({ color: 0x6e4e34, roughness: 0.85 });
    const leftKnot = new THREE.Mesh(knotGeo, knotMat);
    leftKnot.position.set(leftAnchorX, anchorY, anchorZ);
    const rightKnot = new THREE.Mesh(knotGeo, knotMat);
    rightKnot.position.set(rightAnchorX, anchorY, anchorZ);
    this.fairyGroup.add(leftKnot, rightKnot);

    // Smooth catenary cord points anchored firmly from left trunk knot -> sagging bay arc -> right trunk knot
    const cordPts: THREE.Vector3[] = [];
    const cordSamples = 17;
    for (let i = 0; i < cordSamples; i++) {
      const u = i / (cordSamples - 1);
      const cx = THREE.MathUtils.lerp(leftAnchorX, rightAnchorX, u);
      const sag = 4 * u * (1 - u) * sagDepth;
      cordPts.push(new THREE.Vector3(cx, anchorY - sag, anchorZ));
    }
    const cordCurve = new THREE.CatmullRomCurve3(cordPts);
    const cordGeo = new THREE.TubeGeometry(cordCurve, 32, 0.011, 6, false);
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x5c422f });
    this.fairyGroup.add(new THREE.Mesh(cordGeo, cordMat));

    // Hang warm vintage cafe bulbs & dark sockets cleanly along the interior of the palm-to-palm catenary cord
    const bulbCount = Math.max(7, Math.min(11, Math.round(spanW * 2.1)));
    const socketGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.036, 7);
    const socketMat = new THREE.MeshBasicMaterial({ color: 0x433226 });
    const bulbGeo = new THREE.SphereGeometry(0.044, 10, 8);
    bulbGeo.scale(0.92, 1.18, 0.92);
    for (let i = 0; i < bulbCount; i++) {
      const u = 0.09 + (i / Math.max(1, bulbCount - 1)) * 0.82;
      const pt = cordCurve.getPointAt(u);

      const sock = new THREE.Mesh(socketGeo, socketMat);
      sock.position.set(pt.x, pt.y - 0.018, pt.z);
      this.fairyGroup.add(sock);

      const bMat = new THREE.MeshBasicMaterial({ color: 0xffe8a8, transparent: true, opacity: 0.0 });
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(pt.x, pt.y - 0.056, pt.z);
      this.fairyGroup.add(bulb);
      this.fairyBulbMats.push(bMat);

      const hMat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffd268,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(hMat);
      halo.position.set(pt.x, pt.y - 0.056, pt.z + 0.03);
      halo.scale.setScalar(0.38);
      this.fairyGroup.add(halo);
      this.fairyHalos.push(halo);
    }
  }

  resize(width: number, bandHeight: number): void {
    const aspect = Math.max(0.5, width / Math.max(1, bandHeight));
    this.oceanUniforms.uAspect.value = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * 9.5;
    const halfW = halfH * aspect;
    const edgeX = Math.max(2.30, halfW * 0.84);
    this.islandLeft.position.x = -edgeX + 0.30;
    this.islandRight.position.x = edgeX - 0.30;

    if (Math.abs(edgeX - this.builtAwningSpan) > 0.35) {
      this.builtAwningSpan = edgeX;
      this.rebuildAwning(halfW + 0.5);
    }
  }

  update(dt: number): void {
    this.clock += dt;
    this.oceanUniforms.uTime.value = this.clock;

    // Gentle island breeze sway (slightly livelier during rainy breeze!)
    const sway = 0.018 + this.curRain * 0.014;
    this.islandLeft.rotation.z = Math.sin(this.clock * 1.15) * sway;
    this.islandRight.rotation.z = Math.cos(this.clock * 1.05 + 0.6) * sway;

    // Charming pastel sailboat gently sailing & bobbing across the distant cove!
    const sailCycle = Math.sin(this.clock * 0.075 - 0.6);
    const sailDir = Math.cos(this.clock * 0.075 - 0.6) >= 0 ? 1 : -1;
    this.sailboat.position.x = sailCycle * 1.35;
    this.sailboat.position.y = -0.35 + Math.sin(this.clock * 1.9) * 0.022;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.6) * 0.045;
    this.sailboat.scale.x = sailDir * 0.88;
    this.sailboat.scale.y = 0.88;
    this.sailboat.scale.z = 0.88;

    // Graceful tiny white seagulls gliding across the sunlit sky (tuck away during night/heavy rain)
    const gullVis = this.curFirefly < 0.45 && this.curRain < 0.55;
    for (const g of this.gulls) {
      g.grp.visible = gullVis;
      if (!gullVis) continue;
      const gx = ((this.clock * g.speed + g.phase * 1.8) % 8.4) - 4.2;
      g.grp.position.x = gx;
      g.grp.position.y = g.baseY + Math.sin(this.clock * 1.3 + g.phase) * 0.08;
      const flap = Math.sin(this.clock * 5.4 + g.phase) * 0.42 + 0.16;
      g.leftW.rotation.z = -flap;
      g.rightW.rotation.z = flap;
    }

    // Cozy glowing palm-to-palm cafe string lights blossom warmly during Sunset & Starry Night!
    const fairyGlow = Math.min(1, Math.max(this.curPetal * 0.78, this.curFirefly * 1.05));
    this.fairyGroup.visible = fairyGlow > 0.03;
    if (this.fairyGroup.visible) {
      // Subtle gentle vertical breath matching the palm breeze sway so cord stays physically alive
      this.fairyGroup.position.y = Math.sin(this.clock * 1.1) * 0.006;
      for (let i = 0; i < this.fairyBulbMats.length; i++) {
        const tw = 0.84 + 0.16 * Math.sin(this.clock * 2.8 + i * 1.1);
        this.fairyBulbMats[i].opacity = Math.min(1, fairyGlow * 1.15);
        this.fairyBulbMats[i].color.setRGB(1.42 * tw, 1.16 * tw, 0.62 * tw);
        (this.fairyHalos[i].material as THREE.SpriteMaterial).opacity = fairyGlow * 0.48 * tw;
        this.fairyHalos[i].scale.setScalar(0.32 + fairyGlow * 0.14 * tw);
      }
    }

    // Update slanted rain streaks
    if (this.curRain > 0.02) {
      this.rainLines.visible = true;
      this.rainMat.opacity = this.curRain * 0.56;
      const arr = this.rainPosAttr.array as Float32Array;
      for (let i = 0; i < this.rainData.length; i++) {
        const d = this.rainData[i];
        d.y -= d.spd * dt;
        d.x -= d.spd * 0.24 * dt;
        if (d.y < -1.8) {
          d.y = 1.9;
          d.x = ((d.x + 6.5) % 12.0) - 5.5;
        }
        const o = i * 6;
        arr[o] = d.x;
        arr[o + 1] = d.y;
        arr[o + 2] = d.z;
        arr[o + 3] = d.x + d.len * 0.24;
        arr[o + 4] = d.y + d.len;
        arr[o + 5] = d.z;
      }
      this.rainPosAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Update sakura blossom petals (sunset) OR glowing warm butter-yellow fireflies (starry night)!
    const ambStrength = Math.max(this.curPetal, this.curFirefly);
    if (ambStrength > 0.02) {
      this.ambientPoints.visible = true;
      const isFirefly = this.curFirefly >= this.curPetal;
      this.ambientMat.color.setHex(isFirefly ? 0xffe985 : 0xffb8d0);
      this.ambientMat.size = isFirefly ? 0.22 : 0.19;
      this.ambientMat.opacity = ambStrength * (isFirefly ? 0.88 : 0.82);

      const arr = this.ambientPosAttr.array as Float32Array;
      for (let i = 0; i < this.ambientData.length; i++) {
        const d = this.ambientData[i];
        if (isFirefly) {
          arr[i * 3] = d.x + Math.sin(this.clock * d.spd * 1.1 + d.ph) * 0.45;
          arr[i * 3 + 1] = d.y * 0.65 - 0.15 + Math.cos(this.clock * d.spd * 1.4 + d.ph) * 0.28;
          arr[i * 3 + 2] = d.z;
        } else {
          // Cherry blossom petals drifting gently down & right in the sunset sea breeze
          d.x += dt * (0.48 + d.spd * 0.25);
          d.y -= dt * (0.34 + d.spd * 0.16);
          if (d.y < -1.5 || d.x > 5.2) {
            d.y = 1.65;
            d.x = -5.0 + ((i * 0.73) % 8.5);
          }
          arr[i * 3] = d.x + Math.sin(this.clock * 2.2 + d.ph) * 0.12;
          arr[i * 3 + 1] = d.y;
          arr[i * 3 + 2] = d.z;
        }
      }
      this.ambientPosAttr.needsUpdate = true;
    } else {
      this.ambientPoints.visible = false;
    }
  }
}
