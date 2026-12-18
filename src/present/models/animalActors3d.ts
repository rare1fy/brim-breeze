// 《满杯海风》 (Brim & Breeze) Shared 3D Skinned Animal Runtime & Procedural Pose Actors
// Decodes our compact quantized+deflated 3D animal assets into native THREE.SkinnedMesh + THREE.Skeleton,
// reconstructs seam-free smooth ACNH clay normals, applies Valve/ACNH soft velvet clay shading, and drives:
//   1. BeachCrabActor  — Lobby/Splash coral crab patrolling the wet shoreline, waving claws & jumping when tapped.
//   2. CafeGuestActor  — Per-level non-Shiba guest (Fox/Cat/Puppy/Bunny/Bear) peeking half-body behind the bar counter,
//                        vibing to Bossa Nova vinyl, watching dragged trays, and celebrating matches & combos!

import * as THREE from 'three';
import {
  ANIMAL_MODELS,
  CAFE_GUEST_IDS,
  type AnimalModelId,
  type GuestAnimalId,
  type PackedAnimalAsset,
} from '../../assets/animalModelsData';
import { makeCanvas } from '../../platform/index';
import { makeAcnhMat } from './acnhSculpt';
import { decodeBase64, inflateRaw } from './tinyInflate';

export { CAFE_GUEST_IDS, type AnimalModelId, type GuestAnimalId };

export interface BoneRigEntry {
  bone: THREE.Bone;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  worldRestQuat: THREE.Quaternion;
  worldRestQuatInv: THREE.Quaternion;
}

export interface RiggedAnimalInstance {
  readonly id: AnimalModelId;
  readonly root: THREE.Group;
  readonly mesh: THREE.SkinnedMesh;
  readonly skeleton: THREE.Skeleton;
  readonly bones: Map<string, BoneRigEntry>;
  resetPose(): void;
  rotWorld(name: string, rx: number, ry: number, rz: number): void;
  offsetPos(name: string, dx: number, dy: number, dz: number): void;
  setBoneScale(name: string, sx: number, sy: number, sz: number): void;
}

// ── Compact Geometry + Texture Decoder & Shared GPU Cache ───────────────────

const geoCache = new Map<AnimalModelId, THREE.BufferGeometry>();
const matCache = new Map<AnimalModelId, THREE.MeshStandardMaterial>();
let sharedCrabShadowTex: THREE.CanvasTexture | null = null;

function readVarint(buf: Uint8Array, cursor: { p: number }): number {
  let result = 0;
  let shift = 0;
  for (;;) {
    const b = buf[cursor.p++];
    result |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return result >>> 0;
}

function unzigzag(u: number): number {
  return (u >>> 1) ^ -(u & 1);
}

/** Decodes a packed animal asset into a seam-free smooth THREE.BufferGeometry with skinIndex & skinWeight. */
export function decodePackedAnimalGeometry(asset: PackedAnimalAsset): THREE.BufferGeometry {
  const vc = asset.vc;
  const tc = asset.tc;
  const raw = inflateRaw(decodeBase64(asset.geo), vc * 14 + tc * 6);
  const cur = { p: 0 };

  const qx = new Int32Array(vc);
  const qy = new Int32Array(vc);
  const qz = new Int32Array(vc);
  const qu = new Int32Array(vc);
  const qv = new Int32Array(vc);

  const readDeltaChannel = (dst: Int32Array) => {
    let acc = 0;
    for (let i = 0; i < vc; i++) {
      acc += unzigzag(readVarint(raw, cur));
      dst[i] = acc;
    }
  };
  readDeltaChannel(qx);
  readDeltaChannel(qy);
  readDeltaChannel(qz);
  readDeltaChannel(qu);
  readDeltaChannel(qv);

  const j0Off = cur.p;
  const j1Off = j0Off + vc;
  const j2Off = j1Off + vc;
  const j3Off = j2Off + vc;
  const w0Off = j3Off + vc;
  const w1Off = w0Off + vc;
  const w2Off = w1Off + vc;
  cur.p = w2Off + vc;

  const idxCount = tc * 3;
  const indices = new Uint16Array(idxCount);
  let iAcc = 0;
  for (let i = 0; i < idxCount; i++) {
    iAcc += unzigzag(readVarint(raw, cur));
    indices[i] = iAcc;
  }

  const pos = new Float32Array(vc * 3);
  const uv = new Float32Array(vc * 2);
  const skinIndex = new Uint16Array(vc * 4);
  const skinWeight = new Float32Array(vc * 4);

  const [minX, minY, minZ] = asset.min;
  const [spX, spY, spZ] = asset.span;
  const invP = 1 / 2047;
  const invU = 1 / 1023;
  const invW = 1 / 255;

  // Quantized integer spatial key (exact safe integer < 2^53) for UV-seam-free smooth normal welding!
  const weldKeys = new Float64Array(vc);

  for (let i = 0; i < vc; i++) {
    const xi = qx[i];
    const yi = qy[i];
    const zi = qz[i];
    pos[i * 3] = minX + xi * invP * spX;
    pos[i * 3 + 1] = minY + yi * invP * spY;
    pos[i * 3 + 2] = minZ + zi * invP * spZ;
    weldKeys[i] = xi * 4194304 + yi * 2048 + zi;

    uv[i * 2] = qu[i] * invU;
    uv[i * 2 + 1] = qv[i] * invU;

    const rw0 = raw[w0Off + i];
    const rw1 = raw[w1Off + i];
    const rw2 = raw[w2Off + i];
    const rw3 = Math.max(0, 255 - rw0 - rw1 - rw2);
    skinIndex[i * 4] = raw[j0Off + i];
    skinIndex[i * 4 + 1] = raw[j1Off + i];
    skinIndex[i * 4 + 2] = raw[j2Off + i];
    skinIndex[i * 4 + 3] = raw[j3Off + i];
    skinWeight[i * 4] = rw0 * invW;
    skinWeight[i * 4 + 1] = rw1 * invW;
    skinWeight[i * 4 + 2] = rw2 * invW;
    skinWeight[i * 4 + 3] = rw3 * invW;
  }

  // Reconstruct welded area-weighted smooth normals so UV seams NEVER show shading creases!
  const weldMap = new Map<number, number>();
  const vertToWeld = new Int32Array(vc);
  let weldCount = 0;
  for (let i = 0; i < vc; i++) {
    const k = weldKeys[i];
    let wi = weldMap.get(k);
    if (wi === undefined) {
      wi = weldCount++;
      weldMap.set(k, wi);
    }
    vertToWeld[i] = wi;
  }

  const weldNrm = new Float32Array(weldCount * 3);
  for (let t = 0; t < idxCount; t += 3) {
    const a = indices[t];
    const b = indices[t + 1];
    const c = indices[t + 2];
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const abx = pos[b * 3] - ax, aby = pos[b * 3 + 1] - ay, abz = pos[b * 3 + 2] - az;
    const acx = pos[c * 3] - ax, acy = pos[c * 3 + 1] - ay, acz = pos[c * 3 + 2] - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const wa = vertToWeld[a] * 3;
    const wb = vertToWeld[b] * 3;
    const wc = vertToWeld[c] * 3;
    weldNrm[wa] += nx; weldNrm[wa + 1] += ny; weldNrm[wa + 2] += nz;
    weldNrm[wb] += nx; weldNrm[wb + 1] += ny; weldNrm[wb + 2] += nz;
    weldNrm[wc] += nx; weldNrm[wc + 1] += ny; weldNrm[wc + 2] += nz;
  }

  const normals = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) {
    const wi = vertToWeld[i] * 3;
    let nx = weldNrm[wi];
    let ny = weldNrm[wi + 1];
    let nz = weldNrm[wi + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-8) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

// The left eyelid crosses two tiny UV islands, one clipped by the atlas edge.
// Paint both strokes on the original face surface, before bone transforms, so
// they stay continuous through skinning and don't pick up fur from the mipmaps.
function applyShibaEyes(mat: THREE.MeshStandardMaterial) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '_shiba';
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    const varying = 'varying vec3 vShibaRest;\n';
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvShibaRest = position;');
    // Use the corrected coat for both diffuse light and the emissive bounce.
    shader.fragmentShader = varying + shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      vec4 coat = texture2D(map, vMapUv);
      vec2 p = vec2(abs(abs(vShibaRest.x) - .091), vShibaRest.y - .6525);
      float aa = clamp(.40 * length(fwidth(vShibaRest.xy)), .00025, .006);
      if (vShibaRest.z > .14 && p.x < .056 && abs(p.y) < .058) {
        // Distance to the crescent centreline, with round, slightly tapered ends.
        vec2 tip = vec2(.0325, .0142);
        float d = p.x * tip.y > p.y * tip.x
          ? length(p - tip) : abs(length(p) - .03547);
        float width = .00745 - .00120 * smoothstep(.014, .036, p.x);
        float ink = 1. - smoothstep(width - aa, width + aa, d);
        // Match the linear albedo on either side of the original baked strokes.
        vec3 fur = mix(vec3(.69, .32, .08), vec3(.70, .263, .055), smoothstep(0., .05, p.y));
        fur.g -= .03 * smoothstep(.105, .143, abs(vShibaRest.x));
        vec3 cocoa = mix(vec3(.024, .008, .005), vec3(.065, .028, .015), smoothstep(.008, .042, p.y));
        float seam = min(d, length(vec2(.6 * p.x, p.y - .021)));
        coat.rgb = mix(fur, coat.rgb, smoothstep(.010, .021, seam));
        coat.rgb = mix(coat.rgb, cocoa, ink);
      }
      diffuseColor *= coat;`
    ).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= coat.rgb;');
  };
}

function getSharedAnimalMaterial(id: AnimalModelId): THREE.MeshStandardMaterial {
  let mat = matCache.get(id);
  if (mat) return mat;

  const asset = ANIMAL_MODELS[id];
  const tex = new THREE.Texture();
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      // Runtime anti-mud albedo purifier (0 KB bundle overhead): lifts Hunyuan3D's baked dark crevices
      // and neutralizes dull grey-green casts (especially white fur on Bunny/Puppy/Cat) into spotless ACNH plush!
      try {
        const w = img.naturalWidth || img.width || 384;
        const h = img.naturalHeight || img.height || 384;
        const cv = makeCanvas(w, h);
        const ctx = cv.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const idata = ctx.getImageData(0, 0, w, h);
          const d = idata.data;
          const isWhiteFur = id === 'bunny' || id === 'puppy' || id === 'cat';
          for (let i = 0; i < d.length; i += 4) {
            let r = d[i] / 255;
            let g = d[i + 1] / 255;
            let b = d[i + 2] / 255;
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            // Preserve crisp dark eyes/mouth/nose & rich warm fur tones while cleaning dull grey-green casts!
            if (lum > 0.18) {
              const mask = Math.min(1, (lum - 0.18) / 0.26);
              const rLift = Math.pow(r, 0.92) * 1.035;
              const gLift = Math.pow(g, 0.93) * 1.025;
              const bLift = Math.pow(b, 0.92) * 1.025;
              r = r + (rLift - r) * mask;
              g = g + (gLift - g) * mask;
              b = b + (bLift - b) * mask;
              // Neutralize greenish-grey cast on Bunny's & Puppy's low-saturation cream-white fur
              if (isWhiteFur) {
                const mx = Math.max(r, g, b);
                const mn = Math.min(r, g, b);
                const sat = mx > 0.001 ? (mx - mn) / mx : 0;
                if (sat < 0.18 && lum > 0.52) {
                  const wClean = (1 - sat / 0.18) * mask;
                  const targetW = Math.min(0.975, Math.max(r, g, b) * 1.06);
                  r = r + (targetW * 1.00 - r) * wClean * 0.65;
                  g = g + (targetW * 0.992 - g) * wClean * 0.65;
                  b = b + (targetW * 0.976 - b) * wClean * 0.65;
                }
              }
              // Gentle clean chroma vibrancy so caramel bear, tangerine fox & striped shirts stay rich & crisp!
              const l2 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
              const satMul = 1.0 + 0.10 * mask;
              r = l2 + (r - l2) * satMul;
              g = l2 + (g - l2) * satMul;
              b = l2 + (b - l2) * satMul;
              if (id === 'crab') {
                // Recover coral shell colour from the baked brown shading, leaving the bib and eyes alone.
                const shell = THREE.MathUtils.smoothstep(r - g, 0.14, 0.34) * mask;
                r += (1 - r) * 0.62 * shell;
                g *= 1 - 0.18 * shell;
                b *= 1 - 0.07 * shell;
              }
            }
            d[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
            d[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
            d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
          }
          ctx.putImageData(idata, 0, 0);
          tex.image = cv;
          tex.needsUpdate = true;
          return;
        }
      } catch {
        // Fallback to raw image if offscreen 2D readback is unavailable
      }
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = asset.tex;
  }

  // Spotless sunlit ACNH matte-plush clay shading with balanced self-bounce so chibi faces & chests
  // look rich, crisp, warm, and huggable under every weather mood (ZERO mud, ZERO milky washout!).
  mat = makeAcnhMat(
    {
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xfffaf4),
      emissiveIntensity: id === 'crab' ? 0.10 : 0.085,
      roughness: id === 'crab' ? 0.29 : 0.70,
      metalness: 0.0,
      envMapIntensity: id === 'crab' ? 0.28 : 0.36,
    },
    0.08,
    id === 'crab' ? 0.01 : 0.06,
  );
  if (id === 'shiba') applyShibaEyes(mat);
  if (id === 'crab') {
    // The beach sun backlights the crab. Bounce a fraction of its weather-blended
    // light onto the face and claws without relighting the entire beach.
    const compile = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '_shell';
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        /* glsl */ `#include <lights_fragment_begin>
        #if NUM_DIR_LIGHTS > 0
          IncidentLight bounce;
          bounce.visible = true;
          bounce.direction = normalize(vec3(-0.68, 0.42, 0.9));
          bounce.color = directionalLights[0].color * vec3(0.73, 0.68, 0.60);
          RE_Direct(bounce, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        #endif`,
      );
    };
  }
  matCache.set(id, mat);
  return mat;
}

function getSharedAnimalGeometry(id: AnimalModelId): THREE.BufferGeometry {
  let geo = geoCache.get(id);
  if (!geo) {
    geo = decodePackedAnimalGeometry(ANIMAL_MODELS[id]);
    geoCache.set(id, geo);
  }
  return geo;
}

const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const tmpWorldQ = new THREE.Quaternion();
const tmpConjQ = new THREE.Quaternion();

/** Bind-pose mesh for small portraits. Geometry and material belong to the actor cache. */
export function guestPortrait(id: GuestAnimalId) {
  return new THREE.Mesh(getSharedAnimalGeometry(id), getSharedAnimalMaterial(id));
}

/** Instantiates a fresh independently-animatable THREE.SkinnedMesh + Bone hierarchy for an animal. */
export function createRiggedAnimal(id: AnimalModelId): RiggedAnimalInstance {
  const asset = ANIMAL_MODELS[id];
  const geo = getSharedAnimalGeometry(id);
  const mat = getSharedAnimalMaterial(id);

  const root = new THREE.Group();
  root.name = `animal_${id}`;

  const boneList: THREE.Bone[] = [];
  for (let i = 0; i < asset.bones.length; i++) {
    const bd = asset.bones[i];
    const b = new THREE.Bone();
    b.name = bd.n;
    b.position.set(bd.t[0], bd.t[1], bd.t[2]);
    b.quaternion.set(bd.r[0], bd.r[1], bd.r[2], bd.r[3]);
    boneList.push(b);
  }

  for (let i = 0; i < asset.bones.length; i++) {
    const pIdx = asset.bones[i].p;
    if (pIdx >= 0 && pIdx < boneList.length) {
      boneList[pIdx].add(boneList[i]);
    } else {
      root.add(boneList[i]);
    }
  }

  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = true;
  // Keep the chin and folded arms grounded. The albedo bounce above protects the face.
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);

  // Bind skeleton at identity root transform so boneInverses & rest world quaternions match glTF 1:1!
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  skeleton.calculateInverses();
  mesh.bind(skeleton);

  const bones = new Map<string, BoneRigEntry>();
  for (let i = 0; i < boneList.length; i++) {
    const b = boneList[i];
    const wq = new THREE.Quaternion();
    b.getWorldQuaternion(wq);
    bones.set(b.name, {
      bone: b,
      restPos: b.position.clone(),
      restQuat: b.quaternion.clone(),
      worldRestQuat: wq,
      worldRestQuatInv: wq.clone().invert(),
    });
  }

  const resetPose = () => {
    for (const entry of bones.values()) {
      entry.bone.position.copy(entry.restPos);
      entry.bone.quaternion.copy(entry.restQuat);
      entry.bone.scale.set(1, 1, 1);
    }
  };

  const rotWorld = (name: string, rx: number, ry: number, rz: number) => {
    const entry = bones.get(name);
    if (!entry) return;
    tmpWorldQ.setFromEuler(tmpEuler.set(rx, ry, rz, 'XYZ'));
    tmpConjQ.copy(entry.worldRestQuatInv).multiply(tmpWorldQ).multiply(entry.worldRestQuat);
    entry.bone.quaternion.copy(entry.restQuat).multiply(tmpConjQ);
  };

  const offsetPos = (name: string, dx: number, dy: number, dz: number) => {
    const entry = bones.get(name);
    if (!entry) return;
    entry.bone.position.set(entry.restPos.x + dx, entry.restPos.y + dy, entry.restPos.z + dz);
  };

  const setBoneScale = (name: string, sx: number, sy: number, sz: number) => {
    const entry = bones.get(name);
    if (!entry) return;
    entry.bone.scale.set(sx, sy, sz);
  };

  return { id, root, mesh, skeleton, bones, resetPose, rotWorld, offsetPos, setBoneScale };
}

function getCrabContactShadowTex(): THREE.CanvasTexture {
  if (sharedCrabShadowTex) return sharedCrabShadowTex;
  const cv = makeCanvas(128, 128);
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0.0, 'rgba(132, 74, 42, 0.50)');
  g.addColorStop(0.45, 'rgba(156, 94, 56, 0.28)');
  g.addColorStop(0.80, 'rgba(176, 114, 72, 0.08)');
  g.addColorStop(1.0, 'rgba(176, 114, 72, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedCrabShadowTex = tex;
  return tex;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. BEACH CRAB ACTOR — Real 3D Sculpted Coral Crab Patrolling the Wet Shoreline
// ══════════════════════════════════════════════════════════════════════════════

export interface BeachSurfaceSampler {
  getShoreZ(x: number): number;
  getSandY(x: number, z: number): number;
}

export class BeachCrabActor {
  readonly root = new THREE.Group();
  readonly rig: RiggedAnimalInstance;
  private readonly shadowMesh: THREE.Mesh;
  private readonly footprints: THREE.Mesh[] = [];
  private readonly footprintMat: THREE.MeshBasicMaterial;

  private clock = 0;
  private mode: 'splash' | 'lobby' = 'lobby';

  // Stateful ACNH shoreline patrol (smooth scuttles + cheerful wave pauses!)
  private curX = 0.48;
  private startX = 0.48;
  private targetX = 0.48;
  private state: 'wave' | 'scuttle' = 'wave';
  private stateT = 0;
  private stateDur = 1.6;
  private patrolStep = 0;
  private velX = 0;
  private moveDir = 1;
  private stepPhase = 0;

  // Interactive tap-jump easter egg
  private jumpT = 1.0;

  constructor() {
    this.rig = createRiggedAnimal('crab');
    this.rig.root.scale.setScalar(0.34);
    this.root.add(this.rig.root);

    // Warm wet-sand contact shadow & coral reflection glow beneath the crab
    const shGeo = new THREE.PlaneGeometry(0.62, 0.42);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: getCrabContactShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    });
    this.shadowMesh = new THREE.Mesh(shGeo, shMat);
    this.shadowMesh.position.set(0.02, 0.005, 0.02);
    this.shadowMesh.renderOrder = 2;
    this.root.add(this.shadowMesh);

    // Subtle tiny trailing footprints in the wet sand behind the scuttling crab
    const fpGeo = new THREE.CircleGeometry(0.022, 8);
    fpGeo.rotateX(-Math.PI / 2);
    this.footprintMat = new THREE.MeshBasicMaterial({
      color: 0xb98a5e,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const fp = new THREE.Mesh(fpGeo, this.footprintMat);
      fp.position.set(-0.22 - i * 0.11, 0.004, (i % 2 === 0 ? 0.05 : -0.05));
      fp.scale.set(1.2, 1, 0.85);
      fp.renderOrder = 2;
      this.root.add(fp);
      this.footprints.push(fp);
    }
  }

  setMode(mode: 'splash' | 'lobby'): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.curX = mode === 'lobby' ? 0.48 : 0.08;
    this.startX = this.curX;
    this.targetX = this.curX;
    this.state = 'wave';
    this.stateT = 0;
    this.stateDur = 1.4;
  }

  /** Triggers an adorable startled vertical jump + double claw wave when tapped on the lobby beach! */
  poke(): void {
    this.jumpT = 0;
  }

  getWorldCenter(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.root.position).add(new THREE.Vector3(0, 0.16, 0));
  }

  update(dt: number, surface: BeachSurfaceSampler): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;

    // 1. Advance natural shoreline patrol state machine (Scuttle sideways <-> Pause & Wave claws!)
    const prevX = this.curX;
    this.stateT += cdt;
    if (this.state === 'wave') {
      if (this.stateT >= this.stateDur) {
        this.state = 'scuttle';
        this.stateT = 0;
        this.startX = this.curX;
        // Deterministic scenic waypoints strictly inside the open right wet-sand strip (100% inside 375px/390px viewports!)
        const lobbyWaypoints = [0.64, 0.28, 0.58, 0.34, 0.66, 0.26];
        const splashWaypoints = [0.42, -0.42, 0.22, -0.24, 0.46, -0.44];
        const pts = this.mode === 'lobby' ? lobbyWaypoints : splashWaypoints;
        this.targetX = pts[this.patrolStep % pts.length];
        this.patrolStep++;
        const dist = Math.abs(this.targetX - this.startX);
        this.stateDur = Math.max(1.5, dist * 4.8);
      }
    } else {
      const u = Math.min(1, this.stateT / Math.max(0.2, this.stateDur));
      // Smooth sine ease-in-out sideways crab scuttle
      const ease = 0.5 - 0.5 * Math.cos(u * Math.PI);
      this.curX = THREE.MathUtils.lerp(this.startX, this.targetX, ease);
      if (u >= 1) {
        this.curX = this.targetX;
        this.state = 'wave';
        this.stateT = 0;
        this.stateDur = 1.9 + (this.patrolStep % 3) * 0.45;
      }
    }

    this.velX = (this.curX - prevX) / cdt;
    if (Math.abs(this.velX) > 0.015) {
      this.moveDir = this.velX >= 0 ? 1 : -1;
    }
    const speedNorm = Math.min(1, Math.abs(this.velX) / 0.22);
    this.stepPhase += cdt * (3.0 + speedNorm * 13.5);

    // 2. Ground smoothly on the curving glossy wet-sand tide strip just below the lacy white surf
    const shoreZ = surface.getShoreZ(this.curX) + (this.mode === 'lobby' ? 0.60 : 0.52);
    const sandY = surface.getSandY(this.curX, shoreZ);
    this.root.position.set(this.curX, sandY + 0.004, shoreZ);
    // Slight adorable angle facing the camera/viewer while following the gentle beach curve
    const baseYaw = this.mode === 'lobby' ? -0.18 : 0.04;
    this.root.rotation.y = baseYaw + Math.sin(this.clock * 0.7) * 0.04 - this.velX * 0.22;

    // 3. Step optional tap-jump easter egg
    let jumpY = 0;
    let jumpSquash = 0;
    let jumpActive = 0;
    if (this.jumpT < 1) {
      this.jumpT = Math.min(1, this.jumpT + cdt / 0.78);
      jumpActive = Math.sin(this.jumpT * Math.PI);
      if (this.jumpT < 0.16) {
        // Anticipation crouch
        const u = this.jumpT / 0.16;
        jumpSquash = -Math.sin(u * Math.PI) * 0.18;
      } else if (this.jumpT < 0.72) {
        const u = (this.jumpT - 0.16) / 0.56;
        jumpY = Math.sin(u * Math.PI) * 0.34;
        jumpSquash = Math.sin(u * Math.PI) * 0.15;
      } else {
        const u = (this.jumpT - 0.72) / 0.28;
        jumpSquash = -Math.sin(u * Math.PI * 1.5) * Math.exp(-u * 2.5) * 0.18;
      }
    }

    // 4. Drive all 14 crab bones in verified glTF Y-up world space!
    const r = this.rig;
    r.resetPose();

    const breath = Math.sin(this.clock * 2.6);
    const scuttleBounce = Math.abs(Math.sin(this.stepPhase)) * 0.036 * speedNorm;
    const scuttleTiltZ = Math.sin(this.stepPhase) * 0.095 * speedNorm;
    const waveTiltZ = Math.sin(this.clock * 3.0) * 0.055 * (1 - speedNorm);

    r.offsetPos('Root', 0, scuttleBounce + jumpY, 0);
    const sx = 1 - jumpSquash * 0.62;
    const sy = 1 + jumpSquash;
    r.setBoneScale('Root', sx, sy, sx);

    r.rotWorld(
      'Body',
      breath * 0.035 - jumpActive * 0.12,
      Math.sin(this.clock * 1.6) * 0.06 * (1 - speedNorm),
      scuttleTiltZ + waveTiltZ,
    );

    // Expressive eye-stalk bounce & playful glances
    const eyeWob = Math.sin(this.clock * 4.2) * 0.06 + scuttleTiltZ * 0.8;
    r.rotWorld('Eye_L', -0.04 + breath * 0.04 - jumpActive * 0.10, 0, eyeWob + jumpActive * 0.14);
    r.rotWorld('Eye_R', -0.04 + breath * 0.04 - jumpActive * 0.10, 0, eyeWob - jumpActive * 0.14);

    // Big cheerful coral claws: alternating bob when walking, enthusiastic double wave when paused or jumping!
    const waveBoost = 1 - speedNorm * 0.55;
    const clawWaveL = Math.sin(this.clock * 4.4) * 0.24 * waveBoost + jumpActive * 0.55;
    const clawWaveR = Math.sin(this.clock * 4.4 + 1.25) * 0.22 * waveBoost + jumpActive * 0.55;
    // Remember glTF +Z sign proof: +rz lifts Left (+X) UP; -rz lifts Right (-X) UP!
    r.rotWorld('ClawArm_L', -0.08 - jumpActive * 0.14, 0.05, 0.14 + clawWaveL);
    r.rotWorld('Claw_L', 0, 0, 0.08 + Math.sin(this.clock * 6.2) * 0.16 * waveBoost + jumpActive * 0.22);
    r.rotWorld('ClawArm_R', -0.08 - jumpActive * 0.14, -0.05, -0.14 - clawWaveR);
    r.rotWorld('Claw_R', 0, 0, -0.08 - Math.sin(this.clock * 6.2 + 1.1) * 0.16 * waveBoost - jumpActive * 0.22);

    // Alternating 6-leg tripod crab scuttle!
    const legsL = ['Leg_L1', 'Leg_L2', 'Leg_L3'];
    const legsR = ['Leg_R1', 'Leg_R2', 'Leg_R3'];
    for (let i = 0; i < 3; i++) {
      const phL = this.stepPhase + (i === 1 ? Math.PI : 0);
      const phR = phL + Math.PI;
      const liftL = Math.max(0, Math.sin(phL)) * 0.34 * speedNorm;
      const strideL = Math.cos(phL) * 0.26 * speedNorm * this.moveDir;
      const liftR = Math.max(0, Math.sin(phR)) * 0.34 * speedNorm;
      const strideR = Math.cos(phR) * 0.26 * speedNorm * this.moveDir;

      // During tap-jump, tuck legs playfully downward
      r.rotWorld(legsL[i], 0, strideL, liftL - jumpActive * 0.28);
      r.rotWorld(legsR[i], 0, -strideR, -liftR + jumpActive * 0.28);
    }

    // 5. Update grounded contact shadow & trailing sand footprints
    const shScale = Math.max(0.55, 1 - jumpY * 0.9);
    this.shadowMesh.scale.set(shScale, 1, shScale);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.88 * shScale;

    this.footprintMat.opacity = 0.16 + speedNorm * 0.22;
    for (let i = 0; i < this.footprints.length; i++) {
      this.footprints[i].position.x = -this.moveDir * (0.24 + i * 0.11);
      this.footprints[i].position.y = 0.004;
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. CAFÉ GUEST ACTOR — Per-Level Half-Body Animal Peeking Behind the Bar Counter
// ══════════════════════════════════════════════════════════════════════════════

export type CafeGuestState = 'idle' | 'perk' | 'match' | 'combo' | 'win' | 'worry';

export class CafeGuestActor {
  readonly root = new THREE.Group();
  private readonly rigs = new Map<GuestAnimalId, RiggedAnimalInstance>();
  private activeId: GuestAnimalId = 'fox';
  private activeRig: RiggedAnimalInstance;

  private clock = 0;
  private state: CafeGuestState = 'idle';
  private stateT = 0;
  private stateDur = 0;
  private comboIntensity = 1;
  private worried = false;

  // Smooth gaze tracking toward dragged hand trays
  private lookTargetX = 0;
  private curLookX = 0;
  private lookWeight = 0;
  private curLookWeight = 0;

  // Subtle entrance pop-up from behind the bar counter when a new level begins!
  private enterT = 1;

  // Base counter placement (recomputed when board dimensions change)
  private basePos = new THREE.Vector3(0.08, -0.64, -3.6);
  private readonly baseScale = 1.88;
  private readonly perAnimalScale: Record<GuestAnimalId, number> = {
    fox: 1.05,
    cat: 1.04,
    puppy: 1.02,
    bunny: 1.09, // tall ears occupy upper 25% of unit height -> boost body scale so face & overalls match cast!
    bear: 1.00,
    red_panda: 1.08,
  };

  constructor() {
    this.activeRig = this.getOrCreateRig('fox');
    this.root.add(this.activeRig.root);
  }

  private getOrCreateRig(id: GuestAnimalId): RiggedAnimalInstance {
    let rig = this.rigs.get(id);
    if (!rig) {
      rig = createRiggedAnimal(id);
      rig.root.scale.setScalar(this.baseScale * (this.perAnimalScale[id] ?? 1.0));
      this.rigs.set(id, rig);
    }
    return rig;
  }

  getActiveId(): GuestAnimalId {
    return this.activeId;
  }

  getState(): CafeGuestState {
    return this.state;
  }

  /** Deterministically picks 1 of the 6 non-Shiba guest animals for the given level ID. */
  setGuestForLevel(levelId: number, animateEntrance = true): GuestAnimalId {
    const idx = (((levelId - 1) % CAFE_GUEST_IDS.length) + CAFE_GUEST_IDS.length) % CAFE_GUEST_IDS.length;
    const id = CAFE_GUEST_IDS[idx];
    this.setGuestById(id, animateEntrance);
    return id;
  }

  setGuestById(id: GuestAnimalId, animateEntrance = false): void {
    const changed = id !== this.activeId;
    if (changed) {
      this.root.remove(this.activeRig.root);
      this.activeId = id;
      this.activeRig = this.getOrCreateRig(id);
      this.root.add(this.activeRig.root);
    }
    this.state = 'idle';
    this.stateT = 0;
    this.stateDur = 0;
    this.worried = false;
    this.enterT = animateEntrance ? 0 : 1;
    this.applyPose(0.016, true);
  }

  /** Places the guest cleanly behind the wooden counter back edge, showing its upper half above the bar! */
  positionBehindCounter(boardW: number, boardD: number): void {
    const barBackZ = -boardD * 0.5 - 1.02;
    const leftPropX = -Math.min(1.60, boardW * 0.37 + 0.16);
    const jarRightEdge = leftPropX + 0.96 + 0.16;
    const ttX = Math.min(1.52, boardW * 0.36 + 0.14);
    const ttLeftEdge = ttX - 0.56;
    // Center naturally in the open beachfront window between back-left bakery props & back-right vinyl turntable!
    const centerX = THREE.MathUtils.clamp((jarRightEdge + ttLeftEdge) * 0.5 - 0.08, -0.22, 0.20);

    // True half-body counter peeking at hero ACNH villager scale: waist sits cleanly behind the wooden counter
    // lip while chest, outfit, shoulders, paws, big expressive head & ears frame proudly in the sea vista!
    const yOffsets: Record<GuestAnimalId, number> = {
      fox: -0.66,
      cat: -0.65,
      puppy: -0.63,
      bunny: -0.72,
      bear: -0.62,
      red_panda: -0.68,
    };

    this.basePos.set(centerX, yOffsets[this.activeId] ?? -0.64, barBackZ - 0.36);
    this.root.position.copy(this.basePos);
    this.root.rotation.set(0, -0.05, 0);
  }

  getWorldCenter(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.basePos.x, 0.56, this.basePos.z);
  }

  /** Gently turns the guest's gaze toward the player's dragged tray (`normX` in -1..+1, or null when idle). */
  setLookTarget(normX: number | null): void {
    if (normX === null) {
      this.lookWeight = 0;
    } else {
      this.lookTargetX = THREE.MathUtils.clamp(normX, -1, 1);
      this.lookWeight = 1;
    }
  }

  setWorried(isWorried: boolean): void {
    this.worried = isWorried;
  }

  /** Small eager perk-up when drinks/cakes transfer between plates. */
  triggerPerk(): void {
    if (this.state === 'win' || this.state === 'combo' || this.state === 'match') return;
    this.state = 'perk';
    this.stateT = 0;
    this.stateDur = 0.62;
  }

  /** Happy wave & hop when a 6-pack match completes or player taps the guest! */
  triggerMatch(): void {
    if (this.state === 'win') return;
    if (this.state === 'combo' && this.stateT < this.stateDur * 0.65) return;
    this.state = 'match';
    this.stateT = 0;
    this.stateDur = 1.45;
  }

  /** Ecstatic V-arm celebration jump on Combo x2 / x3, cooler open, or big tool clear! */
  triggerCombo(comboLevel = 2): void {
    if (this.state === 'win') return;
    this.state = 'combo';
    this.stateT = 0;
    this.stateDur = comboLevel >= 3 ? 2.15 : 1.80;
    this.comboIntensity = comboLevel >= 3 ? 1.2 : 1.0;
  }

  /** Continuous celebratory victory cheer dance on level clear! */
  triggerWin(): void {
    this.state = 'win';
    this.stateT = 0;
    this.stateDur = 999;
    this.worried = false;
  }

  readonly capture = __DEV__ ? {
    /** Deterministic QA snap to inspect any reaction pose cleanly in screenshots. */
    snapStateForQa: (st: CafeGuestState, progress = 0.35): void => {
      this.enterT = 1;
      this.worried = st === 'worry';
      this.state = st === 'worry' ? 'idle' : st;
      this.stateDur = st === 'combo' ? 1.8 : st === 'match' ? 1.45 : st === 'perk' ? 0.62 : 0;
      this.stateT = this.stateDur * progress;
      this.comboIntensity = 1.15;
      this.applyPose(0.016, true);
    },
  } : undefined;

  update(dt: number, musicPlaying: boolean): void {
    const cdt = Math.min(0.05, Math.max(0.001, dt));
    this.clock += cdt;

    if (this.enterT < 1) {
      this.enterT = Math.min(1, this.enterT + cdt / 0.52);
    }

    if (this.state !== 'idle' && this.state !== 'win') {
      this.stateT += cdt;
      if (this.stateT >= this.stateDur) {
        this.state = 'idle';
        this.stateT = 0;
        this.stateDur = 0;
      }
    }

    const lookAlpha = 1 - Math.exp(-8 * cdt);
    this.curLookX = THREE.MathUtils.lerp(this.curLookX, this.lookTargetX, lookAlpha);
    this.curLookWeight = THREE.MathUtils.lerp(this.curLookWeight, this.lookWeight, lookAlpha);

    this.applyPose(cdt, musicPlaying);
  }

  private applyPose(_dt: number, musicPlaying: boolean): void {
    const r = this.activeRig;
    r.resetPose();

    // Smooth pop-up entrance from behind the wooden counter
    let enterDropY = 0;
    if (this.enterT < 1) {
      const c3 = 2.7;
      const back = 1 + c3 * Math.pow(this.enterT - 1, 3) + 1.7 * Math.pow(this.enterT - 1, 2);
      enterDropY = (1 - back) * -0.68;
    }

    const t = this.clock;
    // Bossa Nova vinyl groove when turntable is spinning
    const groove = musicPlaying ? 1.0 : 0.32;
    const beat = Math.sin(t * 5.2);
    const halfBeat = Math.sin(t * 2.6);
    const breath = Math.sin(t * 2.2);

    let rootY = 0;
    let squash = 0;
    let spineRx = breath * 0.03 + (this.curLookWeight * 0.07);
    let spineRy = halfBeat * 0.055 * groove + this.curLookX * 0.10 * this.curLookWeight;
    let spineRz = halfBeat * 0.045 * groove;

    let headRx = -0.04 + Math.abs(beat) * 0.055 * groove;
    let headRy = halfBeat * 0.075 * groove + this.curLookX * 0.24 * this.curLookWeight;
    let headRz = halfBeat * 0.065 * groove;

    let earL_Rz = 0.04 + Math.abs(beat) * 0.085 * groove;
    let earR_Rz = -0.04 - Math.abs(beat) * 0.085 * groove;
    let earRx = beat * 0.03 * groove;

    // Gentle relaxed arms along the wooden bar edge (anatomically natural stubby chibi rest pose!)
    let armL_Rx = 0.12 + beat * 0.04 * groove;
    let armL_Ry = -0.08;
    let armL_Rz = 0.14 + Math.sin(t * 2.6 + 0.4) * 0.05 * groove;
    let foreL_Rz = 0.08;
    let armL_Lift = 0;
    let armR_Rx = 0.12 - beat * 0.04 * groove;
    let armR_Ry = 0.08;
    let armR_Rz = -0.14 - Math.sin(t * 2.6 + 0.4) * 0.05 * groove;
    let foreR_Rz = -0.08;
    let armR_Lift = 0;

    let tailRy = Math.sin(t * 4.4) * 0.22;

    if (this.worried && this.state === 'idle') {
      // Cute timid shiver & gentle paw tuck-in (zero chest-crushing inward twist!)
      const shiver = Math.sin(t * 12.5) * 0.035;
      spineRx = 0.05;
      spineRz = Math.sin(t * 3.6) * 0.045;
      headRx = 0.04;
      headRy = shiver * 1.5;
      headRz = 0.09 + Math.sin(t * 3.6) * 0.04;
      earL_Rz = -0.15;
      earR_Rz = 0.15;
      armL_Rx = 0.16;
      armL_Ry = -0.22;
      armL_Rz = 0.44;
      foreL_Rz = 0.20;
      armL_Lift = 0.008;
      armR_Rx = 0.16;
      armR_Ry = 0.22;
      armR_Rz = -0.44;
      foreR_Rz = -0.20;
      armR_Lift = 0.008;
    } else if (this.state === 'perk') {
      const u = Math.min(1, this.stateT / Math.max(0.01, this.stateDur));
      const env = Math.sin(u * Math.PI);
      const earLag = Math.sin(Math.max(0, u - 0.08) * Math.PI);
      rootY = env * 0.065;
      squash = Math.sin(u * Math.PI * 2) * 0.045 * (1 - u);
      headRx = -0.10 * env;
      earL_Rz += 0.16 * earLag;
      earR_Rz -= 0.16 * earLag;
      armL_Rz += 0.42 * env;
      foreL_Rz += 0.16 * env;
      armL_Lift = 0.010 * env;
      armR_Rz -= 0.42 * env;
      foreR_Rz -= 0.16 * env;
      armR_Lift = 0.010 * env;
      tailRy = Math.sin(t * 11.0) * 0.36;
    } else if (this.state === 'match') {
      // Joyful single-pack high wave with smooth anticipation, shoulder lift & forearm follow-through (zero armpit pinch!)
      const u = Math.min(1, this.stateT / Math.max(0.01, this.stateDur));
      const env = u < 0.16 ? THREE.MathUtils.smoothstep(u / 0.16, 0, 1) : u > 0.78 ? THREE.MathUtils.smoothstep((1 - u) / 0.22, 0, 1) : 1.0;
      const hop = Math.max(0, Math.sin(u * Math.PI * 2.0)) * (1 - u * 0.30);
      rootY = hop * 0.095;
      squash = Math.sin(u * Math.PI * 4.0) * Math.exp(-u * 2.2) * 0.065;
      const waveOsc = Math.sin(u * Math.PI * 4.5);
      const waveLag = Math.sin(u * Math.PI * 4.5 - 0.55);

      spineRx = -0.04 * env;
      spineRz = -0.075 * env + waveOsc * 0.03 * env;
      headRx = -0.07 * env;
      headRy = -0.07 * env;
      headRz = 0.13 * env + waveLag * 0.045 * env;
      earL_Rz = (0.18 + waveLag * 0.09) * env;
      earR_Rz = (-0.18 + waveLag * 0.07) * env;

      // Split arm elevation naturally across UpperArm (~54°) + ForeArm (~20°) + tiny shoulder lift -> crisp high wave, ZERO stripe folding!
      armL_Rx = THREE.MathUtils.lerp(armL_Rx, 0.10, env);
      armL_Ry = THREE.MathUtils.lerp(armL_Ry, -0.14, env);
      armL_Rz = THREE.MathUtils.lerp(armL_Rz, 0.90 + waveOsc * 0.16, env);
      foreL_Rz = THREE.MathUtils.lerp(foreL_Rz, 0.28 + waveLag * 0.20, env);
      armL_Lift = 0.022 * env;

      armR_Rx = THREE.MathUtils.lerp(armR_Rx, 0.12, env);
      armR_Ry = THREE.MathUtils.lerp(armR_Ry, 0.12, env);
      armR_Rz = THREE.MathUtils.lerp(armR_Rz, -0.34, env);
      foreR_Rz = THREE.MathUtils.lerp(foreR_Rz, -0.10, env);
      armR_Lift = 0.008 * env;
      tailRy = Math.sin(t * 12.0) * 0.42;
    } else if (this.state === 'combo' || this.state === 'win') {
      // Ecstatic ACNH V-Cheer Hop with natural 56° shoulder + 18° forearm split, shoulder lift & delayed ear bounce!
      const isWin = this.state === 'win';
      const u = isWin ? (t * 0.82) % 1.0 : Math.min(1, this.stateT / Math.max(0.01, this.stateDur));
      const env = isWin ? 1.0 : u < 0.14 ? THREE.MathUtils.smoothstep(u / 0.14, 0, 1) : u > 0.78 ? THREE.MathUtils.smoothstep((1 - u) / 0.22, 0, 1) : 1.0;
      const amp = isWin ? 1.0 : Math.min(1.12, this.comboIntensity);
      const hopPhase = isWin ? t * 6.8 : u * Math.PI * 3.0;
      const hop = Math.abs(Math.sin(hopPhase));
      const hopLag = Math.abs(Math.sin(hopPhase - 0.42));

      rootY = hop * 0.12 * amp * env;
      squash = Math.cos(hopPhase * 2.0) * 0.062 * env;
      const cheerPump = Math.sin(hopPhase * 1.5);
      const cheerLag = Math.sin(hopPhase * 1.5 - 0.45);

      spineRx = -0.07 * env + hop * 0.03 * env;
      spineRz = Math.sin(hopPhase * 0.5) * 0.075 * env;
      headRx = -0.10 * env - hopLag * 0.04 * env;
      headRy = Math.sin(hopPhase * 0.5) * 0.10 * env;
      headRz = Math.sin(hopPhase * 0.5) * 0.10 * env;
      earL_Rz = (0.18 + hopLag * 0.14) * env;
      earR_Rz = (-0.18 - hopLag * 0.14) * env;

      // Joyful open V celebration split smoothly across shoulder + forearm + subtle shoulder lift!
      armL_Rx = THREE.MathUtils.lerp(armL_Rx, 0.08, env);
      armL_Ry = THREE.MathUtils.lerp(armL_Ry, -0.16, env);
      armL_Rz = THREE.MathUtils.lerp(armL_Rz, 0.94 + cheerPump * 0.12, env);
      foreL_Rz = THREE.MathUtils.lerp(foreL_Rz, 0.24 + cheerLag * 0.12, env);
      armL_Lift = (0.024 + hop * 0.008) * env;

      armR_Rx = THREE.MathUtils.lerp(armR_Rx, 0.08, env);
      armR_Ry = THREE.MathUtils.lerp(armR_Ry, 0.16, env);
      armR_Rz = THREE.MathUtils.lerp(armR_Rz, -0.94 - cheerPump * 0.12, env);
      foreR_Rz = THREE.MathUtils.lerp(foreR_Rz, -0.24 - cheerLag * 0.12, env);
      armR_Lift = (0.024 + hop * 0.008) * env;
      tailRy = Math.sin(t * 14.0) * 0.48;
    }

    // Apply position & gentle volume-preserving squash-and-stretch on Root
    this.root.position.set(this.basePos.x, this.basePos.y + enterDropY, this.basePos.z);
    r.offsetPos('Root', 0, rootY / this.baseScale, 0);
    const sx = 1 - squash * 0.52;
    const sy = 1 + squash;
    r.setBoneScale('Root', sx, sy, sx);

    r.rotWorld('Pelvis', spineRx * 0.35, spineRy * 0.4, spineRz * 0.45);
    r.rotWorld('Spine', spineRx * 0.65, spineRy * 0.6, spineRz * 0.55);
    // Meet the elevated camera at rest, then look back down as the tray moves.
    const lift = (this.activeId === 'red_panda' ? 0.39 : 0.235) * (1 - 0.53 * this.curLookWeight);
    r.rotWorld('Head', headRx - lift, headRy, headRz);
    r.rotWorld('Ear_L', earRx, 0, earL_Rz);
    r.rotWorld('Ear_R', earRx, 0, earR_Rz);
    if (armL_Lift > 0.0005) r.offsetPos('UpperArm_L', 0, armL_Lift, 0);
    if (armR_Lift > 0.0005) r.offsetPos('UpperArm_R', 0, armR_Lift, 0);
    r.rotWorld('UpperArm_L', armL_Rx, armL_Ry, armL_Rz);
    r.rotWorld('ForeArm_L', 0, 0, foreL_Rz);
    r.rotWorld('UpperArm_R', armR_Rx, armR_Ry, armR_Rz);
    r.rotWorld('ForeArm_R', 0, 0, foreR_Rz);
    if (this.activeId === 'red_panda') {
      // Keep the curling tail clear of the face as the head turns toward a dessert.
      r.rotWorld('Tail', 0.04, tailRy * 0.42, 0.04 * halfBeat);
      r.rotWorld('TailCurl', 0.05 * beat, 0, 0.09 * Math.sin(t * 2.6 - 0.6));
      r.rotWorld('TailTip', 0, 0, 0.14 * Math.sin(t * 2.6 - 1.2) + tailRy * 0.21);
      // Squash the raised crescent eyes slightly on a grin.
      const open = this.worried ? 0.56 : 0.95 + 0.05 * beat;
      r.setBoneScale('Eye_L', 1, open, 1);
      r.setBoneScale('Eye_R', 1, open, 1);
    } else {
      r.rotWorld('Tail', 0.10, tailRy, 0);
    }
  }
}
