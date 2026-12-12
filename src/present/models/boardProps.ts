// Procedural 3D Animal Crossing: New Horizons (动森) Island Patisserie Cafe Architecture & Tactile Props!
// Matches our NB3 concept mockup (acnh_seaside_dessert_cafe_ui_v2):
// - Compact chunky 3-column big cells (CELL_STEP_X=1.34, TRAY_W=1.16) so every plate & dessert is extra plump & readable!
// - Natural pale birch wood main countertop framed by matte cream & pastel-mint mosaic tile border strips
// - Painted milk-cream vertical beadboard wood front wall + built-in pale birch 3-plate recessed hand shelf
// - HERO 3D SPINNING PASTEL-MINT PORTABLE SUITCASE VINYL TURNTABLE (open cream lid, carry handle, spinning cocoa-brown LP
//   with apricot-peach label, articulated tonearm that tracks when playing & parks when muted, floating pastel ♪ ♫ notes!)
// - Zero neon tubes, zero dark iron lanterns, zero greasy casino gold!

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeCanvas } from '../../platform/index';
import {
  bakeAndMerge,
  type BakePart,
  mergePlainParts,
  type PlainPart,
  type SalonMaterialBank,
  type TableThemeId,
} from '../look/materials';
import { buildSculptedLeafletGeo } from './acnhSculpt';
import { CoolerModelBank, type GiftBox3D, type PackBox3D } from './coolerBox3d';

export type { GiftBox3D, PackBox3D };

// Extra-chunky Animal Crossing 3-column cell dimensions (~35% larger visual footprint per tray on mobile portrait!)
export const CELL_STEP_X = 1.34;
export const CELL_STEP_Z = 1.14;
export const TRAY_W = 1.16;
export const TRAY_D = 0.92;
export const DOCK_OFFSET_Z = 1.18;
export const HAND_TRAY_Y = -0.082;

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
  setTableTheme(theme: TableThemeId): void;
  update(dt: number, musicPlaying: boolean): void;
}

export class BoardPropFactory {
  private readonly mats: SalonMaterialBank;
  private readonly trayBodyGeo: THREE.BufferGeometry;
  private readonly trayRimGeo: THREE.BufferGeometry;
  private readonly coasterGeo: THREE.BufferGeometry;
  private readonly coasterRimGeo: THREE.BufferGeometry;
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

    // 1. Theme-Reactive 2-Part Sculpted Serving Tray (planar-UV base + separate raised rim -> switches live with tabletop theme!)
    const trayShape = makeRoundedRectShape(TRAY_W, TRAY_D, 0.24);
    const trayBase = new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.058,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 12,
    });
    trayBase.rotateX(-Math.PI / 2);
    // Clean normalized top-down planar UVs across the entire tray so porcelain / Azulejo / driftwood / gingham maps crisply!
    const tPos = trayBase.attributes.position;
    const tUv = new Float32Array(tPos.count * 2);
    const fullW = TRAY_W + 0.036;
    const fullD = TRAY_D + 0.036;
    for (let i = 0; i < tPos.count; i++) {
      const u = THREE.MathUtils.clamp((tPos.getX(i) + fullW * 0.5) / fullW, 0, 1);
      const v = THREE.MathUtils.clamp((tPos.getZ(i) + fullD * 0.5) / fullD, 0, 1);
      tUv[i * 2] = u;
      tUv[i * 2 + 1] = 1 - v;
    }
    trayBase.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
    this.trayBodyGeo = trayBase;

    const rimShape = makeRoundedRectFrame(TRAY_W + 0.032, TRAY_D + 0.032, 0.255, 0.034);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.030,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.009,
      bevelSegments: 2,
      curveSegments: 10,
    });
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.translate(0, 0.048, 0);
    this.trayRimGeo = rimGeo;

    // 2. Soft carved pale-birch wooden pocket inside the main wooden board
    const cw = TRAY_W + 0.068;
    const cd = TRAY_D + 0.068;
    const cShape = makeRoundedRectShape(cw, cd, 0.16);
    const cGeo = new THREE.ExtrudeGeometry(cShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
      curveSegments: 10,
    });
    cGeo.rotateX(-Math.PI / 2);
    const cPos = cGeo.attributes.position;
    const cUv = cGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const u = THREE.MathUtils.clamp((cPos.getX(i) + cw * 0.5) / cw, 0, 1);
      const v = THREE.MathUtils.clamp((cPos.getZ(i) + cd * 0.5) / cd, 0, 1);
      cUv.setXY(i, u, v);
    }
    cUv.needsUpdate = true;
    this.coasterGeo = cGeo;

    // Soft sculpted wooden pocket lip (matte birch-wood instead of shiny gold!)
    const crShape = makeRoundedRectFrame(TRAY_W + 0.105, TRAY_D + 0.105, 0.175, 0.032);
    const crGeo = new THREE.ExtrudeGeometry(crShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.007,
      bevelSegments: 2,
      curveSegments: 10,
    });
    crGeo.rotateX(-Math.PI / 2);
    this.coasterRimGeo = crGeo;

    // 3. Cute Natural Birch Cake-Stand Cloche Lock + Biscuit-Cream Wooden Number Token
    const clocheBasePlate = new THREE.CylinderGeometry(0.44, 0.48, 0.056, 24);
    const clocheWoodRing = new THREE.TorusGeometry(0.44, 0.018, 8, 24);
    this.clocheBaseMergedGeo = bakeAndMerge([
      { geo: clocheBasePlate, color: 0xe6c394, ao: [-0.028, 0.028, 0.84, 1.0], pos: [0, 0.028, 0] },
      { geo: clocheWoodRing, color: 0xf4dcba, pos: [0, 0.056, 0], rot: [Math.PI / 2, 0, 0] },
    ]);
    clocheBasePlate.dispose();
    clocheWoodRing.dispose();

    const clochePts = [
      new THREE.Vector2(0.425, 0.0),
      new THREE.Vector2(0.425, 0.24),
      new THREE.Vector2(0.400, 0.36),
      new THREE.Vector2(0.320, 0.47),
      new THREE.Vector2(0.19, 0.54),
      new THREE.Vector2(0.058, 0.575),
      new THREE.Vector2(0.001, 0.58),
    ];
    this.clocheGeo = new THREE.LatheGeometry(clochePts, 28);
    this.clocheKnobGeo = new THREE.SphereGeometry(0.062, 14, 12);
    this.clocheCoinGeo = new THREE.CylinderGeometry(0.195, 0.205, 0.048, 24);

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
    root.add(base);
    return { root, base };
  }

  createMergedCoasterRims(positions: Array<[number, number]>): THREE.Mesh | null {
    if (positions.length === 0) return null;
    const parts: PlainPart[] = positions.map(([x, z]) => ({
      geo: this.coasterRimGeo,
      pos: [x, 0.002, z],
    }));
    const geo = mergePlainParts(parts);
    return new THREE.Mesh(geo, this.mats.gold);
  }

  createServingTray(): THREE.Group {
    const grp = new THREE.Group();
    const base = new THREE.Mesh(this.trayBodyGeo, this.mats.trayBody);
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);
    const rim = new THREE.Mesh(this.trayRimGeo, this.mats.trayRim);
    rim.castShadow = true;
    rim.receiveShadow = true;
    grp.add(rim);
    return grp;
  }

  createGiftBox(initialLayers: number): GiftBox3D {
    return this.coolerBank.createCoolerBox(initialLayers);
  }

  createClocheLock(needPacks: number): ClocheLock3D {
    const root = new THREE.Group();

    const basePlate = new THREE.Mesh(this.clocheBaseMergedGeo, this.mats.matteDessert);
    basePlate.castShadow = true;
    basePlate.receiveShadow = true;
    root.add(basePlate);

    // Cute chunky biscuit-cream wooden coin token inside cloche (replaces shiny casino gold coin!)
    const coinGrp = new THREE.Group();
    coinGrp.position.set(0, 0.17, 0.04);
    coinGrp.rotation.x = 0.52;
    const coinMesh = new THREE.Mesh(this.clocheCoinGeo, this.mats.gold);
    coinMesh.castShadow = true;
    coinMesh.receiveShadow = true;
    coinGrp.add(coinMesh);

    const badgeCanvas = makeCanvas(128, 128);
    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      transparent: true,
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    const badgeGeo = new THREE.CircleGeometry(0.184, 24);
    badgeGeo.rotateX(-Math.PI / 2);
    const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
    badgeMesh.position.y = 0.0255;
    coinGrp.add(badgeMesh);
    root.add(coinGrp);

    const dome = new THREE.Group();
    dome.position.y = 0.054;
    const glassMesh = new THREE.Mesh(this.clocheGeo, this.mats.frostedCloche);
    glassMesh.renderOrder = 3;
    dome.add(glassMesh);

    const knob = new THREE.Mesh(this.clocheKnobGeo, this.mats.gold);
    knob.position.y = 0.62;
    knob.castShadow = true;
    dome.add(knob);
    root.add(dome);

    const setRemaining = (rem: number) => {
      const ctx = badgeCanvas.getContext('2d')!;
      ctx.clearRect(0, 0, 128, 128);
      const grad = ctx.createRadialGradient(54, 48, 8, 64, 64, 56);
      grad.addColorStop(0, '#fffdf4');
      grad.addColorStop(0.75, '#f7e9cc');
      grad.addColorStop(1, '#e0c49a');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 6;
      ctx.strokeStyle = '#8ad2bd';
      ctx.beginPath();
      ctx.arc(64, 64, 50, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#6b4c3b';
      ctx.font = '800 66px "BrimBreezeRounded", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.max(0, rem)), 64, 67);
      badgeTex.needsUpdate = true;
    };
    setRemaining(needPacks);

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

    const barBackZ = -boardD * 0.5 - 1.08;
    // Upper counter terminates cleanly BEHIND the hand-tray zone (boardD*0.5 + 0.44), leaving generous +0.20 air gap
    // behind the 3 hand trays (whose rear rim sits at boardD*0.5 + 0.70) -> ZERO back-lip clipping!
    const barFrontZ = boardD * 0.5 + 0.44;
    const counterD = barFrontZ - barBackZ;
    const counterW = Math.max(24, boardW + 18);
    const counterCenterZ = (barBackZ + barFrontZ) * 0.5;

    // Spacious stepped lower hand-tray service deck extending generously past all 3 hand trays on ALL 4 sides!
    const dockZ = boardD * 0.5 + DOCK_OFFSET_Z;
    const shelfW = Math.max(boardW + 1.48, 5.56);
    const shelfD = 1.56; // spans [boardD*0.5 + 0.40, boardD*0.5 + 1.96] -> hand trays [0.70..1.66] sit 100% inside!
    const shelfFrontZ = dockZ + shelfD * 0.5;

    // 1. Main Theme-Textured Upper Countertop Deck
    const tileUnit = 2.4;
    const repX = counterW / tileUnit;
    const repZ = counterD / tileUnit;
    this.mats.tileCounter.map?.repeat.set(repX, repZ);
    this.mats.tileCounter.normalMap?.repeat.set(repX, repZ);
    this.mats.tileCounter.roughnessMap?.repeat.set(repX, repZ);

    const counterMesh = new THREE.Mesh(new THREE.BoxGeometry(counterW, 0.28, counterD), this.mats.tileCounter);
    counterMesh.position.set(0, -0.14, counterCenterZ);
    counterMesh.receiveShadow = true;
    env.add(counterMesh);

    // 2. Front Counter Skirt Wall (positioned smoothly beneath the spacious hand-service deck so counter feels solid!)
    const wallH = 14.0;
    this.mats.tileWall.map?.repeat.set(counterW / 2.2, 1.0);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(counterW, wallH, 0.52), this.mats.tileWall);
    frontWall.position.set(0, -0.18 - wallH * 0.5, shelfFrontZ - 0.26);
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

    // 3A. Main Counter Step Lip + Wide Non-Clipping Stepped Hand Service Deck (top flush at y = -0.102!)
    const frontTrimGeo = new THREE.BoxGeometry(counterW, 0.11, 0.14);
    const shelfGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(shelfW, shelfD, 0.20), {
      depth: 0.088,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 3,
      curveSegments: 12,
    });
    shelfGeo.rotateX(-Math.PI / 2);

    // Wide lower flank apron extending cleanly to left/right edges so no gap appears on widescreen desktop!
    const flankApronGeo = new THREE.BoxGeometry(counterW, 0.12, shelfD - 0.16);

    const outerWoodMerged = mergePlainParts([
      { geo: frontTrimGeo, pos: [0, -0.072, barFrontZ + 0.01] },
      { geo: shelfGeo, pos: [0, -0.204, dockZ] },
      { geo: flankApronGeo, pos: [0, -0.21, dockZ - 0.06] },
    ]);
    applyPlanarWoodUvs(outerWoodMerged, 3.2, 2.0);
    frontTrimGeo.dispose();
    shelfGeo.dispose();
    flankApronGeo.dispose();

    const outerWoodMesh = new THREE.Mesh(outerWoodMerged, this.mats.honeyWood);
    outerWoodMesh.receiveShadow = true;
    outerWoodMesh.castShadow = true;
    env.add(outerWoodMesh);

    // 3B. Chunky Beveled Carved Puzzle Board Slab sitting cleanly atop the main counter!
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
    boardSlabMesh.castShadow = true;
    env.add(boardSlabMesh);

    // Under-step shadow riser & shelf under-molding (clean recessed riser BEHIND hand trays, ZERO side pinch!)
    const riserBack = new THREE.BoxGeometry(counterW, 0.22, 0.14);
    const shelfUnder = new THREE.BoxGeometry(shelfW + 0.06, 0.10, shelfD - 0.06);
    const darkWoodMerged = mergePlainParts([
      { geo: riserBack, pos: [0, -0.15, barFrontZ - 0.03] },
      { geo: shelfUnder, pos: [0, -0.245, dockZ - 0.02] },
    ]);
    applyPlanarWoodUvs(darkWoodMerged, 2.6, 1.8);
    riserBack.dispose();
    shelfUnder.dispose();
    const darkWoodMesh = new THREE.Mesh(darkWoodMerged, this.mats.honeyWoodDark);
    darkWoodMesh.receiveShadow = true;
    darkWoodMesh.castShadow = true;
    env.add(darkWoodMesh);

    // 3C. FOUR GENUINELY DISTINCT 3D ARCHITECTURAL THEME TRIM GROUPS (breaks form homogeneity completely!)
    const buildThemeTrimGroup = (parts: BakePart[]): THREE.Group => {
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(bakeAndMerge(parts), this.mats.matteDessert);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
      return grp;
    };

    const bxEdge = matW * 0.5 + 0.02;
    const bzEdge = matD * 0.5 + 0.02;

    // Theme 1: Honey Wood — inlaid walnut corner pegs, classic bakery counter rail & subtle 3-slot hand guide strips!
    const honeyParts: BakePart[] = [];
    const pegGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.016, 12);
    const pegX = boardW * 0.5 + 0.085;
    const pegZ = boardD * 0.5 + 0.085;
    for (const [px, pz] of [[-pegX, -pegZ], [pegX, -pegZ], [-pegX, pegZ], [pegX, pegZ]]) {
      honeyParts.push({ geo: pegGeo, color: 0xb67b4b, pos: [px, 0.005, pz] });
    }
    const brassBeadGeo = new THREE.SphereGeometry(0.028, 10, 8);
    const frontRailGeo = new RoundedBoxGeometry(shelfW - 0.16, 0.042, 0.068, 2, 0.016);
    honeyParts.push({ geo: frontRailGeo, color: 0xc28a58, pos: [0, -0.095, shelfFrontZ - 0.06] });
    for (let k = -3; k <= 3; k++) {
      honeyParts.push({ geo: brassBeadGeo, color: 0xdca756, pos: [k * 0.72, -0.072, shelfFrontZ - 0.06] });
    }
    const slotMarkerGeo = new RoundedBoxGeometry(1.18, 0.008, 0.036, 1, 0.004);
    for (const sx of [-1.25, 0, 1.25]) {
      honeyParts.push({ geo: slotMarkerGeo, color: 0xb98252, pos: [sx, -0.099, dockZ + 0.52] });
    }
    const honeyTrimGrp = buildThemeTrimGroup(honeyParts);
    pegGeo.dispose();
    brassBeadGeo.dispose();
    frontRailGeo.dispose();
    slotMarkerGeo.dispose();

    // Theme 2: Mosaic Tile — 3D Terracotta Bullnose Coping Bricks framing board + counter + hand deck + Cobalt Corner Tiles!
    const mosaicParts: BakePart[] = [];
    const brickXGeo = new RoundedBoxGeometry(0.32, 0.056, 0.105, 2, 0.022);
    const brickZGeo = new RoundedBoxGeometry(0.105, 0.056, 0.32, 2, 0.022);
    const terracottaPalette = [0xc97859, 0xd48766, 0xbf6e50];
    // Board top & bottom terracotta bullnose border
    const nBX = Math.max(8, Math.round(matW / 0.35));
    for (let i = 0; i < nBX; i++) {
      const bx = -matW * 0.46 + (i / Math.max(1, nBX - 1)) * (matW * 0.92);
      const col = terracottaPalette[i % terracottaPalette.length];
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bx, -0.018, -bzEdge - 0.04] });
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bx, -0.018, bzEdge + 0.04] });
    }
    // Board left & right terracotta border
    const nBZ = Math.max(6, Math.round(matD / 0.35));
    for (let i = 0; i < nBZ; i++) {
      const bz = -matD * 0.44 + (i / Math.max(1, nBZ - 1)) * (matD * 0.88);
      const col = terracottaPalette[(i + 1) % terracottaPalette.length];
      mosaicParts.push({ geo: brickZGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [-bxEdge - 0.04, -0.018, bz] });
      mosaicParts.push({ geo: brickZGeo, color: col, ao: [-0.028, 0.028, 0.84, 1.0], pos: [bxEdge + 0.04, -0.018, bz] });
    }
    // Hand deck front terracotta coping stones
    const nShelfB = Math.max(10, Math.round((shelfW - 0.3) / 0.36));
    for (let i = 0; i < nShelfB; i++) {
      const sx = -(shelfW * 0.46) + (i / Math.max(1, nShelfB - 1)) * (shelfW * 0.92);
      const col = i % 3 === 1 ? 0x4b8e9a : terracottaPalette[i % terracottaPalette.length];
      mosaicParts.push({ geo: brickXGeo, color: col, ao: [-0.028, 0.028, 0.82, 1.0], pos: [sx, -0.098, shelfFrontZ - 0.05] });
    }
    // 4 raised Aegean cobalt & cream corner medallion tiles
    const medOuter = new RoundedBoxGeometry(0.18, 0.068, 0.18, 2, 0.025);
    const medInner = new RoundedBoxGeometry(0.10, 0.074, 0.10, 1, 0.014);
    for (const [mx, mz] of [[-bxEdge - 0.03, -bzEdge - 0.03], [bxEdge + 0.03, -bzEdge - 0.03], [-bxEdge - 0.03, bzEdge + 0.03], [bxEdge + 0.03, bzEdge + 0.03]]) {
      mosaicParts.push({ geo: medOuter, color: 0x3b7f92, pos: [mx, -0.014, mz] });
      mosaicParts.push({ geo: medInner, color: 0xe6d9c2, pos: [mx, -0.010, mz], rot: [0, Math.PI / 4, 0] });
    }
    // 3 Aegean ceramic tile placemat outlines under the hand trays
    const placeFrameGeo = new THREE.ExtrudeGeometry(makeRoundedRectFrame(1.24, 1.00, 0.22, 0.038), {
      depth: 0.008, bevelEnabled: false, curveSegments: 10,
    });
    placeFrameGeo.rotateX(-Math.PI / 2);
    for (const sx of [-1.25, 0, 1.25]) {
      mosaicParts.push({ geo: placeFrameGeo, color: 0x48929c, pos: [sx, -0.101, dockZ] });
    }
    const mosaicTrimGrp = buildThemeTrimGroup(mosaicParts);
    brickXGeo.dispose();
    brickZGeo.dispose();
    medOuter.dispose();
    medInner.dispose();
    placeFrameGeo.dispose();

    // Theme 3: White Driftwood — 3D Twisted Natural Hemp Rope Borders + Nautical Brass Studs + Coastal Shells on Hand Wings!
    const driftParts: BakePart[] = [];
    const ropeCoilGeo = new THREE.TorusGeometry(0.044, 0.022, 7, 10);
    const addRopeRun = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(4, Math.round(len / 0.095));
      const ang = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const rx = x0 + (x1 - x0) * u;
        const rz = z0 + (z1 - z0) * u;
        driftParts.push({
          geo: ropeCoilGeo,
          color: i % 2 === 0 ? 0xc4a678 : 0xb29264,
          pos: [rx, y, rz],
          rot: [0.38, ang, 0.48 + (i % 2) * 0.25],
          scale: [1.0, 0.85, 1.0],
        });
      }
    };
    // Rope framing all 4 sides of the puzzle board & front lip of hand deck!
    addRopeRun(-bxEdge - 0.03, bzEdge + 0.04, bxEdge + 0.03, bzEdge + 0.04, -0.016);
    addRopeRun(-bxEdge - 0.03, -bzEdge - 0.04, bxEdge + 0.03, -bzEdge - 0.04, -0.016);
    addRopeRun(-bxEdge - 0.04, -bzEdge, -bxEdge - 0.04, bzEdge, -0.016);
    addRopeRun(bxEdge + 0.04, -bzEdge, bxEdge + 0.04, bzEdge, -0.016);
    addRopeRun(-(shelfW * 0.47), shelfFrontZ - 0.055, shelfW * 0.47, shelfFrontZ - 0.055, -0.088);
    // 4 nautical weathered-brass corner mooring studs
    const cleatGeo = new THREE.CylinderGeometry(0.058, 0.068, 0.052, 12);
    const cleatCap = new THREE.SphereGeometry(0.042, 10, 8);
    for (const [cx, cz] of [[-bxEdge - 0.04, -bzEdge - 0.04], [bxEdge + 0.04, -bzEdge - 0.04], [-bxEdge - 0.04, bzEdge + 0.04], [bxEdge + 0.04, bzEdge + 0.04]]) {
      driftParts.push({ geo: cleatGeo, color: 0x6c8d98, pos: [cx, -0.004, cz] });
      driftParts.push({ geo: cleatCap, color: 0xd4a65a, pos: [cx, 0.022, cz] });
    }
    // Cute coastal sea-starfish & scallop shells resting cleanly on the spacious left & right hand-deck wings!
    const wingX = Math.min(shelfW * 0.5 - 0.36, 2.38);
    const starArmGeo = new THREE.ConeGeometry(0.048, 0.16, 7);
    starArmGeo.rotateX(Math.PI / 2);
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2 + 0.2;
      driftParts.push({
        geo: starArmGeo,
        color: 0xd98064,
        pos: [-wingX + Math.sin(ang) * 0.06, -0.084, dockZ + 0.08 + Math.cos(ang) * 0.06],
        rot: [0, ang, 0],
        scale: [1, 0.48, 1],
      });
    }
    const shellGeo = new THREE.SphereGeometry(0.11, 12, 8);
    driftParts.push({ geo: shellGeo, color: 0xe6c8b6, pos: [wingX, -0.082, dockZ - 0.06], scale: [1.1, 0.42, 0.95], rot: [0, -0.4, 0] });
    driftParts.push({ geo: shellGeo, color: 0x9ec4c8, pos: [wingX - 0.14, -0.086, dockZ + 0.24], scale: [0.85, 0.36, 0.85], rot: [0, 0.5, 0] });
    const driftTrimGrp = buildThemeTrimGroup(driftParts);
    ropeCoilGeo.dispose();
    cleatGeo.dispose();
    cleatCap.dispose();
    starArmGeo.dispose();
    shellGeo.dispose();

    // Theme 4: Rattan & Linen — 3D Segmented Tropical Bamboo Poles + Dark Node Rings + Scalloped Woven Linen Runner!
    const rattanParts: BakePart[] = [];
    const addBambooPole = (x0: number, z0: number, x1: number, z1: number, y: number, radius = 0.056) => {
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
    // Bamboo pole frame wrapping all 4 edges of the board + front of the spacious hand deck!
    addBambooPole(-bxEdge - 0.06, -bzEdge - 0.05, bxEdge + 0.06, -bzEdge - 0.05, -0.008, 0.056);
    addBambooPole(-bxEdge - 0.06, bzEdge + 0.05, bxEdge + 0.06, bzEdge + 0.05, -0.008, 0.056);
    addBambooPole(-bxEdge - 0.05, -bzEdge - 0.05, -bxEdge - 0.05, bzEdge + 0.05, -0.008, 0.056);
    addBambooPole(bxEdge + 0.05, -bzEdge - 0.05, bxEdge + 0.05, bzEdge + 0.05, -0.008, 0.056);
    addBambooPole(-shelfW * 0.49, shelfFrontZ - 0.05, shelfW * 0.49, shelfFrontZ - 0.05, -0.086, 0.062);

    // 4 upright corner bamboo posts with dark rattan lashings!
    const postGeo = new THREE.CylinderGeometry(0.072, 0.078, 0.16, 12);
    const lashGeo = new THREE.TorusGeometry(0.078, 0.018, 7, 12);
    lashGeo.rotateX(Math.PI / 2);
    for (const [px, pz] of [[-bxEdge - 0.05, -bzEdge - 0.05], [bxEdge + 0.05, -bzEdge - 0.05], [-bxEdge - 0.05, bzEdge + 0.05], [bxEdge + 0.05, bzEdge + 0.05]]) {
      rattanParts.push({ geo: postGeo, color: 0xb68a46, pos: [px, -0.004, pz] });
      rattanParts.push({ geo: lashGeo, color: 0x764c22, pos: [px, 0.016, pz] });
      rattanParts.push({ geo: lashGeo, color: 0x764c22, pos: [px, -0.022, pz] });
    }
    postGeo.dispose();
    lashGeo.dispose();

    // Cozy scalloped sage-linen runner cloth trim draped cleanly along the hand-deck front & framing the 3 hand slots!
    const runnerStripGeo = new RoundedBoxGeometry(4.24, 0.010, 1.18, 2, 0.005);
    rattanParts.push({ geo: runnerStripGeo, color: 0x9cb8a6, pos: [0, -0.100, dockZ] });
    const scallopGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.014, 12);
    for (let i = -9; i <= 9; i++) {
      rattanParts.push({
        geo: scallopGeo,
        color: i % 2 === 0 ? 0xd8cab0 : 0x8ea998,
        pos: [i * 0.22, -0.102, dockZ + 0.59],
      });
    }
    runnerStripGeo.dispose();
    scallopGeo.dispose();
    const rattanTrimGrp = buildThemeTrimGroup(rattanParts);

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
    const deckPanel = new THREE.BoxGeometry(0.96, 0.02, 0.68);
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
    const lidInner = new THREE.BoxGeometry(0.92, 0.62, 0.06);
    mintParts.push({ geo: lidInner, color: 0xfff8ea, ao: [-0.31, 0.31, 0.90, 1.0], pos: [0, 0.64, -0.34], rot: [-0.12, 0, 0] });

    // Tiny top clasp & 4 rubber suitcase feet
    const claspGeo = new THREE.BoxGeometry(0.14, 0.045, 0.055);
    mintParts.push({ geo: claspGeo, color: 0xe6c38d, pos: [0, 1.02, -0.43] });
    const footGeo = new THREE.CylinderGeometry(0.045, 0.052, 0.036, 10);
    for (const [fx, fz] of [[-0.40, -0.28], [0.40, -0.28], [-0.40, 0.28], [0.40, 0.28]]) {
      mintParts.push({ geo: footGeo, color: 0x7a5c4a, pos: [fx, 0.018, fz] });
    }

    // Adorable front milk-cream carry handle with warm birch brackets (iconic ACNH suitcase turntable detail!)
    const handleBar = new THREE.CylinderGeometry(0.024, 0.024, 0.34, 10);
    handleBar.rotateZ(Math.PI / 2);
    const handlePost = new THREE.BoxGeometry(0.042, 0.045, 0.085);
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
    baseBox.dispose();
    deckPanel.dispose();
    lidOuter.dispose();
    lidInner.dispose();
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
    vinylMesh.castShadow = true;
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
    armMesh.castShadow = true;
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

    // 5B. Miniature French Macaron Display Stand under Crystal Dome (signature patisserie hero prop!)
    const standX = leftPropX + 0.44;
    const standZ = ledgeZ + 0.03;
    const standFoot = new THREE.CylinderGeometry(0.11, 0.15, 0.09, 16);
    const standPlate = new THREE.CylinderGeometry(0.24, 0.22, 0.034, 20);
    const macGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.036, 14);
    const macCream = new THREE.CylinderGeometry(0.064, 0.064, 0.012, 14);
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
    const jarGeo = new THREE.CylinderGeometry(0.095, 0.085, 0.20, 14);
    const umbConeGeo = new THREE.ConeGeometry(0.12, 0.056, 10);
    const umbStickGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.28, 6);
    propParts.push({ geo: jarGeo, color: 0xfffaf0, ao: [-0.10, 0.10, 0.86, 1.0], pos: [jarX, 0.10, jarZ] });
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
      { x: 0.06, y: -0.004, z: boardD * 0.5 + 0.21, w: boardW + 0.44, d: 0.28 },
      { x: boardW * 0.5 + 0.21, y: -0.004, z: 0.05, w: 0.26, d: boardD + 0.38 },
      // Grounding contact pads directly beneath the 3 hand-tray seats on the spacious stepped deck!
      { x: -1.25, y: -0.098, z: dockZ + 0.03, w: 1.24, d: 0.98 },
      { x: 0.0, y: -0.098, z: dockZ + 0.03, w: 1.24, d: 0.98 },
      { x: 1.25, y: -0.098, z: dockZ + 0.03, w: 1.24, d: 0.98 },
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
      setTableTheme,
      update,
    };
  }
}
