// 《满杯海风》 Hand-sculpted drinks, sweets and savory dishes.
import { buildSavoryMenu } from './savoryMenu';
import { buildSweetMenu } from './sweetMenu';

import * as THREE from 'three';
import type { SkuId } from '../../core/skus';
import { makeCanvas } from '../../platform/index';
import {
  applyVerticalAo,
  bakeAndMerge,
  type BakePart,
  createSloshLiquidMaterial,
  type LiquidUniforms,
  mergePlainParts,
  type SalonMaterialBank,
} from '../look/materials';
import { makeAcnhMat } from './acnhSculpt';

export interface SkuMeshInstance {
  root: THREE.Group;
  sku: SkuId;
  /** Cocktails expose their liquid uniforms so drag/drop tilts & ripples the drink in 3D */
  liquidUniforms?: LiquidUniforms;
  /** Desserts get playful Q-bounce squash & stretch physics */
  isDessert: boolean;
  contact: THREE.Mesh;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. HAND-PAINTED PROCEDURAL PAINTERLY TEXTURES (0 KB Bundle Overhead!)
// ══════════════════════════════════════════════════════════════════════════════

function makeCitrusWheelTexture(rindHex: string, pithHex: string, pulpHex: string, pulpHiHex: string): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  ctx.fillStyle = rindHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 65, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pithHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 55, 0, Math.PI * 2);
  ctx.fill();

  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.06;
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 51);
    g.addColorStop(0.0, pulpHiHex);
    g.addColorStop(0.72, pulpHex);
    g.addColorStop(1.0, pulpHiHex);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * 6, cy + Math.sin((a0 + a1) * 0.5) * 6);
    ctx.arc(cx, cy, 50, a0, a1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, a0 + 0.08, a1 - 0.08);
    ctx.stroke();
  }

  ctx.fillStyle = pithHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCandyStripeTexture(stripeHex: string, baseHex = '#fffaf0', repeatY = 5): THREE.CanvasTexture {
  const s = 64;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = stripeHex;
  for (let i = -s; i < s * 2; i += s) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 26, 0);
    ctx.lineTo(i + 26 + s, s);
    ctx.lineTo(i + s, s);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, repeatY);
  return tex;
}

function makeStrawberryTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#ff5c7a');
  grad.addColorStop(0.28, '#f01f44');
  grad.addColorStop(0.80, '#d81034');
  grad.addColorStop(1.0, '#ba0a2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  for (let row = 0; row < 7; row++) {
    const y = 16 + row * 15;
    const cols = row < 2 ? 5 : 8;
    for (let col = 0; col <= cols; col++) {
      const x = ((col + (row % 2) * 0.5) / cols) * s;
      ctx.fillStyle = 'rgba(110, 6, 20, 0.44)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 2.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf78';
      ctx.beginPath();
      ctx.ellipse(x, y, 2.1, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Hand-painted plump drupelet raspberry texture (glossy crimson-ruby berry bumps + specular highlights!). */
function makeRaspberryTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a80c32';
  ctx.fillRect(0, 0, s, s);

  const rows = 6;
  const cols = 8;
  const r = 9.4;
  for (let row = 0; row <= rows; row++) {
    const y = (row / rows) * s;
    for (let col = -1; col <= cols; col++) {
      const x = ((col + (row % 2) * 0.5) / cols) * s;
      const g = ctx.createRadialGradient(x - 2.6, y - 2.8, 1.0, x, y, r);
      g.addColorStop(0.0, '#ff809c');
      g.addColorStop(0.32, '#f22452');
      g.addColorStop(0.80, '#c8103a');
      g.addColorStop(1.0, '#880828');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Tiny glossy berry drupelet highlight dot
      ctx.fillStyle = 'rgba(255, 232, 240, 0.65)';
      ctx.beginPath();
      ctx.arc(x - 2.6, y - 3.0, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Hand-painted botanical mint leaf with vibrant spring-green lamina, pale central midrib & feather veins! */
function makeMintLeafTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, s, 0, 0);
  grad.addColorStop(0.0, '#2aa83c');
  grad.addColorStop(0.50, '#44cc4a');
  grad.addColorStop(0.92, '#7ce858');
  grad.addColorStop(1.0, '#9cf46c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Soft darker leaf-edge shading
  const edgeG = ctx.createRadialGradient(s * 0.5, s * 0.48, s * 0.14, s * 0.5, s * 0.5, s * 0.64);
  edgeG.addColorStop(0, 'rgba(255, 255, 220, 0.14)');
  edgeG.addColorStop(0.72, 'rgba(30, 120, 40, 0.0)');
  edgeG.addColorStop(1, 'rgba(18, 96, 32, 0.24)');
  ctx.fillStyle = edgeG;
  ctx.fillRect(0, 0, s, s);

  // Crisp luminous central midrib
  ctx.strokeStyle = 'rgba(222, 255, 176, 0.84)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.96);
  ctx.lineTo(s * 0.5, s * 0.14);
  ctx.stroke();

  // 4 pairs of graceful botanical lateral veins
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(218, 255, 172, 0.62)';
  for (let i = 0; i < 4; i++) {
    const y0 = s * (0.80 - i * 0.16);
    const y1 = y0 - s * 0.14;
    const span = s * (0.34 - i * 0.045);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 0.5, y0);
      ctx.quadraticCurveTo(s * 0.5 + dir * span * 0.55, y0 - s * 0.05, s * 0.5 + dir * span, y1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hand-painted rosy-coral-to-apricot-gold crescent peach wedge texture (1:1 with sku_peach_bellini!). */
function makePeachWedgeTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  // UV radial map: center (0.5, 0.5) -> outer curved skin arc at radius 0.5
  const g = ctx.createRadialGradient(s * 0.5, s * 0.52, s * 0.08, s * 0.5, s * 0.5, s * 0.52);
  g.addColorStop(0.0, '#fff0b8');
  g.addColorStop(0.62, '#ffde80');
  g.addColorStop(0.78, '#ff995a');
  g.addColorStop(0.90, '#f85a48');
  g.addColorStop(1.0, '#e83e3c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Subtle glistening juicy fiber arcs
  ctx.strokeStyle = 'rgba(255, 248, 224, 0.34)';
  ctx.lineWidth = 2.0;
  for (let r = 22; r <= 44; r += 11) {
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, r, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hand-painted Japanese golden-vanilla buttercake sponge crumb texture (for Berry Cake!). */
function makeSpongeCrumbTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0.0, '#f4b448'); // warm toasted top crust
  g.addColorStop(0.18, '#ffd46e');
  g.addColorStop(0.84, '#fcc858');
  g.addColorStop(1.0, '#e8a238'); // warm toasted base
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Delicate airy golden cake-crumb micro-pores
  let seed = 9187;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 160; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const rr = 0.8 + rnd() * 2.2;
    ctx.fillStyle = rnd() > 0.38 ? 'rgba(212, 134, 34, 0.28)' : 'rgba(255, 246, 206, 0.34)';
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Hand-painted juicy cut-strawberry cross-section texture (ruby-red border + pale creamy-pink heart veins!). */
function makeCutStrawberryTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eb1c42';
  ctx.fillRect(0, 0, s, s);

  const cx = s * 0.5;
  const cy = s * 0.52;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, s * 0.48);
  g.addColorStop(0.0, '#fff2f4');
  g.addColorStop(0.28, '#ff98ae');
  g.addColorStop(0.62, '#f63458');
  g.addColorStop(1.0, '#d81034');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Delicate pale berry-heart core and radial juice veins!
  ctx.fillStyle = '#fff5f7';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 13, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 232, 238, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 12);
    ctx.lineTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 34);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Hand-painted silky warm Japanese caramel-pudding custard gradient texture! */
function makeCaramelCustardTexture(): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0.0, '#ffe47c'); // silky sunlit vanilla top
  g.addColorStop(0.45, '#ffd052');
  g.addColorStop(0.84, '#f8b434');
  g.addColorStop(1.0, '#df8c20'); // warm caramel-soaked base glow!
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Ultra-soft painterly horizontal custard sheen bands
  ctx.fillStyle = 'rgba(255, 250, 218, 0.14)';
  ctx.fillRect(0, s * 0.18, s, s * 0.14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** One atlas for the cap and flanks. Repeated matcha slices can share a single draw. */
function makeMatchaAtlas(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = makeCanvas(w, h * 2);
  const ctx = c.getContext('2d')!;

  // Soft pale vanilla-matcha cream base
  ctx.fillStyle = '#f5f8de';
  ctx.fillRect(0, 0, w, h);

  // Seven visible crepe bands survive mip filtering at the board's 20–30px scale.
  const layers = 7;
  const step = h / layers;
  for (let i = 0; i < layers; i++) {
    const yBase = i * step;
    // Slight organic hand-layered wave along the horizontal crepe edge
    const drawWaveBand = (yOff: number, bandH: number, fill: string, amp: number, phase: number) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const wy = yBase + yOff + Math.sin((x / w) * Math.PI * 4 + phase) * amp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      for (let x = w; x >= 0; x -= 8) {
        const wy = yBase + yOff + bandH + Math.sin((x / w) * Math.PI * 4 + phase + 0.6) * amp;
        ctx.lineTo(x, wy);
      }
      ctx.closePath();
      ctx.fill();
    };

    // Matcha crepe sheet (rich Kyoto Uji olive-jade green, top-most sheet thickest)
    const crepeCol = i % 2 === 0 ? '#508128' : '#77af32';
    const crepeH = i === 0 ? step * 0.68 : step * 0.54;
    drawWaveBand(0, crepeH, crepeCol, 1.35, i * 1.15);

    // Warm dark-matcha shadow crease directly under each crepe sheet
    drawWaveBand(crepeH, step * 0.09, 'rgba(72, 112, 34, 0.30)', 1.1, i * 1.15);

    // Soft pale-yellow whipped vanilla cream layer
    if (i < layers - 1) {
      drawWaveBand(crepeH + step * 0.08, step * 0.38, '#f7fae2', 1.0, i * 1.15 + 0.4);
    }
  }

  // Soft vertical AO darkening gently toward bottom plate contact
  const ao = ctx.createLinearGradient(0, 0, 0, h);
  ao.addColorStop(0.0, 'rgba(60, 96, 26, 0.14)');
  ao.addColorStop(0.15, 'rgba(255, 255, 255, 0.0)');
  ao.addColorStop(0.84, 'rgba(255, 255, 255, 0.0)');
  ao.addColorStop(1.0, 'rgba(66, 98, 28, 0.22)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, 0, w, h);

  // Powdered top, with a cream leaf stencil near the narrow end.
  const s = w;
  ctx.save();
  ctx.translate(0, h);
  const g = ctx.createRadialGradient(s * 0.5, s * 0.48, 8, s * 0.5, s * 0.5, s * 0.64);
  g.addColorStop(0.0, '#7eb642');
  g.addColorStop(0.65, '#6ca234');
  g.addColorStop(1.0, '#5a8e2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Fine velvet matcha powder micro-speckles
  let seed = 4242;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(162, 212, 92, 0.28)' : 'rgba(56, 94, 24, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rnd() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#eef6bc';
  ctx.beginPath();
  ctx.moveTo(121, 175);
  ctx.bezierCurveTo(93, 181, 100, 206, 126, 221);
  ctx.quadraticCurveTo(142, 183, 121, 175);
  ctx.fill();
  ctx.strokeStyle = '#81ac4b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(111, 166);
  ctx.quadraticCurveTo(125, 186, 124, 209);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. HIGH-CRAFT SCULPTED 3D GEOMETRY GENERATORS (Exact Mathematical Alignment!)
// ══════════════════════════════════════════════════════════════════════════════

/** Builds a smooth LatheGeometry with optional vintage vertical flutes & clean vertical UVs! */
function buildFlutedLatheGeo(
  pts: THREE.Vector2[],
  segs: number,
  flutes = 0,
  fluteAmp = 0.0,
  fluteYMin = 0,
  fluteYMax = 1,
): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(pts, segs);
  if (flutes > 0 && fluteAmp > 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.025 || y < fluteYMin || y > fluteYMax) continue;
      const tY = (y - fluteYMin) / Math.max(0.001, fluteYMax - fluteYMin);
      const env = Math.sin(Math.min(1, Math.max(0, tY)) * Math.PI);
      const ang = Math.atan2(z, x);
      const mod = 1 + Math.cos(ang * flutes) * fluteAmp * env;
      pos.setX(i, x * mod);
      pos.setZ(i, z * mod);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/** Builds a plump rounded botanical mint leaf with clean [0..1] UVs for painted veins & natural cup arch! */
function buildPlumpMintLeafGeo(length = 0.068, width = 0.046): THREE.BufferGeometry {
  const segL = 6;
  const segW = 4;
  const cols = segW + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let il = 0; il <= segL; il++) {
    const v = il / segL; // 0 = base stem, 1 = rounded cute tip
    // Plump rounded ovate leaf silhouette (widest at v = 0.42, cute soft tip!)
    const halfW = width * 0.5 * Math.pow(Math.sin(Math.pow(v, 0.78) * Math.PI), 0.78);
    // Gentle graceful arch along leaf length
    const archY = Math.sin(v * Math.PI * 0.88) * length * 0.16;
    const z = v * length;
    for (let iw = 0; iw <= segW; iw++) {
      const u = iw / segW; // 0..1 across width
      const s = u * 2 - 1; // -1..+1
      const x = s * halfW;
      // Soft botanical V-cup upward along the midrib
      const cupY = Math.abs(s) * width * 0.11 * Math.sin(v * Math.PI);
      pos.push(x, archY + cupY, z);
      uv.push(u, v);
    }
  }
  for (let il = 0; il < segL; il++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = il * cols + iw;
      const b = (il + 1) * cols + iw;
      const c = (il + 1) * cols + (iw + 1);
      const d = il * cols + (iw + 1);
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a subtly dimpled drupelet raspberry sphere so its silhouette catches real berry highlights! */
function buildDrupeletRaspberryGeo(radius = 0.036): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const theta = Math.atan2(z, x);
    const phi = Math.acos(THREE.MathUtils.clamp(y / len, -1, 1));
    // Gentle organic berry bump modulation + plump slightly dome-like raspberry silhouette
    const bump = 1.0 + 0.055 * Math.sin(theta * 6.0) * Math.sin(phi * 5.0);
    const domeY = y > 0 ? 1.06 : 0.94;
    pos.setXYZ(i, x * bump, y * bump * domeY, z * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Continuous star-nozzle frosting. Twisting the ridges of a closed mound keeps
 * adjacent folds connected, even at the peak and when squashed on landing. */
function buildStarPipedSwirlGeo(radius: number, height: number, turns = 2.2): THREE.BufferGeometry {
  const n = 24;
  const rows = 12;
  const points: number[] = [0, -height * 0.12, 0];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const cap = j === 0 ? 0.68 : j === rows ? 0.55 : 1;
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const phase = t * Math.PI * 2 * turns - a;
      const flute = Math.cos(a * 6 - t * 5.8);
      const spiral = Math.cos(phase) * (1 - 0.30 * t);
      const r = radius * cap * Math.pow(1 - t * 0.96, 0.72) * (1 + 0.105 * flute + 0.13 * spiral);
      const curl = Math.pow(t, 4);
      points.push(
        Math.cos(a) * r - radius * 0.22 * curl,
        (t * 1.04 - 0.075 + Math.sin(phase) * 0.052 * (1 - t)) * height,
        Math.sin(a) * r + radius * 0.09 * curl,
      );
      const k = j * n + 1 + i;
      const next = j * n + 1 + (i + 1) % n;
      if (j === 0) index.push(0, k, next);
      else index.push(k - n, k, next - n, next - n, k, next);
      if (j === rows) index.push(1 + n * (rows + 1), next, k);
    }
  }
  points.push(-radius * 0.24, height, radius * 0.09);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds ONE continuous sculpted glossy dripping caramel glaze cap clinging smoothly down the flan!
 */
function buildContinuousDripGlazeGeo(
  topY: number,
  crownR: number,
  skirtTopY: number,
  dripBaseY: number,
  dripAmp: number,
  drips: number,
  radiusAtY: (y: number) => number,
  aSegs = 64,
  rSegs = 14,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const stride = aSegs + 1;

  for (let ir = 0; ir <= rSegs; ir++) {
    const v = ir / rSegs;
    for (let ia = 0; ia <= aSegs; ia++) {
      const theta = (ia / aSegs) * Math.PI * 2;
      const wave =
        0.5 +
        0.36 * Math.sin(theta * drips + 0.4) +
        0.14 * Math.cos(theta * (drips - 2) - 0.9);
      const hemY = dripBaseY - wave * dripAmp;

      let y: number;
      let r: number;
      if (v <= 0.44) {
        const u = v / 0.44;
        const ang = u * Math.PI * 0.5;
        y = skirtTopY + Math.cos(ang) * (topY - skirtTopY);
        r = Math.sin(ang) * crownR;
      } else {
        const u = (v - 0.44) / 0.56;
        y = THREE.MathUtils.lerp(skirtTopY, hemY, u);
        const dripBead = Math.sin(Math.pow(u, 1.8) * Math.PI) * 0.004 * (0.55 + 0.45 * wave);
        r = radiusAtY(y) + 0.0050 + dripBead;
      }
      pos.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
    }
  }

  const lastRow = rSegs + 1;
  for (let ia = 0; ia <= aSegs; ia++) {
    const srcIdx = rSegs * stride + ia;
    const x = pos[srcIdx * 3];
    const y = pos[srcIdx * 3 + 1];
    const z = pos[srcIdx * 3 + 2];
    pos.push(x * 0.92, y + 0.003, z * 0.92);
  }

  for (let ir = 0; ir < lastRow; ir++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + (ia + 1);
      const d = ir * stride + (ia + 1);
      idx.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted 3D citrus wheel disc (with crisp circular top/bottom UVs for painted pulp segments!). */
function buildCitrusWheelGeo(radius = 0.072, thickness = 0.020, segs = 24): THREE.BufferGeometry {
  const d = thickness / 2;
  const geo = new THREE.LatheGeometry([
    new THREE.Vector2(0, -d),
    new THREE.Vector2(radius * 0.93, -d),
    new THREE.Vector2(radius, -d * 0.46),
    new THREE.Vector2(radius, d * 0.46),
    new THREE.Vector2(radius * 0.93, d),
    new THREE.Vector2(0, d),
  ], segs);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (radius * 2) + 0.5, pos.getZ(i) / (radius * 2) + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Builds a sleek, graceful sculpted crescent peach wedge with radial peel-to-flesh UVs (1:1 with sku_peach_bellini!). */
function buildPeachWedgeGeo(radius = 0.074, thick = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, radius, -0.24, Math.PI + 0.24, false);
  s.quadraticCurveTo(0, radius * 0.34, Math.cos(-0.24) * radius, Math.sin(-0.24) * radius);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: 0.0055,
    bevelSize: 0.0055,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -thick * 0.5);
  geo.computeVertexNormals();

  // Map (x, y) cleanly to radial [0..1] UVs so outer arc = rosy peach skin & inner crescent = golden flesh!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = (radius + 0.006) * 2.02;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / span + 0.5, pos.getY(i) / span + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Builds a real bendy cocktail straw curve with crisp diagonal candy-stripe UVs! */
function buildBendyStrawGeo(height = 0.34, bendAmt = 0.075): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, height * 0.55, 0),
    new THREE.Vector3(0.005, height * 0.78, 0),
    new THREE.Vector3(bendAmt, height * 0.96, 0.01),
  ]);
  const geo = new THREE.TubeGeometry(curve, 8, 0.013, 7, false);
  // TubeGeometry runs U down the straw. Put the long stripe axis there as on the wafer.
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return geo;
}

/** Builds a plump rounded bevel ice cube pillow. */
function buildRoundedCubeGeo(w: number, d: number, h: number, r = 0.024, bevel = 0.011): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, h + bevel, 0.88, 1.0);
}

/** Builds the shared pillowy triangular cake-wedge shape (nose at 3D z = -length*0.5, curved back at z = +length*0.44). */
function makeChibiCakeWedgeShape(width: number, length: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const tipZ = length * 0.50;
  const backZ = -length * 0.44;
  const tipR = 0.028;
  shape.moveTo(-tipR, tipZ - 0.010);
  shape.quadraticCurveTo(0, tipZ + 0.020, tipR, tipZ - 0.010);
  shape.quadraticCurveTo(hw * 0.94, backZ * 0.14, hw, backZ + 0.028);
  shape.quadraticCurveTo(hw * 0.96, backZ - 0.024, hw * 0.72, backZ - 0.034);
  shape.quadraticCurveTo(0, backZ - 0.058, -hw * 0.72, backZ - 0.034);
  shape.quadraticCurveTo(-hw * 0.96, backZ - 0.024, -hw, backZ + 0.028);
  shape.quadraticCurveTo(-hw * 0.94, backZ * 0.14, -tipR, tipZ - 0.010);
  return shape;
}

/** Evaluates exact 3D outer cut-flank position & outward Y-rotation along makeChibiCakeWedgeShape! */
function evalCakeFlankPoint(
  t: number,
  side: -1 | 1,
  width: number,
  length: number,
  bevel: number,
): { x: number; z: number; yaw: number } {
  const hw = width * 0.5;
  const tipZ = length * 0.50;
  const backZ = -length * 0.44;
  const tipR = 0.028;
  // 2D shape points before rotateX(-PI/2): (x, y) -> 3D (x, z = -y)
  const x0 = side * tipR;
  const z0 = -(tipZ - 0.010);
  const cx = side * hw * 0.94;
  const cz = -(backZ * 0.14);
  const x1 = side * hw;
  const z1 = -(backZ + 0.028);

  const omt = 1 - t;
  const bx = omt * omt * x0 + 2 * omt * t * cx + t * t * x1;
  const bz = omt * omt * z0 + 2 * omt * t * cz + t * t * z1;
  const tx = 2 * omt * (cx - x0) + 2 * t * (x1 - cx);
  const tz = 2 * omt * (cz - z0) + 2 * t * (z1 - cz);
  const tLen = Math.hypot(tx, tz) || 1;
  // Outward horizontal normal (pointing away from wedge centerline x=0)
  let nx = (tz / tLen) * side;
  let nz = (-tx / tLen) * side;
  if (nx * side < 0) {
    nx = -nx;
    nz = -nz;
  }
  const x = bx + nx * (bevel + 0.003);
  const z = bz + nz * (bevel + 0.003);
  const yaw = Math.atan2(nx, nz);
  return { x, z, yaw };
}

/** Builds a pillowy chibi cake slice wedge with clean normalized top & side UVs (supports multi-material [cap, side]!). */
function buildChibiCakeWedgeGeo(width: number, length: number, height: number, bevel = 0.012): THREE.BufferGeometry {
  const shape = makeChibiCakeWedgeShape(width, length);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();

  // Rewrite UVs cleanly: top/bottom caps use planar [0..1]x[0..1], side walls use perimeter x normalized height [0..1]!
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const yMin = -bevel;
  const ySpan = Math.max(0.001, height + bevel * 2);
  const xSpan = Math.max(0.001, width + bevel * 2);
  const zSpan = Math.max(0.001, length + bevel * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (Math.abs(nrm.getY(i)) > 0.72) {
      uv.setXY(i, x / xSpan + 0.5, z / zSpan + 0.5);
    } else {
      const uSide = (z / zSpan + 0.5) * 1.4 + (x / xSpan) * 0.5;
      const vSide = THREE.MathUtils.clamp((y - yMin) / ySpan, 0, 1);
      uv.setXY(i, uSide, vSide);
    }
  }
  uv.needsUpdate = true;
  return applyVerticalAo(geo, -bevel, height + bevel, 0.88, 1.0);
}

/** Builds a sculpted plump flat-faced cut strawberry half (for Berry Cake's iconic 3 visible flank strawberries!). */
function buildCutStrawberryHalfGeo(w = 0.044, h = 0.038, depth = 0.011): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Cute flat-bottomed plump berry heart silhouette facing +Z
  const hw = w * 0.5;
  const hh = h * 0.5;
  s.moveTo(-hw * 0.88, -hh);
  s.lineTo(hw * 0.88, -hh);
  s.quadraticCurveTo(hw * 1.08, 0, hw * 0.42, hh * 0.84);
  s.quadraticCurveTo(0, hh * 1.12, -hw * 0.42, hh * 0.84);
  s.quadraticCurveTo(-hw * 1.08, 0, -hw * 0.88, -hh);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.translate(0, 0, -depth * 0.45);
  geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (w * 1.12) + 0.5, 1.0 - (pos.getY(i) / (h * 1.12) + 0.5));
  }
  uv.needsUpdate = true;
  return geo;
}

/** Builds a crisp two-tone sculpted porcelain dessert saucer (rim + foot catch warm patisserie shading!). */
function buildDessertSaucerParts(radius = 0.132): BakePart[] {
  const bowlPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(radius * 0.72, 0.0),
    new THREE.Vector2(radius * 0.96, 0.016),
    new THREE.Vector2(radius * 0.92, 0.024),
    new THREE.Vector2(radius * 0.72, 0.012),
    new THREE.Vector2(0.001, 0.012),
  ];
  const bowlGeo = applyVerticalAo(new THREE.LatheGeometry(bowlPts, 18), 0, 0.024, 0.90, 1.0);
  const rimTorus = new THREE.TorusGeometry(radius * 0.955, 0.0065, 5, 18);
  // Caller disposes geometries after bakeAndMerge
  return [
    { geo: bowlGeo, color: 0xfffcf6, ao: [0, 0.024, 0.92, 1.0] },
    { geo: rimTorus, color: 0xe8d7c0, pos: [0, 0.021, 0], rot: [Math.PI / 2, 0, 0] },
  ];
}

/** Builds a sculpted cupped 5-petal tropical plumeria / island daisy blossom. */
function buildCuppedPetalGeo(length = 0.048, width = 0.028): THREE.BufferGeometry {
  // Broad rounded tips and a narrow heel. Both petal faces are visible on the curled edges.
  const petal = new THREE.SphereGeometry(1, 8, 5);
  const pos = petal.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    const x = pos.getX(i);
    const lift = length * (t * t * 0.23 + x * x * 0.085);
    pos.setXYZ(i, width * x * (0.23 + t * 0.57), lift - pos.getZ(i) * 0.005, t * length);
  }
  petal.computeVertexNormals();
  return petal;
}

// ══════════════════════════════════════════════════════════════════════════════
// 3. SKU MODEL FACTORY (All 4 Cocktails & 4 Desserts — Shared Geometry & Texture Cache)
// ══════════════════════════════════════════════════════════════════════════════

export class SkuModelFactory {
  private readonly specials = { ...buildSavoryMenu(), ...buildSweetMenu() };
  private readonly mats: SalonMaterialBank;
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly limeWheelMat: THREE.MeshStandardMaterial;
  private readonly mintLeafMat: THREE.MeshStandardMaterial;
  private readonly raspberryMat: THREE.MeshPhysicalMaterial;
  private readonly peachWedgeMat: THREE.MeshPhysicalMaterial;
  private readonly spongeCrumbMat: THREE.MeshStandardMaterial;
  private readonly cutStrawberryMat: THREE.MeshPhysicalMaterial;
  private readonly custardMat: THREE.MeshPhysicalMaterial;
  private readonly matchaMat: THREE.MeshStandardMaterial;
  private readonly violetStrawMat: THREE.MeshStandardMaterial;
  private readonly waferRollMat: THREE.MeshStandardMaterial;
  private readonly strawberryMat: THREE.MeshPhysicalMaterial;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;
    this.contactMat.map = mats.shadowTex;

    // Hand-painted procedural micro-materials (128px/256px RAM canvases -> 0 KB extra bundle size!)
    const limeTex = makeCitrusWheelTexture('#29a838', '#f8fae8', '#7be840', '#d8ff7a');
    this.limeWheelMat = makeAcnhMat({ map: limeTex, roughness: 0.40 }, 0.08, 0.06);
    this.mintLeafMat = makeAcnhMat({ map: makeMintLeafTexture(), roughness: 0.42, side: THREE.DoubleSide }, 0.08, 0.06);

    this.raspberryMat = new THREE.MeshPhysicalMaterial({
      map: makeRaspberryTexture(),
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.80,
      clearcoatRoughness: 0.10,
      envMapIntensity: 0.86,
    });
    this.peachWedgeMat = new THREE.MeshPhysicalMaterial({
      map: makePeachWedgeTexture(),
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.56,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.78,
    });
    this.spongeCrumbMat = makeAcnhMat({ map: makeSpongeCrumbTexture(), roughness: 0.74 }, 0.06, 0.08);
    this.cutStrawberryMat = new THREE.MeshPhysicalMaterial({
      map: makeCutStrawberryTexture(),
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.10,
      envMapIntensity: 0.78,
    });
    this.custardMat = new THREE.MeshPhysicalMaterial({
      map: makeCaramelCustardTexture(),
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.65,
    });
    this.matchaMat = makeAcnhMat({ map: makeMatchaAtlas(), roughness: 0.72 }, 0.06, 0.08);

    this.violetStrawMat = makeAcnhMat({ map: makeCandyStripeTexture('#9474e8', '#fffaf0', 5), roughness: 0.44 }, 0.06, 0.05);
    this.waferRollMat = makeAcnhMat({ map: makeCandyStripeTexture('#8e532b', '#e6b882', 4), roughness: 0.62 }, 0.05, 0.06);

    this.strawberryMat = new THREE.MeshPhysicalMaterial({
      map: makeStrawberryTexture(),
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.52,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.90,
    });

    this.buildSharedGeometries();
  }

  private g(key: string, fn: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let geo = this.geos.get(key);
    if (!geo) {
      geo = fn();
      this.geos.set(key, geo);
    }
    return geo;
  }

  private buildSharedGeometries(): void {
    const mintLeafGeo = buildPlumpMintLeafGeo(0.068, 0.046);
    const petalBladeGeo = buildCuppedPetalGeo(0.053, 0.034);
    const berryBallGeo = new THREE.SphereGeometry(0.029, 9, 6);
    const beadGeo = new THREE.SphereGeometry(0.014, 7, 5);

    // Shared bendy straw, painted lime wheel, drupelet raspberry & Amaou strawberry
    this.g('straw_bendy', () => buildBendyStrawGeo(0.37, 0.068));
    this.g('lime_wheel_tex', () => buildCitrusWheelGeo(0.062, 0.017, 20));
    this.g('wafer_roll_tex', () => new THREE.CylinderGeometry(0.016, 0.016, 0.148, 10));
    this.g('ice_cube', () => buildRoundedCubeGeo(0.060, 0.060, 0.052, 0.018, 0.009));
    this.g('strawberry_amaou', () => {
      const pts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.045, 0.004),
        new THREE.Vector2(0.064, 0.022),
        new THREE.Vector2(0.068, 0.045),
        new THREE.Vector2(0.058, 0.076),
        new THREE.Vector2(0.037, 0.106),
        new THREE.Vector2(0.016, 0.123),
        new THREE.Vector2(0, 0.126),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });

    // Helper: merge UV-textured geometries cleanly (keeps position + normal + uv!)
    const mergeTextured = (parts: Array<{ geo: THREE.BufferGeometry; pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] }>) => {
      const list: THREE.BufferGeometry[] = [];
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (const p of parts) {
        const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
        for (const key of Object.keys(g.attributes)) {
          if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
        }
        if (p.pos || p.rot || p.scale) {
          q.setFromEuler(new THREE.Euler(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0));
          m.compose(
            new THREE.Vector3(p.pos?.[0] ?? 0, p.pos?.[1] ?? 0, p.pos?.[2] ?? 0),
            q,
            new THREE.Vector3(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1),
          );
          g.applyMatrix4(m);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        list.push(g);
      }
      // Concat attributes directly
      let totalVerts = 0;
      for (const g of list) totalVerts += g.attributes.position.count;
      const posArr = new Float32Array(totalVerts * 3);
      const nrmArr = new Float32Array(totalVerts * 3);
      const uvArr = new Float32Array(totalVerts * 2);
      let off = 0;
      for (const g of list) {
        const cnt = g.attributes.position.count;
        posArr.set(g.attributes.position.array as Float32Array, off * 3);
        nrmArr.set(g.attributes.normal.array as Float32Array, off * 3);
        uvArr.set(g.attributes.uv.array as Float32Array, off * 2);
        off += cnt;
        g.dispose();
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      return out;
    };

    // ── 1. ROSE MARTINI (红粉佳人) — 1:1 Match with U08: Wide Pink Coupe + Twin Drupelet Raspberries + Veined Mint! ──
    this.g('martini_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.082, 0.0),
        new THREE.Vector2(0.086, 0.014),
        new THREE.Vector2(0.023, 0.030),
        new THREE.Vector2(0.018, 0.142),
        new THREE.Vector2(0.042, 0.172),
        new THREE.Vector2(0.106, 0.210),
        new THREE.Vector2(0.128, 0.260),
        new THREE.Vector2(0.132, 0.302),
        new THREE.Vector2(0.124, 0.314),
        new THREE.Vector2(0.115, 0.312),
        new THREE.Vector2(0.118, 0.260),
        new THREE.Vector2(0.095, 0.216),
        new THREE.Vector2(0.034, 0.184),
        new THREE.Vector2(0.001, 0.180),
      ];
      return buildFlutedLatheGeo(pts, 20, 10, 0.012, 0.208, 0.302);
    });
    this.g('martini_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.184),
        new THREE.Vector2(0.090, 0.218),
        new THREE.Vector2(0.114, 0.260),
        new THREE.Vector2(0.116, 0.292),
        new THREE.Vector2(0.076, 0.293),
        new THREE.Vector2(0.001, 0.292),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });
    const sugarRimGeo = new THREE.TorusGeometry(0.124, 0.0075, 5, 22);
    this.g('martini_rim', () =>
      bakeAndMerge([{ geo: sugarRimGeo, color: 0xffe4f0, pos: [0, 0.313, 0], rot: [Math.PI / 2, 0, 0] }]),
    );
    const raspberryGeo = buildDrupeletRaspberryGeo(0.041);
    this.g('martini_berries', () =>
      mergeTextured([
        { geo: raspberryGeo, pos: [-0.034, 0.315, 0.006], rot: [0.16, 0.3, 0.18] },
        { geo: raspberryGeo, pos: [0.038, 0.308, 0.027], rot: [0.14, -0.5, -0.16], scale: [0.96, 0.96, 0.96] },
      ]),
    );
    this.g('martini_mint', () =>
      mergeTextured([
        { geo: mintLeafGeo, pos: [-0.008, 0.313, -0.012], rot: [0.21, -2.34, -0.4], scale: [1.40, 1.0, 1.44] },
        { geo: mintLeafGeo, pos: [0.006, 0.318, -0.018], rot: [0.38, 2.52, 0.22], scale: [1.25, 1.0, 1.38] },
      ]),
    );
    raspberryGeo.dispose();

    // ── 2. BLUE MOJITO (海盐莫吉托) — 1:1 Match with U08: Clean Highball + Suspended Mint & Ice + Lime Wheel! ──
    this.g('highball_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.094, 0.022),
        new THREE.Vector2(0.100, 0.105),
        new THREE.Vector2(0.108, 0.220),
        new THREE.Vector2(0.114, 0.320),
        new THREE.Vector2(0.104, 0.324),
        new THREE.Vector2(0.100, 0.220),
        new THREE.Vector2(0.092, 0.105),
        new THREE.Vector2(0.084, 0.048),
        new THREE.Vector2(0.001, 0.044),
      ];
      return buildFlutedLatheGeo(pts, 20, 10, 0.010, 0.060, 0.300);
    });
    this.g('highball_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.048),
        new THREE.Vector2(0.082, 0.052),
        new THREE.Vector2(0.090, 0.105),
        new THREE.Vector2(0.098, 0.220),
        new THREE.Vector2(0.100, 0.288),
        new THREE.Vector2(0.062, 0.289),
        new THREE.Vector2(0.001, 0.288),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });
    this.g('mojito_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [-0.030, 0.264, 0.032], rot: [0.28, 0.55, 0.22] },
        { geo: this.geos.get('ice_cube')!, pos: [0.032, 0.270, -0.016], rot: [-0.24, -0.45, -0.22] },
        { geo: this.geos.get('ice_cube')!, pos: [0.010, 0.172, 0.048], rot: [0.34, 1.1, -0.18], scale: [0.92, 0.92, 0.92] },
      ]),
    );
    this.g('mojito_mint', () =>
      mergeTextured([
        // Lush 3-leaf botanical mint sprig crowning the upper-left (1:1 with sku_blue_mojito!)
        { geo: mintLeafGeo, pos: [-0.032, 0.306, 0.004], rot: [0.18, -2.1, -0.25], scale: [1.36, 1.0, 1.35] },
        { geo: mintLeafGeo, pos: [-0.022, 0.31, -0.012], rot: [0.55, 3.05, 0.12], scale: [1.22, 1.0, 1.22] },
        { geo: mintLeafGeo, pos: [-0.036, 0.304, 0.006], rot: [-0.03, 0.62, 0.14], scale: [1.05, 1.0, 1.05] },
        // Suspended bright emerald mint leaves glowing visibly through the turquoise front glass wall!
        { geo: mintLeafGeo, pos: [-0.046, 0.176, 0.064], rot: [-1.12, 0.47, -0.28], scale: [0.92, 0.92, 0.92] },
        { geo: mintLeafGeo, pos: [0.042, 0.096, 0.052], rot: [-1.14, -0.60, 0.16], scale: [0.88, 0.88, 0.88] },
      ]),
    );

    // ── 3. PEACH BELLINI (蜜桃贝里尼) — 1:1 Match with U08: Stemmed Tulip Glass + Sunset Nectar + Blushed Peach Crescent! ──
    this.g('tulip_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.078, 0.0),
        new THREE.Vector2(0.082, 0.014),
        new THREE.Vector2(0.023, 0.032),
        new THREE.Vector2(0.019, 0.116),
        new THREE.Vector2(0.082, 0.154),
        new THREE.Vector2(0.110, 0.218),
        new THREE.Vector2(0.106, 0.284),
        new THREE.Vector2(0.092, 0.334),
        new THREE.Vector2(0.082, 0.336),
        new THREE.Vector2(0.096, 0.282),
        new THREE.Vector2(0.100, 0.218),
        new THREE.Vector2(0.072, 0.162),
        new THREE.Vector2(0.024, 0.126),
        new THREE.Vector2(0.001, 0.122),
      ];
      return buildFlutedLatheGeo(pts, 20, 10, 0.010, 0.158, 0.292);
    });
    this.g('tulip_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.126),
        new THREE.Vector2(0.068, 0.162),
        new THREE.Vector2(0.096, 0.218),
        new THREE.Vector2(0.092, 0.280),
        new THREE.Vector2(0.084, 0.310),
        new THREE.Vector2(0.052, 0.311),
        new THREE.Vector2(0.001, 0.310),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });
    this.g('bellini_peach_wedge', () => buildPeachWedgeGeo(0.073, 0.017));
    const belliniRimGeo = new THREE.TorusGeometry(0.088, 0.0065, 5, 18);
    this.g('bellini_rim', () =>
      bakeAndMerge([{ geo: belliniRimGeo, color: 0xffead0, pos: [0, 0.334, 0], rot: [Math.PI / 2, 0, 0] }]),
    );
    belliniRimGeo.dispose();

    // ── 4. VIOLET FIZZ — Ribbed Vintage Bubble Milk-Jar + Blueberries + Cupped 5-Petal Island Blossom! ──
    this.g('coupe_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.092, 0.0),
        new THREE.Vector2(0.121, 0.050),
        new THREE.Vector2(0.134, 0.142),
        new THREE.Vector2(0.124, 0.240),
        new THREE.Vector2(0.104, 0.292),
        new THREE.Vector2(0.112, 0.310),
        new THREE.Vector2(0.098, 0.312),
        new THREE.Vector2(0.110, 0.238),
        new THREE.Vector2(0.118, 0.142),
        new THREE.Vector2(0.104, 0.056),
        new THREE.Vector2(0.001, 0.048),
      ];
      return buildFlutedLatheGeo(pts, 20, 10, 0.018, 0.058, 0.260);
    });
    this.g('coupe_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.052),
        new THREE.Vector2(0.100, 0.058),
        new THREE.Vector2(0.114, 0.142),
        new THREE.Vector2(0.108, 0.234),
        new THREE.Vector2(0.098, 0.272),
        new THREE.Vector2(0.058, 0.273),
        new THREE.Vector2(0.001, 0.272),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });
    this.g('coupe_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [0.020, 0.252, 0.014], rot: [0.22, 0.65, -0.18] },
        { geo: this.geos.get('ice_cube')!, pos: [-0.028, 0.242, -0.020], rot: [-0.18, -0.35, 0.24] },
      ]),
    );
    const jarRimGeo = new THREE.TorusGeometry(0.105, 0.009, 5, 22);
    this.g('violet_garnish', () => {
      const parts: BakePart[] = [
        { geo: jarRimGeo, color: 0xf2e4ff, pos: [0, 0.310, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: beadGeo, color: 0xffb21f, pos: [-0.036, 0.312, 0.028], scale: [1.25, 0.86, 1.25] },
        { geo: berryBallGeo, color: 0x4a3ca8, pos: [0.040, 0.288, 0.024] },
        { geo: berryBallGeo, color: 0x6250c8, pos: [0.008, 0.286, 0.046], scale: [0.90, 0.90, 0.90] },
        { geo: berryBallGeo, color: 0x5242b6, pos: [0.048, 0.294, -0.012], scale: [0.84, 0.84, 0.84] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: petalBladeGeo,
          color: 0xfffaf2,
          pos: [-0.036, 0.305, 0.024],
          rot: [0.37, a, 0.25],
          scale: [1.05, 1.0, 1.05],
        });
      }
      return bakeAndMerge(parts);
    });
    this.g('violet_mint', () =>
      mergeTextured([
        { geo: mintLeafGeo, pos: [-0.044, 0.298, 0], rot: [0.32, -2.45, -0.18], scale: [1.16, 1.0, 1.26] },
      ]),
    );
    sugarRimGeo.dispose();
    jarRimGeo.dispose();

    // ── 5. BERRY CAKE (草莓奶油) — 1:1 Match with U08: Crumb Sponge + 3 Crisp Cut Strawberry Slices + Calyx + Amaou Berry! ──
    const saucerParts = buildDessertSaucerParts(0.124);
    const cakeW = 0.192;
    const cakeL = 0.220;
    const spongeLo = buildChibiCakeWedgeGeo(cakeW, cakeL, 0.040, 0.008);
    const creamMid = buildChibiCakeWedgeGeo(cakeW + 0.004, cakeL + 0.004, 0.044, 0.008);
    const spongeHi = buildChibiCakeWedgeGeo(cakeW - 0.002, cakeL - 0.002, 0.038, 0.008);
    const frostTop = buildChibiCakeWedgeGeo(cakeW + 0.008, cakeL + 0.008, 0.034, 0.012);
    const cakeRosette = buildStarPipedSwirlGeo(0.061, 0.064, 1.5);
    const cutSliceGeo = buildCutStrawberryHalfGeo(0.044, 0.040, 0.010);

    // Textured golden buttercake sponge (lower + upper layers merged!)
    this.g('berry_cake_sponge', () =>
      mergeTextured([
        { geo: spongeLo, pos: [0, 0.016, 0] },
        { geo: spongeHi, pos: [0, 0.106, 0] },
      ]),
    );
    // Crisp porcelain saucer + snowy whipped-cream middle, top frosting & scalloped puffs!
    this.g('berry_cake_cream', () =>
      bakeAndMerge([
        ...saucerParts,
        { geo: creamMid, color: 0xfffaf8, pos: [0, 0.060, 0] },
        { geo: frostTop, color: 0xffffff, ao: [-0.01, 0.05, 0.94, 1.0], pos: [0, 0.148, 0] },
        { geo: cakeRosette, color: 0xffffff, ao: [0, 0.056, 0.94, 1.0], pos: [0, 0.180, 0.024] },
        { geo: beadGeo, color: 0xfff8fa, pos: [-0.060, 0.186, 0.068], scale: [1.45, 1.18, 1.45] },
        { geo: beadGeo, color: 0xfff8fa, pos: [0.060, 0.186, 0.068], scale: [1.45, 1.18, 1.45] },
        { geo: beadGeo, color: 0xfff8fa, pos: [0.0, 0.186, 0.082], scale: [1.45, 1.18, 1.45] },
      ]),
    );
    // 3 big unmistakable flat-faced cut strawberry halves positioned mathematically flush + proud on BOTH flanks!
    this.g('berry_cake_slices', () => {
      const slices: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; rot: [number, number, number] }> = [];
      for (const side of [-1, 1] as const) {
        for (const t of [0.20, 0.49, 0.84]) {
          const fp = evalCakeFlankPoint(t, side, cakeW + 0.004, cakeL + 0.004, 0.008);
          slices.push({
            geo: cutSliceGeo,
            pos: [fp.x, 0.082, fp.z],
            rot: [0, fp.yaw, 0],
          });
        }
      }
      return mergeTextured(slices);
    });
    // 5 lush botanical green calyx leaves fanning visibly around the base/crown of the Amaou strawberry!
    this.g('berry_cake_calyx', () => {
      const leaves: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }> = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.25;
        leaves.push({
          geo: mintLeafGeo,
          pos: [Math.sin(a) * 0.018, 0.231, 0.024 + Math.cos(a) * 0.018],
          rot: [0.18, a, 0],
          scale: [1.10, 0.95, 1.08],
        });
      }
      return mergeTextured(leaves);
    });
    spongeLo.dispose();
    creamMid.dispose();
    spongeHi.dispose();
    frostTop.dispose();
    cutSliceGeo.dispose();

    // ── 6. CARAMEL PUDDING (焦糖布丁) — Extra-Chubby Plump Japanese Purin Dome + Glossy Caramel + Cream + Twin Mint! ──
    const flanRadiusAtY = (y: number) => {
      // The glaze follows the actual two shoulder slopes rather than cutting through the custard.
      return y >= 0.132
        ? THREE.MathUtils.lerp(0.109, 0.092, (y - 0.132) / 0.054)
        : THREE.MathUtils.lerp(0.118, 0.109, (y - 0.068) / 0.064);
    };
    this.g('pudding_custard', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.016),
        new THREE.Vector2(0.106, 0.020),
        new THREE.Vector2(0.118, 0.032),
        new THREE.Vector2(0.118, 0.068),
        new THREE.Vector2(0.109, 0.132),
        new THREE.Vector2(0.092, 0.186),
        new THREE.Vector2(0.062, 0.206),
        new THREE.Vector2(0, 0.210),
      ];
      // Plump silky Japanese purin (juicy chunky dome!)
      const geo = new THREE.LatheGeometry(pts, 24);
      // Map vertical V cleanly [0..1] for makeCaramelCustardTexture()
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const v = THREE.MathUtils.clamp((pos.getY(i) - 0.016) / 0.194, 0, 1);
        uv.setY(i, v);
      }
      uv.needsUpdate = true;
      return geo;
    });
    const caramelDripBlanket = buildContinuousDripGlazeGeo(
      0.215,
      0.097,
      0.186,
      0.166,
      0.068,
      6,
      flanRadiusAtY,
      36,
      8,
    );
    const caramelPuddleDisc = new THREE.CylinderGeometry(0.120, 0.121, 0.008, 26);
    this.g('pudding_matte', () =>
      bakeAndMerge([
        ...saucerParts,
        // Extra-plump snow-white whipped-cream dollop right at top center!
        { geo: cakeRosette, color: 0xffffff, ao: [0, 0.056, 0.95, 1.0], pos: [0, 0.208, 0], scale: [1.18, 1.02, 1.18] },
      ]),
    );
    this.g('pudding_gloss', () =>
      bakeAndMerge([
        { geo: caramelDripBlanket, color: 0xaa3e10, ao: [0.10, 0.215, 0.50, 1.15] },
        // Generous glossy amber caramel sauce puddle filling the saucer bowl!
        { geo: caramelPuddleDisc, color: 0xb2440e, pos: [0, 0.018, 0] },
      ]),
    );
    this.g('pudding_mint', () =>
      mergeTextured([
        // Twin cute plump botanical mint leaves nestled symmetrically on the cream dollop!
        { geo: mintLeafGeo, pos: [-0.007, 0.267, 0.004], rot: [0.18, -2.05, -0.12], scale: [1.03, 1.02, 0.92] },
        { geo: mintLeafGeo, pos: [-0.008, 0.268, 0.004], rot: [0.08, 1.76, 0.26], scale: [1.02, 1.04, 0.76] },
      ]),
    );
    caramelPuddleDisc.dispose();
    caramelDripBlanket.dispose();

    // ── 7. MATCHA MOUSSE (抹茶千层) — 1:1 Match with U08: Ultra-Fine Kyoto Uji Matcha Mille-Crepe Wedge! ──
    this.g('matcha_crepe_wedge', () => {
      const geo = buildChibiCakeWedgeGeo(0.194, 0.222, 0.148, 0.008);
      const { position, normal, uv } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), z = position.getZ(i);
        // Keep both halves of the atlas padded. A continuous cap UV includes its rolled edge.
        if (Math.abs(normal.getY(i)) > 0.6) {
          uv.setXY(i, 0.5 + x * 3.8, 0.27 + z * 1.6);
        } else {
          uv.setXY(i, 0.5 + z * 2.25 + x * 1.05, 0.52 + 0.46 * (position.getY(i) + 0.008) / 0.164);
        }
      }
      geo.clearGroups();
      geo.translate(0, 0.020, 0);
      return geo;
    });
    this.g('matcha_plate_cream', () =>
      bakeAndMerge([
        ...saucerParts,
        // Fluffy pale matcha-cream star-piped swirl dollop on the wide back half (ZERO spiky candle leaf!)
        { geo: cakeRosette, color: 0xfbfee6, ao: [0, 0.056, 0.95, 1.0], pos: [0, 0.174, 0.026], scale: [1.14, 0.94, 1.14] },
      ]),
    );
    this.g('matcha_gloss', () =>
      bakeAndMerge([
        // Delicate sifted matcha pearls accenting the pale cream swirl
        { geo: beadGeo, color: 0x6ca436, pos: [-0.014, 0.224, 0.028], scale: [0.92, 0.80, 0.92] },
        { geo: beadGeo, color: 0x82bc46, pos: [0.014, 0.220, 0.036], scale: [0.76, 0.72, 0.76] },
        { geo: beadGeo, color: 0x74ae3c, pos: [0.002, 0.232, 0.018], scale: [0.68, 0.68, 0.68] },
      ]),
    );

    for (const p of saucerParts) p.geo.dispose();

    // ── 8. CHOCO CUPCAKE — Scalloped Tulip Baking Cup + Cocoa Dome + 6-Point Star-Piped Berry Swirl + Wafer! ──
    const cupcakeLiner = (() => {
      const geo = new THREE.CylinderGeometry(0.124, 0.092, 0.132, 32, 2, false);
      geo.translate(0, 0.066, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.04) {
          const ang = Math.atan2(z, x);
          const pleat = 1 + Math.cos(ang * 16) * 0.048;
          pos.setX(i, x * pleat);
          pos.setZ(i, z * pleat);
          if (y > 0.120) {
            pos.setY(i, y + Math.cos(ang * 8) * 0.008);
          }
        }
      }
      geo.computeVertexNormals();
      return applyVerticalAo(geo, 0, 0.136, 0.82, 1.0);
    })();
    const cupcakeDome = (() => {
      const geo = new THREE.SphereGeometry(0.114, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
      geo.scale(1, 0.65, 1);
      geo.translate(0, 0.121, 0);
      return applyVerticalAo(geo, 0.115, 0.20, 0.84, 1.0);
    })();
    const cupcakeStarSwirl = buildStarPipedSwirlGeo(0.112, 0.158);
    this.g('cupcake_matte', () =>
      bakeAndMerge([
        { geo: cupcakeLiner, color: 0xffbbcc, ao: [0, 0.136, 0.59, 1.0] },
        { geo: cupcakeDome, color: 0x763a25, ao: [0.115, 0.20, 0.88, 1.0] },
        { geo: cupcakeStarSwirl, color: 0xff83aa, ao: [0, 0.158, 0.73, 1.2], pos: [0, 0.162, 0] },
      ]),
    );
    this.g('cupcake_gloss', () => {
      const sprinkleCols = [0xfff6dc, 0x82e4ff, 0xffe05a, 0xff78a4, 0x8ae888, 0xcab6ff];
      const parts: BakePart[] = [
        { geo: berryBallGeo, color: 0xe81a4a, pos: [-0.018, 0.302, 0.015], scale: [1.12, 1.12, 1.12] },
      ];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.08 + 0.35;
        const rad = 0.091 - i * 0.010;
        parts.push({
          geo: beadGeo,
          color: sprinkleCols[i],
          pos: [Math.cos(a) * rad, 0.186 + i * 0.020, Math.sin(a) * rad],
          scale: [1.32, 0.76, 0.76],
          rot: [0.15, -a + Math.PI / 2, 0.35 * Math.sin(i * 2)],
        });
      }
      return bakeAndMerge(parts);
    });

    cupcakeLiner.dispose();
    cupcakeDome.dispose();
    cupcakeStarSwirl.dispose();
    cakeRosette.dispose();
    mintLeafGeo.dispose();
    petalBladeGeo.dispose();
    berryBallGeo.dispose();
    beadGeo.dispose();
  }

  private readonly contactGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly contactMat = new THREE.MeshBasicMaterial({
    color: 0x462333, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });

  create(sku: SkuId): SkuMeshInstance {
    const item = this.buildItem(sku);
    item.root.traverse(o => {
      if (o instanceof THREE.Mesh && !Array.isArray(o.material)) {
        if (o.material instanceof THREE.ShaderMaterial) o.userData.drinkRecipe = sku;
        o.userData.counterBatch = true;
      }
    });
    // One shared soft contact under the foot or saucer, following the tray during drag.
    const contact = new THREE.Mesh(this.contactGeo, this.contactMat);
    contact.userData.counterBatch = true;
    contact.scale.setScalar(item.isDessert ? 0.46 : 0.37);
    contact.position.set(0.009, 0.003, -0.006);
    contact.renderOrder = -1;
    item.root.add(contact);
    return { ...item, contact };
  }

  private buildItem(sku: SkuId): Omit<SkuMeshInstance, 'contact'> {
    const root = new THREE.Group();
    root.name = `sku_${sku}`;
    const inner = new THREE.Group();
    // Optical chubby volume-balanced scales calibrated strictly inside SLOT_OFFSETS (±0.352, ±0.216) for zero clipping!
    const SKU_OPTICAL_SCALE: Partial<Record<SkuId, number>> = {
      caramel_pudding: 1.38,
      choco_cupcake: 1.30,
      peach_bellini: 1.28,
      berry_cake: 1.26,
      matcha_mousse: 1.26,
      rose_martini: 1.24,
      blue_mojito: 1.24,
      violet_fizz: 1.24,
    };
    inner.scale.setScalar(SKU_OPTICAL_SCALE[sku] ?? 1);
    root.add(inner);

    switch (sku) {
      case 'rose_martini': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#ac1540', '#ff528d', '#ffbaca', 0.184, 0.292, {
          midHex: '#f0346e',
          bubbleStrength: 0.72,
          cloudiness: 0.12,
          maxRadius: 0.116,
        });
        const liq = new THREE.Mesh(this.geos.get('martini_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('martini_glass')!, this.mats.glass);
        // The liquid casts the silhouette. Clear glass transmits the sunlight.
        glass.renderOrder = 3;
        inner.add(glass);

        const rim = new THREE.Mesh(this.geos.get('martini_rim')!, this.mats.garnishMat);
        rim.renderOrder = 4;
        inner.add(rim);

        const berries = new THREE.Mesh(this.geos.get('martini_berries')!, this.raspberryMat);
        berries.renderOrder = 4;
        inner.add(berries);

        const mint = new THREE.Mesh(this.geos.get('martini_mint')!, this.mintLeafMat);
        mint.renderOrder = 4;
        inner.add(mint);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'blue_mojito': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#006697', '#32dee2', '#9efce6', 0.048, 0.288, {
          midHex: '#05b3c8',
          bubbleStrength: 1.0,
          cloudiness: 0.06,
          maxRadius: 0.100,
        });
        const liq = new THREE.Mesh(this.geos.get('highball_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const ice = new THREE.Mesh(this.geos.get('mojito_ice')!, this.mats.ice);
        ice.renderOrder = 2;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('highball_glass')!, this.mats.glass);
        // The liquid casts the silhouette. Clear glass transmits the sunlight.
        glass.renderOrder = 3;
        inner.add(glass);

        const lime = new THREE.Mesh(this.geos.get('lime_wheel_tex')!, this.limeWheelMat);
        lime.position.set(0.076, 0.323, 0.008);
        lime.rotation.set(0.94, -0.20, -0.40);
        lime.renderOrder = 4;
        inner.add(lime);

        const mint = new THREE.Mesh(this.geos.get('mojito_mint')!, this.mintLeafMat);
        mint.renderOrder = 4;
        inner.add(mint);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'peach_bellini': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#ce2b22', '#ffb533', '#ffd876', 0.126, 0.310, {
          midHex: '#ff6824',
          bubbleStrength: 0.70,
          cloudiness: 0.24,
          maxRadius: 0.096,
        });
        const liq = new THREE.Mesh(this.geos.get('tulip_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('tulip_glass')!, this.mats.glass);
        // The liquid casts the silhouette. Clear glass transmits the sunlight.
        glass.renderOrder = 3;
        inner.add(glass);

        const rim = new THREE.Mesh(this.geos.get('bellini_rim')!, this.mats.garnishMat);
        rim.renderOrder = 4;
        inner.add(rim);

        const peach = new THREE.Mesh(this.geos.get('bellini_peach_wedge')!, this.peachWedgeMat);
        peach.position.set(0.059, 0.335, 0.005);
        peach.rotation.set(-0.55, -0.20, -0.56);
        peach.renderOrder = 4;
        inner.add(peach);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'violet_fizz': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#42199b', '#985bff', '#dbb9ff', 0.052, 0.272, {
          midHex: '#7e4ce8',
          bubbleStrength: 0.92,
          cloudiness: 0.12,
          maxRadius: 0.114,
        });
        const liq = new THREE.Mesh(this.geos.get('coupe_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const ice = new THREE.Mesh(this.geos.get('coupe_ice')!, this.mats.ice);
        ice.renderOrder = 2;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('coupe_glass')!, this.mats.glass);
        // The liquid casts the silhouette. Clear glass transmits the sunlight.
        glass.renderOrder = 3;
        inner.add(glass);

        const straw = new THREE.Mesh(this.geos.get('straw_bendy')!, this.violetStrawMat);
        straw.position.set(0.008, 0.088, -0.038);
        straw.rotation.set(0.02, 0.09, -0.12);
        straw.scale.setScalar(0.91);
        straw.renderOrder = 4;
        inner.add(straw);

        const garnish = new THREE.Mesh(this.geos.get('violet_garnish')!, this.mats.garnishMat);
        garnish.renderOrder = 4;
        inner.add(garnish);

        const mint = new THREE.Mesh(this.geos.get('violet_mint')!, this.mintLeafMat);
        mint.renderOrder = 4;
        inner.add(mint);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'berry_cake': {
        // Wedge tip points cleanly left-front so the flat cut flank with 3 big red strawberry slices faces the camera 1:1 with U08!
        inner.rotation.y = 1.68;
        const sponge = new THREE.Mesh(this.geos.get('berry_cake_sponge')!, this.spongeCrumbMat);
        sponge.castShadow = true;
        sponge.receiveShadow = true;
        inner.add(sponge);

        const cream = new THREE.Mesh(this.geos.get('berry_cake_cream')!, this.mats.matteDessert);
        cream.castShadow = true;
        cream.receiveShadow = true;
        inner.add(cream);

        const slices = new THREE.Mesh(this.geos.get('berry_cake_slices')!, this.cutStrawberryMat);
        inner.add(slices);

        const calyx = new THREE.Mesh(this.geos.get('berry_cake_calyx')!, this.mintLeafMat);
        inner.add(calyx);

        const berry = new THREE.Mesh(this.geos.get('strawberry_amaou')!, this.strawberryMat);
        berry.castShadow = true;
        berry.position.set(0, 0.222, 0.024);
        berry.rotation.set(0.16, 0, -0.24);
        inner.add(berry);

        return { root, sku, isDessert: true };
      }

      case 'caramel_pudding': {
        const matte = new THREE.Mesh(this.geos.get('pudding_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const custard = new THREE.Mesh(this.geos.get('pudding_custard')!, this.custardMat);
        custard.castShadow = true;
        custard.receiveShadow = true;
        inner.add(custard);

        const gloss = new THREE.Mesh(this.geos.get('pudding_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        const mint = new THREE.Mesh(this.geos.get('pudding_mint')!, this.mintLeafMat);
        inner.add(mint);

        return { root, sku, isDessert: true };
      }

      case 'matcha_mousse': {
        // Identical left-front angle so the delicate alternating Uji matcha/cream crepe layers face the camera!
        inner.rotation.y = 1.68;
        const crepeWedge = new THREE.Mesh(this.geos.get('matcha_crepe_wedge')!, this.matchaMat);
        crepeWedge.castShadow = true;
        crepeWedge.receiveShadow = true;
        inner.add(crepeWedge);

        const plateCream = new THREE.Mesh(this.geos.get('matcha_plate_cream')!, this.mats.matteDessert);
        plateCream.castShadow = true;
        plateCream.receiveShadow = true;
        inner.add(plateCream);

        const gloss = new THREE.Mesh(this.geos.get('matcha_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      case 'choco_cupcake': {
        const matte = new THREE.Mesh(this.geos.get('cupcake_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const wafer = new THREE.Mesh(this.geos.get('wafer_roll_tex')!, this.waferRollMat);
        wafer.position.set(0.054, 0.272, -0.016);
        wafer.rotation.set(0.15, 0.2, -0.38);
        inner.add(wafer);

        const gloss = new THREE.Mesh(this.geos.get('cupcake_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      default: {
        const { matte, gloss } = this.specials[sku];
        const food = new THREE.Mesh(matte, this.mats.matteDessert);
        food.castShadow = food.receiveShadow = true;
        inner.add(food);
        if (gloss) inner.add(new THREE.Mesh(gloss, this.mats.glossyDessert));
        return { root, sku, isDessert: true };
      }
    }
  }
}
