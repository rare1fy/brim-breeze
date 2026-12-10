// High-craft Animal Crossing Chibi 3D Sunlit Island Cocktail, Sparkling Drink & Patisserie SKU builders!
// 8 crystal-clear translucent drinks/cocktails (unique glassware silhouettes, split-normal concave liquid
// meniscus, submerged crystal ice cubes, submerged full-length straws & fruit slices, GPU-animated rising
// fizz bubbles, and sunlit colored caustic pools on the white porcelain tray) + 4 plump classic desserts.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SkuId } from '../../core/skus';
import {
  applyVerticalAo,
  bakeAndMerge,
  type BakePart,
  createFizzBubblesMaterial,
  createSloshLiquidMaterial,
  type LiquidOptions,
  type LiquidUniforms,
  mergePlainParts,
  type SalonMaterialBank,
} from '../look/materials';

export interface SkuMeshInstance {
  root: THREE.Group;
  sku: SkuId;
  /** Cocktails expose their liquid uniforms so drag/drop tilts & ripples the drink + animates rising bubbles */
  liquidUniforms?: LiquidUniforms;
  /** Desserts get playful Q-bounce squash & stretch physics */
  isDessert: boolean;
}

/**
 * Builds a split-normal translucent liquid volume:
 * - Curved side wall keeps pure outward radial normals all the way up to the meniscus rim.
 * - Concave top surface keeps pure upward (+Y) normals tilting gently inward at the glass contact edge.
 * Keeping them un-averaged gives a razor-sharp liquid meniscus highlight & crystal top-down pool clarity!
 */
function buildCrystalLiquidGeo(
  sidePts: THREE.Vector2[],
  topRadius: number,
  topY: number,
  segments = 28,
): THREE.BufferGeometry {
  const sideFull = [...sidePts, new THREE.Vector2(topRadius, topY + 0.008)];
  const sideRaw = new THREE.LatheGeometry(sideFull, segments);
  const sideGeo = sideRaw.index ? sideRaw.toNonIndexed() : sideRaw;
  sideGeo.deleteAttribute('uv');
  sideGeo.computeVertexNormals();

  // Concave liquid meniscus cap: goes outer -> inner so LatheGeometry outward normal points STRAIGHT UP (+Y)!
  const capPts = [
    new THREE.Vector2(topRadius, topY + 0.008),
    new THREE.Vector2(topRadius * 0.87, topY + 0.001),
    new THREE.Vector2(topRadius * 0.54, topY - 0.002),
    new THREE.Vector2(0.001, topY - 0.003),
  ];
  const capRaw = new THREE.LatheGeometry(capPts, segments);
  const capGeo = capRaw.index ? capRaw.toNonIndexed() : capRaw;
  capGeo.deleteAttribute('uv');
  capGeo.computeVertexNormals();

  const merged = mergeGeometries([sideGeo, capGeo], false);
  sideGeo.dispose();
  capGeo.dispose();
  if (!merged) throw new Error('buildCrystalLiquidGeo failed');
  return merged;
}

/**
 * Builds a single merged BufferGeometry of tiny sparkling rising fizz bubbles inside a cocktail,
 * with per-vertex `aBubbleData = (baseCenterY, speed, phase)` for zero-CPU GPU animation!
 */
function buildBubbleClusterGeo(
  yMin: number,
  yMax: number,
  rBottom: number,
  rTop: number,
  count: number,
  seed: number,
  twinStream = false,
): THREE.BufferGeometry {
  let s = seed >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const baseSphere = new THREE.SphereGeometry(1, 6, 5);
  const prepared: THREE.BufferGeometry[] = [];
  const span = Math.max(0.04, yMax - yMin);

  for (let i = 0; i < count; i++) {
    const t = (i + rnd() * 0.6) / count;
    const cy = yMin + 0.012 + t * (span - 0.024);
    const maxR = THREE.MathUtils.lerp(rBottom, rTop, t) * (twinStream ? 0.42 : 0.72);
    const ang = twinStream ? (i % 2 === 0 ? 0.55 : 3.7) + (rnd() - 0.5) * 0.5 : rnd() * Math.PI * 2;
    const rad = twinStream ? maxR * (0.35 + rnd() * 0.55) : maxR * Math.sqrt(0.18 + rnd() * 0.82);
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    const radius = twinStream ? 0.0046 + rnd() * 0.0034 : 0.0056 + rnd() * 0.0050;
    const speed = twinStream ? 0.42 + rnd() * 0.28 : 0.24 + rnd() * 0.24;
    const phase = rnd() * Math.PI * 2;

    const g = baseSphere.index ? baseSphere.toNonIndexed() : baseSphere.clone();
    g.deleteAttribute('uv');
    g.scale(radius, radius * 1.12, radius);
    g.translate(cx, cy, cz);
    g.computeVertexNormals();

    const vCount = g.attributes.position.count;
    const data = new Float32Array(vCount * 3);
    for (let v = 0; v < vCount; v++) {
      data[v * 3] = cy;
      data[v * 3 + 1] = speed;
      data[v * 3 + 2] = phase;
    }
    g.setAttribute('aBubbleData', new THREE.BufferAttribute(data, 3));
    prepared.push(g);
  }
  baseSphere.dispose();

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) throw new Error('buildBubbleClusterGeo failed');
  return merged;
}

/** Builds a plump, pillowy whipped-cream piping cloud swirl (soft rounded tip!). */
function buildPipedSwirlGeo(
  turns: number,
  baseRadius: number,
  height: number,
  tubeBase: number,
  segments = 48,
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = t * Math.PI * 2 * turns;
    const r = baseRadius * Math.pow(1 - t, 0.78);
    const y = t * height;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const radialSegs = 10;
  const geo = new THREE.TubeGeometry(curve, segments, tubeBase, radialSegs, false);

  const pos = geo.attributes.position;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const center = curve.getPointAt(t);
    const taper = Math.max(0.32, 1 - t * 0.62);
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      if (idx >= pos.count) continue;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(idx, center.x + vx * taper, center.y + vy * taper, center.z + vz * taper);
    }
  }
  geo.computeVertexNormals();
  return applyVerticalAo(geo, 0, height, 0.88, 1.0);
}

/** Builds a plump, soft-tipped, pillowy chibi cake slice wedge (rounded nose & curved back!). */
function buildChibiCakeWedgeGeo(width: number, length: number, height: number, bevel = 0.015): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const tipZ = length * 0.50;
  const backZ = -length * 0.44;
  const tipR = 0.036;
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
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, height + bevel, 0.88, 1.0);
}

/** Builds a plump rounded crystal ice pillow cube with beveled light-catching edges! */
function buildRoundedCubeGeo(w: number, d: number, h: number, r = 0.022, bevel = 0.010): THREE.BufferGeometry {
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
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, h + bevel, 0.90, 1.0);
}

/** Builds a plump, soft-beveled cylindrical layer drum (for chibi round matcha mousse cake!). */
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
  return applyVerticalAo(new THREE.LatheGeometry(pts, 26), 0, height, 0.88, 1.0);
}

/** Builds a crisp tropical pineapple triangle wedge for the Hurricane glass rim! */
function buildPineappleWedgeGeo(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.068);
  s.lineTo(0.056, -0.044);
  s.quadraticCurveTo(0, -0.058, -0.056, -0.044);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export class SkuModelFactory {
  private readonly mats: SalonMaterialBank;
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  private readonly causticMats = new Map<string, THREE.MeshBasicMaterial>();
  private readonly causticGeo: THREE.PlaneGeometry;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;
    this.causticGeo = new THREE.PlaneGeometry(0.32, 0.32);
    this.causticGeo.rotateX(-Math.PI / 2);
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

  private getCausticMat(glowHex: string, opacity = 0.34): THREE.MeshBasicMaterial {
    const key = `${glowHex}_${opacity}`;
    let m = this.causticMats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        map: this.mats.causticTex,
        color: new THREE.Color(glowHex),
        transparent: true,
        opacity,
        depthWrite: false,
      });
      this.causticMats.set(key, m);
    }
    return m;
  }

  private addCocktailAssembly(
    inner: THREE.Group,
    cfg: {
      glassKey: string;
      liqKey: string;
      bubbleKey: string;
      garnishKey: string;
      iceKey?: string;
      bottomHex: string;
      topHex: string;
      glowHex: string;
      yMin: number;
      yMax: number;
      liquidOpts: LiquidOptions;
      causticScale?: number;
      causticOpacity?: number;
    },
  ): LiquidUniforms {
    // 0. Sunlit colored refracted caustic pool cast onto the white porcelain tray underneath the glass!
    const caustic = new THREE.Mesh(
      this.causticGeo,
      this.getCausticMat(cfg.glowHex, cfg.causticOpacity ?? 0.44),
    );
    caustic.position.set(0.032, 0.004, -0.022);
    caustic.scale.setScalar((cfg.causticScale ?? 1.0) * 1.12);
    caustic.renderOrder = 0;
    inner.add(caustic);

    // 1. Opaque submerged + rim garnish (castShadow=false so stray petal dots don't muddy the sunlit jewel caustic pool!)
    const garnish = new THREE.Mesh(this.geos.get(cfg.garnishKey)!, this.mats.garnishMat);
    garnish.castShadow = false;
    inner.add(garnish);

    // 2. Crystal ice cubes floating across the waterline (depthWrite=true -> liquid automatically tints submerged half!)
    if (cfg.iceKey) {
      const ice = new THREE.Mesh(this.geos.get(cfg.iceKey)!, this.mats.ice);
      ice.renderOrder = 1;
      inner.add(ice);
    }

    // 3. Crystal-clear Beer-Lambert sloshing liquid with crisp concave meniscus
    const { mat: liqMat, uniforms } = createSloshLiquidMaterial(
      cfg.bottomHex,
      cfg.topHex,
      cfg.glowHex,
      cfg.yMin,
      cfg.yMax,
      cfg.liquidOpts,
    );
    const liq = new THREE.Mesh(this.geos.get(cfg.liqKey)!, liqMat);
    liq.renderOrder = 2;
    inner.add(liq);

    // 4. GPU-animated 3D sparkling rising fizz bubbles inside the drink (shares uniforms.uTime!)
    const bubbleMat = createFizzBubblesMaterial(cfg.glowHex, cfg.yMin + 0.01, cfg.yMax - 0.006, uniforms.uTime);
    const bubbles = new THREE.Mesh(this.geos.get(cfg.bubbleKey)!, bubbleMat);
    bubbles.renderOrder = 3;
    inner.add(bubbles);

    // 5. Outer crystal glassware shell — castShadow=false so crystal glass lets colored sunlit caustics glow on white porcelain!
    const glass = new THREE.Mesh(this.geos.get(cfg.glassKey)!, this.mats.glass);
    glass.castShadow = false;
    glass.renderOrder = 4;
    inner.add(glass);

    return uniforms;
  }

  private buildSharedGeometries(): void {
    // ── Shared Garnish & Ice Primitives ──
    this.g('cherry', () => new THREE.SphereGeometry(0.040, 14, 12));
    this.g('straw_full', () => new THREE.CylinderGeometry(0.0125, 0.0125, 0.38, 10));
    this.g('straw_tall', () => new THREE.CylinderGeometry(0.012, 0.012, 0.43, 10));
    this.g('umb_stick', () => new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6));
    this.g('umb_cone', () => new THREE.ConeGeometry(0.088, 0.044, 10));
    this.g('ice_cube', () => buildRoundedCubeGeo(0.062, 0.062, 0.056, 0.020, 0.010));
    this.g('ice_small', () => buildRoundedCubeGeo(0.050, 0.050, 0.046, 0.016, 0.009));
    this.g('citrus_rind', () => new THREE.CylinderGeometry(0.064, 0.064, 0.018, 18));
    this.g('citrus_pulp', () => new THREE.CylinderGeometry(0.053, 0.053, 0.020, 18));
    this.g('citrus_sub', () => new THREE.CylinderGeometry(0.056, 0.056, 0.016, 16));
    this.g('citrus_sub_pulp', () => new THREE.CylinderGeometry(0.046, 0.046, 0.018, 16));
    this.g('blossom_petal', () => new THREE.SphereGeometry(0.028, 10, 10));
    this.g('berry_ball', () => new THREE.SphereGeometry(0.030, 12, 10));
    this.g('cream_puff', () => new THREE.SphereGeometry(0.034, 12, 10));
    this.g('pineapple_wedge', () => buildPineappleWedgeGeo());
    this.g('fruit_chunk', () => buildRoundedCubeGeo(0.042, 0.042, 0.036, 0.012, 0.007));
    this.g('rosemary_stem', () => new THREE.CylinderGeometry(0.0055, 0.0065, 0.24, 6));
    this.g('rosemary_needle', () => new THREE.SphereGeometry(0.014, 6, 5));
    this.g('sprinkle', () => new THREE.SphereGeometry(0.015, 8, 8));

    // ═══════════════════════════════════════════════════════════════════════
    // 1. ROSE MARTINI (红粉佳人) — Wide Crystal Champagne Coupe + Submerged Cherry
    // ═══════════════════════════════════════════════════════════════════════
    this.g('martini_glass', () => {
      // Clean outer crystal silhouette + rounded upper rim lip (zero double-wall fog!)
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.096, 0.0),
        new THREE.Vector2(0.100, 0.014),
        new THREE.Vector2(0.030, 0.034),
        new THREE.Vector2(0.024, 0.122),
        new THREE.Vector2(0.042, 0.150),
        new THREE.Vector2(0.124, 0.188),
        new THREE.Vector2(0.156, 0.252),
        new THREE.Vector2(0.158, 0.332),
        new THREE.Vector2(0.149, 0.344),
        new THREE.Vector2(0.140, 0.338),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('martini_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.162),
          new THREE.Vector2(0.044, 0.168),
          new THREE.Vector2(0.114, 0.198),
          new THREE.Vector2(0.143, 0.252),
        ],
        0.144,
        0.292,
        28,
      ),
    );
    this.g('martini_bubbles', () => buildBubbleClusterGeo(0.172, 0.290, 0.065, 0.118, 10, 101));
    this.g('martini_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_small')!, pos: [-0.032, 0.284, 0.024], rot: [0.22, 0.5, 0.18] },
      ]),
    );
    this.g('martini_garnish', () =>
      bakeAndMerge([
        // Straw extends down into the pink wine so you see it submerged through the crystal coupe!
        { geo: this.geos.get('straw_full')!, color: 0xfff8e6, pos: [-0.044, 0.295, -0.014], rot: [0.06, 0, 0.26], scale: [1, 0.72, 1] },
        // Submerged ruby cherry resting inside the crystal bowl bottom!
        { geo: this.geos.get('cherry')!, color: 0xd9083a, pos: [0.032, 0.214, 0.022], scale: [0.92, 0.92, 0.92] },
        // Rim cherry + fresh mint leaf
        { geo: this.geos.get('cherry')!, color: 0xff1c4a, pos: [0.092, 0.342, 0.024], scale: [0.94, 0.94, 0.94] },
        { geo: this.geos.get('blossom_petal')!, color: 0x42cc46, pos: [0.122, 0.364, 0.024], rot: [0.2, 0.2, -0.45], scale: [1.25, 0.42, 0.72] },
      ]),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // 2. BLUE MOJITO (海盐蔚蓝特调) — Crystal Barrel Lagoon Tumbler + 3 Floating Ice Cubes
    // ═══════════════════════════════════════════════════════════════════════
    this.g('highball_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.096, 0.0),
        new THREE.Vector2(0.122, 0.046),
        new THREE.Vector2(0.138, 0.155),
        new THREE.Vector2(0.134, 0.278),
        new THREE.Vector2(0.122, 0.348),
        new THREE.Vector2(0.114, 0.354),
        new THREE.Vector2(0.107, 0.346),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('highball_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.048),
          new THREE.Vector2(0.104, 0.056),
          new THREE.Vector2(0.124, 0.155),
          new THREE.Vector2(0.120, 0.268),
        ],
        0.116,
        0.294,
        28,
      ),
    );
    this.g('highball_bubbles', () => buildBubbleClusterGeo(0.058, 0.292, 0.088, 0.100, 12, 202));
    this.g('mojito_ice', () =>
      mergePlainParts([
        // Lower submerged cube visible deep inside the blue lagoon drink!
        { geo: this.geos.get('ice_small')!, pos: [0.028, 0.145, 0.024], rot: [0.35, 0.7, -0.25] },
        // Two waterline cubes breaking cleanly above the meniscus (icy white top + ocean-tinted submerged lower half!)
        { geo: this.geos.get('ice_cube')!, pos: [-0.032, 0.284, 0.022], rot: [0.24, 0.48, 0.22] },
        { geo: this.geos.get('ice_cube')!, pos: [0.030, 0.296, -0.024], rot: [-0.22, -0.42, -0.24] },
      ]),
    );
    this.g('mojito_garnish', () =>
      bakeAndMerge([
        // Full-length coral straw extending from bottom of glass up above the rim!
        { geo: this.geos.get('straw_full')!, color: 0xff6e98, pos: [-0.032, 0.236, -0.010], rot: [0.05, 0, 0.17] },
        // Submerged lime wheel pressed near inner wall (clearly visible through the crystal blue liquid!)
        { geo: this.geos.get('citrus_sub')!, color: 0x26b43c, pos: [0.048, 0.165, 0.046], rot: [1.15, 0.45, 0.35] },
        { geo: this.geos.get('citrus_sub_pulp')!, color: 0x90f54c, pos: [0.048, 0.165, 0.046], rot: [1.15, 0.45, 0.35] },
        // Rim lime wheel + twin mint leaves
        { geo: this.geos.get('citrus_rind')!, color: 0x2cb63e, pos: [0.106, 0.348, 0.020], rot: [Math.PI / 2, 0.18, -0.52] },
        { geo: this.geos.get('citrus_pulp')!, color: 0x86f042, pos: [0.106, 0.348, 0.020], rot: [Math.PI / 2, 0.18, -0.52] },
        { geo: this.geos.get('blossom_petal')!, color: 0x48d248, pos: [0.016, 0.312, 0.034], rot: [0.32, 0.25, 0.35], scale: [1.4, 0.42, 0.85] },
        { geo: this.geos.get('blossom_petal')!, color: 0x6ae654, pos: [-0.024, 0.316, 0.040], rot: [0.28, -0.35, -0.35], scale: [1.3, 0.42, 0.80] },
      ]),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // 3. EMERALD MOJITO (青柠薄荷莫吉托 — NEW!) — Tall Sleek Collins Glass + Submerged Mint & Lime
    // ═══════════════════════════════════════════════════════════════════════
    this.g('collins_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.094, 0.0),
        new THREE.Vector2(0.100, 0.048),
        new THREE.Vector2(0.108, 0.190),
        new THREE.Vector2(0.115, 0.368),
        new THREE.Vector2(0.108, 0.376),
        new THREE.Vector2(0.101, 0.368),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('collins_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.052),
          new THREE.Vector2(0.090, 0.058),
          new THREE.Vector2(0.097, 0.190),
          new THREE.Vector2(0.102, 0.295),
        ],
        0.104,
        0.318,
        26,
      ),
    );
    this.g('collins_bubbles', () => buildBubbleClusterGeo(0.062, 0.314, 0.075, 0.088, 14, 303));
    this.g('collins_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_small')!, pos: [-0.020, 0.135, 0.018], rot: [0.3, 0.4, 0.2] },
        { geo: this.geos.get('ice_small')!, pos: [0.022, 0.215, -0.016], rot: [-0.25, -0.5, 0.35] },
        { geo: this.geos.get('ice_cube')!, pos: [-0.014, 0.312, 0.016], rot: [0.18, 0.65, -0.22] },
      ]),
    );
    this.g('collins_garnish', () =>
      bakeAndMerge([
        // Tall crisp white straw dipping deep inside the emerald drink
        { geo: this.geos.get('straw_tall')!, color: 0xfffdf6, pos: [-0.030, 0.265, -0.012], rot: [0.04, 0, 0.14] },
        // Submerged bright lime slice & fresh mint leaves floating right inside the crystal Collins glass!
        { geo: this.geos.get('citrus_sub')!, color: 0x1ea838, pos: [0.036, 0.165, 0.034], rot: [1.28, -0.35, 0.4] },
        { geo: this.geos.get('citrus_sub_pulp')!, color: 0xa2ff4e, pos: [0.036, 0.165, 0.034], rot: [1.28, -0.35, 0.4] },
        { geo: this.geos.get('blossom_petal')!, color: 0x20a846, pos: [-0.044, 0.195, 0.042], rot: [0.85, 0.4, 0.3], scale: [1.45, 0.35, 0.88] },
        { geo: this.geos.get('blossom_petal')!, color: 0x38cc56, pos: [0.042, 0.258, 0.032], rot: [0.65, -0.5, -0.25], scale: [1.35, 0.35, 0.82] },
        // Lush fresh mint sprig crown + lime wedge on the rim
        { geo: this.geos.get('citrus_rind')!, color: 0x24a836, pos: [0.098, 0.372, 0.016], rot: [Math.PI / 2, 0.16, -0.45] },
        { geo: this.geos.get('citrus_pulp')!, color: 0x9cf848, pos: [0.098, 0.372, 0.016], rot: [Math.PI / 2, 0.16, -0.45] },
        { geo: this.geos.get('blossom_petal')!, color: 0x2ec24a, pos: [0.012, 0.348, 0.020], rot: [0.28, 0.3, 0.4], scale: [1.55, 0.44, 0.92] },
        { geo: this.geos.get('blossom_petal')!, color: 0x52dc5a, pos: [-0.022, 0.356, 0.010], rot: [0.24, -0.4, -0.35], scale: [1.45, 0.44, 0.88] },
        { geo: this.geos.get('blossom_petal')!, color: 0x74ec68, pos: [0.002, 0.374, -0.008], rot: [0.16, 0.1, 0.08], scale: [1.25, 0.42, 0.78] },
      ]),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // 4. APEROL SPRITZ (日落血橙金酒 — NEW!) — Stemmed Balloon Wine Glass + Blood-Orange Wheel & Rosemary
    // ═══════════════════════════════════════════════════════════════════════
    this.g('balloon_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.094, 0.0),
        new THREE.Vector2(0.098, 0.014),
        new THREE.Vector2(0.026, 0.032),
        new THREE.Vector2(0.022, 0.118),
        new THREE.Vector2(0.058, 0.138),
        new THREE.Vector2(0.132, 0.184),
        new THREE.Vector2(0.150, 0.254),
        new THREE.Vector2(0.136, 0.326),
        new THREE.Vector2(0.114, 0.366),
        new THREE.Vector2(0.106, 0.370),
        new THREE.Vector2(0.101, 0.362),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('balloon_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.132),
          new THREE.Vector2(0.056, 0.144),
          new THREE.Vector2(0.122, 0.186),
          new THREE.Vector2(0.138, 0.254),
        ],
        0.131,
        0.296,
        28,
      ),
    );
    this.g('balloon_bubbles', () => buildBubbleClusterGeo(0.142, 0.294, 0.072, 0.114, 12, 404));
    this.g('balloon_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [-0.036, 0.286, 0.018], rot: [0.22, 0.55, 0.26] },
        { geo: this.geos.get('ice_cube')!, pos: [0.026, 0.296, -0.026], rot: [-0.26, -0.35, -0.20] },
        { geo: this.geos.get('ice_small')!, pos: [-0.008, 0.195, 0.012], rot: [0.4, 0.2, -0.3] },
      ]),
    );
    this.g('aperol_garnish', () => {
      const parts: BakePart[] = [
        // Submerged juicy blood-orange wheel nestled inside the crystal balloon bowl!
        { geo: this.geos.get('citrus_sub')!, color: 0xff6a14, pos: [0.056, 0.222, 0.052], rot: [1.22, 0.55, 0.22], scale: [1.18, 1.0, 1.18] },
        { geo: this.geos.get('citrus_sub_pulp')!, color: 0xff3028, pos: [0.056, 0.222, 0.052], rot: [1.22, 0.55, 0.22], scale: [1.18, 1.0, 1.18] },
        // Rim blood-orange slice perched cleanly on the balloon lip
        { geo: this.geos.get('citrus_rind')!, color: 0xff7c1c, pos: [0.104, 0.358, 0.022], rot: [Math.PI / 2, 0.14, -0.48] },
        { geo: this.geos.get('citrus_pulp')!, color: 0xff3b26, pos: [0.104, 0.358, 0.022], rot: [Math.PI / 2, 0.14, -0.48] },
        // Slender aromatic green rosemary sprig leaning out of the glass!
        { geo: this.geos.get('rosemary_stem')!, color: 0x3b7a3c, pos: [-0.036, 0.325, -0.012], rot: [0.08, 0, 0.28] },
      ];
      for (let i = 0; i < 6; i++) {
        const y = 0.285 + i * 0.026;
        const x = -0.024 - i * 0.008;
        const side = i % 2 === 0 ? 1 : -1;
        parts.push({
          geo: this.geos.get('rosemary_needle')!,
          color: i % 2 === 0 ? 0x4ca64e : 0x62be58,
          pos: [x + side * 0.016, y, -0.010 + (i % 3 - 1) * 0.008],
          rot: [0.2, 0.3 * side, -0.55 * side],
          scale: [1.6, 0.45, 0.55],
        });
      }
      return bakeAndMerge(parts);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // 5. PEACH BELLINI (蜜桃海风气泡) — Plump Spherical Goblet + Mini Yellow Paper Umbrella
    // ═══════════════════════════════════════════════════════════════════════
    this.g('tulip_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.094, 0.016),
        new THREE.Vector2(0.036, 0.038),
        new THREE.Vector2(0.036, 0.076),
        new THREE.Vector2(0.118, 0.126),
        new THREE.Vector2(0.146, 0.205),
        new THREE.Vector2(0.136, 0.285),
        new THREE.Vector2(0.112, 0.342),
        new THREE.Vector2(0.104, 0.346),
        new THREE.Vector2(0.098, 0.338),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('tulip_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.088),
          new THREE.Vector2(0.104, 0.134),
          new THREE.Vector2(0.134, 0.205),
          new THREE.Vector2(0.124, 0.268),
        ],
        0.116,
        0.286,
        28,
      ),
    );
    this.g('tulip_bubbles', () => buildBubbleClusterGeo(0.098, 0.284, 0.075, 0.102, 10, 505));
    this.g('tulip_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [0.024, 0.280, 0.020], rot: [0.20, 0.45, -0.22] },
        { geo: this.geos.get('ice_small')!, pos: [-0.032, 0.205, 0.028], rot: [-0.28, 0.6, 0.18] },
      ]),
    );
    this.g('bellini_garnish', () =>
      bakeAndMerge([
        // Submerged juicy honey-peach chunks inside the amber liquid
        { geo: this.geos.get('fruit_chunk')!, color: 0xff9248, pos: [0.038, 0.155, 0.036], rot: [0.3, 0.6, 0.2] },
        { geo: this.geos.get('fruit_chunk')!, color: 0xffaa5c, pos: [-0.032, 0.142, -0.024], rot: [-0.2, 0.4, 0.5] },
        // Light delicate sea-foam micro puffs on one side (leaving crystal liquid surface clearly visible!)
        { geo: this.geos.get('cream_puff')!, color: 0xfffaf0, pos: [-0.044, 0.296, -0.014], scale: [1.0, 0.72, 1.0] },
        { geo: this.geos.get('cream_puff')!, color: 0xfffaf0, pos: [-0.016, 0.298, -0.036], scale: [0.78, 0.65, 0.78] },
        // Adorable mini butter-yellow paper cocktail umbrella + peach slice
        { geo: this.geos.get('umb_stick')!, color: 0xdfb27c, pos: [-0.026, 0.335, -0.010], rot: [0.12, 0, 0.26] },
        { geo: this.geos.get('umb_cone')!, color: 0xffe03c, pos: [-0.056, 0.432, -0.022], rot: [0.12, 0, 0.26] },
        { geo: this.geos.get('citrus_pulp')!, color: 0xff823a, pos: [0.100, 0.342, 0.014], rot: [Math.PI / 2, -0.15, -0.48] },
      ]),
    );

    // ═══════════════════════════════════════════════════════════════════════
    // 6. VIOLET FIZZ (紫罗兰星光饮) — Rounded Mason Bubble Jar + Submerged Blueberries & White Daisy
    // ═══════════════════════════════════════════════════════════════════════
    this.g('coupe_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.098, 0.0),
        new THREE.Vector2(0.132, 0.048),
        new THREE.Vector2(0.144, 0.142),
        new THREE.Vector2(0.134, 0.242),
        new THREE.Vector2(0.112, 0.304),
        new THREE.Vector2(0.118, 0.324),
        new THREE.Vector2(0.109, 0.328),
        new THREE.Vector2(0.102, 0.320),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('coupe_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.048),
          new THREE.Vector2(0.108, 0.056),
          new THREE.Vector2(0.132, 0.142),
          new THREE.Vector2(0.122, 0.236),
        ],
        0.112,
        0.266,
        26,
      ),
    );
    this.g('coupe_bubbles', () => buildBubbleClusterGeo(0.056, 0.264, 0.092, 0.098, 12, 606));
    this.g('coupe_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [0.022, 0.260, 0.014], rot: [0.18, 0.6, -0.16] },
        { geo: this.geos.get('ice_small')!, pos: [-0.032, 0.168, 0.024], rot: [-0.28, -0.4, 0.24] },
      ]),
    );
    this.g('violet_garnish', () => {
      const parts: BakePart[] = [
        // Full-length lavender straw visibly extending underwater through pure crystal glass neck!
        { geo: this.geos.get('straw_full')!, color: 0xc2b0ff, pos: [0.036, 0.224, -0.014], rot: [0.04, 0, -0.17], scale: [0.95, 0.92, 0.95] },
        // Submerged indigo blueberries resting at the crystal bottom!
        { geo: this.geos.get('berry_ball')!, color: 0x3b2c92, pos: [-0.036, 0.088, 0.038], scale: [0.92, 0.92, 0.92] },
        { geo: this.geos.get('berry_ball')!, color: 0x4b3ca6, pos: [0.028, 0.084, 0.044], scale: [0.88, 0.88, 0.88] },
        // Floating blueberries & cute 5-petal island white daisy on the meniscus!
        { geo: this.geos.get('berry_ball')!, color: 0x5c4cb8, pos: [0.044, 0.278, 0.032] },
        { geo: this.geos.get('berry_ball')!, color: 0x705ec8, pos: [0.012, 0.276, 0.052], scale: [0.88, 0.88, 0.88] },
        { geo: this.geos.get('sprinkle')!, color: 0xffd24c, pos: [-0.034, 0.282, 0.018], scale: [1.35, 1.15, 1.35] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('blossom_petal')!,
          color: 0xfffaf2,
          pos: [-0.034 + Math.cos(a) * 0.030, 0.278, 0.018 + Math.sin(a) * 0.030],
          rot: [0, -a, 0],
          scale: [1.08, 0.45, 0.78],
        });
      }
      return bakeAndMerge(parts);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // 7. MANGO COLADA (海岛菠萝冰茶 — NEW!) — Curvy Hurricane Glass + Pineapple Wedge & Hibiscus
    // ═══════════════════════════════════════════════════════════════════════
    this.g('hurricane_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.094, 0.0),
        new THREE.Vector2(0.096, 0.016),
        new THREE.Vector2(0.046, 0.058),
        new THREE.Vector2(0.128, 0.145),
        new THREE.Vector2(0.134, 0.210),
        new THREE.Vector2(0.104, 0.288),
        new THREE.Vector2(0.126, 0.370),
        new THREE.Vector2(0.118, 0.376),
        new THREE.Vector2(0.111, 0.368),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('hurricane_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.068),
          new THREE.Vector2(0.056, 0.080),
          new THREE.Vector2(0.118, 0.148),
          new THREE.Vector2(0.122, 0.210),
          new THREE.Vector2(0.096, 0.286),
        ],
        0.102,
        0.312,
        28,
      ),
    );
    this.g('hurricane_bubbles', () => buildBubbleClusterGeo(0.082, 0.310, 0.086, 0.088, 12, 707));
    this.g('hurricane_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [-0.022, 0.304, 0.018], rot: [0.22, 0.42, 0.26] },
        { geo: this.geos.get('ice_small')!, pos: [0.028, 0.205, -0.020], rot: [-0.25, -0.55, 0.22] },
      ]),
    );
    this.g('hurricane_garnish', () => {
      const parts: BakePart[] = [
        // Sky-blue straw dipping all the way down into the golden hurricane glass!
        { geo: this.geos.get('straw_tall')!, color: 0x56d8ff, pos: [-0.032, 0.260, -0.012], rot: [0.05, 0, 0.16] },
        // Submerged golden pineapple chunks + lemon slice visible through the golden iced tea!
        { geo: this.geos.get('fruit_chunk')!, color: 0xffd22c, pos: [0.044, 0.162, 0.038], rot: [0.35, 0.5, -0.2] },
        { geo: this.geos.get('fruit_chunk')!, color: 0xffe252, pos: [-0.040, 0.185, 0.034], rot: [-0.2, 0.8, 0.4] },
        // Iconic fresh golden pineapple triangle wedge perched on the flared rim!
        { geo: this.geos.get('pineapple_wedge')!, color: 0xffd832, pos: [0.108, 0.378, 0.018], rot: [0.18, 0.32, -0.42] },
        // Cheerful coral-pink tropical flower on opposite rim
        { geo: this.geos.get('sprinkle')!, color: 0xffe048, pos: [-0.068, 0.366, 0.042], scale: [1.3, 1.1, 1.3] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('blossom_petal')!,
          color: 0xff628c,
          pos: [-0.068 + Math.cos(a) * 0.028, 0.362, 0.042 + Math.sin(a) * 0.028],
          rot: [0.25, -a, 0.15],
          scale: [1.05, 0.44, 0.80],
        });
      }
      return bakeAndMerge(parts);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // 8. SAKURA CHAMPAGNE (白桃气泡香槟 — NEW!) — Tall Slender Champagne Flute + Twin Pearl Streams
    // ═══════════════════════════════════════════════════════════════════════
    this.g('flute_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.092, 0.014),
        new THREE.Vector2(0.024, 0.032),
        new THREE.Vector2(0.020, 0.132),
        new THREE.Vector2(0.054, 0.162),
        new THREE.Vector2(0.086, 0.232),
        new THREE.Vector2(0.088, 0.330),
        new THREE.Vector2(0.082, 0.396),
        new THREE.Vector2(0.076, 0.402),
        new THREE.Vector2(0.071, 0.394),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('flute_liquid', () =>
      buildCrystalLiquidGeo(
        [
          new THREE.Vector2(0.001, 0.146),
          new THREE.Vector2(0.046, 0.168),
          new THREE.Vector2(0.077, 0.232),
          new THREE.Vector2(0.079, 0.312),
        ],
        0.078,
        0.336,
        26,
      ),
    );
    // Twin graceful champagne pearl bubble streams rising from the bottom of the pure crystal flute!
    this.g('flute_bubbles', () => buildBubbleClusterGeo(0.158, 0.332, 0.042, 0.062, 16, 808, true));
    this.g('flute_garnish', () => {
      const parts: BakePart[] = [
        // Single ruby raspberry resting visibly at the crystal bottom of the sparkling garnet-rosé champagne!
        { geo: this.geos.get('berry_ball')!, color: 0xb8042c, pos: [0.006, 0.178, 0.008], scale: [1.08, 1.12, 1.08] },
        // Delicate floating pink sakura petal on the meniscus + cute sakura bloom tucked on the pure crystal lip!
        { geo: this.geos.get('blossom_petal')!, color: 0xffc6d8, pos: [-0.018, 0.338, 0.016], rot: [0.1, 0.5, 0.08], scale: [1.02, 0.32, 0.78] },
        { geo: this.geos.get('sprinkle')!, color: 0xffe066, pos: [0.068, 0.398, 0.024], scale: [1.15, 1.0, 1.15] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('blossom_petal')!,
          color: 0xffbfd4,
          pos: [0.068 + Math.cos(a) * 0.025, 0.394, 0.024 + Math.sin(a) * 0.025],
          rot: [0.25, -a, -0.35],
          scale: [0.95, 0.38, 0.72],
        });
      }
      return bakeAndMerge(parts);
    });

    // ═══════════════════════════════════════════════════════════════════════
    // 9–12. CLASSIC ISLAND DESSERTS (Berry Cake, Caramel Pudding, Matcha Mousse, Choco Cupcake)
    // ═══════════════════════════════════════════════════════════════════════
    this.g('cake_sponge_lo', () => buildChibiCakeWedgeGeo(0.245, 0.265, 0.056, 0.014));
    this.g('cake_filling', () => buildChibiCakeWedgeGeo(0.248, 0.268, 0.038, 0.012));
    this.g('cake_sponge_hi', () => buildChibiCakeWedgeGeo(0.242, 0.262, 0.054, 0.014));
    this.g('cake_frosting', () => buildChibiCakeWedgeGeo(0.256, 0.276, 0.046, 0.018));
    this.g('cake_rosette', () => buildPipedSwirlGeo(2.0, 0.052, 0.068, 0.024, 30));
    this.g('strawberry', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.048, 0.010),
        new THREE.Vector2(0.064, 0.038),
        new THREE.Vector2(0.054, 0.074),
        new THREE.Vector2(0.028, 0.100),
        new THREE.Vector2(0.001, 0.108),
      ];
      return new THREE.LatheGeometry(pts, 18);
    });
    this.g('calyx', () => new THREE.SphereGeometry(0.034, 8, 6));

    this.g('pudding_saucer', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.118, 0.0),
        new THREE.Vector2(0.154, 0.028),
        new THREE.Vector2(0.148, 0.038),
        new THREE.Vector2(0.112, 0.018),
        new THREE.Vector2(0.001, 0.018),
      ];
      return applyVerticalAo(new THREE.LatheGeometry(pts, 26), 0, 0.038, 0.86, 1.0);
    });
    this.g('pudding_custard', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.018),
        new THREE.Vector2(0.130, 0.022),
        new THREE.Vector2(0.132, 0.072),
        new THREE.Vector2(0.114, 0.148),
        new THREE.Vector2(0.092, 0.194),
        new THREE.Vector2(0.058, 0.214),
        new THREE.Vector2(0.001, 0.218),
      ];
      return applyVerticalAo(new THREE.LatheGeometry(pts, 26), 0.018, 0.218, 0.86, 1.0);
    });
    this.g('pudding_caramel', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.224),
        new THREE.Vector2(0.068, 0.220),
        new THREE.Vector2(0.102, 0.194),
        new THREE.Vector2(0.118, 0.144),
        new THREE.Vector2(0.112, 0.132),
        new THREE.Vector2(0.102, 0.172),
        new THREE.Vector2(0.080, 0.208),
        new THREE.Vector2(0.001, 0.210),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('caramel_drip', () => new THREE.SphereGeometry(0.020, 10, 10));

    this.g('matcha_layer', () => buildRoundCakeLayerGeo(0.128, 0.048, 0.012));
    this.g('matcha_cream', () => buildRoundCakeLayerGeo(0.125, 0.034, 0.010));
    this.g('matcha_top', () => buildRoundCakeLayerGeo(0.132, 0.044, 0.018));

    this.g('cupcake_liner', () => {
      const geo = new THREE.CylinderGeometry(0.130, 0.098, 0.138, 22, 1, false);
      geo.translate(0, 0.069, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.04) {
          const ang = Math.atan2(z, x);
          const pleat = 1 + Math.sin(ang * 11) * 0.048;
          pos.setX(i, x * pleat);
          pos.setZ(i, z * pleat);
        }
      }
      geo.computeVertexNormals();
      return applyVerticalAo(geo, 0, 0.138, 0.84, 1.0);
    });
    this.g('cupcake_dome', () => {
      const geo = new THREE.SphereGeometry(0.130, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
      geo.scale(1, 0.68, 1);
      geo.translate(0, 0.124, 0);
      return applyVerticalAo(geo, 0.12, 0.21, 0.86, 1.0);
    });
    this.g('cupcake_swirl', () => buildPipedSwirlGeo(2.5, 0.094, 0.155, 0.044, 46));
    this.g('wafer_roll', () => new THREE.CylinderGeometry(0.017, 0.017, 0.145, 10));

    this.g('berry_cake_matte', () => {
      const parts: BakePart[] = [
        { geo: this.geos.get('cake_sponge_lo')!, color: 0xf7be52, ao: [-0.01, 0.07, 0.88, 1.0], pos: [0, 0.012, 0] },
        { geo: this.geos.get('cake_filling')!, color: 0xff709c, pos: [0, 0.072, 0] },
        { geo: this.geos.get('cake_sponge_hi')!, color: 0xf7be52, ao: [-0.01, 0.07, 0.88, 1.0], pos: [0, 0.114, 0] },
        { geo: this.geos.get('cake_frosting')!, color: 0xffffff, ao: [-0.01, 0.06, 0.92, 1.0], pos: [0, 0.170, 0] },
        { geo: this.geos.get('cake_rosette')!, color: 0xffffff, ao: [0, 0.068, 0.90, 1.0], pos: [0, 0.214, -0.045] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('calyx')!,
          color: 0x42c444,
          pos: [Math.cos(a) * 0.026, 0.264, -0.038 + Math.sin(a) * 0.026],
          scale: [0.85, 0.35, 0.65],
        });
      }
      return bakeAndMerge(parts);
    });
    this.g('berry_cake_gloss', () =>
      bakeAndMerge([{ geo: this.geos.get('strawberry')!, color: 0xff1e46, pos: [0, 0.256, -0.038], rot: [0.14, 0, 0] }]),
    );

    this.g('pudding_matte', () =>
      bakeAndMerge([
        { geo: this.geos.get('pudding_saucer')!, color: 0xfffdf6, ao: [0, 0.038, 0.88, 1.0] },
        { geo: this.geos.get('pudding_custard')!, color: 0xf7c35e, ao: [0.018, 0.218, 0.86, 1.0] },
        { geo: this.geos.get('cake_rosette')!, color: 0xffffff, ao: [0, 0.068, 0.90, 1.0], pos: [0, 0.220, 0], scale: [0.78, 0.72, 0.78] },
        { geo: this.geos.get('blossom_petal')!, color: 0x46c648, pos: [-0.042, 0.255, 0.016], rot: [0.2, 0.4, 0.35], scale: [1.4, 0.42, 0.85] },
      ]),
    );
    this.g('pudding_gloss', () => {
      const parts: BakePart[] = [
        { geo: this.geos.get('pudding_caramel')!, color: 0x943c0a },
        { geo: this.geos.get('cherry')!, color: 0xff1e46, pos: [0.014, 0.272, 0.010], scale: [0.86, 0.86, 0.86] },
      ];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('caramel_drip')!,
          color: 0x943c0a,
          pos: [Math.cos(a) * 0.106, 0.134 - (i % 2) * 0.016, Math.sin(a) * 0.106],
          scale: [1.0, 1.38 + (i % 2) * 0.35, 1.0],
        });
      }
      return bakeAndMerge(parts);
    });

    this.g('matcha_matte', () =>
      bakeAndMerge([
        { geo: this.geos.get('matcha_layer')!, color: 0x56cc4a, ao: [0, 0.048, 0.88, 1.0], pos: [0, 0.0, 0] },
        { geo: this.geos.get('matcha_cream')!, color: 0xfffef6, ao: [0, 0.034, 0.92, 1.0], pos: [0, 0.046, 0] },
        { geo: this.geos.get('matcha_layer')!, color: 0x4ec444, ao: [0, 0.048, 0.88, 1.0], pos: [0, 0.078, 0] },
        { geo: this.geos.get('matcha_cream')!, color: 0xfffef6, ao: [0, 0.034, 0.92, 1.0], pos: [0, 0.124, 0] },
        { geo: this.geos.get('cake_rosette')!, color: 0xffffff, ao: [0, 0.068, 0.90, 1.0], pos: [0, 0.194, 0], scale: [0.82, 0.72, 0.82] },
        { geo: this.geos.get('blossom_petal')!, color: 0x3ab842, pos: [-0.036, 0.244, 0.018], rot: [0.22, 0.35, 0.42], scale: [1.45, 0.42, 0.82] },
        { geo: this.geos.get('blossom_petal')!, color: 0x62de4e, pos: [0.032, 0.246, -0.012], rot: [0.18, -0.45, -0.38], scale: [1.35, 0.42, 0.78] },
      ]),
    );
    this.g('matcha_gloss', () =>
      bakeAndMerge([
        { geo: this.geos.get('matcha_top')!, color: 0x3eb844, ao: [0, 0.044, 0.90, 1.0], pos: [0, 0.154, 0] },
        { geo: this.geos.get('sprinkle')!, color: 0xffe048, pos: [0.004, 0.256, 0.008], scale: [1.3, 1.1, 1.3] },
      ]),
    );

    this.g('cupcake_matte', () =>
      bakeAndMerge([
        { geo: this.geos.get('cupcake_liner')!, color: 0xff98ba, ao: [0, 0.138, 0.86, 1.0] },
        { geo: this.geos.get('cupcake_dome')!, color: 0x6e3a20, ao: [0.12, 0.21, 0.86, 1.0] },
        { geo: this.geos.get('cupcake_swirl')!, color: 0xff689e, ao: [0, 0.155, 0.88, 1.0], pos: [0, 0.162, 0] },
        { geo: this.geos.get('wafer_roll')!, color: 0xd49b62, pos: [0.056, 0.285, -0.018], rot: [0.15, 0.2, -0.38] },
      ]),
    );
    this.g('cupcake_gloss', () => {
      const sprinkleCols = [0xfff6dc, 0x82e4ff, 0xffe05a, 0xff78a4, 0x8ae888, 0xcab6ff];
      const parts: BakePart[] = [];
      for (let i = 0; i < 6; i++) {
        const a = i * 1.08 + 0.3;
        const rad = 0.078 - i * 0.008;
        parts.push({
          geo: this.geos.get('sprinkle')!,
          color: sprinkleCols[i],
          pos: [Math.cos(a) * rad, 0.195 + i * 0.022, Math.sin(a) * rad],
        });
      }
      return bakeAndMerge(parts);
    });
  }

  create(sku: SkuId): SkuMeshInstance {
    const root = new THREE.Group();
    root.name = `sku_${sku}`;
    const inner = new THREE.Group();
    inner.scale.setScalar(1.30);
    root.add(inner);

    switch (sku) {
      case 'rose_martini': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'martini_glass',
          liqKey: 'martini_liquid',
          bubbleKey: 'martini_bubbles',
          garnishKey: 'martini_garnish',
          iceKey: 'martini_ice',
          bottomHex: '#d41658',
          topHex: '#ff649c',
          glowHex: '#ff9ac4',
          yMin: 0.162,
          yMax: 0.300,
          liquidOpts: { clarity: 0.84, topRadius: 0.144, fizz: 0.85 },
          causticScale: 0.96,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'blue_mojito': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'highball_glass',
          liqKey: 'highball_liquid',
          bubbleKey: 'highball_bubbles',
          garnishKey: 'mojito_garnish',
          iceKey: 'mojito_ice',
          bottomHex: '#0268b8',
          topHex: '#28e6ff',
          glowHex: '#84f6ff',
          yMin: 0.048,
          yMax: 0.302,
          liquidOpts: { clarity: 0.88, topRadius: 0.116, fizz: 1.05 },
          causticScale: 1.05,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'emerald_mojito': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'collins_glass',
          liqKey: 'collins_liquid',
          bubbleKey: 'collins_bubbles',
          garnishKey: 'collins_garnish',
          iceKey: 'collins_ice',
          bottomHex: '#007d38',
          topHex: '#28ea82',
          glowHex: '#8affbc',
          yMin: 0.052,
          yMax: 0.326,
          liquidOpts: { clarity: 0.90, topRadius: 0.104, fizz: 1.25 },
          causticScale: 1.02,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'aperol_spritz': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'balloon_glass',
          liqKey: 'balloon_liquid',
          bubbleKey: 'balloon_bubbles',
          garnishKey: 'aperol_garnish',
          iceKey: 'balloon_ice',
          bottomHex: '#b20c04',
          topHex: '#ff4212',
          glowHex: '#ff8a48',
          yMin: 0.132,
          yMax: 0.304,
          liquidOpts: { clarity: 0.86, topRadius: 0.131, fizz: 1.15 },
          causticScale: 1.06,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'peach_bellini': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'tulip_glass',
          liqKey: 'tulip_liquid',
          bubbleKey: 'tulip_bubbles',
          garnishKey: 'bellini_garnish',
          iceKey: 'tulip_ice',
          bottomHex: '#d84e0c',
          topHex: '#ffa43c',
          glowHex: '#ffd484',
          yMin: 0.088,
          yMax: 0.294,
          liquidOpts: { clarity: 0.80, topRadius: 0.116, fizz: 0.95 },
          causticScale: 1.04,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'violet_fizz': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'coupe_glass',
          liqKey: 'coupe_liquid',
          bubbleKey: 'coupe_bubbles',
          garnishKey: 'violet_garnish',
          iceKey: 'coupe_ice',
          bottomHex: '#4b1ec8',
          topHex: '#b27aff',
          glowHex: '#dec4ff',
          yMin: 0.048,
          yMax: 0.274,
          liquidOpts: { clarity: 0.86, topRadius: 0.112, fizz: 1.05 },
          causticScale: 1.04,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'mango_colada': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'hurricane_glass',
          liqKey: 'hurricane_liquid',
          bubbleKey: 'hurricane_bubbles',
          garnishKey: 'hurricane_garnish',
          iceKey: 'hurricane_ice',
          bottomHex: '#c87e00',
          topHex: '#ffeb38',
          glowHex: '#fff698',
          yMin: 0.068,
          yMax: 0.320,
          liquidOpts: { clarity: 0.88, topRadius: 0.102, fizz: 1.10 },
          causticScale: 1.04,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'sakura_champagne': {
        const uniforms = this.addCocktailAssembly(inner, {
          glassKey: 'flute_glass',
          liqKey: 'flute_liquid',
          bubbleKey: 'flute_bubbles',
          garnishKey: 'flute_garnish',
          bottomHex: '#8e0628',
          topHex: '#f63468',
          glowHex: '#ff8eb0',
          yMin: 0.146,
          yMax: 0.344,
          liquidOpts: { clarity: 0.88, topRadius: 0.078, fizz: 1.45 },
          causticScale: 0.94,
          causticOpacity: 0.42,
        });
        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'berry_cake': {
        inner.rotation.y = 0.36;
        const matte = new THREE.Mesh(this.geos.get('berry_cake_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const gloss = new THREE.Mesh(this.geos.get('berry_cake_gloss')!, this.mats.glossyDessert);
        gloss.castShadow = true;
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      case 'caramel_pudding': {
        const matte = new THREE.Mesh(this.geos.get('pudding_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const gloss = new THREE.Mesh(this.geos.get('pudding_gloss')!, this.mats.glossyDessert);
        gloss.castShadow = true;
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      case 'matcha_mousse': {
        inner.rotation.y = 0.22;
        const matte = new THREE.Mesh(this.geos.get('matcha_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const gloss = new THREE.Mesh(this.geos.get('matcha_gloss')!, this.mats.glossyDessert);
        gloss.castShadow = true;
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }

      case 'choco_cupcake': {
        const matte = new THREE.Mesh(this.geos.get('cupcake_matte')!, this.mats.matteDessert);
        matte.castShadow = true;
        matte.receiveShadow = true;
        inner.add(matte);

        const gloss = new THREE.Mesh(this.geos.get('cupcake_gloss')!, this.mats.glossyDessert);
        inner.add(gloss);

        return { root, sku, isDessert: true };
      }
    }
  }
}
