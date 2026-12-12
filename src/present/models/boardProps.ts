// Procedural 3D Animal Crossing: New Horizons (动森) Island Patisserie Cafe Architecture & Tactile Props!
// Matches our NB3 concept mockup (acnh_seaside_dessert_cafe_ui_v2):
// - Compact chunky 3-column big cells (CELL_STEP_X=1.34, TRAY_W=1.16) so every plate & dessert is extra plump & readable!
// - Natural pale birch wood main countertop framed by matte cream & pastel-mint mosaic tile border strips
// - Painted milk-cream vertical beadboard wood front wall + built-in pale birch 3-plate recessed hand shelf
// - HERO 3D SPINNING PASTEL-MINT PORTABLE SUITCASE VINYL TURNTABLE (open cream lid, carry handle, spinning cocoa-brown LP
//   with apricot-peach label, articulated tonearm that tracks when playing & parks when muted, floating pastel ♪ ♫ notes!)
// - Zero neon tubes, zero dark iron lanterns, zero greasy casino gold!

import * as THREE from 'three';
import type { GuestAnimalId } from '../../assets/animalModelsData';
import { buildGuestKeepsake } from './guestKeepsakes';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeCanvas } from '../../platform/index';
import {
  bakeAndMerge,
  type BakePart,
  mergePlainParts,
  type SalonMaterialBank,
  type TableThemeId,
} from '../look/materials';
import { buildSculptedLeafletGeo, buildCounterRelief, buildSculptedTaperedTubeGeo, turnCeramic } from './acnhSculpt';
import { CoolerModelBank, type GiftBox3D, type PackBox3D } from './coolerBox3d';

export type { GiftBox3D, PackBox3D };

// Extra-chunky Animal Crossing 3-column cell dimensions (~35% larger visual footprint per tray on mobile portrait!)
export const CELL_STEP_X = 1.34;
export const CELL_STEP_Z = 1.14;
export const TRAY_W = 1.16;
export const TRAY_D = 0.92;
export const DOCK_OFFSET_Z = 1.16;
export const HAND_TRAY_Y = -0.072;

/** 6 generously spaced dessert/drink slot coordinates inside a plump milk-white ceramic tray (zero neighbor clipping!). */
export const SLOT_OFFSETS: readonly [number, number][] = [
  [-0.352, -0.216],
  [0.0, -0.216],
  [0.352, -0.216],
  [-0.352, 0.216],
  [0.0, 0.216],
  [0.352, 0.216],
];

function makeRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hd = d / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
}

function makeRoundedRectFrame(outerW: number, outerD: number, outerR: number, thick: number): THREE.Shape {
  const outer = makeRoundedRectShape(outerW, outerD, outerR);
  const inner = new THREE.Path();
  const iw = outerW / 2 - thick;
  const id = outerD / 2 - thick;
  const ir = Math.max(0.02, outerR - thick);
  inner.moveTo(-iw + ir, -id);
  inner.lineTo(iw - ir, -id);
  inner.quadraticCurveTo(iw, -id, iw, -id + ir);
  inner.lineTo(iw, id - ir);
  inner.quadraticCurveTo(iw, id, iw - ir, id);
  inner.lineTo(-iw + ir, id);
  inner.quadraticCurveTo(-iw, id, -iw, id - ir);
  inner.lineTo(-iw, -id + ir);
  inner.quadraticCurveTo(-iw, -id, -iw + ir, -id);
  outer.holes.push(inner);
  return outer;
}

/** Merges multiple horizontal/angled textured quads into ONE single BufferGeometry preserving UVs (1 draw call!). */
function mergeShadowQuads(
  quads: Array<{ x: number; y: number; z: number; w: number; d: number; rotX?: number }>,
): THREE.BufferGeometry {
  const count = quads.length;
  const pos = new Float32Array(count * 6 * 3);
  const norm = new Float32Array(count * 6 * 3);
  const uv = new Float32Array(count * 6 * 2);

  const vtx: Array<[number, number, number, number]> = [
    [-0.5, -0.5, 0, 1],
    [-0.5, 0.5, 0, 0],
    [0.5, 0.5, 1, 0],
    [-0.5, -0.5, 0, 1],
    [0.5, 0.5, 1, 0],
    [0.5, -0.5, 1, 1],
  ];

  let pOff = 0;
  let uOff = 0;
  for (const q of quads) {
    const rx = q.rotX ?? 0;
    const cosR = Math.cos(rx);
    const sinR = Math.sin(rx);
    for (const [lx, lz, u, v] of vtx) {
      const sx = lx * q.w;
      const sz = lz * q.d;
      pos[pOff] = q.x + sx;
      pos[pOff + 1] = q.y - sz * sinR;
      pos[pOff + 2] = q.z + sz * cosR;
      norm[pOff] = 0;
      norm[pOff + 1] = cosR;
      norm[pOff + 2] = sinR;
      pOff += 3;
      uv[uOff] = u;
      uv[uOff + 1] = v;
      uOff += 2;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Piped café awning below the shelf. The cloth turns over a narrow rail,
 * flares towards the customer and curls back underneath the scalloped hem. */
function addCounterValance(parts: BakePart[], width: number, front: number, accent: number) {
  const bays = 11, pitch = width / bays;
  const fabric = new THREE.BufferGeometry();
  const xyz: number[] = [], indices: number[] = [];
  const segments = 8;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments, wave = Math.sin(Math.PI * t);
    const y = -.325 - .15 * Math.sqrt(wave);
    const x = (t - .5) * pitch;
    // Closed profile in the vertical plane, front side first.
    const rows = [
      [-.132, -.024], [-.176, .012], [-.249, .019 + wave * .016],
      [y + .032, .044 + wave * .028], [y, .043 + wave * .021],
      [y + .006, .019 + wave * .02], [-.245, -.015], [-.152, -.042],
    ];
    const n = rows.length;
    for (let j = 0; j < n; j++) {
      const [py, pz] = rows[j];
      xyz.push(x, py, pz);
      if (i > 0) {
        const a = (i - 1) * n + j, b = (i - 1) * n + (j + 1) % n;
        indices.push(a, b, a + n, b, b + n, a + n);
      }
    }
    if (i === 0 || i === segments) {
      for (let j = 1; j < n - 1; j++) {
        const a = i * n;
        if (i === segments) indices.push(a, a + j, a + j + 1);
        else indices.push(a, a + j + 1, a + j);
      }
    }
  }
  fabric.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  fabric.setIndex(indices);
  fabric.computeVertexNormals();
  for (let i = 0; i < bays; i++) {
    parts.push({
      geo: fabric, color: i % 2 ? 0xfff0cc : accent, pos: [(i - 5) * pitch, 0, front],
      ao: [-.48, -.13, 1.13, .88],
    });
  }
  const rail = new RoundedBoxGeometry(width + .045, .052, .064, 1, .018);
  parts.push({ geo: rail, color: 0xe8ac69, pos: [0, -.146, front + .003] });
  const cap = turnCeramic([[.027, -.024], [.036, .005], [.031, .026], [0, .034]], 10);
  for (const s of [-1, 1]) {
    parts.push({ geo: cap, color: 0xfcce78, pos: [s*(width*.5-.051), -.138, front + .019], rot: [.78, 0, 0] });
  }
}

/** Paints a cute matte Animal Crossing storybook musical note sprite (pastel peach ♪ or lavender ♫ with soft white halo!). */
function createMusicNoteTexture(doubleNote: boolean): THREE.CanvasTexture {
  const size = 96;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const fillCol = doubleNote ? '#9f94e8' : '#ff9878';
  const strokeCol = '#fffbf2';

  const drawNote = () => {
    if (doubleNote) {
      ctx.beginPath();
      ctx.ellipse(30, 68, 10.5, 8.0, -0.32, 0, Math.PI * 2);
      ctx.ellipse(62, 62, 10.5, 8.0, -0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(38, 66);
      ctx.lineTo(38, 28);
      ctx.lineTo(70, 22);
      ctx.lineTo(70, 60);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(38, 29);
      ctx.lineTo(70, 23);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(39, 68, 11.5, 8.5, -0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(47, 66);
      ctx.lineTo(47, 24);
      ctx.quadraticCurveTo(66, 26, 68, 44);
      ctx.stroke();
    }
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Crisp cute cream-white sticker outline (pure Animal Crossing UI readability!)
  ctx.fillStyle = strokeCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 14;
  drawNote();

  // Matte pastel coral/lavender note fill
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = fillCol;
  ctx.lineWidth = 6.5;
  drawNote();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ClocheLock3D {
  root: THREE.Group;
  dome: THREE.Group;
  badgeMesh: THREE.Mesh;
  setRemaining(n: number): void;
}

export interface BarEnvironmentRig {
  root: THREE.Group;
  turntablePos: THREE.Vector3;
  setKeepsake(id: GuestAnimalId | null): void;
  setTableTheme(theme: TableThemeId): void;
  update(dt: number, musicPlaying: boolean): void;
  dispose(): void;
}

export class BoardPropFactory {
  private readonly mats: SalonMaterialBank;
  private readonly trayBodyGeo: THREE.BufferGeometry;
  private readonly coasterGeo: THREE.BufferGeometry;
  private readonly clocheBaseMergedGeo: THREE.BufferGeometry;
  private readonly clocheGeo: THREE.BufferGeometry;
  private readonly clocheKnobGeo: THREE.BufferGeometry;
  private readonly clocheCoinGeo: THREE.BufferGeometry;
  private readonly coolerBank: CoolerModelBank;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly noteSingleTex: THREE.CanvasTexture;
  private readonly noteDoubleTex: THREE.CanvasTexture;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;
    this.noteSingleTex = createMusicNoteTexture(false);
    this.noteDoubleTex = createMusicNoteTexture(true);

    // A flared foot, a rounded rolled lip and an inner cove. The eating
    // surface still meets the dessert bases exactly at y = 0.077.
    this.trayBodyGeo = buildCounterRelief(TRAY_W + 0.036, TRAY_D + 0.036, 0.224, [
      [0.089, -0.017, 0.50, 0.10], [0.050, -0.013, 0.66, 0.12],
      [0.018,  0.024, 0.84, 0.16], [0.004,  0.062, 0.91, 0.32],
      [0.000,  0.089, 0.82, 1.00], [0.008,  0.108, 0.98, 1.00],
      [0.025,  0.115, 1.13, 0.89], [0.041,  0.110, 1.05, 0.71],
      [0.052,  0.094, 0.87, 0.05], [0.063,  0.080, 0.86, 0.00],
      [0.080,  0.077, 1.00, 0.00],
    ]);
    // Keep the empty seat noticeably darker than glazed, occupied trays.
    this.coasterGeo = buildCounterRelief(TRAY_W + 0.108, TRAY_D + 0.108, 0.205, [
      [0.036, 0.001, 0.52, 0.96], [0.009, 0.005, 0.60, 0.98],
      [0.000, 0.026, 0.86, 1.00], [0.006, 0.038, 1.04, 1.00],
      [0.020, 0.042, 1.08, 1.00], [0.035, 0.036, 0.96, 0.96],
      [0.044, 0.021, 0.73, 0.53], [0.057, 0.012, 0.78, 0.00],
      [0.097, 0.012, 1.00, 0.00],
    ]);

    // Silhouette first. One turned plinth with a sea-glass foot, inset
    // porcelain saucer and sloped biscuit mount, all below the moving bell.
    const saucer = turnCeramic([[0, .018], [.402, .018], [.462, .034], [.474, .055], [.457, .079], [.407, .069], [0, .069]], 24);
    const band = turnCeramic([[.423, .013], [.46, .021], [.476, .047], [.475, .057]], 24);
    // Shading beneath the medallion is part of the same sculpt, so that it
    // contracts with the base as the bell lifts. No transparent overlay.
    const recess = turnCeramic([[.363, .070], [.274, .071], [.19, .072], [0, .072]], 22);
    const medallion = turnCeramic([[0, -.032], [.196, -.032], [.223, -.018], [.223, .012], [.207, .03], [0, .03]], 24);
    const support = turnCeramic([[.117, .064], [.112, .098], [.066, .175]], 16);
    this.clocheBaseMergedGeo = bakeAndMerge([
      { geo: saucer, color: 0xf4c58b, ao: [.018, .079, .54, 1] },
      { geo: recess, color: 0xf4c58b, ao: [.070, .072, 1.13, .46], pos: [.046, .001, .016] },
      { geo: band, color: 0x48b8ad, ao: [.022, .045, .52, .97] },
      { geo: support, color: 0xbb6a40, pos: [0, 0, -.054] },
      { geo: medallion, color: 0xe89c50, ao: [-.03, .03, .53, 1], pos: [0, .197, .056], rot: [.44, 0, 0] },
    ]);
    for (const section of [saucer, recess, band, medallion, support]) section.dispose();
    this.clocheGeo = turnCeramic([
      [.422, 0], [.436, .012], [.435, .026], [.420, .038], [.414, .211],
      [.392, .326], [.343, .415], [.262, .483], [.160, .528], [.066, .544], [0, .546],
    ], 28);
    const brass = turnCeramic([[0, 0], [.076, 0], [.079, .016], [.046, .042]], 14);
    const handle = turnCeramic([[.034, .027], [.066, .045], [.073, .079], [.059, .103], [.032, .116], [0, .12]], 14);
    this.clocheKnobGeo = bakeAndMerge([
      { geo: brass, color: 0xe5a355, ao: [0, .042, .60, .98] },
      { geo: handle, color: 0x55d5bf, ao: [.027, .12, .54, 1.05] },
    ]);
    brass.dispose();
    handle.dispose();
    this.clocheCoinGeo = new THREE.CircleGeometry(.207, 24);
    this.clocheCoinGeo.rotateX(-Math.PI / 2);

    // 4. High-Craft Articulated 3D Beach Ice Cooler (hollow ice interior, rear hinge, flip clasp, braided ropes) & Pack Hamper
    this.coolerBank = new CoolerModelBank(mats);

    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.mats.shadowTex,
      color: 0x56391e, // crisp warm walnut-sand contact shadow -> grounds plates & turntable with real 3D pop!
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
  }

  createCoaster(): { root: THREE.Group; base: THREE.Mesh } {
    const root = new THREE.Group();
    const base = new THREE.Mesh(this.coasterGeo, this.mats.coasterBase);
    base.receiveShadow = true;
    base.userData.counterBatch = true;
    root.add(base);
    return { root, base };
  }

  createServingTray(): THREE.Group {
    const grp = new THREE.Group();
    const base = new THREE.Mesh(this.trayBodyGeo, this.mats.trayBody);
    base.userData.counterBatch = true;
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);
    return grp;
  }

  createGiftBox(initialLayers: number): GiftBox3D {
    const box = this.coolerBank.createCoolerBox(initialLayers);
    box.root.traverse(o => {
      if (o instanceof THREE.Mesh && !Array.isArray(o.material) && !o.material.transparent) {
        o.userData.counterBatch = true;
      }
    });
    return box;
  }

  // Reusable number tiles avoid a new canvas, material and texture per cell on every move.
  private readonly badges = new Map<number, THREE.MeshBasicMaterial>();

  private countBadge(remaining: number) {
    const n = Math.max(0, remaining);
    const cached = this.badges.get(n);
    if (cached) return cached;
    const canvas = makeCanvas(160, 160);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#85472c';
    ctx.fillRect(0, 0, 160, 160);
    const disc = (r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(80, 80, r, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(79, '#ffc372');
    disc(75, '#fff3cf');
    disc(71, '#358c82');
    disc(60, '#ffe1ad');
    disc(56, '#fff6db');
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      ctx.beginPath();
      ctx.arc(80 + Math.cos(a) * 65, 80 + Math.sin(a) * 65, i % 6 ? 1.65 : 3.2, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.font = '800 ' + (n < 10 ? 94 : 74) + 'px "BrimBreezeRounded", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c183';
    ctx.fillText(String(n), 80, 86);
    ctx.fillStyle = '#573120';
    ctx.fillText(String(n), 80, 82);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map });
    this.badges.set(n, material);
    return material;
  }

  createClocheLock(needPacks: number): ClocheLock3D {
    const root = new THREE.Group();

    const basePlate = new THREE.Mesh(this.clocheBaseMergedGeo, this.mats.matteDessert);
    basePlate.userData.counterBatch = true;
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    root.add(basePlate);

    const badgeMesh = new THREE.Mesh(this.clocheCoinGeo, this.countBadge(needPacks));
    badgeMesh.position.set(0, .197 + .031 * Math.cos(.44), .056 + .031 * Math.sin(.44));
    badgeMesh.rotation.x = .44;
    badgeMesh.userData.counterBatch = true;
    root.add(badgeMesh);

    const dome = new THREE.Group();
    dome.position.y = .066;
    const glassMesh = new THREE.Mesh(this.clocheGeo, this.mats.frostedCloche);
    glassMesh.userData.counterBatch = true;
    glassMesh.renderOrder = 3;
    dome.add(glassMesh);

    const knob = new THREE.Mesh(this.clocheKnobGeo, this.mats.matteDessert);
    knob.position.y = .538;
    knob.userData.counterBatch = true;
    knob.castShadow = false;
    dome.add(knob);
    root.add(dome);

    const setRemaining = (rem: number) => { badgeMesh.material = this.countBadge(rem); };

    return { root, dome, badgeMesh, setRemaining };
  }

  createPackBox(accentHex: string): PackBox3D {
    return this.coolerBank.createPackBox(accentHex);
  }

  /**
   * Builds the Animal Crossing: New Horizons Island Patisserie Cafe Counter:
   * - Matte cream & pastel-mint ceramic mosaic tile rear & front trim strips
   * - Large natural pale-birch wood main countertop & sculpted rounded wooden board tray
   * - Painted milk-cream vertical beadboard wood front wall + recessed natural birch 3-plate shelf
   * - HERO 3D SPINNING PASTEL-MINT SUITCASE VINYL TURNTABLE (open lid, cream handle, chocolate LP, floating ♪ ♫ notes!)
   * - Minimal cute back-left potted tropical leaves & pastel cafe pitcher (clean, breezy, zero clutter!)
   */
  createCafeEnvironment(boardW: number, boardD: number): BarEnvironmentRig {
    const env = new THREE.Group();

    const barBackZ = -boardD * 0.5 - 1.02;
    // Upper counter ends cleanly BEHIND the 3 hand trays (boardD*0.5 + 0.50 -> +0.18 clear air gap behind tray rear rim at 0.68!)
    const barFrontZ = boardD * 0.5 + 0.50;
    const counterD = barFrontZ - barBackZ;
    const counterW = Math.max(24, boardW + 18);
    const counterCenterZ = (barBackZ + barFrontZ) * 0.5;

    // Widened & deepened recessed wooden hand-tray cubby shelf (restores beloved original ACNH cheek-bracket silhouette
    // while giving generous clearance on ALL 4 sides so the 3 hand trays NEVER clip!)
    // Outer hand trays span x in [-1.85, +1.85], z in [boardD*0.5 + 0.68, boardD*0.5 + 1.64].
    const dockW = 4.30; // inner cheek walls at x = ±2.15 -> +0.30 clear gap on BOTH left & right!
    const dockZ = boardD * 0.5 + DOCK_OFFSET_Z;
    const shelfD = 1.34; // spans [boardD*0.5 + 0.49, boardD*0.5 + 1.83] -> +0.19 margin in front & back!
    const shelfFrontZ = dockZ + shelfD * 0.5;

    // 1. Main Theme-Textured Upper Countertop Deck
    const tileUnit = 2.4;
    const repX = counterW / tileUnit;
    const repZ = counterD / tileUnit;
    this.mats.tileCounter.map?.repeat.set(repX, repZ);
    this.mats.tileCounter.normalMap?.repeat.set(repX, repZ);
    this.mats.tileCounter.roughnessMap?.repeat.set(repX, repZ);

    const counterMesh = new THREE.Mesh(new RoundedBoxGeometry(counterW, 0.28, counterD, 1, .042), this.mats.tileCounter);
    counterMesh.position.set(0, -0.14, counterCenterZ);
    counterMesh.receiveShadow = true;
    env.add(counterMesh);

    // 2. Classic Vertical Beadboard / Theme Front Counter Wall (restored cleanly behind the floating cubby shelf!)
    const wallH = 14.0;
    this.mats.tileWall.map?.repeat.set(counterW / 2.2, 1.0);

    const frontWall = new THREE.Mesh(new RoundedBoxGeometry(counterW, wallH, 0.52, 1, .035), this.mats.tileWall);
    frontWall.position.set(0, -0.06 - wallH * 0.5, barFrontZ - 0.14);
    frontWall.receiveShadow = true;
    env.add(frontWall);

    // Helper: generates seamless horizontal planar UVs on merged counter/board geometries!
    const applyPlanarWoodUvs = (geo: THREE.BufferGeometry, scaleX = 2.8, scaleZ = 2.2) => {
      const pos = geo.attributes.position;
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        uvs[i * 2] = x / scaleX + 0.5;
        uvs[i * 2 + 1] = (z + y * 0.65) / scaleZ + 0.5;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    };

    // 3A. Restored Classic Counter Lip + Spacious Non-Clipping Recessed Hand Tray Shelf (top flush at y = -0.092!)
    const frontTrimGeo = new RoundedBoxGeometry(counterW, 0.11, 0.16, 1, .022);
    const shelfGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(dockW + 0.16, shelfD, 0.14), {
      depth: 0.072,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 10,
    });
    shelfGeo.rotateX(-Math.PI / 2);

    const outerWoodMerged = mergePlainParts([
      { geo: frontTrimGeo, pos: [0, -0.082, barFrontZ + 0.01] },
      { geo: shelfGeo, pos: [0, -0.176, dockZ] },
    ]);
    applyPlanarWoodUvs(outerWoodMerged, 3.2, 2.0);
    frontTrimGeo.dispose();
    shelfGeo.dispose();

    const outerWoodMesh = new THREE.Mesh(outerWoodMerged, this.mats.honeyWood);
    outerWoodMesh.receiveShadow = true;
    outerWoodMesh.castShadow = true;
    env.add(outerWoodMesh);

    // 3B. Chunky Beveled Creamy-Maple Carved Puzzle Board Slab sitting cleanly atop the counter!
    const matW = boardW + 0.34;
    const matD = boardD + 0.34;
    const boardSlabGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(matW, matD, 0.22), {
      depth: 0.052,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 14,
    });
    boardSlabGeo.rotateX(-Math.PI / 2);
    boardSlabGeo.translate(0, -0.064, 0);
    applyPlanarWoodUvs(boardSlabGeo, 2.8, 2.2);

    const boardSlabMesh = new THREE.Mesh(boardSlabGeo, this.mats.boardMat);
    boardSlabMesh.receiveShadow = true;
    boardSlabMesh.castShadow = false;
    env.add(boardSlabMesh);

    // Restored Iconic Recessed Cubby Niche Back & Side Cheek Brackets (widened to ±2.22 so ZERO hand-tray clipping!)
    const nicheBack = new RoundedBoxGeometry(dockW + 0.16, 0.56, 0.14, 1, .028);
    const nicheSide = new RoundedBoxGeometry(0.14, 0.42, shelfD + 0.06, 1, .044);
    const shelfUnder = new RoundedBoxGeometry(dockW + 0.08, 0.09, shelfD - 0.06, 1, .031);
    const darkWoodMerged = mergePlainParts([
      { geo: nicheBack, pos: [0, -0.24, barFrontZ - 0.01] },
      { geo: nicheSide, pos: [-dockW * 0.5 - 0.07, -0.18, dockZ - 0.02] },
      { geo: nicheSide, pos: [dockW * 0.5 + 0.07, -0.18, dockZ - 0.02] },
      { geo: shelfUnder, pos: [0, -0.22, dockZ - 0.02] },
    ]);
    applyPlanarWoodUvs(darkWoodMerged, 2.6, 1.8);
    nicheBack.dispose();
    nicheSide.dispose();
    shelfUnder.dispose();
    const darkWoodMesh = new THREE.Mesh(darkWoodMerged, this.mats.honeyWoodDark);
    darkWoodMesh.receiveShadow = true;
    darkWoodMesh.castShadow = false;
    env.add(darkWoodMesh);

    // 3C. FOUR GENUINELY DISTINCT 3D ARCHITECTURAL THEME TRIM GROUPS (default honey_wood stays 100% pure classic ACNH!)
    const buildThemeTrimGroup = (parts: BakePart[], fabricColor: number): THREE.Group => {
      addCounterValance(parts, dockW + .04, shelfFrontZ, fabricColor);
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(bakeAndMerge(parts), this.mats.matteDessert);
      // These narrow inlays sit nearly flush. Their contact is baked into the profile.
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      grp.add(mesh);
      return grp;
    };

    const bxEdge = matW * 0.5 + 0.02;
    const bzEdge = matD * 0.5 + 0.02;

    // Theme 1: Honey Wood — 100% PURE original beloved 4 maple corner pegs (ZERO extraneous bars or studs!)
    const honeyParts: BakePart[] = [];
    const pegGeo = turnCeramic([[.045, 0], [.044, .008], [.035, .014], [0, .014]], 12);
    const pegX = boardW * 0.5 + 0.075;
    const pegZ = boardD * 0.5 + 0.075;
    for (const [px, pz] of [[-pegX, -pegZ], [pegX, -pegZ], [-pegX, pegZ], [pegX, pegZ]]) {
      honeyParts.push({ geo: pegGeo, color: 0xd9a26e, pos: [px, 0.004, pz] });
    }
    const honeyTrimGrp = buildThemeTrimGroup(honeyParts, 0x62c4ac);
    pegGeo.dispose();

    // Theme 2: Mosaic Tile — 3D Terracotta Bullnose Coping Bricks framing board + shelf + Cobalt Corner Medallions!
    const mosaicParts: BakePart[] = [];
    // Small terracotta coping: a rounded bullnose, flat top and inset foot.
    const brickXGeo = buildCounterRelief(.329, .111, .031, [
      [.012, -.027, .64, 0], [0, .005, .88, 0], [.005, .021, 1, 0], [.017, .029, 1, 0],
    ], 1);
    const brickZGeo = brickXGeo.clone().rotateY(Math.PI / 2);
    const terracottaPalette = [0xc97859, 0xd48766, 0xbf6e50];
    const nBX = Math.max(8, Math.round(matW / 0.35));
    for (let i = 0; i < nBX; i++) {
      const bx = -matW * 0.46 + (i / Math.max(1, nBX - 1)) * (matW * 0.92);
      const col = terracottaPalette[i % terracottaPalette.length];
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bx, -0.018, -bzEdge - 0.04] });
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bx, -0.018, bzEdge + 0.04] });
    }
    const nBZ = Math.max(6, Math.round(matD / 0.35));
    for (let i = 0; i < nBZ; i++) {
      const bz = -matD * 0.44 + (i / Math.max(1, nBZ - 1)) * (matD * 0.88);
      const col = terracottaPalette[(i + 1) % terracottaPalette.length];
      mosaicParts.push({ geo: brickZGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [-bxEdge - 0.04, -0.018, bz] });
      mosaicParts.push({ geo: brickZGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bxEdge + 0.04, -0.018, bz] });
    }
    const nShelfB = Math.max(9, Math.round((dockW - 0.2) / 0.36));
    for (let i = 0; i < nShelfB; i++) {
      const sx = -(dockW * 0.46) + (i / Math.max(1, nShelfB - 1)) * (dockW * 0.92);
      const col = i % 3 === 1 ? 0x4b8e9a : terracottaPalette[i % terracottaPalette.length];
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.82, 1.0], pos: [sx, -0.094, shelfFrontZ - 0.02] });
    }
    const medOuter = new RoundedBoxGeometry(0.18, 0.068, 0.18, 2, 0.025);
    const medInner = new RoundedBoxGeometry(0.10, 0.074, 0.10, 1, 0.014);
    for (const [mx, mz] of [[-bxEdge - 0.03, -bzEdge - 0.03], [bxEdge + 0.03, -bzEdge - 0.03], [-bxEdge - 0.03, bzEdge + 0.03], [bxEdge + 0.03, bzEdge + 0.03]]) {
      mosaicParts.push({ geo: medOuter, color: 0x3b7f92, pos: [mx, -0.014, mz] });
      mosaicParts.push({ geo: medInner, color: 0xe6d9c2, pos: [mx, -0.010, mz], rot: [0, Math.PI / 4, 0] });
    }
    const placeFrameGeo = new THREE.ExtrudeGeometry(makeRoundedRectFrame(1.22, 0.98, 0.22, 0.034), {
      depth: 0.006, bevelEnabled: false, curveSegments: 10,
    });
    placeFrameGeo.rotateX(-Math.PI / 2);
    for (const sx of [-1.25, 0, 1.25]) {
      mosaicParts.push({ geo: placeFrameGeo, color: 0x48929c, pos: [sx, -0.091, dockZ] });
    }
    const mosaicTrimGrp = buildThemeTrimGroup(mosaicParts, 0x5aafb5);
    brickXGeo.dispose();
    brickZGeo.dispose();
    medOuter.dispose();
    medInner.dispose();
    placeFrameGeo.dispose();

    // Theme 3: White Driftwood — 3D Twisted Natural Hemp Rope Borders + Nautical Brass Corner Studs!
    const driftParts: BakePart[] = [];
    // Interlocking strands terminate at the cleats. Keep each twist continuous
    // across the plank instead of spacing separate rings along the edge.
    const addRopeRun = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz);
      const turns = Math.round(length / .34);
      const steps = turns * 7;
      const centreY = y < -.05 ? y : -.002;
      for (const sign of [-1, 1]) {
        const path = Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps, angle = t * turns * Math.PI * 2;
          const side = sign * .017 * Math.cos(angle);
          return new THREE.Vector3(
            x0 + dx * t + dz / length * side,
            centreY + sign * .017 * Math.sin(angle),
            z0 + dz * t - dx / length * side,
          );
        });
        const strand = buildSculptedTaperedTubeGeo(new THREE.CatmullRomCurve3(path), .023, .023, steps, 5);
        driftParts.push({ geo: strand, color: sign > 0 ? 0xe6c392 : 0xc69962, ao: [y - .03, y + .037, .66, 1] });
      }
    };
    addRopeRun(-bxEdge - 0.03, bzEdge + 0.04, bxEdge + 0.03, bzEdge + 0.04, -0.016);
    addRopeRun(-bxEdge - 0.03, -bzEdge - 0.04, bxEdge + 0.03, -bzEdge - 0.04, -0.016);
    addRopeRun(-bxEdge - 0.04, -bzEdge, -bxEdge - 0.04, bzEdge, -0.016);
    addRopeRun(bxEdge + 0.04, -bzEdge, bxEdge + 0.04, bzEdge, -0.016);
    addRopeRun(-(dockW * 0.49), shelfFrontZ - 0.02, dockW * 0.49, shelfFrontZ - 0.02, -0.082);
    const cleatGeo = new THREE.CylinderGeometry(0.056, 0.066, 0.050, 12);
    const cleatCap = new THREE.SphereGeometry(0.040, 10, 8);
    for (const [cx, cz] of [[-bxEdge - 0.04, -bzEdge - 0.04], [bxEdge + 0.04, -bzEdge - 0.04], [-bxEdge - 0.04, bzEdge + 0.04], [bxEdge + 0.04, bzEdge + 0.04]]) {
      driftParts.push({ geo: cleatGeo, color: 0x6c8d98, pos: [cx, -0.004, cz] });
      driftParts.push({ geo: cleatCap, color: 0xd4a65a, pos: [cx, 0.020, cz] });
    }
    const driftTrimGrp = buildThemeTrimGroup(driftParts, 0x80aec6);
    cleatGeo.dispose();
    cleatCap.dispose();

    // Theme 4: Rattan & Linen — 3D Segmented Tropical Bamboo Poles + Dark Node Rings + Scalloped Sage Linen Runner!
    const rattanParts: BakePart[] = [];
    const addBambooPole = (x0: number, z0: number, x1: number, z1: number, y: number, radius = 0.054) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const pole = new THREE.CylinderGeometry(radius, radius * 1.03, len, 12);
      pole.rotateZ(Math.PI / 2);
      const ang = Math.atan2(-(z1 - z0), x1 - x0);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      rattanParts.push({ geo: pole, color: 0xc29854, ao: [-radius, radius, 0.78, 1.0], pos: [mx, y, mz], rot: [0, ang, 0] });
      pole.dispose();
      const segs = Math.max(2, Math.floor(len / 0.62));
      const ringGeo = new THREE.TorusGeometry(radius * 1.06, radius * 0.16, 7, 12);
      ringGeo.rotateY(Math.PI / 2);
      for (let i = 1; i < segs; i++) {
        const u = i / segs;
        rattanParts.push({
          geo: ringGeo,
          color: 0x7b5628,
          pos: [x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u],
          rot: [0, ang, 0],
        });
      }
      ringGeo.dispose();
    };
    addBambooPole(-bxEdge - 0.06, -bzEdge - 0.05, bxEdge + 0.06, -bzEdge - 0.05, -0.008, 0.054);
    addBambooPole(-bxEdge - 0.06, bzEdge + 0.05, bxEdge + 0.06, bzEdge + 0.05, -0.008, 0.054);
    addBambooPole(-bxEdge - 0.05, -bzEdge - 0.05, -bxEdge - 0.05, bzEdge + 0.05, -0.008, 0.054);
    addBambooPole(bxEdge + 0.05, -bzEdge - 0.05, bxEdge + 0.05, bzEdge + 0.05, -0.008, 0.054);
    addBambooPole(-dockW * 0.51, shelfFrontZ - 0.02, dockW * 0.51, shelfFrontZ - 0.02, -0.080, 0.056);

    const postGeo = new THREE.CylinderGeometry(0.070, 0.076, 0.16, 12);
    const lashGeo = new THREE.TorusGeometry(0.076, 0.017, 7, 12);
    lashGeo.rotateX(Math.PI / 2);
    for (const [px, pz] of [[-bxEdge - 0.05, -bzEdge - 0.05], [bxEdge + 0.05, -bzEdge - 0.05], [-bxEdge - 0.05, bzEdge + 0.05], [bxEdge + 0.05, bzEdge + 0.05]]) {
      rattanParts.push({ geo: postGeo, color: 0xb68a46, pos: [px, -0.004, pz] });
      rattanParts.push({ geo: lashGeo, color: 0x764c22, pos: [px, 0.016, pz] });
      rattanParts.push({ geo: lashGeo, color: 0x764c22, pos: [px, -0.022, pz] });
    }
    postGeo.dispose();
    lashGeo.dispose();

    const runnerStripGeo = new RoundedBoxGeometry(dockW - 0.08, 0.008, 1.14, 2, 0.004);
    rattanParts.push({ geo: runnerStripGeo, color: 0x9cb8a6, pos: [0, -0.090, dockZ] });
    const scallopGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.012, 12);
    for (let i = -9; i <= 9; i++) {
      rattanParts.push({
        geo: scallopGeo,
        color: i % 2 === 0 ? 0xe0d2b8 : 0x8ea998,
        pos: [i * 0.215, -0.092, dockZ + 0.57],
      });
    }
    runnerStripGeo.dispose();
    scallopGeo.dispose();
    const rattanTrimGrp = buildThemeTrimGroup(rattanParts, 0x97b882);

    const themeTrims: Record<TableThemeId, THREE.Group> = {
      honey_wood: honeyTrimGrp,
      mosaic_tile: mosaicTrimGrp,
      white_driftwood: driftTrimGrp,
      rattan_linen: rattanTrimGrp,
    };
    for (const grp of Object.values(themeTrims)) {
      env.add(grp);
    }
    const setTableTheme = (theme: TableThemeId) => {
      for (const [k, grp] of Object.entries(themeTrims) as Array<[TableThemeId, THREE.Group]>) {
        grp.visible = k === theme;
      }
    };
    setTableTheme(this.mats.getTableTheme());

    // 4. HERO BACK-RIGHT SPINNING 3D ANIMAL CROSSING PASTEL-MINT SUITCASE VINYL TURNTABLE (唱盘机)!
    const ledgeZ = -boardD * 0.5 - 0.60;
    const ttX = Math.min(1.52, boardW * 0.36 + 0.14);
    const ttZ = ledgeZ - 0.02;
    const turntableRoot = new THREE.Group();
    turntableRoot.position.set(ttX, 0.0, ttZ);
    turntableRoot.rotation.y = -0.20;
    env.add(turntableRoot);

    // Chunky rounded pastel mint-green suitcase base + open upright suitcase lid + matte white lining & carry handle!
    const mintParts: BakePart[] = [];
    const baseShape = makeRoundedRectShape(1.06, 0.78, 0.10);
    const baseBox = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.024,
      bevelSegments: 3,
      curveSegments: 10,
    });
    baseBox.rotateX(-Math.PI / 2);
    mintParts.push({ geo: baseBox, color: 0x6cc2a6, ao: [-0.02, 0.24, 0.88, 1.0], pos: [0, 0.025, 0] });

    // Top deck inner cream panel
    const deckPanel = new RoundedBoxGeometry(0.96, 0.02, 0.68, 1, .008);
    mintParts.push({ geo: deckPanel, color: 0xfffcf2, pos: [0, 0.268, 0] });

    // Open upright hinged suitcase lid (leaning back slightly just like NB3 mockup!)
    const lidOuter = new THREE.ExtrudeGeometry(makeRoundedRectShape(1.06, 0.74, 0.10), {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 10,
    });
    mintParts.push({ geo: lidOuter, color: 0x6cc2a6, ao: [-0.37, 0.37, 0.90, 1.0], pos: [0, 0.64, -0.46], rot: [-0.12, 0, 0] });

    // Cozy milk-cream padded lining clearly visible inside the open suitcase lid (matches NB3 mockup!)
    const lidInner = new RoundedBoxGeometry(0.94, 0.64, 0.06, 1, 0.03);
    mintParts.push({ geo: lidInner, color: 0xfff8ea, ao: [-0.31, 0.31, 0.90, 1.0], pos: [0, 0.64, -0.34], rot: [-0.12, 0, 0] });

    // The same rising sun and two rollers as the bottle label, inlaid in the case lining.
    const sun = new THREE.CircleGeometry(0.107, 24, 0, Math.PI);
    const rays = new RoundedBoxGeometry(0.024, 0.061, 0.012, 1, 0.006);
    mintParts.push({ geo: sun, color: 0xffad42, pos: [0, 0.664, -0.298], rot: [-0.12, 0, 0] });
    for (let i = -2; i <= 2; i++) {
      const angle = i * 0.62;
      mintParts.push({ geo: rays, color: 0xf7ac45,
        pos: [0.161 * Math.sin(angle), 0.664 + 0.161 * Math.cos(angle), -0.298 - 0.019 * Math.cos(angle)],
        rot: [-0.12, 0, -angle] });
    }
    const wave = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(
      Array.from({ length: 17 }, (_, i) => new THREE.Vector3((i - 8) * 0.028, 0.024 * Math.cos(i * Math.PI / 4), 0))
    ), 24, 0.018, 6, false);
    mintParts.push({ geo: wave, color: 0x30afa5, pos: [0, 0.608, -0.291], rot: [-0.12, 0, 0] });
    mintParts.push({ geo: wave, color: 0x66c9b3, pos: [0, 0.534, -0.283], rot: [-0.12, 0, 0] });

    // Tiny top clasp & 4 rubber suitcase feet
    const claspGeo = new RoundedBoxGeometry(0.14, 0.045, 0.055, 1, .012);
    mintParts.push({ geo: claspGeo, color: 0xe6c38d, pos: [0, 1.02, -0.43] });
    // Saddle leather corners, brass rivets, and a fine contrasting seam on the case.
    const guard = new RoundedBoxGeometry(.093, .118, .047, 1, .02);
    const tack = new THREE.SphereGeometry(.018, 7, 4);
    for (const sign of [-1, 1]) {
      mintParts.push({ geo: guard, color: 0xb77549, pos: [sign * .48, .11, .396], rot: [0, sign * .31, 0] });
      mintParts.push({ geo: tack, color: 0xffd479, pos: [sign * .478, .12, .42] });
    }
    const seam = new RoundedBoxGeometry(.942, .016, .016, 1, .006);
    mintParts.push({ geo: seam, color: 0x35897f, pos: [0, .214, .414] });
    const footGeo = new THREE.CylinderGeometry(0.045, 0.052, 0.036, 10);
    for (const [fx, fz] of [[-0.40, -0.28], [0.40, -0.28], [-0.40, 0.28], [0.40, 0.28]]) {
      mintParts.push({ geo: footGeo, color: 0x7a5c4a, pos: [fx, 0.018, fz] });
    }

    // Adorable front milk-cream carry handle with warm birch brackets (iconic ACNH suitcase turntable detail!)
    const handleBar = new THREE.CylinderGeometry(0.024, 0.024, 0.34, 10);
    handleBar.rotateZ(Math.PI / 2);
    const handlePost = new RoundedBoxGeometry(0.042, 0.045, 0.085, 1, .012);
    mintParts.push({ geo: handleBar, color: 0xfff7e6, pos: [0, 0.12, 0.46] });
    mintParts.push({ geo: handlePost, color: 0xdcb482, pos: [-0.16, 0.12, 0.42] });
    mintParts.push({ geo: handlePost, color: 0xdcb482, pos: [0.16, 0.12, 0.42] });

    // Cute rotary volume knob, tonearm pivot base & dark platter mat
    const knobGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.044, 14);
    const pivotGeo = new THREE.CylinderGeometry(0.058, 0.066, 0.075, 14);
    const platterGeo = new THREE.CylinderGeometry(0.325, 0.335, 0.026, 26);
    mintParts.push({ geo: platterGeo, color: 0x5c463a, pos: [-0.11, 0.285, 0.0] });
    mintParts.push({ geo: knobGeo, color: 0x725242, pos: [0.38, 0.295, 0.20] });
    mintParts.push({ geo: knobGeo, color: 0xf4a282, pos: [0.38, 0.292, 0.06], scale: [0.75, 0.85, 0.75] });
    mintParts.push({ geo: pivotGeo, color: 0x6e5140, pos: [0.35, 0.305, -0.20] });

    const caseMesh = new THREE.Mesh(bakeAndMerge(mintParts), this.mats.matteDessert);
    caseMesh.castShadow = true;
    caseMesh.receiveShadow = true;
    turntableRoot.add(caseMesh);
    guard.dispose();
    tack.dispose();
    seam.dispose();
    baseBox.dispose();
    deckPanel.dispose();
    lidOuter.dispose();
    lidInner.dispose();
    sun.dispose();
    rays.dispose();
    wave.dispose();
    claspGeo.dispose();
    footGeo.dispose();
    handleBar.dispose();
    handlePost.dispose();
    knobGeo.dispose();
    pivotGeo.dispose();
    platterGeo.dispose();

    // Actively spinning matte cocoa-brown LP vinyl record with apricot-peach ACNH center label!
    const vinylGeo = new THREE.CylinderGeometry(0.315, 0.315, 0.018, 32);
    const vPos = vinylGeo.attributes.position;
    const vUv = vinylGeo.attributes.uv;
    for (let i = 0; i < vPos.count; i++) {
      if (vPos.getY(i) > 0.001) {
        vUv.setXY(i, vPos.getX(i) / 0.63 + 0.5, vPos.getZ(i) / 0.63 + 0.5);
      }
    }
    vUv.needsUpdate = true;
    const vinylMesh = new THREE.Mesh(vinylGeo, this.mats.vinylDisc);
    vinylMesh.position.set(-0.11, 0.308, 0.0);
    vinylMesh.castShadow = false;
    turntableRoot.add(vinylMesh);

    // Articulated cute matte cocoa-and-ivory tonearm (tracks groove when playing & parks when muted!)
    const tonearmGrp = new THREE.Group();
    tonearmGrp.position.set(0.35, 0.34, -0.20);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(-0.04, 0.022, 0.14),
      new THREE.Vector3(-0.11, 0.018, 0.28),
      new THREE.Vector3(-0.22, 0.005, 0.38),
    ]);
    const armTube = new THREE.TubeGeometry(armCurve, 16, 0.014, 8, false);
    const headShell = new THREE.BoxGeometry(0.056, 0.036, 0.095);
    const armMesh = new THREE.Mesh(
      bakeAndMerge([
        { geo: armTube, color: 0xf7eee0 },
        { geo: headShell, color: 0x6b4c3b, pos: [-0.24, 0.0, 0.40], rot: [0, 0.55, 0] },
      ]),
      this.mats.matteDessert,
    );
    armTube.dispose();
    headShell.dispose();
    armMesh.castShadow = false;
    tonearmGrp.add(armMesh);
    turntableRoot.add(tonearmGrp);

    // Cute tiny pastel mint status dot (no blinding neon!)
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x55d89e });
    const ledMesh = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), ledMat);
    ledMesh.position.set(0.39, 0.285, 0.29);
    turntableRoot.add(ledMesh);

    // 3 Cute Pastel Floating Musical Notes (♪ ♫) drifting cheerfully up & left from the mint record player!
    const noteSprites: Array<{ sp: THREE.Sprite; phase: number; baseX: number; speed: number }> = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i % 2 === 0 ? this.noteSingleTex : this.noteDoubleTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 8;
      const baseX = -0.38 - i * 0.12;
      sp.position.set(baseX, 0.46 + i * 0.22, 0.04);
      sp.scale.setScalar(0.24 + (i % 2) * 0.04);
      turntableRoot.add(sp);
      noteSprites.push({ sp, phase: i * 0.33, baseX, speed: 0.30 + (i % 2) * 0.05 });
    }

    // 5. Charming Back-Left ACNH Bakery Corner Props (1 draw call solid + 1 tiny crystal macaron dome!):
    // Terracotta tropical plant with hibiscus flower + pastel macaron tower under glass cloche + umbrella cup!
    const leftPropX = -Math.min(1.60, boardW * 0.37 + 0.16);
    const propParts: BakePart[] = [];

    // 5A. Sculpted terracotta pot with lush tropical leaves & tiny coral-pink hibiscus bloom
    const potX = leftPropX - 0.16;
    const potZ = ledgeZ - 0.04;
    const potGeo = new THREE.CylinderGeometry(0.16, 0.12, 0.22, 16);
    const potRim = new THREE.TorusGeometry(0.165, 0.025, 8, 16);
    const soilGeo = new THREE.CircleGeometry(0.145, 14);
    soilGeo.rotateX(-Math.PI / 2);
    const leafGeo = buildSculptedLeafletGeo(0.27, 0.115, 0.065);
    const hibGeo = new THREE.SphereGeometry(0.036, 8, 8);

    propParts.push({ geo: potGeo, color: 0xec9876, ao: [-0.11, 0.11, 0.85, 1.0], pos: [potX, 0.11, potZ] });
    propParts.push({ geo: potRim, color: 0xf4aa8c, pos: [potX, 0.215, potZ], rot: [Math.PI / 2, 0, 0] });
    propParts.push({ geo: soilGeo, color: 0x826048, pos: [potX, 0.218, potZ] });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.25;
      propParts.push({
        geo: leafGeo,
        color: k % 2 === 0 ? 0x3f9a45 : 0x62b04e,
        pos: [potX, 0.245 + (k % 2) * 0.055, potZ],
        rot: [0.16, a, 0.44 + (k % 2) * 0.12],
      });
    }
    // Cute coral-pink hibiscus flower perched atop the plant
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      propParts.push({
        geo: hibGeo,
        color: 0xff7ea4,
        pos: [potX + 0.05 + Math.cos(a) * 0.044, 0.365, potZ + 0.04 + Math.sin(a) * 0.044],
        scale: [1.0, 0.45, 1.0],
      });
    }
    propParts.push({ geo: hibGeo, color: 0xffe054, pos: [potX + 0.05, 0.376, potZ + 0.04], scale: [0.55, 0.55, 0.55] });

    // The regular's gift takes the flowerpot's place on the ledge.
    const pot = bakeAndMerge(propParts.splice(0));
    const display = new THREE.Mesh(pot, this.mats.matteDessert);
    display.castShadow = display.receiveShadow = true;
    env.add(display);
    let currentGift: GuestAnimalId | null = null;
    const setKeepsake = (id: GuestAnimalId | null) => {
      if (id === currentGift) return;
      if (display.geometry !== pot) display.geometry.dispose();
      currentGift = id;
      display.geometry = id ? buildGuestKeepsake(id) : pot;
      display.position.set(id ? potX : 0, 0, id ? potZ : 0);
      display.scale.setScalar(id ? 1.28 : 1);
    };

    // 5B. Miniature French Macaron Display Stand under Crystal Dome (signature patisserie hero prop!)
    const standX = leftPropX + 0.44;
    const standZ = ledgeZ + 0.03;
    const standFoot = new THREE.CylinderGeometry(0.11, 0.15, 0.09, 16);
    const standPlate = new THREE.CylinderGeometry(0.24, 0.22, 0.034, 20);
    const macGeo = turnCeramic([[0, -.022], [.052, -.022], [.067, -.013], [.061, 0],
      [.067, .012], [.052, .022], [0, .024]], 12);
    const macCream = new THREE.CylinderGeometry(0.067, 0.067, 0.010, 12, 1, true);
    propParts.push({ geo: standFoot, color: 0xf4dec4, ao: [-0.045, 0.045, 0.86, 1.0], pos: [standX, 0.045, standZ] });
    propParts.push({ geo: standPlate, color: 0xfffdf6, ao: [-0.017, 0.017, 0.88, 1.0], pos: [standX, 0.102, standZ] });
    const macSpecs: Array<[number, number, number, number]> = [
      [-0.072, 0.138, 0.042, 0xff82aa],
      [0.072, 0.138, 0.042, 0x6ee0be],
      [0.0, 0.138, -0.065, 0xffe066],
      [-0.032, 0.184, 0.008, 0xc098ff],
      [0.044, 0.184, -0.012, 0xffa878],
      [0.004, 0.228, 0.0, 0xff6e98],
    ];
    for (const [mx, my, mz, mCol] of macSpecs) {
      propParts.push({ geo: macGeo, color: mCol, pos: [standX + mx, my, standZ + mz] });
      propParts.push({ geo: macCream, color: 0xfffbf2, pos: [standX + mx, my, standZ + mz] });
    }

    // 5C. Cute cream ceramic jar holding pastel cocktail paper umbrellas tucked beside the macaron stand
    const jarX = leftPropX + 0.96;
    const jarZ = ledgeZ - 0.06;
    const jarGeo = turnCeramic([[0, -.10], [.072, -.10], [.094, -.07], [.093, .061],
      [.102, .09], [.095, .105], [.078, .101], [.072, .01], [0, .01]], 16);
    const umbConeGeo = turnCeramic([[.122, -.027], [.095, 0], [.028, .033], [0, .048]], 16);
    const skirt = umbConeGeo.attributes.position;
    for (let i = 0; i < skirt.count; i++) {
      if ((i % 17) % 2) skirt.setY(i, skirt.getY(i) - .011);
    }
    umbConeGeo.computeVertexNormals();
    const umbStickGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.28, 6);
    propParts.push({ geo: jarGeo, color: 0xfffaf0, ao: [-0.10, 0.10, 0.86, 1.0], pos: [jarX, 0.10, jarZ] });
    const jarStripe = turnCeramic([[.095, -.018], [.095, .014]], 16);
    propParts.push({ geo: jarStripe, color: 0x4dbca7, pos: [jarX, .12, jarZ] });
    const umbs = [
      { dx: -0.08, dy: 0.35, dz: 0.02, rx: 0.18, rz: 0.34, col: 0xffdf58 },
      { dx: 0.09, dy: 0.37, dz: -0.02, rx: -0.16, rz: -0.32, col: 0xff84aa },
      { dx: 0.0, dy: 0.40, dz: -0.03, rx: -0.20, rz: 0.06, col: 0x68dec0 },
    ];
    for (const u of umbs) {
      propParts.push({ geo: umbStickGeo, color: 0xdfb888, pos: [jarX + u.dx * 0.45, 0.24, jarZ + u.dz * 0.45], rot: [u.rx, 0, u.rz] });
      propParts.push({ geo: umbConeGeo, color: u.col, pos: [jarX + u.dx, u.dy, jarZ + u.dz], rot: [u.rx, 0, u.rz] });
    }

    // 5D. Butter-gold glass dome finial knob (corner pegs now live in each tabletop theme's custom 3D trim group!)
    const miniKnobGeo = new THREE.SphereGeometry(0.028, 10, 10);
    propParts.push({ geo: miniKnobGeo, color: 0xffe49e, pos: [standX, 0.415, standZ] });

    const propsMesh = new THREE.Mesh(bakeAndMerge(propParts), this.mats.matteDessert);
    propsMesh.castShadow = true;
    propsMesh.receiveShadow = true;
    env.add(propsMesh);

    // Crystal glass display dome over the pastel macaron tower!
    const miniDomePts = [
      new THREE.Vector2(0.215, 0.0),
      new THREE.Vector2(0.215, 0.12),
      new THREE.Vector2(0.185, 0.20),
      new THREE.Vector2(0.105, 0.265),
      new THREE.Vector2(0.001, 0.285),
    ];
    const miniDomeGeo = new THREE.LatheGeometry(miniDomePts, 20);
    const miniDomeMesh = new THREE.Mesh(miniDomeGeo, this.mats.frostedCloche);
    miniDomeMesh.position.set(standX, 0.118, standZ);
    miniDomeMesh.renderOrder = 3;
    env.add(miniDomeMesh);
    miniKnobGeo.dispose();

    potGeo.dispose();
    potRim.dispose();
    soilGeo.dispose();
    leafGeo.dispose();
    hibGeo.dispose();
    standFoot.dispose();
    standPlate.dispose();
    macGeo.dispose();
    macCream.dispose();
    jarStripe.dispose();
    jarGeo.dispose();
    umbConeGeo.dispose();
    umbStickGeo.dispose();

    // 6. Soft Airy Daylight Contact Shadows (grounds props, turntable, raised board & 3 hand tray seats in 1 draw call!)
    const contactGeo = mergeShadowQuads([
      { x: potX + 0.04, y: 0.005, z: potZ + 0.05, w: 0.44, d: 0.44 },
      { x: standX + 0.04, y: 0.005, z: standZ + 0.06, w: 0.56, d: 0.56 },
      { x: jarX + 0.03, y: 0.005, z: jarZ + 0.05, w: 0.30, d: 0.30 },
      { x: ttX + 0.06, y: 0.005, z: ttZ + 0.08, w: 1.38, d: 1.02 },
      // Soft grounding shadow strip under the raised chunky board slab!
      { x: 0.06, y: 0.002, z: boardD * 0.5 + 0.21, w: boardW + 0.44, d: 0.28 },
      { x: boardW * 0.5 + 0.21, y: 0.002, z: 0.05, w: 0.26, d: boardD + 0.38 },
      // Grounding contact pads directly beneath the 3 hand-tray seats on the widened cubby shelf!
      { x: -1.25, y: -0.088, z: dockZ + 0.03, w: 1.24, d: 0.98 },
      { x: 0.0, y: -0.088, z: dockZ + 0.03, w: 1.24, d: 0.98 },
      { x: 1.25, y: -0.088, z: dockZ + 0.03, w: 1.24, d: 0.98 },
    ]);
    const contactMesh = new THREE.Mesh(contactGeo, this.contactShadowMat);
    contactMesh.renderOrder = 1;
    env.add(contactMesh);

    // Smooth real-time animation loop for the spinning mint suitcase vinyl turntable, tonearm & floating ♪ ♫ notes!
    let spinSpeed = 1.85;
    let armAngle = 0.0;
    let noteClock = 0;

    const update = (dt: number, musicPlaying: boolean) => {
      noteClock += dt;
      const targetSpeed = musicPlaying ? 1.85 : 0.0;
      spinSpeed += (targetSpeed - spinSpeed) * Math.min(1, dt * 4.5);
      vinylMesh.rotation.y -= spinSpeed * dt;

      const targetArm = musicPlaying ? Math.sin(noteClock * 0.6) * 0.025 : -0.36;
      armAngle += (targetArm - armAngle) * Math.min(1, dt * 6.5);
      tonearmGrp.rotation.y = armAngle;

      ledMat.color.setHex(musicPlaying ? 0x55d89e : 0xc4b09a);

      for (const n of noteSprites) {
        if (!musicPlaying) {
          (n.sp.material as THREE.SpriteMaterial).opacity *= Math.exp(-8 * dt);
          continue;
        }
        const t = (noteClock * n.speed + n.phase) % 1.0;
        const fadeIn = Math.min(1, t / 0.18);
        const fadeOut = Math.max(0, 1 - Math.max(0, t - 0.68) / 0.32);
        n.sp.position.x = n.baseX - t * 0.28 + Math.sin(t * Math.PI * 2.4 + n.phase * 6.28) * 0.10;
        n.sp.position.y = 0.36 + t * 0.78;
        n.sp.position.z = 0.04 - t * 0.08;
        const sc = (0.19 + 0.10 * Math.sin(t * Math.PI)) * (1 + 0.05 * Math.sin(noteClock * 4.5));
        n.sp.scale.setScalar(sc);
        (n.sp.material as THREE.SpriteMaterial).opacity = fadeIn * fadeOut * 0.94;
      }
    };

    return {
      root: env,
      turntablePos: new THREE.Vector3(ttX, 0.28, ttZ),
      setKeepsake,
      setTableTheme,
      update,
      dispose() {
        if (display.geometry !== pot) pot.dispose();
        env.traverse(node => {
          if (node instanceof THREE.Mesh) node.geometry.dispose();
        });
        ledMat.dispose();
        for (const n of noteSprites) n.sp.material.dispose();
      },
    };
  }
}
