// 《满杯海风》 (Brim & Breeze) Boutique Japanese Patisserie × ACNH Sculpted 3D Cocktails & Desserts
// Every single one of the 8 SKUs is sculpted from continuous high-craft geometry + hand-painted Canvas2D textures:
// - Cocktails: fluted crystal glassware, dual-zone Beer-Lambert & meniscus sloshing liquid, rising fizz bubbles,
//   half-submerged beveled crystal ice cubes, radial-segment painted citrus wheels, candy-striped bendy straws,
//   10-rib scalloped paper cocktail umbrellas, curved-stem cherries, cupped island blossoms & V-folded mint leaves!
// - Desserts: star-nozzle fluted piped cream swirls, continuous wavy dripping caramel glaze (ZERO sphere dots!),
//   embedded cut strawberry hearts on shortcake sides, dimpled Amaou strawberry with 5 pointed sepals,
//   glossy Kyoto matcha mirror dome with white-choco curl & azuki beans, 16-pleat tulip cupcake & ganache drips!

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
import { buildSculptedLeafletGeo, makeAcnhMat } from './acnhSculpt';

export interface SkuMeshInstance {
  root: THREE.Group;
  sku: SkuId;
  /** Cocktails expose their liquid uniforms so drag/drop tilts & ripples the drink in 3D */
  liquidUniforms?: LiquidUniforms;
  /** Desserts get playful Q-bounce squash & stretch physics */
  isDessert: boolean;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. HAND-PAINTED PROCEDURAL MICRO-TEXTURES (Citrus Segments, Candy Straw, Strawberry)
// ══════════════════════════════════════════════════════════════════════════════

function makeCitrusWheelTexture(rindHex: string, pithHex: string, pulpHex: string, pulpHiHex: string): THREE.CanvasTexture {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;

  // Outer citrus rind
  ctx.fillStyle = rindHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  // Soft cream-white pith ring
  ctx.fillStyle = pithHex;
  ctx.beginPath();
  ctx.arc(cx, cy, 55, 0, Math.PI * 2);
  ctx.fill();

  // 8 juicy radial citrus pulp wedges with glossy highlight gradients!
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.06;
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 51);
    g.addColorStop(0.0, pulpHiHex);
    g.addColorStop(0.75, pulpHex);
    g.addColorStop(1.0, pulpHiHex);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * 6, cy + Math.sin((a0 + a1) * 0.5) * 6);
    ctx.arc(cx, cy, 50, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Subtle juicy vesicle glint arc
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, a0 + 0.08, a1 - 0.08);
    ctx.stroke();
  }

  // Tiny center pith dot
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
  for (let i = -s; i < s * 2; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 10, 0);
    ctx.lineTo(i + 10 + s, s);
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
  grad.addColorStop(0.0, '#ff4d6d'); // sunny pale-rose collar near calyx
  grad.addColorStop(0.32, '#f21b42');
  grad.addColorStop(0.82, '#d81034');
  grad.addColorStop(1.0, '#c20a2c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Subtle staggered golden strawberry achenes (seeds) nestled in dark dimples!
  for (let row = 0; row < 7; row++) {
    const y = 16 + row * 15;
    const cols = 8;
    for (let col = 0; col < cols; col++) {
      const x = ((col + (row % 2) * 0.5) / cols) * s;
      ctx.fillStyle = 'rgba(120, 8, 22, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 2.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe182';
      ctx.beginPath();
      ctx.ellipse(x, y, 1.5, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. HIGH-CRAFT SCULPTED 3D GEOMETRY GENERATORS (Zero Primitive Clumps!)
// ══════════════════════════════════════════════════════════════════════════════

/** Builds a smooth LatheGeometry with optional vintage vertical Art-Deco flutes or scalloped flan grooves! */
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

/**
 * Builds a TRUE 6-point star-nozzle fluted piped whipped-cream / buttercream swirl!
 * Sweeps a 6-lobe star cross-section along a rising spiral so real cream ridges catch soft highlights!
 */
function buildStarPipedSwirlGeo(
  turns: number,
  baseRadius: number,
  height: number,
  tubeBase: number,
  segments = 32,
  starLobes = 6,
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = t * Math.PI * 2 * turns;
    const r = baseRadius * Math.pow(1 - t, 0.84);
    const y = t * height;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(segments, false);
  const radialSegs = starLobes * 2;
  const cols = radialSegs + 1;
  const pos: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ctr = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const taper = Math.max(0.24, 1 - Math.pow(t, 1.15) * 0.72);
    const baseTipCap = i === 0 ? 0.55 : i === segments ? 0.14 : 1.0;

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      // 6-point pastry star nozzle flutes twisting softly along the cream ribbon!
      const flute = 1.0 + 0.17 * Math.cos(phi * starLobes + t * Math.PI * 2.5);
      const rr = tubeBase * taper * flute * baseTipCap;
      const c = Math.cos(phi) * rr;
      const s = Math.sin(phi) * rr;
      pos.push(
        ctr.x + N.x * c + B.x * s,
        ctr.y + N.y * c + B.y * s,
        ctr.z + N.z * c + B.z * s,
      );
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      // Outward normals for right-handed (T, N, B = T x N) Frenet frame: (d - a) x (b - a) points +R_out!
      idx.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, 0, height, 0.88, 1.0);
}

/**
 * Builds ONE continuous sculpted glossy dripping glaze cap (Caramel Flan or Matcha Mirror Dome!)
 * with smooth wavy teardrop drips clinging organically down the dessert's curved flanks (ZERO floating dots!).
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
    const v = ir / rSegs; // 0 = top center -> 0.45 = rounded shoulder -> 1.0 = wavy teardrop drip hem!
    for (let ia = 0; ia <= aSegs; ia++) {
      const theta = (ia / aSegs) * Math.PI * 2;
      // Smooth multi-harmonic natural syrup drip lengths (some long tongues, some short!)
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
        // Thick plump glossy bead right at the tip of each caramel drip!
        const dripBead = Math.sin(Math.pow(u, 1.8) * Math.PI) * 0.0085 * (0.55 + 0.45 * wave);
        r = radiusAtY(y) + 0.0055 + dripBead;
      }
      pos.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
    }
  }

  // Tuck very bottom hem inward 4mm so glaze reads as thick glossy liquid rather than a thin sheet
  const lastRow = rSegs + 1;
  for (let ia = 0; ia <= aSegs; ia++) {
    const srcIdx = rSegs * stride + ia;
    const x = pos[srcIdx * 3];
    const y = pos[srcIdx * 3 + 1];
    const z = pos[srcIdx * 3 + 2];
    pos.push(x * 0.955, y + 0.003, z * 0.955);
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

/** Paints a crisp alternating coral-pink & warm-cream tropical beach parasol canopy texture! */
function makeParasolTexture(panels = 10): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s * 0.5;
  const cy = s * 0.5;
  const r = s * 0.52;

  for (let i = 0; i < panels; i++) {
    const a0 = (i / panels) * Math.PI * 2;
    const a1 = ((i + 1) / panels) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#ff7c74' : '#fff8ea';
    ctx.fill();
    // Subtle sunlit bamboo rib seam line
    ctx.strokeStyle = 'rgba(218, 152, 118, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    ctx.stroke();
  }
  // Delicate pastel gold trim along the scalloped parasol hem
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.75)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.46, 0, Math.PI * 2);
  ctx.stroke();
  // Cute wooden center cap ring
  ctx.fillStyle = '#ffd068';
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a clean smooth 10-panel scalloped tropical beach cocktail parasol canopy (single upward winding -> smooth normals!). */
function buildPleatedUmbrellaCanopyGeo(radius = 0.098, height = 0.040, ribs = 10): THREE.BufferGeometry {
  const aSegs = ribs * 2;
  const rSegs = 4;
  const stride = aSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let ir = 0; ir <= rSegs; ir++) {
    const u = ir / rSegs;
    for (let ia = 0; ia <= aSegs; ia++) {
      const theta = (ia / aSegs) * Math.PI * 2;
      const ribPhase = Math.abs(Math.sin(theta * ribs * 0.5));
      // Gentle scalloped rim arch (soft & clean — zero spiky shadow ridges!)
      const scallopR = radius * (1 - 0.036 * ribPhase * Math.pow(u, 1.5));
      const r = u * scallopR;
      const dome = height * (1 - Math.pow(u, 1.38));
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      pos.push(x, dome, z);
      uv.push(0.5 + (x / (radius * 2.06)), 0.5 + (z / (radius * 2.06)));
    }
  }
  for (let ir = 0; ir < rSegs; ir++) {
    for (let ia = 0; ia < aSegs; ia++) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + (ia + 1);
      const d = ir * stride + (ia + 1);
      // Single upward-outward winding (material uses DoubleSide so normals stay 100% clean!)
      idx.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted 3D citrus wheel disc (with clean circular top/bottom UVs for painted pulp segments!). */
function buildCitrusWheelGeo(radius = 0.072, thickness = 0.020, segs = 24): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius, thickness, segs, 1, false);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(nrm.getY(i)) > 0.5) {
      uv.setXY(i, pos.getX(i) / (radius * 2) + 0.5, pos.getZ(i) / (radius * 2) + 0.5);
    } else {
      // Edge rim samples strictly outer rind ring of citrus texture!
      uv.setXY(i, 0.02, 0.5);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Builds a sculpted plump crescent peach wedge (rounded curved back, soft slice faces!). */
function buildPeachWedgeGeo(radius = 0.076, thick = 0.032): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, radius, -0.35, Math.PI + 0.35, false);
  s.quadraticCurveTo(0, radius * 0.22, Math.cos(-0.35) * radius, Math.sin(-0.35) * radius);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.010,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -thick * 0.5);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -radius, radius, 0.88, 1.0);
}

/** Builds a real bendy cocktail straw curve with crisp diagonal candy-stripe UVs! */
function buildBendyStrawGeo(height = 0.34, bendAmt = 0.075): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, height * 0.55, 0),
    new THREE.Vector3(0.005, height * 0.78, 0),
    new THREE.Vector3(bendAmt, height * 0.96, 0.01),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.0125, 7, false);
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
    curveSegments: 5,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, h + bevel, 0.88, 1.0);
}

/** Builds a plump, soft-tipped, pillowy chibi cake slice wedge (rounded nose & curved back!). */
function buildChibiCakeWedgeGeo(width: number, length: number, height: number, bevel = 0.014): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const tipZ = length * 0.50;
  const backZ = -length * 0.44;
  const tipR = 0.034;
  shape.moveTo(-tipR, tipZ - 0.012);
  shape.quadraticCurveTo(0, tipZ + 0.022, tipR, tipZ - 0.012);
  shape.quadraticCurveTo(hw * 1.02, backZ * 0.15, hw, backZ + 0.03);
  shape.quadraticCurveTo(hw * 0.96, backZ - 0.025, hw * 0.72, backZ - 0.035);
  shape.quadraticCurveTo(0, backZ - 0.062, -hw * 0.72, backZ - 0.035);
  shape.quadraticCurveTo(-hw * 0.96, backZ - 0.025, -hw, backZ + 0.03);
  shape.quadraticCurveTo(-hw * 1.02, backZ * 0.15, -tipR, tipZ - 0.012);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 9,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, height + bevel, 0.88, 1.0);
}

/** Builds a plump rounded cylindrical entremet drum layer. */
function buildRoundCakeLayerGeo(radius: number, height: number, bevel = 0.012): THREE.BufferGeometry {
  const rIn = Math.max(0.01, radius - bevel);
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(rIn, 0),
    new THREE.Vector2(radius, bevel * 0.72),
    new THREE.Vector2(radius + 0.004, height * 0.5),
    new THREE.Vector2(radius, height - bevel * 0.72),
    new THREE.Vector2(rIn, height),
    new THREE.Vector2(0.001, height),
  ];
  return applyVerticalAo(new THREE.LatheGeometry(pts, 22), 0, height, 0.88, 1.0);
}

/** Builds a delicate scalloped patisserie dessert plate / gold paper doily. */
function buildScallopedDoilyGeo(radius = 0.165, scallops = 16, height = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const steps = scallops * 2;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius * (1 + 0.048 * Math.cos(a * scallops));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted cupped 5-petal tropical plumeria / island daisy blossom (zero sphere petals!). */
function buildCuppedPetalGeo(length = 0.048, width = 0.028): THREE.BufferGeometry {
  return buildSculptedLeafletGeo(length, width, -0.008);
}

/** Builds a graceful curved maraschino cherry stem. */
function buildCherryStemGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.032, 0),
    new THREE.Vector3(0.012, 0.072, 0.006),
    new THREE.Vector3(0.038, 0.106, -0.004),
  ]);
  return new THREE.TubeGeometry(curve, 10, 0.0048, 6, false);
}

// ══════════════════════════════════════════════════════════════════════════════
// 3. SKU MODEL FACTORY (All 4 Cocktails & 4 Desserts — Shared Geometry & Texture Cache)
// ══════════════════════════════════════════════════════════════════════════════

export class SkuModelFactory {
  private readonly mats: SalonMaterialBank;
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly limeWheelMat: THREE.MeshStandardMaterial;
  private readonly parasolMat: THREE.MeshStandardMaterial;
  private readonly roseStrawMat: THREE.MeshStandardMaterial;
  private readonly coralStrawMat: THREE.MeshStandardMaterial;
  private readonly violetStrawMat: THREE.MeshStandardMaterial;
  private readonly waferRollMat: THREE.MeshStandardMaterial;
  private readonly strawberryMat: THREE.MeshPhysicalMaterial;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;

    // Shared hand-painted procedural micro-materials (128px canvases -> 0 KB extra bundle size!)
    const limeTex = makeCitrusWheelTexture('#29a838', '#f8fae8', '#7be840', '#d8ff7a');
    this.limeWheelMat = makeAcnhMat({ map: limeTex, roughness: 0.42 }, 0.08, 0.06);
    this.parasolMat = makeAcnhMat({ map: makeParasolTexture(10), roughness: 0.48, side: THREE.DoubleSide }, 0.08, 0.05);

    this.roseStrawMat = makeAcnhMat({ map: makeCandyStripeTexture('#ff6c9a', '#fffaf0', 5), roughness: 0.44 }, 0.06, 0.05);
    this.coralStrawMat = makeAcnhMat({ map: makeCandyStripeTexture('#ff7c6e', '#fffaf0', 5), roughness: 0.44 }, 0.06, 0.05);
    this.violetStrawMat = makeAcnhMat({ map: makeCandyStripeTexture('#9474e8', '#fffaf0', 5), roughness: 0.44 }, 0.06, 0.05);
    this.waferRollMat = makeAcnhMat({ map: makeCandyStripeTexture('#8e532b', '#e6b882', 4), roughness: 0.62 }, 0.05, 0.06);

    this.strawberryMat = new THREE.MeshPhysicalMaterial({
      map: makeStrawberryTexture(),
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.85,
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
    const mintLeafGeo = buildSculptedLeafletGeo(0.082, 0.044, 0.018, 4);
    const petalBladeGeo = buildCuppedPetalGeo(0.046, 0.028);
    const cherryStemGeo = buildCherryStemGeo();
    const cherryBallGeo = new THREE.SphereGeometry(0.040, 12, 10);
    const berryBallGeo = new THREE.SphereGeometry(0.029, 10, 8);
    const beadGeo = new THREE.SphereGeometry(0.014, 8, 6);

    // Shared bendy straw & painted lime wheel
    this.g('straw_bendy', () => buildBendyStrawGeo(0.37, 0.068));
    this.g('lime_wheel_tex', () => buildCitrusWheelGeo(0.070, 0.020, 18));
    this.g('wafer_roll_tex', () => new THREE.CylinderGeometry(0.017, 0.017, 0.155, 10));
    this.g('ice_cube', () => buildRoundedCubeGeo(0.064, 0.064, 0.056, 0.020, 0.010));
    this.g('strawberry_amaou', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.052, 0.012),
        new THREE.Vector2(0.068, 0.042),
        new THREE.Vector2(0.058, 0.080),
        new THREE.Vector2(0.030, 0.108),
        new THREE.Vector2(0.001, 0.116),
      ];
      return new THREE.LatheGeometry(pts, 16);
    });

    // ── 1. ROSE MARTINI — Tall Graceful Fluted Champagne Coupe + Sugar Rim + Stemmed Cherry + Rose Petal ──
    this.g('martini_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.094, 0.0),
        new THREE.Vector2(0.100, 0.016),
        new THREE.Vector2(0.032, 0.038),
        new THREE.Vector2(0.024, 0.148),
        new THREE.Vector2(0.044, 0.184),
        new THREE.Vector2(0.120, 0.224),
        new THREE.Vector2(0.148, 0.288),
        new THREE.Vector2(0.150, 0.354),
        new THREE.Vector2(0.142, 0.372),
        new THREE.Vector2(0.130, 0.369),
        new THREE.Vector2(0.136, 0.290),
        new THREE.Vector2(0.106, 0.232),
        new THREE.Vector2(0.036, 0.198),
        new THREE.Vector2(0.001, 0.194),
      ];
      return buildFlutedLatheGeo(pts, 26, 14, 0.022, 0.220, 0.356);
    });
    this.g('martini_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.198),
        new THREE.Vector2(0.100, 0.234),
        new THREE.Vector2(0.130, 0.290),
        new THREE.Vector2(0.132, 0.340),
        new THREE.Vector2(0.088, 0.341),
        new THREE.Vector2(0.001, 0.340),
      ];
      return new THREE.LatheGeometry(pts, 22);
    });
    const sugarRimGeo = new THREE.TorusGeometry(0.140, 0.011, 8, 22);
    const pickGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6);
    this.g('martini_garnish', () =>
      bakeAndMerge([
        { geo: sugarRimGeo, color: 0xffd8ea, pos: [0, 0.370, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: pickGeo, color: 0xf2d9ac, pos: [0.064, 0.356, 0.018], rot: [0.08, 0, -0.56] },
        { geo: cherryStemGeo, color: 0x42b444, pos: [0.068, 0.366, 0.024], rot: [0.1, 0.3, -0.25] },
        { geo: cherryBallGeo, color: 0xf21844, pos: [0.068, 0.366, 0.024] },
        { geo: mintLeafGeo, color: 0x4cd450, pos: [0.078, 0.364, -0.010], rot: [0.22, -0.35, 0.36], scale: [1.05, 1.0, 1.05] },
        { geo: mintLeafGeo, color: 0x6ae65e, pos: [0.042, 0.360, -0.024], rot: [0.18, 1.85, 0.30], scale: [0.85, 0.9, 0.85] },
        // Floating velvet rose petal curling softly on top of the liquid
        { geo: petalBladeGeo, color: 0xff4c82, pos: [-0.034, 0.344, 0.040], rot: [0.15, 0.75, 0.20], scale: [1.28, 1.0, 1.38] },
      ]),
    );

    // ── 2. BLUE MOJITO — Heavy-Base Fluted Lagoon Hurricane Tumbler + Floating Ice + Painted Lime Wheel + Mint! ──
    this.g('highball_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.098, 0.0),
        new THREE.Vector2(0.104, 0.020),
        new THREE.Vector2(0.126, 0.056),
        new THREE.Vector2(0.140, 0.162),
        new THREE.Vector2(0.134, 0.278),
        new THREE.Vector2(0.124, 0.348),
        new THREE.Vector2(0.112, 0.350),
        new THREE.Vector2(0.122, 0.274),
        new THREE.Vector2(0.125, 0.158),
        new THREE.Vector2(0.106, 0.062),
        new THREE.Vector2(0.001, 0.052),
      ];
      return buildFlutedLatheGeo(pts, 26, 12, 0.024, 0.065, 0.315);
    });
    this.g('highball_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.056),
        new THREE.Vector2(0.102, 0.064),
        new THREE.Vector2(0.120, 0.158),
        new THREE.Vector2(0.118, 0.272),
        new THREE.Vector2(0.110, 0.308),
        new THREE.Vector2(0.068, 0.309),
        new THREE.Vector2(0.001, 0.308),
      ];
      return new THREE.LatheGeometry(pts, 22);
    });
    // 3 glistening crystal ice cubes floating visibly RIGHT through the top turquoise meniscus!
    this.g('mojito_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [-0.036, 0.282, 0.024], rot: [0.26, 0.55, 0.20] },
        { geo: this.geos.get('ice_cube')!, pos: [0.036, 0.292, -0.022], rot: [-0.24, -0.45, -0.22] },
        { geo: this.geos.get('ice_cube')!, pos: [-0.005, 0.260, -0.038], rot: [0.18, 1.1, -0.15] },
      ]),
    );
    this.g('mojito_garnish', () =>
      bakeAndMerge([
        { geo: mintLeafGeo, color: 0x3ec442, pos: [0.015, 0.324, 0.024], rot: [0.28, 0.45, 0.35], scale: [1.15, 1.0, 1.15] },
        { geo: mintLeafGeo, color: 0x62de50, pos: [-0.022, 0.326, 0.036], rot: [0.24, 2.35, 0.30], scale: [1.05, 1.0, 1.05] },
        { geo: mintLeafGeo, color: 0x4cd048, pos: [0.006, 0.332, -0.014], rot: [-0.20, -1.25, 0.42], scale: [0.95, 1.0, 0.95] },
      ]),
    );

    // ── 3. PEACH BELLINI — Stemmed Tulip Goblet + Star-Piped Cream + Peach Wedge + 10-Rib Scalloped Umbrella! ──
    this.g('tulip_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.092, 0.0),
        new THREE.Vector2(0.098, 0.016),
        new THREE.Vector2(0.034, 0.038),
        new THREE.Vector2(0.030, 0.082),
        new THREE.Vector2(0.122, 0.132),
        new THREE.Vector2(0.150, 0.210),
        new THREE.Vector2(0.140, 0.290),
        new THREE.Vector2(0.118, 0.340),
        new THREE.Vector2(0.106, 0.342),
        new THREE.Vector2(0.128, 0.286),
        new THREE.Vector2(0.138, 0.210),
        new THREE.Vector2(0.108, 0.138),
        new THREE.Vector2(0.034, 0.094),
        new THREE.Vector2(0.001, 0.090),
      ];
      return buildFlutedLatheGeo(pts, 26, 12, 0.018, 0.135, 0.295);
    });
    this.g('tulip_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.094),
        new THREE.Vector2(0.104, 0.140),
        new THREE.Vector2(0.132, 0.210),
        new THREE.Vector2(0.122, 0.286),
        new THREE.Vector2(0.108, 0.308),
        new THREE.Vector2(0.062, 0.309),
        new THREE.Vector2(0.001, 0.308),
      ];
      return new THREE.LatheGeometry(pts, 22);
    });
    const belliniCreamGeo = buildStarPipedSwirlGeo(2.0, 0.072, 0.068, 0.028, 24, 6);
    const umbStickGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.21, 8);
    this.g('bellini_parasol', () => buildPleatedUmbrellaCanopyGeo(0.092, 0.038, 10));
    const umbFinialGeo = new THREE.SphereGeometry(0.013, 8, 8);
    const peachWedgeGeo = buildPeachWedgeGeo(0.068, 0.024);
    this.g('bellini_garnish', () =>
      bakeAndMerge([
        { geo: belliniCreamGeo, color: 0xfff8ec, ao: [0, 0.068, 0.90, 1.0], pos: [-0.006, 0.296, 0.006] },
        { geo: umbStickGeo, color: 0xdfb27c, pos: [-0.032, 0.352, -0.014], rot: [0.14, 0, 0.28] },
        { geo: umbFinialGeo, color: 0xff6e62, pos: [-0.070, 0.466, -0.030] },
        // Sculpted plump sunset-blush peach slice notched onto the right glass rim!
        { geo: peachWedgeGeo, color: 0xff854a, ao: [-0.07, 0.07, 0.88, 1.0], pos: [0.105, 0.332, 0.018], rot: [0.12, 0.22, -0.58] },
        { geo: mintLeafGeo, color: 0x52cc4e, pos: [0.055, 0.336, 0.034], rot: [0.22, -0.5, 0.25], scale: [0.85, 0.9, 0.85] },
      ]),
    );
    belliniCreamGeo.dispose();
    umbStickGeo.dispose();
    umbFinialGeo.dispose();
    peachWedgeGeo.dispose();

    // ── 4. VIOLET FIZZ — Ribbed Vintage Bubble Milk-Jar + Blueberries + Cupped 5-Petal Island Blossom! ──
    this.g('coupe_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.100, 0.0),
        new THREE.Vector2(0.136, 0.052),
        new THREE.Vector2(0.148, 0.146),
        new THREE.Vector2(0.138, 0.246),
        new THREE.Vector2(0.114, 0.298),
        new THREE.Vector2(0.122, 0.316),
        new THREE.Vector2(0.106, 0.318),
        new THREE.Vector2(0.122, 0.244),
        new THREE.Vector2(0.132, 0.146),
        new THREE.Vector2(0.114, 0.058),
        new THREE.Vector2(0.001, 0.048),
      ];
      return buildFlutedLatheGeo(pts, 26, 14, 0.020, 0.060, 0.265);
    });
    this.g('coupe_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.052),
        new THREE.Vector2(0.110, 0.060),
        new THREE.Vector2(0.128, 0.146),
        new THREE.Vector2(0.120, 0.240),
        new THREE.Vector2(0.108, 0.278),
        new THREE.Vector2(0.062, 0.279),
        new THREE.Vector2(0.001, 0.278),
      ];
      return new THREE.LatheGeometry(pts, 22);
    });
    this.g('coupe_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [0.022, 0.258, 0.016], rot: [0.22, 0.65, -0.18] },
        { geo: this.geos.get('ice_cube')!, pos: [-0.032, 0.248, -0.022], rot: [-0.18, -0.35, 0.24] },
      ]),
    );
    const jarRimGeo = new THREE.TorusGeometry(0.114, 0.011, 8, 22);
    this.g('violet_garnish', () => {
      const parts: BakePart[] = [
        { geo: jarRimGeo, color: 0xeedff9, pos: [0, 0.316, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: beadGeo, color: 0xffd242, pos: [-0.036, 0.296, 0.020], scale: [1.4, 1.0, 1.4] },
        { geo: mintLeafGeo, color: 0x4cc852, pos: [-0.052, 0.288, -0.014], rot: [0.18, 2.2, 0.25], scale: [0.85, 0.9, 0.85] },
        { geo: berryBallGeo, color: 0x4a3ca8, pos: [0.044, 0.292, 0.026] },
        { geo: berryBallGeo, color: 0x5f4ec2, pos: [0.010, 0.290, 0.050], scale: [0.90, 0.90, 0.90] },
        { geo: berryBallGeo, color: 0x5242b6, pos: [0.054, 0.298, -0.014], scale: [0.84, 0.84, 0.84] },
      ];
      // Real sculpted 5-petal cupped island plumeria blossom!
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: petalBladeGeo,
          color: 0xfffaf2,
          pos: [-0.036, 0.292, 0.020],
          rot: [0.14, a, 0.22],
          scale: [1.05, 1.0, 1.05],
        });
      }
      return bakeAndMerge(parts);
    });
    sugarRimGeo.dispose();
    pickGeo.dispose();
    jarRimGeo.dispose();

    // ── 5. BERRY CAKE — Gold Scalloped Doily + Multi-Layer Shortcake + Embedded Cut Strawberry Hearts + Amaou Berry! ──
    const doilyGeo = buildScallopedDoilyGeo(0.172, 18, 0.008);
    const spongeLo = buildChibiCakeWedgeGeo(0.244, 0.264, 0.054, 0.013);
    const creamMid = buildChibiCakeWedgeGeo(0.248, 0.268, 0.040, 0.012);
    const spongeHi = buildChibiCakeWedgeGeo(0.240, 0.260, 0.052, 0.013);
    const frostTop = buildChibiCakeWedgeGeo(0.256, 0.276, 0.044, 0.018);
    const cakeRosette = buildStarPipedSwirlGeo(2.1, 0.056, 0.068, 0.025, 24, 6);
    const cutBerryGeo = new THREE.SphereGeometry(0.024, 8, 6);
    const sepalGeo = buildSculptedLeafletGeo(0.042, 0.018, 0.010, 3);

    this.g('berry_cake_matte', () => {
      const parts: BakePart[] = [
        { geo: doilyGeo, color: 0xfff6e2, pos: [0, 0.004, 0.01] },
        { geo: spongeLo, color: 0xf6be56, ao: [-0.01, 0.06, 0.86, 1.0], pos: [0, 0.016, 0] },
        { geo: creamMid, color: 0xfff6f8, pos: [0, 0.072, 0] },
        { geo: spongeHi, color: 0xf6be56, ao: [-0.01, 0.06, 0.86, 1.0], pos: [0, 0.114, 0] },
        { geo: frostTop, color: 0xffffff, ao: [-0.01, 0.06, 0.92, 1.0], pos: [0, 0.168, 0] },
        { geo: cakeRosette, color: 0xffffff, ao: [0, 0.068, 0.90, 1.0], pos: [0, 0.210, -0.044] },
        // Decorative tiny piped cream pearls along the back rim of the cake!
        { geo: beadGeo, color: 0xfff8fa, pos: [-0.078, 0.214, -0.088], scale: [1.5, 1.2, 1.5] },
        { geo: beadGeo, color: 0xfff8fa, pos: [0.078, 0.214, -0.088], scale: [1.5, 1.2, 1.5] },
      ];
      // Embedded juicy red strawberry slices peeking cleanly along BOTH cream cut sides of the cake!
      for (const side of [-1, 1]) {
        parts.push({ geo: cutBerryGeo, color: 0xf4224a, pos: [side * 0.084, 0.092, 0.046], scale: [0.68, 0.95, 1.25] });
        parts.push({ geo: cutBerryGeo, color: 0xf4224a, pos: [side * 0.118, 0.092, -0.038], scale: [0.68, 0.95, 1.25] });
      }
      // 5 pointed green calyx sepals fanning under the Amaou strawberry!
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: sepalGeo,
          color: 0x3ec042,
          pos: [0, 0.262, -0.040],
          rot: [0.18, a, 0.18],
        });
      }
      return bakeAndMerge(parts);
    });
    doilyGeo.dispose();
    spongeLo.dispose();
    creamMid.dispose();
    spongeHi.dispose();
    frostTop.dispose();
    cutBerryGeo.dispose();
    sepalGeo.dispose();

    // ── 6. CARAMEL PUDDING — Scalloped Vintage Saucer + 10-Flute Custard Flan + CONTINUOUS WAVY CARAMEL DRIP BLANKET! ──
    const puddingSaucerGeo = (() => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.118, 0.0),
        new THREE.Vector2(0.158, 0.028),
        new THREE.Vector2(0.152, 0.040),
        new THREE.Vector2(0.114, 0.019),
        new THREE.Vector2(0.001, 0.019),
      ];
      return applyVerticalAo(buildFlutedLatheGeo(pts, 26, 12, 0.024, 0.020, 0.042), 0, 0.040, 0.86, 1.0);
    })();
    const saucerMintRing = new THREE.TorusGeometry(0.146, 0.006, 7, 22);
    const flanRadiusAtY = (y: number) => {
      const u = THREE.MathUtils.clamp((y - 0.020) / 0.236, 0, 1);
      return THREE.MathUtils.lerp(0.130, 0.084, Math.pow(u, 0.90));
    };
    const puddingCustardGeo = (() => {
      const pts = [
        new THREE.Vector2(0.001, 0.018),
        new THREE.Vector2(0.130, 0.022),
        new THREE.Vector2(0.128, 0.084),
        new THREE.Vector2(0.112, 0.168),
        new THREE.Vector2(0.092, 0.228),
        new THREE.Vector2(0.060, 0.250),
        new THREE.Vector2(0.001, 0.254),
      ];
      return applyVerticalAo(buildFlutedLatheGeo(pts, 28, 10, 0.022, 0.036, 0.220), 0.018, 0.254, 0.90, 1.0);
    })();
    // ONE continuous mirror-glossy sunlit amber-caramel glaze flowing organically into 7 wavy teardrop tongues!
    const caramelDripBlanket = buildContinuousDripGlazeGeo(
      0.260,
      0.094,
      0.228,
      0.168,
      0.056,
      7,
      flanRadiusAtY,
      40,
      9,
    );
    this.g('pudding_matte', () =>
      bakeAndMerge([
        { geo: puddingSaucerGeo, color: 0xfffef8, ao: [0, 0.040, 0.92, 1.0] },
        { geo: saucerMintRing, color: 0x7ae0ce, pos: [0, 0.036, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: puddingCustardGeo, color: 0xffd866, ao: [0.018, 0.254, 0.90, 1.0] },
        { geo: cakeRosette, color: 0xffffff, ao: [0, 0.068, 0.94, 1.0], pos: [0, 0.254, 0], scale: [0.84, 0.78, 0.84] },
        { geo: mintLeafGeo, color: 0x4cd052, pos: [-0.032, 0.292, 0.016], rot: [0.22, 2.25, 0.34], scale: [0.90, 0.95, 0.90] },
        { geo: cherryStemGeo, color: 0x52c44c, pos: [0.014, 0.312, 0.010], rot: [0.08, -0.2, 0.15], scale: [0.85, 0.85, 0.85] },
      ]),
    );
    this.g('pudding_gloss', () =>
      bakeAndMerge([
        { geo: caramelDripBlanket, color: 0xd46218 },
        { geo: cherryBallGeo, color: 0xff2048, pos: [0.014, 0.312, 0.010], scale: [0.86, 0.86, 0.86] },
      ]),
    );
    puddingSaucerGeo.dispose();
    saucerMintRing.dispose();
    puddingCustardGeo.dispose();
    caramelDripBlanket.dispose();

    // ── 7. MATCHA MOUSSE — Tall Plump Kyoto Patisserie Entremet on Gold-Birch Coaster + Creamy Matcha Glaze Dome! ──
    const cakeCoaster = new THREE.CylinderGeometry(0.144, 0.150, 0.014, 22);
    const mLayer = buildRoundCakeLayerGeo(0.124, 0.062, 0.012);
    const mCream = buildRoundCakeLayerGeo(0.122, 0.044, 0.010);
    const matchaDome = buildContinuousDripGlazeGeo(
      0.268,
      0.126,
      0.222,
      0.188,
      0.034,
      6,
      () => 0.123,
      36,
      8,
    );
    const chocoRibbon = new THREE.TorusGeometry(0.036, 0.0085, 7, 14, Math.PI * 1.45);
    const azukiGeo = new THREE.SphereGeometry(0.018, 8, 6);
    this.g('matcha_matte', () =>
      bakeAndMerge([
        { geo: cakeCoaster, color: 0xf8e2b2, pos: [0, 0.007, 0] },
        { geo: mLayer, color: 0x98ce66, ao: [0, 0.062, 0.90, 1.0], pos: [0, 0.012, 0] },
        { geo: mCream, color: 0xfffcf4, ao: [0, 0.044, 0.94, 1.0], pos: [0, 0.072, 0] },
        { geo: mLayer, color: 0x8cc25a, ao: [0, 0.062, 0.90, 1.0], pos: [0, 0.114, 0] },
        { geo: mCream, color: 0xfffcf4, ao: [0, 0.044, 0.94, 1.0], pos: [0, 0.174, 0] },
        { geo: cakeRosette, color: 0xffffff, ao: [0, 0.068, 0.94, 1.0], pos: [0, 0.258, 0], scale: [0.96, 0.90, 0.96] },
        { geo: mintLeafGeo, color: 0x56bc4c, pos: [-0.026, 0.306, 0.014], rot: [0.22, 2.55, 0.36], scale: [0.98, 0.95, 0.98] },
        { geo: mintLeafGeo, color: 0x76d65c, pos: [0.024, 0.308, -0.012], rot: [0.18, -0.45, 0.32], scale: [0.90, 0.90, 0.90] },
        // Curled cream white-chocolate ribbon wave
        { geo: chocoRibbon, color: 0xfff8e2, pos: [-0.044, 0.296, -0.024], rot: [0.65, 0.5, 0.4], scale: [1.18, 1.18, 1.18] },
      ]),
    );
    this.g('matcha_gloss', () =>
      bakeAndMerge([
        { geo: matchaDome, color: 0x82be50 },
        // Sweet glossy Kyoto red azuki beans + warm gold-leaf pearl!
        { geo: azukiGeo, color: 0x8e2a3c, pos: [0.042, 0.284, 0.036], scale: [1.45, 1.0, 1.10] },
        { geo: azukiGeo, color: 0xa23448, pos: [0.016, 0.282, 0.052], scale: [1.35, 0.95, 1.05] },
        { geo: azukiGeo, color: 0x842436, pos: [0.052, 0.280, 0.008], scale: [1.25, 0.90, 1.00] },
        { geo: beadGeo, color: 0xffe45c, pos: [0.002, 0.328, 0.004], scale: [1.35, 1.15, 1.35] },
      ]),
    );
    cakeCoaster.dispose();
    mLayer.dispose();
    mCream.dispose();
    matchaDome.dispose();
    chocoRibbon.dispose();
    azukiGeo.dispose();

    // ── 8. CHOCO CUPCAKE — 16-Pleat Tulip Baking Cup + Cocoa Dome + 6-Point Star-Piped Berry Swirl + Ganache & Wafer! ──
    const cupcakeLiner = (() => {
      const geo = new THREE.CylinderGeometry(0.132, 0.096, 0.138, 32, 2, false);
      geo.translate(0, 0.069, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.04) {
          const ang = Math.atan2(z, x);
          const pleat = 1 + Math.sin(ang * 16) * 0.056;
          pos.setX(i, x * pleat);
          pos.setZ(i, z * pleat);
          // Delicate scalloped wavy upper tulip cup rim!
          if (y > 0.125) {
            pos.setY(i, y + Math.cos(ang * 16) * 0.008);
          }
        }
      }
      geo.computeVertexNormals();
      return applyVerticalAo(geo, 0, 0.142, 0.82, 1.0);
    })();
    const cupcakeDome = (() => {
      const geo = new THREE.SphereGeometry(0.130, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
      geo.scale(1, 0.68, 1);
      geo.translate(0, 0.124, 0);
      return applyVerticalAo(geo, 0.12, 0.21, 0.84, 1.0);
    })();
    const cupcakeStarSwirl = buildStarPipedSwirlGeo(2.5, 0.096, 0.168, 0.044, 32, 6);
    this.g('cupcake_matte', () =>
      bakeAndMerge([
        { geo: cupcakeLiner, color: 0xffb0ce, ao: [0, 0.142, 0.90, 1.0] },
        { geo: cupcakeDome, color: 0x965432, ao: [0.12, 0.21, 0.88, 1.0] },
        { geo: cupcakeStarSwirl, color: 0xff86b8, ao: [0, 0.168, 0.92, 1.0], pos: [0, 0.162, 0] },
      ]),
    );
    this.g('cupcake_gloss', () => {
      const sprinkleCols = [0xfff6dc, 0x82e4ff, 0xffe05a, 0xff78a4, 0x8ae888, 0xcab6ff];
      const parts: BakePart[] = [
        // Glossy berry perched near the peak of the star-piped swirl
        { geo: berryBallGeo, color: 0xe81a4a, pos: [-0.022, 0.304, 0.022], scale: [0.95, 0.95, 0.95] },
      ];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.08 + 0.35;
        const rad = 0.082 - i * 0.008;
        parts.push({
          geo: beadGeo,
          color: sprinkleCols[i],
          pos: [Math.cos(a) * rad, 0.196 + i * 0.021, Math.sin(a) * rad],
          scale: [1.05, 1.05, 1.05],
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
    cherryStemGeo.dispose();
    cherryBallGeo.dispose();
    berryBallGeo.dispose();
    beadGeo.dispose();
  }

  create(sku: SkuId): SkuMeshInstance {
    const root = new THREE.Group();
    root.name = `sku_${sku}`;
    const inner = new THREE.Group();
    // Proud plump chibi 3D proportions calibrated for the ~52° overhead gameplay camera (zero squat pancake look!)
    inner.scale.set(1.24, 1.44, 1.24);
    root.add(inner);

    switch (sku) {
      case 'rose_martini': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#c81c5a', '#ff70a8', '#ffeaf4', 0.198, 0.340, {
          midHex: '#ee387c',
          bubbleStrength: 0.88,
          cloudiness: 0.10,
          maxRadius: 0.132,
        });
        const liq = new THREE.Mesh(this.geos.get('martini_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('martini_glass')!, this.mats.glass);
        glass.castShadow = false;
        glass.renderOrder = 3;
        inner.add(glass);

        const straw = new THREE.Mesh(this.geos.get('straw_bendy')!, this.roseStrawMat);
        straw.position.set(-0.046, 0.190, -0.02);
        straw.rotation.set(0.05, 0.2, 0.24);
        straw.renderOrder = 4;
        inner.add(straw);

        const garnish = new THREE.Mesh(this.geos.get('martini_garnish')!, this.mats.garnishMat);
        garnish.renderOrder = 4;
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'blue_mojito': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#047fb6', '#46ecfa', '#d8feff', 0.056, 0.308, {
          midHex: '#12c0e2',
          bubbleStrength: 1.0,
          cloudiness: 0.08,
          maxRadius: 0.120,
        });
        const liq = new THREE.Mesh(this.geos.get('highball_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        // Ice cubes float cleanly RIGHT through the top turquoise meniscus (rendered after liquid, before crystal glass!)
        const ice = new THREE.Mesh(this.geos.get('mojito_ice')!, this.mats.ice);
        ice.renderOrder = 2;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('highball_glass')!, this.mats.glass);
        glass.castShadow = false;
        glass.renderOrder = 3;
        inner.add(glass);

        const straw = new THREE.Mesh(this.geos.get('straw_bendy')!, this.coralStrawMat);
        straw.position.set(-0.040, 0.085, -0.012);
        straw.rotation.set(0.04, -0.15, 0.16);
        straw.renderOrder = 4;
        inner.add(straw);

        const lime = new THREE.Mesh(this.geos.get('lime_wheel_tex')!, this.limeWheelMat);
        lime.position.set(0.110, 0.348, 0.024);
        lime.rotation.set(1.24, 0.24, -0.46);
        lime.renderOrder = 4;
        inner.add(lime);

        const garnish = new THREE.Mesh(this.geos.get('mojito_garnish')!, this.mats.garnishMat);
        garnish.renderOrder = 4;
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'peach_bellini': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#e84c22', '#ffae66', '#ffe8be', 0.094, 0.308, {
          midHex: '#fc7e3e',
          bubbleStrength: 0.48,
          cloudiness: 0.42, // sunlit juicy peach nectar bellini!
          maxRadius: 0.132,
        });
        const liq = new THREE.Mesh(this.geos.get('tulip_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('tulip_glass')!, this.mats.glass);
        glass.castShadow = false;
        glass.renderOrder = 3;
        inner.add(glass);

        const garnish = new THREE.Mesh(this.geos.get('bellini_garnish')!, this.mats.garnishMat);
        garnish.renderOrder = 4;
        inner.add(garnish);

        // Crisp coral-pink & cream striped tropical cocktail parasol tilted proudly in 3D toward camera!
        const parasol = new THREE.Mesh(this.geos.get('bellini_parasol')!, this.parasolMat);
        parasol.position.set(-0.060, 0.428, -0.026);
        parasol.rotation.set(0.32, 0.30, 0.34);
        parasol.renderOrder = 4;
        inner.add(parasol);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'violet_fizz': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#542ac6', '#b88aff', '#f2e8ff', 0.052, 0.278, {
          midHex: '#8856f0',
          bubbleStrength: 0.92,
          cloudiness: 0.14,
          maxRadius: 0.128,
        });
        const liq = new THREE.Mesh(this.geos.get('coupe_liquid')!, liqMat);
        liq.castShadow = true;
        liq.renderOrder = 1;
        inner.add(liq);

        const ice = new THREE.Mesh(this.geos.get('coupe_ice')!, this.mats.ice);
        ice.renderOrder = 2;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('coupe_glass')!, this.mats.glass);
        glass.castShadow = false;
        glass.renderOrder = 3;
        inner.add(glass);

        const straw = new THREE.Mesh(this.geos.get('straw_bendy')!, this.violetStrawMat);
        straw.position.set(0.044, 0.080, -0.018);
        straw.rotation.set(0.02, Math.PI - 0.15, -0.18);
        straw.scale.setScalar(0.92);
        straw.renderOrder = 4;
        inner.add(straw);

        const garnish = new THREE.Mesh(this.geos.get('violet_garnish')!, this.mats.garnishMat);
        garnish.renderOrder = 4;
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'berry_cake': {
        inner.rotation.y = 0.50;
        const matte = new THREE.Mesh(this.geos.get('berry_cake_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const berry = new THREE.Mesh(this.geos.get('strawberry_amaou')!, this.strawberryMat);
        berry.position.set(0, 0.258, -0.040);
        berry.rotation.set(0.14, 0, 0);
        inner.add(berry);

        return { root, sku, isDessert: true };
      }

      case 'caramel_pudding': {
        const matte = new THREE.Mesh(this.geos.get('pudding_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const gloss = new THREE.Mesh(this.geos.get('pudding_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      case 'matcha_mousse': {
        const matte = new THREE.Mesh(this.geos.get('matcha_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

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
        wafer.position.set(0.058, 0.285, -0.018);
        wafer.rotation.set(0.15, 0.2, -0.38);
        inner.add(wafer);

        const gloss = new THREE.Mesh(this.geos.get('cupcake_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }
    }
  }
}
