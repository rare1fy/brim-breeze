// Calibrated Parisian Patisserie & Cocktail PBR Material Bank.
// Uses airy rose-cream marble and French dusty-rose mat albedos so porcelain trays, vibrant cocktails,
// and glossy patisserie desserts pop cleanly with soft shadows and zero overexposure.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas } from '../../platform/index';

export interface BakePart {
  geo: THREE.BufferGeometry;
  /** sRGB hex color baked as linear vertex color (matches MeshStandardMaterial color 1:1). */
  color: number;
  /** Optional vertical contact AO [yMin, yMax, bottomMul, topMul] evaluated in local part space before transform. */
  ao?: [number, number, number, number];
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

export interface PlainPart {
  geo: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function buildMatrix(
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number],
): THREE.Matrix4 | null {
  if (!pos && !rot && !scale) return null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  if (rot) q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  m.compose(
    new THREE.Vector3(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0),
    q,
    new THREE.Vector3(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1),
  );
  return m;
}

/** Merges multiple static geometries into ONE vertex-colored BufferGeometry (exact linear RGB + optional vertical AO). */
export function bakeAndMerge(parts: BakePart[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  const tmpCol = new THREE.Color();

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    // Strip extraneous attributes so mergeGeometries never sees attribute mismatch
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') {
        g.deleteAttribute(key);
      }
    }
    const posAttr = g.attributes.position;
    const count = posAttr.count;
    tmpCol.setHex(part.color); // Three.js converts sRGB hex -> linear RGB automatically

    const colors = new Float32Array(count * 3);
    if (part.ao) {
      const [yMin, yMax, botMul, topMul] = part.ao;
      const span = Math.max(1e-4, yMax - yMin);
      for (let i = 0; i < count; i++) {
        const y = posAttr.getY(i);
        const t = Math.max(0, Math.min(1, (y - yMin) / span));
        const ao = botMul + (topMul - botMul) * (t * (2 - t));
        colors[i * 3] = tmpCol.r * ao;
        colors[i * 3 + 1] = tmpCol.g * ao;
        colors[i * 3 + 2] = tmpCol.b * ao;
      }
    } else {
      for (let i = 0; i < count; i++) {
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = buildMatrix(part.pos, part.rot, part.scale);
    if (mat) g.applyMatrix4(mat);
    if (!g.attributes.normal) g.computeVertexNormals();
    prepared.push(g);
  }

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) throw new Error('bakeAndMerge failed');
  return merged;
}

/** Merges multiple same-material geometries into ONE BufferGeometry (position + normal only). */
export function mergePlainParts(parts: PlainPart[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') {
        g.deleteAttribute(key);
      }
    }
    const mat = buildMatrix(part.pos, part.rot, part.scale);
    if (mat) g.applyMatrix4(mat);
    if (!g.attributes.normal) g.computeVertexNormals();
    prepared.push(g);
  }
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) throw new Error('mergePlainParts failed');
  return merged;
}

export interface LiquidUniforms {
  uTime: { value: number };
  uTilt: { value: THREE.Vector2 };
  uBottomColor: { value: THREE.Color };
  uTopColor: { value: THREE.Color };
  uGlowColor: { value: THREE.Color };
}

export function applyVerticalAo(
  geo: THREE.BufferGeometry,
  yMin: number,
  yMax: number,
  bottomMul = 0.74,
  topMul = 1.0,
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const span = Math.max(1e-4, yMax - yMin);
  for (let i = 0; i < count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - yMin) / span));
    const ao = bottomMul + (topMul - bottomMul) * (t * (2 - t));
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Converts a grayscale height canvas into a crisp RGB tangent-space NormalMap texture for real 3D specular edge glints! */
function heightCanvasToNormalTexture(heightCanvas: HTMLCanvasElement, strength = 4.2): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = makeCanvas(w, h);
  const outCtx = outCanvas.getContext('2d')!;
  const out = outCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 1024×1024 Animal Crossing Soft Matte Cream & Pastel-Mint Mosaic Ceramic Tile PBR Trio (Zero Greasy Gloss!). */
export function createMiamiTileTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const cols = 8;
  const rows = 8;
  const tw = size / cols;
  const th = size / rows;
  const grout = 9;

  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cHeight = makeCanvas(size, size);
  const ctxH = cHeight.getContext('2d')!;
  const cRough = makeCanvas(size, size);
  const ctxR = cRough.getContext('2d')!;

  // Clean warm cream-sand tile grout (airy hygienic coastal patisserie tile, zero dirty gray!)
  ctxM.fillStyle = '#e0d8cb';
  ctxM.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#202020';
  ctxH.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#ececec';
  ctxR.fillRect(0, 0, size, size);

  let s = 48271;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tw + grout * 0.5;
      const y = r * th + grout * 0.5;
      const w = tw - grout;
      const h = th - grout;

      // Calm Japanese coastal mosaic: soft dusty sage-mint & warm linen-cream tiles!
      const isMint = (r + c * 3) % 4 === 0 || (r * 2 + c) % 5 === 0;
      const lShift = (rnd() - 0.5) * 3.5;

      const grad = ctxM.createRadialGradient(
        x + w * 0.45,
        y + h * 0.42,
        w * 0.08,
        x + w * 0.5,
        y + h * 0.5,
        w * 0.78,
      );
      if (isMint) {
        const mh = 164 + (rnd() - 0.5) * 4;
        const ml = 80 + lShift * 0.7;
        grad.addColorStop(0, `hsl(${mh}, 50%, ${ml + 4}%)`);
        grad.addColorStop(0.72, `hsl(${mh}, 46%, ${ml}%)`);
        grad.addColorStop(1, `hsl(${mh}, 40%, ${ml - 4}%)`);
      } else {
        const ch = 42 + (rnd() - 0.5) * 3;
        const cl = 95 + lShift * 0.4;
        grad.addColorStop(0, `hsl(${ch}, 26%, ${Math.min(98, cl + 2)}%)`);
        grad.addColorStop(0.72, `hsl(${ch}, 24%, ${cl}%)`);
        grad.addColorStop(1, `hsl(${ch - 1}, 22%, ${cl - 3.5}%)`);
      }

      ctxM.fillStyle = grad;
      ctxM.beginPath();
      ctxM.roundRect(x, y, w, h, 14);
      ctxM.fill();

      // Gentle soft pillow bevel (tactile clay tile, NOT mirror-shiny plastic!)
      const hGrad = ctxH.createRadialGradient(x + w * 0.5, y + h * 0.5, w * 0.16, x + w * 0.5, y + h * 0.5, w * 0.72);
      hGrad.addColorStop(0, '#f4f4f4');
      hGrad.addColorStop(0.72, '#e2e2e2');
      hGrad.addColorStop(0.90, '#aaaaaa');
      hGrad.addColorStop(1, '#444444');
      ctxH.fillStyle = hGrad;
      ctxH.beginPath();
      ctxH.roundRect(x, y, w, h, 14);
      ctxH.fill();

      const rVal = 148 + Math.floor(rnd() * 34); // silky matte stoneware ceramic!
      ctxR.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      ctxR.beginPath();
      ctxR.roundRect(x + 3, y + 3, w - 6, h - 6, 12);
      ctxR.fill();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = heightCanvasToNormalTexture(cHeight, 2.2);

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, normalMap, roughnessMap };
}

/** 512×512 Calm Warm Oat-Linen Vertical Beadboard Wood Plank Wall (clean architectural contrast, zero cyan glare!). */
export function createIndigoWallTileTexture(): THREE.CanvasTexture {
  const size = 512;
  const planks = 6;
  const pw = size / planks;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(0, 0, size, size);

  let s = 19773;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const tone = (rnd() - 0.5) * 1.4;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, `hsl(40, 20%, ${92 + tone}%)`);
    g.addColorStop(0.14, `hsl(40, 22%, ${96.5 + tone}%)`);
    g.addColorStop(0.84, `hsl(40, 20%, ${95 + tone}%)`);
    g.addColorStop(1, `hsl(39, 18%, ${90.5 + tone}%)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, size);

    // Subtle crisp warm seam between clean painted ivory-cream beadboard planks (zero dirty gray grain!)
    ctx.fillStyle = '#ded4c4';
    ctx.fillRect(x, 0, 3.0, size);
    ctx.fillStyle = 'rgba(255, 254, 250, 0.82)';
    ctx.fillRect(x + 3.0, 0, 2.4, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 256×256 Cute Matte Chocolate-Brown Vinyl LP Record Texture with Apricot-Peach ACNH Center Sticker! */
export function createVinylDiscTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#3d2d25';
  ctx.fillRect(0, 0, size, size);

  // Soft warm matte cocoa vinyl tone with gentle diagonal satin sheen
  const sheen = ctx.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(0, '#362720');
  sheen.addColorStop(0.32, '#513c32');
  sheen.addColorStop(0.50, '#362720');
  sheen.addColorStop(0.72, '#574238');
  sheen.addColorStop(1, '#34251e');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
  ctx.fill();

  // Concentric cute stylized vinyl grooves
  for (let r = 46; r < cx - 5; r += 4.2) {
    ctx.strokeStyle = r % 12 < 4.2 ? 'rgba(255, 240, 224, 0.16)' : 'rgba(34, 22, 16, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Cheerful apricot-peach ACNH center label with cream ring & leaf-mint wedge (makes spin super readable!)
  const lblG = ctx.createRadialGradient(cx - 5, cy - 5, 4, cx, cy, 42);
  lblG.addColorStop(0, '#ffc7a0');
  lblG.addColorStop(0.72, '#f49a6c');
  lblG.addColorStop(1, '#dc7b52');
  ctx.fillStyle = lblG;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.arc(cx, cy, 35, 0, Math.PI * 2);
  ctx.stroke();

  // Cute mint-cream crescent accent so player sees the vinyl spinning gently in real time!
  ctx.fillStyle = '#fff6df';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, -0.4, 1.35);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();

  // Cream spindle hole
  ctx.fillStyle = '#fff8ec';
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5c4134';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 256×256 Soft Carved Pale-Birch Board Pocket Texture with rich warm recessed wooden pocket shadow! */
export function createCoasterPocketTexture(woodSource: HTMLCanvasElement): THREE.CanvasTexture {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(woodSource, 0, 0, size, size);

  // Clean carved creamy-maple wooden pocket recess (matches NB3 ACNH carved board!):
  // Soft warm rosy-peach inner shadow on top/left walls + sunlit cream catch-light on bottom/right!
  ctx.fillStyle = 'rgba(202, 152, 114, 0.14)';
  ctx.fillRect(0, 0, size, size);

  const edgeW = 46;
  const drawShadeEdge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, a0: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(176, 128, 92, ${a0})`);
    g.addColorStop(0.42, `rgba(196, 150, 112, ${a0 * 0.42})`);
    g.addColorStop(1, 'rgba(196, 150, 112, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  const drawLitEdge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, a0: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(255, 251, 245, ${a0})`);
    g.addColorStop(1, 'rgba(255, 251, 245, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  drawShadeEdge(0, 0, 0, edgeW, 0, 0, size, edgeW, 0.44);
  drawShadeEdge(0, 0, edgeW, 0, 0, 0, edgeW, size, 0.34);
  drawLitEdge(0, size, 0, size - 28, 0, size - 28, size, 28, 0.48);
  drawLitEdge(size, 0, size - 28, 0, size - 28, 0, 28, size, 0.38);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 256×128 Perforated Dark-Bronze Brass Bar Drip Mat Texture (matches NB3 Miami bar mat!). */
export function createPerforatedBrassTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c89248';
  ctx.fillRect(0, 0, w, h);

  // Dark bronze perforated lattice holes
  for (let y = 10; y < h - 8; y += 12) {
    for (let x = 10; x < w - 8; x += 12) {
      ctx.fillStyle = '#472d16';
      ctx.beginPath();
      ctx.roundRect(x, y, 7, 7, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 228, 170, 0.35)';
      ctx.fillRect(x, y + 7, 7, 1.2);
    }
  }
  ctx.strokeStyle = '#e8b96a';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Injects Animal Crossing Soft Airy Sky-Blue Shadow Lift + Matte Velvet Wrap (ZERO oily sheen or purple gloom!). */
function enhanceSoftFoodPbr(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rimIntensity = 0.08,
  skyShadow = 0.10,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float lum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float shadowMask = 1.0 - smoothstep(0.05, 0.42, lum);
        // Clean breezy sky-blue shadow tint (Nintendo Animal Crossing daylight feel!)
        vec3 airySky = vec3(0.08, 0.15, 0.22) * shadowMask * ${skyShadow.toFixed(3)};
        // Subtle soft matte clay rim (keeps chibi shapes cute & plump, never greasy!)
        vec3 velvetRim = vec3(1.0, 0.98, 0.94) * fres * ${rimIntensity.toFixed(3)};
        gl_FragColor.rgb += airySky + velvetRim;
      }
      #include <dithering_fragment>
      `,
    );
  };
}

/** Upgrades transparent glass into clean airy daylight crystal (crisp white edge, zero greasy orange glare!). */
function enhanceCrystalGlass(
  mat: THREE.MeshPhysicalMaterial,
  baseOpacity: number,
  edgeOpacity: number,
  rimBoost = 0.32,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float ndv = abs(dot(N, V));
        float fres = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.5);
        gl_FragColor.a = clamp(mix(${baseOpacity.toFixed(3)}, ${edgeOpacity.toFixed(3)}, fres), 0.05, 0.86);
        gl_FragColor.rgb += vec3(0.96, 0.99, 1.0) * fres * ${rimBoost.toFixed(3)};
      }
      #include <dithering_fragment>
      `,
    );
  };
}

/** 512×512 Natural Pale Nordic Birch / Maple Wood Grain Texture Pair (matte Animal Crossing island timber!). */
export function createHoneyWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cBump = makeCanvas(size, size);
  const ctxB = cBump.getContext('2d')!;

  // Clean silky rosy-peach Japanese white-oak / pale maple wood (Hue ~30° peach-blonde, ZERO yellow-mustard!)
  ctxM.fillStyle = '#f5dec6';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  let s = 9187;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Soft broad sunlit wood plank tone variation (silky Japanese pale oak feel!)
  for (let band = 0; band < 10; band++) {
    const by = (band / 10) * size;
    const bh = size / 10;
    ctxM.fillStyle = band % 2 === 0 ? 'rgba(255, 249, 242, 0.22)' : 'rgba(222, 182, 146, 0.14)';
    ctxM.fillRect(0, by, size, bh);
  }

  for (let i = 0; i < 160; i++) {
    const y0 = (i / 160) * size;
    const dark = i % 3 === 0;
    ctxM.strokeStyle = dark
      ? `rgba(206, 162, 126, ${0.18 + rnd() * 0.14})`
      : `rgba(255, 250, 244, ${0.26 + rnd() * 0.16})`;
    ctxM.lineWidth = 1.6 + rnd() * 3.0;
    ctxM.beginPath();
    const amp = 1.2 + rnd() * 3.8;
    const freq = 1 + Math.floor(rnd() * 2);
    const phase = rnd() * Math.PI * 2;
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin((x / size) * Math.PI * 2 * freq + phase) * amp;
      if (x === 0) ctxM.moveTo(x, yy);
      else ctxM.lineTo(x, yy);
    }
    ctxM.stroke();

    ctxB.strokeStyle = dark ? 'rgba(112,112,112,0.18)' : 'rgba(148,148,148,0.16)';
    ctxB.lineWidth = 1.2;
    ctxB.stroke();
  }

  for (let p = 1; p < 4; p++) {
    const py = (p / 4) * size;
    ctxM.fillStyle = 'rgba(208, 168, 134, 0.14)';
    ctxM.fillRect(0, py - 0.8, size, 1.6);
    ctxB.fillStyle = '#707070';
    ctxB.fillRect(0, py - 0.8, size, 1.6);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/** Soft exponential radial glow texture for zero-artifact neon & fairy-light bloom halos. */
export function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 255, 255, 0.58)');
  g.addColorStop(0.62, 'rgba(255, 255, 255, 0.14)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 100% Seamless Parisian Rose-Cream Calacatta Marble countertop (kept as fallback). */
export function createMarbleTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;

  // Uniform airy warm blush-cream base (NO directional gradient -> zero rectangular tiling seams!)
  ctx.fillStyle = '#e0cfc7';
  ctx.fillRect(0, 0, size, size);

  // Soft mineral clouds drawn with 3×3 toroidal wrapping so edges match seamlessly
  for (let i = 0; i < 24; i++) {
    const cx = (i * 173 + 41) % size;
    const cy = (i * 251 + 79) % size;
    const r = 72 + ((i * 43) % 118);
    const col0 = i % 2 === 0 ? 'rgba(186, 154, 144, 0.17)' : 'rgba(248, 238, 232, 0.24)';
    const col1 = 'rgba(224, 207, 199, 0)';
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const px = cx + dx * size;
        const py = cy + dy * size;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, 6, px, py, r);
        g.addColorStop(0, col0);
        g.addColorStop(1, col1);
        ctx.fillStyle = g;
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
  }

  // Periodic diagonal marble veins (exact toroidal wrap at y=0 and y=size -> invisible seams)
  const drawPeriodicVein = (
    xStart: number,
    slopeDir: 1 | -1,
    amp1: number,
    k1: number,
    phase1: number,
    amp2: number,
    k2: number,
    phase2: number,
    color: string,
    width: number,
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const steps = 64;
    for (let shift = -1; shift <= 1; shift++) {
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const y = t * size;
        const wobble =
          Math.sin(t * Math.PI * 2 * k1 + phase1) * amp1 +
          Math.sin(t * Math.PI * 2 * k2 + phase2) * amp2;
        const x = xStart + shift * size + slopeDir * t * size + wobble;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };

  drawPeriodicVein(60, 1, 26, 2, 0.4, 10, 5, 1.3, 'rgba(164, 132, 122, 0.24)', 5.2);
  drawPeriodicVein(230, 1, 22, 3, 2.1, 9, 6, 0.7, 'rgba(154, 120, 112, 0.20)', 3.2);
  drawPeriodicVein(390, 1, 30, 2, 4.0, 12, 4, 2.5, 'rgba(214, 174, 116, 0.24)', 1.7);
  drawPeriodicVein(140, 1, 18, 3, 1.1, 7, 7, 3.2, 'rgba(248, 240, 234, 0.34)', 2.4);
  drawPeriodicVein(315, 1, 20, 2, 5.2, 8, 5, 0.2, 'rgba(218, 180, 124, 0.20)', 1.3);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 2.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(116, 86, 58, 0.28)');
  g.addColorStop(0.58, 'rgba(132, 102, 72, 0.12)');
  g.addColorStop(1, 'rgba(132, 102, 72, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMicroGrainTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = 1337;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = 104 + ((s >>> 24) & 45);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createSloshLiquidMaterial(
  bottomHex: string,
  topHex: string,
  glowHex: string,
  liquidYMin: number,
  liquidYMax: number,
): { mat: THREE.ShaderMaterial; uniforms: LiquidUniforms } {
  const uniforms: LiquidUniforms = {
    uTime: { value: 0 },
    uTilt: { value: new THREE.Vector2(0, 0) },
    uBottomColor: { value: new THREE.Color(bottomHex) },
    uTopColor: { value: new THREE.Color(topHex) },
    uGlowColor: { value: new THREE.Color(glowHex) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uYMin: { value: liquidYMin },
      uYMax: { value: liquidYMax },
    },
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uTilt;
      uniform float uYMin;
      uniform float uYMax;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 p = position;
        float h = clamp((p.y - uYMin) / max(0.001, uYMax - uYMin), 0.0, 1.0);
        float slosh = (p.x * uTilt.x + p.z * uTilt.y) * smoothstep(0.32, 1.0, h);
        float ripple = sin(uTime * 5.2 + p.x * 26.0 + p.z * 21.0) * 0.005 * smoothstep(0.6, 1.0, h);
        p.y += clamp(slosh, -0.048, 0.048) + ripple;

        vH = h;
        vLocalPos = p;
        vec4 worldPos = modelMatrix * vec4(p, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBottomColor;
      uniform vec3 uTopColor;
      uniform vec3 uGlowColor;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(-0.26, 0.62, -0.74)); // Backlit Golden Sunset Sun!
        vec3 H = normalize(L + V);
        vec3 Lfront = normalize(vec3(-0.35, 0.78, 0.55));
        vec3 Hfront = normalize(Lfront + V);

        float ndl = clamp(dot(N, Lfront) * 0.48 + 0.54, 0.0, 1.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        float backlight = pow(max(dot(V, -L), 0.0), 2.8) * 0.36;
        float spec = pow(max(dot(N, H), 0.0), 72.0) * 0.62 + pow(max(dot(N, Hfront), 0.0), 56.0) * 0.40;

        vec3 baseCol = mix(uBottomColor, uTopColor, smoothstep(0.0, 0.90, vH));
        float bub = sin(vLocalPos.x * 65.0 + vLocalPos.z * 55.0) * sin(vLocalPos.y * 80.0 - uTime * 3.8);
        float sparkle = smoothstep(0.92, 0.995, bub) * 0.34;

        float meniscus = smoothstep(0.84, 1.0, vH);
        // Luminous juicy jewel-like cocktail clarity (fresh dopamine shine, zero chalky wash!)
        vec3 col = baseCol * (0.64 + 0.56 * ndl + backlight * 0.72 + meniscus * 0.28);
        col += uGlowColor * (fresnel * 0.28 + sparkle * 1.15);
        col += vec3(1.0, 0.96, 0.88) * spec * 1.25;

        float alpha = mix(0.96, 0.90, fresnel * 0.20);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  return { mat, uniforms };
}

export interface SalonMaterialBank {
  marbleTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  grainTex: THREE.CanvasTexture;
  glowTex: THREE.CanvasTexture;
  tileTex: THREE.CanvasTexture;
  woodTex: THREE.CanvasTexture;
  glass: THREE.MeshPhysicalMaterial;
  frostedCloche: THREE.MeshPhysicalMaterial;
  ice: THREE.MeshPhysicalMaterial;
  gold: THREE.MeshStandardMaterial;
  roseGold: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  porcelain: THREE.MeshStandardMaterial;
  porcelainPlain: THREE.MeshStandardMaterial;
  porcelainInner: THREE.MeshStandardMaterial;
  trayPorcelain: THREE.MeshStandardMaterial;
  matteDessert: THREE.MeshStandardMaterial;
  glossyDessert: THREE.MeshPhysicalMaterial;
  garnishMat: THREE.MeshPhysicalMaterial;
  envMatte: THREE.MeshStandardMaterial;
  tileCounter: THREE.MeshPhysicalMaterial;
  tileWall: THREE.MeshPhysicalMaterial;
  honeyWood: THREE.MeshStandardMaterial;
  honeyWoodDark: THREE.MeshStandardMaterial;
  brassDripMat: THREE.MeshStandardMaterial;
  frostedBottleAqua: THREE.MeshPhysicalMaterial;
  frostedBottleRose: THREE.MeshPhysicalMaterial;
  neonCoral: THREE.MeshBasicMaterial;
  neonAqua: THREE.MeshBasicMaterial;
  neonFlamingo: THREE.MeshBasicMaterial;
  lanternGlow: THREE.MeshBasicMaterial;
  lanternIron: THREE.MeshStandardMaterial;
  vinylDisc: THREE.MeshPhysicalMaterial;
  musicNoteGlow: THREE.MeshBasicMaterial;
  cream: THREE.MeshStandardMaterial;
  strawberryGlaze: THREE.MeshPhysicalMaterial;
  caramelGlaze: THREE.MeshPhysicalMaterial;
  custard: THREE.MeshStandardMaterial;
  sponge: THREE.MeshStandardMaterial;
  pinkCream: THREE.MeshStandardMaterial;
  matchaGlaze: THREE.MeshPhysicalMaterial;
  matchaSponge: THREE.MeshStandardMaterial;
  chocoSponge: THREE.MeshStandardMaterial;
  roseFrosting: THREE.MeshStandardMaterial;
  leafGreen: THREE.MeshStandardMaterial;
  limeGreen: THREE.MeshStandardMaterial;
  peachSlice: THREE.MeshStandardMaterial;
  whiteChoco: THREE.MeshStandardMaterial;
  cherryStem: THREE.MeshStandardMaterial;
  coasterBase: THREE.MeshStandardMaterial;
  coasterHover: THREE.MeshStandardMaterial;
  coasterPackGlow: THREE.MeshStandardMaterial;
  marbleTable: THREE.MeshStandardMaterial;
  boardMat: THREE.MeshStandardMaterial;
  dockBase: THREE.MeshStandardMaterial;
}

export function createSalonMaterials(): SalonMaterialBank {
  const marbleTex = createMarbleTexture();
  const shadowTex = createSoftShadowTexture();
  const grainTex = createMicroGrainTexture();
  const glowTex = createGlowTexture();
  const tileSet = createMiamiTileTextures();
  const wallTileMap = createIndigoWallTileTexture();
  const vinylTex = createVinylDiscTexture();
  const woodSet = createHoneyWoodTextures();
  const pocketTex = createCoasterPocketTexture(woodSet.map.image as HTMLCanvasElement);
  const brassDripTex = createPerforatedBrassTexture();

  wallTileMap.repeat.set(3.2, 0.9);
  const wallTileNorm = tileSet.normalMap.clone();
  wallTileNorm.needsUpdate = true;
  wallTileNorm.repeat.set(3.2, 0.9);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6fdff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.10,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.72,
    depthWrite: false,
  });
  enhanceCrystalGlass(glassMat, 0.055, 0.42, 0.22);

  const clocheMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 0.65,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.80,
    depthWrite: false,
  });
  enhanceCrystalGlass(clocheMat, 0.065, 0.46, 0.26);

  const trayPorcelainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.40,
  });
  enhanceSoftFoodPbr(trayPorcelainMat, 0.06, 0.09);

  const matteDessertMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.30,
  });
  enhanceSoftFoodPbr(matteDessertMat, 0.09, 0.10);

  const glossyDessertMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.17,
    metalness: 0.0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.10,
    vertexColors: true,
    envMapIntensity: 0.85,
  });
  enhanceSoftFoodPbr(glossyDessertMat, 0.10, 0.08);

  const tileCounterMat = new THREE.MeshPhysicalMaterial({
    map: tileSet.map,
    normalMap: tileSet.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: tileSet.roughnessMap,
    roughness: 0.85,
    metalness: 0.0,
    clearcoat: 0.12,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.42,
  });
  enhanceSoftFoodPbr(tileCounterMat, 0.05, 0.08);

  const tileWallMat = new THREE.MeshPhysicalMaterial({
    map: wallTileMap,
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.0,
    clearcoat: 0.0,
    envMapIntensity: 0.32,
  });
  enhanceSoftFoodPbr(tileWallMat, 0.04, 0.08);

  const honeyWoodMat = new THREE.MeshStandardMaterial({
    map: woodSet.map,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.008,
    color: 0xfaeadb,
    roughness: 0.62,
    metalness: 0.0,
    envMapIntensity: 0.34,
  });
  enhanceSoftFoodPbr(honeyWoodMat, 0.04, 0.05);

  const honeyWoodDarkMat = new THREE.MeshStandardMaterial({
    map: woodSet.map,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.009,
    color: 0xe9c9ab,
    roughness: 0.66,
    metalness: 0.0,
    envMapIntensity: 0.28,
  });
  enhanceSoftFoodPbr(honeyWoodDarkMat, 0.03, 0.05);

  const coasterBaseMat = new THREE.MeshStandardMaterial({
    map: pocketTex,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.006,
    color: 0xf6e4d2,
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.26,
  });
  enhanceSoftFoodPbr(coasterBaseMat, 0.03, 0.04);

  // Raised chunky milky-cream carved wooden puzzle tray slab (brighter & cleaner than the outer peach-oak table!)
  const raisedBoardMat = new THREE.MeshStandardMaterial({
    map: woodSet.map,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.006,
    color: 0xfff8f0,
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  enhanceSoftFoodPbr(raisedBoardMat, 0.05, 0.05);

  return {
    marbleTex,
    shadowTex,
    grainTex,
    glowTex,
    tileTex: tileSet.map,
    woodTex: woodSet.map,
    glass: glassMat,
    frostedCloche: clocheMat,
    ice: new THREE.MeshPhysicalMaterial({
      color: 0xeefbff,
      transparent: true,
      opacity: 0.66,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.50,
      envMapIntensity: 0.82,
    }),
    // Smooth clean milky-maple carved pocket chamfer lip (blends naturally into the raised maple tray!)
    gold: new THREE.MeshStandardMaterial({
      color: 0xf9ebdc,
      metalness: 0.0,
      roughness: 0.54,
      envMapIntensity: 0.34,
    }),
    // Crisp warm biscuit-cream ceramic rim for serving plates (gives plates crisp outline!)
    roseGold: new THREE.MeshStandardMaterial({
      color: 0xf0e4d2,
      metalness: 0.0,
      roughness: 0.42,
      envMapIntensity: 0.36,
    }),
    // Cozy pastel peach-terracotta ceramic finish (replaces shiny copper!)
    copper: new THREE.MeshStandardMaterial({
      color: 0xe8997c,
      metalness: 0.02,
      roughness: 0.60,
      envMapIntensity: 0.38,
    }),
    porcelain: new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      roughness: 0.40,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.42,
    }),
    porcelainPlain: new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      roughness: 0.40,
      metalness: 0.0,
      envMapIntensity: 0.42,
    }),
    porcelainInner: new THREE.MeshStandardMaterial({
      color: 0xece1d0,
      roughness: 0.56,
      metalness: 0.0,
      envMapIntensity: 0.30,
    }),
    trayPorcelain: trayPorcelainMat,
    matteDessert: matteDessertMat,
    glossyDessert: glossyDessertMat,
    garnishMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.18,
      vertexColors: true,
      envMapIntensity: 0.52,
    }),
    envMatte: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.32,
    }),
    tileCounter: tileCounterMat,
    tileWall: tileWallMat,
    honeyWood: honeyWoodMat,
    honeyWoodDark: honeyWoodDarkMat,
    brassDripMat: new THREE.MeshStandardMaterial({
      map: brassDripTex,
      metalness: 0.05,
      roughness: 0.62,
      envMapIntensity: 0.35,
    }),
    frostedBottleAqua: new THREE.MeshPhysicalMaterial({
      color: 0x8be2d8,
      transparent: true,
      opacity: 0.86,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.68,
    }),
    frostedBottleRose: new THREE.MeshPhysicalMaterial({
      color: 0xfba8be,
      transparent: true,
      opacity: 0.86,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.68,
    }),
    // Soft non-blinding ACNH pastel indicator accents (zero neon washout!)
    neonCoral: new THREE.MeshBasicMaterial({ color: 0xffa69e }),
    neonAqua: new THREE.MeshBasicMaterial({ color: 0x88dec8 }),
    neonFlamingo: new THREE.MeshBasicMaterial({ color: 0xffb2c6 }),
    lanternGlow: new THREE.MeshBasicMaterial({ color: 0xffe394 }),
    lanternIron: new THREE.MeshStandardMaterial({
      color: 0x95dec8, // ACNH pastel mint suitcase shell!
      metalness: 0.0,
      roughness: 0.56,
      envMapIntensity: 0.36,
    }),
    vinylDisc: new THREE.MeshPhysicalMaterial({
      map: vinylTex,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.55,
    }),
    musicNoteGlow: new THREE.MeshBasicMaterial({ color: 0xff9b82 }),
    cream: new THREE.MeshStandardMaterial({
      color: 0xfff5e4,
      roughness: 0.56,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.34,
    }),
    strawberryGlaze: new THREE.MeshPhysicalMaterial({
      color: 0xe6445e,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.42,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.62,
    }),
    caramelGlaze: new THREE.MeshPhysicalMaterial({
      color: 0x8d4214,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.65,
    }),
    custard: new THREE.MeshStandardMaterial({
      color: 0xf9c654,
      roughness: 0.44,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.36,
    }),
    sponge: new THREE.MeshStandardMaterial({
      color: 0xeab66a,
      roughness: 0.84,
      bumpMap: grainTex,
      bumpScale: 0.010,
      vertexColors: true,
      envMapIntensity: 0.28,
    }),
    pinkCream: new THREE.MeshStandardMaterial({
      color: 0xfb90ae,
      roughness: 0.52,
      metalness: 0.0,
      envMapIntensity: 0.32,
    }),
    matchaGlaze: new THREE.MeshPhysicalMaterial({
      color: 0x62b462,
      roughness: 0.36,
      clearcoat: 0.25,
      clearcoatRoughness: 0.22,
      vertexColors: true,
      envMapIntensity: 0.45,
    }),
    matchaSponge: new THREE.MeshStandardMaterial({
      color: 0x76c274,
      roughness: 0.78,
      bumpMap: grainTex,
      bumpScale: 0.010,
      vertexColors: true,
      envMapIntensity: 0.30,
    }),
    chocoSponge: new THREE.MeshStandardMaterial({
      color: 0x693e28,
      roughness: 0.80,
      bumpMap: grainTex,
      bumpScale: 0.011,
      vertexColors: true,
      envMapIntensity: 0.28,
    }),
    roseFrosting: new THREE.MeshStandardMaterial({
      color: 0xf7a2be,
      roughness: 0.52,
      metalness: 0.0,
      vertexColors: true,
      envMapIntensity: 0.34,
    }),
    leafGreen: new THREE.MeshStandardMaterial({
      color: 0x5ab858,
      roughness: 0.58,
      envMapIntensity: 0.32,
    }),
    limeGreen: new THREE.MeshStandardMaterial({
      color: 0x8ad65a,
      roughness: 0.48,
    }),
    peachSlice: new THREE.MeshStandardMaterial({
      color: 0xffa668,
      roughness: 0.46,
    }),
    whiteChoco: new THREE.MeshStandardMaterial({
      color: 0xfff2dc,
      roughness: 0.42,
      envMapIntensity: 0.36,
    }),
    cherryStem: new THREE.MeshStandardMaterial({
      color: 0x56843c,
      roughness: 0.62,
    }),
    coasterBase: coasterBaseMat,
    coasterHover: new THREE.MeshStandardMaterial({
      map: pocketTex,
      color: 0x9cf0dc,
      emissive: 0x4ecfb4,
      emissiveIntensity: 0.52,
      roughness: 0.52,
    }),
    coasterPackGlow: new THREE.MeshStandardMaterial({
      color: 0xffe48c,
      emissive: 0xf5be42,
      emissiveIntensity: 0.56,
      roughness: 0.48,
    }),
    marbleTable: new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.34,
    }),
    boardMat: raisedBoardMat,
    dockBase: new THREE.MeshStandardMaterial({
      color: 0xe6c8a0,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.30,
    }),
  };
}
