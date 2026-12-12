// 《满杯海风》 (Brim & Breeze) Compact Static Hunyuan3D Vista Landmark Decoder & Material Cache
// Decodes our 11-bit quantized + RFC-1951 deflated Hunyuan3D-2 static landmarks (Lighthouse & Windmill)
// with welded UV-seam-free smooth normals and warm ACNH soft-clay emissive bounce (ZERO grey/dark shading!).

import * as THREE from 'three';
import {
  VISTA_LANDMARKS,
  type PackedStaticLandmark,
  type VistaLandmarkId,
} from '../../assets/vistaLandmarksData';
import { makeAcnhMat } from './acnhSculpt';
import { decodeBase64, inflateRaw } from './tinyInflate';

const geoCache = new Map<VistaLandmarkId, THREE.BufferGeometry>();
const matCache = new Map<VistaLandmarkId, THREE.MeshStandardMaterial>();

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

/** Decodes a compact packed static Hunyuan3D landmark with welded smooth normals across UV seams. */
export function decodePackedLandmarkGeometry(asset: PackedStaticLandmark): THREE.BufferGeometry {
  const vc = asset.vc;
  const tc = asset.tc;
  const raw = inflateRaw(decodeBase64(asset.geo), vc * 12 + tc * 6);
  const cur = { p: 0 };

  const qx = new Int32Array(vc);
  const qy = new Int32Array(vc);
  const qz = new Int32Array(vc);
  const qu = new Int32Array(vc);
  const qv = new Int32Array(vc);

  const readDelta = (dst: Int32Array) => {
    let acc = 0;
    for (let i = 0; i < vc; i++) {
      acc += unzigzag(readVarint(raw, cur));
      dst[i] = acc;
    }
  };
  readDelta(qx);
  readDelta(qy);
  readDelta(qz);
  readDelta(qu);
  readDelta(qv);

  const idxCount = tc * 3;
  const indices = new Uint16Array(idxCount);
  let iAcc = 0;
  for (let i = 0; i < idxCount; i++) {
    iAcc += unzigzag(readVarint(raw, cur));
    indices[i] = iAcc;
  }

  const pos = new Float32Array(vc * 3);
  const uv = new Float32Array(vc * 2);
  const weldKeys = new Float64Array(vc);
  const [minX, minY, minZ] = asset.min;
  const [spX, spY, spZ] = asset.span;
  const invP = 1 / 2047;
  const invU = 1 / 1023;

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
  }

  // Area-weighted smooth normal welding across UV seams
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
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

function getSharedLandmarkMaterial(id: VistaLandmarkId): THREE.MeshStandardMaterial {
  let mat = matCache.get(id);
  if (mat) return mat;

  const asset = VISTA_LANDMARKS[id];
  const tex = new THREE.Texture();
  // Trimesh UV uses OpenGL bottom-left origin (v=1 at top) -> flipY=true matches PIL top-down WebP 1:1!
  tex.flipY = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;

  const dataUri = `data:image/webp;base64,${asset.tex}`;
  if (typeof wx !== 'undefined' && typeof wx.createImage === 'function') {
    const img = wx.createImage();
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = dataUri;
  } else if (typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = dataUri;
  }

  // Bright warm sunlit ACNH clay bounce so Hunyuan3D landmarks NEVER read muddy or grey against the bright ocean!
  mat = makeAcnhMat(
    {
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xfff6ec),
      emissiveIntensity: 0.30,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.42,
    },
    0.10,
    0.08,
  );
  matCache.set(id, mat);
  return mat;
}

export interface SpinningWindmillRig {
  root: THREE.Group;
  rotor: THREE.Group;
}

/** Instantiates a ready-to-place Three.js mesh of our Hunyuan3D coral lighthouse or turquoise windmill (base at y=0, h=1). */
export function createVistaLandmarkMesh(id: VistaLandmarkId): THREE.Mesh {
  let geo = geoCache.get(id);
  if (!geo) {
    geo = decodePackedLandmarkGeometry(VISTA_LANDMARKS[id]);
    geoCache.set(id, geo);
  }
  const mat = getSharedLandmarkMaterial(id);
  return new THREE.Mesh(geo, mat);
}

/**
 * Surgically splits our Hunyuan3D Turquoise-Dome Windmill into:
 *  1) Static cottage tower + grass mound + arched doorway & window
 *  2) Independently spinning 4-blade turquoise lattice rotor centered on its exact wooden hub
 *     (isolated via welded connected-component analysis on the front blade plane — ZERO extra bundle KB!).
 */
export function createSpinningWindmillRig(): SpinningWindmillRig {
  const fullGeo = decodePackedLandmarkGeometry(VISTA_LANDMARKS.windmill);
  const mat = getSharedLandmarkMaterial('windmill');

  const posAttr = fullGeo.attributes.position as THREE.BufferAttribute;
  const nrmAttr = fullGeo.attributes.normal as THREE.BufferAttribute;
  const uvAttr = fullGeo.attributes.uv as THREE.BufferAttribute;
  const idxAttr = fullGeo.index!;
  const vc = posAttr.count;
  const tc = idxAttr.count / 3;

  // Weld vertices spatially so UV seams never split the 4-blade rotor component
  const weldMap = new Map<string, number>();
  const vertToWeld = new Int32Array(vc);
  let weldCount = 0;
  for (let i = 0; i < vc; i++) {
    const k = `${Math.round(posAttr.getX(i) * 1000)},${Math.round(posAttr.getY(i) * 1000)},${Math.round(posAttr.getZ(i) * 1000)}`;
    let wi = weldMap.get(k);
    if (wi === undefined) {
      wi = weldCount++;
      weldMap.set(k, wi);
    }
    vertToWeld[i] = wi;
  }

  // Candidate faces on the front rotor plane (z > 0.242 & y > 0.415)
  const candFaces: number[] = [];
  const v2f = new Map<number, number[]>();
  for (let f = 0; f < tc; f++) {
    const a = idxAttr.getX(f * 3);
    const b = idxAttr.getX(f * 3 + 1);
    const c = idxAttr.getX(f * 3 + 2);
    const cy = (posAttr.getY(a) + posAttr.getY(b) + posAttr.getY(c)) / 3;
    const cz = (posAttr.getZ(a) + posAttr.getZ(b) + posAttr.getZ(c)) / 3;
    if (cz > 0.242 && cy > 0.415) {
      candFaces.push(f);
      for (const vi of [a, b, c]) {
        const wi = vertToWeld[vi];
        let arr = v2f.get(wi);
        if (!arr) {
          arr = [];
          v2f.set(wi, arr);
        }
        arr.push(f);
      }
    }
  }

  // Largest connected component = 100% of the 4 turquoise blades + center hub (excludes front window frame!)
  const visited = new Uint8Array(tc);
  let bestComp: number[] = [];
  for (const seed of candFaces) {
    if (visited[seed]) continue;
    const comp: number[] = [];
    const queue: number[] = [seed];
    visited[seed] = 1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      comp.push(cur);
      const a = idxAttr.getX(cur * 3);
      const b = idxAttr.getX(cur * 3 + 1);
      const c = idxAttr.getX(cur * 3 + 2);
      for (const vi of [a, b, c]) {
        const nbs = v2f.get(vertToWeld[vi]);
        if (!nbs) continue;
        for (const nb of nbs) {
          if (!visited[nb]) {
            visited[nb] = 1;
            queue.push(nb);
          }
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }

  const isRotor = new Uint8Array(tc);
  for (const f of bestComp) isRotor[f] = 1;

  const towerIdx: number[] = [];
  const rotorIdx: number[] = [];
  let minRx = Infinity, maxRx = -Infinity;
  let minRy = Infinity, maxRy = -Infinity;
  let sumRz = 0, cntRz = 0;

  for (let f = 0; f < tc; f++) {
    const a = idxAttr.getX(f * 3);
    const b = idxAttr.getX(f * 3 + 1);
    const c = idxAttr.getX(f * 3 + 2);
    if (isRotor[f]) {
      rotorIdx.push(a, b, c);
      for (const vi of [a, b, c]) {
        const vx = posAttr.getX(vi);
        const vy = posAttr.getY(vi);
        const vz = posAttr.getZ(vi);
        if (vx < minRx) minRx = vx;
        if (vx > maxRx) maxRx = vx;
        if (vy < minRy) minRy = vy;
        if (vy > maxRy) maxRy = vy;
        sumRz += vz;
        cntRz++;
      }
    } else {
      towerIdx.push(a, b, c);
    }
  }

  const hubX = cntRz > 0 ? 0.5 * (minRx + maxRx) : 0;
  const hubY = cntRz > 0 ? 0.5 * (minRy + maxRy) : 0.692;
  const hubZ = cntRz > 0 ? sumRz / cntRz : 0.269;

  // Build tower geometry (static cottage)
  const towerGeo = new THREE.BufferGeometry();
  towerGeo.setAttribute('position', posAttr);
  towerGeo.setAttribute('normal', nrmAttr);
  towerGeo.setAttribute('uv', uvAttr);
  towerGeo.setIndex(towerIdx);
  towerGeo.computeBoundingSphere();

  // Build centered rotor geometry (pivots cleanly around local 0,0,0!)
  const rotorPos = new Float32Array(posAttr.array.length);
  for (let i = 0; i < vc; i++) {
    rotorPos[i * 3] = posAttr.getX(i) - hubX;
    rotorPos[i * 3 + 1] = posAttr.getY(i) - hubY;
    rotorPos[i * 3 + 2] = posAttr.getZ(i) - hubZ;
  }
  const rotorGeo = new THREE.BufferGeometry();
  rotorGeo.setAttribute('position', new THREE.BufferAttribute(rotorPos, 3));
  rotorGeo.setAttribute('normal', nrmAttr);
  rotorGeo.setAttribute('uv', uvAttr);
  rotorGeo.setIndex(rotorIdx);
  rotorGeo.computeBoundingSphere();

  const root = new THREE.Group();
  root.add(new THREE.Mesh(towerGeo, mat));

  // Warm wooden axle shaft & center cap bridging the cottage dome to the rotating hub cleanly
  const axleMat = makeAcnhMat({ color: 0xb67b4b, roughness: 0.72 }, 0.08, 0.06);
  const axleGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.11, 12);
  axleGeo.rotateX(Math.PI * 0.5);
  const axleMesh = new THREE.Mesh(axleGeo, axleMat);
  axleMesh.position.set(hubX, hubY, hubZ - 0.038);
  root.add(axleMesh);

  const rotor = new THREE.Group();
  rotor.position.set(hubX, hubY, hubZ + 0.008);
  rotor.add(new THREE.Mesh(rotorGeo, mat));

  // Cute decorative wooden hub cap button right at the rotor pivot center
  const capGeo = new THREE.SphereGeometry(0.042, 12, 10);
  capGeo.scale(1.0, 1.0, 0.55);
  const capMesh = new THREE.Mesh(capGeo, makeAcnhMat({ color: 0xdba062, roughness: 0.58 }, 0.10, 0.06));
  capMesh.position.set(0, 0, 0.022);
  rotor.add(capMesh);

  root.add(rotor);
  return { root, rotor };
}
