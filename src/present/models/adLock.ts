import * as THREE from 'three';
import { bakeAndMerge, type BakePart } from '../look/materials';
import {
  buildCounterRelief, buildSculptedFlutedScallopGeo, getBeerFoamTextures,
  getScallopTextures, makeAcnhMat, mergeSculptedGeos, turnCeramic,
} from './acnhSculpt';

const IVORY = 0xfff6d9, GOLD = 0xffb13e, NAVY = 0x123156;
const templates: THREE.Group[] = [];
let badge: THREE.Mesh | undefined;
let enamel: THREE.MeshStandardMaterial | undefined;

function mount(root: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = mesh.userData.counterBatch = true;
  root.add(mesh);
}

// Closed, rolled edges around the lid, strap tabs and clapperboard.
function panel(w: number, d: number, h: number, radius: number) {
  const b = Math.min(h * .46, radius * .66);
  return buildCounterRelief(w, d, radius, [
    [b, 0, 1, 0], [b * .28, b * .28, 1, 0], [0, b, 1, 0],
    [0, h - b, 1, 0], [b * .28, h - b * .28, 1, 0], [b, h, 1, 0],
  ], 4);
}

function bake(parts: BakePart[]) {
  const geo = bakeAndMerge(parts);
  for (const part of parts) part.geo.dispose();
  return geo;
}

/** The upper rail and play button stand proud of the ink-blue recess. */
function makeBadge() {
  const arrow = new THREE.Shape();
  arrow.moveTo(-.087, -.096);
  arrow.quadraticCurveTo(-.087, -.134, -.051, -.114);
  arrow.lineTo(.119, -.019);
  arrow.quadraticCurveTo(.153, 0, .119, .019);
  arrow.lineTo(-.051, .114);
  arrow.quadraticCurveTo(-.087, .134, -.087, .096);
  arrow.closePath();
  const play = new THREE.ExtrudeGeometry(arrow, {
    depth: .015, bevelSegments: 3, bevelThickness: .01, bevelSize: .01, curveSegments: 5,
  }).rotateX(-Math.PI / 2);
  const parts: BakePart[] = [
    { geo: panel(.602, .468, .066, .075), color: IVORY, ao: [0, .066, .36, 1] },
    { geo: panel(.553, .422, .036, .056), color: NAVY, pos: [0, .048, 0] },
    { geo: panel(.554, .104, .032, .036), color: 0x0d2440, pos: [0, .072, -.162] },
    { geo: play, color: 0xfffbe6, pos: [0, .089, .052] },
  ];
  for (let i = 0; i < 4; i++) {
    const stripe = panel(.058, .092, .012, .009);
    stripe.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, 0, -.58, 0));
    parts.push({ geo: stripe, color: IVORY, pos: [i * .114 - .148, .097, -.162] });
  }
  parts.push({
    geo: turnCeramic([[0, 0], [.029, 0], [.028, .009], [.021, .016], [0, .018]], 12),
    color: GOLD, pos: [-.222, .101, -.162],
  });
  return new THREE.Mesh(bake(parts), makeAcnhMat({ vertexColors: true, roughness: .68, envMapIntensity: .12 }, .02));
}

// Use only the fine, near-white pores at the top of the foam map for the
// matte vinyl finish. Keep the saturated block colours in the vertex data.
function addVinyl(root: THREE.Group, geo: THREE.BufferGeometry) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[2 * i] = .5 + p.getX(i) * .82;
    uv[2 * i + 1] = .72 - p.getZ(i) * .4 + p.getY(i) * .32;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  enamel ??= makeAcnhMat({
    ...getBeerFoamTextures(), normalScale: new THREE.Vector2(.12, .12),
    vertexColors: true, roughness: .53,
  });
  mount(root, geo, enamel);
}

function lifebuoy(root: THREE.Group) {
  // Continuous inflated tube, four broad ivory bands with gold piping.
  const ring = new THREE.TorusGeometry(.397, .154, 16, 80).rotateX(-Math.PI / 2)
    .scale(1, .94, .79).translate(0, .157, .024).toNonIndexed();
  const p = ring.attributes.position, rgb = new THREE.Color();
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    // Use each face's longitude to get a sharp boundary across the seam.
    const u = ring.attributes.uv;
    const band = Math.floor((u.getX(i) + u.getX(i + 1) + u.getX(i + 2)) * 80 / 3) % 20;
    const dist = Math.abs(band - 9.5);
    const tint = dist < 3 ? IVORY : dist < 4 ? GOLD : 0xf64634;
    for (let j = i; j < i + 3; j++) {
      const t = THREE.MathUtils.smoothstep(p.getY(j), 0, .24);
      rgb.setHex(tint).multiplyScalar(.5 + .5 * t).toArray(colors, j * 3);
    }
  }
  ring.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // The perimeter line tucks back into the tube at each reflective band.
  const line = new THREE.TorusGeometry(.552, .023, 8, 64).rotateX(-Math.PI / 2);
  const q = line.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const wave = Math.cos(line.attributes.uv.getX(i) * 8 * Math.PI);
    const r = .993 + .024 * wave;
    q.setXYZ(i, q.getX(i) * r, .152 - .028 * wave + q.getY(i), q.getZ(i) * .79 * r + .024);
  }
  const cord = bake([{ geo: line, color: 0xf5c16d, ao: [.09, .18, .55, 1] }]);
  addVinyl(root, mergeSculptedGeos([ring, cord]));
  ring.dispose();
  cord.dispose();
}

function suitcase(root: THREE.Group) {
  const teal = 0x138e92;
  const parts: BakePart[] = [
    { geo: panel(1.055, .72, .167, .136), color: 0xf48b29, ao: [0, .16, .45, 1] },
    { geo: panel(1.064, .734, .046, .14), color: 0xa84a27, pos: [0, .137, 0] },
    { geo: panel(1.061, .731, .148, .14), color: 0xffb528, pos: [0, .166, 0], ao: [0, .14, .52, 1] },
    { geo: panel(.285, .059, .051, .028), color: teal, pos: [0, .134, .423] },
  ];
  for (const s of [-1, 1]) {
    const x = s * .384;
    parts.push(
      { geo: panel(.095, .754, .322, .039), color: teal, pos: [x, .006, 0], ao: [0, .32, .46, 1] },
      { geo: panel(.12, .092, .095, .023), color: GOLD, pos: [x, .11, .355] },
      { geo: panel(.074, .127, .074, .026), color: GOLD, pos: [s * .15, .122, .401] },
      { geo: panel(.058, .021, .044, .009), color: 0xa84a27, pos: [x, .136, .397] },
      { geo: turnCeramic([[0, 0], [.027, 0], [.025, .01], [0, .016]], 12),
        color: GOLD, pos: [x, .326, -.263] },
    );
  }
  addVinyl(root, bake(parts).translate(0, .012, .016));
}

function scallop(root: THREE.Group) {
  const shell = buildSculptedFlutedScallopGeo(.65);
  // Ease the high points on the 11 flutes, keeping a round outer lip.
  const { position, uv, color } = shell.attributes;
  for (let i = 0; i < position.count; i++) {
    const crest = Math.cos(uv.getX(i) * 22 * Math.PI);
    const roll = Math.pow(uv.getY(i), 3) * crest;
    position.setXYZ(i, position.getX(i) * (1 - .035 * roll), position.getY(i) - .011 * roll,
      position.getZ(i) * (1 - .05 * roll));
    color.setY(i, color.getY(i) * (.92 + .18 * crest));
  }
  shell.computeVertexNormals();
  shell.rotateY(Math.PI).scale(1, .96, 1.17).rotateX(.22).translate(0, .078, .128);
  mount(root, shell, makeAcnhMat({
    ...getScallopTextures(), normalScale: new THREE.Vector2(.36, .36),
    color: 0xffaead, vertexColors: true, roughness: .39,
  }));
  const parts: BakePart[] = [{
    geo: turnCeramic([[0, .012], [.29, .012], [.38, .049], [.414, .106], [.385, .16], [0, .205]], 32),
    color: 0xce5273, ao: [.01, .18, .5, .96], scale: [1.15, 1, .88],
  }];
  for (let i = -4; i <= 4; i++) {
    const r = i === 0 ? .082 : .065 - .003 * Math.abs(i);
    parts.push({
      geo: turnCeramic([[0, -r], [r * .8, -r * .6], [r, 0], [r * .8, r * .6], [r * .45, r * .89], [0, r]], 16),
      color: i % 2 ? GOLD : IVORY, pos: [.447 * Math.sin(i * .281), .091 + .011 * Math.abs(i), .388 * Math.cos(i * .281)],
      ao: [-r, r, .48, 1],
    });
  }
  addVinyl(root, bake(parts));
}

/** Per-cell transforms, shared GPU assets across every snapshot and undo. */
export function createAdLock(variant: number): THREE.Group {
  const index = variant === 1 || variant === 2 ? variant : 0;
  if (!templates[index]) {
    const root = new THREE.Group();
    [lifebuoy, suitcase, scallop][index](root);
    const sign = (badge ??= makeBadge()).clone();
    sign.userData.counterBatch = sign.castShadow = sign.receiveShadow = true;
    sign.rotation.x = [.32, .32, .48][index];
    sign.position.set(0, [.341, .38, .334][index], [.161, .157, .169][index]);
    root.add(sign);
    templates[index] = root;
  }
  return templates[index].clone();
}
