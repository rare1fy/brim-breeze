// Animal Crossing: New Horizons (动森) Procedural 3D Sculpting & Hand-Painted PBR Texture Library.
// Built specifically for 《满杯海风》 (Brim & Breeze) so EVERY 3D prop (both Lobby Beach Diorama and Gameplay Vista)
// has continuous organic sculpted geometry, generous tactile bevels, hand-painted ACNH PBR albedo + normalMap pairs,
// and baked curvature/cavity vertex AO — ZERO raw primitive boxes, cones, or untextured plastic spheres!

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas } from '../../platform/index';
import { enhanceSoftFoodPbr, heightCanvasToNormalTexture } from '../look/materials';

export interface PbrTexPair {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Verifies & fixes triangle winding on a closed/convex-ish mesh relative to an interior center (guarantees outward normals!). */
function ensureOutwardWinding(geo: THREE.BufferGeometry, cx = 0, cy = 0, cz = 0): void {
  const index = geo.index;
  const pos = geo.attributes.position;
  if (!index) return;
  const arr = index.array as Uint16Array | Uint32Array;
  let signedVol = 0;
  const ax = new THREE.Vector3();
  const bx = new THREE.Vector3();
  const cxv = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cr = new THREE.Vector3();
  for (let i = 0; i < arr.length; i += 3) {
    ax.fromBufferAttribute(pos, arr[i]);
    bx.fromBufferAttribute(pos, arr[i + 1]);
    cxv.fromBufferAttribute(pos, arr[i + 2]);
    ab.subVectors(bx, ax);
    ac.subVectors(cxv, ax);
    cr.crossVectors(ab, ac);
    const mx = (ax.x + bx.x + cxv.x) / 3 - cx;
    const my = (ax.y + bx.y + cxv.y) / 3 - cy;
    const mz = (ax.z + bx.z + cxv.z) / 3 - cz;
    signedVol += cr.x * mx + cr.y * my + cr.z * mz;
  }
  if (signedVol < 0) {
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
}

/** Clones a sculpted geometry and applies pos/rot/scale so multiple props can be batched into 1 draw call! */
export function placeSculptedGeo(
  src: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.BufferGeometry {
  const g = src.clone();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (rot) q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  m.compose(
    new THREE.Vector3(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0),
    q,
    new THREE.Vector3(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1),
  );
  g.applyMatrix4(m);
  return g;
}

/** Concatenates geometries that all share position, normal, uv, and optional color attributes (1 draw call!). */
export function mergeSculptedGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  const hasColor = geos.some((g) => Boolean(g.attributes.color));
  for (const src of geos) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const cnt = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    if (hasColor && !g.attributes.color) {
      const cnt = g.attributes.position.count;
      const white = new Float32Array(cnt * 3);
      white.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(white, 3));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(hasColor && k === 'color')) {
        g.deleteAttribute(k);
      }
    }
    normalized.push(g);
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('mergeSculptedGeos failed');
  return merged;
}

/** Creates an ACNH tactile clay-matte PBR material enhanced with Valve/ACNH soft sky shadow & gentle velvet rim! */
export function makeAcnhMat(
  params: THREE.MeshStandardMaterialParameters,
  rim = 0.08,
  skyShadow = 0.09,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    metalness: 0.0,
    envMapIntensity: 0.34,
    ...params,
  });
  enhanceSoftFoodPbr(mat, rim, skyShadow);
  return mat;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. HAND-PAINTED ANIMAL CROSSING PBR TEXTURES (Albedo + Matched NormalMaps)
// ══════════════════════════════════════════════════════════════════════════════

const texCache = new Map<string, PbrTexPair>();

function cachedPair(key: string, build: () => PbrTexPair): PbrTexPair {
  let p = texCache.get(key);
  if (!p) {
    p = build();
    texCache.set(key, p);
  }
  return p;
}

/** ACNH Sunlit Terracotta Cliff Wall: silky broad rounded clay pillows, gentle warm strata & soft grass-lip AO (ZERO harsh slats!). */
export function getAcnhCliffTextures(): PbrTexPair {
  return cachedPair('acnh_cliff', () => {
    const w = 512;
    const h = 256;
    const cM = makeCanvas(w, h);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(w, h);
    const hc = cH.getContext('2d')!;

    // Warm creamy-terracotta ACNH clay gradient (soft sunlit apricot middle, warm toasted base & grass shadow top)
    const bg = m.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0.0, '#c67d4a');
    bg.addColorStop(0.22, '#e8a268');
    bg.addColorStop(0.60, '#f3b77d');
    bg.addColorStop(0.88, '#e69f66');
    bg.addColorStop(1.0, '#d28c55');
    m.fillStyle = bg;
    m.fillRect(0, 0, w, h);

    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, w, h);

    const rnd = lcg(84721);
    // 8 broad, super-soft rounded clay pillows (toroidal smooth cosine shading — NEVER narrow fence slats!)
    const ribs = 8;
    const rw = w / ribs;
    for (let i = 0; i < ribs; i++) {
      const x0 = i * rw;
      const rg = m.createLinearGradient(x0, 0, x0 + rw, 0);
      rg.addColorStop(0.0, 'rgba(156, 88, 46, 0.14)');
      rg.addColorStop(0.24, 'rgba(255, 232, 196, 0.18)');
      rg.addColorStop(0.54, 'rgba(255, 218, 174, 0.08)');
      rg.addColorStop(0.82, 'rgba(176, 102, 56, 0.08)');
      rg.addColorStop(1.0, 'rgba(156, 88, 46, 0.14)');
      m.fillStyle = rg;
      m.fillRect(x0, 0, rw, h);

      const hg = hc.createLinearGradient(x0, 0, x0 + rw, 0);
      hg.addColorStop(0.0, '#626262');
      hg.addColorStop(0.25, '#bcbcbc');
      hg.addColorStop(0.50, '#d8d8d8');
      hg.addColorStop(0.75, '#bcbcbc');
      hg.addColorStop(1.0, '#626262');
      hc.fillStyle = hg;
      hc.fillRect(x0, 0, rw, h);
    }

    // Gentle hand-painted horizontal sandstone earth bands (soft low-contrast painterly feel)
    for (let b = 0; b < 4; b++) {
      const by = 54 + b * 48;
      m.strokeStyle = b % 2 === 0 ? 'rgba(164, 96, 52, 0.12)' : 'rgba(255, 238, 206, 0.16)';
      m.lineWidth = 8 + rnd() * 5;
      m.lineCap = 'round';
      m.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = by + Math.sin((x / w) * Math.PI * 4 + b * 1.4) * 5;
        if (x === 0) m.moveTo(x, y);
        else m.lineTo(x, y);
      }
      m.stroke();

      hc.strokeStyle = b % 2 === 0 ? 'rgba(98,98,98,0.28)' : 'rgba(172,172,172,0.24)';
      hc.lineWidth = 6;
      hc.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = by + Math.sin((x / w) * Math.PI * 4 + b * 1.4) * 5;
        if (x === 0) hc.moveTo(x, y);
        else hc.lineTo(x, y);
      }
      hc.stroke();
    }

    // Soft organic watercolor clay dabs
    for (let i = 0; i < 110; i++) {
      const px = rnd() * w;
      const py = 28 + rnd() * (h - 48);
      const pr = 5 + rnd() * 11;
      m.fillStyle = rnd() > 0.5 ? 'rgba(255, 236, 204, 0.11)' : 'rgba(156, 88, 46, 0.09)';
      m.beginPath();
      m.ellipse(px, py, pr * 1.5, pr * 0.78, (rnd() - 0.5) * 0.3, 0, Math.PI * 2);
      m.fill();
    }

    // Soft cozy warm-sienna ambient shadow tucked right beneath the plump grass cushion rim
    const lipShadow = m.createLinearGradient(0, 0, 0, 56);
    lipShadow.addColorStop(0.0, 'rgba(104, 58, 28, 0.44)');
    lipShadow.addColorStop(0.50, 'rgba(128, 76, 38, 0.16)');
    lipShadow.addColorStop(1.0, 'rgba(128, 76, 38, 0.0)');
    m.fillStyle = lipShadow;
    m.fillRect(0, 0, w, 56);

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 1.55);
    normalMap.wrapT = THREE.ClampToEdgeWrapping;
    return { map, normalMap };
  });
}

/** ACNH Lush Spring Meadow Clover & Grass-Tuft Turf Texture + NormalMap! */
export function getAcnhTurfTextures(): PbrTexPair {
  return cachedPair('acnh_turf', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    m.fillStyle = '#84d04e';
    m.fillRect(0, 0, size, size);
    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, size, size);

    const rnd = lcg(61937);
    // Soft dappled meadow sunlit patches (toroidal wrap)
    for (let i = 0; i < 28; i++) {
      const cx = rnd() * size;
      const cy = rnd() * size;
      const r = 18 + rnd() * 28;
      const light = rnd() > 0.45;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const px = cx + dx * size;
          const py = cy + dy * size;
          if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
          const g = m.createRadialGradient(px, py, 2, px, py, r);
          g.addColorStop(0, light ? 'rgba(176, 236, 98, 0.34)' : 'rgba(72, 152, 62, 0.24)');
          g.addColorStop(1, 'rgba(132, 208, 78, 0)');
          m.fillStyle = g;
          m.fillRect(px - r, py - r, r * 2, r * 2);
        }
      }
    }

    // Iconic ACNH geometric rounded grass-triangle & clover tufts!
    for (let i = 0; i < 90; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const sc = 4.5 + rnd() * 5.0;
      const bright = rnd() > 0.4;
      m.fillStyle = bright ? 'rgba(196, 244, 114, 0.56)' : 'rgba(66, 150, 58, 0.36)';
      hc.fillStyle = bright ? 'rgba(205,205,205,0.55)' : 'rgba(95,95,95,0.40)';
      for (const [ox, oy] of [
        [0, 0],
        [-sc * 0.72, sc * 0.35],
        [sc * 0.72, sc * 0.35],
      ]) {
        m.beginPath();
        m.arc(x + ox, y + oy, sc * 0.48, 0, Math.PI * 2);
        m.fill();
        hc.beginPath();
        hc.arc(x + ox, y + oy, sc * 0.48, 0, Math.PI * 2);
        hc.fill();
      }
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 2.2);
    return { map, normalMap };
  });
}

/** Upgraded ACNH Scalloped Overlapping Leaf-Cluster Canopy Texture + Matching 3D Bumpy NormalMap! */
export function getAcnhFoliageTextures(): PbrTexPair {
  return cachedPair('acnh_foliage', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    m.fillStyle = '#bcdba6';
    m.fillRect(0, 0, size, size);
    hc.fillStyle = '#404040';
    hc.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 8;
    const stepX = size / cols;
    const stepY = size / rows;
    const rnd = lcg(51423);

    for (let r = -1; r <= rows; r++) {
      for (let col = -1; col <= cols; col++) {
        const cx = (col + (r % 2 === 0 ? 0.0 : 0.5)) * stepX + (rnd() - 0.5) * 3;
        const cy = r * stepY + (rnd() - 0.5) * 3;
        const rad = stepX * (0.60 + rnd() * 0.14);

        // Deep leafy underside shadow crescent
        m.fillStyle = 'rgba(72, 128, 66, 0.48)';
        m.beginPath();
        m.arc(cx, cy + 4.5, rad * 0.96, 0, Math.PI * 2);
        m.fill();

        // Sunlit rounded leaf-cluster puff
        const g = m.createRadialGradient(cx - rad * 0.22, cy - rad * 0.25, 2, cx, cy, rad);
        g.addColorStop(0.0, '#f8ffeb');
        g.addColorStop(0.55, '#dff2cb');
        g.addColorStop(1.0, '#a8cf8e');
        m.fillStyle = g;
        m.beginPath();
        m.arc(cx, cy, rad * 0.90, 0, Math.PI * 2);
        m.fill();

        // Matching raised puff dome in height canvas for real 3D lighting on every leaf scallop!
        const hg = hc.createRadialGradient(cx - rad * 0.1, cy - rad * 0.1, 1, cx, cy, rad * 0.92);
        hg.addColorStop(0.0, '#ffffff');
        hg.addColorStop(0.65, '#bdbdbd');
        hg.addColorStop(1.0, '#464646');
        hc.fillStyle = hg;
        hc.beginPath();
        hc.arc(cx, cy, rad * 0.92, 0, Math.PI * 2);
        hc.fill();

        // Crisp curved highlight tick on top of each leaf cluster
        m.strokeStyle = 'rgba(255, 255, 236, 0.42)';
        m.lineWidth = 1.6;
        m.beginPath();
        m.arc(cx - rad * 0.14, cy - rad * 0.16, rad * 0.40, Math.PI * 1.12, Math.PI * 1.80);
        m.stroke();
      }
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1.8, 1.5);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 3.2);
    normalMap.repeat.set(1.8, 1.5);
    return { map, normalMap };
  });
}

/** Authentic Fibrous Ringed Coconut Palm Bark Texture + NormalMap! */
export function getPalmBarkTextures(): PbrTexPair {
  return cachedPair('palm_bark', () => {
    const w = 256;
    const h = 512;
    const cM = makeCanvas(w, h);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(w, h);
    const hc = cH.getContext('2d')!;

    m.fillStyle = '#cf9c6d';
    m.fillRect(0, 0, w, h);
    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, w, h);

    const rnd = lcg(31049);
    const rings = 10;
    const rh = h / rings;

    for (let i = 0; i < rings; i++) {
      const y0 = i * rh;
      // Each coconut palm ring swells from pale sun-bleached honey tan to a warm fibrous shadow groove!
      const rg = m.createLinearGradient(0, y0, 0, y0 + rh);
      rg.addColorStop(0.0, '#855331');
      rg.addColorStop(0.11, '#b87f51');
      rg.addColorStop(0.36, '#dfb080');
      rg.addColorStop(0.76, '#cfa072');
      rg.addColorStop(0.92, '#a46e43');
      rg.addColorStop(1.0, '#784828');
      m.fillStyle = rg;
      m.fillRect(0, y0, w, rh);

      const hg = hc.createLinearGradient(0, y0, 0, y0 + rh);
      hg.addColorStop(0.0, '#222222');
      hg.addColorStop(0.14, '#c4c4c4');
      hg.addColorStop(0.45, '#f2f2f2');
      hg.addColorStop(0.86, '#a0a0a0');
      hg.addColorStop(1.0, '#222222');
      hc.fillStyle = hg;
      hc.fillRect(0, y0, w, rh);

      // Irregular fibrous ring scar cracks
      m.strokeStyle = 'rgba(92, 54, 28, 0.45)';
      m.lineWidth = 2.0;
      m.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y0 + 2 + Math.sin((x / w) * Math.PI * 4 + i * 1.9) * 2.5;
        if (x === 0) m.moveTo(x, yy);
        else m.lineTo(x, yy);
      }
      m.stroke();
    }

    // Vertical coastal palm wood grain striations & sun-bleached silver-cream fiber flecks
    for (let i = 0; i < 140; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const len = 18 + rnd() * 44;
      const bright = rnd() > 0.48;
      m.strokeStyle = bright ? 'rgba(255, 232, 200, 0.22)' : 'rgba(104, 62, 34, 0.22)';
      m.lineWidth = 1.0 + rnd() * 1.8;
      m.beginPath();
      m.moveTo(x, y);
      m.lineTo(x + (rnd() - 0.5) * 4, y + len);
      m.stroke();

      hc.strokeStyle = bright ? 'rgba(210,210,210,0.28)' : 'rgba(60,60,60,0.32)';
      hc.lineWidth = 1.2;
      hc.beginPath();
      hc.moveTo(x, y);
      hc.lineTo(x, y + len);
      hc.stroke();
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 3.6);
    return { map, normalMap };
  });
}

/** Silky Backlit Tropical Palm Leaflet Texture (emerald base -> warm sunlit chartreuse tip + central midrib + veins)! */
export function getPalmLeafletTextures(): PbrTexPair {
  return cachedPair('palm_leaflet', () => {
    const w = 256;
    const h = 128;
    const cM = makeCanvas(w, h);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(w, h);
    const hc = cH.getContext('2d')!;

    // Rich sunlit botanical gradient along u (0 = stem base emerald -> 1 = sunlit translucent chartreuse-lime tip!)
    const lg = m.createLinearGradient(0, 0, w, 0);
    lg.addColorStop(0.0, '#36932e');
    lg.addColorStop(0.28, '#55b135');
    lg.addColorStop(0.65, '#86ce3d');
    lg.addColorStop(0.92, '#ade24e');
    lg.addColorStop(1.0, '#c0ec62');
    m.fillStyle = lg;
    m.fillRect(0, 0, w, h);

    // Subtle transverse shading from raised midrib (v = 0.5) toward cooler leaf blade margins
    const vg = m.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0.0, 'rgba(30, 86, 26, 0.26)');
    vg.addColorStop(0.35, 'rgba(255, 255, 190, 0.08)');
    vg.addColorStop(0.5, 'rgba(240, 255, 175, 0.34)');
    vg.addColorStop(0.65, 'rgba(255, 255, 190, 0.08)');
    vg.addColorStop(1.0, 'rgba(30, 86, 26, 0.26)');
    m.fillStyle = vg;
    m.fillRect(0, 0, w, h);

    // Height canvas: V-ridged central midrib + silky parallel veins
    const hvg = hc.createLinearGradient(0, 0, 0, h);
    hvg.addColorStop(0.0, '#585858');
    hvg.addColorStop(0.45, '#d0d0d0');
    hvg.addColorStop(0.5, '#ffffff');
    hvg.addColorStop(0.55, '#d0d0d0');
    hvg.addColorStop(1.0, '#585858');
    hc.fillStyle = hvg;
    hc.fillRect(0, 0, w, h);

    // Fine parallel botanical palm leaf veins running along the blade
    for (let y = 8; y < h - 6; y += 5) {
      if (Math.abs(y - h * 0.5) < 5) continue;
      m.strokeStyle = y % 10 === 0 ? 'rgba(235, 255, 165, 0.16)' : 'rgba(38, 102, 28, 0.14)';
      m.lineWidth = 1.2;
      m.beginPath();
      m.moveTo(0, y);
      m.lineTo(w, y);
      m.stroke();

      hc.strokeStyle = y % 10 === 0 ? 'rgba(215,215,215,0.22)' : 'rgba(85,85,85,0.22)';
      hc.lineWidth = 1.2;
      hc.beginPath();
      hc.moveTo(0, y);
      hc.lineTo(w, y);
      hc.stroke();
    }

    // Crisp luminous yellow-green central spine midrib
    m.fillStyle = 'rgba(222, 248, 134, 0.72)';
    m.fillRect(0, h * 0.5 - 3, w, 6);

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 2.4);
    normalMap.wrapS = THREE.ClampToEdgeWrapping;
    normalMap.wrapT = THREE.ClampToEdgeWrapping;
    return { map, normalMap };
  });
}

/** Sun-Bleached Coastal Driftwood Texture (silvery taupe-oatmeal + knot whorls + weathered cracks) + NormalMap! */
export function getDriftwoodTextures(): PbrTexPair {
  return cachedPair('driftwood', () => {
    const w = 512;
    const h = 256;
    const cM = makeCanvas(w, h);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(w, h);
    const hc = cH.getContext('2d')!;

    // Warm sun-bleached coastal driftwood oatmeal-taupe base (matches ref_3d_beach_lobby_v2!)
    m.fillStyle = '#c8b296';
    m.fillRect(0, 0, w, h);
    hc.fillStyle = '#888888';
    hc.fillRect(0, 0, w, h);

    const rnd = lcg(73109);
    const knots: Array<[number, number, number]> = [
      [w * 0.28, h * 0.36, 22],
      [w * 0.74, h * 0.64, 18],
    ];

    // Organic flowing coastal wood grain lines deflecting around knots
    for (let y = 2; y < h; y += 3) {
      const tone = Math.sin(y * 0.14) * 12 + Math.cos(y * 0.37) * 6;
      const isDark = y % 9 === 0;
      m.strokeStyle = isDark
        ? `rgba(116, 90, 64, ${0.26 + rnd() * 0.16})`
        : `rgba(${Math.min(255, Math.round(212 + tone))}, ${Math.min(255, Math.round(192 + tone * 0.9))}, ${Math.min(255, Math.round(166 + tone * 0.8))}, 0.55)`;
      m.lineWidth = isDark ? 1.8 : 2.8;
      hc.strokeStyle = isDark ? 'rgba(48,48,48,0.52)' : 'rgba(182,182,182,0.34)';
      hc.lineWidth = isDark ? 2.0 : 2.4;

      m.beginPath();
      hc.beginPath();
      for (let x = 0; x <= w; x += 12) {
        let dy = Math.sin(x * 0.018 + y * 0.05) * 3.5;
        for (const [kx, ky, kr] of knots) {
          const dx = x - kx;
          const dky = y - ky;
          const d2 = dx * dx + dky * dky;
          if (d2 < kr * kr * 7.5) {
            const inf = Math.exp(-d2 / (kr * kr * 2.1));
            dy += (dky >= 0 ? 1 : -1) * kr * 0.52 * inf;
          }
        }
        const yy = y + dy;
        if (x === 0) {
          m.moveTo(x, yy);
          hc.moveTo(x, yy);
        } else {
          m.lineTo(x, yy);
          hc.lineTo(x, yy);
        }
      }
      m.stroke();
      hc.stroke();
    }

    // Paint subtle weathered wood knots
    for (const [kx, ky, kr] of knots) {
      const kg = m.createRadialGradient(kx, ky, 2, kx, ky, kr);
      kg.addColorStop(0.0, 'rgba(92, 68, 46, 0.55)');
      kg.addColorStop(0.55, 'rgba(134, 106, 78, 0.28)');
      kg.addColorStop(1.0, 'rgba(134, 106, 78, 0.0)');
      m.fillStyle = kg;
      m.beginPath();
      m.ellipse(kx, ky, kr * 1.45, kr * 0.72, 0.08, 0, Math.PI * 2);
      m.fill();

      hc.fillStyle = 'rgba(42,42,42,0.52)';
      hc.beginPath();
      hc.ellipse(kx, ky, kr * 1.1, kr * 0.5, 0.08, 0, Math.PI * 2);
      hc.fill();
    }

    // Fine sun-bleached silvery weathering & longitudinal split cracks
    for (let i = 0; i < 18; i++) {
      const x0 = rnd() * w * 0.7;
      const y0 = 10 + rnd() * (h - 20);
      const len = 50 + rnd() * 140;
      const crack = i < 7;
      m.strokeStyle = crack ? 'rgba(78, 56, 38, 0.48)' : 'rgba(248, 240, 224, 0.30)';
      m.lineWidth = crack ? 1.6 : 3.2;
      m.beginPath();
      m.moveTo(x0, y0);
      m.quadraticCurveTo(x0 + len * 0.5, y0 + (rnd() - 0.5) * 8, x0 + len, y0 + (rnd() - 0.5) * 4);
      m.stroke();
      if (crack) {
        hc.strokeStyle = 'rgba(18,18,18,0.85)';
        hc.lineWidth = 2.2;
        hc.beginPath();
        hc.moveTo(x0, y0);
        hc.lineTo(x0 + len, y0);
        hc.stroke();
      }
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 3.8);
    return { map, normalMap };
  });
}

/** Pearlescent Rosy-Pink & Creamy-Ivory Fluted Scallop Shell Texture + Growth-Line NormalMap! */
export function getScallopTextures(): PbrTexPair {
  return cachedPair('scallop_shell', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    // v=0 (bottom/hinge) rosy coral-blush -> v=1 (top/outer scalloped rim) creamy sunlit ivory-pink!
    // Note canvas y=0 maps to uv.y=1 (outer rim), canvas y=size maps to uv.y=0 (hinge umbo)!
    const g = m.createLinearGradient(0, size, 0, 0);
    g.addColorStop(0.0, '#eb8a94');
    g.addColorStop(0.32, '#f7aeb2');
    g.addColorStop(0.68, '#fcd5cc');
    g.addColorStop(0.90, '#fff0e4');
    g.addColorStop(1.0, '#fff8f0');
    m.fillStyle = g;
    m.fillRect(0, 0, size, size);

    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, size, size);

    // 11 soft radial flute color & height bands matching the sculpted 3D shell ribs!
    const ribs = 11;
    const rw = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const x0 = i * rw;
      const rg = m.createLinearGradient(x0, 0, x0 + rw, 0);
      rg.addColorStop(0.0, 'rgba(208, 108, 122, 0.34)');
      rg.addColorStop(0.30, 'rgba(255, 246, 238, 0.30)');
      rg.addColorStop(0.50, 'rgba(255, 252, 248, 0.42)');
      rg.addColorStop(0.70, 'rgba(255, 246, 238, 0.30)');
      rg.addColorStop(1.0, 'rgba(208, 108, 122, 0.34)');
      m.fillStyle = rg;
      m.fillRect(x0, 0, rw, size);

      const hg = hc.createLinearGradient(x0, 0, x0 + rw, 0);
      hg.addColorStop(0.0, '#363636');
      hg.addColorStop(0.5, '#f2f2f2');
      hg.addColorStop(1.0, '#363636');
      hc.fillStyle = hg;
      hc.fillRect(x0, 0, rw, size);
    }

    // Delicate concentric calcareous shell growth rings
    for (let y = 14; y < size - 10; y += 16) {
      m.strokeStyle = y % 32 === 0 ? 'rgba(210, 120, 132, 0.20)' : 'rgba(255, 250, 242, 0.30)';
      m.lineWidth = 2.0;
      m.beginPath();
      m.moveTo(0, y);
      m.lineTo(size, y);
      m.stroke();

      hc.strokeStyle = 'rgba(195,195,195,0.34)';
      hc.lineWidth = 1.6;
      hc.beginPath();
      hc.moveTo(0, y);
      hc.lineTo(size, y);
      hc.stroke();
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;

    const normalMap = heightCanvasToNormalTexture(cH, 2.2);
    normalMap.wrapS = THREE.ClampToEdgeWrapping;
    normalMap.wrapT = THREE.ClampToEdgeWrapping;
    return { map, normalMap };
  });
}

/** Tactile Sandy-Cream Calcareous Sea-Star Dermal Texture + Bumpy Ossicle Bead NormalMap! */
export function getStarfishTextures(): PbrTexPair {
  return cachedPair('starfish', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    // Warm sunlit biscuit-cream center -> gently toasted sandy-apricot arm margins
    const g = m.createRadialGradient(size * 0.5, size * 0.5, 10, size * 0.5, size * 0.5, size * 0.52);
    g.addColorStop(0.0, '#fff2cf');
    g.addColorStop(0.55, '#f6d89c');
    g.addColorStop(1.0, '#dfb676');
    m.fillStyle = g;
    m.fillRect(0, 0, size, size);

    hc.fillStyle = '#707070';
    hc.fillRect(0, 0, size, size);

    const rnd = lcg(94511);
    // Fine sandy calcareous pores
    for (let i = 0; i < 650; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 1.0 + rnd() * 2.2;
      m.fillStyle = rnd() > 0.45 ? 'rgba(255, 250, 232, 0.48)' : 'rgba(182, 134, 72, 0.24)';
      m.beginPath();
      m.arc(x, y, r, 0, Math.PI * 2);
      m.fill();

      hc.fillStyle = rnd() > 0.4 ? 'rgba(215,215,215,0.45)' : 'rgba(65,65,65,0.35)';
      hc.beginPath();
      hc.arc(x, y, r * 1.1, 0, Math.PI * 2);
      hc.fill();
    }

    // 5 radiating rows of raised cream pearl ossicle nodules along the center of each sea-star arm!
    const cx = size * 0.5;
    const cy = size * 0.5;
    for (let arm = 0; arm < 5; arm++) {
      const a = (arm / 5) * Math.PI * 2;
      for (let k = 1; k <= 7; k++) {
        const t = k / 8.2;
        const dist = t * size * 0.44;
        const px = cx + Math.cos(a) * dist;
        const py = cy + Math.sin(a) * dist;
        const rad = (5.4 - t * 2.6);

        // Soft peach ring halo around each dorsal bead
        m.fillStyle = 'rgba(202, 152, 86, 0.36)';
        m.beginPath();
        m.arc(px, py, rad * 1.35, 0, Math.PI * 2);
        m.fill();

        m.fillStyle = '#fff9e6';
        m.beginPath();
        m.arc(px, py, rad, 0, Math.PI * 2);
        m.fill();

        const bh = hc.createRadialGradient(px, py, 0.5, px, py, rad * 1.2);
        bh.addColorStop(0.0, '#ffffff');
        bh.addColorStop(0.7, '#b4b4b4');
        bh.addColorStop(1.0, '#606060');
        hc.fillStyle = bh;
        hc.beginPath();
        hc.arc(px, py, rad * 1.2, 0, Math.PI * 2);
        hc.fill();
      }
    }

    const map = new THREE.CanvasTexture(cM);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const normalMap = heightCanvasToNormalTexture(cH, 3.0);
    return { map, normalMap };
  });
}

/** Adorable ACNH Sculpted Coral-Orange Crab Carapace Texture (warm tangerine gradient + coastal freckles)! */
export function getCrabCarapaceTextures(): PbrTexPair {
  return cachedPair('crab_carapace', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    // Warm sunlit apricot-coral dorsal crown fading to rich vermilion-coral rim!
    const g = m.createRadialGradient(size * 0.5, size * 0.44, 16, size * 0.5, size * 0.5, size * 0.56);
    g.addColorStop(0.0, '#ff9868');
    g.addColorStop(0.42, '#f9734c');
    g.addColorStop(0.82, '#e65836');
    g.addColorStop(1.0, '#cf4528');
    m.fillStyle = g;
    m.fillRect(0, 0, size, size);

    hc.fillStyle = '#808080';
    hc.fillRect(0, 0, size, size);

    // Subtle organic peach dorsal freckles & delicate micro-chitin texture
    const rnd = lcg(28173);
    for (let i = 0; i < 95; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 24 + rnd() * 90;
      const x = size * 0.5 + Math.cos(ang) * dist;
      const y = size * 0.46 + Math.sin(ang) * dist * 0.85;
      const r = 1.6 + rnd() * 3.4;
      m.fillStyle = rnd() > 0.45 ? 'rgba(255, 206, 164, 0.24)' : 'rgba(182, 54, 28, 0.16)';
      m.beginPath();
      m.arc(x, y, r, 0, Math.PI * 2);
      m.fill();
      hc.fillStyle = 'rgba(154,154,154,0.28)';
      hc.beginPath();
      hc.arc(x, y, r, 0, Math.PI * 2);
      hc.fill();
    }

    const map = new THREE.CanvasTexture(cM);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const normalMap = heightCanvasToNormalTexture(cH, 1.4);
    return { map, normalMap };
  });
}

/** Frothy Micro-Bubble Beer Foam Head Texture + Bubbly NormalMap! */
export function getBeerFoamTextures(): PbrTexPair {
  return cachedPair('beer_foam', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    // Bottom golden-amber wet foam lacing -> snowy dense lager head top!
    const g = m.createLinearGradient(0, size, 0, 0);
    g.addColorStop(0.0, '#ffdc86');
    g.addColorStop(0.24, '#fff2cf');
    g.addColorStop(0.55, '#fffcf2');
    g.addColorStop(1.0, '#ffffff');
    m.fillStyle = g;
    m.fillRect(0, 0, size, size);

    hc.fillStyle = '#7a7a7a';
    hc.fillRect(0, 0, size, size);

    const rnd = lcg(60417);
    for (let i = 0; i < 480; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 1.8 + Math.pow(rnd(), 2.2) * 7.5;
      // Warm shaded bubble rim + bright snowy bubble dome
      m.fillStyle = 'rgba(222, 194, 148, 0.34)';
      m.beginPath();
      m.arc(x, y + 0.8, r * 1.08, 0, Math.PI * 2);
      m.fill();

      m.fillStyle = 'rgba(255, 255, 250, 0.85)';
      m.beginPath();
      m.arc(x - r * 0.14, y - r * 0.14, r * 0.86, 0, Math.PI * 2);
      m.fill();

      const bg = hc.createRadialGradient(x, y, 0.5, x, y, r);
      bg.addColorStop(0.0, '#ffffff');
      bg.addColorStop(0.7, '#b0b0b0');
      bg.addColorStop(1.0, '#444444');
      hc.fillStyle = bg;
      hc.beginPath();
      hc.arc(x, y, r, 0, Math.PI * 2);
      hc.fill();
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = heightCanvasToNormalTexture(cH, 2.8);
    normalMap.wrapT = THREE.ClampToEdgeWrapping;
    return { map, normalMap };
  });
}

/** Juicy Translucent Citrus Lime Pulp Texture (radial shimmering juice vesicles + pith segments) + NormalMap! */
export function getLimePulpTextures(): PbrTexPair {
  return cachedPair('lime_pulp', () => {
    const size = 256;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Outer green peel rim -> creamy-white citrus pith -> translucent juicy lime-chartreuse segments
    m.fillStyle = '#3b9b24';
    m.fillRect(0, 0, size, size);
    m.fillStyle = '#eef8cf';
    m.beginPath();
    m.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
    m.fill();

    hc.fillStyle = '#707070';
    hc.fillRect(0, 0, size, size);

    const rnd = lcg(82311);
    const segs = 9;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.06;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.06;
      const aMid = (a0 + a1) * 0.5;

      const sg = m.createRadialGradient(cx, cy, 8, cx, cy, size * 0.40);
      sg.addColorStop(0.0, '#ccf56e');
      sg.addColorStop(0.55, '#92dc3a');
      sg.addColorStop(1.0, '#62b926');
      m.fillStyle = sg;
      m.beginPath();
      m.moveTo(cx + Math.cos(aMid) * 9, cy + Math.sin(aMid) * 9);
      m.arc(cx, cy, size * 0.40, a0, a1);
      m.closePath();
      m.fill();

      // Hundreds of individual glistening teardrop citrus juice vesicles inside each wedge!
      for (let v = 0; v < 28; v++) {
        const ang = a0 + 0.04 + rnd() * (a1 - a0 - 0.08);
        const rad = 18 + rnd() * (size * 0.36 - 20);
        const vx = cx + Math.cos(ang) * rad;
        const vy = cy + Math.sin(ang) * rad;
        m.save();
        m.translate(vx, vy);
        m.rotate(ang);
        m.fillStyle = rnd() > 0.45 ? 'rgba(226, 255, 146, 0.58)' : 'rgba(66, 152, 26, 0.30)';
        m.beginPath();
        m.ellipse(0, 0, 7 + rnd() * 6, 2.2 + rnd() * 1.4, 0, 0, Math.PI * 2);
        m.fill();

        hc.save();
        hc.translate(vx, vy);
        hc.rotate(ang);
        hc.fillStyle = 'rgba(225,225,225,0.55)';
        hc.beginPath();
        hc.ellipse(0, 0, 7, 2.4, 0, 0, Math.PI * 2);
        hc.fill();
        hc.restore();
        m.restore();
      }
    }

    // Creamy crisp central pith star
    m.fillStyle = '#f6fce2';
    m.beginPath();
    m.arc(cx, cy, 11, 0, Math.PI * 2);
    m.fill();

    const map = new THREE.CanvasTexture(cM);
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = heightCanvasToNormalTexture(cH, 2.6);
    return { map, normalMap };
  });
}

/** Dimpled Citrus Lime Peel Texture + Oil-Gland Pore NormalMap! */
export function getLimePeelTextures(): PbrTexPair {
  return cachedPair('lime_peel', () => {
    const size = 128;
    const cM = makeCanvas(size, size);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(size, size);
    const hc = cH.getContext('2d')!;

    const g = m.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0.0, '#4bb328');
    g.addColorStop(0.5, '#3b9a22');
    g.addColorStop(1.0, '#5bc432');
    m.fillStyle = g;
    m.fillRect(0, 0, size, size);
    hc.fillStyle = '#909090';
    hc.fillRect(0, 0, size, size);

    const rnd = lcg(55917);
    for (let i = 0; i < 360; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 1.0 + rnd() * 1.4;
      m.fillStyle = rnd() > 0.5 ? 'rgba(34, 102, 18, 0.35)' : 'rgba(138, 224, 68, 0.32)';
      m.beginPath();
      m.arc(x, y, r, 0, Math.PI * 2);
      m.fill();
      hc.fillStyle = 'rgba(42,42,42,0.55)';
      hc.beginPath();
      hc.arc(x, y, r, 0, Math.PI * 2);
      hc.fill();
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = heightCanvasToNormalTexture(cH, 2.8);
    return { map, normalMap };
  });
}

/** Natural Braided Beach Hemp Rope Texture + NormalMap (for gameplay beach ice coolers)! */
export function getHempRopeTextures(): PbrTexPair {
  return cachedPair('hemp_rope', () => {
    const w = 128;
    const h = 128;
    const cM = makeCanvas(w, h);
    const m = cM.getContext('2d')!;
    const cH = makeCanvas(w, h);
    const hc = cH.getContext('2d')!;

    m.fillStyle = '#ebd3a6';
    m.fillRect(0, 0, w, h);
    hc.fillStyle = '#787878';
    hc.fillRect(0, 0, w, h);

    // Sunlit warm cream-wheat diagonal woven strap fibers (seamless tiling, zero dark mud!)
    const step = 16;
    for (let i = -h; i < w + h; i += step) {
      m.strokeStyle = '#fff6e0';
      m.lineWidth = 7;
      m.beginPath();
      m.moveTo(i, 0);
      m.lineTo(i + h, h);
      m.stroke();

      m.strokeStyle = '#caa572';
      m.lineWidth = 2.6;
      m.beginPath();
      m.moveTo(i + 7, 0);
      m.lineTo(i + h + 7, h);
      m.stroke();

      hc.strokeStyle = '#dcdcdc';
      hc.lineWidth = 7;
      hc.beginPath();
      hc.moveTo(i, 0);
      hc.lineTo(i + h, h);
      hc.stroke();

      hc.strokeStyle = '#4a4a4a';
      hc.lineWidth = 2.6;
      hc.beginPath();
      hc.moveTo(i + 7, 0);
      hc.lineTo(i + h + 7, h);
      hc.stroke();
    }

    const map = new THREE.CanvasTexture(cM);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 1);
    map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = heightCanvasToNormalTexture(cH, 1.8);
    normalMap.repeat.set(3, 1);
    return { map, normalMap };
  });
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. CONTINUOUS PARAMETRIC SCULPTED 3D BUFFERGEOMETRY BUILDERS
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Builds a single continuous watertight weathered driftwood plank with softly rounded chamfered edges,
 * organic live-edge width modulation, chipped tapered ends, wood-grain surface sculpting & baked underside AO!
 */
export function buildSculptedDriftwoodPlankGeo(
  length: number,
  width: number,
  thickness: number,
  seed = 1,
): THREE.BufferGeometry {
  const lenSegs = 26;
  const ringSegs = 20;
  const rings = lenSegs + 3; // front cap apex, lenSegs+1 body rings, back cap apex
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const indices: number[] = [];

  const s1 = seed * 1.73;
  const s2 = seed * 3.19;

  // Rounded superellipse profile (zero razor-sharp box edges!)
  const superCos = (a: number, p: number) => Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), p);
  const superSin = (a: number, p: number) => Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), p);

  for (let i = 0; i < rings; i++) {
    const isStartCap = i === 0;
    const isEndCap = i === rings - 1;
    const u = isStartCap ? 0 : isEndCap ? 1 : (i - 1) / lenSegs;

    // Smooth organic weathered end bevel taper + subtle split-wood slant!
    const endDist = Math.min(u, 1 - u);
    const bevelProfile = isStartCap || isEndCap ? 0.004 : Math.min(1.0, Math.pow(Math.max(0.25, endDist / 0.053), 0.22));
    const endSlant = (u - 0.5) * 0.024 * Math.sin(s1);

    // Organic live-edge width & bow curvature
    const wMod = 1.0 + Math.sin(u * Math.PI * 2.4 + s1) * 0.055 + Math.cos(u * Math.PI * 5.2 + s2) * 0.028;
    const tMod = 1.0 + Math.sin(u * Math.PI * 1.8 + s2) * 0.075;
    const zBow = Math.sin(u * Math.PI) * 0.008 * Math.cos(s1);
    const yBow = Math.sin(u * Math.PI) * 0.005;

    const halfW = width * 0.5 * wMod * bevelProfile;
    const halfT = thickness * 0.5 * tMod * bevelProfile;
    const xBase = (u - 0.5) * length;

    for (let j = 0; j <= ringSegs; j++) {
      const v = j / ringSegs;
      const phi = v * Math.PI * 2;
      // Slightly flatter top, softer worn rounded corners (exponent 0.42)
      const cz = superCos(phi, 0.42);
      const sy = superSin(phi, 0.42);
      // Organic wood-grain relief + chipped edge irregularity
      const grainBump = Math.sin(u * 19.0 + phi * 3.0 + s1) * 0.0018 * bevelProfile;
      const z = zBow + cz * (halfW + grainBump);
      const y = thickness * 0.5 + yBow + sy * (halfT + grainBump * 0.65);
      // Subtle organic diagonal split-end bevel at plank tips
      const x = xBase + (isStartCap ? -0.005 : isEndCap ? 0.005 : 0) + cz * endSlant * (1 - bevelProfile * 0.6);

      pos.push(x, y, z);
      uvs.push(u * 1.35 + seed * 0.17, v * 1.4);

      // Baked warm crevice/underside AO so the weathered planks look grounded & volumetric!
      const topNorm = THREE.MathUtils.clamp((sy + 1) * 0.5, 0, 1);
      const ao = 0.68 + 0.32 * Math.pow(topNorm, 0.7);
      // Slightly warmer bleached highlight on top bevel edges
      cols.push(ao * (0.98 + 0.04 * topNorm), ao * (0.96 + 0.04 * topNorm), ao * (0.93 + 0.05 * topNorm));
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  ensureOutwardWinding(geo, 0, thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a SINGLE continuous watertight sculpted fluted bivalve scallop shell (11 sinusoidal ribs,
 * undulating scalloped front margin, authentic hinge wings/auricles, thick rounded rim & pearlescent valley AO)!
 */
export function buildSculptedFlutedScallopGeo(radius = 0.24): THREE.BufferGeometry {
  const uSegs = 56;
  const vSegs = 22;
  const numFlutes = 11;
  const maxTheta = 1.18;

  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const indices: number[] = [];

  const evalShellPoint = (u: number, v: number, isBottom: boolean): [number, number, number, number] => {
    const theta = (u - 0.5) * 2 * maxTheta;
    // Authentic bivalve fan outline + sculpted hinge wings (auricles) near umbo v < 0.26
    const wingFactor = Math.exp(-Math.pow((v - 0.14) / 0.11, 2)) * Math.pow(Math.abs(u - 0.5) * 2, 3.2);
    const fanR = radius * (0.86 + 0.15 * Math.cos(theta * 1.15)) + wingFactor * radius * 0.26;

    // 11 smooth sinusoidal radial flutes emerging cleanly from the rounded umbo beak!
    const fluteWave = Math.cos((u * numFlutes) * Math.PI * 2);
    const fluteMask = THREE.MathUtils.smoothstep(v, 0.06, 0.26) * (1 - wingFactor * 0.7);
    // Undulating scalloped outer margin
    const edgeScallop = 1.0 + 0.052 * fluteWave * Math.pow(v, 1.8) * fluteMask;

    const r = v * fanR * edgeScallop;
    const x = Math.sin(theta) * r;
    const z = Math.cos(theta) * r - radius * 0.36;

    // Plump arched conchoidal bivalve dome + sculpted radial flute height + subtle growth ridges!
    const dome = Math.sin(Math.min(1, v) * Math.PI * 0.88);
    const archH = Math.pow(Math.max(0, dome), 0.78) * radius * 0.38 * (0.76 + 0.24 * Math.cos(theta * 1.2));
    const fluteH = fluteWave * radius * 0.048 * fluteMask * (0.35 + 0.65 * Math.sin(v * Math.PI * 0.92));
    const growthRipple = Math.sin(v * Math.PI * 10.0) * radius * 0.005 * v;

    let y = archH + fluteH + growthRipple;
    if (isBottom) {
      // Smooth thick rounded lip along the outer rim (v near 1), gently cupped underside underneath
      const thickness = radius * (0.052 * (1 - v * 0.52) + 0.020 * Math.sin(v * Math.PI));
      y = Math.max(0.0, y - thickness);
    }
    return [x, y, z, fluteWave * fluteMask];
  };

  // Top surface (rows 0..vSegs) + Bottom surface reversed (rows vSegs+1..2*vSegs+1) forming a closed solid shell!
  const layers = vSegs * 2 + 2;
  for (let row = 0; row < layers; row++) {
    const isBottom = row > vSegs;
    const v = isBottom ? 1 - (row - (vSegs + 1)) / vSegs : row / vSegs;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const [x, y, z, flute] = evalShellPoint(u, v, isBottom);
      pos.push(x, y, z);
      uvs.push(u, v);

      // Pearlescent vertex shading: deeper warm rosy valleys, creamy sunlit ivory crests!
      const valleyAo = 0.84 + 0.16 * (flute * 0.5 + 0.5);
      const botShade = isBottom ? 0.76 : 1.0;
      const rCol = Math.min(1, valleyAo * botShade * (1.02 - 0.03 * v));
      const gCol = Math.min(1, valleyAo * botShade * (0.94 + 0.06 * v));
      const bCol = Math.min(1, valleyAo * botShade * (0.93 + 0.06 * v));
      cols.push(rCol, gCol, bCol);
    }
  }

  const stride = uSegs + 1;
  for (let r = 0; r < layers - 1; r++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = r * stride + iu;
      const b = (r + 1) * stride + iu;
      const c = r * stride + iu + 1;
      const d = (r + 1) * stride + iu + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Stitch left (iu=0) and right (iu=uSegs) wing seams between top and bottom shells cleanly
  for (let iv = 0; iv < vSegs; iv++) {
    const topL0 = iv * stride;
    const topL1 = (iv + 1) * stride;
    const botL0 = (layers - 1 - iv) * stride;
    const botL1 = (layers - 2 - iv) * stride;
    indices.push(topL0, botL0, topL1, topL1, botL0, botL1);

    const topR0 = iv * stride + uSegs;
    const topR1 = (iv + 1) * stride + uSegs;
    const botR0 = (layers - 1 - iv) * stride + uSegs;
    const botR1 = (layers - 2 - iv) * stride + uSegs;
    indices.push(topR0, topR1, botR0, topR1, botR1, botR0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  ensureOutwardWinding(geo, 0, radius * 0.14, 0.02);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a SINGLE continuous watertight plump organic 5-arm sea star (smooth rounded cuddly tips,
 * soft organic arm curl, raised dorsal bead spines, relaxed sand drape & warm vertex AO — ZERO spikes!).
 */
export function buildSculptedOrganicStarfishGeo(radius = 0.25): THREE.BufferGeometry {
  const aSegs = 80;
  const rSegs = 20;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const indices: number[] = [];

  // Smooth rounded plump 5-arm polar radius contour with subtle organic arm length/curl variation!
  const armLengths = [1.02, 0.96, 1.04, 0.94, 0.99];
  const armCurls = [0.11, -0.09, 0.08, -0.11, 0.07];

  const evalArmContour = (theta: number): { rEdge: number; ridge: number; curl: number } => {
    // True unmistakable 5-arm coastal sea star (2.5 * d hits zero cleanly at every 36° valley -> deep sculpted valleys + plump tapered rounded tips!)
    let best = 0;
    let curl = 0;
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * Math.PI * 2;
      const d = Math.atan2(Math.sin(theta - a0), Math.cos(theta - a0));
      const lobe = Math.pow(Math.max(0, Math.cos(d * 2.48)), 1.32) * armLengths[k];
      if (lobe > best) {
        best = lobe;
        curl = armCurls[k];
      }
    }
    const rEdge = radius * (0.24 + 0.76 * best);
    return { rEdge, ridge: best, curl };
  };

  // Top hemisphere (rows 0..rSegs, v=0..1) + Bottom underside (rows rSegs+1..2*rSegs+1, v=1..0)
  const layers = rSegs * 2 + 2;
  for (let row = 0; row < layers; row++) {
    const isBottom = row > rSegs;
    const v = isBottom ? 1 - (row - (rSegs + 1)) / rSegs : row / rSegs;

    for (let ia = 0; ia <= aSegs; ia++) {
      const u = ia / aSegs;
      const theta0 = u * Math.PI * 2;
      const { rEdge, ridge, curl } = evalArmContour(theta0);
      // Gentle organic sideways curl near each arm tip
      const theta = theta0 + curl * Math.pow(v, 1.9);
      const r = v * rEdge;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      // Plump fleshy rounded pillow profile + subtle raised central spine ridge + relaxed coastal sand arch!
      const pillow = Math.pow(Math.max(0, 1 - Math.pow(v, 2.05)), 0.52);
      const dorsalBead = Math.pow(ridge, 3.2) * Math.sin(v * Math.PI * 5.0) * radius * 0.014 * (1 - v * 0.4);
      const heightThick = radius * (0.175 * pillow * (0.76 + 0.24 * (1 - v) + 0.22 * ridge) + (isBottom ? 0 : dorsalBead));
      // Gentle playful organic drape: center sits warmly raised, 1-2 arm tips curl softly up by a few mm!
      const drapeY = radius * 0.055 * (1 - v * v) + Math.sin(theta0 * 2.0 + 0.6) * radius * 0.032 * Math.pow(v, 2.2);
      const y = isBottom
        ? drapeY - heightThick * 0.26
        : drapeY + heightThick;

      pos.push(x, y, z);
      // Top-down radial UV mapping directly onto getStarfishTextures() (aligned with the 5 arm rows!)
      const uvR = v * (rEdge / radius) * 0.46;
      uvs.push(0.5 + Math.cos(theta0) * uvR, 0.5 + Math.sin(theta0) * uvR);

      // Soft warm biscuit-cream crown -> toasted apricot edges & darker grounded belly AO
      const ao = isBottom ? 0.66 : 0.84 + 0.16 * (pillow * 0.7 + ridge * 0.3);
      cols.push(ao * 1.01, ao * (0.97 + 0.03 * pillow), ao * (0.92 + 0.06 * pillow));
    }
  }

  const stride = aSegs + 1;
  for (let r = 0; r < layers - 1; r++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = r * stride + ia;
      const b = (r + 1) * stride + ia;
      const c = r * stride + ia + 1;
      const d = (r + 1) * stride + ia + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  ensureOutwardWinding(geo, 0, radius * 0.06, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE gracefully curved, V-folded, botanical 3D tropical palm leaflet ribbon blade
 * (broad lush belly, raised central midrib fold, drooping arched tip — ZERO jagged cones or blobs!).
 */
export function buildSculptedLeafletGeo(
  length = 0.34,
  maxWidth = 0.068,
  droop = 0.12,
  lenSegs = 6,
): THREE.BufferGeometry {
  const cross = [-1.0, 0.0, 1.0]; // Crisp 3-point V-fold roof ridge (-67% tris with identical midrib crease!)
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lenSegs; i++) {
    const u = i / lenSegs;
    // Graceful upward spring out of stem -> lush drooping botanical gravity arc!
    const x = u * length;
    const archY = Math.sin(u * Math.PI * 0.74) * (length * 0.13) - u * u * droop;
    // Broad tropical coconut leaflet width envelope (swells gracefully, tapers smoothly to organic tip)
    const wEnv = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const halfW = maxWidth * 0.5 * Math.max(0.02, wEnv);
    // Crisp central V-fold ridge depth
    const vFoldH = halfW * 0.34 * (0.4 + 0.6 * wEnv);

    for (let j = 0; j < cross.length; j++) {
      const c = cross[j];
      const z = c * halfW;
      // Central midrib (c = 0) rises cleanly above the drooping left & right leaflet margins!
      const y = archY - Math.pow(Math.abs(c), 1.25) * vFoldH;
      // Subtle backwards sweep at margins for silky botanical flow
      const xOff = x - Math.abs(c) * halfW * 0.18 * u;

      pos.push(xOff, y, z);
      uvs.push(u, (c + 1) * 0.5);

      // Warm backlit sunlit gradient along each leaflet: deeper emerald base -> sunny chartreuse tip!
      const rCol = THREE.MathUtils.lerp(0.84, 1.12, u) * (1.0 - Math.abs(c) * 0.08);
      const gCol = THREE.MathUtils.lerp(0.90, 1.08, u) * (1.0 - Math.abs(c) * 0.05);
      const bCol = THREE.MathUtils.lerp(0.86, 0.94, u) * (1.0 - Math.abs(c) * 0.08);
      cols.push(rCol, gCol, bCol);
    }
  }

  const stride = cross.length;
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < stride - 1; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds raw merged geometries for one lush tropical palm frond so an entire palm crown can batch into 2 draw calls! */
export function buildSculptedPalmFrondGeos(
  length: number,
  pairs = 12,
  leafletScale = 1.0,
): { spineGeo: THREE.BufferGeometry; bladeGeo: THREE.BufferGeometry } {
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    spinePts.push(
      new THREE.Vector3(
        t * length,
        Math.sin(t * Math.PI * 0.74) * (length * 0.17) - t * t * (length * 0.36),
        0,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(spinePts);

  // Tapered rachis spine (thick at base -> whisper-thin at arching tip)
  const spineGeo = buildSculptedTaperedTubeGeo(curve, length * 0.022, length * 0.004, 10, 6);

  // Broader, lushly overlapping tropical coconut ribbon leaflets (eliminates spindly comb gaps!)
  const baseLeaf = buildSculptedLeafletGeo(
    length * 0.44 * leafletScale,
    length * 0.146 * leafletScale,
    length * 0.175 * leafletScale,
    6,
  );
  const bladeGeos: THREE.BufferGeometry[] = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();

  for (let i = 0; i < pairs; i++) {
    const t = 0.06 + (i / (pairs - 1)) * 0.87;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t);
    const pitch = Math.atan2(tang.y, tang.x);
    const env = Math.sin(Math.pow(t, 0.82) * Math.PI * 0.94);
    const scLen = 0.62 + env * 0.74;
    const scWid = 0.82 + env * 0.44;

    for (const side of [-1, 1] as const) {
      const g = baseLeaf.clone();
      // Natural botanical fan sweep + graceful downward side roll (real coconut frond drape!)
      e.set(
        side * (0.26 + t * 0.14),
        -side * (0.98 - t * 0.36),
        pitch - 0.12 - t * 0.12 + 0.055 * Math.cos(i * 4.1 + side),
        'ZYX',
      );
      q.setFromEuler(e);
      m4.compose(
        new THREE.Vector3(p.x, p.y - 0.002, side * length * 0.011),
        q,
        new THREE.Vector3(scLen * (1.0 + 0.085 * Math.sin(i * 2.6 + side)), 1.0, scWid * 1.08),
      );
      g.applyMatrix4(m4);
      bladeGeos.push(g);
    }
  }
  // Graceful drooping terminal tip blade
  const tipP = curve.getPointAt(0.98);
  const tipT = curve.getTangentAt(0.98);
  const tipG = baseLeaf.clone();
  e.set(0, 0, Math.atan2(tipT.y, tipT.x) - 0.10, 'ZYX');
  q.setFromEuler(e);
  m4.compose(tipP, q, new THREE.Vector3(0.66, 0.92, 0.72));
  tipG.applyMatrix4(m4);
  bladeGeos.push(tipG);
  baseLeaf.dispose();

  const bladeGeo = mergeSculptedGeos(bladeGeos);
  for (const g of bladeGeos) g.dispose();
  return { spineGeo, bladeGeo };
}

/**
 * Builds a complete lush botanical 3D tropical palm frond (tapered arched rachis spine + paired broad curved
 * V-folded ribbon leaflets merged into 2 crisp draw calls with botanical leaf-vein texture & normalMap!).
 */
export function buildSculptedPalmFrond(
  length: number,
  leafMat: THREE.Material,
  spineMat: THREE.Material,
  pairs = 12,
  leafletScale = 1.0,
): THREE.Group {
  const grp = new THREE.Group();
  const { spineGeo, bladeGeo } = buildSculptedPalmFrondGeos(length, pairs, leafletScale);
  grp.add(new THREE.Mesh(spineGeo, spineMat));
  grp.add(new THREE.Mesh(bladeGeo, leafMat));
  return grp;
}

/** Builds a smooth continuous tapered curved 3D tube along any CatmullRomCurve3 (parallel-transport frames, zero twist!). */
export function buildSculptedTaperedTubeGeo(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs = 18,
  radialSegs = 10,
  capEnds = true,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pos: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const totalRings = capEnds ? tubularSegs + 3 : tubularSegs + 1;
  for (let ri = 0; ri < totalRings; ri++) {
    const isStartCap = capEnds && ri === 0;
    const isEndCap = capEnds && ri === totalRings - 1;
    const idx = capEnds ? Math.max(0, Math.min(tubularSegs, ri - 1)) : ri;
    const t = idx / tubularSegs;
    const center = curve.getPointAt(t);
    const N = frames.normals[idx];
    const B = frames.binormals[idx];
    const r = isStartCap || isEndCap ? 0.0005 : THREE.MathUtils.lerp(rStart, rEnd, t);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const phi = v * Math.PI * 2;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      pos.push(
        center.x + (N.x * c + B.x * s) * r,
        center.y + (N.y * c + B.y * s) * r,
        center.z + (N.z * c + B.z * s) * r,
      );
      uvs.push(v, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mid = curve.getPointAt(0.5);
  ensureOutwardWinding(geo, mid.x, mid.y, mid.z);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a SINGLE continuous sculpted ringed coconut palm trunk along a 3D curve — authentic stepped botanical
 * palm scar ridges sculpted right into the mesh vertices + fibrous bark UVs & vertical AO (ZERO Lego cylinders!).
 */
export function buildSculptedPalmTrunkGeo(
  curve: THREE.CatmullRomCurve3,
  rBase: number,
  rTop: number,
  rings = 9,
  radialSegs = 16,
  ringFlare = 0.13,
): THREE.BufferGeometry {
  const segs = rings * 5;
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Smooth sawtooth-rounded palm growth ring flare!
    const phase = (t * rings) % 1.0;
    const ridge = Math.sin(phase * Math.PI) * 0.55 + Math.pow(phase, 2.2) * 0.45;
    const baseR = THREE.MathUtils.lerp(rBase, rTop, Math.pow(t, 0.85));
    const rootFlare = 1.0 + 0.24 * Math.exp(-t * 11.0);
    const ringMul = 1.0 - ringFlare * 0.45 + ringFlare * ridge;
    const r = baseR * rootFlare * ringMul;

    // Slight dark cavity AO inside each ring groove
    const grooveAo = 0.82 + 0.18 * Math.min(1, ridge * 1.15);
    const heightAo = 0.82 + 0.18 * Math.pow(t, 0.55);
    const ao = grooveAo * heightAo;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const phi = v * Math.PI * 2;
      const organic = 1.0 + Math.sin(phi * 3.0 + t * 5.0) * 0.03;
      const c = Math.cos(phi) * r * organic;
      const s = Math.sin(phi) * r * organic;
      pos.push(
        center.x + N.x * c + B.x * s,
        center.y + N.y * c + B.y * s,
        center.z + N.z * c + B.z * s,
      );
      uvs.push(v * 1.2, t * (rings / 10));
      cols.push(ao, ao * 0.98, ao * 0.95);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = i * stride + j + 1;
      const d = (i + 1) * stride + j + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(indices);
  const mid = curve.getPointAt(0.5);
  ensureOutwardWinding(geo, mid.x, mid.y, mid.z);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the signature Animal Crossing: New Horizons Terraced Cliff + Silky Plush Rounded Grass Turf Cushion!
 * Uses high-resolution 96-segment smooth perimeter + C2-continuous plump rolled grass shoulder tucking snugly
 * into the rounded clay bluff (ZERO hard box edges, ZERO thin floating skirt, ZERO narrow polygonal slats!).
 */
export function buildSculptedAcnhTerracePair(
  radiusX: number,
  radiusZ: number,
  height: number,
  ribs = 8,
  seed = 1,
): { cliffGeo: THREE.BufferGeometry; turfGeo: THREE.BufferGeometry } {
  const aSegs = 64;
  const hSegs = 12;
  const softRibs = Math.max(6, Math.min(9, Math.round(ribs * 0.62)));

  // Silky smooth gentle organic coastal headland perimeter (plush rolling curves, zero sharp bumps!)
  const coastMod = (theta: number) =>
    1.0 +
    0.055 * Math.sin(theta * 2.0 + seed * 1.3) +
    0.032 * Math.cos(theta * 3.0 - seed * 2.1);

  // ── 1. Silky Softly-Rounded ACNH Terracotta Clay Bluff ──
  const cPos: number[] = [];
  const cUv: number[] = [];
  const cCol: number[] = [];
  const cIdx: number[] = [];

  for (let iy = 0; iy <= hSegs; iy++) {
    const v = iy / hSegs; // 0 = softly flared toe in sand -> 1 = smoothly tucked into grass cushion
    const y = v * height;
    // Smooth S-curve clay batter: wide soft sand fillet at bottom, plump gentle middle curve, clean tuck at top!
    const toeFillet = 0.095 * Math.pow(1 - v, 2.4);
    const bellyBulge = 0.042 * Math.sin(v * Math.PI);
    const topTuck = -0.065 * Math.pow(Math.max(0, (v - 0.78) / 0.22), 1.8);
    const profileR = 1.04 - v * 0.10 + toeFillet + bellyBulge + topTuck;

    // Gentle warm crevice AO right under the plush grass rim + soft grounding at sandy base
    const overhangAo = 1.0 - 0.18 * Math.pow(Math.max(0, (v - 0.70) / 0.30), 1.5);
    const toeAo = 0.90 + 0.10 * Math.min(1, v * 3.0);

    for (let ia = 0; ia <= aSegs; ia++) {
      const u = ia / aSegs;
      const theta = u * Math.PI * 2;
      const cMod = coastMod(theta);
      // Broad, pillow-soft ACNH clay swells (fade smoothly to 0 at top & bottom!)
      const ribWave = Math.cos(theta * softRibs + seed);
      const ribEnv = Math.sin(v * Math.PI);
      const ribMod = 1.0 + 0.020 * ribWave * ribEnv;
      const rx = radiusX * cMod * profileR * ribMod;
      const rz = radiusZ * cMod * profileR * ribMod;

      cPos.push(Math.cos(theta) * rx, y, Math.sin(theta) * rz);
      cUv.push(u * 1.5, v);
      const ao = overhangAo * toeAo * (0.95 + 0.05 * (ribWave * 0.5 + 0.5));
      cCol.push(ao, ao * 0.99, ao * 0.96);
    }
  }

  const stride = aSegs + 1;
  for (let iy = 0; iy < hSegs; iy++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = iy * stride + ia;
      const b = (iy + 1) * stride + ia;
      const c = iy * stride + ia + 1;
      const d = (iy + 1) * stride + ia + 1;
      cIdx.push(a, c, b, b, c, d);
    }
  }
  const cliffGeo = new THREE.BufferGeometry();
  cliffGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
  cliffGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
  cliffGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
  cliffGeo.setIndex(cIdx);
  ensureOutwardWinding(cliffGeo, 0, height * 0.5, 0);
  cliffGeo.computeVertexNormals();

  // ── 2. C2-Continuous Plush Rolled ACNH Grass Cushion Cap (smooth muffin-dome curving softly back INTO cliff!) ──
  const rSegs = 14;
  const tPos: number[] = [];
  const tUv: number[] = [];
  const tCol: number[] = [];
  const tIdx: number[] = [];

  // Smooth cushion dimensions proportional to cliff height so every island looks plush, round & cozy!
  const domeH = Math.max(0.16, Math.min(0.32, height * 0.44));
  const rimThickness = Math.max(0.11, Math.min(0.22, height * 0.32));

  for (let ir = 0; ir <= rSegs; ir++) {
    const t = ir / rSegs; // 0 = plush dome center -> 0.74 = smooth fat outer cheek -> 1.0 = softly tucked back into cliff!
    // Single smooth continuous polar angle phi ∈ [0, 0.72 * PI]:
    //   phi = 0       -> crown apex (r = 0, y = +domeH)
    //   phi = PI/2    -> plump maximally-round equator cheek (r = 1.045, y = 0)
    //   phi = 0.72*PI -> softly curled inward under-cheek tucked snugly into cliff wall (r = 0.91, y = -rimThickness)!
    const phi = t * Math.PI * 0.72;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    // Smooth plump rounded super-dome: wider gentle meadow crown + maximally round pillow shoulder!
    const baseRad = Math.pow(Math.max(0, sinP), 0.78) * 1.045;
    // Below equator (phi > PI/2), tuck gently inward so there is ZERO floating sharp paper edge!
    const tuckFactor = phi > Math.PI * 0.5 ? Math.pow((phi - Math.PI * 0.5) / (Math.PI * 0.22), 1.35) * 0.13 : 0;
    const radFrac = Math.max(0, baseRad - tuckFactor);
    const yBase = cosP >= 0 ? Math.pow(cosP, 0.85) * domeH : -Math.pow(-cosP, 0.85) * rimThickness;

    for (let ia = 0; ia <= aSegs; ia++) {
      const u = ia / aSegs;
      const theta = u * Math.PI * 2;
      const cMod = coastMod(theta);
      // Ultra-gentle organic turf wave along the tucked under-hem (broad & silky, ZERO jagged scallops!)
      const softWave = Math.cos(theta * softRibs + seed * 0.85);
      const hemMask = Math.pow(Math.max(0, (t - 0.55) / 0.45), 1.6);
      const yWave = softWave * rimThickness * 0.14 * hemMask;

      const x = Math.cos(theta) * radiusX * cMod * radFrac;
      const z = Math.sin(theta) * radiusZ * cMod * radFrac;
      const y = height - rimThickness * 0.18 + yBase + yWave;

      tPos.push(x, y, z);
      tUv.push(x * 0.52 + 0.5, z * 0.52 + 0.5);

      // Silky sunlit apple-lime meadow crown -> lush rich fresh emerald rounded cushion cheek & tucked hem!
      const crownT = THREE.MathUtils.clamp((cosP + 0.35) / 1.35, 0, 1);
      tCol.push(
        THREE.MathUtils.lerp(0.68, 1.08, crownT),
        THREE.MathUtils.lerp(0.86, 1.08, crownT),
        THREE.MathUtils.lerp(0.72, 0.94, crownT),
      );
    }
  }

  for (let ir = 0; ir < rSegs; ir++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = ir * stride + ia + 1;
      const d = (ir + 1) * stride + ia + 1;
      tIdx.push(a, c, b, b, c, d);
    }
  }
  const turfGeo = new THREE.BufferGeometry();
  turfGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
  turfGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
  turfGeo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
  turfGeo.setIndex(tIdx);
  ensureOutwardWinding(turfGeo, 0, height - rimThickness * 0.45, 0);
  turfGeo.computeVertexNormals();

  return { cliffGeo, turfGeo };
}

/**
 * Builds an iconic fluffy multi-lobe ACNH broadleaf tree crown with organic bumpy foliage displacement,
 * UV coordinates for `getAcnhFoliageTextures()`, and bottom-to-top sunlit apple-lime -> deep emerald gradient!
 */
export function buildSculptedAcnhTreeCrownGeo(scale = 1.0, seed = 1): THREE.BufferGeometry {
  const lobeSpecs: Array<[number, number, number, number, number, number]> = [
    // Classic plush 13-lobe ACNH storybook triple-cloud botanical foliage silhouette!
    [0.0, 0.66, 0.02, 0.39, 0.34, 0.37],
    [-0.30, 0.44, 0.06, 0.33, 0.28, 0.32],
    [0.30, 0.45, 0.05, 0.33, 0.28, 0.32],
    [0.0, 0.42, 0.23, 0.30, 0.26, 0.29],
    [0.0, 0.44, -0.21, 0.32, 0.27, 0.30],
    [-0.20, 0.59, 0.15, 0.27, 0.25, 0.27],
    [0.20, 0.60, 0.13, 0.27, 0.25, 0.27],
    [-0.36, 0.34, -0.07, 0.26, 0.22, 0.25],
    [0.36, 0.35, -0.07, 0.26, 0.22, 0.25],
    [-0.18, 0.32, 0.19, 0.24, 0.20, 0.24],
    [0.18, 0.33, 0.18, 0.24, 0.20, 0.24],
    [-0.22, 0.54, -0.14, 0.25, 0.24, 0.25],
    [0.22, 0.55, -0.14, 0.25, 0.24, 0.25],
  ];

  const geos: THREE.BufferGeometry[] = [];
  const baseSphere = new THREE.SphereGeometry(1.0, 11, 8);
  const tmpCol = new THREE.Color();

  for (let li = 0; li < lobeSpecs.length; li++) {
    const [cx, cy, cz, sx, sy, sz] = lobeSpecs[li];
    const g = baseSphere.toNonIndexed();
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      // Sculpted organic scalloped leaf tuft billows directly on crown vertices!
      const bump =
        1.0 +
        0.105 * Math.sin(vx * 5.2 + seed + li * 1.1) * Math.cos(vy * 5.0 - vz * 4.4) +
        0.045 * Math.cos(vz * 6.5 + vx * 4.2 + li);
      const wx = (cx + vx * sx * bump) * scale;
      const wy = (cy + vy * sy * bump) * scale;
      const wz = (cz + vz * sz * bump) * scale;
      pos.setXYZ(i, wx, wy, wz);

      // Sunlit apple-lime top crown -> lush tropical emerald mid (calibrated for multiplication with green foliage map!)
      const yNorm = THREE.MathUtils.clamp((wy / scale - 0.14) / 0.84, 0, 1);
      const tuftHi = THREE.MathUtils.clamp((bump - 0.90) / 0.24, 0, 1);
      tmpCol.setRGB(
        THREE.MathUtils.lerp(0.32, 0.82, yNorm) * (0.93 + 0.12 * tuftHi),
        THREE.MathUtils.lerp(0.68, 1.08, yNorm) * (0.94 + 0.10 * tuftHi),
        THREE.MathUtils.lerp(0.24, 0.42, yNorm),
      );
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    geos.push(g);
  }
  baseSphere.dispose();

  const merged = mergeSculptedGeos(geos);
  for (const g of geos) g.dispose();
  return merged;
}

/**
 * Builds a SINGLE continuous closed sculpted ACNH Heart-Cleft Blush Peach fruit (smooth cleft crease,
 * plump cheeks, soft pointed tip, cream-to-coral blush vertex colors — ZERO overlapping sphere seams!).
 */
export function buildSculptedHeartPeachGeo(radius = 0.135): THREE.BufferGeometry {
  const uSegs = 16;
  const vSegs = 11;
  const stride = uSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const cTop = new THREE.Color(0xff7e7a);
  const cMid = new THREE.Color(0xffa68c);
  const cTip = new THREE.Color(0xffd2a4);
  const tmp = new THREE.Color();

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = top stem dimple -> 1 = cute soft pointed peach bottom tip!
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    // Heart-peach vertical profile: plump top cheeks tapering smoothly to a gentle pointed tip
    const rEnv = Math.pow(Math.max(0, sinP), 0.82) * (1.08 - 0.24 * Math.pow(v, 1.8));
    // Soft dimple at top stem (v near 0) & slight cute downward point at bottom (v near 1)
    const y = radius * (cosP * 1.06 - 0.14 * Math.exp(-v * 14.0) - 0.12 * Math.pow(v, 4.0));

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2;
      // Authentic vertical peach cleft crease running down the front (+Z -> theta = pi/2)
      const dCleft = Math.atan2(Math.sin(theta - Math.PI * 0.5), Math.cos(theta - Math.PI * 0.5));
      const cleft = 1.0 - 0.17 * Math.exp(-Math.pow(dCleft / 0.42, 2)) * Math.sin(phi);
      const r = radius * rEnv * cleft;
      pos.push(Math.cos(theta) * r * 1.04, y, Math.sin(theta) * r * 0.96);
      uv.push(u, v);

      // Rich creamy-apricot tip blending up into warm rosy-coral peach cheeks!
      if (v < 0.55) tmp.copy(cTop).lerp(cMid, v / 0.55);
      else tmp.copy(cMid).lerp(cTip, (v - 0.55) / 0.45);
      const cleftShade = 0.86 + 0.14 * cleft;
      col.push(tmp.r * cleftShade, tmp.g * cleftShade, tmp.b * cleftShade);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = iv * stride + iu + 1;
      const d = (iv + 1) * stride + iu + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  ensureOutwardWinding(geo, 0, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic root-flared, gently S-curved, Y-forked ACNH hardwood tree trunk with bark UVs & root AO!
 */
export function buildSculptedHardwoodTrunkGeo(
  height = 1.28,
  rBase = 0.24,
  rTop = 0.13,
  seed = 1,
): THREE.BufferGeometry {
  const s = seed % 2 === 0 ? 1 : -1;
  const mainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(s * 0.04, height * 0.34, 0.02),
    new THREE.Vector3(-s * 0.02, height * 0.68, -0.01),
    new THREE.Vector3(0, height * 0.96, 0),
  ]);
  const mainGeo = buildSculptedTaperedTubeGeo(mainCurve, rBase, rTop, 16, 12, true);
  // Sculpt gentle organic root buttress flare at base (y < 0.25 * height)
  const mPos = mainGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const y = mPos.getY(i);
    const z = mPos.getZ(i);
    const t = THREE.MathUtils.clamp(y / Math.max(0.01, height), 0, 1);
    const rootMask = Math.exp(-t * 9.5);
    const ang = Math.atan2(z, x);
    const buttress = 1.0 + rootMask * (0.28 + 0.16 * Math.cos(ang * 4.0 + seed));
    mPos.setX(i, x * buttress);
    mPos.setZ(i, z * buttress);
  }
  mainGeo.computeVertexNormals();

  const bL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, height * 0.66, 0),
    new THREE.Vector3(-0.14, height * 0.84, 0.04),
    new THREE.Vector3(-0.28, height * 1.04, 0.06),
  ]);
  const bR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, height * 0.68, 0),
    new THREE.Vector3(0.15, height * 0.86, -0.03),
    new THREE.Vector3(0.28, height * 1.05, -0.04),
  ]);
  const gL = buildSculptedTaperedTubeGeo(bL, rTop * 0.85, rTop * 0.45, 10, 8, true);
  const gR = buildSculptedTaperedTubeGeo(bR, rTop * 0.85, rTop * 0.45, 10, 8, true);
  const merged = mergeSculptedGeos([mainGeo, gL, gR]);
  mainGeo.dispose();
  gL.dispose();
  gR.dispose();

  // Add warm vertical cavity AO vertex colors (kept bright so bark stays sunlit cinnamon-birch!)
  const pos = merged.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getY(i) / Math.max(0.01, height), 0, 1);
    const ao = 0.88 + 0.16 * Math.sin(t * Math.PI * 0.75);
    cols[i * 3] = ao * 1.02;
    cols[i * 3 + 1] = ao * 0.93;
    cols[i * 3 + 2] = ao * 0.84;
  }
  merged.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return merged;
}

/**
 * Builds a ruffled multi-lobe sculpted tropical foliage shrub cushion (replaces bare green spheres!).
 */
export function buildSculptedTropicalBushGeo(radius = 0.34, seed = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 14, 10);
  const pos = g.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const elev = y / Math.max(0.001, radius);
    // Ruffled botanical bush silhouette + flat grounded base!
    const ruffle = 1.0 + 0.14 * Math.cos(ang * 5.0 + seed * 1.7) * Math.cos(elev * 1.6) + 0.08 * Math.sin(ang * 8.0 - seed);
    x *= ruffle * 1.18;
    z *= ruffle * 1.02;
    y = y < 0 ? y * 0.46 : y * 0.84 * (0.94 + 0.08 * Math.cos(ang * 4.0 + seed));
    pos.setXYZ(i, x, y, z);

    const yN = THREE.MathUtils.clamp((y / radius + 0.35) / 1.15, 0, 1);
    tmp.setRGB(
      THREE.MathUtils.lerp(0.34, 0.76, yN),
      THREE.MathUtils.lerp(0.66, 1.04, yN),
      THREE.MathUtils.lerp(0.26, 0.40, yN),
    );
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a smooth water-worn warm sandstone/coral coastal beach boulder (flat grounded sand base!).
 */
export function buildSculptedCoastalBoulderGeo(rx = 0.28, ry = 0.18, rz = 0.22, seed = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1.0, 12, 9);
  const pos = g.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = 1.0 + 0.12 * Math.sin(x * 3.2 + seed) * Math.cos(z * 2.8 - seed) + 0.06 * Math.sin(y * 4.0 + x * 2.5);
    x *= rx * n;
    z *= rz * n;
    y = y < -0.15 ? -0.15 * ry : y * ry * n;
    pos.setXYZ(i, x, y, z);

    const topN = THREE.MathUtils.clamp((y / ry + 0.2) / 1.15, 0, 1);
    const ao = 0.88 + 0.16 * topN;
    cols[i * 3] = ao * 0.98;
    cols[i * 3 + 1] = ao * 0.93;
    cols[i * 3 + 2] = ao * 0.80;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a TRUE sculpted 3D squeezed crescent lime wedge (curved dimpled green peel arc + curved white pith +
 * twin juicy angled translucent pulp wedge faces meeting cleanly at the inner citrus spine — ZERO flat coins!).
 */
export function buildSculptedLimeWedge(radius = 0.21, wedgeAngle = 0.72): THREE.Group {
  const grp = new THREE.Group();
  const pulpTex = getLimePulpTextures();
  const peelTex = getLimePeelTextures();

  const uSegs = 22;
  const rSegs = 8;
  const arcStart = -Math.PI * 0.48;
  const arcEnd = Math.PI * 0.48;
  const halfAng = wedgeAngle * 0.5;

  // 1. Curved dimpled lime peel back shell
  const peelPos: number[] = [];
  const peelUv: number[] = [];
  const peelIdx: number[] = [];
  const wSegs = 8;
  for (let iw = 0; iw <= wSegs; iw++) {
    const wt = iw / wSegs;
    const phi = THREE.MathUtils.lerp(-halfAng, halfAng, wt);
    for (let iu = 0; iu <= uSegs; iu++) {
      const ut = iu / uSegs;
      const a = THREE.MathUtils.lerp(arcStart, arcEnd, ut);
      // Real citrus wedge swells slightly fuller in the middle and tapers gently at the two crescent tips!
      const tipPinch = 0.76 + 0.24 * Math.sin(ut * Math.PI);
      const r = radius * (0.94 + 0.06 * Math.sin(ut * Math.PI));
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const z = Math.sin(phi) * r * 0.56 * tipPinch;
      peelPos.push(x * Math.cos(phi * 0.55), y, z);
      peelUv.push(ut * 1.4, wt);
    }
  }
  const pStride = uSegs + 1;
  for (let iw = 0; iw < wSegs; iw++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iw * pStride + iu;
      const b = (iw + 1) * pStride + iu;
      const c = iw * pStride + iu + 1;
      const d = (iw + 1) * pStride + iu + 1;
      peelIdx.push(a, b, c, b, d, c);
    }
  }
  const peelGeo = new THREE.BufferGeometry();
  peelGeo.setAttribute('position', new THREE.Float32BufferAttribute(peelPos, 3));
  peelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(peelUv, 2));
  peelGeo.setIndex(peelIdx);
  peelGeo.computeVertexNormals();

  const peelMat = new THREE.MeshPhysicalMaterial({
    map: peelTex.map,
    normalMap: peelTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.34,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    side: THREE.DoubleSide,
  });
  const peelMesh = new THREE.Mesh(peelGeo, peelMat);
  peelMesh.castShadow = true;
  grp.add(peelMesh);

  // 2. Twin juicy angled translucent pulp wedge faces meeting cleanly along the inner spine!
  const buildPulpFace = (side: 1 | -1) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const phi = side * halfAng;
    for (let ir = 0; ir <= rSegs; ir++) {
      const rt = ir / rSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const ut = iu / uSegs;
        const a = THREE.MathUtils.lerp(arcStart, arcEnd, ut);
        const tipPinch = 0.76 + 0.24 * Math.sin(ut * Math.PI);
        const rMax = radius * (0.94 + 0.06 * Math.sin(ut * Math.PI));
        const r = rt * rMax;
        // Slightly plump convex juicy bulge across the cut lime surface!
        const bulge = Math.sin(rt * Math.PI) * Math.sin(ut * Math.PI) * radius * 0.045 * side;
        const x = Math.cos(a) * r * Math.cos(phi * 0.55);
        const y = Math.sin(a) * r;
        const z = Math.sin(phi) * r * 0.56 * tipPinch + bulge;
        pos.push(x, y, z);
        uv.push(0.5 + Math.cos(a) * rt * 0.45, 0.5 + Math.sin(a) * rt * 0.45);
      }
    }
    const stride = uSegs + 1;
    for (let ir = 0; ir < rSegs; ir++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = ir * stride + iu;
        const b = (ir + 1) * stride + iu;
        const c = ir * stride + iu + 1;
        const d = (ir + 1) * stride + iu + 1;
        if (side > 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  const pulpMat = new THREE.MeshPhysicalMaterial({
    map: pulpTex.map,
    normalMap: pulpTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    emissive: new THREE.Color(0x5da818),
    emissiveIntensity: 0.22, // sunlit backlit citrus translucency!
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.10,
    side: THREE.DoubleSide,
  });
  grp.add(new THREE.Mesh(buildPulpFace(1), pulpMat));
  grp.add(new THREE.Mesh(buildPulpFace(-1), pulpMat));

  return grp;
}

/**
 * Builds a sculptural double-ended wooden-trimmed ACNH Sailboat with curved keel hull, teak gunwale,
 * cabin coachroof, wooden mast/boom/stays, WIND-BILLOWED 3D CURVED CLOTH SAILS, and fluttering pennant!
 */
export function buildSculptedAcnhSailboat(
  opts?: { stripeColor?: number; jibColor?: number; flagColor?: number; includeWaterReflection?: boolean },
): THREE.Group {
  const grp = new THREE.Group();
  const stripeHex = opts?.stripeColor ?? 0x3ec2b8;
  const jibHex = opts?.jibColor ?? 0xf4f9ff;
  const flagHex = opts?.flagColor ?? 0xff7b63;

  // 1. Sculpted Curved Double-Ended Sloop Hull (lofted keel-to-gunwale cross sections along length X!)
  const xSegs = 18;
  const cSegs = 12;
  const hullL = 0.78;
  const hPos: number[] = [];
  const hCol: number[] = [];
  const hIdx: number[] = [];
  const cWhite = new THREE.Color(0xffffff);
  const cCream = new THREE.Color(0xefe6d5);
  const cStripe = new THREE.Color(stripeHex);
  const cWood = new THREE.Color(0xc88d55);

  for (let ix = 0; ix <= xSegs; ix++) {
    const u = ix / xSegs; // 0 = stern (-X), 1 = graceful raked bow (+X)
    const x = (u - 0.5) * hullL;
    // Graceful sloop beam envelope: clean transom at stern, plump midship, crisp pointed bow!
    const beam = 0.165 * Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92 + 0.16) * (1 - Math.pow(Math.max(0, (u - 0.82) / 0.18), 1.6) * 0.96);
    // Curved upward sheer line at bow & stern!
    const sheerY = 0.125 + Math.pow(Math.abs(u - 0.45), 1.8) * 0.085 + u * 0.025;
    const keelY = 0.01 + Math.pow(Math.max(0, u - 0.7), 2.0) * 0.18;

    for (let ic = 0; ic <= cSegs; ic++) {
      const v = ic / cSegs; // 0 = port deck center -> 0.5 = keel bottom -> 1.0 = starboard deck center
      const angle = (v - 0.5) * Math.PI * 2;
      let y: number;
      let z: number;
      let col: THREE.Color;

      if (v <= 0.15 || v >= 0.85) {
        // Wooden teak cockpit deck plane
        const dFrac = v <= 0.15 ? v / 0.15 : (1 - v) / 0.15;
        z = (v <= 0.5 ? -1 : 1) * dFrac * beam * 0.94;
        y = sheerY - 0.006;
        col = cWood;
      } else {
        // Curved rounded bilge hull flank curving down to keel
        const hullT = (v - 0.15) / 0.70; // 0 = port gunwale -> 0.5 = keel -> 1 = stbd gunwale
        const a = (hullT - 0.5) * Math.PI;
        z = Math.sin(a) * beam;
        y = THREE.MathUtils.lerp(keelY, sheerY, 1 - Math.pow(Math.cos(a), 0.78));
        // Crisp painted coastal stripe right below the gunwale!
        const yFrac = (y - keelY) / Math.max(0.01, sheerY - keelY);
        col = yFrac > 0.72 && yFrac < 0.89 ? cStripe : yFrac > 0.45 ? cWhite : cCream;
      }
      // Subtle forward rake at the prow
      const xRaked = x + (y - keelY) * Math.max(0, (u - 0.65) * 1.15);
      hPos.push(xRaked, y, z);
      hCol.push(col.r, col.g, col.b);
    }
  }

  const hStride = cSegs + 1;
  for (let ix = 0; ix < xSegs; ix++) {
    for (let ic = 0; ic < cSegs; ic++) {
      const a = ix * hStride + ic;
      const b = (ix + 1) * hStride + ic;
      const c = ix * hStride + ic + 1;
      const d = (ix + 1) * hStride + ic + 1;
      hIdx.push(a, c, b, b, c, d);
    }
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hPos, 3));
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(hCol, 3));
  hullGeo.setIndex(hIdx);
  ensureOutwardWinding(hullGeo, 0, 0.07, 0);
  hullGeo.computeVertexNormals();

  const hullMat = makeAcnhMat({ vertexColors: true, roughness: 0.44 }, 0.06, 0.08);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  grp.add(hullMesh);

  // Cute miniature rounded cabin coachroof
  const cabinGeo = new THREE.SphereGeometry(0.10, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  cabinGeo.scale(1.65, 0.58, 0.92);
  const cabinMat = makeAcnhMat({ color: 0xfffaf2, roughness: 0.46 });
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(-0.08, 0.125, 0);
  grp.add(cabin);

  // Tapered wooden mast, boom & subtle forestay
  const woodMat = makeAcnhMat({ color: 0xc9935b, roughness: 0.74 });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.017, 0.72, 8), woodMat);
  mast.position.set(0.02, 0.46, 0);
  grp.add(mast);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.36, 7), woodMat);
  boom.rotation.z = Math.PI * 0.5;
  boom.position.set(-0.16, 0.20, 0);
  grp.add(boom);

  // 2. Wind-Billowed 3D Curved Cloth Sails (subdivided curved belly mesh catching coastal sun & cool sky shade!)
  const buildBillowedSail = (
    pFootMast: [number, number],
    pFootClew: [number, number],
    pHead: [number, number],
    belly: number,
    tintHex: number,
  ): THREE.Mesh => {
    const segs = 10;
    const pos: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];
    const baseCol = new THREE.Color(tintHex);
    const shadeCol = baseCol.clone().multiply(new THREE.Color(0.84, 0.91, 1.0));

    for (let iv = 0; iv <= segs; iv++) {
      const v = iv / segs; // 0 = foot -> 1 = top head
      const mastX = THREE.MathUtils.lerp(pFootMast[0], pHead[0], v);
      const mastY = THREE.MathUtils.lerp(pFootMast[1], pHead[1], v);
      const leechX = THREE.MathUtils.lerp(pFootClew[0], pHead[0], v);
      const leechY = THREE.MathUtils.lerp(pFootClew[1], pHead[1], v);
      // Subtle graceful roach curve on the outer leech edge
      const roach = Math.sin(v * Math.PI) * 0.024 * Math.sign(pFootClew[0] - pFootMast[0]);

      for (let iu = 0; iu <= segs; iu++) {
        const u = iu / segs; // 0 = mast luff -> 1 = outer leech
        const x = THREE.MathUtils.lerp(mastX, leechX + roach, u);
        const y = THREE.MathUtils.lerp(mastY, leechY, u);
        // Realistic wind-filled 3D cloth belly bulge!
        const windCurve = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.96 + 0.04);
        const z = windCurve * belly;
        pos.push(x, y, z);

        // Soft luminous highlight on the windward crest + cool sky shade tucked in the lower hollow
        const lit = 0.55 + 0.45 * v + 0.16 * windCurve;
        const c = shadeCol.clone().lerp(baseCol, THREE.MathUtils.clamp(lit, 0, 1));
        cols.push(c.r, c.g, c.b);
      }
    }
    const stride = segs + 1;
    for (let iv = 0; iv < segs; iv++) {
      for (let iu = 0; iu < segs; iu++) {
        const a = iv * stride + iu;
        const b = (iv + 1) * stride + iu;
        const c = iv * stride + iu + 1;
        const d = (iv + 1) * stride + iu + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = makeAcnhMat({ vertexColors: true, roughness: 0.56, side: THREE.DoubleSide }, 0.05, 0.08);
    return new THREE.Mesh(g, m);
  };

  // Large curving mainsail + sleek billowed jib foresail
  grp.add(buildBillowedSail([0.005, 0.21], [-0.33, 0.21], [0.005, 0.80], 0.078, 0xffffff));
  grp.add(buildBillowedSail([0.035, 0.20], [0.34, 0.17], [0.035, 0.72], 0.064, jibHex));

  // Cute fluttering curved coral masthead pennant
  const penShape = new THREE.Shape();
  penShape.moveTo(0, 0);
  penShape.quadraticCurveTo(-0.07, 0.024, -0.14, 0.006);
  penShape.quadraticCurveTo(-0.06, -0.022, 0, -0.036);
  penShape.closePath();
  const pen = new THREE.Mesh(
    new THREE.ShapeGeometry(penShape, 6),
    makeAcnhMat({ color: flagHex, roughness: 0.5, side: THREE.DoubleSide }),
  );
  pen.position.set(0.02, 0.83, 0);
  grp.add(pen);

  return grp;
}

/**
 * Builds a plump, sculpted heart-oval ACNH Coral Crab Carapace (arched brow, cute subtle side shell notches,
 * smooth rounded cheeks, tapered rear shell — ZERO bare generic spheres!).
 */
export function buildSculptedCrabCarapaceGeo(): THREE.BufferGeometry {
  const uSegs = 32;
  const vSegs = 22;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = top crown pole -> 1 = underside belly seam
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2; // 0 = +X right, PI/2 = +Z front face, -PI/2 = -Z back
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Authentic cute wide heart-oval ACNH crab silhouette:
      // Broader plump front cheeks, gentler tapered rounded back, tiny scalloped lateral rim ridges!
      const frontFullness = 1.0 + 0.11 * Math.max(0, sinT) - 0.08 * Math.max(0, -sinT);
      const sideNotch = 1.0 + 0.035 * Math.pow(Math.abs(cosT), 2.5) * Math.sin(theta * 6.0) * Math.sin(phi);
      const rx = 0.295 * frontFullness * sideNotch;
      const rz = 0.228 * (1.0 - 0.06 * Math.pow(cosT, 2));
      // Flatter tucked underside, plump arched dome top!
      const ry = cosP >= 0 ? 0.185 : 0.132;
      // Subtle raised brow ridge right below the eyes
      const browBump = Math.exp(-Math.pow(sinT - 0.82, 2) * 8.0) * Math.exp(-Math.pow(v - 0.36, 2) * 14.0) * 0.016;

      const x = cosT * sinP * rx;
      const y = 0.195 + cosP * ry + browBump;
      const z = sinT * sinP * rz;

      pos.push(x, y, z);
      // Top-down radial UV mapping onto getCrabCarapaceTextures()
      uvs.push(0.5 + x / 0.66, 0.5 - z / 0.56);

      // Sunlit warm coral crown -> soft peach-cream underside belly transition!
      const topT = THREE.MathUtils.clamp((cosP + 0.35) / 1.35, 0, 1);
      cols.push(
        THREE.MathUtils.lerp(0.95, 1.04, topT),
        THREE.MathUtils.lerp(0.84, 0.98, topT),
        THREE.MathUtils.lerp(0.76, 0.94, topT),
      );
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = (iv + 1) * stride + iu;
      const c = iv * stride + iu + 1;
      const d = (iv + 1) * stride + iu + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  ensureOutwardWinding(geo, 0, 0.195, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single continuous watertight, plump, chubby Pixar/ACNH rounded crab claw with a clean beveled V-shaped
 * pincer notch carved directly into the front-outer tip (100% matching `ref_3d_beach_lobby_v2`!).
 * - `side = -1`: left claw (mirrored cleanly along X)
 * - Features soft creamy-peach inner notch shading + plump rounded pillow thickness all around the V-bite!
 */
export function buildSculptedCrabPincerGeo(side: -1 | 1, _unused = false): THREE.BufferGeometry {
  const thetaSegs = 72;
  const phiSegs = 24;
  const pos: number[] = [];
  const uvs: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];

  // Notch offset slightly upward so the upper pincer lobe & lower thumb lobe have authentic chubby crab asymmetry!
  const notchAngle = 0.12;
  const mouthHalfAng = 0.44; // ~50 deg total crisp V-cut with generously rounded tips & apex!

  const evalClawContour = (theta: number): { r: number; inMouth: number } => {
    // Chubby plump egg/pear contour: narrower rounded wrist at theta = +-PI, fat round pincer head at theta = 0!
    const baseR = 0.168 * (0.94 + 0.15 * Math.cos(theta) - 0.06 * Math.cos(2 * theta));

    // Angular distance to the V-mouth centerline
    let d = Math.atan2(Math.sin(theta - notchAngle), Math.cos(theta - notchAngle));
    const ad = Math.abs(d);

    let r = baseR;
    let inMouth = 0;
    if (ad < mouthHalfAng) {
      const u = ad / mouthHalfAng; // 0 = deepest V-notch apex -> 1 = outer rounded pincer lip
      // Rounded-tip smooth V-cleft profile (crisp bite, pillow-soft rounded inner apex & outer lips!)
      const vFloor = Math.sqrt(u * u + 0.025) / Math.sqrt(1.025);
      const smoothLip = vFloor * vFloor * (3 - 2 * vFloor);
      const cutFactor = 0.30 + 0.70 * Math.pow(smoothLip, 0.78);
      r = baseR * cutFactor;
      inMouth = 1.0 - smoothLip;
    }
    return { r, inMouth };
  };

  for (let ip = 0; ip <= phiSegs; ip++) {
    const v = ip / phiSegs; // 0 = +Z front dome center -> 0.5 = plump rounded outer rim -> 1 = -Z back dome center
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    // Super-plump pillow profile (stays chubby all the way near the rim!)
    const radFrac = Math.pow(Math.max(0, sinP), 0.84);

    for (let it = 0; it <= thetaSegs; it++) {
      const u = it / thetaSegs;
      const theta = -Math.PI + u * Math.PI * 2;
      const { r, inMouth } = evalClawContour(theta);

      // Shift origin near the wrist (-X in canonical space) so the claw extends cleanly outward from the wrist!
      const lx = Math.cos(theta) * r * radFrac + 0.115;
      const ly = Math.sin(theta) * r * radFrac;
      // Plump clay thickness tapering gently inside the V-mouth wall
      const thick = 0.122 * (0.72 + 0.28 * (r / 0.175));
      const lz = cosP * thick;

      pos.push(side * lx, ly, lz);
      uvs.push(0.5 + (lx - 0.115) / 0.38, 0.5 + ly / 0.38);

      // Warm sunlit coral outer shell + soft creamy-peach inner V-mouth highlight + cozy underside AO!
      const topLit = THREE.MathUtils.clamp((ly / 0.18 + 1) * 0.5, 0, 1);
      const rimMask = Math.pow(Math.max(0, sinP), 1.4);
      const mouthPeach = inMouth * rimMask;
      const rCol = THREE.MathUtils.lerp(0.94 + 0.08 * topLit, 1.08, mouthPeach);
      const gCol = THREE.MathUtils.lerp(0.84 + 0.14 * topLit, 1.04, mouthPeach);
      const bCol = THREE.MathUtils.lerp(0.78 + 0.12 * topLit, 0.96, mouthPeach);
      cols.push(rCol, gCol, bCol);
    }
  }

  const stride = thetaSegs + 1;
  for (let ip = 0; ip < phiSegs; ip++) {
    for (let it = 0; it < thetaSegs; it++) {
      const a = ip * stride + it;
      const b = (ip + 1) * stride + it;
      const c = ip * stride + it + 1;
      const d = (ip + 1) * stride + it + 1;
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  ensureOutwardWinding(geo, side * 0.115, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Builds ONE vertex-colored merged 5-petal ACNH coastal wildflower BufferGeometry (1 draw call, batchable!). */
export function buildAcnhWildflowerGeo(petalColor = 0xffe458, centerColor = 0xff9f34): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const pCol = new THREE.Color(petalColor);
  const cCol = new THREE.Color(centerColor);
  const paintGeo = (src: THREE.BufferGeometry, col: THREE.Color) => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = col.r;
      cols[i * 3 + 1] = col.g;
      cols[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  };

  const pBase = new THREE.SphereGeometry(0.055, 7, 5);
  pBase.scale(1.28, 0.44, 0.88);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const g = placeSculptedGeo(pBase, [Math.cos(a) * 0.058, 0.012, Math.sin(a) * 0.058], [0.18 * Math.sin(a), -a, -0.18 * Math.cos(a)]);
    geos.push(paintGeo(g, pCol));
    g.dispose();
  }
  pBase.dispose();

  const cBase = new THREE.SphereGeometry(0.042, 7, 5);
  cBase.scale(1, 0.68, 1);
  const cg = placeSculptedGeo(cBase, [0, 0.025, 0]);
  geos.push(paintGeo(cg, cCol));
  cg.dispose();
  cBase.dispose();

  const merged = mergeSculptedGeos(geos);
  for (const g of geos) g.dispose();
  return merged;
}

/** Builds a cute sculpted 5-petal ACNH coastal wildflower cluster in ONE single merged draw call! */
export function buildAcnhWildflower(petalColor = 0xffe458, centerColor = 0xff9f34): THREE.Group {
  const grp = new THREE.Group();
  const mat = makeAcnhMat({ vertexColors: true, roughness: 0.48 }, 0.08, 0.06);
  grp.add(new THREE.Mesh(buildAcnhWildflowerGeo(petalColor, centerColor), mat));
  return grp;
}

/** Follow a turned profile around a rounded rectangle. The centre of each corner
 * stays fixed as the rim rolls inward, so its width is constant even on the bends.
 * A baked shade and a glaze mask let the clay body and lip share a single draw. */
export function buildCounterRelief(
  w: number, d: number, radius: number,
  profile: readonly (readonly [inset: number, height: number, shade: number, glaze: number])[],
  steps = 5,
): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], finish: number[] = [];
  const indices: number[] = [];
  const ring = (steps + 1) * 4;
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number, glaze: number) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(0.5 + x / w, 0.5 - z / d);
    finish.push(shade, glaze);
  };
  for (let i = 0; i < profile.length; i++) {
    const [inset, y, shade, glaze] = profile[i];
    const lo = profile[Math.max(i - 1, 0)], hi = profile[Math.min(i + 1, profile.length - 1)];
    const slope = (p: readonly number[], q: readonly number[]) => Math.atan2(q[0] - p[0], q[1] - p[1]);
    const angle = i === 0 ? -Math.PI / 2 : i === profile.length - 1 ? Math.PI / 2 :
      (slope(lo, profile[i]) + slope(profile[i], hi)) * 0.5;
    for (let j = 0; j < ring; j++) {
      const corner = Math.floor(j / (steps + 1));
      const a = (corner + (j % (steps + 1)) / steps) * Math.PI / 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      const x = (corner === 1 || corner === 2 ? -1 : 1) * (w / 2 - radius);
      const z = (corner >= 2 ? -1 : 1) * (d / 2 - radius);
      vertex(x + (radius - inset) * dx, y, z + (radius - inset) * dz,
        dx * Math.cos(angle), Math.sin(angle), dz * Math.cos(angle), shade, glaze);
      if (i > 0) {
        const a = (i - 1) * ring + j, b = (i - 1) * ring + (j + 1) % ring;
        indices.push(a, a + ring, b, b, a + ring, b + ring);
      }
    }
  }
  for (const i of [0, profile.length - 1]) {
    const [, y, shade, glaze] = profile[i];
    const centre = positions.length / 3;
    vertex(0, y, 0, 0, i ? 1 : -1, 0, shade, glaze);
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j, b = i * ring + (j + 1) % ring;
      indices.push(centre, i ? b : a, i ? a : b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('finish', new THREE.Float32BufferAttribute(finish, 2));
  geo.setIndex(indices);
  return geo;
}

/** Lathed, rounded section for tiny glazed ceramics and turned wood. */
export function turnCeramic(section: [number, number][], segments = 20): THREE.LatheGeometry {
  return new THREE.LatheGeometry(section.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
