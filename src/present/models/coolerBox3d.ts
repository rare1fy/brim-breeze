// 《满杯海风》 (Brim & Breeze) High-Craft Articulated 3D Beach Ice Cooler & 6-Pack Takeaway Hamper
// Designed specifically for smooth multi-part animation (拆件):
//   - Tapered rounded retro teal cooler shell with HOLLOW insulated ice interior & sand-birch base plinth
//   - TRUE rear-hinged domed cream enamel lid (`lidPivot`) + underside liner + rear hinge knuckles
//   - Articulated front clasp buckle (`frontLatch`) that flips up before the lid swings open
//   - Articulated U-draped 3D braided hemp front carry handle (`frontHandle`) with pendulum bounce
//   - Interior sparkling translucent ice cubes (`interiorIce`) that jump & sparkle when the lid flings open
//   - 3 INDEPENDENTLY ANIMATABLE true 3D twisted-strand braided hemp rope layers (with sculpted reef knot,
//     twin cross straps with birch cleats, and coral-terracotta medallion waist lashing) that physically
//     snap, whip outward, and fly apart layer-by-layer!
//   - Plus a matching articulated rear-hinged 6-Pack Patisserie Takeaway Hamper (`createSculptedPackBox`).

import * as THREE from 'three';
import {
  bakeAndMerge,
  type BakePart,
  type SalonMaterialBank,
} from '../look/materials';
import {
  buildSculptedLeafletGeo,
  getHempRopeTextures,
  makeAcnhMat,
  mergeSculptedGeos,
  placeSculptedGeo,
} from './acnhSculpt';

export interface CoolerRopeLayerRig {
  root: THREE.Group;
  closedGroup: THREE.Group;
  splitGroup: THREE.Group;
  leftPart: THREE.Group;
  rightPart: THREE.Group;
  centerPart?: THREE.Group;
}

export interface GiftBox3D {
  root: THREE.Group;
  body: THREE.Group;
  lidPivot: THREE.Group;
  lid: THREE.Group;
  frontLatch: THREE.Group;
  frontHandle: THREE.Group;
  interiorIce: THREE.Group;
  ropeLayers: CoolerRopeLayerRig[];
  ribbonLayers: THREE.Group[];
  setLayers(layers: number): void;
  /** Resets all animated sub-parts (lid, latch, handle, ropes, ice) to crisp resting state. */
  resetAnimPose(): void;
  /** Animates breaking & flinging away `layerIndex` (0, 1, or 2) smoothly over t in [0, 1]. */
  animateUnwrapLayer(layerIndex: number, t: number): void;
  /** Choreographs final unlock: rope whip -> front clasp flip -> rear-hinged lid swing open -> ice burst -> pop vanish! */
  animateOpen(t: number): void;
  /** Subtle living ambient micro-sway on the dangling braided front carry handle. */
  updateIdle(clock: number, phaseOffset: number): void;
}

export interface PackBox3D {
  root: THREE.Group;
  lidPivot: THREE.Group;
  lid: THREE.Group;
  frontHandle: THREE.Group;
  /** Swings the rear-hinged lid cleanly shut over t in [0, 1] with a crisp elastic latch bounce! */
  setLidCloseProgress(t: number): void;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. CONTINUOUS 3D SCULPTING PRIMITIVES (Braided 3-Strand Rope & Rounded Loft)
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Generates a TRUE 3D twisted 3-strand braided rope BufferGeometry swept smoothly along any 3D curve
 * using parallel-transport frames (zero Frenet flip kinks!) with continuous helical UVs & optional rounded end-caps.
 */
function buildBraidedRopeGeo(
  points: THREE.Vector3[],
  radius: number,
  tubularSegs: number,
  radialSegs = 12,
  twists = 7,
  closed = false,
  capEnds = !closed,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.45);
  const ringCount = tubularSegs + 1;
  const tangents: THREE.Vector3[] = [];
  const centers: THREE.Vector3[] = [];
  for (let i = 0; i < ringCount; i++) {
    const u = i / tubularSegs;
    centers.push(curve.getPointAt(u));
    tangents.push(curve.getTangentAt(u).normalize());
  }

  // Parallel-transport twist-free normal/binormal frame
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  const ref = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const n0 = new THREE.Vector3().crossVectors(tangents[0], ref).normalize();
  normals.push(n0);
  binormals.push(new THREE.Vector3().crossVectors(tangents[0], n0).normalize());

  const qRot = new THREE.Quaternion();
  for (let i = 1; i < ringCount; i++) {
    qRot.setFromUnitVectors(tangents[i - 1], tangents[i]);
    const ni = normals[i - 1].clone().applyQuaternion(qRot).normalize();
    normals.push(ni);
    binormals.push(new THREE.Vector3().crossVectors(tangents[i], ni).normalize());
  }

  // If closed, distribute any residual frame twist evenly around the loop so seam is 100% invisible!
  if (closed) {
    let angle = Math.acos(THREE.MathUtils.clamp(normals[0].dot(normals[ringCount - 1]), -1, 1));
    if (tangents[0].dot(new THREE.Vector3().crossVectors(normals[0], normals[ringCount - 1])) > 0) {
      angle = -angle;
    }
    for (let i = 1; i < ringCount; i++) {
      const a = (angle * i) / tubularSegs;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nOld = normals[i];
      const bOld = binormals[i];
      normals[i] = nOld.clone().multiplyScalar(c).addScaledVector(bOld, s).normalize();
      binormals[i] = new THREE.Vector3().crossVectors(tangents[i], normals[i]).normalize();
    }
  }

  const cols = radialSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const u = i / tubularSegs;
    const ctr = centers[i];
    const n = normals[i];
    const b = binormals[i];
    // Gently taper very tips when capping open ends
    let endScale = 1.0;
    if (capEnds && !closed) {
      if (i === 0 || i === ringCount - 1) endScale = 0.28;
      else if (i === 1 || i === ringCount - 2) endScale = 0.88;
    }

    for (let j = 0; j < cols; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      // 3-strand physical helical braid profile!
      const braid = 1.0 + 0.16 * Math.cos(3 * theta + u * twists * Math.PI * 2);
      const rr = radius * braid * endScale;
      const cs = Math.cos(theta) * rr;
      const sn = Math.sin(theta) * rr;
      pos.push(
        ctr.x + n.x * cs + b.x * sn,
        ctr.y + n.y * cs + b.y * sn,
        ctr.z + n.z * cs + b.z * sn,
      );
      uv.push(u * twists * 0.9, v * 1.5);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }

  // Close open rope tips cleanly
  if (capEnds && !closed) {
    const startTip = pos.length / 3;
    const p0 = centers[0].clone().addScaledVector(tangents[0], -radius * 0.45);
    pos.push(p0.x, p0.y, p0.z);
    uv.push(0, 0.5);
    for (let j = 0; j < radialSegs; j++) {
      idx.push(startTip, j + 1, j);
    }
    const endTip = pos.length / 3;
    const pLast = centers[ringCount - 1].clone().addScaledVector(tangents[ringCount - 1], radius * 0.45);
    pos.push(pLast.x, pLast.y, pLast.z);
    uv.push(twists * 0.9, 0.5);
    const base = tubularSegs * cols;
    for (let j = 0; j < radialSegs; j++) {
      idx.push(endTip, base + j, base + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Evaluates a smooth rounded-rectangle contour point at parameter t in [0, 1) (CCW in XZ). */
function roundedRectPoint(halfW: number, halfD: number, cornerR: number, t: number): [number, number] {
  const r = Math.min(cornerR, halfW * 0.92, halfD * 0.92);
  const iw = halfW - r;
  const id = halfD - r;
  const ang = t * Math.PI * 2;
  // Super-ellipse / rounded-rect smooth mapping using 4 quarter arcs + 4 straight segments
  const segLenX = Math.max(0.001, iw * 2);
  const segLenZ = Math.max(0.001, id * 2);
  const arcLen = Math.PI * 0.5 * r;
  const perim = 2 * segLenX + 2 * segLenZ + 4 * arcLen;
  let d = (((t % 1) + 1) % 1) * perim;

  // Start at front-right corner arc center (+iw, +id) going CCW: +Z -> -X -> -Z -> +X
  if (d < arcLen) {
    const a = (d / arcLen) * (Math.PI * 0.5); // 0 (+X) -> pi/2 (+Z)
    return [iw + Math.cos(a) * r, id + Math.sin(a) * r];
  }
  d -= arcLen;
  if (d < segLenX) {
    return [iw - d, halfD];
  }
  d -= segLenX;
  if (d < arcLen) {
    const a = Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    return [-iw + Math.cos(a) * r, id + Math.sin(a) * r];
  }
  d -= arcLen;
  if (d < segLenZ) {
    return [-halfW, id - d];
  }
  d -= segLenZ;
  if (d < arcLen) {
    const a = Math.PI + (d / arcLen) * (Math.PI * 0.5);
    return [-iw + Math.cos(a) * r, -id + Math.sin(a) * r];
  }
  d -= arcLen;
  if (d < segLenX) {
    return [-iw + d, -halfD];
  }
  d -= segLenX;
  if (d < arcLen) {
    const a = Math.PI * 1.5 + (d / arcLen) * (Math.PI * 0.5);
    return [iw + Math.cos(a) * r, -id + Math.sin(a) * r];
  }
  d -= arcLen;
  return [halfW, -id + Math.min(segLenZ, d + 0 * ang)];
}

interface LoftRing {
  y: number;
  hw: number;
  hd: number;
  r: number;
}

/** Builds a watertight, smoothly beveled lofted rounded-rect shell (supports hollow rims, taper, ribs & domed lids!). */
function buildLoftedRoundedShell(
  rings: LoftRing[],
  perimeterSegs = 48,
  capBottom = false,
  capTop = false,
): THREE.BufferGeometry {
  const cols = perimeterSegs + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const v = ri / Math.max(1, rings.length - 1);
    for (let si = 0; si <= perimeterSegs; si++) {
      const u = si / perimeterSegs;
      const [x, z] = roundedRectPoint(ring.hw, ring.hd, ring.r, u);
      pos.push(x, ring.y, z);
      uv.push(u * 2, v);
    }
  }

  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < perimeterSegs; si++) {
      const a = ri * cols + si;
      const b = (ri + 1) * cols + si;
      const c = (ri + 1) * cols + (si + 1);
      const d = ri * cols + (si + 1);
      // Outward winding for CW-from-+Y ring contour ascending in +Y: (b - a) x (d - a) points outward!
      idx.push(a, b, d, b, c, d);
    }
  }

  if (capBottom) {
    const ctrIdx = pos.length / 3;
    pos.push(0, rings[0].y, 0);
    uv.push(0.5, 0.5);
    for (let si = 0; si < perimeterSegs; si++) {
      idx.push(ctrIdx, si, si + 1);
    }
  }
  if (capTop) {
    const lastBase = (rings.length - 1) * cols;
    const ctrIdx = pos.length / 3;
    pos.push(0, rings[rings.length - 1].y, 0);
    uv.push(0.5, 0.5);
    for (let si = 0; si < perimeterSegs; si++) {
      idx.push(ctrIdx, lastBase + si + 1, lastBase + si);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted 3D bevel-chamfered ice cube for the cooler's hollow interior! */
function buildSculptedIceCubeGeo(size = 0.14): THREE.BufferGeometry {
  const h = size * 0.5;
  const r = size * 0.24;
  return buildLoftedRoundedShell(
    [
      { y: -h, hw: h * 0.62, hd: h * 0.62, r: r * 0.6 },
      { y: -h * 0.82, hw: h * 0.94, hd: h * 0.94, r },
      { y: -h * 0.35, hw: h, hd: h, r },
      { y: h * 0.35, hw: h, hd: h, r },
      { y: h * 0.82, hw: h * 0.92, hd: h * 0.92, r },
      { y: h, hw: h * 0.58, hd: h * 0.58, r: r * 0.6 },
    ],
    20,
    true,
    true,
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. SHARED COOLER & PACK-BOX GEOMETRY BANK (Built ONCE, reused for every box!)
// ══════════════════════════════════════════════════════════════════════════════

const COOLER_W = 0.98;
const COOLER_D = 0.76;
const COOLER_BODY_H = 0.275;
const COOLER_LID_H = 0.128;

export class CoolerModelBank {
  private readonly mats: SalonMaterialBank;

  // Cooler articulated part geometries
  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly lidGeo: THREE.BufferGeometry;
  private readonly latchGeo: THREE.BufferGeometry;
  private readonly handleRopeGeo: THREE.BufferGeometry;
  private readonly handleClipsGeo: THREE.BufferGeometry;
  private readonly iceBedGeo: THREE.BufferGeometry;
  private readonly iceCubeGeo: THREE.BufferGeometry;
  private readonly iceLeafGeo: THREE.BufferGeometry;

  // 3 articulated rope layer part geometries (split for unwrap physics + merged static closed batches for resting DC savings!)
  private readonly layer0LeftGeo: THREE.BufferGeometry;
  private readonly layer0RightGeo: THREE.BufferGeometry;
  private readonly layer0KnotGeo: THREE.BufferGeometry;
  private readonly layer0ClosedGeo: THREE.BufferGeometry;
  private readonly layer1LeftGeo: THREE.BufferGeometry;
  private readonly layer1RightGeo: THREE.BufferGeometry;
  private readonly layer1RopeClosedGeo: THREE.BufferGeometry;
  private readonly layer1CleatsGeo: THREE.BufferGeometry;
  private readonly layer1CleatsClosedGeo: THREE.BufferGeometry;
  private readonly layer2WaistLeftGeo: THREE.BufferGeometry;
  private readonly layer2WaistRightGeo: THREE.BufferGeometry;
  private readonly layer2RopeClosedGeo: THREE.BufferGeometry;
  private readonly layer2SealGeo: THREE.BufferGeometry;

  // Pack-box articulated part geometries
  private readonly packBodyGeo: THREE.BufferGeometry;
  private readonly packBandGeo: THREE.BufferGeometry;
  private readonly packLidGeo: THREE.BufferGeometry;
  private readonly packHandleGeo: THREE.BufferGeometry;

  // Tactile ACNH braided hemp rope materials (cream primary, golden-tan secondary, warm-honey waist)
  private readonly ropeCreamMat: THREE.MeshStandardMaterial;
  private readonly ropeTanMat: THREE.MeshStandardMaterial;
  private readonly ropeHoneyMat: THREE.MeshStandardMaterial;
  private readonly packMintLeafMat: THREE.MeshStandardMaterial;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;

    const ropeTex = getHempRopeTextures();
    this.ropeCreamMat = makeAcnhMat(
      {
        map: ropeTex.map,
        normalMap: ropeTex.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        color: 0xfbf0d8,
        roughness: 0.82,
      },
      0.07,
      0.06,
    );
    this.ropeTanMat = makeAcnhMat(
      {
        map: ropeTex.map,
        normalMap: ropeTex.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        color: 0xeac998,
        roughness: 0.84,
      },
      0.07,
      0.06,
    );
    this.ropeHoneyMat = makeAcnhMat(
      {
        map: ropeTex.map,
        normalMap: ropeTex.normalMap,
        normalScale: new THREE.Vector2(0.92, 0.92),
        color: 0xdab078,
        roughness: 0.86,
      },
      0.06,
      0.06,
    );
    this.packMintLeafMat = makeAcnhMat({ color: 0x56c678, roughness: 0.56 }, 0.08, 0.06);

    const hw = COOLER_W * 0.5;
    const hd = COOLER_D * 0.5;
    const bh = COOLER_BODY_H;
    const cr = 0.135;

    // ── A. HOLLOW SCULPTED RETRO TEAL COOLER BODY + WARM SAND-BIRCH BASE PLINTH ──
    // Continuous outer-to-inner lofted shell: rises up outer teal wall, rolls softly over rim,
    // and drops down INSIDE to form a real hollow insulated cavity!
    const outerTub = buildLoftedRoundedShell(
      [
        { y: 0.056, hw: hw * 0.945, hd: hd * 0.945, r: cr * 0.92 },
        { y: 0.072, hw: hw * 0.968, hd: hd * 0.968, r: cr * 0.96 },
        { y: 0.138, hw: hw * 0.985, hd: hd * 0.985, r: cr * 0.98 },
        // Subtle tactile horizontal retro cooler contour rib
        { y: 0.154, hw: hw * 1.004, hd: hd * 1.004, r: cr },
        { y: 0.172, hw: hw * 0.992, hd: hd * 0.992, r: cr },
        { y: bh - 0.022, hw: hw * 1.002, hd: hd * 1.002, r: cr },
        // Soft rolled upper lip
        { y: bh, hw: hw * 0.978, hd: hd * 0.978, r: cr * 0.95 },
        { y: bh - 0.012, hw: hw * 0.875, hd: hd * 0.855, r: cr * 0.82 },
      ],
      32,
      false,
      false,
    );

    // Glacial cream-mint insulated inner liner cavity (visible when the hinged lid swings open!)
    // Descending rings automatically wind inward into the cavity, and capTop on the bottom ring faces +Y upward!
    const innerCavity = buildLoftedRoundedShell(
      [
        { y: bh - 0.010, hw: hw * 0.878, hd: hd * 0.858, r: cr * 0.82 },
        { y: bh - 0.035, hw: hw * 0.855, hd: hd * 0.832, r: cr * 0.78 },
        { y: 0.088, hw: hw * 0.820, hd: hd * 0.790, r: cr * 0.72 },
      ],
      24,
      false,
      true,
    );

    // Warm toasted sand-birch wooden base plinth (matching U06 concept art!)
    const birchBase = buildLoftedRoundedShell(
      [
        { y: 0.008, hw: hw * 0.915, hd: hd * 0.915, r: cr * 0.88 },
        { y: 0.024, hw: hw * 0.962, hd: hd * 0.962, r: cr * 0.94 },
        { y: 0.062, hw: hw * 0.968, hd: hd * 0.968, r: cr * 0.96 },
        { y: 0.072, hw: hw * 0.945, hd: hd * 0.945, r: cr * 0.92 },
      ],
      28,
      true,
      false,
    );

    // 4 plump corner rubber feet, 2 side recessed carry grips, 2 rear hinge knuckles, 2 front handle eyelets!
    const footGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.022, 12);
    const sideGripBase = new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10);
    sideGripBase.rotateX(Math.PI / 2);
    const sideStud = new THREE.CylinderGeometry(0.024, 0.026, 0.036, 10);
    sideStud.rotateZ(Math.PI / 2);
    const rearHingeBarrel = new THREE.CylinderGeometry(0.024, 0.024, 0.14, 12);
    rearHingeBarrel.rotateZ(Math.PI / 2);
    const eyeletRing = new THREE.TorusGeometry(0.032, 0.012, 8, 16);
    const eyeletPlate = new THREE.CylinderGeometry(0.042, 0.046, 0.022, 14);
    eyeletPlate.rotateX(Math.PI / 2);
    const frontEmblem = new THREE.CylinderGeometry(0.068, 0.072, 0.016, 18);
    frontEmblem.rotateX(Math.PI / 2);
    const emblemDot = new THREE.SphereGeometry(0.026, 10, 8);

    const bodyParts: BakePart[] = [
      { geo: outerTub, color: 0x35c6b6, ao: [0.05, bh, 0.84, 1.0] },
      { geo: innerCavity, color: 0xdcf7f5, ao: [0.08, bh, 0.86, 1.0] },
      { geo: birchBase, color: 0xedd0a0, ao: [0.0, 0.072, 0.84, 1.0] },
      // Front subtle sunlit coral-cream beach badge
      { geo: frontEmblem, color: 0xfff5e2, pos: [0, 0.185, hd + 0.004] },
      { geo: emblemDot, color: 0xf8bc4c, pos: [0, 0.188, hd + 0.010], scale: [1.1, 1.1, 0.4] },
    ];
    for (const [fx, fz] of [[-hw * 0.72, -hd * 0.68], [hw * 0.72, -hd * 0.68], [-hw * 0.72, hd * 0.68], [hw * 0.72, hd * 0.68]]) {
      bodyParts.push({ geo: footGeo, color: 0x9c7654, pos: [fx, 0.011, fz] });
    }
    for (const sx of [-1, 1]) {
      bodyParts.push({ geo: sideGripBase, color: 0xf7e3c4, pos: [sx * (hw + 0.022), 0.195, 0] });
      bodyParts.push({ geo: sideStud, color: 0x1e837b, pos: [sx * (hw + 0.006), 0.195, -0.095] });
      bodyParts.push({ geo: sideStud, color: 0x1e837b, pos: [sx * (hw + 0.006), 0.195, 0.095] });
      // Twin rear hinge barrels at z = -hd
      bodyParts.push({ geo: rearHingeBarrel, color: 0xf3dfc0, pos: [sx * 0.24, bh - 0.006, -hd - 0.008] });
      // Twin front brass-cream eyelet brackets for the curved braided front handle!
      bodyParts.push({ geo: eyeletPlate, color: 0xfff4df, pos: [sx * 0.21, 0.175, hd + 0.006] });
      bodyParts.push({ geo: eyeletRing, color: 0xd9a85a, pos: [sx * 0.21, 0.175, hd + 0.022] });
    }

    this.bodyGeo = bakeAndMerge(bodyParts);
    outerTub.dispose();
    innerCavity.dispose();
    birchBase.dispose();
    footGeo.dispose();
    sideGripBase.dispose();
    sideStud.dispose();
    rearHingeBarrel.dispose();
    eyeletRing.dispose();
    eyeletPlate.dispose();
    frontEmblem.dispose();
    emblemDot.dispose();

    // ── B. PILLOWY CREAM-IVORY DOMED HINGED LID (Positioned relative to REAR HINGE PIVOT at z = -hd!) ──
    const lh = COOLER_LID_H;
    const lidShell = buildLoftedRoundedShell(
      [
        { y: -0.004, hw: hw * 1.032, hd: hd * 1.032, r: cr * 1.03 },
        { y: 0.018, hw: hw * 1.045, hd: hd * 1.045, r: cr * 1.05 },
        { y: 0.068, hw: hw * 1.035, hd: hd * 1.035, r: cr * 1.04 },
        { y: lh - 0.024, hw: hw * 0.985, hd: hd * 0.985, r: cr * 0.96 },
        { y: lh, hw: hw * 0.905, hd: hd * 0.895, r: cr * 0.85 },
        // Soft sculpted top recessed cooler tray deck (just like U06_gameplay_tool_combo!)
        { y: lh - 0.010, hw: hw * 0.825, hd: hd * 0.795, r: cr * 0.72 },
      ],
      32,
      true,
      true,
    );
    // Mint-teal rubber seal gasket tucked neatly around the underside of the lid lip
    const lidGasket = buildLoftedRoundedShell(
      [
        { y: -0.014, hw: hw * 1.015, hd: hd * 1.015, r: cr * 1.01 },
        { y: 0.004, hw: hw * 1.028, hd: hd * 1.028, r: cr * 1.02 },
      ],
      28,
      false,
      false,
    );
    // Subtle molded lid top grip ribs & recessed inner cap for when lid swings open
    const topDeckPanel = buildLoftedRoundedShell(
      [
        { y: lh - 0.012, hw: hw * 0.79, hd: hd * 0.76, r: cr * 0.68 },
        { y: lh - 0.004, hw: hw * 0.76, hd: hd * 0.73, r: cr * 0.64 },
      ],
      24,
      false,
      true,
    );
    const ribBar = new THREE.CylinderGeometry(0.010, 0.010, hw * 1.15, 6);
    ribBar.rotateZ(Math.PI / 2);
    const lidHingeTab = new THREE.CylinderGeometry(0.022, 0.022, 0.08, 8);
    lidHingeTab.rotateZ(Math.PI / 2);
    // Molded insulated pale-aqua inner lid liner visible when the hinged lid swings open!
    const lidInnerLiner = buildLoftedRoundedShell(
      [
        { y: -0.016, hw: hw * 0.84, hd: hd * 0.82, r: cr * 0.78 },
        { y: -0.004, hw: hw * 0.88, hd: hd * 0.86, r: cr * 0.82 },
      ],
      24,
      true,
      false,
    );

    const lidParts: BakePart[] = [
      { geo: lidShell, color: 0xfff6e5, ao: [-0.01, lh, 0.90, 1.0], pos: [0, 0, hd] },
      { geo: lidInnerLiner, color: 0xdff6f2, pos: [0, 0, hd] },
      { geo: topDeckPanel, color: 0xf6e6cb, pos: [0, 0, hd] },
      { geo: lidGasket, color: 0x269d92, pos: [0, 0, hd] },
      { geo: ribBar, color: 0xebd7b6, pos: [0, lh - 0.003, hd - 0.14] },
      { geo: ribBar, color: 0xebd7b6, pos: [0, lh - 0.003, hd + 0.14] },
      // Rear hinge knuckles seated directly on z = 0 (the pivot axis!)
      { geo: lidHingeTab, color: 0xe3c390, pos: [-0.24, 0.004, 0] },
      { geo: lidHingeTab, color: 0xe3c390, pos: [0.24, 0.004, 0] },
    ];
    this.lidGeo = bakeAndMerge(lidParts);
    lidShell.dispose();
    lidInnerLiner.dispose();
    lidGasket.dispose();
    topDeckPanel.dispose();
    ribBar.dispose();
    lidHingeTab.dispose();

    // ── C. ARTICULATED FRONT FLIP-UP SNAP LATCH BUCKLE (Hinged at top front rim!) ──
    const latchPlate = buildLoftedRoundedShell(
      [
        { y: -0.072, hw: 0.078, hd: 0.024, r: 0.018 },
        { y: -0.012, hw: 0.084, hd: 0.028, r: 0.020 },
        { y: 0.022, hw: 0.076, hd: 0.024, r: 0.018 },
      ],
      20,
      true,
      true,
    );
    const latchPin = new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10);
    latchPin.rotateZ(Math.PI / 2);
    const latchLip = new THREE.CylinderGeometry(0.016, 0.016, 0.12, 10);
    latchLip.rotateZ(Math.PI / 2);
    this.latchGeo = bakeAndMerge([
      { geo: latchPlate, color: 0xfff6e4, ao: [-0.072, 0.022, 0.88, 1.0], pos: [0, 0, 0.012] },
      { geo: latchPin, color: 0xdda858, pos: [0, 0.016, 0.016] },
      { geo: latchLip, color: 0x258e85, pos: [0, -0.056, 0.026] },
    ]);
    latchPlate.dispose();
    latchPin.dispose();
    latchLip.dispose();

    // ── D. ARTICULATED U-DRAPED 3D BRAIDED HEMP FRONT CARRY HANDLE (matches U06 concept art!) ──
    // Pivoted cleanly along the two front eyelet centers (y = 0, z = 0 in handle-local space!)
    const handlePts = [
      new THREE.Vector3(-0.21, 0.0, 0.012),
      new THREE.Vector3(-0.18, -0.078, 0.044),
      new THREE.Vector3(-0.08, -0.118, 0.058),
      new THREE.Vector3(0.0, -0.126, 0.060),
      new THREE.Vector3(0.08, -0.118, 0.058),
      new THREE.Vector3(0.18, -0.078, 0.044),
      new THREE.Vector3(0.21, 0.0, 0.012),
    ];
    this.handleRopeGeo = buildBraidedRopeGeo(handlePts, 0.024, 18, 7, 6.5, false, true);
    const whipCollar = new THREE.CylinderGeometry(0.029, 0.029, 0.036, 10);
    this.handleClipsGeo = bakeAndMerge([
      { geo: whipCollar, color: 0xd99c58, pos: [-0.195, -0.032, 0.026], rot: [0.35, 0, 0.38] },
      { geo: whipCollar, color: 0xd99c58, pos: [0.195, -0.032, 0.026], rot: [0.35, 0, -0.38] },
    ]);
    whipCollar.dispose();

    // ── E. HOLLOW INTERIOR GLACIAL ICE BED & SPARKLING ICE CUBES ──
    const iceBedRaw = buildLoftedRoundedShell(
      [
        { y: 0.09, hw: hw * 0.78, hd: hd * 0.75, r: cr * 0.68 },
        { y: 0.135, hw: hw * 0.80, hd: hd * 0.77, r: cr * 0.70 },
        { y: 0.150, hw: hw * 0.72, hd: hd * 0.69, r: cr * 0.60 },
      ],
      32,
      false,
      true,
    );
    const slushMound = new THREE.SphereGeometry(0.11, 12, 8);
    this.iceBedGeo = bakeAndMerge([
      { geo: iceBedRaw, color: 0xc2eff8, ao: [0.09, 0.155, 0.86, 1.0] },
      { geo: slushMound, color: 0xdff8ff, pos: [-0.16, 0.145, -0.05], scale: [1.2, 0.36, 1.0] },
      { geo: slushMound, color: 0xd4f4fc, pos: [0.15, 0.142, 0.06], scale: [1.15, 0.34, 0.95] },
      { geo: slushMound, color: 0xe6fbff, pos: [0.02, 0.148, -0.04], scale: [1.3, 0.38, 1.1] },
    ]);
    iceBedRaw.dispose();
    slushMound.dispose();
    this.iceCubeGeo = buildSculptedIceCubeGeo(0.145);
    this.iceLeafGeo = buildSculptedLeafletGeo(0.16, 0.072, 0.035);

    // ── F. LAYER 0: SIGNATURE CREAM-HEMP TOP ROPE + PLUMP 3D SAILOR REEF KNOT (matches U04!) ──
    const ropeY = bh + lh * 0.62;
    const ropeTopY = bh + lh + 0.028;
    const rx = hw * 1.058;
    const rz = hd * 1.058;

    // Left rope half: starts from center knot, arches cleanly over the domed lid shoulder & hugs the rounded wall!
    const l0LeftPts = [
      new THREE.Vector3(-0.04, ropeTopY, 0.01),
      new THREE.Vector3(-hw * 0.56, ropeTopY + 0.002, 0.015),
      new THREE.Vector3(-hw * 0.94, ropeTopY - 0.014, 0.015),
      new THREE.Vector3(-rx, ropeY, 0.012),
      new THREE.Vector3(-rx + 0.004, bh * 0.52, 0.0),
      new THREE.Vector3(-hw * 0.88, 0.035, 0.0),
      new THREE.Vector3(-0.04, 0.028, 0.0),
    ];
    const l0RightPts = l0LeftPts.map((p) => new THREE.Vector3(-p.x, p.y, -p.z * 0.5));
    // Also add front-to-back top cinch strand split left/right for classic sailor parcel cross!
    const l0FrontArc = [
      new THREE.Vector3(0.0, ropeTopY, 0.03),
      new THREE.Vector3(0.0, ropeTopY + 0.002, hd * 0.60),
      new THREE.Vector3(0.0, ropeTopY - 0.014, hd * 0.96),
      new THREE.Vector3(0.0, ropeY, rz),
      new THREE.Vector3(0.0, bh * 0.58, rz - 0.004),
    ];
    const l0BackArc = [
      new THREE.Vector3(0.0, ropeTopY, -0.03),
      new THREE.Vector3(0.0, ropeTopY + 0.002, -hd * 0.60),
      new THREE.Vector3(0.0, ropeTopY - 0.014, -hd * 0.96),
      new THREE.Vector3(0.0, ropeY, -rz),
      new THREE.Vector3(0.0, bh * 0.58, -rz + 0.004),
    ];

    const l0LeftMain = buildBraidedRopeGeo(l0LeftPts, 0.031, 22, 7, 9, false, true);
    const l0LeftFront = buildBraidedRopeGeo(l0FrontArc, 0.027, 14, 7, 5, false, true);
    this.layer0LeftGeo = mergeSculptedGeos([l0LeftMain, l0LeftFront]);
    l0LeftMain.dispose();
    l0LeftFront.dispose();

    const l0RightMain = buildBraidedRopeGeo(l0RightPts, 0.031, 22, 7, 9, false, true);
    const l0RightBack = buildBraidedRopeGeo(l0BackArc, 0.027, 14, 7, 5, false, true);
    this.layer0RightGeo = mergeSculptedGeos([l0RightMain, l0RightBack]);
    l0RightMain.dispose();
    l0RightBack.dispose();

    // Sculpted plump 3D Sailor Reef Knot (interlocked bights + center cinch + 2 cheeky curled tassel tails!)
    const knotLoopL = buildBraidedRopeGeo(
      [
        new THREE.Vector3(-0.01, ropeTopY + 0.016, 0.028),
        new THREE.Vector3(-0.088, ropeTopY + 0.046, 0.056),
        new THREE.Vector3(-0.132, ropeTopY + 0.022, 0.0),
        new THREE.Vector3(-0.088, ropeTopY + 0.044, -0.054),
        new THREE.Vector3(-0.01, ropeTopY + 0.018, -0.024),
      ],
      0.027,
      16,
      7,
      5.5,
      true,
      false,
    );
    const knotLoopR = buildBraidedRopeGeo(
      [
        new THREE.Vector3(0.01, ropeTopY + 0.018, -0.024),
        new THREE.Vector3(0.088, ropeTopY + 0.046, -0.054),
        new THREE.Vector3(0.132, ropeTopY + 0.022, 0.0),
        new THREE.Vector3(0.088, ropeTopY + 0.044, 0.056),
        new THREE.Vector3(0.01, ropeTopY + 0.016, 0.028),
      ],
      0.027,
      16,
      7,
      5.5,
      true,
      false,
    );
    const knotCinch = buildBraidedRopeGeo(
      [
        new THREE.Vector3(0.0, ropeTopY + 0.048, -0.048),
        new THREE.Vector3(0.032, ropeTopY + 0.056, 0.0),
        new THREE.Vector3(0.0, ropeTopY + 0.048, 0.048),
        new THREE.Vector3(-0.032, ropeTopY + 0.056, 0.0),
      ],
      0.026,
      12,
      7,
      3.5,
      true,
      false,
    );
    const knotTailL = buildBraidedRopeGeo(
      [
        new THREE.Vector3(-0.03, ropeTopY + 0.026, 0.03),
        new THREE.Vector3(-0.085, ropeTopY + 0.016, 0.105),
        new THREE.Vector3(-0.135, ropeTopY + 0.008, 0.155),
      ],
      0.021,
      8,
      6,
      3.0,
      false,
      true,
    );
    const knotTailR = buildBraidedRopeGeo(
      [
        new THREE.Vector3(0.03, ropeTopY + 0.026, 0.03),
        new THREE.Vector3(0.092, ropeTopY + 0.016, 0.102),
        new THREE.Vector3(0.142, ropeTopY + 0.008, 0.145),
      ],
      0.021,
      8,
      6,
      3.0,
      false,
      true,
    );
    this.layer0KnotGeo = mergeSculptedGeos([knotLoopL, knotLoopR, knotCinch, knotTailL, knotTailR]);
    this.layer0ClosedGeo = mergeSculptedGeos([this.layer0LeftGeo, this.layer0RightGeo, this.layer0KnotGeo]);
    knotLoopL.dispose();
    knotLoopR.dispose();
    knotCinch.dispose();
    knotTailL.dispose();
    knotTailR.dispose();

    // ── G. LAYER 1: TWIN GOLDEN-TAN CROSS BRAIDED STRAPS + CARVED BIRCH TOGGLE CLEATS ──
    const makeCrossStrap = (xOff: number) =>
      buildBraidedRopeGeo(
        [
          new THREE.Vector3(xOff, ropeTopY + 0.008, 0.0),
          new THREE.Vector3(xOff, ropeTopY + 0.005, hd * 0.62),
          new THREE.Vector3(xOff, ropeTopY - 0.010, hd * 0.97),
          new THREE.Vector3(xOff, ropeY, rz + 0.012),
          new THREE.Vector3(xOff, bh * 0.45, rz + 0.004),
          new THREE.Vector3(xOff, 0.032, hd * 0.78),
          new THREE.Vector3(xOff, 0.024, 0.0),
          new THREE.Vector3(xOff, 0.032, -hd * 0.78),
          new THREE.Vector3(xOff, bh * 0.45, -rz - 0.004),
          new THREE.Vector3(xOff, ropeY, -rz - 0.012),
          new THREE.Vector3(xOff, ropeTopY - 0.010, -hd * 0.97),
          new THREE.Vector3(xOff, ropeTopY + 0.005, -hd * 0.62),
        ],
        0.029,
        34,
        7,
        12,
        true,
        false,
      );
    this.layer1LeftGeo = makeCrossStrap(-0.27);
    this.layer1RightGeo = makeCrossStrap(0.27);
    this.layer1RopeClosedGeo = mergeSculptedGeos([this.layer1LeftGeo, this.layer1RightGeo]);

    const cleatGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.125, 8);
    cleatGeo.rotateZ(Math.PI / 2);
    const cleatCap = new THREE.SphereGeometry(0.024, 7, 6);
    this.layer1CleatsGeo = bakeAndMerge([
      { geo: cleatGeo, color: 0xf0cfa0, pos: [0, ropeTopY + 0.028, 0] },
      { geo: cleatCap, color: 0xe6bc84, pos: [-0.062, ropeTopY + 0.028, 0] },
      { geo: cleatCap, color: 0xe6bc84, pos: [0.062, ropeTopY + 0.028, 0] },
    ]);
    const clL = placeSculptedGeo(this.layer1CleatsGeo, [-0.27, 0, 0]);
    const clR = placeSculptedGeo(this.layer1CleatsGeo, [0.27, 0, 0]);
    this.layer1CleatsClosedGeo = mergeSculptedGeos([clL, clR]);
    clL.dispose();
    clR.dispose();
    cleatGeo.dispose();
    cleatCap.dispose();

    // ── H. LAYER 2: HEAVY WAIST BRAIDED LASHING + CORAL-TERRACOTTA NAUTICAL SEAL MEDALLION ──
    const waistY = bh * 0.58;
    const wPtsLeft: THREE.Vector3[] = [];
    const wPtsRight: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      // Left semicircle: front center (+Z, t=0.25) -> left (-X, t=0.5) -> back center (-Z, t=0.75)
      const t = 0.24 + (i / 14) * 0.52;
      const [px, pz] = roundedRectPoint(hw * 1.032, hd * 1.032, cr * 1.03, t);
      wPtsLeft.push(new THREE.Vector3(px, waistY + Math.sin(i * 0.5) * 0.008, pz));
    }
    for (let i = 0; i <= 14; i++) {
      // Right semicircle: back center (-Z, t=0.75) -> right (+X, t=1.0) -> front center (+Z, t=1.25)
      const t = 0.74 + (i / 14) * 0.52;
      const [px, pz] = roundedRectPoint(hw * 1.032, hd * 1.032, cr * 1.03, t);
      wPtsRight.push(new THREE.Vector3(px, waistY - Math.sin(i * 0.5) * 0.008, pz));
    }
    this.layer2WaistLeftGeo = buildBraidedRopeGeo(wPtsLeft, 0.032, 20, 7, 9, false, true);
    this.layer2WaistRightGeo = buildBraidedRopeGeo(wPtsRight, 0.032, 20, 7, 9, false, true);
    this.layer2RopeClosedGeo = mergeSculptedGeos([this.layer2WaistLeftGeo, this.layer2WaistRightGeo]);

    const sealBase = new THREE.CylinderGeometry(0.105, 0.116, 0.034, 18);
    const sealRim = new THREE.TorusGeometry(0.098, 0.015, 8, 20);
    sealRim.rotateX(Math.PI / 2);
    const sealStarArm = new THREE.SphereGeometry(0.022, 8, 8);
    const sealParts: BakePart[] = [
      { geo: sealBase, color: 0xeb785c, ao: [-0.017, 0.017, 0.84, 1.0], pos: [0, ropeTopY + 0.072, 0] },
      { geo: sealRim, color: 0xffe29c, pos: [0, ropeTopY + 0.088, 0] },
      { geo: sealStarArm, color: 0xfff6dc, pos: [0, ropeTopY + 0.094, 0], scale: [1.1, 0.5, 1.1] },
    ];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      sealParts.push({
        geo: sealStarArm,
        color: 0xfff6dc,
        pos: [Math.cos(a) * 0.038, ropeTopY + 0.092, Math.sin(a) * 0.038],
        rot: [0, -a, 0],
        scale: [1.6, 0.45, 0.72],
      });
    }
    this.layer2SealGeo = bakeAndMerge(sealParts);
    sealBase.dispose();
    sealRim.dispose();
    sealStarArm.dispose();

    // ── I. UPGRADED 6-PACK SEASIDE PATISSERIE TAKEAWAY HAMPER (Articulated Rear-Hinged Lid!) ──
    const phw = 0.47;
    const phd = 0.37;
    const pbh = 0.27;
    const pcr = 0.11;
    const pBodyShell = buildLoftedRoundedShell(
      [
        { y: 0.012, hw: phw * 0.90, hd: phd * 0.90, r: pcr * 0.85 },
        { y: 0.045, hw: phw * 0.95, hd: phd * 0.95, r: pcr * 0.92 },
        { y: pbh - 0.018, hw: phw, hd: phd, r: pcr },
        { y: pbh, hw: phw * 0.96, hd: phd * 0.96, r: pcr * 0.92 },
        { y: pbh - 0.012, hw: phw * 0.88, hd: phd * 0.86, r: pcr * 0.82 },
      ],
      40,
      true,
      false,
    );
    const pHinge = new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10);
    pHinge.rotateZ(Math.PI / 2);
    this.packBodyGeo = bakeAndMerge([
      { geo: pBodyShell, color: 0xf8e9cf, ao: [0.01, pbh, 0.84, 1.0] },
      { geo: pHinge, color: 0xdab078, pos: [-0.20, pbh - 0.005, -phd] },
      { geo: pHinge, color: 0xdab078, pos: [0.20, pbh - 0.005, -phd] },
    ]);
    pBodyShell.dispose();
    pHinge.dispose();

    this.packBandGeo = buildLoftedRoundedShell(
      [
        { y: 0.105, hw: phw * 1.005, hd: phd * 1.005, r: pcr * 1.01 },
        { y: 0.185, hw: phw * 1.012, hd: phd * 1.012, r: pcr * 1.02 },
      ],
      40,
      false,
      false,
    );

    // Rear-hinged domed teal pack hamper lid + birch coaster medallion (positioned relative to rear hinge z = -phd!)
    const pLidShell = buildLoftedRoundedShell(
      [
        { y: -0.006, hw: phw * 1.03, hd: phd * 1.03, r: pcr * 1.03 },
        { y: 0.022, hw: phw * 1.04, hd: phd * 1.04, r: pcr * 1.04 },
        { y: 0.082, hw: phw * 0.98, hd: phd * 0.98, r: pcr * 0.95 },
        { y: 0.105, hw: phw * 0.88, hd: phd * 0.86, r: pcr * 0.82 },
      ],
      40,
      true,
      true,
    );
    const pMedallion = new THREE.CylinderGeometry(0.145, 0.155, 0.028, 18);
    const pBerry = new THREE.SphereGeometry(0.032, 10, 8);
    this.packLidGeo = bakeAndMerge([
      { geo: pLidShell, color: 0x35b3a6, ao: [0, 0.105, 0.88, 1.0], pos: [0, 0, phd] },
      { geo: pMedallion, color: 0xfff3db, pos: [0, 0.112, phd] },
      { geo: pBerry, color: 0xff6b82, pos: [0.025, 0.136, phd + 0.015] },
    ]);
    pLidShell.dispose();
    pMedallion.dispose();
    pBerry.dispose();

    const pHandlePts = [
      new THREE.Vector3(-0.18, 0.0, 0.008),
      new THREE.Vector3(-0.14, -0.068, 0.038),
      new THREE.Vector3(0.0, -0.095, 0.048),
      new THREE.Vector3(0.14, -0.068, 0.038),
      new THREE.Vector3(0.18, 0.0, 0.008),
    ];
    this.packHandleGeo = buildBraidedRopeGeo(pHandlePts, 0.018, 22, 8, 5, false, true);
  }

  /** Builds a fully articulated 3D Beach Ice Cooler ready for multi-part unwrap, latch-flip & hinge-open animations! */
  createCoolerBox(initialLayers: number): GiftBox3D {
    const root = new THREE.Group();
    const bh = COOLER_BODY_H;
    const hd = COOLER_D * 0.5;

    // 1. Hollow sculpted teal cooler body + sand-birch plinth
    const body = new THREE.Group();
    const bodyMesh = new THREE.Mesh(this.bodyGeo, this.mats.matteDessert);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    body.add(bodyMesh);
    root.add(body);

    // 2. Interior sparkling ice bed & 7 individually articulated translucent ice cubes (revealed on lid open!)
    const interiorIce = new THREE.Group();
    interiorIce.visible = false;
    const iceBedMesh = new THREE.Mesh(this.iceBedGeo, this.mats.matteDessert);
    interiorIce.add(iceBedMesh);
    const iceCubes: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; popDir: THREE.Vector3 }> = [];
    const cubeSpecs: Array<[number, number, number, number, number]> = [
      [-0.24, 0.20, -0.10, 0.25, 0.4],
      [-0.08, 0.22, -0.14, -0.30, 0.7],
      [0.14, 0.21, -0.12, 0.40, -0.2],
      [0.26, 0.20, 0.05, -0.22, 0.5],
      [-0.20, 0.21, 0.12, 0.35, -0.6],
      [0.02, 0.24, 0.04, -0.15, 0.3],
      [0.18, 0.22, 0.13, 0.28, 0.8],
    ];
    for (const [cx, cy, cz, rx, ry] of cubeSpecs) {
      const m = new THREE.Mesh(this.iceCubeGeo, this.mats.ice);
      m.position.set(cx, cy, cz);
      m.rotation.set(rx, ry, rx * 0.5);
      interiorIce.add(m);
      iceCubes.push({
        mesh: m,
        basePos: new THREE.Vector3(cx, cy, cz),
        popDir: new THREE.Vector3(cx * 1.15, 0.42 + Math.abs(cx) * 0.4, cz * 1.15),
      });
    }
    const mintL = new THREE.Mesh(this.iceLeafGeo, this.packMintLeafMat);
    mintL.position.set(-0.04, 0.25, -0.02);
    mintL.rotation.set(0.35, 0.4, 0.5);
    const mintR = new THREE.Mesh(this.iceLeafGeo, this.packMintLeafMat);
    mintR.position.set(0.06, 0.25, 0.02);
    mintR.rotation.set(-0.25, -0.6, -0.45);
    interiorIce.add(mintL, mintR);
    body.add(interiorIce);

    // 3. TRUE REAR-HINGED DOMED CREAM ENAMEL LID (pivots cleanly at back rim z = -hd!)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, bh + 0.002, -hd);
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(this.lidGeo, this.mats.matteDessert);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    lid.add(lidMesh);
    lidPivot.add(lid);
    root.add(lidPivot);

    // 4. ARTICULATED FRONT FLIP-UP CLASP LATCH (pivoted at front upper rim — flush on body so no extra shadow pass needed!)
    const frontLatch = new THREE.Group();
    frontLatch.position.set(0, bh + 0.012, hd + 0.012);
    const latchMesh = new THREE.Mesh(this.latchGeo, this.mats.matteDessert);
    frontLatch.add(latchMesh);
    root.add(frontLatch);

    // 5. ARTICULATED U-DRAPED 3D BRAIDED FRONT CARRY HANDLE (pivoted at front eyelets!)
    const frontHandle = new THREE.Group();
    frontHandle.position.set(0, 0.175, hd + 0.010);
    const hRope = new THREE.Mesh(this.handleRopeGeo, this.ropeCreamMat);
    const hClips = new THREE.Mesh(this.handleClipsGeo, this.mats.matteDessert);
    frontHandle.add(hRope, hClips);
    root.add(frontHandle);

    // 6. THREE INDEPENDENTLY ARTICULATED 3D BRAIDED HEMP ROPE LAYERS
    // Static closed batch renders in 1-2 draw calls while intact; automatically swaps to split multi-part rig during unwrap!
    // Layer 0: Core top cream-hemp rope + sculpted sailor reef knot
    const l0Root = new THREE.Group();
    const l0Closed = new THREE.Group();
    l0Closed.add(new THREE.Mesh(this.layer0ClosedGeo, this.ropeCreamMat));
    const l0Split = new THREE.Group();
    l0Split.visible = false;
    const l0Left = new THREE.Group();
    const l0Right = new THREE.Group();
    const l0Knot = new THREE.Group();
    l0Left.add(new THREE.Mesh(this.layer0LeftGeo, this.ropeCreamMat));
    l0Right.add(new THREE.Mesh(this.layer0RightGeo, this.ropeCreamMat));
    l0Knot.add(new THREE.Mesh(this.layer0KnotGeo, this.ropeCreamMat));
    l0Split.add(l0Left, l0Right, l0Knot);
    l0Root.add(l0Closed, l0Split);
    root.add(l0Root);

    // Layer 1: Twin cross golden-tan braided ropes + birch wood toggle cleats
    const l1Root = new THREE.Group();
    const l1Closed = new THREE.Group();
    l1Closed.add(
      new THREE.Mesh(this.layer1RopeClosedGeo, this.ropeTanMat),
      new THREE.Mesh(this.layer1CleatsClosedGeo, this.mats.matteDessert),
    );
    const l1Split = new THREE.Group();
    l1Split.visible = false;
    const l1Left = new THREE.Group();
    const l1Right = new THREE.Group();
    const c1L = new THREE.Mesh(this.layer1CleatsGeo, this.mats.matteDessert);
    c1L.position.x = -0.27;
    const c1R = new THREE.Mesh(this.layer1CleatsGeo, this.mats.matteDessert);
    c1R.position.x = 0.27;
    l1Left.add(new THREE.Mesh(this.layer1LeftGeo, this.ropeTanMat), c1L);
    l1Right.add(new THREE.Mesh(this.layer1RightGeo, this.ropeTanMat), c1R);
    l1Split.add(l1Left, l1Right);
    l1Root.add(l1Closed, l1Split);
    root.add(l1Root);

    // Layer 2: Heavy waist braided cord + coral-terracotta nautical medallion seal
    const l2Root = new THREE.Group();
    const l2Closed = new THREE.Group();
    l2Closed.add(
      new THREE.Mesh(this.layer2RopeClosedGeo, this.ropeHoneyMat),
      new THREE.Mesh(this.layer2SealGeo, this.mats.matteDessert),
    );
    const l2Split = new THREE.Group();
    l2Split.visible = false;
    const l2Left = new THREE.Group();
    const l2Right = new THREE.Group();
    const l2Seal = new THREE.Group();
    l2Left.add(new THREE.Mesh(this.layer2WaistLeftGeo, this.ropeHoneyMat));
    l2Right.add(new THREE.Mesh(this.layer2WaistRightGeo, this.ropeHoneyMat));
    l2Seal.add(new THREE.Mesh(this.layer2SealGeo, this.mats.matteDessert));
    l2Split.add(l2Left, l2Right, l2Seal);
    l2Root.add(l2Closed, l2Split);
    root.add(l2Root);

    const ropeLayers: CoolerRopeLayerRig[] = [
      { root: l0Root, closedGroup: l0Closed, splitGroup: l0Split, leftPart: l0Left, rightPart: l0Right, centerPart: l0Knot },
      { root: l1Root, closedGroup: l1Closed, splitGroup: l1Split, leftPart: l1Left, rightPart: l1Right },
      { root: l2Root, closedGroup: l2Closed, splitGroup: l2Split, leftPart: l2Left, rightPart: l2Right, centerPart: l2Seal },
    ];
    const ribbonLayers = [l0Root, l1Root, l2Root];

    const resetLayerTransform = (rl: CoolerRopeLayerRig) => {
      rl.closedGroup.visible = true;
      rl.splitGroup.visible = false;
      rl.root.position.set(0, 0, 0);
      rl.root.rotation.set(0, 0, 0);
      rl.root.scale.set(1, 1, 1);
      rl.leftPart.position.set(0, 0, 0);
      rl.leftPart.rotation.set(0, 0, 0);
      rl.leftPart.scale.set(1, 1, 1);
      rl.rightPart.position.set(0, 0, 0);
      rl.rightPart.rotation.set(0, 0, 0);
      rl.rightPart.scale.set(1, 1, 1);
      if (rl.centerPart) {
        rl.centerPart.position.set(0, 0, 0);
        rl.centerPart.rotation.set(0, 0, 0);
        rl.centerPart.scale.set(1, 1, 1);
      }
    };

    const resetAnimPose = () => {
      root.scale.set(1, 1, 1);
      root.rotation.set(0, 0, 0);
      lidPivot.rotation.set(0, 0, 0);
      lid.position.set(0, 0, 0);
      lid.rotation.set(0, 0, 0);
      frontLatch.rotation.set(0, 0, 0);
      frontHandle.rotation.set(0, 0, 0);
      interiorIce.visible = false;
      for (const c of iceCubes) {
        c.mesh.position.copy(c.basePos);
        c.mesh.scale.set(1, 1, 1);
      }
      for (const rl of ropeLayers) resetLayerTransform(rl);
    };

    const setLayers = (n: number) => {
      for (let i = 0; i < 3; i++) {
        ropeLayers[i].root.visible = i < n;
        resetLayerTransform(ropeLayers[i]);
      }
    };
    setLayers(initialLayers);

    const animateUnwrapLayer = (layerIndex: number, rawT: number) => {
      const t = THREE.MathUtils.clamp(rawT, 0, 1);
      const rl = ropeLayers[layerIndex];
      if (!rl) return;
      rl.root.visible = true;
      rl.closedGroup.visible = false;
      rl.splitGroup.visible = true;

      // Crisp anticipation squash-recoil on the cooler + lively swinging front braided carry handle!
      const recoil = Math.sin(t * Math.PI * 3.0) * Math.exp(-t * 3.8);
      root.scale.set(1 + recoil * 0.08, 1 - recoil * 0.11, 1 + recoil * 0.08);
      root.rotation.z = Math.sin(t * Math.PI * 4.0) * (1 - t) * 0.065;
      frontHandle.rotation.x = -Math.sin(t * Math.PI * 4.5) * Math.exp(-t * 2.2) * 0.72;

      if (t < 0.16) {
        // Brief taut snap expansion before whipping apart!
        const u = t / 0.16;
        const stretch = 1 + u * 0.09;
        rl.root.scale.set(stretch, stretch, stretch);
      } else {
        const u = (t - 0.16) / 0.84;
        const easeOut = 1 - Math.pow(1 - u, 2.5);
        const fadeSc = Math.max(0.001, 1 - Math.max(0, (u - 0.55) / 0.45));
        rl.root.scale.set(1, 1, 1);

        // Whip left & right braided rope halves cleanly outward & upward!
        rl.leftPart.position.set(-easeOut * 0.46, Math.sin(u * Math.PI) * 0.24 - u * u * 0.08, 0);
        rl.leftPart.rotation.set(easeOut * 0.35, -easeOut * 0.4, easeOut * 0.85);
        rl.leftPart.scale.setScalar(fadeSc);

        rl.rightPart.position.set(easeOut * 0.46, Math.sin(u * Math.PI) * 0.24 - u * u * 0.08, 0);
        rl.rightPart.rotation.set(-easeOut * 0.35, easeOut * 0.4, -easeOut * 0.85);
        rl.rightPart.scale.setScalar(fadeSc);

        if (rl.centerPart) {
          // Sailor knot or coral terracotta medallion pops high into the air with joyful spin!
          rl.centerPart.position.set(0, Math.sin(u * Math.PI * 0.78) * 0.56, easeOut * 0.12);
          rl.centerPart.rotation.set(easeOut * 2.6, easeOut * 4.2, easeOut * 1.4);
          rl.centerPart.scale.setScalar(fadeSc * (1 + Math.sin(u * Math.PI) * 0.25));
        }
      }
      if (t >= 1) {
        rl.root.visible = false;
        resetLayerTransform(rl);
        root.scale.set(1, 1, 1);
        root.rotation.set(0, 0, 0);
        frontHandle.rotation.set(0, 0, 0);
      }
    };

    const animateOpen = (rawT: number) => {
      const t = THREE.MathUtils.clamp(rawT, 0, 1);
      // 1. Final core rope (Layer 0) snaps & whips off immediately (0..0.42)
      if (t < 0.42) {
        animateUnwrapLayer(0, t / 0.42);
      } else {
        ropeLayers[0].root.visible = false;
      }

      // 2. Front clasp latch flips UP smartly (0.08..0.32)
      const latchU = THREE.MathUtils.clamp((t - 0.08) / 0.24, 0, 1);
      frontLatch.rotation.x = -(1 - Math.pow(1 - latchU, 3)) * 1.45;
      // Front braided carry handle kicks cheerfully outward as lid pops!
      frontHandle.rotation.x = -Math.sin(Math.min(1, t * 2.4) * Math.PI) * 0.85;

      // 3. Real rear-hinged domed cream lid swings WIDE OPEN around its rear hinge (0.18..0.64)!
      const lidU = THREE.MathUtils.clamp((t - 0.18) / 0.46, 0, 1);
      if (lidU > 0.01) {
        interiorIce.visible = true;
        // Back-overshoot swing open (-2.08 rad = ~119 deg!)
        const c3 = 2.4;
        const back = 1 + c3 * Math.pow(lidU - 1, 3) + 1.4 * Math.pow(lidU - 1, 2);
        lidPivot.rotation.x = -back * 2.02;

        // Sparkling ice cubes inside jump playfully up out of the hollow frosted cavity!
        const icePop = Math.sin(Math.min(1, lidU * 1.15) * Math.PI);
        for (let i = 0; i < iceCubes.length; i++) {
          const ic = iceCubes[i];
          const delayShift = Math.max(0, lidU - i * 0.035);
          const iu = Math.min(1, delayShift * 1.35);
          ic.mesh.position.set(
            ic.basePos.x + ic.popDir.x * iu * 0.72,
            ic.basePos.y + Math.sin(iu * Math.PI * 0.75) * ic.popDir.y,
            ic.basePos.z + ic.popDir.z * iu * 0.72,
          );
          ic.mesh.rotation.x += 0.14;
          ic.mesh.rotation.y += 0.18;
          ic.mesh.scale.setScalar(1 + icePop * 0.22);
        }
      }

      // 4. Celebratory Q-bouncy squash-pop & vanish to reveal the newly unlocked board slot (0.64..1.0)!
      if (t >= 0.64) {
        const u = (t - 0.64) / 0.36;
        const shrink = Math.max(0.001, 1 - u * u);
        const popW = 1 + Math.sin(u * Math.PI * 0.6) * 0.16;
        root.scale.set(shrink * popW, shrink * (1.06 - u * 0.12), shrink * popW);
        root.rotation.y = u * 0.55;
      } else {
        const b = Math.sin(lidU * Math.PI) * 0.10;
        root.scale.set(1 + b, 1 - b * 0.85, 1 + b);
      }
    };

    const updateIdle = (clock: number, phaseOffset: number) => {
      // Gentle barely-there coastal breeze micro-sway on the braided front rope handle!
      frontHandle.rotation.x = -0.05 + Math.sin(clock * 2.4 + phaseOffset) * 0.035;
    };

    return {
      root,
      body,
      lidPivot,
      lid,
      frontLatch,
      frontHandle,
      interiorIce,
      ropeLayers,
      ribbonLayers,
      setLayers,
      resetAnimPose,
      animateUnwrapLayer,
      animateOpen,
      updateIdle,
    };
  }

  /** Builds the upgraded articulated 6-Pack Seaside Patisserie Takeaway Hamper (with rear-hinged lid!). */
  createPackBox(accentHex: string): PackBox3D {
    const root = new THREE.Group();
    const phd = 0.37;
    const pbh = 0.27;

    const bodyMesh = new THREE.Mesh(this.packBodyGeo, this.mats.matteDessert);
    bodyMesh.castShadow = true;
    root.add(bodyMesh);

    const accentMat = makeAcnhMat(
      { color: new THREE.Color(accentHex), roughness: 0.52 },
      0.08,
      0.06,
    );
    const bandMesh = new THREE.Mesh(this.packBandGeo, accentMat);
    root.add(bandMesh);

    // Rear-hinged pastel-teal domed lid + sculpted 3D twin mint leaves
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, pbh, -phd);
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(this.packLidGeo, this.mats.matteDessert);
    lidMesh.castShadow = true;
    lid.add(lidMesh);

    const leafA = new THREE.Mesh(this.iceLeafGeo, this.packMintLeafMat);
    leafA.position.set(-0.04, 0.132, phd + 0.01);
    leafA.rotation.set(0.18, 0.45, 0.22);
    const leafB = new THREE.Mesh(this.iceLeafGeo, this.packMintLeafMat);
    leafB.position.set(0.05, 0.134, phd - 0.02);
    leafB.rotation.set(-0.14, -2.4, 0.18);
    lid.add(leafA, leafB);

    lidPivot.add(lid);
    root.add(lidPivot);

    const frontHandle = new THREE.Group();
    frontHandle.position.set(0, 0.16, phd + 0.008);
    frontHandle.add(new THREE.Mesh(this.packHandleGeo, this.ropeCreamMat));
    root.add(frontHandle);

    const setLidCloseProgress = (rawT: number) => {
      const t = THREE.MathUtils.clamp(rawT, 0, 1);
      // Swings down physically from open (-1.65 rad) to snapped shut (0 rad) with a crisp spring settle!
      const swing = t < 0.72 ? 1 - Math.pow(1 - t / 0.72, 3) : 1 + Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.06;
      lidPivot.rotation.x = THREE.MathUtils.lerp(-1.68, 0.0, Math.min(1.04, swing));
      frontHandle.rotation.x = -Math.sin(t * Math.PI) * 0.35;
    };

    return { root, lidPivot, lid, frontHandle, setLidCloseProgress };
  }
}
