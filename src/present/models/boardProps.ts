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
} from '../look/materials';
import { buildSculptedLeafletGeo, getHempRopeTextures, mergeSculptedGeos } from './acnhSculpt';

// Extra-chunky Animal Crossing 3-column cell dimensions (~35% larger visual footprint per tray on mobile portrait!)
export const CELL_STEP_X = 1.34;
export const CELL_STEP_Z = 1.14;
export const TRAY_W = 1.16;
export const TRAY_D = 0.92;
export const DOCK_OFFSET_Z = 1.10;
export const HAND_TRAY_Y = -0.09;

/** 6 generously spaced dessert/drink slot coordinates inside a plump milk-white ceramic tray. */
export const SLOT_OFFSETS: readonly [number, number][] = [
  [-0.335, -0.205],
  [0.0, -0.205],
  [0.335, -0.205],
  [-0.335, 0.205],
  [0.0, 0.205],
  [0.335, 0.205],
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

export interface GiftBox3D {
  root: THREE.Group;
  lid: THREE.Group;
  ribbonLayers: THREE.Group[];
  setLayers(layers: number): void;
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
  update(dt: number, musicPlaying: boolean): void;
}

export class BoardPropFactory {
  private readonly mats: SalonMaterialBank;
  private readonly trayBodyMergedGeo: THREE.BufferGeometry;
  private readonly trayRimGeo: THREE.BufferGeometry;
  private readonly coasterGeo: THREE.BufferGeometry;
  private readonly coasterRimGeo: THREE.BufferGeometry;
  private readonly clocheBaseMergedGeo: THREE.BufferGeometry;
  private readonly clocheGeo: THREE.BufferGeometry;
  private readonly clocheKnobGeo: THREE.BufferGeometry;
  private readonly clocheCoinGeo: THREE.BufferGeometry;
  private readonly boxBodyGeo: THREE.BufferGeometry;
  private readonly boxLidGeo: THREE.BufferGeometry;
  private readonly boxLayer0Geo: THREE.BufferGeometry;
  private readonly boxLayer1Geo: THREE.BufferGeometry;
  private readonly boxLayer2Geo: THREE.BufferGeometry;
  private readonly ribbonPinkMat: THREE.MeshStandardMaterial;
  private readonly ribbonMintMat: THREE.MeshStandardMaterial;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly noteSingleTex: THREE.CanvasTexture;
  private readonly noteDoubleTex: THREE.CanvasTexture;

  constructor(mats: SalonMaterialBank) {
    this.mats = mats;
    this.noteSingleTex = createMusicNoteTexture(false);
    this.noteDoubleTex = createMusicNoteTexture(true);

    // 1. Plump matte milk-white ceramic serving plate with 6 soft sunken circular wells (matches NB3 mockup!)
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

    const wellDisc = new THREE.CircleGeometry(0.128, 18);
    wellDisc.rotateX(-Math.PI / 2);
    const slotRing = new THREE.RingGeometry(0.126, 0.146, 18);
    slotRing.rotateX(-Math.PI / 2);

    const trayParts: BakePart[] = [{ geo: trayBase, color: 0xf7f2ea, ao: [-0.018, 0.076, 0.88, 1.0] }];
    for (const [sx, sz] of SLOT_OFFSETS) {
      trayParts.push({ geo: wellDisc, color: 0xf5efe6, pos: [sx, 0.0755, sz] });
      trayParts.push({ geo: slotRing, color: 0xe7dfd2, pos: [sx, 0.0765, sz] });
    }
    this.trayBodyMergedGeo = bakeAndMerge(trayParts);
    trayBase.dispose();
    wellDisc.dispose();
    slotRing.dispose();

    const rimShape = makeRoundedRectFrame(TRAY_W + 0.024, TRAY_D + 0.024, 0.25, 0.028);
    const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 12,
    });
    rimGeo.rotateX(-Math.PI / 2);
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

    // 4. Tactile ACNH Sleek Low-Profile Turquoise & Cream-Birch Beach Ice Cooler bound with 1–3 Natural Hemp Ropes
    const bw = 0.96;
    const bd = 0.74;
    const bh = 0.34;
    const rawBody = new RoundedBoxGeometry(bw, bh, bd, 3, 0.064);
    const rawBottomBand = new RoundedBoxGeometry(bw + 0.022, 0.076, bd + 0.022, 2, 0.028);
    const rawLatchPlate = new RoundedBoxGeometry(0.24, 0.095, 0.048, 2, 0.020);
    const rawLatchBar = new RoundedBoxGeometry(0.18, 0.036, 0.068, 2, 0.014);
    const rawSideGrip = new RoundedBoxGeometry(0.046, 0.062, 0.22, 2, 0.018);
    this.boxBodyGeo = bakeAndMerge([
      { geo: rawBody, color: 0x35b3a7, ao: [-bh / 2, bh / 2, 0.85, 1.0] },
      { geo: rawBottomBand, color: 0xf4dec0, pos: [0, -bh / 2 + 0.044, 0], ao: [-0.04, 0.04, 0.88, 1.0] },
      { geo: rawLatchPlate, color: 0x258f86, pos: [0, 0.02, bd / 2 + 0.012] },
      { geo: rawLatchBar, color: 0xfff8ec, pos: [0, 0.018, bd / 2 + 0.030] },
      { geo: rawSideGrip, color: 0xefd5ad, pos: [-bw / 2 - 0.014, 0.03, 0] },
      { geo: rawSideGrip, color: 0xefd5ad, pos: [bw / 2 + 0.014, 0.03, 0] },
    ]);
    rawBody.dispose();
    rawBottomBand.dispose();
    rawLatchPlate.dispose();
    rawLatchBar.dispose();
    rawSideGrip.dispose();

    const rawLid = new RoundedBoxGeometry(bw + 0.052, 0.115, bd + 0.052, 3, 0.044);
    const rawLidInlay = new RoundedBoxGeometry(bw - 0.14, 0.024, bd - 0.14, 2, 0.012);
    const rawGasket = new RoundedBoxGeometry(bw + 0.058, 0.022, bd + 0.058, 2, 0.01);
    this.boxLidGeo = bakeAndMerge([
      { geo: rawLid, color: 0xfff4df, ao: [-0.058, 0.058, 0.90, 1.0] },
      { geo: rawLidInlay, color: 0x67cfc4, pos: [0, 0.054, 0] },
      { geo: rawGasket, color: 0x248b83, pos: [0, -0.046, 0] },
    ]);
    rawLid.dispose();
    rawLidInlay.dispose();
    rawGasket.dispose();

    // Layer 0 (final hemp rope): Chunky horizontal & center natural braided hemp cord + sailor knot on top (preserving UVs!)
    const ropeCross = new RoundedBoxGeometry(bw + 0.090, 0.062, 0.068, 2, 0.026);
    ropeCross.translate(0, bh + 0.044, 0);
    const ropeFront = new RoundedBoxGeometry(0.068, bh + 0.14, bd + 0.088, 2, 0.026);
    ropeFront.translate(0, (bh + 0.08) / 2, 0);
    const knotCore = new THREE.SphereGeometry(0.048, 10, 10);
    knotCore.scale(1.35, 0.72, 1.05);
    knotCore.translate(0, bh + 0.098, 0);
    const knotLoopL = new THREE.TorusGeometry(0.066, 0.025, 8, 16);
    knotLoopL.scale(1.05, 0.82, 0.85);
    knotLoopL.rotateX(Math.PI / 2);
    knotLoopL.rotateY(0.18);
    knotLoopL.rotateZ(0.2);
    knotLoopL.translate(-0.066, bh + 0.096, 0);
    const knotLoopR = new THREE.TorusGeometry(0.066, 0.025, 8, 16);
    knotLoopR.scale(1.05, 0.82, 0.85);
    knotLoopR.rotateX(Math.PI / 2);
    knotLoopR.rotateY(-0.18);
    knotLoopR.rotateZ(-0.2);
    knotLoopR.translate(0.066, bh + 0.096, 0);
    this.boxLayer0Geo = mergeSculptedGeos([ropeCross, ropeFront, knotCore, knotLoopL, knotLoopR]);
    ropeCross.dispose();
    ropeFront.dispose();
    knotLoopL.dispose();
    knotLoopR.dispose();
    knotCore.dispose();

    // Layer 1 (2nd rope): Twin heavy vertical braided side hemp straps wrapping the cooler left & right (preserving UVs!)
    const strapL = new RoundedBoxGeometry(0.072, bh + 0.148, bd + 0.096, 2, 0.028);
    strapL.translate(-0.26, (bh + 0.08) / 2, 0);
    const strapR = new RoundedBoxGeometry(0.072, bh + 0.148, bd + 0.096, 2, 0.028);
    strapR.translate(0.26, (bh + 0.08) / 2, 0);
    this.boxLayer1Geo = mergeSculptedGeos([strapL, strapR]);
    strapL.dispose();
    strapR.dispose();

    // Layer 2 (3rd rope): Thick waist hemp lashing + terracotta marine wood buckle seal
    const bellyGeo = new RoundedBoxGeometry(bw + 0.100, 0.082, bd + 0.100, 2, 0.032);
    const sealGeo = new THREE.CylinderGeometry(0.095, 0.102, 0.034, 16);
    this.boxLayer2Geo = bakeAndMerge([
      { geo: bellyGeo, color: 0xc89f69, pos: [0, bh * 0.48, 0] },
      { geo: sealGeo, color: 0xe68462, pos: [0, bh + 0.122, 0] },
    ]);
    bellyGeo.dispose();
    sealGeo.dispose();

    // Warm sun-bleached braided beach hemp rope materials with woven normalMap (ZERO untextured bars!)
    const ropeTex = getHempRopeTextures();
    this.ribbonPinkMat = new THREE.MeshStandardMaterial({
      map: ropeTex.map,
      normalMap: ropeTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0xf4dcba,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.24,
    });
    this.ribbonMintMat = new THREE.MeshStandardMaterial({
      map: ropeTex.map,
      normalMap: ropeTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0xe4c294,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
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
    const base = new THREE.Mesh(this.trayBodyMergedGeo, this.mats.trayPorcelain);
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);

    const rim = new THREE.Mesh(this.trayRimGeo, this.mats.roseGold);
    rim.position.y = 0.048;
    rim.castShadow = true;
    grp.add(rim);

    return grp;
  }

  createGiftBox(initialLayers: number): GiftBox3D {
    const root = new THREE.Group();
    const bh = 0.37;

    const body = new THREE.Mesh(this.boxBodyGeo, this.mats.matteDessert);
    body.position.y = bh / 2 + 0.01;
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const lid = new THREE.Group();
    lid.position.y = bh + 0.01;
    const lidMesh = new THREE.Mesh(this.boxLidGeo, this.mats.matteDessert);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    lid.add(lidMesh);
    root.add(lid);

    const layer0 = new THREE.Group();
    layer0.add(new THREE.Mesh(this.boxLayer0Geo, this.ribbonPinkMat));
    root.add(layer0);

    const layer1 = new THREE.Group();
    layer1.add(new THREE.Mesh(this.boxLayer1Geo, this.ribbonMintMat));
    root.add(layer1);

    const layer2 = new THREE.Group();
    layer2.add(new THREE.Mesh(this.boxLayer2Geo, this.mats.matteDessert));
    root.add(layer2);

    const ribbonLayers = [layer0, layer1, layer2];
    const setLayers = (n: number) => {
      for (let i = 0; i < 3; i++) ribbonLayers[i].visible = i < n;
    };
    setLayers(initialLayers);

    return { root, lid, ribbonLayers, setLayers };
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

  createPackBox(accentHex: string): { root: THREE.Group; lid: THREE.Group } {
    // Beach-bar chilled serving carrier (wooden coaster caddy + accent stripe + mint leaf, ZERO takeaway bow!)
    const root = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xf6e6cc, roughness: 0.68 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x35b3a6, roughness: 0.54 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      roughness: 0.50,
      metalness: 0.0,
    });

    const body = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.34, 0.76, 2, 0.05), woodMat);
    body.position.y = 0.18;
    body.castShadow = true;
    root.add(body);

    const band = new THREE.Mesh(new RoundedBoxGeometry(0.99, 0.10, 0.79, 2, 0.025), accentMat);
    band.position.y = 0.17;
    root.add(band);

    const lid = new THREE.Group();
    lid.position.y = 0.38;
    lid.add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.09, 0.82, 2, 0.03), tealMat));
    const coasterBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16), woodMat);
    coasterBadge.position.y = 0.055;
    lid.add(coasterBadge);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5cc97a, roughness: 0.52 });
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), leafMat);
    leaf.scale.set(1.45, 0.35, 0.82);
    leaf.position.set(0.03, 0.09, 0);
    leaf.rotation.z = 0.24;
    lid.add(leaf);
    root.add(lid);

    return { root, lid };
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
    const barFrontZ = boardD * 0.5 + 0.58;
    const counterD = barFrontZ - barBackZ;
    const counterW = Math.max(24, boardW + 18);
    const counterCenterZ = (barBackZ + barFrontZ) * 0.5;

    const dockW = 3.92;
    const dockZ = boardD * 0.5 + DOCK_OFFSET_Z;

    // 1. Matte Cream & Pastel-Mint Mosaic Tile Base Countertop (shows crisply along the back & front edges like NB3 mockup!)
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

    // 2. Painted Milk-Cream Vertical Beadboard Wood Front Wall (seamless to bottom edge!)
    const wallH = 14.0;
    this.mats.tileWall.map?.repeat.set(counterW / 2.2, 1.0);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(counterW, wallH, 0.52), this.mats.tileWall);
    frontWall.position.set(0, -0.06 - wallH * 0.5, barFrontZ - 0.14);
    frontWall.receiveShadow = true;
    env.add(frontWall);

    // Helper: generates seamless horizontal Japanese wood-grain planar UVs on merged wood geometries!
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

    // 3A. Outer Sunlit Rosy-Peach Oak Countertop Plank, Front Counter Lip & Hand Tray Shelf!
    const woodBandD = boardD + 0.68;
    const woodBandGeo = new THREE.BoxGeometry(counterW, 0.032, woodBandD);
    const frontTrimGeo = new THREE.BoxGeometry(counterW, 0.12, 0.22);
    const shelfGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(dockW + 0.18, 1.18, 0.12), {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 8,
    });
    shelfGeo.rotateX(-Math.PI / 2);

    const outerWoodMerged = mergePlainParts([
      { geo: woodBandGeo, pos: [0, -0.044, -0.02] },
      { geo: frontTrimGeo, pos: [0, -0.088, barFrontZ + 0.04] },
      { geo: shelfGeo, pos: [0, -0.17, dockZ] },
    ]);
    applyPlanarWoodUvs(outerWoodMerged, 3.2, 2.0);
    woodBandGeo.dispose();
    frontTrimGeo.dispose();
    shelfGeo.dispose();

    const outerWoodMesh = new THREE.Mesh(outerWoodMerged, this.mats.honeyWood);
    outerWoodMesh.receiveShadow = true;
    outerWoodMesh.castShadow = true;
    env.add(outerWoodMesh);

    // 3B. Separate Chunky Beveled Creamy-Maple Carved Puzzle Tray Board sitting cleanly atop the oak counter!
    // Matches NB3 ACNH concept art: brighter clean pale-cream maple with thick rounded front lip casting a soft drop shadow!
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

    // Warm rosy-peach oak recessed shelf niche back & side walls (clean freshly sanded wood cubby!)
    const nicheBack = new THREE.BoxGeometry(dockW + 0.16, 0.56, 0.18);
    const nicheSide = new THREE.BoxGeometry(0.14, 0.44, 1.24);
    const shelfUnder = new THREE.BoxGeometry(dockW + 0.08, 0.09, 1.12);
    const darkWoodMerged = mergePlainParts([
      { geo: nicheBack, pos: [0, -0.24, barFrontZ + 0.06] },
      { geo: nicheSide, pos: [-dockW * 0.5 - 0.06, -0.18, dockZ - 0.02] },
      { geo: nicheSide, pos: [dockW * 0.5 + 0.06, -0.18, dockZ - 0.02] },
      { geo: shelfUnder, pos: [0, -0.22, dockZ - 0.02] },
    ]);
    applyPlanarWoodUvs(darkWoodMerged, 2.6, 1.8);
    nicheBack.dispose();
    nicheSide.dispose();
    shelfUnder.dispose();
    const darkWoodMesh = new THREE.Mesh(darkWoodMerged, this.mats.honeyWoodDark);
    darkWoodMesh.receiveShadow = true;
    darkWoodMesh.castShadow = true;
    env.add(darkWoodMesh);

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

    // 5D. Cute inlaid pastel-mint maple corner pegs + butter-gold glass dome finial knob
    const pegGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.012, 12);
    const pegX = boardW * 0.5 + 0.075;
    const pegZ = boardD * 0.5 + 0.075;
    for (const [px, pz] of [[-pegX, -pegZ], [pegX, -pegZ], [-pegX, pegZ], [pegX, pegZ]]) {
      propParts.push({ geo: pegGeo, color: 0xd9a26e, pos: [px, 0.004, pz] });
    }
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
    pegGeo.dispose();

    // 6. Soft Airy Daylight Contact Shadows (grounds props, turntable & raised maple board cleanly in 1 draw call!)
    const contactGeo = mergeShadowQuads([
      { x: potX + 0.04, y: 0.005, z: potZ + 0.05, w: 0.44, d: 0.44 },
      { x: standX + 0.04, y: 0.005, z: standZ + 0.06, w: 0.56, d: 0.56 },
      { x: jarX + 0.03, y: 0.005, z: jarZ + 0.05, w: 0.30, d: 0.30 },
      { x: ttX + 0.06, y: 0.005, z: ttZ + 0.08, w: 1.38, d: 1.02 },
      // Soft grounding shadow strip under the raised chunky creamy-maple board slab!
      { x: 0.06, y: -0.004, z: boardD * 0.5 + 0.21, w: boardW + 0.44, d: 0.28 },
      { x: boardW * 0.5 + 0.21, y: -0.004, z: 0.05, w: 0.26, d: boardD + 0.38 },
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
      update,
    };
  }
}
