// Calibrated Parisian Patisserie & Cocktail PBR Material Bank.
// Uses airy rose-cream marble and French dusty-rose mat albedos so porcelain trays, vibrant cocktails,
// and glossy patisserie desserts pop cleanly with soft shadows and zero overexposure.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas } from '../../platform/index';

/**
 * Soft-clay diffuse for every Standard/Physical material (after Valve's illustrative shading: wrap the
 * lit side and warm the terminator). Halftones open up into a broad lit area, the falloff stays pinned at
 * N·L = 0 so it lines up with the shadow map, and the narrow band next to the terminator goes slightly
 * warm (the red-orange edge of skin / clay) instead of sliding into grey.
 */
let softClayInstalled = false;
function installSoftClayDiffuse(): void {
  if (softClayInstalled) return;
  softClayInstalled = true;
  const key = 'vec3 irradiance = dotNL * directLight.color;';
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (chunk.includes(key)) {
    THREE.ShaderChunk.lights_physical_pars_fragment = chunk.replace(
      key,
      /* glsl */ `float softNL = mix( dotNL, pow( max( dotNL, 0.0 ), 0.76 ), 0.34 );
	float termBand = smoothstep( 0.0, 0.18, dotNL ) * ( 1.0 - smoothstep( 0.18, 0.52, dotNL ) );
	vec3 irradiance = softNL * directLight.color * mix( vec3( 1.0 ), vec3( 1.07, 1.02, 0.96 ), termBand );`,
    );
  }
  // Airy ACNH sunlit cast shadows: keep grounded 3D shadow silhouette while preventing pitch-dark muddy shadow blobs
  // across milk-white porcelain trays, cream cooler lids & wood!
  const shadowKey =
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const beginChunk = THREE.ShaderChunk.lights_fragment_begin;
  if (beginChunk.includes(shadowKey)) {
    THREE.ShaderChunk.lights_fragment_begin = beginChunk.replace(
      shadowKey,
      'directLight.color *= ( directLight.visible && receiveShadow ) ? mix( 0.105, 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) ) : 1.0;',
    );
  }
}

/** Ambient-occlusion darkening that keeps chroma: scale down, then push saturation back up a little,
 *  so occluded colour goes deeper instead of greyer ("never mix black into the local colour"). */
function occludeColor(r: number, g: number, b: number, ao: number, out: [number, number, number]): void {
  const soft = 1 - (1 - ao) * 0.55;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const satBoost = 1 + (1 - soft) * 1.6;
  out[0] = Math.max(0, (lum + (r - lum) * satBoost) * soft);
  out[1] = Math.max(0, (lum + (g - lum) * satBoost) * soft);
  out[2] = Math.max(0, (lum + (b - lum) * satBoost) * soft);
}
const occTmp: [number, number, number] = [0, 0, 0];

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
        occludeColor(tmpCol.r, tmpCol.g, tmpCol.b, ao, occTmp);
        colors[i * 3] = occTmp[0];
        colors[i * 3 + 1] = occTmp[1];
        colors[i * 3 + 2] = occTmp[2];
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
    const ao = 1 - (1 - (bottomMul + (topMul - bottomMul) * (t * (2 - t)))) * 0.55;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao;
    colors[i * 3 + 2] = ao;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Converts a grayscale height canvas into a crisp RGB tangent-space NormalMap texture for real 3D specular edge glints! */
export function heightCanvasToNormalTexture(heightCanvas: HTMLCanvasElement, strength = 4.2): THREE.CanvasTexture {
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

/** Deterministic LCG so every canvas texture is identical run to run. */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Soft wavy grain streak across a plank (low contrast, broad: stylised timber, not laminate pinstripes). */
function strokeGrain(
  ctx: CanvasRenderingContext2D,
  vertical: boolean,
  along: number,
  across: number,
  amp: number,
  freq: number,
  phase: number,
  width: number,
  style: string,
): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let t = 0; t <= along; t += 12) {
    const off = across + Math.sin((t / along) * Math.PI * 2 * freq + phase) * amp;
    if (t === 0) {
      if (vertical) ctx.moveTo(off, t);
      else ctx.moveTo(t, off);
    } else if (vertical) ctx.lineTo(off, t);
    else ctx.lineTo(t, off);
  }
  ctx.stroke();
}

/**
 * 512×512 warm honey-wood deck planks for the counter top (one texture tile = 2.4 world units, 5 planks).
 * Mid-value on purpose: the pale maple puzzle board has to read clearly lighter than the counter it sits on.
 */
export function createCounterPlankTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const planks = 5;
  const ph = size / planks;
  const gap = 5;

  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cHeight = makeCanvas(size, size);
  const ctxH = cHeight.getContext('2d')!;
  const cRough = makeCanvas(size, size);
  const ctxR = cRough.getContext('2d')!;

  ctxM.fillStyle = '#8a5a3c';
  ctxM.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#101010';
  ctxH.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#c8c8c8';
  ctxR.fillRect(0, 0, size, size);

  const rnd = seededRandom(48271);
  for (let p = 0; p < planks; p++) {
    const y = p * ph + gap * 0.5;
    const h = ph - gap;
    // One butt joint per plank, staggered, so the deck reads as boards rather than stripes.
    const joint = Math.floor((0.18 + ((p * 0.37) % 1) * 0.64) * size);
    for (const [x0, x1] of [
      [0, joint - gap * 0.5],
      [joint + gap * 0.5, size],
    ] as Array<[number, number]>) {
      const hue = 25 + (rnd() - 0.5) * 4;
      const light = 67 + (rnd() - 0.5) * 6;
      // Environment stays mid-chroma (~40%) so the desserts own the high-chroma budget
      const sat = 40 + (rnd() - 0.5) * 6;
      const g = ctxM.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `hsl(${hue}, ${sat}%, ${light + 3}%)`);
      g.addColorStop(0.5, `hsl(${hue}, ${sat}%, ${light}%)`);
      g.addColorStop(1, `hsl(${hue - 1}, ${sat + 2}%, ${light - 4}%)`);
      ctxM.fillStyle = g;
      ctxM.fillRect(x0, y, x1 - x0, h);

      const hg = ctxH.createLinearGradient(0, y, 0, y + h);
      hg.addColorStop(0, '#9a9a9a');
      hg.addColorStop(0.12, '#e8e8e8');
      hg.addColorStop(0.88, '#e8e8e8');
      hg.addColorStop(1, '#9a9a9a');
      ctxH.fillStyle = hg;
      ctxH.fillRect(x0, y, x1 - x0, h);
    }
    ctxM.save();
    ctxM.beginPath();
    ctxM.rect(0, y, size, h);
    ctxM.clip();
    for (let k = 0; k < 5; k++) {
      const dark = k % 2 === 0;
      strokeGrain(
        ctxM,
        false,
        size,
        y + h * (0.12 + rnd() * 0.76),
        2 + rnd() * 5,
        1 + Math.floor(rnd() * 2),
        rnd() * Math.PI * 2,
        3 + rnd() * 7,
        dark ? `rgba(150, 88, 52, ${0.10 + rnd() * 0.08})` : `rgba(255, 226, 190, ${0.10 + rnd() * 0.08})`,
      );
    }
    ctxM.restore();
    ctxM.fillStyle = 'rgba(96, 58, 36, 0.55)';
    ctxM.fillRect(joint - gap * 0.5, y, gap, h);
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = heightCanvasToNormalTexture(cHeight, 2.4);

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, normalMap, roughnessMap };
}

/** 512×512 vertical beadboard for the counter front: warm caramel wood a step darker than the deck top. */
export function createBeadboardWallTexture(): THREE.CanvasTexture {
  const size = 512;
  const planks = 6;
  const pw = size / planks;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#b77a52';
  ctx.fillRect(0, 0, size, size);

  const rnd = seededRandom(19773);
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const tone = (rnd() - 0.5) * 4;
    const g = ctx.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, `hsl(24, 42%, ${62 + tone}%)`);
    g.addColorStop(0.16, `hsl(25, 44%, ${69 + tone}%)`);
    g.addColorStop(0.84, `hsl(25, 44%, ${67 + tone}%)`);
    g.addColorStop(1, `hsl(23, 40%, ${61 + tone}%)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, pw, size);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 4, 0, pw - 8, size);
    ctx.clip();
    for (let k = 0; k < 3; k++) {
      strokeGrain(
        ctx,
        true,
        size,
        x + pw * (0.2 + rnd() * 0.6),
        2 + rnd() * 4,
        1,
        rnd() * Math.PI * 2,
        3 + rnd() * 6,
        k % 2 === 0 ? `rgba(130, 76, 44, ${0.10 + rnd() * 0.06})` : `rgba(255, 220, 180, ${0.08 + rnd() * 0.06})`,
      );
    }
    ctx.restore();

    // Bead seam: dark groove + thin catch-light
    ctx.fillStyle = 'rgba(92, 54, 32, 0.70)';
    ctx.fillRect(x, 0, 3.5, size);
    ctx.fillStyle = 'rgba(255, 228, 196, 0.35)';
    ctx.fillRect(x + 3.5, 0, 2, size);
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
  ctx.fillStyle = 'rgba(156, 94, 75, 0.20)';
  ctx.fillRect(0, 0, size, size);

  // A shallow pressed maker's mark repeats the sunrise on the record player.
  // Draw once into each recess texture so it stays beneath trays and hover feedback.
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(1, 1.32);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const dy of [2.7, 0]) {
    ctx.strokeStyle = dy ? 'rgba(255,250,215,0.33)' : 'rgba(108,66,37,0.19)';
    ctx.beginPath();
    ctx.arc(0, dy, 13, Math.PI, 2*Math.PI);
    for (let i = 1; i <= 5; ++i) {
      const a = Math.PI * i / 6;
      ctx.moveTo(Math.cos(a)*21, dy-Math.sin(a)*21);
      ctx.lineTo(Math.cos(a)*26, dy-Math.sin(a)*26);
    }
    for (const y of [5,14]) {
      ctx.moveTo(-25, y+dy);
      ctx.bezierCurveTo(-6,y-9+dy,6,y+9+dy,25,y+dy);
    }
    ctx.stroke();
  }
  ctx.restore();
  const edgeW = 46;
  const drawShadeEdge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, a0: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(99, 51, 36, ${a0})`);
    g.addColorStop(0.42, `rgba(149, 92, 65, ${a0 * 0.55})`);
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
  drawShadeEdge(0, 0, 0, edgeW, 0, 0, size, edgeW, 0.62);
  drawShadeEdge(0, 0, edgeW, 0, 0, 0, edgeW, size, 0.58);
  drawLitEdge(0, size, 0, size - 28, 0, size - 28, size, 28, 0.32);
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

/** Injects Animal Crossing Soft Airy Sky-Blue Shadow Lift + Matte Velvet Wrap (shared uniform shader -> 1 compiled WebGL program!). */
export function enhanceSoftFoodPbr(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  rimIntensity = 0.08,
  skyShadow = 0.10,
): void {
  mat.userData.softRim = rimIntensity;
  mat.userData.softShadow = skyShadow * 10;
  mat.customProgramCacheKey = () => 'acnh_soft_pbr_v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSoftRim = { value: mat.userData.softRim };
    shader.uniforms.uSoftShadow = { value: mat.userData.softShadow };
    shader.fragmentShader =
      'uniform float uSoftRim;\nuniform float uSoftShadow;\n' +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float lum = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float shadowMask = 1.0 - smoothstep(0.06, 0.44, lum);
        vec3 cleanShade = mix(vec3(1.0), vec3(0.98, 1.015, 1.07), shadowMask * clamp(uSoftShadow * 0.60, 0.0, 0.65));
        vec3 velvetRim = vec3(1.0, 0.99, 0.97) * fres * uSoftRim * (0.45 + 0.55 * lum);
        gl_FragColor.rgb = gl_FragColor.rgb * cleanShade + velvetRim;
      }
      #include <dithering_fragment>
      `,
      );
  };
}

/** Profiled dishes use a glaze mask in the surface geometry. Keep the map and the
 * coloured rim in one draw, including when the player changes table finishes. */
function applyCounterFinish(mat: THREE.MeshStandardMaterial, lip: THREE.Color) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '_relief';
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uLipTint = { value: lip };
    shader.vertexShader = 'attribute vec2 finish; varying vec2 vFinish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinish = finish;');
    shader.fragmentShader = 'varying vec2 vFinish; uniform vec3 uLipTint;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, uLipTint, vFinish.y) *
          mix(vec3(0.91, 0.81, 0.78), vec3(1.0), clamp(vFinish.x, 0.0, 1.0)) * vFinish.x;
      `);
  };
}

/** Upgrades transparent glass into clean airy daylight crystal (shared uniform shader -> 1 compiled WebGL program!). */
function enhanceCrystalGlass(
  mat: THREE.MeshPhysicalMaterial,
  baseOpacity: number,
  edgeOpacity: number,
  rimBoost = 0.32,
): void {
  mat.userData.glassBase = baseOpacity;
  mat.userData.glassEdge = edgeOpacity;
  mat.userData.glassRim = rimBoost;
  mat.customProgramCacheKey = () => 'acnh_crystal_glass_v2';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vVessel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vVessel = position;');
    shader.uniforms.uGlassBase = { value: mat.userData.glassBase };
    shader.uniforms.uGlassEdge = { value: mat.userData.glassEdge };
    shader.uniforms.uGlassRim = { value: mat.userData.glassRim };
    shader.fragmentShader =
      'varying vec3 vVessel;\nuniform float uGlassBase;\nuniform float uGlassEdge;\nuniform float uGlassRim;\n' +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float ndv = abs(dot(N, V));
        float fres = pow(1.0 - clamp(ndv, 0.0, 1.0), 2.5);
        gl_FragColor.a = clamp(mix(uGlassBase, uGlassEdge, fres), 0.05, 0.86);
        // A shaded glass wall and a narrow bright reflection survive a white plate behind the stem.
        float wall = 1.0 - smoothstep(0.05, 0.75, ndv);
        float glint = pow(max(0.0, dot(N, normalize(vec3(-0.76, 0.44, 0.48)))), 12.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.07, 0.24, 0.29), wall * 0.87)
          + vec3(0.91, 0.99, 1.0) * (glint * 1.8 + pow(fres, 5.0) * uGlassRim);
        gl_FragColor.a = max(gl_FragColor.a, wall * 0.61 + glint * 0.25);
        // Rolled foot and thick cut-glass stems. The cake dome uses this program too.
        float foot = (1.0 - smoothstep(0.016, 0.035, vVessel.y)) * smoothstep(0.042, 0.084, length(vVessel.xz));
        float stem = 1.0 - smoothstep(0.022, 0.043, length(vVessel.xz));
        float crystal = max(foot, stem) * (1.0 - smoothstep(0.106, 0.16, vVessel.y))
          * (1.0 - smoothstep(0.12, 0.16, length(vVessel.xz)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.045, 0.27, 0.33) + vec3(1.4) * glint, 0.76 * crystal);
        gl_FragColor.a = max(gl_FragColor.a, 0.69 * crystal);
        // Paired softbox highlights on the top of the cloche, away from the number.
        float dome = smoothstep(0.33,0.48,vVessel.y);
        // Cool edge refraction opposite a warm grazing glint. Leave a clear window over the numeral.
        float radius = length(vVessel.xz);
        float bell = smoothstep(0.20, 0.32, radius);
        float rolled = (1.0 - smoothstep(0.004, 0.015, abs(vVessel.y-0.021))) * bell;
        float strip = smoothstep(0.966, 0.998, dot(N,normalize(vec3(0.86,0.14,0.48)))) * bell;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.14,0.73,0.73), bell * wall * 0.54);
        gl_FragColor.rgb += vec3(0.72,0.92,1.0) * (strip * 0.92 + rolled * 0.34);
        gl_FragColor.a = max(gl_FragColor.a, max(strip * 0.58, rolled * 0.56));
        float sheen = smoothstep(0.979, 0.996, dot(N,normalize(vec3(-0.51,0.58,0.63))));
        sheen += 0.7 * smoothstep(0.995,0.999,dot(N,normalize(vec3(-0.28,0.61,0.74))));
        gl_FragColor.rgb += vec3(1.20,1.14,1.06) * sheen * dome;
        gl_FragColor.a = max(gl_FragColor.a, dome * sheen * 0.65);
      }
      #include <dithering_fragment>
      `,
      );
  };
}

/**
 * 512×512 pale maple grain pair for the puzzle board, shelf and trims. Broad soft streaks at low contrast
 * (stylised, hand-painted feel) instead of 160 fine pinstripes that read as printed laminate.
 */
export function createHoneyWoodTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cBump = makeCanvas(size, size);
  const ctxB = cBump.getContext('2d')!;

  ctxM.fillStyle = '#f3dcc0';
  ctxM.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  const rnd = seededRandom(9187);

  // Broad tonal bands (one per board width) so the surface has gentle variation, not noise
  for (let band = 0; band < 4; band++) {
    const by = (band / 4) * size;
    const g = ctxM.createLinearGradient(0, by, 0, by + size / 4);
    const warm = band % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(226, 184, 140, 0.16)' : 'rgba(255, 246, 232, 0.14)');
    g.addColorStop(0.5, warm ? 'rgba(226, 184, 140, 0.06)' : 'rgba(255, 246, 232, 0.04)');
    g.addColorStop(1, warm ? 'rgba(226, 184, 140, 0.16)' : 'rgba(255, 246, 232, 0.14)');
    ctxM.fillStyle = g;
    ctxM.fillRect(0, by, size, size / 4);
  }

  // A handful of soft wavy grain streaks
  for (let i = 0; i < 22; i++) {
    const y0 = (i / 22) * size + (rnd() - 0.5) * 10;
    const dark = i % 2 === 0;
    const amp = 3 + rnd() * 7;
    const freq = 1 + Math.floor(rnd() * 2);
    const phase = rnd() * Math.PI * 2;
    const width = 4 + rnd() * 9;
    strokeGrain(
      ctxM,
      false,
      size,
      y0,
      amp,
      freq,
      phase,
      width,
      dark ? `rgba(185, 121, 83, ${0.10 + rnd() * 0.08})` : `rgba(255, 248, 236, ${0.10 + rnd() * 0.10})`,
    );
    strokeGrain(ctxB, false, size, y0, amp, freq, phase, width * 0.6, dark ? 'rgba(104,104,104,0.14)' : 'rgba(150,150,150,0.10)');
  }

  // Sparse oval knots interrupt the long grain. Stagger the rings so they do not read as slots.
  for (const [x, y, r] of [[119, 92, 0.9], [358, 309, 1.2], [194, 442, 0.68]]) {
    ctxM.save();
    ctxM.translate(x, y);
    ctxM.rotate(-0.05);
    ctxM.scale(r, r);
    for (let i = 0; i < 4; i++) {
      ctxM.strokeStyle = 'rgba(155,83,48,' + (0.22 - i * 0.045) + ')';
      ctxM.lineWidth = 2.6 - i * 0.4;
      ctxM.beginPath();
      ctxM.ellipse(i * 2, 0, 6 + i * 9, 2 + i * 3.2, 0, 0, Math.PI * 2);
      ctxM.stroke();
    }
    ctxM.restore();
  }

  // Board seams every quarter (matches the plank width of the planar UVs)
  for (let p = 1; p < 4; p++) {
    const py = (p / 4) * size;
    ctxM.fillStyle = 'rgba(196, 150, 110, 0.20)';
    ctxM.fillRect(0, py - 1, size, 2);
    ctxB.fillStyle = '#6a6a6a';
    ctxB.fillRect(0, py - 1, size, 2);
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

/** Delicate feathered tropical palm-frond shadow dappled onto the lower-left foreground sand! */
export function makePalmShadowTexture(): THREE.CanvasTexture {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.filter = 'blur(2.3px)';
  ctx.fillStyle = 'rgba(71, 58, 80, 0.35)';

  const drawFrondShadow = (ox: number, oy: number, angle: number, len: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    // Thin stem
    ctx.fillRect(0, -3, len, 6);
    // Feathered narrow leaflets on both sides
    for (let i = 1; i <= 8; i++) {
      const t = i / 8.5;
      const lx = t * len;
      const leafLen = (32 + Math.sin(t * Math.PI) * 34);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(lx, 0);
        ctx.rotate(side * 0.72);
        ctx.beginPath();
        ctx.ellipse(leafLen * 0.5, 0, leafLen * 0.52, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  };

  drawFrondShadow(8, 244, -0.82, 185);
  drawFrondShadow(12, 248, -0.38, 170);
  drawFrondShadow(-8, 224, -1.16, 155);
  ctx.restore();
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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

export interface SloshLiquidOptions {
  midHex?: string;
  bubbleStrength?: number;
  cloudiness?: number;
  maxRadius?: number;
}

export function createSloshLiquidMaterial(
  bottomHex: string,
  topHex: string,
  glowHex: string,
  liquidYMin: number,
  liquidYMax: number,
  opts: SloshLiquidOptions = {},
): { mat: THREE.ShaderMaterial; uniforms: LiquidUniforms } {
  const botCol = new THREE.Color(bottomHex);
  const topCol = new THREE.Color(topHex);
  const midCol = opts.midHex
    ? new THREE.Color(opts.midHex)
    : botCol.clone().lerp(topCol, 0.52);

  const uniforms: LiquidUniforms = {
    uTime: { value: 0 },
    uTilt: { value: new THREE.Vector2(0, 0) },
    uBottomColor: { value: botCol },
    uTopColor: { value: topCol },
    uGlowColor: { value: glowHex ? new THREE.Color(glowHex) : topCol.clone() },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uMidColor: { value: midCol },
      uYMin: { value: liquidYMin },
      uYMax: { value: liquidYMax },
      uMaxR: { value: opts.maxRadius ?? 0.135 },
      uBubbleStrength: { value: opts.bubbleStrength ?? 0.72 },
      uCloudiness: { value: opts.cloudiness ?? 0.18 },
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
      varying vec3 vLocalNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vTiltMag;

      void main() {
        vec3 p = position;
        float spanY = max(0.001, uYMax - uYMin);
        float h = clamp((p.y - uYMin) / spanY, 0.0, 1.0);
        float topMask = smoothstep(0.50, 1.0, h);
        vec2 tilt = uTilt;
        mat4 vessel = modelMatrix;
        #ifdef USE_INSTANCING
          vessel = modelMatrix * instanceMatrix;
          #ifdef USE_INSTANCING_COLOR
            tilt = instanceColor.xy;
          #endif
        #endif
        float tiltMag = length(tilt);
        // Wall-safe slosh: scales cleanly with spanY and tucks upper edge slightly inward so liquid NEVER clips glass!
        float slosh = clamp((p.x * tilt.x + p.z * tilt.y) * 0.85, -0.030, 0.030) * topMask;
        float ripple = (sin(uTime * 5.6 + p.x * 34.0 + p.z * 28.0) * 0.0028 +
                        cos(uTime * 4.1 - p.x * 24.0 + p.z * 32.0) * 0.0020) * (0.45 + min(1.4, tiltMag * 2.2)) * smoothstep(0.75, 1.0, h);
        p.y += slosh + ripple;
        p.xz *= 1.0 - topMask * min(0.032, tiltMag * 0.025);

        vH = h;
        vLocalPos = p;
        vTiltMag = tiltMag;
        // Tilt the top-surface normal subtly with the physical slosh plane so specular glints rock with the drink!
        vec3 nLoc = normal;
        if (nLoc.y > 0.5) {
          nLoc = normalize(nLoc + vec3(-tilt.x * 0.45, 0.0, -tilt.y * 0.45));
        }
        vLocalNormal = nLoc;
        vec4 worldPos = vessel * vec4(p, 1.0);
        vNormalW = normalize(mat3(vessel) * nLoc);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBottomColor;
      uniform vec3 uMidColor;
      uniform vec3 uTopColor;
      uniform vec3 uGlowColor;
      uniform float uMaxR;
      uniform float uBubbleStrength;
      uniform float uCloudiness;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vLocalNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vTiltMag;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        vec3 Lkey = normalize(vec3(-0.46, 0.80, 0.40));
        vec3 Lback = normalize(vec3(0.32, 0.58, -0.75));
        vec3 Hkey = normalize(Lkey + V);
        vec3 Hback = normalize(Lback + V);

        float isTop = smoothstep(0.52, 0.88, vLocalNormal.y);
        float radialFrac = clamp(length(vLocalPos.xz) / max(0.01, uMaxR), 0.0, 1.0);

        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.4);
        float ndl = clamp(dot(N, Lkey) * 0.46 + 0.56, 0.0, 1.0);
        float specKey = pow(max(dot(N, Hkey), 0.0), 84.0) * 0.92;
        float specBack = pow(max(dot(N, Hback), 0.0), 52.0) * 0.46;

        // 1. Stratified 3-stop tropical cocktail gradient (syrup base -> vivid body -> bright sunlit top!)
        vec3 gradCol = mix(uBottomColor, uMidColor, smoothstep(0.0, 0.52, vH));
        gradCol = mix(gradCol, uTopColor, smoothstep(0.42, 0.96, vH));

        // 2. Beer-Lambert optical core translucency (deeper jewel saturation near rim, bright sunlit core!)
        float coreTrans = pow(ndv, 1.35) * (1.0 - uCloudiness * 0.55) * (1.0 - isTop);
        float causticCore = smoothstep(0.08, 0.62, vH) * (1.0 - smoothstep(0.64, 0.98, vH)) * coreTrans;
        // Dense syrup at the base, brighter light through the thin upper shoulder.
        vec3 sideCol = gradCol * (0.46 + 0.66 * ndl) + uGlowColor * (causticCore * 0.15 + fresnel * 0.11);
        sideCol *= 0.70 + 0.32 * smoothstep(0.08, 0.72, vH);
        float gleam = smoothstep(0.86,0.98,dot(N, normalize(vec3(-0.60,0.08,0.795))));
        sideCol += mix(uGlowColor, vec3(1.0), 0.66) * gleam * 0.24;
        // Subtle sunlit bottom refraction bounce right above the thick crystal glass base!
        float baseBounce = (1.0 - smoothstep(0.0, 0.24, vH)) * (0.16 - uCloudiness * 0.08);
        sideCol += uGlowColor * baseBounce;

        // 3. Rising cylindrical effervescent micro-carbonation bubbles!
        if (uBubbleStrength > 0.02 && isTop < 0.7) {
          float ang = atan(vLocalPos.z, vLocalPos.x);
          vec2 bUv = vec2(ang * 4.5, vLocalPos.y * 42.0 - uTime * 2.4);
          vec2 bCell = floor(bUv);
          vec2 bF = fract(bUv) - 0.5;
          float rnd = hash21(bCell);
          vec2 off = vec2(hash21(bCell + 11.3) - 0.5, hash21(bCell + 27.1) - 0.5) * 0.45;
          float dB = length(bF - off);
          float bub = (1.0 - smoothstep(0.04, 0.16, dB)) * step(0.45, rnd) * smoothstep(0.05, 0.30, vH);
          sideCol += mix(uGlowColor, vec3(1.0), 0.72) * bub * 0.52 * uBubbleStrength;
        }

        // 4. Glossy jewel-clear TOP LIQUID SURFACE (rich colored core + crisp sunlit meniscus rim — ZERO milky washout!)
        float rippleWave = sin(radialFrac * 20.0 - uTime * 4.6 - vTiltMag * 5.0) * 0.5 + 0.5;
        float meniscusRim = smoothstep(0.74, 0.98, radialFrac);
        float centerDepth = 1.0 - smoothstep(0.0, 0.78, radialFrac);
        vec3 topCol = mix(uTopColor, uMidColor, centerDepth * 0.48);
        topCol = mix(topCol, uGlowColor, meniscusRim * 0.54);
        topCol = mix(topCol, vec3(1.0, 0.99, 0.97), meniscusRim * (0.18 + uCloudiness * 0.12));
        topCol *= 0.88 + 0.16 * ndl + 0.04 * rippleWave;
        // Delicate sky reflection only on grazing top edge
        topCol += vec3(0.92, 0.97, 1.0) * pow(fresnel, 1.35) * 0.18;

        vec3 col = mix(sideCol * (0.74 + 0.26 * vH), topCol, isTop);
        col += vec3(1.0, 0.99, 0.95) * (specKey * 0.92 + specBack * 0.45) * mix(0.85, 1.15, isTop);

        // Clean jewel-like optical opacity (rich color readability + crisp glass clarity!)
        float alpha = mix(0.93, 0.98, uCloudiness * 0.50 + isTop * 0.22 + fresnel * 0.18);
        gl_FragColor = vec4(col, clamp(alpha, 0.80, 0.97));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  return { mat, uniforms };
}

export type TableThemeId = 'honey_wood' | 'mosaic_tile' | 'white_driftwood' | 'rattan_linen';

export const TABLE_THEME_ORDER: readonly TableThemeId[] = [
  'honey_wood',
  'mosaic_tile',
  'white_driftwood',
  'rattan_linen',
];

export const TABLE_THEME_LABELS: Record<TableThemeId, string> = {
  honey_wood: '蜂蜜原木台',
  mosaic_tile: '海盐马赛克',
  white_driftwood: '白沙漂流木',
  rattan_linen: '奶油藤编垫',
};

export function defaultTableForLevel(levelId: number): TableThemeId {
  const ch = Math.floor((Math.max(1, levelId) - 1) / 5);
  return TABLE_THEME_ORDER[ch % TABLE_THEME_ORDER.length] ?? 'honey_wood';
}

interface TableThemePack {
  counterMap: THREE.CanvasTexture;
  counterNormal: THREE.CanvasTexture;
  counterRoughness: number;
  counterClearcoat: number;
  counterNormalScale: number;
  counterEnvIntensity: number;
  wallMap: THREE.CanvasTexture;
  boardMap: THREE.CanvasTexture;
  boardBump: THREE.CanvasTexture;
  boardRoughness: number;
  pocketMap: THREE.CanvasTexture;
  outerWoodTint: number;
  darkWoodTint: number;
  boardTint: number;
  pocketTint: number;
  rimTint: number;
  // Matching serving tray textures & physical PBR settings (switches ALL board + hand trays live!)
  trayBodyMap: THREE.CanvasTexture;
  trayBodyBump: THREE.CanvasTexture;
  trayBodyTint: number;
  trayBodyRoughness: number;
  trayBodyClearcoat: number;
  trayRimTint: number;
  trayRimRoughness: number;
}

/** Paints a crisp 512×512 matching serving-tray top texture with 6 softly recessed item wells & theme ornamentation! */
function createThemeTrayTextures(theme: TableThemeId): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const cb = makeCanvas(size, size);
  const ctxB = cb.getContext('2d')!;
  const rnd = seededRandom(theme === 'mosaic_tile' ? 3101 : theme === 'white_driftwood' ? 3202 : theme === 'rattan_linen' ? 3303 : 3000);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  if (theme === 'honey_wood') {
    // Original beloved crisp milk-white bakery ceramic serving plate (clean, bright, appetizing — zero muddy grey!)
    const g = ctx.createRadialGradient(size * 0.46, size * 0.44, 30, size * 0.5, size * 0.5, size * 0.68);
    g.addColorStop(0, '#fbf8f2');
    g.addColorStop(1, '#f3ece0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    // Delicate warm biscuit inner glaze edge
    ctx.strokeStyle = 'rgba(57, 150, 144, 0.80)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(32, 39, size - 64, size - 78, 67);
    ctx.stroke();
  } else if (theme === 'mosaic_tile') {
    // Clean warm cream-porcelain Mediterranean stoneware with crisp Aegean teal hand-painted rim stripe & corner dots!
    ctx.fillStyle = '#f2eadc';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(66, 134, 146, 0.12)' : 'rgba(176, 148, 116, 0.12)';
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 1.0 + rnd() * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hand-painted Aegean double ceramic band
    ctx.strokeStyle = '#3f8a96';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.roundRect(22, 22, size - 44, size - 44, 72);
    ctx.stroke();
    ctx.strokeStyle = '#cf8363';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(38, 38, size - 76, size - 76, 58);
    ctx.stroke();
    for (const [dx, dy] of [[68, 68], [size - 68, 68], [68, size - 68], [size - 68, size - 68]]) {
      ctx.fillStyle = '#3b8290';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 9);
      ctx.lineTo(dx + 9, dy);
      ctx.lineTo(dx, dy + 9);
      ctx.lineTo(dx - 9, dy);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme === 'white_driftwood') {
    // Clean sunlit coastal whitewashed wood tray with sea-glass aqua stitched trim!
    ctx.fillStyle = '#e4ddd1';
    ctx.fillRect(0, 0, size, size);
    const slats = 4;
    const sh = size / slats;
    for (let s = 0; s < slats; s++) {
      const y = s * sh;
      const g = ctx.createLinearGradient(0, y, 0, y + sh);
      const isBlueTint = s === 1 || s === 2;
      g.addColorStop(0, isBlueTint ? '#e2eae9' : '#eae3d6');
      g.addColorStop(0.5, isBlueTint ? '#d7e2e3' : '#e2d9ca');
      g.addColorStop(1, isBlueTint ? '#cdd9dc' : '#d8cebe');
      ctx.fillStyle = g;
      ctx.fillRect(0, y + 2, size, sh - 3);
      for (let k = 0; k < 3; k++) {
        strokeGrain(ctx, false, size, y + sh * (0.25 + k * 0.25), 2.0, 1, rnd() * 6, 2.8, 'rgba(136, 122, 106, 0.11)');
      }
      ctx.fillStyle = 'rgba(136, 122, 106, 0.28)';
      ctx.fillRect(0, y, size, 3);
      ctxB.fillStyle = '#606060';
      ctxB.fillRect(0, y, size, 3);
    }
    ctx.strokeStyle = '#6ea0ac';
    ctx.lineWidth = 8;
    ctx.setLineDash([14, 7]);
    ctx.beginPath();
    ctx.roundRect(24, 24, size - 48, size - 48, 70);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Rattan-Linen: airy warm cream-oat & soft sage gingham picnic cloth tray liner!
    ctx.fillStyle = '#efe5d1';
    ctx.fillRect(0, 0, size, size);
    const sq = 32;
    for (let y = 0; y < size; y += sq) {
      for (let x = 0; x < size; x += sq) {
        const ix = (x / sq) | 0;
        const iy = (y / sq) | 0;
        if (ix % 2 === 0 && iy % 2 === 0) {
          ctx.fillStyle = 'rgba(122, 174, 146, 0.24)';
          ctx.fillRect(x, y, sq, sq);
        } else if ((ix + iy) % 2 === 1) {
          ctx.fillStyle = 'rgba(164, 200, 178, 0.13)';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    }
    ctxB.strokeStyle = 'rgba(210, 210, 210, 0.40)';
    ctxB.lineWidth = 2;
    for (let t = 0; t < size; t += 8) {
      ctxB.beginPath(); ctxB.moveTo(0, t); ctxB.lineTo(size, t); ctxB.stroke();
      ctxB.beginPath(); ctxB.moveTo(t, 0); ctxB.lineTo(t, size); ctxB.stroke();
    }
    ctx.strokeStyle = '#ab7340';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.roundRect(20, 20, size - 40, size - 40, 72);
    ctx.stroke();
  }

  // Inset glaze: warm occlusion by the lip and a thin band of reflected light.
  for (let j = 0; j < 4; j++) {
    ctx.strokeStyle = 'rgba(104,58,32,0.048)';
    ctx.lineWidth = 32 - 7*j;
    ctx.beginPath();
    ctx.roundRect(26, 26, size-52, size-52, 70);
    ctx.stroke();
  }
  // Paint 6 ultra-subtle delicate ceramic slot indentations (matches original crisp white plate look!)
  const xs = [0.205, 0.50, 0.795];
  const zs = [0.27, 0.73];
  for (const fx of xs) {
    for (const fz of zs) {
      const cx = fx * size;
      const cy = fz * size;
      const rx = 57;
      const ry = 71;
      ctx.beginPath();
      const well = ctx.createLinearGradient(cx, cy-ry, cx, cy+ry);
      well.addColorStop(0, 'rgba(105,76,57,0.30)');
      well.addColorStop(.25, 'rgba(167,118,89,0.16)');
      well.addColorStop(.84, 'rgba(190,148,87,0.04)');
      well.addColorStop(1, 'rgba(255,255,250,0.84)');
      ctx.fillStyle = well;
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle =
        theme === 'mosaic_tile'
          ? 'rgba(62, 134, 144, 0.30)'
          : theme === 'white_driftwood'
            ? 'rgba(104, 152, 164, 0.28)'
            : theme === 'rattan_linen'
              ? 'rgba(154, 108, 64, 0.28)'
              : 'rgba(172, 151, 124, 0.5)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctxB.fillStyle = '#6c6c6c';
      ctxB.beginPath();
      ctxB.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(cb);
  bump.anisotropy = 4;
  return { map, bump };
}

/** 512×512 Artisanal Santorini Aegean Ceramic Azulejo Mosaic Tiles (calibrated mid-value albedo -> ZERO sun blowout!). */
function createMosaicTilePack(): TableThemePack {
  const size = 512;
  const cells = 6;
  const step = size / cells;
  const grout = 6;

  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cHeight = makeCanvas(size, size);
  const ctxH = cHeight.getContext('2d')!;

  // Warm recessed mortar grout
  ctxM.fillStyle = '#9c8c76';
  ctxM.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#1c1c1c';
  ctxH.fillRect(0, 0, size, size);

  // Calibrated Mediterranean ceramic glazes (sRGB lightness 50–72% -> rich & juicy, ZERO blowout!)
  const palette = [
    '#529fa2', // Deep Aegean turquoise
    '#d6c9b2', // Warm travertine limestone cream
    '#438396', // Santorini coastal cobalt
    '#cf876c', // Sun-baked terracotta accent
    '#7ab8b2', // Seafoam glazed tile
    '#cabca4', // Sandy stone tile
  ];
  const rnd = seededRandom(77319);
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const x = c * step + grout * 0.5;
      const y = r * step + grout * 0.5;
      const w = step - grout;
      const idx = (r * 2 + c * 3 + ((r + c) % 2)) % palette.length;
      const baseCol = palette[idx];
      ctxM.save();
      ctxM.beginPath();
      ctxM.roundRect(x, y, w, w, 7);
      ctxM.fillStyle = baseCol;
      ctxM.fill();

      // Hand-painted Mediterranean floral/star motif on alternating Aegean tiles!
      if ((r + c) % 2 === 0) {
        const cx = x + w * 0.5;
        const cy = y + w * 0.5;
        ctxM.strokeStyle = baseCol === '#d6c9b2' || baseCol === '#cabca4'
          ? 'rgba(54, 118, 134, 0.42)'
          : 'rgba(235, 224, 202, 0.38)';
        ctxM.lineWidth = 2.6;
        ctxM.beginPath();
        ctxM.moveTo(cx, cy - w * 0.28);
        ctxM.lineTo(cx + w * 0.28, cy);
        ctxM.lineTo(cx, cy + w * 0.28);
        ctxM.lineTo(cx - w * 0.28, cy);
        ctxM.closePath();
        ctxM.stroke();
        ctxM.fillStyle = ctxM.strokeStyle;
        ctxM.beginPath();
        ctxM.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctxM.fill();
      }

      // Soft kiln-glaze shade gradient (subtle pillow, NO bright white specular wash!)
      const gl = ctxM.createLinearGradient(x, y, x + w, y + w);
      gl.addColorStop(0, 'rgba(255, 250, 238, 0.14)');
      gl.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
      gl.addColorStop(1, 'rgba(42, 74, 84, 0.18)');
      ctxM.fillStyle = gl;
      ctxM.fill();
      ctxM.restore();

      ctxH.fillStyle = '#dcdcdc';
      ctxH.beginPath();
      ctxH.roundRect(x + 2, y + 2, w - 4, w - 4, 6);
      ctxH.fill();
    }
  }

  const counterMap = new THREE.CanvasTexture(cMap);
  counterMap.wrapS = THREE.RepeatWrapping;
  counterMap.wrapT = THREE.RepeatWrapping;
  counterMap.anisotropy = 4;
  counterMap.colorSpace = THREE.SRGBColorSpace;
  const counterNormal = heightCanvasToNormalTexture(cHeight, 3.4);

  // Mediterranean arched plaster & cobalt tile trim front skirt
  const cWall = makeCanvas(512, 512);
  const ctxW = cWall.getContext('2d')!;
  const pw = 512 / 6;
  for (let i = 0; i < 6; i++) {
    const x = i * pw;
    const g = ctxW.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, '#72a8aa');
    g.addColorStop(0.25, '#89bcbe');
    g.addColorStop(0.8, '#7eb2b4');
    g.addColorStop(1, '#689da0');
    ctxW.fillStyle = g;
    ctxW.fillRect(x, 0, pw, 512);
    ctxW.fillStyle = 'rgba(46, 86, 94, 0.48)';
    ctxW.fillRect(x, 0, 3.5, 512);
    ctxW.fillStyle = 'rgba(225, 244, 240, 0.30)';
    ctxW.fillRect(x + 3.5, 0, 2, 512);
  }
  const wallMap = new THREE.CanvasTexture(cWall);
  wallMap.wrapS = THREE.RepeatWrapping;
  wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.anisotropy = 4;
  wallMap.colorSpace = THREE.SRGBColorSpace;

  // Warm honed cream-limestone puzzle slab (fresh & bright, ZERO muddy grey!)
  const cBoard = makeCanvas(512, 512);
  const ctxB = cBoard.getContext('2d')!;
  ctxB.fillStyle = '#ece3d3';
  ctxB.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const px = rnd() * 512;
    const py = rnd() * 512;
    const rad = 1.0 + rnd() * 2.5;
    ctxB.fillStyle = i % 3 === 0 ? 'rgba(72, 152, 160, 0.13)' : 'rgba(176, 154, 126, 0.14)';
    ctxB.beginPath();
    ctxB.arc(px, py, rad, 0, Math.PI * 2);
    ctxB.fill();
  }
  const boardMap = new THREE.CanvasTexture(cBoard);
  boardMap.wrapS = THREE.RepeatWrapping;
  boardMap.wrapT = THREE.RepeatWrapping;
  boardMap.colorSpace = THREE.SRGBColorSpace;
  boardMap.anisotropy = 4;

  const cBump = makeCanvas(256, 256);
  const ctxBb = cBump.getContext('2d')!;
  ctxBb.fillStyle = '#808080';
  ctxBb.fillRect(0, 0, 256, 256);
  const boardBump = new THREE.CanvasTexture(cBump);
  boardBump.wrapS = THREE.RepeatWrapping;
  boardBump.wrapT = THREE.RepeatWrapping;

  const pocketMap = createCoasterPocketTexture(cBoard);
  const trayTex = createThemeTrayTextures('mosaic_tile');
  return {
    counterMap,
    counterNormal,
    counterRoughness: 0.56,
    counterClearcoat: 0.18,
    counterNormalScale: 0.92,
    counterEnvIntensity: 0.30,
    wallMap,
    boardMap,
    boardBump,
    boardRoughness: 0.62,
    pocketMap,
    outerWoodTint: 0xdce6e2,
    darkWoodTint: 0xa6cac6,
    boardTint: 0xf4eee2,
    pocketTint: 0xdeeeea,
    rimTint: 0x62b0b2,
    trayBodyMap: trayTex.map,
    trayBodyBump: trayTex.bump,
    trayBodyTint: 0xfefbf6,
    trayBodyRoughness: 0.46,
    trayBodyClearcoat: 0.14,
    trayRimTint: 0x4b9aa4,
    trayRimRoughness: 0.44,
  };
}

/** 512×512 Weathered Cape-Cod Driftwood & Sea-Glass Painted Pier Planks (strict mid-value -> ZERO sun blowout!). */
function createWhiteDriftwoodPack(): TableThemePack {
  const size = 512;
  const planks = 5;
  const ph = size / planks;
  const gap = 6;

  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cHeight = makeCanvas(size, size);
  const ctxH = cHeight.getContext('2d')!;

  ctxM.fillStyle = '#7e7365';
  ctxM.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#141414';
  ctxH.fillRect(0, 0, size, size);

  const rnd = seededRandom(55109);
  for (let p = 0; p < planks; p++) {
    const y = p * ph + gap * 0.5;
    const h = ph - gap;
    const joint = Math.floor((0.20 + ((p * 0.43) % 1) * 0.60) * size);
    for (const [x0, x1] of [
      [0, joint - gap * 0.5],
      [joint + gap * 0.5, size],
    ] as Array<[number, number]>) {
      // Alternate warm pearl-taupe driftwood with weathered sea-glass-blue beach-house planks (lightness 62–70%!)
      const isSeaWash = p === 1 || p === 3;
      const light = (isSeaWash ? 63 : 68) + (rnd() - 0.5) * 5;
      const sat = (isSeaWash ? 22 : 16) + (rnd() - 0.5) * 5;
      const hue = isSeaWash ? 194 + (rnd() - 0.5) * 6 : 34 + (rnd() - 0.5) * 6;
      const g = ctxM.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `hsl(${hue}, ${sat}%, ${light + 3}%)`);
      g.addColorStop(0.5, `hsl(${hue}, ${sat}%, ${light}%)`);
      g.addColorStop(1, `hsl(${hue}, ${sat + 4}%, ${light - 5}%)`);
      ctxM.fillStyle = g;
      ctxM.fillRect(x0, y, x1 - x0, h);

      const hg = ctxH.createLinearGradient(0, y, 0, y + h);
      hg.addColorStop(0, '#888888');
      hg.addColorStop(0.14, '#e6e6e6');
      hg.addColorStop(0.86, '#e6e6e6');
      hg.addColorStop(1, '#888888');
      ctxH.fillStyle = hg;
      ctxH.fillRect(x0, y, x1 - x0, h);

      // Authentic weathered pier nail studs near plank joint
      for (const ny of [y + h * 0.28, y + h * 0.72]) {
        const nx = x0 === 0 ? Math.max(12, x1 - 14) : Math.min(size - 12, x0 + 14);
        ctxM.fillStyle = 'rgba(84, 72, 60, 0.62)';
        ctxM.beginPath();
        ctxM.arc(nx, ny, 3.6, 0, Math.PI * 2);
        ctxM.fill();
      }
    }
    ctxM.save();
    ctxM.beginPath();
    ctxM.rect(0, y, size, h);
    ctxM.clip();
    for (let k = 0; k < 7; k++) {
      strokeGrain(
        ctxM,
        false,
        size,
        y + h * (0.10 + rnd() * 0.80),
        2.5 + rnd() * 4.5,
        1 + Math.floor(rnd() * 2),
        rnd() * Math.PI * 2,
        2.5 + rnd() * 6,
        k % 2 === 0 ? `rgba(104, 92, 78, ${0.18 + rnd() * 0.09})` : `rgba(226, 220, 210, ${0.16 + rnd() * 0.08})`,
      );
    }
    ctxM.restore();
    ctxM.fillStyle = 'rgba(88, 76, 62, 0.65)';
    ctxM.fillRect(joint - gap * 0.5, y, gap, h);
  }

  const counterMap = new THREE.CanvasTexture(cMap);
  counterMap.wrapS = THREE.RepeatWrapping;
  counterMap.wrapT = THREE.RepeatWrapping;
  counterMap.anisotropy = 4;
  counterMap.colorSpace = THREE.SRGBColorSpace;
  const counterNormal = heightCanvasToNormalTexture(cHeight, 2.8);

  // Soft sea-mist weathered vertical clapboard wall (mid-value, ZERO glare!)
  const cWall = makeCanvas(512, 512);
  const ctxW = cWall.getContext('2d')!;
  const pw = 512 / 6;
  for (let i = 0; i < 6; i++) {
    const x = i * pw;
    const g = ctxW.createLinearGradient(x, 0, x + pw, 0);
    g.addColorStop(0, '#9eb4be');
    g.addColorStop(0.22, '#b4c8d0');
    g.addColorStop(0.82, '#aac0c9');
    g.addColorStop(1, '#92a8b4');
    ctxW.fillStyle = g;
    ctxW.fillRect(x, 0, pw, 512);
    ctxW.fillStyle = 'rgba(72, 92, 104, 0.50)';
    ctxW.fillRect(x, 0, 3.5, 512);
    ctxW.fillStyle = 'rgba(224, 236, 240, 0.30)';
    ctxW.fillRect(x + 3.5, 0, 2, 512);
  }
  const wallMap = new THREE.CanvasTexture(cWall);
  wallMap.wrapS = THREE.RepeatWrapping;
  wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.anisotropy = 4;
  wallMap.colorSpace = THREE.SRGBColorSpace;

  // Smooth, bright sunlit whitewashed driftwood puzzle board surface (clean coastal ivory-sand, ZERO dull grey!)
  const cBoard = makeCanvas(512, 512);
  const ctxB = cBoard.getContext('2d')!;
  const bgGrad = ctxB.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, '#eae4da');
  bgGrad.addColorStop(0.5, '#e4ddd2');
  bgGrad.addColorStop(1, '#ddd5c9');
  ctxB.fillStyle = bgGrad;
  ctxB.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 24; k++) {
    strokeGrain(
      ctxB,
      false,
      512,
      (k + 0.5) * (512 / 24),
      2 + rnd() * 3.5,
      1,
      rnd() * Math.PI * 2,
      2 + rnd() * 4.5,
      k % 2 === 0 ? 'rgba(148, 138, 122, 0.08)' : 'rgba(255, 252, 246, 0.18)',
    );
  }
  const boardMap = new THREE.CanvasTexture(cBoard);
  boardMap.wrapS = THREE.RepeatWrapping;
  boardMap.wrapT = THREE.RepeatWrapping;
  boardMap.anisotropy = 4;
  boardMap.colorSpace = THREE.SRGBColorSpace;

  const boardBump = createHoneyWoodTextures().bumpMap;
  const pocketMap = createCoasterPocketTexture(cBoard);
  const trayTex = createThemeTrayTextures('white_driftwood');
  return {
    counterMap,
    counterNormal,
    counterRoughness: 0.80,
    counterClearcoat: 0.0,
    counterNormalScale: 0.85,
    counterEnvIntensity: 0.24,
    wallMap,
    boardMap,
    boardBump,
    boardRoughness: 0.74,
    pocketMap,
    outerWoodTint: 0xe8e2d8,
    darkWoodTint: 0xbfd0d6,
    boardTint: 0xf4f0e8,
    pocketTint: 0xe2ecef,
    rimTint: 0x8eb8c2,
    trayBodyMap: trayTex.map,
    trayBodyBump: trayTex.bump,
    trayBodyTint: 0xfcf9f4,
    trayBodyRoughness: 0.64,
    trayBodyClearcoat: 0.04,
    trayRimTint: 0x76aebc,
    trayRimRoughness: 0.62,
  };
}

/** 512×512 Deep Toasted Caramel Woven Rattan & Coastal Sage-Linen Resort Tabletop (rich shadow weave, ZERO blowout!). */
function createRattanLinenPack(): TableThemePack {
  const size = 512;
  const cells = 14;
  const step = size / cells;

  const cMap = makeCanvas(size, size);
  const ctxM = cMap.getContext('2d')!;
  const cHeight = makeCanvas(size, size);
  const ctxH = cHeight.getContext('2d')!;

  // Warm honey-toasted shadow gap behind woven reed strips (clean & cozy, zero muddy dark brown!)
  ctxM.fillStyle = '#9a6e3e';
  ctxM.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#181818';
  ctxH.fillRect(0, 0, size, size);

  const rnd = seededRandom(88421);
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const horiz = (r + c) % 2 === 0;
      const x = c * step;
      const y = r * step;
      const tone = (rnd() - 0.5) * 4;
      const g = horiz
        ? ctxM.createLinearGradient(x, y, x + step, y)
        : ctxM.createLinearGradient(x, y, x, y + step);
      g.addColorStop(0, `hsl(32, 52%, ${55 + tone}%)`);
      g.addColorStop(0.5, `hsl(35, 58%, ${69 + tone}%)`);
      g.addColorStop(1, `hsl(31, 50%, ${53 + tone}%)`);
      ctxM.fillStyle = g;
      ctxM.fillRect(x + 1.5, y + 1.5, step - 3, step - 3);

      // Crisp split-cane fibers inside each woven reed
      ctxM.strokeStyle = 'rgba(92, 54, 22, 0.30)';
      ctxM.lineWidth = 1.5;
      for (let s = 1; s <= 3; s++) {
        ctxM.beginPath();
        if (horiz) {
          const sy = y + (step * s) / 4;
          ctxM.moveTo(x + 1.5, sy);
          ctxM.lineTo(x + step - 1.5, sy);
        } else {
          const sx = x + (step * s) / 4;
          ctxM.moveTo(sx, y + 1.5);
          ctxM.lineTo(sx, y + step - 1.5);
        }
        ctxM.stroke();
      }

      const hg = horiz
        ? ctxH.createLinearGradient(x, y, x + step, y)
        : ctxH.createLinearGradient(x, y, x, y + step);
      hg.addColorStop(0, '#383838');
      hg.addColorStop(0.5, '#ebebeb');
      hg.addColorStop(1, '#383838');
      ctxH.fillStyle = hg;
      ctxH.fillRect(x + 1.5, y + 1.5, step - 3, step - 3);
    }
  }

  const counterMap = new THREE.CanvasTexture(cMap);
  counterMap.wrapS = THREE.RepeatWrapping;
  counterMap.wrapT = THREE.RepeatWrapping;
  counterMap.anisotropy = 4;
  counterMap.colorSpace = THREE.SRGBColorSpace;
  const counterNormal = heightCanvasToNormalTexture(cHeight, 3.8);

  // Cozy sage-mint & oat-cream woven gingham resort linen front skirt (calibrated mid-value!)
  const cWall = makeCanvas(512, 512);
  const ctxW = cWall.getContext('2d')!;
  ctxW.fillStyle = '#d4c8ae';
  ctxW.fillRect(0, 0, 512, 512);
  const sq = 64;
  for (let y = 0; y < 512; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      const ix = (x / sq) | 0;
      const iy = (y / sq) | 0;
      if (ix % 2 === 0 && iy % 2 === 0) {
        ctxW.fillStyle = 'rgba(92, 146, 120, 0.52)';
        ctxW.fillRect(x, y, sq, sq);
      } else if ((ix + iy) % 2 === 1) {
        ctxW.fillStyle = 'rgba(126, 174, 150, 0.30)';
        ctxW.fillRect(x, y, sq, sq);
      }
    }
  }
  const wallMap = new THREE.CanvasTexture(cWall);
  wallMap.wrapS = THREE.RepeatWrapping;
  wallMap.wrapT = THREE.RepeatWrapping;
  wallMap.anisotropy = 4;
  wallMap.colorSpace = THREE.SRGBColorSpace;

  // Woven oat-cream linen puzzle board mat with subtle slub threads (bright, clean, appetizing!)
  const cBoard = makeCanvas(512, 512);
  const ctxB = cBoard.getContext('2d')!;
  ctxB.fillStyle = '#ebe0cb';
  ctxB.fillRect(0, 0, 512, 512);
  for (let t = 0; t < 512; t += 6) {
    ctxB.fillStyle = t % 12 === 0 ? 'rgba(166, 138, 102, 0.11)' : 'rgba(255, 248, 236, 0.18)';
    ctxB.fillRect(0, t, 512, 2);
    ctxB.fillRect(t, 0, 2, 512);
  }
  const boardMap = new THREE.CanvasTexture(cBoard);
  boardMap.wrapS = THREE.RepeatWrapping;
  boardMap.wrapT = THREE.RepeatWrapping;
  boardMap.colorSpace = THREE.SRGBColorSpace;
  boardMap.anisotropy = 4;

  const boardBump = createHoneyWoodTextures().bumpMap;
  const pocketMap = createCoasterPocketTexture(cBoard);
  const trayTex = createThemeTrayTextures('rattan_linen');
  return {
    counterMap,
    counterNormal,
    counterRoughness: 0.84,
    counterClearcoat: 0.0,
    counterNormalScale: 0.95,
    counterEnvIntensity: 0.24,
    wallMap,
    boardMap,
    boardBump,
    boardRoughness: 0.80,
    pocketMap,
    outerWoodTint: 0xe6ca9f,
    darkWoodTint: 0xc69e70,
    boardTint: 0xf4ead8,
    pocketTint: 0xe8dbc4,
    rimTint: 0xb2824e,
    trayBodyMap: trayTex.map,
    trayBodyBump: trayTex.bump,
    trayBodyTint: 0xfefaf2,
    trayBodyRoughness: 0.74,
    trayBodyClearcoat: 0.0,
    trayRimTint: 0xb47e48,
    trayRimRoughness: 0.76,
  };
}

export interface SalonMaterialBank {
  marbleTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  palmShade: THREE.Vector4;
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
  trayBody: THREE.MeshPhysicalMaterial;
  trayRim: THREE.MeshStandardMaterial;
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
  applyTableTheme(theme: TableThemeId): void;
  getTableTheme(): TableThemeId;
}

export function createSalonMaterials(): SalonMaterialBank {
  installSoftClayDiffuse();
  const marbleTex = createMarbleTexture();
  const shadowTex = createSoftShadowTexture();
  const grainTex = createMicroGrainTexture();
  const glowTex = createGlowTexture();
  const tileSet = createCounterPlankTextures();
  const wallTileMap = createBeadboardWallTexture();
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
    opacity: 0.22,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 0.96,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.12,
    depthWrite: false,
  });
  enhanceCrystalGlass(glassMat, 0.09, 0.75, 0.34);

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
  enhanceCrystalGlass(clocheMat, 0.034, 0.58, 0.34);

  const trayPorcelainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.34,
  });
  enhanceSoftFoodPbr(trayPorcelainMat, 0.06, 0.09);

  // Theme-reactive serving tray materials — default honey_wood matches our original crisp milk-white ceramic plate!
  const honeyTrayTex = createThemeTrayTextures('honey_wood');
  const trayBodyMat = new THREE.MeshPhysicalMaterial({
    map: honeyTrayTex.map,
    bumpMap: honeyTrayTex.bump,
    bumpScale: 0.005,
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.0,
    clearcoat: 0.10,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.38,
  });
  enhanceSoftFoodPbr(trayBodyMat, 0.06, 0.09);

  const trayRimMat = new THREE.MeshStandardMaterial({
    color: 0x77cebd,
    roughness: 0.46,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  enhanceSoftFoodPbr(trayRimMat, 0.05, 0.08);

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
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.68,
    clearcoatRoughness: 0.06,
    vertexColors: true,
    envMapIntensity: 0.96,
  });
  enhanceSoftFoodPbr(glossyDessertMat, 0.09, 0.07);

  const tileCounterMat = new THREE.MeshPhysicalMaterial({
    map: tileSet.map,
    color: 0xf0d5c5,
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
    color: 0xeecdbb,
    roughness: 0.74,
    metalness: 0.0,
    clearcoat: 0.0,
    envMapIntensity: 0.32,
  });
  // Front-facing wall sits mostly in shade: keep the cool-shade shift minimal or the caramel goes olive
  enhanceSoftFoodPbr(tileWallMat, 0.04, 0.015);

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
    color: 0xe7c0a5,
    roughness: 0.68,
    metalness: 0.0,
    envMapIntensity: 0.26,
  });
  enhanceSoftFoodPbr(coasterBaseMat, 0.03, 0.04);

  // Raised chunky milky-cream carved wooden puzzle tray slab (restored original beloved sunlit maple!)
  const raisedBoardMat = new THREE.MeshStandardMaterial({
    map: woodSet.map,
    bumpMap: woodSet.bumpMap,
    bumpScale: 0.006,
    color: 0xffebd1,
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });
  enhanceSoftFoodPbr(raisedBoardMat, 0.05, 0.05);

  const goldRimMat = new THREE.MeshStandardMaterial({
    color: 0xfad9aa,
    metalness: 0.0,
    roughness: 0.54,
    envMapIntensity: 0.34,
  });

  // Project a moving frond silhouette in table space, across the slab, lip and recessed cells.
  // Limit it to the outer corners so the shape and colour of a playable piece never change.
  const palmShade = new THREE.Vector4(2, 2, 0, 0);
  const fronds = makePalmShadowTexture();
  for (const surface of [tileCounterMat, honeyWoodMat, raisedBoardMat, goldRimMat, coasterBaseMat]) {
    const compile = surface.onBeforeCompile;
    surface.customProgramCacheKey = () => surface === goldRimMat ? 'palm_edge' : 'palm_wood';
    surface.onBeforeCompile = (shader, renderer) => {
      compile.call(surface, shader, renderer);
      shader.uniforms.uCanopy = { value: fronds };
      shader.uniforms.uPalm = { value: palmShade };
      shader.vertexShader = 'varying vec2 vTable;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
         vec4 localPoint = vec4(position, 1.0);
         #ifdef USE_INSTANCING
           localPoint = instanceMatrix * localPoint;
         #endif
         vTable = (modelMatrix * localPoint).xz;`);
      shader.fragmentShader = 'varying vec2 vTable; uniform vec4 uPalm; uniform sampler2D uCanopy;\n' +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec2 inward = uPalm.xy - abs(vTable);
          float side = vTable.x < 0.0 ? 1.0 : -1.0;
          vec2 p = (inward + vec2(0.72 + uPalm.z * side, 0.43)) / vec2(2.25, 2.65);
          float behind = 1.0 - smoothstep(-0.6, 0.4, vTable.y * side);
          float gobo = texture2D(uCanopy, clamp(p, 0.0, 1.0)).a * behind * smoothstep(0.0, 0.16, p.y);
          float feather = 1.0 - smoothstep(0.62, 1.38, inward.x);
          outgoingLight *= mix(vec3(1.0), vec3(0.32, 0.50, 0.72), gobo * uPalm.w * feather);
          #include <opaque_fragment>
        `);
    };
  }

  applyCounterFinish(coasterBaseMat, goldRimMat.color);
  applyCounterFinish(trayBodyMat, trayRimMat.color);

  const coasterHoverMat = new THREE.MeshStandardMaterial({
    map: pocketTex,
    color: 0x9cf0dc,
    emissive: 0x4ecfb4,
    emissiveIntensity: 0.52,
    roughness: 0.52,
  });

  // Lazily cached 4-theme procedural tabletop & matching serving-tray texture bank (0 KB bundle overhead!)
  const honeyPack: TableThemePack = {
    counterMap: tileSet.map,
    counterNormal: tileSet.normalMap,
    counterRoughness: 0.85,
    counterClearcoat: 0.12,
    counterNormalScale: 0.75,
    counterEnvIntensity: 0.42,
    wallMap: wallTileMap,
    boardMap: woodSet.map,
    boardBump: woodSet.bumpMap,
    boardRoughness: 0.56,
    pocketMap: pocketTex,
    outerWoodTint: 0xfaeadb,
    darkWoodTint: 0xe9c9ab,
    boardTint: 0xffebd1,
    pocketTint: 0xe7c0a5,
    rimTint: 0xfad9aa,
    trayBodyMap: honeyTrayTex.map,
    trayBodyBump: honeyTrayTex.bump,
    trayBodyTint: 0xffffff,
    trayBodyRoughness: 0.44,
    trayBodyClearcoat: 0.10,
    trayRimTint: 0x77cebd,
    trayRimRoughness: 0.46,
  };
  const themePacks: Partial<Record<TableThemeId, TableThemePack>> = {
    honey_wood: honeyPack,
  };
  let activeTableTheme: TableThemeId = 'honey_wood';

  const getPack = (theme: TableThemeId): TableThemePack => {
    const existing = themePacks[theme];
    if (existing) return existing;
    const built =
      theme === 'mosaic_tile'
        ? createMosaicTilePack()
        : theme === 'white_driftwood'
          ? createWhiteDriftwoodPack()
          : theme === 'rattan_linen'
            ? createRattanLinenPack()
            : honeyPack;
    themePacks[theme] = built;
    return built;
  };

  const applyTableTheme = (theme: TableThemeId): void => {
    const pack = getPack(theme);
    activeTableTheme = theme;

    // Preserve active counter UV repeat scaling set by BoardPropFactory.createCafeEnvironment()
    const repX = tileCounterMat.map?.repeat.x ?? 1;
    const repY = tileCounterMat.map?.repeat.y ?? 1;
    const wRepX = tileWallMat.map?.repeat.x ?? 3.2;
    const wRepY = tileWallMat.map?.repeat.y ?? 0.9;

    pack.counterMap.repeat.set(repX, repY);
    pack.counterNormal.repeat.set(repX, repY);
    pack.wallMap.repeat.set(wRepX, wRepY);

    tileCounterMat.color.setHex(theme === 'honey_wood' ? 0xf0d5c5 : 0xffffff);
    tileWallMat.color.setHex(theme === 'honey_wood' ? 0xeecdbb : 0xffffff);
    tileCounterMat.map = pack.counterMap;
    tileCounterMat.normalMap = pack.counterNormal;
    tileCounterMat.normalScale.set(pack.counterNormalScale, pack.counterNormalScale);
    tileCounterMat.roughness = pack.counterRoughness;
    tileCounterMat.clearcoat = pack.counterClearcoat;
    tileCounterMat.envMapIntensity = pack.counterEnvIntensity;
    tileCounterMat.roughnessMap = theme === 'honey_wood' ? tileSet.roughnessMap : null;
    tileCounterMat.needsUpdate = true;

    tileWallMat.map = pack.wallMap;
    tileWallMat.needsUpdate = true;

    honeyWoodMat.map = pack.boardMap;
    honeyWoodMat.bumpMap = pack.boardBump;
    honeyWoodMat.color.setHex(pack.outerWoodTint);
    honeyWoodMat.roughness = Math.max(0.62, pack.boardRoughness);
    honeyWoodMat.needsUpdate = true;

    honeyWoodDarkMat.map = pack.boardMap;
    honeyWoodDarkMat.bumpMap = pack.boardBump;
    honeyWoodDarkMat.color.setHex(pack.darkWoodTint);
    honeyWoodDarkMat.needsUpdate = true;

    raisedBoardMat.map = pack.boardMap;
    raisedBoardMat.bumpMap = pack.boardBump;
    raisedBoardMat.color.setHex(pack.boardTint);
    raisedBoardMat.roughness = pack.boardRoughness;
    raisedBoardMat.needsUpdate = true;

    coasterBaseMat.map = pack.pocketMap;
    coasterBaseMat.bumpMap = pack.boardBump;
    coasterBaseMat.color.setHex(pack.pocketTint);
    coasterBaseMat.needsUpdate = true;

    coasterHoverMat.map = pack.pocketMap;
    coasterHoverMat.needsUpdate = true;

    goldRimMat.color.setHex(pack.rimTint);
    goldRimMat.needsUpdate = true;

    // Live-switch EVERY serving tray (on board + in hand!) to match the active tabletop craftsmanship!
    trayBodyMat.map = pack.trayBodyMap;
    trayBodyMat.bumpMap = pack.trayBodyBump;
    trayBodyMat.color.setHex(pack.trayBodyTint);
    trayBodyMat.roughness = pack.trayBodyRoughness;
    trayBodyMat.clearcoat = pack.trayBodyClearcoat;
    trayBodyMat.needsUpdate = true;

    trayRimMat.color.setHex(pack.trayRimTint);
    trayRimMat.roughness = pack.trayRimRoughness;
    trayRimMat.needsUpdate = true;
  };

  return {
    marbleTex,
    shadowTex,
    palmShade,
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
    // Smooth clean carved pocket chamfer lip (adapts seamlessly with tabletop theme!)
    gold: goldRimMat,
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
    trayBody: trayBodyMat,
    trayRim: trayRimMat,
    matteDessert: matteDessertMat,
    glossyDessert: glossyDessertMat,
    garnishMat: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.44,
      clearcoatRoughness: 0.14,
      vertexColors: true,
      envMapIntensity: 0.62,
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
    coasterHover: coasterHoverMat,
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
    applyTableTheme,
    getTableTheme: () => activeTableTheme,
  };
}
