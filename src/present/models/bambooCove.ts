// 《满杯海风》 (Brim & Breeze) Bamboo Cove Vista (竹影茶湾)
// Spec-unified & mobile-optimized 3D coastal bamboo-grove vista:
// - Shares sculpted C² ACNH island terraces (buildSculptedAcnhTerracePair + hand-painted grass/cliff NormalMaps),
//   sculpted coastal boulders, and matte material cache with Palm Cove / Sakura Lighthouse / Coral Windmill.
// - Low-poly custom curved bamboo leaf blades, 5-petal star-cushion camellias, spinning wooden waterwheel,
//   cascading waterfall, upswept turquoise-tiled tea pavilion, and sunset/night glowing lanterns & halos.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  buildSculptedAcnhTerracePair,
  buildSculptedCoastalBoulderGeo,
  makeAcnhMat,
  mergeSculptedGeos,
  placeSculptedGeo,
} from './acnhSculpt';

type Point = [number, number, number];
const TAU = Math.PI * 2;

export interface BambooCoveSharedMats {
  readonly turfMat: THREE.MeshStandardMaterial;
  readonly cliffMat: THREE.MeshStandardMaterial;
  readonly matteMat: THREE.MeshStandardMaterial;
  readonly glowTex: THREE.Texture;
}

/** Builds a crisp 8-triangle curved pointed bamboo blade (9x fewer tris than SphereGeometry!). */
function makeBambooLeafGeo(length: number): THREE.BufferGeometry {
  const w = 0.072;
  const h1 = length * 0.45;
  const h2 = length * 1.08;
  const h3 = length * 1.66;
  const z1 = 0.036;
  const z2 = 0.105;
  const z3 = 0.205;
  const pos = new Float32Array([
    0, 0, 0, // 0 base
    -w * 0.92, h1, z1, // 1 left lower
    w * 0.92, h1, z1, // 2 right lower
    -w * 0.64, h2, z2, // 3 left upper
    w * 0.64, h2, z2, // 4 right upper
    0, h3, z3, // 5 pointed tip
    0, h1, z1 + 0.024, // 6 front mid-ridge (gives plump 3D clay thickness!)
    0, h2, z2 + 0.020, // 7 front upper-ridge
  ]);
  const indices = [
    // Front arched face (with central mid-rib for soft sunlight highlight)
    0, 2, 6,
    0, 6, 1,
    1, 6, 7,
    1, 7, 3,
    6, 2, 4,
    6, 4, 7,
    3, 7, 5,
    7, 4, 5,
    // Back face so silhouette reads solid from every breeze angle
    0, 1, 2,
    1, 3, 2,
    2, 3, 4,
    3, 5, 4,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Builds a cute low-poly 5-petal scalloped camellia rosette (20 tris vs 600 tris for 5 spheres!). */
function makeCamelliaRosetteGeo(outerR: number, innerR: number, thick: number): THREE.BufferGeometry {
  const segs = 10; // 5 petal tips + 5 petal notches
  const pos: number[] = [0, 0, thick * 0.65]; // 0 front center
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * TAU;
    const r = i % 2 === 0 ? outerR : innerR;
    pos.push(Math.sin(a) * r, Math.cos(a) * r, i % 2 === 0 ? thick * 0.15 : -thick * 0.12);
  }
  const idx: number[] = [];
  for (let i = 0; i < segs; i++) {
    const next = (i + 1) % segs;
    idx.push(0, 1 + next, 1 + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Sweep the tiled roof around its four rising corners. The fascia folds back
 * underneath the eaves, leaving a continuous silhouette between tile ridges. */
function makePavilionRoof(): THREE.BufferGeometry {
  // half width, depth, height and upward corner lift
  const courses = [
    [.80, .57, .196, .074], [.975, .717, .188, .173],
    [1.01, .755, .242, .174], [.988, .744, .293, .171],
    [.81, .567, .412, .099], [.544, .376, .641, .041],
    [.347, .254, .864, .009], [.275, .172, 1.014, 0],
  ];
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const n = 28;
  const round = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), .40);
  courses.forEach(([w,d,h,lift], i) => {
    for (let j = 0; j < n; j++) {
      const x = round(Math.cos(TAU*j/n)), z = round(Math.sin(TAU*j/n));
      pos.push(x*w, h + lift*x*x + .025*lift*z*z, z*d);
      uv.push(j/n, i/(courses.length-1));
      if (i < courses.length-1) {
        const p = i*n+j, q = i*n+(j+1)%n;
        idx.push(p,p+n,q, q,p+n,q+n);
      }
    }
  });
  const last = n*(courses.length-1);
  for (let j=1; j<n-1; j++) idx.push(0,j,j+1, last,last+j+1,last+j);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** A closed, rounded ribbon. Distance along the bend drives the moving foam
 * so the streaks flow continuously from the wheel to the foot of the cliff. */
function createCascade() {
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -.89, .64), new THREE.Vector3(0, -.89, .94),
    new THREE.Vector3(0, -.99, 1.18), new THREE.Vector3(0, -1.22, 1.26),
    new THREE.Vector3(0, -1.46, 1.30),
  ]);
  const rows = 10, cols = 24;
  const pos: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const center = path.getPointAt(t), dir = path.getTangentAt(t);
    for (let j = 0; j < cols; j++) {
      const a = j * Math.PI * 2 / cols;
      const x = Math.sin(a);
      const bulge = .065 * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), .48)
        + .013 * Math.cos(x * 11 + .7*t) + .008 * Math.sin(21*x);
      pos.push(x * (.414 + .082*t*t), center.y + dir.z*bulge, center.z - dir.y*bulge);
      uv.push(.5+.5*x, t);
      if (i < rows) {
        const p = i*cols+j, q = i*cols+(j+1)%cols;
        indices.push(p, p+cols, q, q, p+cols, q+cols);
      }
    }
  }
  const last = rows*cols;
  for (let j=1; j<cols-1; j++) {
    indices.push(0,j,j+1, last,last+j+1,last+j);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const flow = { value: 0 };
  const mat = makeAcnhMat({ color: 0xffffff, roughness: .31 }, .08, .06);
  const compile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'bamboo_cascade';
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uFlow = flow;
    shader.vertexShader = 'varying vec2 vFall;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vFall = uv;');
    shader.fragmentShader = 'varying vec2 vFall; uniform float uFlow;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float x = vFall.x;
        float t = vFall.y;
        float drift = t*12. - uFlow;
        float ribbons = .5+.5*sin(x*28.+.23*sin(drift*.65)+.53*cos(x*48.));
        float streaks = smoothstep(.68,.995,ribbons)*smoothstep(-.55,.85,sin(drift+6.*sin(x*11.)));
        float froth = smoothstep(.75,.94,t+.045*sin(x*37.+uFlow));
        vec3 fall = mix(vec3(.034,.36,.50),vec3(.19,.82,.79),ribbons*.43+.52*(1.-t));
        diffuseColor.rgb *= mix(fall,vec3(.86,1.,.98),max(froth,streaks*.79));
      `);
  };
  return { mesh: new THREE.Mesh(geo, mat), flow };
}

/** Builds the 竹影茶湾 (Bamboo Cove) vista using shared ACNH materials, sculpted islands & mobile-tight geometry. */
export function buildBambooCove(sharedMats?: BambooCoveSharedMats) {
  const root = new THREE.Group();
  const left = new THREE.Group();
  const right = new THREE.Group();
  root.add(left, right);

  const clay = sharedMats?.matteMat ?? makeAcnhMat({ vertexColors: true, roughness: 0.72 }, 0.08, 0.10);
  const silk = makeAcnhMat({ vertexColors: true, roughness: 0.58, emissive: 0xff6218 }, 0.08, 0.08);
  const parts: THREE.BufferGeometry[] = [];

  const put = (g: THREE.BufferGeometry, c: number, p: Point, roll = 0) => {
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const tint = new THREE.Color(c);
    g.computeBoundingBox();
    const bounds = g.boundingBox!;
    const spanY = Math.max(0.001, bounds.max.y - bounds.min.y);
    for (let i = 0; i < pos.count; i++) {
      const y = (pos.getY(i) - bounds.min.y) / spanY;
      const ao = 0.72 + 0.34 * y;
      colors[i * 3] = Math.min(1, tint.r * ao);
      colors[i * 3 + 1] = Math.min(1, tint.g * ao);
      colors[i * 3 + 2] = Math.min(1, tint.b * (ao * 0.86 + 0.14));
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (roll !== 0) g.rotateZ(roll);
    g.translate(p[0], p[1], p[2]);
    parts.push(g);
  };

  const bake = (parent: THREE.Object3D, mat: THREE.Material = clay) => {
    const m = new THREE.Mesh(mergeSculptedGeos(parts), mat);
    for (const g of parts) g.dispose();
    parts.length = 0;
    parent.add(m);
    return m;
  };

  const oval = (c: number, p: Point, size: Point, a = 0, wSeg = 7, hSeg = 5) =>
    put(new THREE.SphereGeometry(1, wSeg, hSeg).scale(size[0], size[1], size[2]), c, p, a);
  const beam = (c: number, p: Point, size: Point, a = 0) =>
    put(new RoundedBoxGeometry(size[0], size[1], size[2], 1, 0.025), c, p, a);
  const box = (c: number, p: Point, size: Point, a = 0) =>
    put(new THREE.BoxGeometry(size[0], size[1], size[2]), c, p, a);
  const ring = (c: number, p: Point, radius: number, r: number, tSeg = 18, rSeg = 6) =>
    put(new THREE.TorusGeometry(radius, r, rSeg, tSeg), c, p);

  const wood = 0x9a4825;
  const honey = 0xe18b38;
  const gold = 0xffc453;
  const teal = 0x14606a;

  const groves: THREE.Mesh[] = [];

  // Helper to populate sculpted ACNH island base + shoreline boulders + camellia bushes + swaying bamboo grove
  const buildIslandBaseAndGrove = (side: -1 | 1, parent: THREE.Group) => {
    if (sharedMats) {
      // Spec-unified C² ACNH sculpted cliff + hand-painted grass turf cushion (matches all 3 sibling vistas!)
      const terrace = buildSculptedAcnhTerracePair(1.56, 1.06, 0.42, 8, side < 0 ? 61 : 73);
      const cliffG = placeSculptedGeo(terrace.cliffGeo, [0, -1.44, 0.04]);
      const turfG = placeSculptedGeo(terrace.turfGeo, [0, -1.44, 0.04]);
      parent.add(new THREE.Mesh(cliffG, sharedMats.cliffMat));
      parent.add(new THREE.Mesh(turfG, sharedMats.turfMat));
      terrace.cliffGeo.dispose();
      terrace.turfGeo.dispose();

      // Warm sandy shoreline apron hugging the cliff base cleanly into the sea
      const apron = new THREE.SphereGeometry(1.78, 22, 8, 0, TAU, 0, Math.PI * 0.5);
      apron.scale(1.04, 0.11, 0.72);
      put(apron, 0xf2d194, [0, -1.50, 0.06]);
    } else {
      oval(0xedb672, [0, -1.31, 0], [1.65, 0.44, 1.04], 0, 10, 6);
      oval(0x83bf40, [0, -1.11, 0], [1.51, 0.35, 1.0], 0, 10, 6);
    }

    // Sculpted mossy shoreline pebbles/boulders hugging the front cliff toe cleanly outside the terrace rim
    for (let i = 0; i < 6; i++) {
      const u = i - 2.5;
      const x = u * 0.48;
      // On left island, leave a natural rocky notch in front of the waterfall cascade!
      if (side < 0 && Math.abs(x) < 0.36) continue;
      const zCurve = 1.06 - u * u * 0.048;
      const b = buildSculptedCoastalBoulderGeo(0.24, 0.16, 0.20, (side < 0 ? 10 : 30) + i * 5);
      const placed = placeSculptedGeo(b, [x, -1.32 + 0.03 * Math.sin(i * 5), zCurve], [0, i * 0.6, 0]);
      b.dispose();
      parts.push(placed);
    }

    // Lush camellia flower bushes (clean low-poly bush clumps + 5-petal rosette blossoms!)
    for (const sign of [-1, 1]) {
      const bx = sign * 0.96;
      for (let j = 0; j < 4; j++) {
        const u = j - 1.5;
        const x = bx + u * 0.17;
        const y = -0.84 + 0.12 * Math.cos(u);
        oval(j % 2 ? 0x62b444 : 0x379059, [x, y, 0.48], [0.24, 0.28, 0.20], -u * 0.38, 7, 5);
        put(makeCamelliaRosetteGeo(0.095, 0.048, 0.045), j % 2 ? 0xfff6ce : 0xff7473, [x, y, 0.67], j * 0.5);
        oval(gold, [x, y, 0.705], [0.036, 0.036, 0.026], 0, 5, 4);
      }
    }
  };

  const buildSwayingBambooGrove = (side: -1 | 1, parent: THREE.Group) => {
    const stalks = side === -1 ? 6 : 4;
    for (let j = 0; j < stalks; j++) {
      const x = side * (0.92 - j * 0.29);
      const step = [0.51, 0.44, 0.49, 0.37, 0.41, 0.32][j];
      const lean = side * (0.14 - j * 0.063);
      for (let i = 0; i < 5; i++) {
        const u = x + lean * i;
        const v = step * i;
        const a = -Math.atan2(lean, step);
        const segLen = Math.hypot(lean, step) + 0.02;
        put(
          new THREE.CylinderGeometry(0.062, 0.074, segLen, 6, 1, false),
          j % 2 ? 0x7dbf45 : 0x489557,
          [u + lean * 0.5, v + step * 0.5, -0.28 * j],
          a,
        );
        put(
          new THREE.CylinderGeometry(0.079, 0.082, 0.042, 6, 1, false),
          0xbcda63,
          [u, v, -0.28 * j],
          a,
        );
        if (i < 2) continue;
        for (let k = -2; k <= 2; k++) {
          const length = 0.29 + 0.12 * Math.cos(i + k + j);
          const tilt = k * 0.78 + 0.72 * Math.sin(i * 7 + j);
          put(
            makeBambooLeafGeo(length),
            [0x3e985a, 0x8dc945, 0x5dbb52][(k + 2 + i) % 3],
            [u, v, -0.28 * j],
            tilt,
          );
        }
      }
    }
    const grove = bake(parent);
    grove.position.set(side * 0.22, -0.89, -0.38);
    groves.push(grove);
  };

  // ── Left Island: Sculpted Terrace + Camellias + Waterwheel Trestle + Waterfall (1 static matte draw call!) ──
  buildIslandBaseAndGrove(-1, left);
  for (const s of [-1, 1]) beam(wood, [s * 0.28, -0.72, 0.20], [0.12, 1.0, 0.14], s * 0.45);
  beam(honey, [0, -0.99, 0.25], [1.47, 0.11, 0.29]);

  const cascade = createCascade();
  left.add(cascade.mesh);
  for (let i = -3; i <= 3; i++) {
    const x = i * .132;
    oval(0xeaffff, [x, -1.41 + 0.03 * Math.sin(i * 7), 1.36], [0.136, 0.10, 0.125], 0, 6, 4);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.16;
    oval(0xe9fff3, [x, -0.89 + 0.035 * Math.cos(i * 5), 1.04], [0.128, 0.058, 0.098], 0, 6, 4);
  }
  bake(left);
  buildSwayingBambooGrove(-1, left);

  // Spinning wooden paddle wheel (1 animated draw call)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    box(i % 2 ? honey : 0xc56a2f, [0.67 * Math.cos(a), 0.67 * Math.sin(a), 0], [0.15, 0.08, 0.35], a);
    if (i % 3 === 0) box(wood, [0, 0, 0], [1.24, 0.082, 0.15], a * 0.5);
  }
  for (const z of [-0.115, 0.115]) ring(wood, [0, 0, z], 0.59, 0.069, 18, 6);
  ring(honey, [0, 0, 0.175], 0.59, 0.022, 18, 5);
  oval(honey, [0, 0, 0.11], [0.18, 0.18, 0.20], 0, 8, 6);
  oval(gold, [0, 0, 0.29], [0.088, 0.088, 0.066], 0, 7, 5);
  const wheel = bake(left);
  wheel.position.set(0.07, -0.30, 0.55);

  // ── Right Island: Sculpted Terrace + Camellias + Turquoise Tea Pavilion (1 static matte draw call!) ──
  buildIslandBaseAndGrove(1, right);
  beam(0xffdea2, [0, -0.25, 0], [1.31, 1.15, 0.88]);
  for (const s of [-1, 1]) {
    box(0xb83d25, [s * 0.59, -0.25, 0.46], [0.12, 1.17, 0.15]);
    box(gold, [s * 0.59, 0.15, 0.46], [0.15, 0.11, 0.19]);
    box(wood, [s * 0.59, -0.73, 0.46], [0.15, 0.16, 0.19]);
    box(0xca562b, [s * 0.72, -0.59, 0.71], [0.083, 0.42, 0.101]);
    oval(gold, [s * 0.72, -0.37, 0.71], [0.064, 0.064, 0.064], 0, 6, 4);
    box(honey, [s * 0.72, -0.499, 0.22], [0.095, 0.083, 1.0]);
  }
  beam(wood, [0, -0.79, 0], [1.64, 0.15, 1.25]);
  beam(wood, [0, 0.265, 0], [1.66, 0.22, 1.30]);
  for (let i = -4; i <= 4; i++) {
    box(0xd46627, [i * 0.179, 0.25, 0.668], [0.105, 0.148, 0.116]);
  }
  // Circular moon-window lattice frame
  ring(wood, [0, -0.245, 0.50], 0.347, 0.045, 20, 6);
  for (const i of [-1, 0, 1]) {
    box(wood, [0.155 * i, -0.245, 0.517], [0.031, i === 0 ? 0.65 : 0.58, 0.035]);
    box(wood, [0, -0.245 + 0.155 * i, 0.517], [i === 0 ? 0.65 : 0.58, 0.031, 0.035]);
  }
  put(makePavilionRoof(), 0x156d77, [0, 0, 0]);
  // Sculpted turquoise glazed ridge tiles & gilded eave bosses
  for (let k = -4; k <= 4; k++) {
    const x = k * 0.22;
    const bend = x * x;
    const tile = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0.265 + 0.167 * bend, 0.773),
      new THREE.Vector3(x * 0.79, 0.418 + 0.103 * bend, 0.588),
      new THREE.Vector3(x * 0.52, 0.654 + 0.04 * bend, 0.388),
      new THREE.Vector3(x * 0.277, 1.023, 0.18),
    ]);
    const jade = k % 2 ? 0x3abaa9 : 0x2f9e9b;
    put(new THREE.TubeGeometry(tile, 5, 0.061, 5, false), jade, [0, 0, 0]);
    oval(jade, [x, 0.265 + 0.167 * bend, 0.77], [0.075, 0.075, 0.075], 0, 6, 4);
    if (Math.abs(k) === 4 || k === 0) {
      oval(gold, [x, 0.265 + 0.167 * bend, 0.84], [0.036, 0.036, 0.024], 0, 5, 4);
    }
  }
  oval(teal, [0, 1.013, 0], [0.37, 0.106, 0.308], 0, 8, 5);
  oval(gold, [0, 1.14, 0], [0.134, 0.15, 0.134], 0, 7, 5);
  oval(honey, [0, 1.285, 0], [0.061, 0.097, 0.061], 0, 6, 4);
  bake(right);
  buildSwayingBambooGrove(1, right);

  // Glowing honey-gold moon window silk
  oval(0xffc24b, [0, -0.245, 0.458], [0.335, 0.335, 0.039], 0, 10, 6);
  bake(right, silk);

  // Twin swaying crimson lanterns + warm sunset/night additive glow halos
  const lanternHalos: THREE.Sprite[] = [];
  const lanterns = [-1, 1].map((s) => {
    box(wood, [0, -0.117, 0], [0.028, 0.23, 0.028]);
    const paper = new THREE.LatheGeometry([
      new THREE.Vector2(0, -.16), new THREE.Vector2(.071, -.156),
      new THREE.Vector2(.128, -.096), new THREE.Vector2(.141, 0),
      new THREE.Vector2(.128, .096), new THREE.Vector2(.071, .156), new THREE.Vector2(0, .16),
    ], 12);
    const pos = paper.attributes.position;
    for (let i=0; i<pos.count; i++) {
      const rib = Math.floor(i/7)%2 ? .934 : 1;
      pos.setXYZ(i, pos.getX(i)*rib, pos.getY(i), pos.getZ(i)*rib);
    }
    paper.computeVertexNormals();
    put(paper, 0xff5033, [0,-.297,0]);
    for (const y of [-0.456, -0.139]) oval(gold, [0, y, 0], [0.079, 0.034, 0.079], 0, 7, 4);
    oval(0xffb32e, [0, -0.533, 0], [0.033, 0.09, 0.033], 0, 5, 4);
    const m = bake(right, silk);
    m.position.set(s * 0.812, 0.385, 0.74);
    if (sharedMats?.glowTex) {
      const hMat = new THREE.SpriteMaterial({
        map: sharedMats.glowTex,
        color: 0xffa852,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(hMat);
      halo.position.set(0, -0.30, 0.08);
      halo.scale.setScalar(0.62);
      m.add(halo);
      lanternHalos.push(halo);
    }
    return m;
  });

  right.rotation.y = -0.26;
  left.rotation.y = 0.16;

  return {
    root,
    layout(edge: number) {
      left.position.set(-edge + 0.36, 0, -8.5);
      right.position.set(edge - 0.58, 0, -8.5);
    },
    update(t: number, rain: number, night: number, dusk: number, dt: number) {
      const glow = Math.max(night, dusk * 0.72);
      cascade.flow.value = t * 9.6;
      wheel.rotation.z -= dt * (0.39 + rain * 0.24);
      silk.emissiveIntensity = 0.12 + 0.62 * glow + 0.08 * Math.sin(t * 2.0);
      const swayAmp = 0.14 + 0.10 * rain;
      lanterns.forEach((m, i) => {
        m.rotation.z = swayAmp * Math.sin(t * 2.3 + i);
      });
      for (let i = 0; i < lanternHalos.length; i++) {
        const halo = lanternHalos[i];
        const tw = 0.86 + 0.14 * Math.sin(t * 2.6 + i * 1.4);
        halo.visible = glow > 0.04;
        if (halo.visible) {
          (halo.material as THREE.SpriteMaterial).opacity = glow * 0.52 * tw;
          halo.scale.setScalar(0.56 + glow * 0.28 * tw);
        }
      }
      groves[0].rotation.z = (0.034 + rain * 0.022) * Math.sin(t * 1.6);
      groves[1].rotation.z = (0.030 + rain * 0.020) * Math.sin(t * 1.6 + 0.9);
    },
  };
}
