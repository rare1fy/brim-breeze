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
