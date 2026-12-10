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
  if (!chunk.includes(key)) return;
  THREE.ShaderChunk.lights_physical_pars_fragment = chunk.replace(
    key,
    /* glsl */ `float softNL = mix( dotNL, 1.0 - ( 1.0 - dotNL ) * ( 1.0 - dotNL ), 0.55 );
	float termBand = smoothstep( 0.0, 0.16, dotNL ) * ( 1.0 - smoothstep( 0.16, 0.5, dotNL ) );
	vec3 irradiance = softNL * directLight.color * mix( vec3( 1.0 ), vec3( 1.16, 0.99, 0.88 ), termBand );`,
  );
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
  uClarity: { value: number };
  uTopRadius: { value: number };
  uFizz: { value: number };
}

export interface LiquidOptions {
  /** 0.55 = lush nectar, 0.82 = crisp cocktail, 0.94 = crystal champagne/mojito */
  clarity?: number;
  /** Approximate radius at the top liquid surface for crisp meniscus ring evaluation */
  topRadius?: number;
  /** Effervescent micro-fizz sparkle intensity (0..1.4) */
  fizz?: number;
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
        // Cool the shade side by shifting hue (multiply), never by adding light: adding brightness here
        // is what used to lift every shadow into the same milky value as the lit side.
        // (Shadow colour now comes from a blue sky / warm ground ambient; multiplying a cool tint here
        // turned yellows olive and whites grey.) Only a faint cool lift on the very darkest pixels.
        vec3 coolShade = mix(vec3(1.0), vec3(0.98, 0.99, 1.03), shadowMask * ${(skyShadow * 10).toFixed(3)});
        // Subtle soft matte clay rim (keeps chibi shapes plump)
        vec3 velvetRim = vec3(1.0, 0.98, 0.94) * fres * ${rimIntensity.toFixed(3)} * (0.35 + 0.65 * lum);
        gl_FragColor.rgb = gl_FragColor.rgb * coolShade + velvetRim;
      }
      #include <dithering_fragment>
      `,
    );
  };
}

/**
 * Upgrades transparent glassware into crisp sunlit studio crystal:
 * - Ultra-clean transparent center (zero milky fog hiding the drink/ice/straw inside!)
 * - Crisp Fresnel sky-white edge silhouette + subtle thick-glass base bounce
 * - Dual sharp specular highlight ribbons WITH specular alpha boost so curved white glass glints stay razor-sharp!
 */
function enhanceCrystalGlass(
  mat: THREE.MeshPhysicalMaterial,
  baseOpacity: number,
  edgeOpacity: number,
  rimBoost = 0.36,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vGlassLocalPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvGlassLocalPos = position;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vGlassLocalPos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.8);

        // Anisotropic cylindrical studio window/sun specular ribbons (works cleanly at 50-deg top-down angle!)
        vec2 nHoriz = length(N.xz) > 0.001 ? normalize(N.xz) : vec2(0.0, 1.0);
        float sideMask = 1.0 - smoothstep(0.65, 0.95, abs(N.y));
        // Primary sleek crystal reflection ribbon on left-front curve of every glass (sharp & fine, never milky!)
        float mainBar = pow(max(dot(nHoriz, normalize(vec2(-0.62, 0.78))), 0.0), 72.0) * sideMask;
        float mainCore = pow(max(dot(nHoriz, normalize(vec2(-0.62, 0.78))), 0.0), 230.0) * sideMask;
        // Secondary fine cool-sky rim streak on right-front curve
        float skyBar = pow(max(dot(nHoriz, normalize(vec2(0.76, 0.65))), 0.0), 64.0) * sideMask;

        // 3D pinpoint highlight on curved shoulders, stem & rounded crystal rim lip
        vec3 Lsun = normalize(vec3(-0.54, 0.62, 0.56));
        vec3 Hsun = normalize(Lsun + V);
        float specPin = pow(max(dot(N, Hsun), 0.0), 190.0) * 1.55;

        // Crisp glowing upper glass lip + thick solid crystal base/foot catch-light
        float baseThick = (1.0 - smoothstep(0.006, 0.052, vGlassLocalPos.y)) * 0.24;
        float lipRing = smoothstep(0.42, 0.90, abs(N.y)) * smoothstep(0.28, 0.34, vGlassLocalPos.y);
        float lipShine = lipRing * (0.46 + 0.85 * pow(max(dot(nHoriz, normalize(vec2(-0.55, 0.83))), 0.0), 6.0));

        float specEnergy = mainCore * 1.15 + mainBar * 0.28 + skyBar * 0.24 + specPin * 0.85 + lipShine * 0.65;
        float alphaBase = mix(${baseOpacity.toFixed(3)}, ${edgeOpacity.toFixed(3)}, fres)
                        + baseThick * (0.28 + 0.68 * fres)
                        + lipRing * 0.42;
        // Specular reflections on crystal glass are physically bright even over ultra-clear centers!
        gl_FragColor.a = clamp(alphaBase + specEnergy * 0.64, 0.02, 0.94);

        vec3 glassRimCol = vec3(0.92, 0.99, 1.0) * (fres * ${rimBoost.toFixed(3)} + baseThick * 0.30 + lipShine * 0.72);
        vec3 glassSpecCol = vec3(1.0, 0.995, 0.97) * (mainCore * 1.65 + mainBar * 0.38 + specPin)
                          + vec3(0.84, 0.97, 1.0) * (skyBar * 0.44);
        gl_FragColor.rgb = gl_FragColor.rgb * 0.42 + glassRimCol + glassSpecCol;
      }
      #include <dithering_fragment>
      `,
      );
  };
}

/** Upgrades ice cubes into crisp sparkling faceted crystal (clear center + bright frosty-white beveled edges!). */
function enhanceCrystalIce(mat: THREE.MeshPhysicalMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPosition);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 1.65);
        vec3 Lsun = normalize(vec3(-0.48, 0.74, 0.46));
        vec3 Hsun = normalize(Lsun + V);
        float glint = pow(max(dot(N, Hsun), 0.0), 84.0) * 1.95;
        float topFrost = smoothstep(0.55, 0.95, N.y) * 0.32;
        gl_FragColor.a = clamp(mix(0.42, 0.94, fres) + topFrost * 0.35 + glint * 0.55, 0.36, 0.98);
        vec3 iceBase = mix(vec3(0.78, 0.95, 1.0), vec3(0.98, 1.0, 1.0), clamp(fres * 0.92 + topFrost, 0.0, 1.0));
        gl_FragColor.rgb = iceBase * 0.95 + vec3(1.0, 1.0, 1.0) * glint;
      }
      #include <dithering_fragment>
      `,
    );
  };
}

/** Procedural sunlit colored caustic light pool + delicate glass base ring cast onto white porcelain! */
export function createCausticTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Soft colored jewel tint beneath & opposite the sun
  const baseG = ctx.createRadialGradient(cx + 4, cy + 3, 4, cx + 4, cy + 3, 56);
  baseG.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
  baseG.addColorStop(0.50, 'rgba(255, 255, 255, 0.38)');
  baseG.addColorStop(0.80, 'rgba(255, 255, 255, 0.16)');
  baseG.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 0, size, size);

  // Focused sunlit refracted caustic crescent (jewel sunlight pooling through the liquid lens!)
  const focusG = ctx.createRadialGradient(cx + 15, cy + 10, 2, cx + 13, cy + 8, 32);
  focusG.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  focusG.addColorStop(0.45, 'rgba(255, 255, 255, 0.60)');
  focusG.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = focusG;
  ctx.beginPath();
  ctx.arc(cx + 13, cy + 8, 32, 0, Math.PI * 2);
  ctx.fill();

  // Crisp refracted glass-base jewel rim arc
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.60)';
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.arc(cx + 3, cy + 2, 35, -0.7, 2.0);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
      dark ? `rgba(206, 156, 112, ${0.10 + rnd() * 0.08})` : `rgba(255, 248, 236, ${0.10 + rnd() * 0.10})`,
    );
    strokeGrain(ctxB, false, size, y0, amp, freq, phase, width * 0.6, dark ? 'rgba(104,104,104,0.14)' : 'rgba(150,150,150,0.10)');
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

/**
 * Physically-inspired Crystal Translucent Sloshing Liquid Shader!
 * Key real-liquid optical cues:
 * 1. Beer-Lambert optical clarity: center & top-down view look CLEARLY through the drink (alpha 0.44..0.64)
 *    so submerged ice cubes, straw, citrus slices & white porcelain glow right through!
 * 2. Edge optical thickening: grazing cylinder edges deepen into rich saturated jewel absorption (alpha 0.84..0.92).
 * 3. Concave meniscus ring + animated surface wave normal: crisp bright liquid-contact rim & dancing sunlight glints!
 * 4. Internal refracted sun caustic glow: warm-bright glowing core opposite the key sun (zero matte plastic look!).
 * 5. Specular alpha boost: sharp wet specular highlights stay 100% crisp even over ultra-clear liquid centers.
 */
export function createSloshLiquidMaterial(
  bottomHex: string,
  topHex: string,
  glowHex: string,
  liquidYMin: number,
  liquidYMax: number,
  opts?: LiquidOptions,
): { mat: THREE.ShaderMaterial; uniforms: LiquidUniforms } {
  const uniforms: LiquidUniforms = {
    uTime: { value: 0 },
    uTilt: { value: new THREE.Vector2(0, 0) },
    uBottomColor: { value: new THREE.Color(bottomHex) },
    uTopColor: { value: new THREE.Color(topHex) },
    uGlowColor: { value: new THREE.Color(glowHex) },
    uClarity: { value: opts?.clarity ?? 0.82 },
    uTopRadius: { value: opts?.topRadius ?? 0.118 },
    uFizz: { value: opts?.fizz ?? 0.85 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uYMin: { value: liquidYMin },
      uYMax: { value: liquidYMax },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uTilt;
      uniform float uYMin;
      uniform float uYMax;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vNormalL;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 p = position;
        float h = clamp((p.y - uYMin) / max(0.001, uYMax - uYMin), 0.0, 1.0);
        float topFactor = smoothstep(0.45, 1.0, h);
        float slosh = (p.x * uTilt.x + p.z * uTilt.y) * topFactor;
        float ripple = sin(uTime * 4.6 + p.x * 28.0 + p.z * 23.0) * 0.0038 * smoothstep(0.75, 1.0, h);
        p.y += clamp(slosh, -0.044, 0.044) + ripple;

        vH = h;
        vLocalPos = p;
        vNormalL = normalize(normal);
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
      uniform float uClarity;
      uniform float uTopRadius;
      uniform float uFizz;
      varying float vH;
      varying vec3 vNormalW;
      varying vec3 vNormalL;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        // Align with the sunlit island key light (-4.8, 8.8, 3.8) + crisp seaside back-rim
        vec3 Lkey = normalize(vec3(-0.46, 0.80, 0.37));
        vec3 Lrim = normalize(vec3(0.32, 0.56, -0.76));

        float isTop = smoothstep(0.50, 0.86, vNormalL.y);
        float radial = clamp(length(vLocalPos.xz) / max(0.035, uTopRadius), 0.0, 1.0);

        // Live shimmering liquid surface wave normal + concave meniscus tilt near inner glass wall
        vec3 Nsurf = N;
        if (isTop > 0.01) {
          float wx = cos(vLocalPos.x * 46.0 + uTime * 3.1 + vLocalPos.z * 18.0) * 0.135;
          float wz = sin(vLocalPos.z * 42.0 - uTime * 2.7 + vLocalPos.x * 16.0) * 0.135;
          vec2 radDir = length(vLocalPos.xz) > 0.002 ? normalize(vLocalPos.xz) : vec2(0.0);
          float menTilt = smoothstep(0.70, 1.0, radial) * 0.52;
          Nsurf = normalize(N + vec3(wx - radDir.x * menTilt, 0.0, wz - radDir.y * menTilt) * isTop);
        }

        float ndv = clamp(dot(Nsurf, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.5);
        float ndl = clamp(dot(Nsurf, Lkey), 0.0, 1.0);

        vec3 Hkey = normalize(Lkey + V);
        vec3 Hrim = normalize(Lrim + V);

        // Sharp energy-conserving liquid specular reflections (wet pinpoint sun glint + glossy ripple flash!)
        float specPin = pow(max(dot(Nsurf, Hkey), 0.0), 140.0) * 2.25;
        float specWet = pow(max(dot(Nsurf, Hkey), 0.0), 28.0) * 0.36;
        float specRim = pow(max(dot(Nsurf, Hrim), 0.0), 76.0) * 0.95;

        // Beer-Lambert optical absorption: luminous clear center -> deep saturated jewel depth at grazing edges & base!
        vec3 coreCol = mix(uBottomColor, uTopColor, smoothstep(0.04, 0.86, vH));
        // Grazing edges & bottom curve deepen optically into rich jewel refraction (creates real glass-wall depth!)
        float edgeThick = pow(1.0 - ndv, 1.35) * (1.0 - isTop * 0.65);
        float bottomDepth = (1.0 - smoothstep(0.0, 0.34, vH)) * (1.0 - isTop);
        vec3 sideCol = mix(coreCol * 1.08, uBottomColor * 0.68, clamp(edgeThick * 0.85 + bottomDepth * 0.35, 0.0, 0.95));

        // Internal refracted caustic crescent (sunlight focusing through curved liquid cylinder -> glows like real juice/wine!)
        float oppositeSun = pow(clamp(dot(-N, Lkey) * 0.68 + 0.32, 0.0, 1.0), 1.9);
        float causticZone = smoothstep(0.04, 0.28, vH) * (1.0 - smoothstep(0.45, 0.88, vH)) * (1.0 - isTop);
        float causticGlow = (oppositeSun * 0.72 + causticZone * 0.55) * (0.48 + 0.52 * uClarity);

        // Top liquid pool: clear see-through core + crisp dark-saturated meniscus outline + bright wet surface crescent!
        float meniscusRing = smoothstep(0.76, 0.94, radial) * isTop;
        float meniscusOuter = smoothstep(0.88, 0.995, radial) * isTop;
        // Directional bright meniscus catch-light crescent along the sunlit & back-lit inner liquid edge!
        vec2 radN = length(vLocalPos.xz) > 0.002 ? normalize(vLocalPos.xz) : vec2(0.0, 1.0);
        float sunCrescent = pow(clamp(dot(radN, normalize(vec2(-0.55, 0.84))) * 0.5 + 0.5, 0.0, 1.0), 3.0);
        float oppCrescent = pow(clamp(dot(radN, normalize(vec2(0.55, -0.84))) * 0.5 + 0.5, 0.0, 1.0), 4.0);
        float meniscusGlint = meniscusOuter * (0.42 + 1.35 * sunCrescent + 0.85 * oppCrescent);

        // Surface ripple shimmer line across the open liquid pool
        float topShimmer = isTop * (1.0 - meniscusRing * 0.6) *
          pow(clamp(dot(Nsurf, normalize(vec3(-0.35, 0.82, 0.45) + V)), 0.0, 1.0), 54.0) * 1.45;

        // Makoto-Shinkai style crisp dark-jewel meniscus outline right next to the white highlight!
        vec3 topCol = mix(uTopColor * 1.08, uBottomColor * 0.70, meniscusRing * 0.82);

        vec3 liquidCol = mix(sideCol, topCol, isTop);
        // Subtle directional shading + radiant internal caustic core
        liquidCol = liquidCol * (0.74 + 0.36 * ndl) + uGlowColor * (causticGlow * 0.68 + fresnel * 0.22);

        // Effervescent rising micro-carbonation glints inside the liquid
        float b1 = sin(vLocalPos.x * 78.0 + sin(uTime * 1.7 + vLocalPos.y * 18.0)) *
                   sin(vLocalPos.z * 72.0) *
                   sin(vLocalPos.y * 92.0 - uTime * 5.2);
        float b2 = sin(vLocalPos.x * 112.0 - 1.3) *
                   cos(vLocalPos.z * 105.0 + 0.9) *
                   sin(vLocalPos.y * 130.0 - uTime * 7.4);
        float fizz = (smoothstep(0.84, 0.98, b1) * 0.55 + smoothstep(0.88, 0.99, b2) * 0.45) * uFizz;

        // Crisp glistening white wet meniscus highlight + surface ripple sparkle + sky reflection
        vec3 skyTint = vec3(0.88, 0.97, 1.0);
        liquidCol += mix(uGlowColor, vec3(1.0), 0.84) * (meniscusGlint * 1.05 + fizz * 0.95);
        liquidCol += skyTint * (fresnel * isTop * 0.45 + specRim * 0.65);
        liquidCol += vec3(1.0, 0.99, 0.94) * (specPin + specWet + topShimmer);

        // TRUE CRYSTAL TRANSLUCENCY ALPHA:
        // - Looking straight down into top pool: crystal clear (0.34..0.54) so submerged ice, straw & fruit pop!
        // - Center of curved side wall: luminous clear jewel transmission (0.50..0.68)
        // - Grazing outer wall & meniscus edge: rich optical absorption (0.86..0.95)
        // - Wet specular highlights & meniscus arc push alpha -> 0.98 so liquid gleams razor-sharp!
        float topCenterA = mix(0.56, 0.34, uClarity);
        float sideCenterA = mix(0.72, 0.50, uClarity);
        float sideEdgeA = mix(0.94, 0.85, uClarity * 0.45);
        float baseDepthA = (1.0 - smoothstep(0.0, 0.32, vH)) * 0.14;
        float sideAlpha = mix(sideCenterA, sideEdgeA, edgeThick) + baseDepthA;
        float topAlpha = mix(topCenterA, sideEdgeA, meniscusRing * 0.90);
        float bodyAlpha = mix(sideAlpha, topAlpha, isTop);

        float specAlphaBoost = (specPin * 0.58 + topShimmer * 0.58 + specRim * 0.38 + meniscusGlint * 0.62 + fizz * 0.42);
        float finalAlpha = clamp(bodyAlpha + specAlphaBoost, 0.30, 0.98);

        gl_FragColor = vec4(liquidCol, finalAlpha);
      }
    `,
  });

  return { mat, uniforms };
}

/**
 * Animated 3D Rising Effervescent Fizz Bubbles Shader (1 draw call per drink, GPU vertex-animated!).
 * Loops tiny sparkling crystal spheres continuously upward inside [yMin, yMax], popping softly at the meniscus.
 */
export function createFizzBubblesMaterial(
  tintHex: string,
  yMin: number,
  yMax: number,
  timeUniform: { value: number },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: timeUniform,
      uYMin: { value: yMin },
      uYMax: { value: yMax },
      uTint: { value: new THREE.Color(tintHex) },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uYMin;
      uniform float uYMax;
      attribute vec3 aBubbleData; // x = baseCenterY, y = speed, z = phase
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vFade;

      void main() {
        float span = max(0.04, uYMax - uYMin);
        float raw = (aBubbleData.x - uYMin) / span + uTime * aBubbleData.y;
        float t = fract(raw);
        float yShift = (uYMin + t * span) - aBubbleData.x;

        // Gentle organic rising wiggle
        float wob = uTime * 3.4 + aBubbleData.z;
        vec3 p = position;
        p.y += yShift;
        p.x += sin(wob) * 0.0045;
        p.z += cos(wob * 0.85) * 0.0045;

        vFade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.84, 1.0, t));
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      varying float vFade;

      void main() {
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(vViewPos);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.6);
        vec3 H = normalize(normalize(vec3(-0.45, 0.78, 0.44)) + V);
        float glint = pow(max(dot(N, H), 0.0), 42.0) * 1.8;
        vec3 col = mix(uTint, vec3(1.0), 0.75) * (0.65 + 0.65 * fres) + vec3(1.0) * glint;
        float alpha = clamp((0.35 + fres * 0.55 + glint * 0.55) * vFade, 0.0, 0.92);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export interface SalonMaterialBank {
  marbleTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  grainTex: THREE.CanvasTexture;
  glowTex: THREE.CanvasTexture;
  causticTex: THREE.CanvasTexture;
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
  installSoftClayDiffuse();
  const marbleTex = createMarbleTexture();
  const shadowTex = createSoftShadowTexture();
  const grainTex = createMicroGrainTexture();
  const glowTex = createGlowTexture();
  const causticTex = createCausticTexture();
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
    color: 0xf8feff,
    transparent: true,
    opacity: 0.12,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 0.95,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.05,
    depthWrite: false,
  });
  enhanceCrystalGlass(glassMat, 0.025, 0.56, 0.38);

  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0xeafcff,
    transparent: true,
    opacity: 0.44,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 0.90,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.15,
    depthWrite: true,
  });
  enhanceCrystalIce(iceMat);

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
    causticTex,
    tileTex: tileSet.map,
    woodTex: woodSet.map,
    glass: glassMat,
    frostedCloche: clocheMat,
    ice: iceMat,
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
