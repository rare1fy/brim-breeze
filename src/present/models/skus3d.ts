// High-craft Animal Crossing Chibi 3D Cocktail & Patisserie SKU builders!
// Every single drink & dessert is sculpted plump, soft-beveled, rounded & huggable (zero sharp cones or blocky cubes!).
// Shared geometry caches keep memory tiny & performance rock-solid (≤ 95 draw calls even on full boards).

import * as THREE from 'three';
import type { SkuId } from '../../core/skus';
import {
  applyVerticalAo,
  bakeAndMerge,
  type BakePart,
  createSloshLiquidMaterial,
  type LiquidUniforms,
  mergePlainParts,
  type SalonMaterialBank,
} from '../look/materials';

export interface SkuMeshInstance {
  root: THREE.Group;
  sku: SkuId;
  /** Cocktails expose their liquid uniforms so drag/drop tilts & ripples the drink in 3D */
  liquidUniforms?: LiquidUniforms;
  /** Desserts get playful Q-bounce squash & stretch physics */
  isDessert: boolean;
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
    const taper = Math.max(0.32, 1 - t * 0.62); // chubby soft rounded tip instead of sharp spike!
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
  const tipR = 0.036; // soft rounded front nose instead of sharp triangle point!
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

/** Builds a plump rounded pillow cushion (used for smooth rounded ice cubes!). */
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
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return applyVerticalAo(geo, -bevel, h + bevel, 0.88, 1.0);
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

export class SkuModelFactory {
  private readonly mats: SalonMaterialBank;
  private readonly geos = new Map<string, THREE.BufferGeometry>();

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;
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
    // ── 1. Rose Martini -> Plump Chibi Rounded Champagne Coupe Bowl! (zero sharp V-cone!) ──
    this.g('martini_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.095, 0.0),
        new THREE.Vector2(0.100, 0.014),
        new THREE.Vector2(0.032, 0.034),
        new THREE.Vector2(0.026, 0.118),
        new THREE.Vector2(0.044, 0.145),
        new THREE.Vector2(0.122, 0.182),
        new THREE.Vector2(0.154, 0.246),
        new THREE.Vector2(0.156, 0.312),
        new THREE.Vector2(0.145, 0.334),
        new THREE.Vector2(0.134, 0.332),
        new THREE.Vector2(0.141, 0.252),
        new THREE.Vector2(0.108, 0.194),
        new THREE.Vector2(0.036, 0.162),
        new THREE.Vector2(0.001, 0.158),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('martini_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.162),
        new THREE.Vector2(0.104, 0.196),
        new THREE.Vector2(0.136, 0.252),
        new THREE.Vector2(0.138, 0.304),
        new THREE.Vector2(0.001, 0.304),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('martini_rim', () => new THREE.TorusGeometry(0.142, 0.012, 10, 28));
    this.g('cherry', () => new THREE.SphereGeometry(0.044, 16, 14));
    this.g('straw_chibi', () => new THREE.CylinderGeometry(0.014, 0.014, 0.39, 10));
    this.g('umb_stick', () => new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6));
    this.g('umb_cone', () => new THREE.ConeGeometry(0.088, 0.045, 10));

    // ── 2. Blue Mojito -> Chubby Rounded Barrel-Bellied Lagoon Soda Tumbler! ──
    this.g('highball_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.094, 0.0),
        new THREE.Vector2(0.122, 0.048),
        new THREE.Vector2(0.136, 0.155),
        new THREE.Vector2(0.132, 0.275),
        new THREE.Vector2(0.118, 0.342),
        new THREE.Vector2(0.106, 0.344),
        new THREE.Vector2(0.120, 0.270),
        new THREE.Vector2(0.122, 0.152),
        new THREE.Vector2(0.104, 0.056),
        new THREE.Vector2(0.001, 0.046),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('highball_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.050),
        new THREE.Vector2(0.100, 0.058),
        new THREE.Vector2(0.118, 0.152),
        new THREE.Vector2(0.116, 0.268),
        new THREE.Vector2(0.108, 0.305),
        new THREE.Vector2(0.001, 0.305),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('ice_cube', () => buildRoundedCubeGeo(0.064, 0.064, 0.056, 0.020, 0.010));
    this.g('lime_wheel', () => new THREE.CylinderGeometry(0.066, 0.066, 0.022, 18));
    this.g('lime_pulp', () => new THREE.CylinderGeometry(0.054, 0.054, 0.024, 18));

    // ── 3. Peach Bellini -> Plump Spherical Bubble Smoothie Goblet (matches NB3 ACNH pink-peach glass!) ──
    this.g('tulip_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.094, 0.016),
        new THREE.Vector2(0.036, 0.038),
        new THREE.Vector2(0.036, 0.078),
        new THREE.Vector2(0.118, 0.128),
        new THREE.Vector2(0.146, 0.205),
        new THREE.Vector2(0.136, 0.285),
        new THREE.Vector2(0.110, 0.335),
        new THREE.Vector2(0.100, 0.336),
        new THREE.Vector2(0.124, 0.282),
        new THREE.Vector2(0.134, 0.205),
        new THREE.Vector2(0.106, 0.134),
        new THREE.Vector2(0.034, 0.092),
        new THREE.Vector2(0.001, 0.088),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('tulip_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.092),
        new THREE.Vector2(0.102, 0.136),
        new THREE.Vector2(0.130, 0.205),
        new THREE.Vector2(0.118, 0.284),
        new THREE.Vector2(0.104, 0.304),
        new THREE.Vector2(0.001, 0.304),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    this.g('cream_puff', () => new THREE.SphereGeometry(0.052, 14, 12));

    // ── 4. Violet Fizz -> Smooth 26-Segment Plump Blueberry Milk-Jar Bubble Cup! (zero sharp 10-gon!) ──
    this.g('coupe_glass', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.098, 0.0),
        new THREE.Vector2(0.132, 0.048),
        new THREE.Vector2(0.144, 0.142),
        new THREE.Vector2(0.134, 0.242),
        new THREE.Vector2(0.112, 0.296),
        new THREE.Vector2(0.118, 0.312),
        new THREE.Vector2(0.104, 0.314),
        new THREE.Vector2(0.120, 0.240),
        new THREE.Vector2(0.130, 0.142),
        new THREE.Vector2(0.112, 0.054),
        new THREE.Vector2(0.001, 0.044),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('coupe_liquid', () => {
      const pts = [
        new THREE.Vector2(0.001, 0.048),
        new THREE.Vector2(0.108, 0.056),
        new THREE.Vector2(0.126, 0.142),
        new THREE.Vector2(0.118, 0.236),
        new THREE.Vector2(0.106, 0.272),
        new THREE.Vector2(0.001, 0.272),
      ];
      return new THREE.LatheGeometry(pts, 26);
    });
    this.g('coupe_rim', () => new THREE.TorusGeometry(0.111, 0.011, 10, 26));
    this.g('blossom_petal', () => new THREE.SphereGeometry(0.028, 10, 10));
    this.g('berry_ball', () => new THREE.SphereGeometry(0.032, 12, 10));

    // ── 5. Berry Cake -> Plump Soft-Rounded Chibi Japanese Shortcake! ──
    this.g('cake_sponge_lo', () => buildChibiCakeWedgeGeo(0.245, 0.265, 0.056, 0.014));
    this.g('cake_filling', () => buildChibiCakeWedgeGeo(0.248, 0.268, 0.038, 0.012));
    this.g('cake_sponge_hi', () => buildChibiCakeWedgeGeo(0.242, 0.262, 0.054, 0.014));
    this.g('cake_frosting', () => buildChibiCakeWedgeGeo(0.256, 0.276, 0.046, 0.018));
    this.g('cake_rosette', () => buildPipedSwirlGeo(2.0, 0.052, 0.068, 0.024, 30));
    this.g('strawberry', () => {
      // Extra-plump chubby heart-shaped Japanese strawberry!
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

    // ── 6. Caramel Pudding -> Extra-Chubby Rounded Wobbly Custard Pudding on Cute Saucer! ──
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

    // ── 7. Matcha Mousse -> PLUMP ROUND CHIBI LAYERED MATCHA ENTREMET DRUM! (replaces boxy green cube!) ──
    this.g('matcha_layer', () => buildRoundCakeLayerGeo(0.128, 0.048, 0.012));
    this.g('matcha_cream', () => buildRoundCakeLayerGeo(0.125, 0.034, 0.010));
    this.g('matcha_top', () => buildRoundCakeLayerGeo(0.132, 0.044, 0.018));
    this.g('choco_curl', () => new THREE.TorusGeometry(0.034, 0.009, 8, 16, Math.PI * 1.45));

    // ── 8. Choco-Swirl Cupcake -> Extra-Chubby Scalloped Cup + Fat Squishy Berry Swirl! ──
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
    this.g('sprinkle', () => new THREE.SphereGeometry(0.015, 8, 8));

    // ── Pre-baked merged SKU sub-meshes (ultra-low draw calls, super plump cute details!) ──
    // 1. Rose Martini (plump cream-pink frosted rim, pastel coral straw, plump cherry!)
    this.g('martini_garnish', () =>
      bakeAndMerge([
        { geo: this.geos.get('martini_rim')!, color: 0xffc4da, pos: [0, 0.332, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: this.geos.get('straw_chibi')!, color: 0xfff6e0, pos: [-0.048, 0.27, -0.02], rot: [0.06, 0, 0.24] },
        { geo: this.geos.get('cherry')!, color: 0xff1e4a, pos: [0.072, 0.328, 0.024] },
        { geo: this.geos.get('blossom_petal')!, color: 0x48cc44, pos: [0.106, 0.354, 0.024], rot: [0.2, 0.2, -0.45], scale: [1.3, 0.42, 0.72] },
      ]),
    );

    // 2. Blue Mojito (pillowy rounded ice + pastel pink straw + plump lime wheel + twin mint leaves!)
    this.g('mojito_ice', () =>
      mergePlainParts([
        { geo: this.geos.get('ice_cube')!, pos: [-0.028, 0.22, 0.018], rot: [0.24, 0.5, 0.20] },
        { geo: this.geos.get('ice_cube')!, pos: [0.030, 0.255, -0.022], rot: [-0.20, -0.4, -0.26] },
      ]),
    );
    this.g('mojito_garnish', () =>
      bakeAndMerge([
        { geo: this.geos.get('straw_chibi')!, color: 0xff6e98, pos: [-0.038, 0.25, -0.012], rot: [0, 0, 0.18] },
        { geo: this.geos.get('lime_wheel')!, color: 0x30b83e, pos: [0.108, 0.340, 0.022], rot: [Math.PI / 2, 0.18, -0.52] },
        { geo: this.geos.get('lime_pulp')!, color: 0x86f042, pos: [0.108, 0.340, 0.022], rot: [Math.PI / 2, 0.18, -0.52] },
        { geo: this.geos.get('blossom_petal')!, color: 0x4ad048, pos: [0.018, 0.322, 0.035], rot: [0.35, 0.25, 0.35], scale: [1.45, 0.42, 0.85] },
        { geo: this.geos.get('blossom_petal')!, color: 0x6ce454, pos: [-0.025, 0.324, 0.042], rot: [0.3, -0.35, -0.35], scale: [1.35, 0.42, 0.80] },
      ]),
    );

    // 3. Peach Bellini (fluffy cream puffs + adorable mini butter-yellow paper cocktail umbrella + peach slice!)
    this.g('bellini_garnish', () =>
      bakeAndMerge([
        { geo: this.geos.get('cream_puff')!, color: 0xfff8ec, pos: [-0.022, 0.315, 0.018], scale: [1.15, 0.85, 1.15] },
        { geo: this.geos.get('cream_puff')!, color: 0xfff8ec, pos: [0.032, 0.312, -0.012], scale: [0.95, 0.78, 0.95] },
        { geo: this.geos.get('umb_stick')!, color: 0xdfb27c, pos: [-0.026, 0.335, -0.01], rot: [0.12, 0, 0.26] },
        { geo: this.geos.get('umb_cone')!, color: 0xffe03c, pos: [-0.056, 0.432, -0.022], rot: [0.12, 0, 0.26] },
        { geo: this.geos.get('lime_pulp')!, color: 0xff823a, pos: [0.102, 0.338, 0.014], rot: [Math.PI / 2, -0.15, -0.48] },
      ]),
    );

    // 4. Violet Fizz (smooth jar rim + pastel straw + cute white island daisy + 2 plump blueberries!)
    this.g('coupe_ice', () =>
      mergePlainParts([{ geo: this.geos.get('ice_cube')!, pos: [0.015, 0.19, 0.012], rot: [0.18, 0.6, -0.16] }]),
    );
    this.g('violet_garnish', () => {
      const parts: BakePart[] = [
        { geo: this.geos.get('coupe_rim')!, color: 0xeadcf8, pos: [0, 0.312, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: this.geos.get('straw_chibi')!, color: 0xb9a8f8, pos: [0.042, 0.24, -0.018], rot: [0, 0, -0.18], scale: [0.95, 0.88, 0.95] },
        { geo: this.geos.get('berry_ball')!, color: 0x5c4cb8, pos: [0.042, 0.285, 0.032] },
        { geo: this.geos.get('berry_ball')!, color: 0x705ec8, pos: [0.008, 0.282, 0.052], scale: [0.88, 0.88, 0.88] },
        { geo: this.geos.get('sprinkle')!, color: 0xffd24c, pos: [-0.032, 0.286, 0.018], scale: [1.35, 1.15, 1.35] },
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push({
          geo: this.geos.get('blossom_petal')!,
          color: 0xfffaf2,
          pos: [-0.032 + Math.cos(a) * 0.032, 0.282, 0.018 + Math.sin(a) * 0.032],
          rot: [0, -a, 0],
          scale: [1.1, 0.45, 0.78],
        });
      }
      return bakeAndMerge(parts);
    });

    // 5. Berry Cake Slice (golden butter sponge + juicy berry pink cream + crisp snow-white frosting + ruby glossy strawberry!)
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

    // 6. Caramel Pudding (luminous sunny egg-yolk custard + glossy rich mahogany caramel + bright ruby cherry!)
    this.g('pudding_matte', () =>
      bakeAndMerge([
        { geo: this.geos.get('pudding_saucer')!, color: 0xfffdf6, ao: [0, 0.038, 0.88, 1.0] },
        { geo: this.geos.get('pudding_custard')!, color: 0xffd23a, ao: [0.018, 0.218, 0.86, 1.0] },
        { geo: this.geos.get('cake_rosette')!, color: 0xffffff, ao: [0, 0.068, 0.90, 1.0], pos: [0, 0.220, 0], scale: [0.78, 0.72, 0.78] },
        { geo: this.geos.get('blossom_petal')!, color: 0x46c648, pos: [-0.042, 0.255, 0.016], rot: [0.2, 0.4, 0.35], scale: [1.4, 0.42, 0.85] },
      ]),
    );
    this.g('pudding_gloss', () => {
      const parts: BakePart[] = [
        { geo: this.geos.get('pudding_caramel')!, color: 0x943c0a },
        { geo: this.geos.get('cherry')!, color: 0xff1e46, pos: [0.014, 0.272, 0.010], scale: [0.82, 0.82, 0.82] },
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

    // 7. Matcha Mousse (vibrant fresh Uji matcha drum + snow-white cream layers + glossy matcha glaze!)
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

    // 8. Choco-Swirl Cupcake (cheerful strawberry-pink pleated cup + rich cocoa dome + vibrant berry-rose swirl!)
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
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#df2464', '#ff669e', '#ffd8ec', 0.162, 0.304);
        const liq = new THREE.Mesh(this.geos.get('martini_liquid')!, liqMat);
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('martini_glass')!, this.mats.glass);
        glass.castShadow = true;
        glass.renderOrder = 2;
        inner.add(glass);

        const garnish = new THREE.Mesh(this.geos.get('martini_garnish')!, this.mats.garnishMat);
        garnish.castShadow = true;
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'blue_mojito': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#0696c4', '#3ae4f5', '#c8fcff', 0.050, 0.305);
        const liq = new THREE.Mesh(this.geos.get('highball_liquid')!, liqMat);
        liq.renderOrder = 1;
        inner.add(liq);

        const ice = new THREE.Mesh(this.geos.get('mojito_ice')!, this.mats.ice);
        ice.renderOrder = 1;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('highball_glass')!, this.mats.glass);
        glass.castShadow = true;
        glass.renderOrder = 2;
        inner.add(glass);

        const garnish = new THREE.Mesh(this.geos.get('mojito_garnish')!, this.mats.garnishMat);
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'peach_bellini': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#f05a2c', '#ffa666', '#ffe4be', 0.092, 0.304);
        const liq = new THREE.Mesh(this.geos.get('tulip_liquid')!, liqMat);
        liq.renderOrder = 1;
        inner.add(liq);

        const glass = new THREE.Mesh(this.geos.get('tulip_glass')!, this.mats.glass);
        glass.castShadow = true;
        glass.renderOrder = 2;
        inner.add(glass);

        const garnish = new THREE.Mesh(this.geos.get('bellini_garnish')!, this.mats.garnishMat);
        inner.add(garnish);

        return { root, sku, liquidUniforms: uniforms, isDessert: false };
      }

      case 'violet_fizz': {
        const { mat: liqMat, uniforms } = createSloshLiquidMaterial('#6234d4', '#a874ff', '#e4d4ff', 0.048, 0.272);
        const liq = new THREE.Mesh(this.geos.get('coupe_liquid')!, liqMat);
        liq.renderOrder = 1;
        inner.add(liq);

        const ice = new THREE.Mesh(this.geos.get('coupe_ice')!, this.mats.ice);
        ice.renderOrder = 1;
        inner.add(ice);

        const glass = new THREE.Mesh(this.geos.get('coupe_glass')!, this.mats.glass);
        glass.castShadow = true;
        glass.renderOrder = 2;
        inner.add(glass);

        const garnish = new THREE.Mesh(this.geos.get('violet_garnish')!, this.mats.garnishMat);
        inner.add(garnish);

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
