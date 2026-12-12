// Animal Crossing: New Horizons (动森) High-Craft Botanical Island Vista & 4-Mood Dynamic Weather/Time Pass!
// Features:
// - Sculpted 3D ACNH Coconut Palm Trees (ringed curved bark trunk, 9 feather-notched V-folded arched fronds in 2 tiers,
//   center sprout, 3 capped coconuts) + Botanical Textured Peach Fruit Trees (forked trunk, 18-lobe leaf-textured
//   canopy crown — ZERO bare cheap balls! — 5 heart-cleft blush peaches with twin leaves, grassy hillock & daisies)
// - Pastel mint-and-cream striped scalloped beach cafe awning valance
// - Smooth real-time cross-fading GLSL Sky, Puffy Clouds, Sunset Sun, Crescent Moon, Twinkling Stars + Shooting Stars,
//   Turquoise/Moonlit Ocean, Animated Raindrop Ripples & Live 3D Rain / Sakura Petals / Fireflies!

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeCanvas } from '../../platform/index';
import {
  bakeAndMerge,
  type BakePart,
  type SalonMaterialBank,
} from './materials';
import type { BlendedWeather } from './weather';
import {
  buildAcnhWildflowerGeo,
  buildSculptedAcnhSailboat,
  buildSculptedAcnhTerracePair,
  buildSculptedAcnhTreeCrownGeo,
  buildSculptedCoastalBoulderGeo,
  buildSculptedHardwoodTrunkGeo,
  buildSculptedHeartPeachGeo,
  buildSculptedLeafletGeo,
  buildSculptedPalmFrondGeos,
  buildSculptedPalmTrunkGeo,
  buildSculptedTropicalBushGeo,
  getAcnhCliffTextures,
  getAcnhFoliageTextures,
  getAcnhTurfTextures,
  getPalmBarkTextures,
  getPalmLeafletTextures,
  makeAcnhMat,
  mergeSculptedGeos,
  placeSculptedGeo,
} from '../models/acnhSculpt';
import { createSpinningWindmillRig, createVistaLandmarkMesh } from '../models/vistaLandmarks3d';

import { buildBambooCove, type BambooCoveSharedMats } from '../models/bambooCove';

export type VistaThemeId = 'palm_cove' | 'sakura_lighthouse' | 'coral_windmill' | 'bamboo_cove';

const CHAPTER_VISTAS: readonly VistaThemeId[] = [
  'palm_cove',
  'sakura_lighthouse',
  'coral_windmill',
];
export const VISTA_THEME_ORDER: readonly VistaThemeId[] = [...CHAPTER_VISTAS, 'bamboo_cove'];

export const VISTA_THEME_LABELS: Record<VistaThemeId, string> = {
  palm_cove: '椰林帆影湾',
  sakura_lighthouse: '灯塔樱花堤',
  coral_windmill: '珊瑚风车礁',
  bamboo_cove: '竹影茶湾',
};

export function defaultVistaForLevel(levelId: number): VistaThemeId {
  if (levelId > 0 && levelId % 6 === 0) return 'bamboo_cove';
  const ch = Math.floor((Math.max(1, levelId) - 1) / 5);
  return CHAPTER_VISTAS[ch % CHAPTER_VISTAS.length] ?? 'palm_cove';
}

/** Weld lighting across the duplicated seam and triangle vertices of the sculpted crown.
 * Preserve the original per-lobe UVs so blossoms don't stretch at the seam. */
function softenFoliage(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, normal } = geo.attributes;
  const sums = new Map<string, THREE.Vector3>();
  const refs: THREE.Vector3[] = [];
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 1e5)).join(',');
    let n = sums.get(key);
    if (!n) sums.set(key, n = new THREE.Vector3());
    n.x += normal.getX(i);
    n.y += normal.getY(i);
    n.z += normal.getZ(i);
    refs.push(n);
  }
  sums.forEach(n => n.normalize());
  refs.forEach((n, i) => normal.setXYZ(i, n.x, n.y, n.z));
  return geo;
}

/** An eroded sandstone bridge. The tilted strata use the bluff's existing
 * hand-painted albedo and normal maps, so the whole coastline draws together. */
function sculptSeaArch(): THREE.BufferGeometry {
  const pos: number[] = [], colors: number[] = [], uv: number[] = [], idx: number[] = [];
  const rings = 26, sides = 10;
  for (let i = 0; i <= rings; i++) {
    const t = Math.PI * i / rings;
    const c = Math.cos(t), s = Math.sin(t);
    const foot = Math.pow(1 - s, 3);
    const width = 0.243 + 0.121 * foot + 0.028 * Math.sin(t*7) + 0.025 * c;
    for (let j = 0; j < sides; j++) {
      const a = j * 2 * Math.PI / sides;
      const r = width * (1 + 0.085*Math.sin(3*a + 8*t) + 0.04*Math.sin(5*a - 6*t));
      const u = r * Math.cos(a);
      const x = -0.34 + 0.92*c + 0.095*s*s + c*u;
      const y = -1.40 + 1.29*s + 0.06*Math.sin(4*t) + s*u;
      const z = 0.04 + Math.sin(a)*r*1.35 + 0.1*Math.sin(t*3);
      pos.push(x, y, z);
      uv.push(x*0.29, (y + 0.085*x + 0.022*Math.sin(x*6))*1.45);
      const lit = 0.78 + 0.17*Math.cos(a) + 0.05*s - 0.12*foot;
      colors.push(lit*1.09, lit*0.84, lit*0.79);
      if (i < rings) {
        const p = i*sides + j, q = i*sides + (j+1)%sides;
        idx.push(p, p+sides, q, q, p+sides, q+sides);
      }
    }
  }
  const last = sides * rings;
  for (let j = 1; j < sides-1; j++) idx.push(0,j,j+1, last,last+j+1,last+j);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A stitched silk balloon with a gathered neck and four load lines to the wicker basket. */
function sculptBalloon(): THREE.BufferGeometry {
  const profile = [
    [0, -.064], [.082, -.064], [.088, -.021], [.157, .046],
    [.244, .135], [.289, .25], [.28, .357], [.221, .465],
    [.128, .535], [.056, .554], [0, .558],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const segments = 32;
  const skin = new THREE.LatheGeometry(profile, segments);
  const p = skin.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const seam = Math.floor(i / profile.length) % 4 === 0;
    const k = seam ? 0.928 : 1;
    p.setXYZ(i, p.getX(i)*k, p.getY(i), p.getZ(i)*k);
  }
  skin.computeVertexNormals();
  const fabric = skin.toNonIndexed();
  skin.dispose();
  const panels = [0xff7759, 0xffedb4, 0x2acdba, 0xffedb4].map(c => new THREE.Color(c));
  const { position, uv } = fabric.attributes;
  const rgb = new THREE.BufferAttribute(new Float32Array(position.count*3), 3);
  for (let i = 0; i < position.count; i++) {
    const panel = Math.floor(i / (6*(profile.length-1)*4));
    const col = panels[panel%4];
    const light = (0.84 + 0.19*uv.getY(i)) * (0.86 + 0.14*Math.abs(Math.sin(uv.getX(i)*8*Math.PI)));
    rgb.setXYZ(i, col.r*light, col.g*light, col.b*light);
  }
  fabric.setAttribute('color', rgb);
  const basket = new THREE.LatheGeometry([
    new THREE.Vector2(0,-.244), new THREE.Vector2(.053,-.244), new THREE.Vector2(.062,-.23),
    new THREE.Vector2(.076,-.149), new THREE.Vector2(0,-.149),
  ], 10);
  const rim = new THREE.TorusGeometry(.074, .012, 4, 10).rotateX(Math.PI/2);
  const line = new THREE.CylinderGeometry(.007, .007, .168, 4, 1, true);
  const parts: BakePart[] = [
    { geo: basket, color: 0xda8f45, ao: [-.244, -.15, .72, 1] },
    { geo: rim, color: 0xffdb7a, pos: [0, -.155, 0] },
    { geo: rim, color: 0xad6035, pos: [0, -.061, 0] },
  ];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    parts.push({ geo: line, color: 0x944724, pos: [x*.064,-.086,z*.043], rot: [z*.08, 0, -x*.17] });
  }
  const rig = bakeAndMerge(parts);
  const merged = mergeSculptedGeos([fabric, rig]);
  for (const g of [fabric, rig, basket, rim, line]) g.dispose();
  return merged;
}

interface IslandClusterRig {
  root: THREE.Group;
  palmCrown: THREE.Group;
}

interface IslandSharedMats {
  matteMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  cliffMat: THREE.MeshStandardMaterial;
  turfMat: THREE.MeshStandardMaterial;
  palmBarkMat: THREE.MeshStandardMaterial;
  palmLeafHighMat: THREE.MeshStandardMaterial;
}

/** Builds ONE rich multi-tier sculpted ACNH coastal cove cluster batched into just 9 draw calls (ZERO visual loss!):
 *  - Dual-tier terraced terracotta bluff + plush rolled clover turf + curving golden sand spit + coastal boulders
 *  - Ruffled leaf-textured tropical hibiscus bushes + cupped 5-petal island hibiscus blooms + miniature mooring post
 *  - Lush 11-frond swaying Coconut Palm (broader overlapping V-folded backlit fronds, dimpled coconuts & ringed trunk)
 *  - Curved root-flared Y-forked Peach Tree with 13-lobe fluffy leaf canopy & 5 continuous sculpted heart-cleft peaches!
 */
function buildRichAcnhIslandCluster(
  dir: 1 | -1,
  shared: IslandSharedMats,
): IslandClusterRig {
  const group = new THREE.Group();
  const solidParts: BakePart[] = [];
  const vertexSolidGeos: THREE.BufferGeometry[] = [];

  // ── 1. Dual-Tier Sculpted ACNH Terraced Coastal Headland (batched: 1 cliff DC + 1 turf DC!) ──
  const mainTier = buildSculptedAcnhTerracePair(1.78, 1.36, 0.36, 10, dir > 0 ? 5 : 13);
  const upperTier = buildSculptedAcnhTerracePair(1.16, 0.88, 0.42, 8, dir > 0 ? 11 : 21);

  const cMain = placeSculptedGeo(mainTier.cliffGeo, [-dir * 0.55, -1.72, -0.35]);
  const cUpper = placeSculptedGeo(upperTier.cliffGeo, [-dir * 1.18, -1.52, -0.96]);
  group.add(new THREE.Mesh(mergeSculptedGeos([cMain, cUpper]), shared.cliffMat));
  mainTier.cliffGeo.dispose();
  upperTier.cliffGeo.dispose();
  cMain.dispose();
  cUpper.dispose();

  const tMain = placeSculptedGeo(mainTier.turfGeo, [-dir * 0.55, -1.72, -0.35]);
  const tUpper = placeSculptedGeo(upperTier.turfGeo, [-dir * 1.18, -1.52, -0.96]);
  group.add(new THREE.Mesh(mergeSculptedGeos([tMain, tUpper]), shared.turfMat));
  mainTier.turfGeo.dispose();
  upperTier.turfGeo.dispose();
  tMain.dispose();
  tUpper.dispose();

  // Smooth sculpted golden sand beach apron + curving coastal sandbar spit
  const apronGeo = new THREE.SphereGeometry(2.22, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  apronGeo.scale(1.08, 0.085, 0.78);
  solidParts.push({
    geo: apronGeo,
    color: 0xf4d596,
    ao: [0, 0.16, 0.88, 1.0],
    pos: [-dir * 0.55, -1.76, -0.30],
  });
  apronGeo.dispose();

  // Water-worn coastal sandstone boulders & pebbles (merged directly into vertexSolidGeos -> 0 extra DC!)
  const boulderCfgs: Array<[number, number, number, number, [number, number, number]]> = [
    [0.25, 0.18, 0.20, dir > 0 ? 3 : 9, [dir * 0.71, -1.655, 0.86]],
    [0.18, 0.11, 0.15, dir > 0 ? 7 : 15, [dir * 0.97, -1.67, 0.76]],
    [0.22, 0.13, 0.18, dir > 0 ? 12 : 4, [-dir * 0.08, -1.63, 1.09]],
  ];
  for (const [rx, ry, rz, sd, pos] of boulderCfgs) {
    const raw = buildSculptedCoastalBoulderGeo(rx, ry, rz, sd);
    vertexSolidGeos.push(placeSculptedGeo(raw, pos));
    raw.dispose();
  }

  // Miniature weathered beach mooring post + hemp rope loop standing cleanly on the left golden sand spit!
  if (dir > 0) {
    const postGeo = new THREE.CylinderGeometry(0.056, 0.068, 0.44, 9);
    const ropeCoil = new THREE.TorusGeometry(0.064, 0.017, 7, 14);
    ropeCoil.rotateX(Math.PI * 0.5);
    solidParts.push({ geo: postGeo, color: 0xbc8856, ao: [-0.22, 0.22, 0.82, 1.0], pos: [1.40, -1.52, 0.47], rot: [0.06, 0, -0.10] });
    solidParts.push({ geo: ropeCoil, color: 0xf0d6a8, pos: [1.39, -1.40, 0.47], rot: [0.06, 0, -0.10] });
    solidParts.push({ geo: ropeCoil, color: 0xe2c28e, pos: [1.39, -1.44, 0.47], rot: [0.06, 0, -0.10] });
    postGeo.dispose();
    ropeCoil.dispose();
  }

  // Ruffled botanical leaf-textured tropical bushes + peach crown merged into ONE foliage draw call!
  const foliageGeos: THREE.BufferGeometry[] = [];
  const bushCfgs: Array<[number, number, number, number, number]> = [
    [-dir * 0.46, -1.18, -0.14, 0.34, 3],
    [-dir * 0.88, -1.10, -0.06, 0.29, 7],
    [-dir * 1.28, -1.14, -0.18, 0.33, 11],
    [dir * 0.26, -1.24, -0.08, 0.24, 15],
  ];
  for (const [bx, by, bz, br, seed] of bushCfgs) {
    const raw = buildSculptedTropicalBushGeo(br, seed);
    foliageGeos.push(placeSculptedGeo(raw, [bx, by, bz]));
    raw.dispose();
  }

  // Sculpted 5-petal coral & sunny-yellow hibiscus flowers merged into vertexSolidGeos (saves 48 DC across both islands!)
  const hibiscusSpots: Array<[number, number, number, number, number]> = [
    [-dir * 0.24, -1.10, 0.16, 0xff7c96, 1.15],
    [-dir * 0.62, -1.00, 0.20, 0xffe054, 1.08],
    [-dir * 1.02, -1.06, 0.14, 0xfffaf0, 1.02],
    [dir * 0.22, -1.18, 0.12, 0xff9278, 0.95],
  ];
  for (const [fx, fy, fz, col, fsc] of hibiscusSpots) {
    const raw = buildAcnhWildflowerGeo(col, 0xff9a34);
    vertexSolidGeos.push(placeSculptedGeo(raw, [fx, fy, fz], undefined, [fsc, fsc, fsc]));
    raw.dispose();
  }

  // ── 2. Lush Swaying 11-Frond Sculpted Ringed-Bark Coconut Palm Tree! ──
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(dir * 0.04, -1.34, 0.08),
    new THREE.Vector3(dir * 0.18, -0.68, 0.08),
    new THREE.Vector3(dir * 0.30, -0.02, 0.08),
    new THREE.Vector3(dir * 0.36, 0.58, 0.08),
  ]);
  const palmTrunkGeo = buildSculptedPalmTrunkGeo(trunkCurve, 0.175, 0.105, 8, 12, 0.14);

  const crownPt = trunkCurve.getPointAt(1.0);
  const crownX = crownPt.x + dir * 0.02;
  const crownY = crownPt.y + 0.06;
  const crownZ = crownPt.z;

  // Each swaying palm crown uses two draws for leaves and midribs with coconuts.
  const palmCrown = new THREE.Group();
  palmCrown.position.set(crownX, crownY, crownZ);
  palmCrown.rotation.y = dir > 0 ? -0.18 : 0.48;
  group.add(palmCrown);

  const cocoParts: BakePart[] = [];
  const cocoGeo = new THREE.SphereGeometry(0.132, 11, 9);
  const capGeo = new THREE.CylinderGeometry(0.046, 0.058, 0.028, 8);
  for (const [ox, oy, oz] of [
    [-0.12, -0.07, 0.12],
    [0.12, -0.06, 0.11],
    [0.0, -0.12, -0.07],
  ] as [number, number, number][]) {
    cocoParts.push({
      geo: cocoGeo,
      color: 0x9c663b,
      ao: [-0.13, 0.13, 0.76, 1.0],
      pos: [ox, oy, oz],
      scale: [0.95, 1.10, 0.95],
    });
    cocoParts.push({ geo: capGeo, color: 0x6b4528, pos: [ox, oy + 0.12, oz] });
  }
  const sproutLeaf = buildSculptedLeafletGeo(0.32, 0.095, 0.06, 5);
  cocoParts.push({ geo: sproutLeaf, color: 0x90d658, pos: [0, 0.16, 0], rot: [0.1, 0.4, 1.18] });
  cocoParts.push({ geo: sproutLeaf, color: 0x7ac64c, pos: [0, 0.14, 0], rot: [-0.12, -1.8, 1.12] });


  const lowBase = buildSculptedPalmFrondGeos(dir > 0 ? 1.27 : 1.39, 9, 1.16);
  const highBase = buildSculptedPalmFrondGeos(dir > 0 ? 1.18 : 1.28, 8, 1.12);
  const lowBladeGeos: THREE.BufferGeometry[] = [];
  const highBladeGeos: THREE.BufferGeometry[] = [];
  const spineGeos: THREE.BufferGeometry[] = [];

  const lowerAngles = [-0.42, 0.62, 1.68, 2.74, 3.80, 4.86];
  for (let i = 0; i < lowerAngles.length; i++) {
    lowBladeGeos.push(placeSculptedGeo(lowBase.bladeGeo, [0, 0.04, 0], [0.04, lowerAngles[i], -0.01 + 0.18 * Math.sin(4.1 * i + dir)]));
    spineGeos.push(placeSculptedGeo(lowBase.spineGeo, [0, 0.04, 0], [0.04, lowerAngles[i], -0.01 + 0.18 * Math.sin(4.1 * i + dir)]));
  }
  const upperAngles = [0.08, 1.34, 2.60, 3.86, 5.12];
  for (let i = 0; i < upperAngles.length; i++) {
    highBladeGeos.push(placeSculptedGeo(highBase.bladeGeo, [0, 0.14, 0], [0.06, upperAngles[i], 0.30 + 0.19 * Math.sin(3.4 * i - dir)]));
    spineGeos.push(placeSculptedGeo(highBase.spineGeo, [0, 0.14, 0], [0.06, upperAngles[i], 0.30 + 0.19 * Math.sin(3.4 * i - dir)]));
  }
  lowBase.bladeGeo.dispose();
  lowBase.spineGeo.dispose();
  highBase.bladeGeo.dispose();
  highBase.spineGeo.dispose();

  // Bake the cooler underside into the leaf colours, leaving the two crowns
  // free to rock independently. Midribs share the coconut material.
  const low = new THREE.Color(0x87ccae);
  const high = shared.palmLeafHighMat.color;
  low.setRGB(low.r / high.r, low.g / high.g, low.b / high.b);
  for (const geo of lowBladeGeos) {
    const tint = geo.getAttribute('color');
    if (tint) for (let j = 0; j < tint.count; ++j) {
      tint.setXYZ(j, tint.getX(j)*low.r, tint.getY(j)*low.g, tint.getZ(j)*low.b);
    }
  }
  for (const geo of spineGeos) cocoParts.push({ geo, color: 0xa2dc5e });
  palmCrown.add(new THREE.Mesh(mergeSculptedGeos([...lowBladeGeos, ...highBladeGeos]), shared.palmLeafHighMat));
  palmCrown.add(new THREE.Mesh(bakeAndMerge(cocoParts), shared.matteMat));
  cocoGeo.dispose();
  capGeo.dispose();
  sproutLeaf.dispose();
  for (const g of lowBladeGeos) g.dispose();
  for (const g of highBladeGeos) g.dispose();
  for (const g of spineGeos) g.dispose();

  // ── 3. Organic Curved Root-Flared Y-Forked ACNH Peach Tree + Continuous Heart-Cleft Peaches! ──
  // Positioned cleanly inside the portrait coastal frame beside the palm trunk so the lush canopy & blush peaches shine!
  const pTreeX = -dir * 0.65;
  const pTreeZ = -0.68;
  const rawHardwood = buildSculptedHardwoodTrunkGeo(0.96, 0.22, 0.12, dir > 0 ? 1 : 2);
  const placedHardwood = placeSculptedGeo(rawHardwood, [pTreeX, -1.36, pTreeZ]);
  rawHardwood.dispose();
  // Merge palm trunk + peach hardwood trunk into ONE single bark draw call!
  group.add(new THREE.Mesh(mergeSculptedGeos([palmTrunkGeo, placedHardwood]), shared.palmBarkMat));
  palmTrunkGeo.dispose();
  placedHardwood.dispose();

  const rawCrown = softenFoliage(buildSculptedAcnhTreeCrownGeo(1.42, dir > 0 ? 3 : 9));
  foliageGeos.push(placeSculptedGeo(rawCrown, [pTreeX, -0.82, pTreeZ]));
  rawCrown.dispose();
  group.add(new THREE.Mesh(mergeSculptedGeos(foliageGeos), shared.canopyMat));
  for (const g of foliageGeos) g.dispose();

  // 5 Continuous Sculpted Heart-Cleft Blush Peaches seated flush on the front-inner foliage lobes (0 extra DC!)
  const sharedPeachGeo = buildSculptedHeartPeachGeo(0.13);
  const peachLeafGeo = buildSculptedLeafletGeo(0.17, 0.078, 0.032, 4);
  const peachSpots: Array<[number, number, number]> = [
    [dir * 0.18, -0.26, 0.44],
    [dir * 0.42, -0.02, 0.40],
    [-dir * 0.16, -0.18, 0.46],
    [dir * 0.06, 0.14, 0.44],
    [-dir * 0.34, 0.08, 0.38],
  ];
  for (const [fx, fy, fz] of peachSpots) {
    vertexSolidGeos.push(
      placeSculptedGeo(sharedPeachGeo, [pTreeX + fx, fy, pTreeZ + fz + 0.208], [0.08, fx * 0.6, -fx * 0.25]),
    );
    solidParts.push({
      geo: peachLeafGeo,
      color: 0x328649,
      pos: [pTreeX + fx + 0.02, fy + 0.135, pTreeZ + fz + 0.27],
      rot: [0.18, 0.4, 0.35],
    });
  }
  sharedPeachGeo.dispose();
  peachLeafGeo.dispose();

  const bakedSolid = bakeAndMerge(solidParts);
  const mergedSolid = mergeSculptedGeos([bakedSolid, ...vertexSolidGeos]);
  bakedSolid.dispose();
  for (const g of vertexSolidGeos) g.dispose();
  group.add(new THREE.Mesh(mergedSolid, shared.matteMat));

  return { root: group, palmCrown };
}

export class MiamiSeasideVista {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 120);

  private readonly oceanUniforms: Record<string, { value: any }>;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunKey: THREE.DirectionalLight;
  private readonly skyFill: THREE.DirectionalLight;
  private readonly islandLeft: THREE.Group;
  private readonly islandRight: THREE.Group;
  private readonly palmCrownLeft: THREE.Group;
  private readonly palmCrownRight: THREE.Group;
  private readonly palmCoveGroup = new THREE.Group();
  private readonly positionCoasts: Array<() => void> = [];

  /** Two banks share turf, stone, bark, etc. Combine only the direct, static
   * children. Boats, lights, mill sails and swaying crowns retain their pivots.
   * Only horizontal spacing changes during layout, never in the render loop. */
  private pairBanks(parent: THREE.Group, left: THREE.Group, right: THREE.Group) {
    for (const a of [...left.children]) {
      if (!(a instanceof THREE.Mesh) || a.material.transparent) continue;
      const b = right.children.find(o => o instanceof THREE.Mesh && o.material === a.material);
      if (!(b instanceof THREE.Mesh)) continue;
      left.updateMatrix();
      right.updateMatrix();
      a.updateMatrix();
      b.updateMatrix();
      const first = a.geometry.clone().applyMatrix4(a.matrix).applyMatrix4(left.matrix);
      const second = b.geometry.clone().applyMatrix4(b.matrix).applyMatrix4(right.matrix);
      const split = first.index?.count ?? first.attributes.position.count;
      const geo = mergeSculptedGeos([first, second]);
      first.dispose();
      second.dispose();
      parent.add(new THREE.Mesh(geo, a.material));
      left.remove(a);
      right.remove(b);
      const pos = geo.attributes.position;
      let lx = left.position.x, rx = right.position.x;
      this.positionCoasts.push(() => {
        const dl = left.position.x - lx, dr = right.position.x - rx;
        if (!dl && !dr) return;
        for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + (i < split ? dl : dr));
        pos.needsUpdate = true;
        geo.computeBoundingSphere();
        lx = left.position.x;
        rx = right.position.x;
      });
    }
  }

  // Vista Theme 2: Sakura Lighthouse Pier (灯塔樱花堤 — Hunyuan3D Coral-Cream Lighthouse + Pink Sakura + Wooden Pier!)
  private readonly sakuraGroup = new THREE.Group();
  private readonly sakuraLeft: THREE.Group;
  private readonly sakuraRight: THREE.Group;
  private readonly lighthouseBeacon: THREE.Sprite;
  private readonly sakuraRowboat: THREE.Group;
  private readonly harborBuoy: THREE.Group;

  // Vista Theme 3: Coral Windmill Cove (珊瑚风车礁 — Hunyuan3D Turquoise Windmill + Terracotta Sea-Arch + Hot-Air Balloon!)
  private readonly windmillGroup = new THREE.Group();
  private readonly windmillLeft: THREE.Group;
  private readonly windmillRight: THREE.Group;
  private windmillRotor: THREE.Group | null = null;
  private readonly hotAirBalloon: THREE.Group;

  private bamboo?: ReturnType<typeof buildBambooCove>;
  private readonly bambooSharedMats: BambooCoveSharedMats;
  private vistaTheme: VistaThemeId = 'palm_cove';
  private readonly farIsletMat: THREE.MeshBasicMaterial;
  private readonly awningGroup = new THREE.Group();
  private readonly fairyGroup = new THREE.Group();
  private updateGarland?: (clock: number, glow: number) => void;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly sailboat: THREE.Group;
  private readonly gullBodies: THREE.InstancedMesh;
  private readonly gullWings: THREE.InstancedMesh;
  private readonly gullPose = new THREE.Object3D();
  private readonly skyQuad: THREE.Mesh;
  private readonly awningMat: THREE.MeshStandardMaterial;

  // Live 3D Vista Weather Layers (Rain streaks + Sakura petals + Night fireflies — only 2 draw calls!)
  private readonly rainLines: THREE.LineSegments;
  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly rainPosAttr: THREE.BufferAttribute;
  private readonly rainData: Array<{ x: number; y: number; z: number; spd: number; len: number }> = [];

  private readonly ambientPoints: THREE.Points;
  private readonly ambientMat: THREE.PointsMaterial;
  private readonly fireflyColor = new THREE.Color(0xffe985);
  private readonly ambientPosAttr: THREE.BufferAttribute;
  private readonly ambientData: Array<{ x: number; y: number; z: number; ph: number; spd: number }> = [];

  private clock = 0;
  private builtAwningSpan = 0;
  private curRain = 0;
  private curPetal = 0;
  private curFirefly = 0;

  constructor(mats: SalonMaterialBank) {
    this.hemiLight = new THREE.HemisphereLight(0xf6fdff, 0xa8d6dc, 1.06);
    this.scene.add(this.hemiLight);
    this.sunKey = new THREE.DirectionalLight(0xfffaf0, 1.18);
    this.sunKey.position.set(-3.5, 6.5, 8.0);
    this.scene.add(this.sunKey);
    this.skyFill = new THREE.DirectionalLight(0xf6fbff, 0.30);
    this.skyFill.position.set(4.5, 3.0, 6.0);
    this.scene.add(this.skyFill);

    this.awningMat = mats.matteDessert;
    this.glowTex = mats.glowTex;

    // 1. Dynamic 4-Mood Animal Crossing Sky, Clouds, Sun/Crescent Moon/Stars/Shooting Stars, Ocean & Rain Ripples Shader
    this.oceanUniforms = {
      uTime: { value: 0 },
      uCloudDrift: { value: 0 },
      uAspect: { value: 1 },
      uSkyTop: { value: new THREE.Color(0x62c4fb) },
      uSkyMid: { value: new THREE.Color(0xa4e3fd) },
      uSkyLow: { value: new THREE.Color(0xe3f9ff) },
      uCloudTop: { value: new THREE.Color(0xffffff) },
      uCloudShade: { value: new THREE.Color(0xdfeffa) },
      uCloudCover: { value: 1.0 },
      uSeaFar: { value: new THREE.Color(0x4bc3dc) },
      uSeaMid: { value: new THREE.Color(0x58d4d2) },
      uSeaNear: { value: new THREE.Color(0x9ef0e6) },
      uFoamColor: { value: new THREE.Color(0xffffff) },
      uSandColor: { value: new THREE.Color(0xf6e2bd) },
      uSunStrength: { value: 0.68 },
      uSunColor: { value: new THREE.Color(0xfff8dc) },
      uSunPos: { value: new THREE.Vector2(-0.20, 0.24) },
      uMoonStrength: { value: 0.0 },
      uMoonPos: { value: new THREE.Vector2(-0.04, -0.15) },
      uStarStrength: { value: 0.0 },
      uRainStrength: { value: 0.0 },
    };

    const oceanMat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.999, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uCloudDrift;
        uniform float uAspect;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyLow;
        uniform vec3 uCloudTop;
        uniform vec3 uCloudShade;
        uniform float uCloudCover;
        uniform vec3 uSeaFar;
        uniform vec3 uSeaMid;
        uniform vec3 uSeaNear;
        uniform vec3 uFoamColor;
        uniform vec3 uSandColor;
        uniform float uSunStrength;
        uniform vec3 uSunColor;
        uniform vec2 uSunPos;
        uniform float uMoonStrength;
        uniform vec2 uMoonPos;
        uniform float uStarStrength;
        uniform float uRainStrength;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        // ACNH-style cloud: wide, flat-bottomed, soft-edged puff. Returns coverage; 'shade' gets 0 at the
        // flat underside and 1 at the sunlit crown so each cloud carries its own grey-blue belly.
        float puffCloud(vec2 p, vec2 c, float s, out float shade) {
          vec2 q = (p - c) / s;
          q.x *= 0.72;
          float d1 = length((q - vec2(0.0, 0.05)) * vec2(0.78, 1.30));
          float d2 = length((q - vec2(-0.52, -0.04)) * vec2(0.90, 1.45));
          float d3 = length((q - vec2(0.55, -0.05)) * vec2(0.88, 1.40));
          float d4 = length((q - vec2(0.20, 0.17)) * vec2(1.00, 1.25));
          float d5 = length((q - vec2(-0.25, 0.12)) * vec2(1.05, 1.35));
          float d = min(min(min(d1, d2), min(d3, d4)), d5);
          float flatBottom = smoothstep(-0.26, -0.12, q.y);
          shade = smoothstep(-0.18, 0.30, q.y);
          return (1.0 - smoothstep(0.36, 0.56, d)) * flatBottom;
        }

        void main() {
          vec2 uv = vUv;
          float horizonY = 0.48;
          // True pixel-square isotropic coordinates: guarantees 100.0% circular Sun, Moon & Stars on EVERY viewport aspect!
          vec2 pIso = vec2((uv.x - 0.5) * uAspect, uv.y - horizonY);
          // Cloud framing coordinates (wider panoramic drift)
          vec2 p = vec2((uv.x - 0.5) * max(1.0, uAspect * 0.56), uv.y - horizonY);

          // ── DYNAMIC SKY GRADIENT (linear space uniforms from Three.Color!) ──
          float skyT = clamp((uv.y - horizonY) / (1.0 - horizonY), 0.0, 1.0);
          vec3 sky = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.48, skyT));
          sky = mix(sky, uSkyTop, smoothstep(0.42, 1.0, skyT));

          // ── TWINKLING ANIMAL CROSSING STARS & PERIODIC SHOOTING STAR (Isotropic circular stars!) ──
          if (uStarStrength > 0.01 && uv.y > horizonY) {
            vec2 sUv = vec2(uv.x * uAspect * 18.0, uv.y * 18.0);
            vec2 sGrid = floor(sUv);
            vec2 sCell = fract(sUv) - 0.5;
            float rnd = hash(sGrid);
            if (rnd > 0.72) {
              vec2 j = vec2(hash(sGrid + 13.7) - 0.5, hash(sGrid + 7.3) - 0.5) * 0.48;
              float dist = length(sCell - j);
              float tw = 0.55 + 0.45 * sin(uTime * (2.6 + rnd * 3.8) + rnd * 40.0);
              float star = (1.0 - smoothstep(0.012, 0.11, dist)) * tw * smoothstep(0.06, 0.35, skyT);
              sky += vec3(1.0, 0.96, 0.80) * star * uStarStrength * 1.15;
            }
            // Occasional gentle pastel shooting star gliding diagonally across the upper sky!
            float meteorCycle = mod(uTime * 0.28, 1.0);
            if (meteorCycle < 0.24) {
              float mt = meteorCycle / 0.24;
              vec2 head = vec2((-0.34 + mt * 0.68) * min(1.8, uAspect), 0.36 - mt * 0.14);
              vec2 dirM = normalize(vec2(0.68, -0.14));
              vec2 rel = pIso - head;
              float proj = dot(rel, dirM);
              float perp = length(rel - dirM * proj);
              float tail = smoothstep(-0.20, 0.0, proj) * (1.0 - smoothstep(0.0, 0.015, proj));
              float streak = (1.0 - smoothstep(0.001, 0.008, perp)) * tail * sin(mt * 3.14159);
              sky += vec3(1.0, 0.95, 0.74) * streak * uStarStrength * 1.5;
            }
          }

          // Horizon clip mask so rising/setting Sun & Moon emerge cleanly OUT of / sink cleanly INTO the ocean!
          float aboveHorizon = smoothstep(-0.004, 0.010, uv.y - horizonY);

          // ── TRUE CIRCULAR SUN DISC & WARM ATMOSPHERIC CORONA (Isotropic pIso, ZERO oval distortion!) ──
          vec2 sunIso = vec2(uSunPos.x * min(1.85, uAspect), uSunPos.y);
          float dSun = length(pIso - sunIso);
          if (uSunStrength > 0.01) {
            float halo = exp(-dSun * 4.4) * 0.32 + exp(-dSun * 11.5) * 0.28;
            float disc = (1.0 - smoothstep(0.052, 0.056, dSun)) * aboveHorizon;
            sky += uSunColor * halo * uSunStrength * (0.45 + 0.55 * aboveHorizon);
            sky = mix(sky, uSunColor * 2.1, disc * min(1.0, uSunStrength * 2.5));
          }

          // ── TRUE CIRCULAR CRESCENT MOON (Isotropic pIso, rises/sets smoothly across the starry night sky!) ──
          vec2 moonIso = vec2(uMoonPos.x * min(1.85, uAspect), uMoonPos.y);
          if (uMoonStrength > 0.01) {
            float dM = length(pIso - moonIso);
            float dCut = length(pIso - (moonIso + vec2(0.032, 0.014)));
            float crescent = (1.0 - smoothstep(0.064, 0.072, dM)) * smoothstep(0.052, 0.060, dCut) * aboveHorizon;
            float mGlow = exp(-dM * 7.2) * 0.28 * (0.35 + 0.65 * aboveHorizon);
            sky += vec3(0.95, 0.94, 0.80) * mGlow * uMoonStrength;
            sky = mix(sky, vec3(1.0, 0.97, 0.80), crescent * uMoonStrength * 0.98);
          }

          // ── SOFT FLAT-BOTTOMED CLOUDS (white crowns, grey-blue bellies, edges melt into the sky) ──
          float drift = uCloudDrift;
          float cScale = mix(0.92, 1.30, clamp((uCloudCover - 0.75) / 0.75, 0.0, 1.0));
          float cl = 0.0;
          float cShade = 1.0;
          float sh;
          float c1 = puffCloud(p, vec2(mod(-0.36 + drift, 2.2) - 1.1, 0.27), 0.19 * cScale, sh); if (c1 > cl) { cl = c1; cShade = sh; }
          float c2 = puffCloud(p, vec2(mod(0.30 + drift * 0.72, 2.2) - 1.1, 0.22), 0.23 * cScale, sh); if (c2 > cl) { cl = c2; cShade = sh; }
          float c3 = puffCloud(p, vec2(mod(0.86 + drift * 0.55, 2.2) - 1.1, 0.14), 0.15 * cScale, sh); if (c3 > cl) { cl = c3; cShade = sh; }
          float c4 = puffCloud(p, vec2(mod(-0.88 + drift * 0.60, 2.2) - 1.1, 0.12), 0.14 * cScale, sh); if (c4 > cl) { cl = c4; cShade = sh; }
          float c5 = puffCloud(p, vec2(mod(0.05 + drift * 0.40, 2.2) - 1.1, 0.075), 0.09 * cScale, sh); if (c5 > cl) { cl = c5; cShade = sh; }
          if (uRainStrength > 0.05) {
            float c6 = puffCloud(p, vec2(mod(0.02 + drift * 0.65, 2.2) - 1.1, 0.31), 0.26, sh) * uRainStrength;
            if (c6 > cl) { cShade = mix(cShade, sh, smoothstep(0.0, 0.14, c6-cl)); cl = c6; }
          }
          vec3 cloudCol = mix(uCloudShade, uCloudTop, cShade);
          // Clouds near the horizon sink into the haze
          float cloudFade = smoothstep(0.0, 0.10, p.y);
          float sunBreak = 1.0 - 0.48*uSunStrength*(1.0 - smoothstep(0.048, 0.14, dSun));
          float moonBreak = 1.0 - 0.69*uMoonStrength*(1.0 - smoothstep(0.067, 0.15, length(pIso-moonIso)));
          sky = mix(sky, cloudCol, cl * cloudFade * mix(0.90, 0.96, uRainStrength) * max(0.0, sunBreak*moonBreak));

          vec3 col = sky;

          // ── SEA: deep teal at the horizon → turquoise → glassy shallows over sand, white surf, wet sand ──
          if (uv.y < horizonY) {
            float depth = clamp((horizonY - uv.y) / horizonY, 0.0, 1.0);
            float perspZ = 1.0 / (0.06 + depth * 0.85);
            float perspX = (uv.x - 0.5) * (1.25 + perspZ * 0.18);

            vec3 sea = mix(uSeaFar, uSeaMid, smoothstep(0.0, 0.40, depth));
            sea = mix(sea, uSeaNear, smoothstep(0.38, 0.66, depth));

            // Large slow tonal swells (keeps the body of water calm and smooth, no white speckle)
            float swell = noise(vec2(perspX * 2.2 + uTime * 0.05, perspZ * 1.1 - uTime * 0.22));
            sea *= 0.86 + 0.21 * swell;
            float flicker = noise(vec2(uv.x * 68.0 + uTime * 0.12, uv.y * 155.0 + uTime * 0.9));
            sea += uFoamColor * smoothstep(0.78, 0.97, flicker) * (0.06 + uSunStrength * 0.27);

            // Sparse thin wavy highlight lines (ACNH's long white glints), thinner toward the horizon
            float lineField = sin(perspZ * 5.5 - uTime * 0.9 + noise(vec2(perspX * 3.0, perspZ * 0.8 + uTime * 0.1)) * 4.0);
            float lineMask = noise(vec2(perspX * 1.6 - uTime * 0.04, perspZ * 0.7));
            float glintLine = smoothstep(0.965, 0.995, lineField) * smoothstep(0.55, 0.75, lineMask) * (0.25 + depth * 0.75);
            sea = mix(sea, uFoamColor, glintLine * (0.55 - uRainStrength * 0.30));

            // Live Sun / Moon ocean reflection path tracking the exact celestial X coordinate!
            float sunRef = uSunStrength * smoothstep(-0.06, 0.06, uSunPos.y) * 0.72;
            float moonRef = uMoonStrength * smoothstep(-0.06, 0.06, uMoonPos.y) * 0.65;
            if (sunRef > 0.03) {
              float pathX = 0.5 + (sunIso.x / max(0.4, uAspect));
              float spread = 0.045 + depth * 0.13;
              float band = exp(-pow(abs(uv.x - pathX) / spread, 1.7));
              float streak = smoothstep(0.55, 0.85, noise(vec2(uv.x * 102.0, perspZ * 24.0 - uTime * 0.8)));
              sea += uSunColor * (band * 0.11 + band * streak * 0.34) * sunRef * (1.0 - depth * 0.35);
            }
            if (moonRef > 0.03) {
              float pathX = 0.5 + (moonIso.x / max(0.4, uAspect));
              float spread = 0.042 + depth * 0.12;
              float band = exp(-pow(abs(uv.x - pathX) / spread, 1.7));
              float streak = smoothstep(0.55, 0.85, noise(vec2(uv.x * 102.0, perspZ * 24.0 - uTime * 0.7)));
              sea += vec3(0.95, 0.96, 0.84) * (band * 0.10 + band * streak * 0.32) * moonRef * (1.0 - depth * 0.35);
            }

            // Animated circular raindrop ripples during rain
            if (uRainStrength > 0.05) {
              vec2 rUv = vec2(uv.x * 16.0, depth * 10.0);
              vec2 rId = floor(rUv);
              vec2 rF = fract(rUv) - 0.5;
              float rPh = fract(uTime * 1.15 + hash(rId) * 6.28);
              float rDist = abs(length(rF * vec2(1.0, 2.2)) - rPh * 0.42);
              float ripple = (1.0 - smoothstep(0.008, 0.05, rDist)) * (1.0 - rPh) * (1.0 - depth * 0.4);
              sea = mix(sea, uFoamColor, ripple * 0.40 * uRainStrength);
            }

            // Shoreline: glassy shallow band → thick white surf with a soft trailing edge → wet sand → dry sand
            float wob = sin(uv.x * 9.0 + uTime * 0.7) * 0.014 + sin(uv.x * 23.0 - uTime * 1.1) * 0.006;
            float surge = sin(uTime * 0.55) * 0.012;
            float shoreLine = 0.73 + wob + surge;
            vec3 shallow = mix(uSeaNear, uSandColor, 0.35) * 1.06;
            sea = mix(sea, shallow, smoothstep(shoreLine - 0.10, shoreLine - 0.01, depth));
            float foamCore = smoothstep(shoreLine - 0.030, shoreLine - 0.012, depth) * (1.0 - smoothstep(shoreLine + 0.010, shoreLine + 0.022, depth));
            float foamTrail = smoothstep(shoreLine - 0.085, shoreLine - 0.030, depth) * 0.35;
            float foam2 = smoothstep(shoreLine - 0.150, shoreLine - 0.135, depth) * (1.0 - smoothstep(shoreLine - 0.125, shoreLine - 0.108, depth)) * 0.55;
            sea = mix(sea, uFoamColor, clamp(foamCore + foamTrail + foam2, 0.0, 1.0));

            float sandMask = smoothstep(shoreLine + 0.006, shoreLine + 0.022, depth);
            float wet = 1.0 - smoothstep(shoreLine + 0.02, shoreLine + 0.09, depth);
            vec3 sandCol = uSandColor * mix(1.0, 0.80, wet) * (0.97 + 0.05 * swell);
            col = mix(sea, sandCol, sandMask);

          }

          // Horizon haze: a soft bright band where sea meets sky
          float haze = exp(-abs(uv.y - horizonY) * 18.0);
          col = mix(col, uSkyLow, haze * 0.28);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), oceanMat);
    this.skyQuad.frustumCulled = false;
    this.skyQuad.renderOrder = -10;
    this.scene.add(this.skyQuad);

    // 2. Mint-and-Cream Striped Scalloped Beach Cafe Awning Valance across the top!
    this.scene.add(this.awningGroup);

    // 3. Rich High-Craft Botanical ACNH Palm & Peach Fruit Tree Islands flanking left & right (shared materials + batched!)
    const leafTex = getAcnhFoliageTextures();
    const cliffTex = getAcnhCliffTextures();
    const turfTex = getAcnhTurfTextures();
    const barkTex = getPalmBarkTextures();
    const palmLeafTex = getPalmLeafletTextures();
    const sharedIslandMats: IslandSharedMats = {
      matteMat: mats.matteDessert,
      canopyMat: makeAcnhMat(
        {
          map: leafTex.map,
          normalMap: leafTex.normalMap,
          normalScale: new THREE.Vector2(0.50, 0.50),
          color: 0xabdfbc,
          roughness: 0.66,
          vertexColors: true,
        },
        0.10,
        0.08,
      ),
      cliffMat: makeAcnhMat(
        {
          map: cliffTex.map,
          normalMap: cliffTex.normalMap,
          normalScale: new THREE.Vector2(0.44, 0.44),
          vertexColors: true,
          roughness: 0.78,
        },
        0.06,
        0.08,
      ),
      turfMat: makeAcnhMat(
        {
          map: turfTex.map,
          normalMap: turfTex.normalMap,
          normalScale: new THREE.Vector2(0.38, 0.38),
          vertexColors: true,
          roughness: 0.70,
        },
        0.10,
        0.07,
      ),
      palmBarkMat: makeAcnhMat(
        {
          map: barkTex.map,
          normalMap: barkTex.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          vertexColors: true,
          roughness: 0.80,
        },
        0.06,
        0.08,
      ),
      palmLeafHighMat: makeAcnhMat(
        {
          map: palmLeafTex.map,
          normalMap: palmLeafTex.normalMap,
          normalScale: new THREE.Vector2(0.72, 0.72),
          color: 0xe9efbb,
          vertexColors: true,
          emissive: new THREE.Color(0x4a8616),
          emissiveIntensity: 0.10,
          roughness: 0.44,
          side: THREE.DoubleSide,
        },
        0.10,
        0.05,
      ),
    };
    this.bambooSharedMats = {
      turfMat: sharedIslandMats.turfMat,
      cliffMat: sharedIslandMats.cliffMat,
      matteMat: sharedIslandMats.matteMat,
      glowTex: this.glowTex,
    };

    const leftCluster = buildRichAcnhIslandCluster(1, sharedIslandMats);
    this.islandLeft = leftCluster.root;
    this.palmCrownLeft = leftCluster.palmCrown;
    this.islandLeft.position.set(-2.38, 0.16, -8.5);
    this.islandLeft.scale.setScalar(0.86);

    const rightCluster = buildRichAcnhIslandCluster(-1, sharedIslandMats);
    this.islandRight = rightCluster.root;
    this.palmCrownRight = rightCluster.palmCrown;
    this.islandRight.position.set(2.38, 0.16, -8.5);
    this.islandRight.scale.setScalar(0.86);

    this.palmCoveGroup.add(this.islandLeft, this.islandRight);
    this.pairBanks(this.palmCoveGroup, this.islandLeft, this.islandRight);
    this.scene.add(this.palmCoveGroup);

    // ── Vista Theme 2: Sakura Lighthouse Pier (灯塔樱花堤 — Hunyuan3D Lighthouse + Pink Sakura Bluff + Pier!) ──
    const sakuraCanvas = makeCanvas(256, 256);
    const sCtx = sakuraCanvas.getContext('2d')!;
    sCtx.fillStyle = '#ffbdd4';
    sCtx.fillRect(0, 0, 256, 256);
    const petalCols = ['#ffeef5', '#ffd2e4', '#ffaac8', '#ff92b8', '#fff5f8'];
    let sr = 31337;
    const nextS = () => ((sr = (Math.imul(sr, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 240; i++) {
      const px = nextS() * 256;
      const py = nextS() * 256;
      const rx = 5 + nextS() * 7;
      const ry = 4 + nextS() * 6;
      const angle = nextS() * Math.PI;
      sCtx.fillStyle = petalCols[i % petalCols.length];
      for (let ox = -256; ox <= 256; ox += 256) {
        for (let oy = -256; oy <= 256; oy += 256) {
          if (px + ox < -24 || px + ox > 280 || py + oy < -24 || py + oy > 280) continue;
          sCtx.beginPath();
          sCtx.ellipse(px + ox, py + oy, rx, ry, angle, 0, Math.PI * 2);
          sCtx.fill();
        }
      }
    }
    // Match the printed blooms to the seams of the repeated canopy texture.
    for (let i = 0; i < 29; i++) {
      const px = nextS()*256, py = nextS()*256;
      const r = 6 + nextS()*6;
      for (let ox = -256; ox <= 256; ox += 256) {
        for (let oy = -256; oy <= 256; oy += 256) {
          const x = px + ox, y = py + oy;
          if (x < -24 || x > 280 || y < -24 || y > 280) continue;
          sCtx.fillStyle = i % 2 ? '#fff1e6' : '#fff9ee';
          for (let j = 0; j < 5; j++) {
            const a = j * Math.PI*0.4 + i;
            sCtx.beginPath();
            sCtx.ellipse(x + r*Math.cos(a), y + r*Math.sin(a), r, r*0.62, a, 0, Math.PI*2);
            sCtx.fill();
          }
          sCtx.fillStyle = '#ffad69';
          sCtx.beginPath();
          sCtx.arc(x, y, r*0.5, 0, Math.PI*2);
          sCtx.fill();
        }
      }
    }
    const sakuraLeafMap = new THREE.CanvasTexture(sakuraCanvas);
    sakuraLeafMap.wrapS = THREE.RepeatWrapping;
    sakuraLeafMap.wrapT = THREE.RepeatWrapping;
    sakuraLeafMap.colorSpace = THREE.SRGBColorSpace;

    const sakuraCanopyMat = makeAcnhMat(
      {
        map: sakuraLeafMap,
        normalMap: leafTex.normalMap,
        normalScale: new THREE.Vector2(0.26, 0.26),
        color: 0xffffff,
        emissive: new THREE.Color(0xffb6d0),
        emissiveIntensity: 0.24,
        roughness: 0.58,
        vertexColors: true,
      },
      0.12,
      0.06,
    );

    /** Replaces green foliage vertex colors with luminous sunlit pastel-pink cherry-blossom vertical AO! */
    const tintSakuraCrownGeo = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
      const pos = geo.attributes.position;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const span = Math.max(0.01, maxY - minY);
      const colTop = new THREE.Color(0xfff4f8);
      const colBot = new THREE.Color(0xf698ba);
      const tmp = new THREE.Color();
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - minY) / span, 0, 1);
        tmp.copy(colBot).lerp(colTop, Math.pow(t, 0.75));
        cols[i * 3] = tmp.r;
        cols[i * 3 + 1] = tmp.g;
        cols[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return softenFoliage(geo);
    };

    const buildSakuraHeadland = (dir: 1 | -1, withLighthouse: boolean): THREE.Group => {
      const grp = new THREE.Group();
      const mainT = buildSculptedAcnhTerracePair(1.78, 1.36, 0.36, 10, dir > 0 ? 17 : 29);
      const upperT = buildSculptedAcnhTerracePair(1.16, 0.88, 0.42, 8, dir > 0 ? 23 : 31);
      const cM = placeSculptedGeo(mainT.cliffGeo, [-dir * 0.55, -1.72, -0.35]);
      const cU = placeSculptedGeo(upperT.cliffGeo, [-dir * 1.18, -1.52, -0.96]);
      grp.add(new THREE.Mesh(mergeSculptedGeos([cM, cU]), sharedIslandMats.cliffMat));
      mainT.cliffGeo.dispose(); upperT.cliffGeo.dispose(); cM.dispose(); cU.dispose();

      const tM = placeSculptedGeo(mainT.turfGeo, [-dir * 0.55, -1.72, -0.35]);
      const tU = placeSculptedGeo(upperT.turfGeo, [-dir * 1.18, -1.52, -0.96]);
      grp.add(new THREE.Mesh(mergeSculptedGeos([tM, tU]), sharedIslandMats.turfMat));
      mainT.turfGeo.dispose(); upperT.turfGeo.dispose(); tM.dispose(); tU.dispose();

      const solid: BakePart[] = [];
      const apron = new THREE.SphereGeometry(2.22, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      apron.scale(1.08, 0.085, 0.78);
      solid.push({ geo: apron, color: 0xf6daa0, ao: [0, 0.16, 0.88, 1.0], pos: [-dir * 0.55, -1.76, -0.30] });
      apron.dispose();

      // Blooming pink sakura trees framing the harbor headland
      const trunks: THREE.BufferGeometry[] = [];
      const crowns: THREE.BufferGeometry[] = [];
      const treeSpots: Array<[number, number, number, number]> = withLighthouse
        ? [[-dir * 1.08, -1.16, -0.82, 1.18]]
        : [
            [-dir * 0.12, -1.36, -0.18, 1.34],
            [-dir * 0.92, -1.16, -0.78, 1.24],
          ];
      for (let ti = 0; ti < treeSpots.length; ti++) {
        const [tx, ty, tz, sc] = treeSpots[ti];
        const rawTr = buildSculptedHardwoodTrunkGeo(0.92 * sc * 0.82, 0.20, 0.11, ti + (dir > 0 ? 4 : 9));
        trunks.push(placeSculptedGeo(rawTr, [tx, ty, tz]));
        rawTr.dispose();
        const rawCr = tintSakuraCrownGeo(buildSculptedAcnhTreeCrownGeo(1.26 * sc * 0.88, ti * 7 + (dir > 0 ? 5 : 11)));
        crowns.push(placeSculptedGeo(rawCr, [tx, ty + 0.58 * sc, tz]));
        rawCr.dispose();
      }
      if (trunks.length > 0) {
        grp.add(new THREE.Mesh(mergeSculptedGeos(trunks), sharedIslandMats.palmBarkMat));
        for (const g of trunks) g.dispose();
      }
      if (crowns.length > 0) {
        grp.add(new THREE.Mesh(mergeSculptedGeos(crowns), sakuraCanopyMat));
        for (const g of crowns) g.dispose();
      }

      // Left headland gets a cozy honey-wood seaside boardwalk pier jutting over the shallows!
      if (!withLighthouse) {
        const plankG = new RoundedBoxGeometry(0.24, 0.066, 0.64, 1, 0.023);
        const postG = new THREE.CylinderGeometry(0.048, 0.056, 0.67, 8);
        for (let k = 0; k < 6; k++) {
          const px = 0.34 + k * 0.248;
          solid.push({ geo: plankG, color: k % 2 === 0 ? 0xdca066 : 0xd09258, pos: [px, -1.2, 0.66] });
          if (k === 1 || k === 5) {
            solid.push({ geo: postG, color: 0xa87142, pos: [px, -1.35, 0.91] });
            solid.push({ geo: postG, color: 0xa87142, pos: [px, -1.35, 0.41] });
          }
        }
        plankG.dispose();
        postG.dispose();
      }

      // Sculpted coastal boulders & coral/pink wildflowers
      const vGeos: THREE.BufferGeometry[] = [];
      for (const [rx, ry, rz, sd, pos] of [
        [0.26, 0.15, 0.20, 5, [dir * 0.56, -1.645, 0.93]],
        [0.18, 0.11, 0.14, 11, [dir * 0.78, -1.66, 0.86]],
      ] as Array<[number, number, number, number, [number, number, number]]>) {
        const b = buildSculptedCoastalBoulderGeo(rx, ry, rz, sd);
        vGeos.push(placeSculptedGeo(b, pos));
        b.dispose();
      }
      for (const [fx, fy, fz, col] of [
        [-dir * 0.30, -1.12, 0.14, 0xff8ab0],
        [-dir * 0.66, -1.06, 0.18, 0xfff7e6],
        [dir * 0.18, -1.18, 0.16, 0xffe068],
      ] as Array<[number, number, number, number]>) {
        const fl = buildAcnhWildflowerGeo(col, 0xffa638);
        vGeos.push(placeSculptedGeo(fl, [fx, fy, fz]));
        fl.dispose();
      }

      const baked = bakeAndMerge(solid);
      grp.add(new THREE.Mesh(mergeSculptedGeos([baked, ...vGeos]), sharedIslandMats.matteMat));
      baked.dispose();
      for (const g of vGeos) g.dispose();

      // Right headland hosts our Hunyuan3D Coral-Cream Striped Lighthouse standing proudly overlooking the bay!
      if (withLighthouse) {
        const lh = createVistaLandmarkMesh('lighthouse');
        lh.scale.setScalar(2.42);
        lh.position.set(dir * 0.14, -1.44, -0.14);
        lh.rotation.y = -0.35;
        grp.add(lh);
      }
      return grp;
    };

    this.sakuraLeft = buildSakuraHeadland(1, false);
    this.sakuraLeft.position.set(-2.38, 0.16, -8.5);
    this.sakuraLeft.scale.setScalar(0.86);

    this.sakuraRight = buildSakuraHeadland(-1, true);
    this.sakuraRight.position.set(2.38, 0.16, -8.5);
    this.sakuraRight.scale.setScalar(0.86);

    // Warm glowing lantern beacon sprite perched inside the Hunyuan3D Lighthouse cupola!
    this.lighthouseBeacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffe890,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.lighthouseBeacon.position.set(-0.14, 0.72, 0.16);
    this.lighthouseBeacon.scale.setScalar(1.05);
    this.sakuraRight.add(this.lighthouseBeacon);

    // Cute striped mint-coral harbor buoy bobbing off the pier!
    this.harborBuoy = new THREE.Group();
    const buoyBase = new THREE.CylinderGeometry(0.11, 0.13, 0.16, 12);
    const buoyTop = new THREE.ConeGeometry(0.085, 0.16, 10);
    const buoyLamp = new THREE.SphereGeometry(0.036, 8, 8);
    this.harborBuoy.add(
      new THREE.Mesh(
        bakeAndMerge([
          { geo: buoyBase, color: 0xf46c5e, pos: [0, 0.04, 0] },
          { geo: buoyTop, color: 0xfff8ea, pos: [0, 0.18, 0] },
          { geo: buoyLamp, color: 0xffe26a, pos: [0, 0.28, 0] },
        ]),
        sharedIslandMats.matteMat,
      ),
    );
    buoyBase.dispose(); buoyTop.dispose(); buoyLamp.dispose();
    this.harborBuoy.position.set(-0.72, -0.58, -8.7);

    // Adorable wooden coastal rowboat gently bobbing in the sakura bay
    this.sakuraRowboat = new THREE.Group();
    const hull = new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    hull.scale(1.35, 0.52, 0.68);
    const seat = new RoundedBoxGeometry(0.10, 0.025, 0.34, 1, 0.009);
    const rimB = new THREE.TorusGeometry(0.30, 0.024, 7, 18);
    rimB.rotateX(Math.PI * 0.5);
    rimB.scale(1.35, 1.0, 0.68);
    this.sakuraRowboat.add(
      new THREE.Mesh(
        bakeAndMerge([
          { geo: hull, color: 0x62cfc2, pos: [0, 0.02, 0] },
          { geo: rimB, color: 0xfff6e4, pos: [0, 0.02, 0] },
          { geo: seat, color: 0xdca064, pos: [0, -0.02, 0] },
        ]),
        sharedIslandMats.matteMat,
      ),
    );
    hull.dispose(); seat.dispose(); rimB.dispose();
    this.sakuraRowboat.position.set(0.45, -0.44, -9.0);

    this.sakuraGroup.add(this.sakuraLeft, this.sakuraRight, this.harborBuoy, this.sakuraRowboat);
    this.pairBanks(this.sakuraGroup, this.sakuraLeft, this.sakuraRight);
    this.sakuraGroup.visible = false;
    this.scene.add(this.sakuraGroup);

    // ── Vista Theme 3: Coral Windmill Cove (珊瑚风车礁 — Hunyuan3D Windmill + Terracotta Sea-Arch + Hot-Air Balloon!) ──
    const buildWindmillHeadland = (dir: 1 | -1, withWindmill: boolean): THREE.Group => {
      const grp = new THREE.Group();
      const mainT = buildSculptedAcnhTerracePair(1.78, 1.36, 0.36, 10, dir > 0 ? 41 : 53);
      const upperT = buildSculptedAcnhTerracePair(1.16, 0.88, 0.42, 8, dir > 0 ? 47 : 59);
      const cM = placeSculptedGeo(mainT.cliffGeo, [-dir * 0.55, -1.72, -0.35]);
      const cU = placeSculptedGeo(upperT.cliffGeo, [-dir * 1.18, -1.52, -0.96]);
      const rock = [cM, cU];
      if (!withWindmill) rock.push(sculptSeaArch());
      grp.add(new THREE.Mesh(mergeSculptedGeos(rock), sharedIslandMats.cliffMat));
      rock[2]?.dispose();
      mainT.cliffGeo.dispose(); upperT.cliffGeo.dispose(); cM.dispose(); cU.dispose();

      const tM = placeSculptedGeo(mainT.turfGeo, [-dir * 0.55, -1.72, -0.35]);
      const tU = placeSculptedGeo(upperT.turfGeo, [-dir * 1.18, -1.52, -0.96]);
      grp.add(new THREE.Mesh(mergeSculptedGeos([tM, tU]), sharedIslandMats.turfMat));
      mainT.turfGeo.dispose(); upperT.turfGeo.dispose(); tM.dispose(); tU.dispose();

      const solid: BakePart[] = [];
      const vGeos: THREE.BufferGeometry[] = [];
      const apron = new THREE.SphereGeometry(2.22, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      apron.scale(1.08, 0.085, 0.78);
      solid.push({ geo: apron, color: 0xf7dca2, ao: [0, 0.16, 0.88, 1.0], pos: [-dir * 0.55, -1.76, -0.30] });
      apron.dispose();

      if (withWindmill) {
        // Hunyuan3D Turquoise-Dome Windmill Cottage with independently spinning 4-blade rotor!
        const wmRig = createSpinningWindmillRig();
        wmRig.root.scale.setScalar(2.38);
        wmRig.root.position.set(dir * 0.08, -1.42, -0.18);
        wmRig.root.rotation.y = 0.28;
        this.windmillRotor = wmRig.rotor;
        grp.add(wmRig.root);

        // Warm honey-wood seaside picket fence along the bluff edge
        const post = new THREE.CylinderGeometry(0.032, 0.036, 0.30, 7);
        const rail = new RoundedBoxGeometry(0.86, 0.042, 0.042, 1, 0.012);
        for (let f = 0; f < 4; f++) {
          solid.push({ geo: post, color: 0xe6b47a, pos: [0.36 + f * 0.24, -1.14, 0.56] });
        }
        solid.push({ geo: rail, color: 0xf0c690, pos: [0.72, -1.08, 0.56] });
        solid.push({ geo: rail, color: 0xe2ae72, pos: [0.72, -1.19, 0.56] });
        post.dispose();
        rail.dispose();
      } else {
        // Lush bushes & vibrant coral/yellow hibiscus blooms perched atop the raised terracotta sea-arch!
        const bushes: THREE.BufferGeometry[] = [];
        for (const [bx, by, bz, br, sd] of [
          [-0.34, 0.09, 0.10, 0.34, 8],
          [0.12, -0.08, 0.12, 0.29, 14],
          [-0.74, -0.09, 0.08, 0.26, 19],
          [-0.95, -1.04, -0.10, 0.36, 21],
        ] as Array<[number, number, number, number, number]>) {
          const b = buildSculptedTropicalBushGeo(br, sd);
          bushes.push(placeSculptedGeo(b, [bx, by, bz]));
          b.dispose();
        }
        grp.add(new THREE.Mesh(mergeSculptedGeos(bushes), sharedIslandMats.canopyMat));
        for (const g of bushes) g.dispose();
        // Bright island blossoms crowning the sea-arch
        for (const [fx, fy, fz, col] of [
          [-0.22, 0.24, 0.31, 0xff7a96],
          [-0.50, 0.20, 0.29, 0xffe45a],
          [0.08, 0.06, 0.29, 0xfff8eb],
        ] as Array<[number, number, number, number]>) {
          const fl = buildAcnhWildflowerGeo(col, 0xff9a34);
          vGeos.push(placeSculptedGeo(fl, [fx, fy, fz], [0.68, 0, fx], [1.15, 1.15, 1.15]));
          fl.dispose();
        }
      }

      for (const [fx, fy, fz, col] of [
        [-dir * 0.32, -1.12, 0.20, 0xff7892],
        [-dir * 0.74, -1.04, 0.18, 0xffe258],
        [dir * 0.22, -1.16, 0.16, 0x6ce2cc],
      ] as Array<[number, number, number, number]>) {
        const fl = buildAcnhWildflowerGeo(col, 0xff9a34);
        vGeos.push(placeSculptedGeo(fl, [fx, fy, fz]));
        fl.dispose();
      }

      const baked = bakeAndMerge(solid);
      grp.add(new THREE.Mesh(mergeSculptedGeos([baked, ...vGeos]), sharedIslandMats.matteMat));
      baked.dispose();
      for (const g of vGeos) g.dispose();
      return grp;
    };

    this.windmillLeft = buildWindmillHeadland(1, true);
    this.windmillLeft.position.set(-2.38, 0.16, -8.5);
    this.windmillLeft.scale.setScalar(0.86);

    this.windmillRight = buildWindmillHeadland(-1, false);
    this.windmillRight.position.set(2.38, 0.16, -8.5);
    this.windmillRight.scale.setScalar(0.86);

    // Cheerful pastel coral-yellow-mint striped Hot-Air Balloon drifting peacefully across the sky!
    this.hotAirBalloon = new THREE.Group();
    this.hotAirBalloon.add(new THREE.Mesh(sculptBalloon(), sharedIslandMats.matteMat));
    this.hotAirBalloon.rotation.y = -0.20;
    this.hotAirBalloon.position.set(0.32, 0.62, -10.2);

    this.windmillGroup.add(this.windmillLeft, this.windmillRight, this.hotAirBalloon);
    this.pairBanks(this.windmillGroup, this.windmillLeft, this.windmillRight);
    this.windmillGroup.visible = false;
    this.scene.add(this.windmillGroup);

    // 3.2. Soft Atmospheric Hazy Distant Tropical Atoll Silhouette on the far horizon (genuine 3-plane depth!)
    this.farIsletMat = new THREE.MeshBasicMaterial({ color: 0x70c4d4, transparent: true, opacity: 0.46 });
    // Two saddles on one continuous hazy island. Keep the toe just below
    // the horizon and render the overlapping slopes in one pass.
    const atoll = new THREE.SphereGeometry(1, 32, 6, 0, Math.PI*2, 0, Math.PI/2);
    const aPos = atoll.attributes.position;
    for (let i = 0; i < aPos.count; i++) {
      const x = aPos.getX(i), y = aPos.getY(i);
      const crest = 0.18 + 0.12*Math.exp(-24*(x+0.35)**2) + 0.05*Math.sin(x*12.6) + 0.035*Math.cos(x*21);
      aPos.setXYZ(i, x*2.45, y*crest, aPos.getZ(i)*0.54);
    }
    const distantIsland = new THREE.Mesh(atoll, this.farIsletMat);
    distantIsland.position.set(0.33, 0.036, -13.5);
    this.scene.add(distantIsland);

    // 3.5. Living Seaside Charm: Pastel Wooden Sailboat, Tapered Arched Seagulls & Cozy Awning Fairy Lights!
    this.sailboat = this.buildPastelSailboat(mats.matteDessert);
    this.sailboat.position.set(-1.1, -0.34, -9.2);
    this.palmCoveGroup.add(this.sailboat);

    const gullMat = new THREE.MeshBasicMaterial({ color: 0xfffef8, side: THREE.DoubleSide });
    const wing = buildSculptedLeafletGeo(0.145, 0.059, 0.036);
    const body = new THREE.SphereGeometry(0.020, 6, 4).scale(0.84, 0.74, 2.2);
    this.gullBodies = new THREE.InstancedMesh(body, gullMat, 3);
    this.gullWings = new THREE.InstancedMesh(wing, gullMat, 6);
    for (const batch of [this.gullBodies, this.gullWings]) {
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batch.frustumCulled = false;
      this.scene.add(batch);
    }
    this.scene.add(this.fairyGroup);

    // 4. Live 3D Slanted Rain Streaks across the beach vista (visible smoothly during Rainy Mint!)
    const rainCount = 64;
    const rainArr = new Float32Array(rainCount * 2 * 3);
    let rs = 99421;
    const rndR = () => {
      rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
      return rs / 4294967296;
    };
    for (let i = 0; i < rainCount; i++) {
      this.rainData.push({
        x: (rndR() - 0.5) * 11.5,
        y: (rndR() - 0.5) * 3.8,
        z: -6.2 - rndR() * 2.4,
        spd: 3.4 + rndR() * 2.0,
        len: 0.24 + rndR() * 0.16,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(rainArr, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xeaf8ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.renderOrder = 4;
    this.scene.add(this.rainLines);

    // 5. Live 3D Drifting Sakura Petals / Butter-Yellow Fireflies in the beach cove!
    const ambCount = 30;
    const ambArr = new Float32Array(ambCount * 3);
    for (let i = 0; i < ambCount; i++) {
      const x = (rndR() - 0.5) * 9.5;
      const y = -1.1 + rndR() * 2.4;
      const z = -6.8 - rndR() * 1.8;
      this.ambientData.push({ x, y, z, ph: rndR() * Math.PI * 2, spd: 0.45 + rndR() * 0.45 });
      ambArr[i * 3] = x;
      ambArr[i * 3 + 1] = y;
      ambArr[i * 3 + 2] = z;
    }
    const ambGeo = new THREE.BufferGeometry();
    this.ambientPosAttr = new THREE.BufferAttribute(ambArr, 3);
    ambGeo.setAttribute('position', this.ambientPosAttr);
    this.ambientMat = new THREE.PointsMaterial({
      map: mats.glowTex,
      color: 0xffb8cf,
      size: 0.20,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(ambGeo, this.ambientMat);
    this.ambientPoints.visible = false;
    this.ambientPoints.renderOrder = 5;
    this.scene.add(this.ambientPoints);

    this.camera.position.set(0, 0.30, 1.5);
    this.camera.lookAt(0, 0.22, -8.0);
  }

  /** Applies smooth real-time blended Animal Crossing weather & time-of-day uniforms to sky, sea, trees & particles! */
  applyWeather(w: BlendedWeather): void {
    this.oceanUniforms.uSkyTop.value.copy(w.skyTop);
    this.oceanUniforms.uSkyMid.value.copy(w.skyMid);
    this.oceanUniforms.uSkyLow.value.copy(w.skyLow);
    this.oceanUniforms.uCloudTop.value.copy(w.cloudTop);
    this.oceanUniforms.uCloudShade.value.copy(w.cloudShade);
    this.oceanUniforms.uCloudCover.value = w.cloudCover;
    this.oceanUniforms.uSeaFar.value.copy(w.seaFar);
    this.oceanUniforms.uSeaMid.value.copy(w.seaMid);
    this.oceanUniforms.uSeaNear.value.copy(w.seaNear);
    this.oceanUniforms.uFoamColor.value.copy(w.foamColor);
    this.oceanUniforms.uSandColor.value.copy(w.sandColor);
    this.oceanUniforms.uSunStrength.value = w.sunStrength;
    this.oceanUniforms.uSunColor.value.copy(w.sunColor);
    this.oceanUniforms.uSunPos.value.set(w.sunX * 0.76, w.sunY * 0.94);
    this.oceanUniforms.uMoonStrength.value = w.moonStrength;
    this.oceanUniforms.uMoonPos.value.set(w.moonX, w.moonY);
    this.oceanUniforms.uStarStrength.value = w.starStrength;
    this.oceanUniforms.uRainStrength.value = w.rainStrength;

    this.hemiLight.color.copy(w.vistaHemiSky);
    this.hemiLight.groundColor.copy(w.vistaHemiGround);
    this.hemiLight.intensity = w.vistaHemiInt;
    this.sunKey.color.copy(w.vistaSunColor);
    this.sunKey.intensity = w.vistaSunInt;
    this.sunKey.position.set(w.keyPos.x * 1.1, Math.max(3.5, w.keyPos.y * 0.8), 6.0);

    this.curRain = w.rainStrength;
    this.curPetal = w.petalStrength;
    this.curFirefly = w.fireflyStrength;
    this.farIsletMat.color.copy(w.seaFar).lerp(w.skyLow, 0.42);
  }

  /** Builds a sculpted Animal Crossing double-ended pastel wooden sailboat with wind-billowed 3D cloth sails! */
  private buildPastelSailboat(_mat: THREE.MeshStandardMaterial): THREE.Group {
    const grp = buildSculptedAcnhSailboat({
      stripeColor: 0x5eddc4,
      jibColor: 0xffb296,
      flagColor: 0xff6e96,
    });
    grp.scale.setScalar(0.90);
    return grp;
  }

  /** Builds a cute 1-draw-call pastel mint-and-cream striped scalloped beach cafe awning valance + sunset/night fairy bulbs! */
  private rebuildAwning(spanHalfW: number): void {
    for (const mesh of this.awningGroup.children) {
      if (mesh instanceof THREE.Mesh) mesh.geometry.dispose();
    }
    this.awningGroup.clear();
    for (const mesh of this.fairyGroup.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      mesh.geometry.dispose();
      mesh.material.dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    }
    this.fairyGroup.clear();

    const parts: BakePart[] = [];
    const stripeW = 0.64;
    const count = Math.ceil((spanHalfW * 2 + 1.2) / stripeW);
    const startX = -((count - 1) * stripeW) * 0.5;

    const slopeGeo = new THREE.BoxGeometry(stripeW - 0.008, 0.86, 0.12);
    const tabGeo = new THREE.CylinderGeometry(stripeW * 0.495, stripeW * 0.495, 0.12, 16);
    tabGeo.rotateX(Math.PI * 0.5);

    // Coral & cream cafe stripes: one warm accent at the top instead of yet more mint
    const mintCol = 0xf29a80;
    const creamCol = 0xfdf6e8;
    const mintRim = 0xdc7c66;
    const creamRim = 0xe8d8bc;

    for (let i = 0; i < count; i++) {
      const x = startX + i * stripeW;
      const isMint = i % 2 === 0;
      const col = isMint ? mintCol : creamCol;
      const rimCol = isMint ? mintRim : creamRim;
      parts.push({
        geo: slopeGeo,
        color: col,
        ao: [-0.43, 0.43, 0.94, 1.0],
        pos: [x, 1.72, -7.2],
        rot: [-0.14, 0, 0],
      });
      parts.push({
        geo: tabGeo,
        color: col,
        ao: [-0.32, 0.32, 0.88, 1.0],
        pos: [x, 1.28, -7.10],
      });
      parts.push({
        geo: tabGeo,
        color: rimCol,
        ao: [-0.32, 0.32, 0.80, 0.96],
        pos: [x, 1.235, -7.15],
        scale: [1.02, 1.02, 0.85],
      });
    }

    slopeGeo.dispose();
    tabGeo.dispose();
    this.awningGroup.add(new THREE.Mesh(bakeAndMerge(parts), this.awningMat));
    // Hide duplicate 3D awning so the pixel-perfect NB3 scalloped beach awning in HUD owns the top safe-area cleanly!
    this.awningGroup.visible = false;

    // Physically anchored beach-cafe festoon string lights tied directly between the LEFT and RIGHT palm trunks!
    // Zero floating ends in mid-air: rope knots wrap around both wooden palm trunks right below the coconuts,
    // sagging in a natural single catenary arc cleanly over the sunset/starry bay!
    const leftAnchorX = this.islandLeft.position.x + 0.33 * 0.86;
    const rightAnchorX = this.islandRight.position.x - 0.33 * 0.86;
    const anchorY = this.islandLeft.position.y + 0.34 * 0.86; // ~0.45, right under the palm coconuts!
    const anchorZ = this.islandLeft.position.z + 0.08 * 0.86; // ~-8.43, exact trunk Z plane!
    const spanW = Math.max(2.2, rightAnchorX - leftAnchorX);
    const sagDepth = Math.min(0.32, spanW * 0.082);

    // Physical hemp-rope knot collars hugging BOTH palm trunks
    const knotGeo = new THREE.TorusGeometry(0.115, 0.024, 7, 14);
    knotGeo.rotateX(Math.PI * 0.5);
    const hardware: BakePart[] = [
      { geo: knotGeo, color: 0x805836, pos: [leftAnchorX, anchorY, anchorZ] },
      { geo: knotGeo, color: 0x805836, pos: [rightAnchorX, anchorY, anchorZ] },
    ];

    // Smooth catenary cord points anchored firmly from left trunk knot -> sagging bay arc -> right trunk knot
    const cordPts: THREE.Vector3[] = [];
    const cordSamples = 17;
    for (let i = 0; i < cordSamples; i++) {
      const u = i / (cordSamples - 1);
      const cx = THREE.MathUtils.lerp(leftAnchorX, rightAnchorX, u);
      const sag = 4 * u * (1 - u) * sagDepth;
      cordPts.push(new THREE.Vector3(cx, anchorY - sag, anchorZ));
    }
    const cordCurve = new THREE.CatmullRomCurve3(cordPts);
    const cordGeo = new THREE.TubeGeometry(cordCurve, 32, 0.011, 6, false);
    hardware.push({ geo: cordGeo, color: 0x624732 });
    const countLights = Math.max(7, Math.min(11, Math.round(spanW * 2.1)));
    const socketGeo = new THREE.CylinderGeometry(.018, .025, .036, 6);
    const bulbs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.046, 8, 5).scale(.92, 1.19, .92),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), countLights,
    );
    const halos = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(.51, .51),
      new THREE.MeshBasicMaterial({
        map: this.glowTex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }), countLights,
    );
    const placement = new THREE.Matrix4();
    for (let i = 0; i < countLights; i++) {
      const p = cordCurve.getPointAt(.09 + .82*i/(countLights-1));
      hardware.push({ geo: socketGeo, color: 0x44332a, pos: [p.x, p.y-.018, p.z] });
      bulbs.setMatrixAt(i, placement.makeTranslation(p.x, p.y-.068, p.z));
      halos.setMatrixAt(i, placement.makeTranslation(p.x, p.y-.068, p.z+.05));
    }
    const fittings = new THREE.Mesh(bakeAndMerge(hardware), new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false,
    }));
    for (const g of [socketGeo, knotGeo, cordGeo]) g.dispose();
    this.fairyGroup.add(fittings, bulbs, halos);
    const tint = new THREE.Color();
    this.updateGarland = (clock, glow) => {
      fittings.material.opacity = THREE.MathUtils.smoothstep(glow, 0, .36);
      bulbs.material.opacity = Math.min(1, glow * 1.45);
      halos.material.opacity = glow * .68;
      for (let i = 0; i < countLights; i++) {
        const tw = .87 + .13 * Math.sin(clock * 2.8 + i * 1.1);
        bulbs.setColorAt(i, tint.setRGB(2.3*tw, 1.46*tw, .54*tw));
        halos.setColorAt(i, tint.setRGB(1.48*tw, .77*tw, .23*tw));
      }
      bulbs.instanceColor!.needsUpdate = true;
      halos.instanceColor!.needsUpdate = true;
    };
  }

  resize(width: number, bandHeight: number): void {
    const aspect = Math.max(0.5, width / Math.max(1, bandHeight));
    this.oceanUniforms.uAspect.value = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * 9.5;
    const halfW = halfH * aspect;
    const edgeX = Math.max(2.30, halfW * 0.84);
    this.islandLeft.position.x = -edgeX + 0.30;
    this.islandRight.position.x = edgeX - 0.30;
    this.sakuraLeft.position.x = -edgeX + 0.30;
    this.sakuraRight.position.x = edgeX - 0.30;
    this.windmillLeft.position.x = -edgeX + 0.30;
    this.windmillRight.position.x = edgeX - 0.30;
    for (const position of this.positionCoasts) position();
    this.bamboo?.layout(edgeX);

    if (Math.abs(edgeX - this.builtAwningSpan) > 0.35) {
      this.builtAwningSpan = edgeX;
      this.rebuildAwning(halfW + 0.5);
    }
  }

  setTheme(id: VistaThemeId): void {
    this.vistaTheme = id;
    this.palmCoveGroup.visible = id === 'palm_cove';
    this.sakuraGroup.visible = id === 'sakura_lighthouse';
    this.windmillGroup.visible = id === 'coral_windmill';
    if (id === 'bamboo_cove' && !this.bamboo) {
      this.bamboo = buildBambooCove(this.bambooSharedMats);
      this.bamboo.layout(this.islandRight.position.x + 0.30);
      this.scene.add(this.bamboo.root);
    }
    if (this.bamboo) this.bamboo.root.visible = id === 'bamboo_cove';
  }

  getTheme(): VistaThemeId {
    return this.vistaTheme;
  }

  update(dt: number): void {
    this.clock += dt;
    this.oceanUniforms.uTime.value = this.clock;
    // Integrate wind speed so a shower after a long session cannot teleport the clouds.
    this.oceanUniforms.uCloudDrift.value += dt * .008 * (1 + this.curRain);
    if (this.bamboo?.root.visible) this.bamboo.update(this.clock, this.curRain, this.curFirefly, this.curPetal, dt);

    // Gentle living tropical sea breeze swaying ONLY the palm frond crowns (keeps solid terraced cliffs firmly rooted!)
    const sway = 0.042 + this.curRain * 0.030;
    this.palmCrownLeft.rotation.z = Math.sin(this.clock * 1.25) * sway;
    this.palmCrownLeft.rotation.x = Math.cos(this.clock * 0.95) * sway * 0.45;
    this.palmCrownRight.rotation.z = Math.cos(this.clock * 1.15 + 0.6) * sway;
    this.palmCrownRight.rotation.x = Math.sin(this.clock * 0.90 + 0.4) * sway * 0.45;

    // Charming pastel sailboat gently sailing & bobbing across the distant cove!
    const sailCycle = Math.sin(this.clock * 0.075 - 0.6);
    const sailDir = Math.cos(this.clock * 0.075 - 0.6) >= 0 ? 1 : -1;
    this.sailboat.position.x = sailCycle * 1.20;
    this.sailboat.position.y = -0.32 + Math.sin(this.clock * 1.9) * 0.022;
    this.sailboat.rotation.z = Math.sin(this.clock * 1.6) * 0.045;
    this.sailboat.scale.x = sailDir * 0.72;
    this.sailboat.scale.y = 0.72;
    this.sailboat.scale.z = 0.72;

    // Vista 2 animations: warm pulsing lighthouse beacon + bobbing harbor buoy & coastal rowboat!
    if (this.vistaTheme === 'sakura_lighthouse') {
      const beaconPulse = 0.55 + 0.45 * Math.sin(this.clock * 2.1);
      const nightBoost = Math.max(this.curFirefly, this.curPetal * 0.65);
      (this.lighthouseBeacon.material as THREE.SpriteMaterial).opacity =
        (0.38 + nightBoost * 0.58) * beaconPulse;
      this.lighthouseBeacon.scale.setScalar(0.82 + nightBoost * 0.48 + beaconPulse * 0.18);
      this.harborBuoy.position.y = -0.58 + Math.sin(this.clock * 2.4) * 0.032;
      this.harborBuoy.rotation.z = Math.sin(this.clock * 1.9) * 0.10;
      this.sakuraRowboat.position.x = 0.45 + Math.sin(this.clock * 0.42) * 0.18;
      this.sakuraRowboat.position.y = -0.44 + Math.sin(this.clock * 2.0 + 1.1) * 0.026;
      this.sakuraRowboat.rotation.z = Math.cos(this.clock * 1.7) * 0.055;
    }

    // Vista 3 animation: smooth sea-breeze spinning windmill sails + pastel hot-air balloon drifting across the sky!
    if (this.vistaTheme === 'coral_windmill') {
      if (this.windmillRotor) {
        this.windmillRotor.rotation.z -= dt * (0.78 + this.curRain * 0.45);
      }
      this.hotAirBalloon.position.x = 0.18 + Math.sin(this.clock * 0.14) * 1.10;
      this.hotAirBalloon.position.y = 0.62 + Math.sin(this.clock * 0.85) * 0.09;
      this.hotAirBalloon.rotation.z = Math.cos(this.clock * 0.72) * 0.05;
    }

    // Graceful tiny white seagulls gliding across the sunlit sky (tuck away during night/heavy rain)
    const gullScale = 1 - THREE.MathUtils.smoothstep(Math.max(this.curFirefly, this.curRain), .27, .68);
    const gullVis = gullScale > .01;
    this.gullBodies.visible = this.gullWings.visible = gullVis;
    if (gullVis) {
      const pose = this.gullPose;
      for (let i = 0; i < this.gullBodies.count; i++) {
        const phase = i * 1.9;
        const x = ((this.clock * (0.24 + i*0.05) + phase*1.8) % 8.4) - 4.2;
        pose.position.set(x, 0.56 + i*0.14 + Math.sin(this.clock*1.3 + phase)*0.08, -8.8);
        pose.scale.setScalar((0.84 - i*0.12) * gullScale);
        pose.rotation.set(0, 0, 0);
        pose.updateMatrix();
        this.gullBodies.setMatrixAt(i, pose.matrix);
        const flap = Math.sin(this.clock * 5.4 + phase)*0.42 + 0.16;
        for (let k = 0; k < 2; k++) {
          // Mirror around Y by rotating, keeping positive instance determinants.
          pose.rotation.set(0.16, k*Math.PI, flap, 'YZX');
          pose.updateMatrix();
          this.gullWings.setMatrixAt(i*2 + k, pose.matrix);
        }
      }
      this.gullBodies.instanceMatrix.needsUpdate = this.gullWings.instanceMatrix.needsUpdate = true;
    }

    // Cozy glowing palm-to-palm cafe string lights blossom warmly during Sunset & Starry Night (Palm Cove only!)
    const fairyGlow =
      this.vistaTheme === 'palm_cove'
        ? Math.min(1, Math.max(this.curPetal * 0.78, this.curFirefly * 1.05))
        : 0;
    this.fairyGroup.visible = fairyGlow > .001;
    if (this.fairyGroup.visible) {
      // Subtle gentle vertical breath matching the palm breeze sway so cord stays physically alive
      this.fairyGroup.position.y = Math.sin(this.clock * 1.1) * 0.006;
      this.updateGarland?.(this.clock, fairyGlow);
    }

    // Update slanted rain streaks
    if (this.curRain > 0.02) {
      this.rainLines.visible = true;
      this.rainMat.opacity = this.curRain * 0.56;
      const arr = this.rainPosAttr.array as Float32Array;
      for (let i = 0; i < this.rainData.length; i++) {
        const d = this.rainData[i];
        d.y -= d.spd * dt;
        d.x -= d.spd * 0.24 * dt;
        if (d.y < -1.8) {
          d.y = 1.9;
          d.x = ((d.x + 6.5) % 12.0) - 5.5;
        }
        const o = i * 6;
        arr[o] = d.x;
        arr[o + 1] = d.y;
        arr[o + 2] = d.z;
        arr[o + 3] = d.x + d.len * 0.24;
        arr[o + 4] = d.y + d.len;
        arr[o + 5] = d.z;
      }
      this.rainPosAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Update sakura blossom petals (sunset OR Sakura Lighthouse Pier!) OR glowing warm butter-yellow fireflies (starry night)!
    const sakuraBonus = this.vistaTheme === 'sakura_lighthouse'
      ? .58 * (1 - THREE.MathUtils.smoothstep(this.curRain, .18, .72)) : 0;
    const effPetal = Math.max(this.curPetal, sakuraBonus);
    const ambStrength = Math.max(effPetal, this.curFirefly);
    if (ambStrength > 0.02) {
      this.ambientPoints.visible = true;
      const firefly = THREE.MathUtils.smoothstep(this.curFirefly - effPetal, -.36, .36);
      this.ambientMat.color.setHex(0xffb8d0).lerp(this.fireflyColor, firefly);
      this.ambientMat.size = .19 + .03 * firefly;
      this.ambientMat.opacity = ambStrength * (.82 + .06 * firefly);

      const arr = this.ambientPosAttr.array as Float32Array;
      for (let i = 0; i < this.ambientData.length; i++) {
        const d = this.ambientData[i];
        d.x += dt * (1 - firefly) * (0.48 + d.spd * 0.25);
        d.y -= dt * (1 - firefly) * (0.34 + d.spd * 0.16);
        if (d.y < -1.5 || d.x > 5.2) {
          d.y = 1.65;
          d.x = -5.0 + ((i * 0.73) % 8.5);
        }
        arr[i * 3] = d.x + THREE.MathUtils.lerp(Math.sin(this.clock * 2.2 + d.ph) * .12,
          Math.sin(this.clock * d.spd * 1.1 + d.ph) * .45, firefly);
        arr[i * 3 + 1] = THREE.MathUtils.lerp(d.y,
          d.y * .65 - .15 + Math.cos(this.clock * d.spd * 1.4 + d.ph) * .28, firefly);
        arr[i * 3 + 2] = d.z;
      }
      this.ambientPosAttr.needsUpdate = true;
    } else {
      this.ambientPoints.visible = false;
    }
  }
}
