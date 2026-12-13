import * as THREE from 'three';
import { bakeAndMerge, type BakePart } from '../look/materials';
import { buildSculptedLeafletGeo, buildSculptedTaperedTubeGeo } from './acnhSculpt';

type SavoryId = 'nori_onigiri' | 'shrimp_sushi' | 'cheese_burger' | 'tomato_pizza';
type Dish = { matte: THREE.BufferGeometry; gloss?: THREE.BufferGeometry };
type Point = [number, number, number];

const tau = Math.PI * 2;
const soft = (v: number, exponent: number) => Math.sign(v) * Math.abs(v) ** exponent;

/** Closed food silhouettes built from stacked cross sections. X,Z wind around +Y;
 * the same profile can also run along the shrimp by rotating the axes. */
function loft<T>(steps: number, sections: T[], sample: (ring: T, a: number) => Point) {
  const xyz: number[] = [], index: number[] = [];
  for (const ring of sections) {
    for (let i = 0; i < steps; i++) xyz.push(...sample(ring, tau * i / steps));
  }
  for (let k = 0; k < sections.length - 1; k++) {
    for (let i = 0; i < steps; i++) {
      const a = k * steps + i, b = k * steps + (i + 1) % steps;
      index.push(a, a + steps, b, b, a + steps, b + steps);
    }
  }
  for (const k of [0, sections.length - 1]) {
    const mid: Point = [0, 0, 0];
    const centre = xyz.length / 3;
    for (let i = 0; i < steps; i++) {
      const a = k * steps + i, b = k * steps + (i + 1) % steps;
      for (let j = 0; j < 3; j++) mid[j] += xyz[3 * a + j] / steps;
      index.push(centre, k ? b : a, k ? a : b);
    }
    xyz.push(...mid);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function rounded(steps: number, profile: number[][], wobble = 0) {
  return loft(steps, profile, ([radius, y], a) => {
    const r = radius * (1 + wobble * (Math.sin(3 * a + y * 15) + .6 * Math.sin(7 * a)));
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
}

function pebble(rx: number, ry: number, rz: number, steps = 7) {
  return loft(steps, [-.86, 0, .86], (h, a) => {
    const r = Math.sqrt(1 - h * h);
    return [rx * r * Math.cos(a), ry * h, rz * r * Math.sin(a)];
  });
}

function finish(matte: BakePart[], gloss: BakePart[] = []): Dish {
  const dish: Dish = { matte: bakeAndMerge(matte) };
  if (gloss.length) dish.gloss = bakeAndMerge(gloss);
  for (const geo of new Set([...matte, ...gloss].map(p => p.geo))) geo.dispose();
  return dish;
}

function onigiri(): Dish {
  // Lean the summit back slightly so the triangular face reads from above.
  const rice = loft(24, [
    [.117, 0, .078, .023], [.141, .015, .096, .023], [.147, .047, .105, .018],
    [.139, .088, .101, .003], [.114, .132, .088, -.019],
    [.081, .184, .075, -.039], [.050, .219, .057, -.056], [.027, .233, .035, -.065],
  ], ([w, y, d, z], a) => {
    const ripple = 1 + .021 * Math.cos(a * 8 + y * 65);
    return [w * soft(Math.cos(a), .68) * ripple, y, z + d * soft(Math.sin(a), .68) * ripple];
  });
  // Nori wraps around the rounded toe, with a shallow convex front and folded top.
  const nori = loft(24, [[.048, .001, .086, .024], [.056, .014, .103, .024],
    [.057, .047, .110, .020], [.056, .087, .103, .010], [.055, .129, .094, -.014],
    [.050, .137, .088, -.018]], ([w, y, d, z], a) =>
    [w * soft(Math.cos(a), .23), y, z + d * soft(Math.sin(a), .23)]);
  const matte: BakePart[] = [
    { geo: rice, color: 0xfff7df, ao: [0, .18, .62, 1] },
    { geo: nori, color: 0x173b41, ao: [0, .14, .52, 1] },
  ];
  const grain = pebble(.016, .008, .009, 6);
  for (const sign of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      matte.push({
        geo: grain, color: k === 1 ? 0xf6deb7 : 0xfffbe7,
        pos: [sign * (.111 - k * .016), .074 + k * .034, [.088, .070, .046][k]],
        rot: [0, sign * .3, sign * (.4 - k * .42)],
      });
    }
  }
  const sesame = pebble(.013, .006, .007, 6);
  for (const [x, y, z, tilt] of [[-.052,.171,.039,.3],[.036,.187,.030,-.6],[.071,.158,.040,.5]]) {
    matte.push({ geo: sesame, color: 0x543529, pos: [x, y, z], rot: [1.05, 0, tilt] });
  }
  const leaf = buildSculptedLeafletGeo(.059, .043, .016, 5);
  matte.push({ geo: leaf, color: 0x6dbb40, pos: [.006, .228, -.052], rot: [.48, .34, .18] });
  return finish(matte, [
    { geo: pebble(.045, .038, .040, 12), color: 0xed4131, pos: [-.008, .235, -.046], ao: [-.035, .032, .55, 1] },
  ]);
}

function nigiri(): Dish {
  const rice = loft(20, [[.096, 0, .065], [.113, .015, .081], [.119, .06, .089],
    [.113, .1, .081], [.079, .122, .062]], ([w, y, d], a) => {
    const r = 1 + .032 * Math.sin(7 * a + y * 38);
    return [-.019 + w * r * soft(Math.cos(a), .72), y, d * r * soft(Math.sin(a), .72)];
  });
  const matte: BakePart[] = [{ geo: rice, color: 0xfff7df, ao: [0, .11, .60, 1] }];
  const grain = pebble(.021, .009, .009, 6);
  for (let i = 0; i < 6; i++) {
    matte.push({ geo: grain, color: i % 2 ? 0xfff9df : 0xf8e2c1,
      pos: [-.105 + .033*i, .035 + .022 * (i % 2), [.065, .084, .084, .087, .080, .077][i]],
      rot: [0, 0, .48 * Math.sin(i*4)] });
  }

  // A poached prawn draped over the rice. The orange scales follow its arch
  // and sweep towards the tail, leaving curved ivory seams between sections.
  const shell = (x: number, angle: number, lift: number): Point => {
    const t = (x + .15) / .27;
    const nose = .26 + .74 * Math.sqrt(THREE.MathUtils.clamp(t * 5, 0, 1));
    const w = (.098 - .052 * t*t) * nose;
    const z = Math.cos(angle);
    const crown = Math.sin(angle);
    return [x - .017 * z*z * Math.sin(Math.PI * t),
      .143 + .019*Math.sin(Math.PI*t) - .031*z*z*nose + (.031 + lift)*crown*nose,
      w * z + lift * z];
  };
  // Cross sections revolve from +Z up to +Y around the long axis (+X).
  const ivory = loft(14, [-.148, -.124, -.058, .012, .072, .115], (x, a) => shell(x, a, 0));
  matte.push({ geo: ivory, color: 0xffecdc, ao: [.087, .163, .65, 1] });
  const gloss: BakePart[] = [];
  for (const [x0, x1, color] of [[-.150,-.099,0xff6037],[-.083,-.037,0xff824d],[-.020,.021,0xff6638],
    [.039,.074,0xff7541],[.086,.119,0xf04e30]]) {
    const band = loft(14, [[x0, .001], [x0 + .009, .008], [x1 - .008, .008], [x1, .001]],
      ([x, h], a) => shell(x, a, h));
    gloss.push({ geo: band, color, ao: [.112, .191, .68, 1] });
  }
  for (const s of [-1, 1]) {
    const fan = loft(10, [[.086, .012, .152], [.112, .022, .167], [.143, .029, .211],
      [.151, .020, .218]], ([x, w, h], a) =>
      [x, h + Math.sin(a) * .013, s * (x - .080) * .56 + w * Math.cos(a)]);
    gloss.push({ geo: fan, color: s > 0 ? 0xf24932 : 0xff6540, ao: [.15, .216, .68, 1] });
  }
  const dish = finish(matte, gloss);
  // Broaden the rice and prawn together, with the tail pointing into the deeper slot diagonal.
  for (const geo of [dish.matte, dish.gloss!]) geo.scale(1, 1.12, 1.29).rotateY(.45);
  return dish;
}

function burger(): Dish {
  // Offset the crown slightly towards the back to reveal the bright layers
  // from the high board camera. The lettuce remains the widest silhouette.
  const heel = rounded(18, [[.097, 0], [.12, .009], [.132, .029], [.128, .049], [.108, .058]], .008);
  const beef = rounded(18, [[.111, .044], [.131, .057], [.132, .078], [.121, .093]], .024);
  const cheese = loft(20, [[.123, .087], [.128, .093], [.123, .105], [.082, .108]],
    ([r, y], a) => {
      const x = r * soft(Math.cos(a), .48), z = r * soft(Math.sin(a), .48);
      return [x, y - Math.max(0, Math.hypot(x, z) - .124) * .75, z];
    }).rotateY(.47);
  const tomato = rounded(16, [[.111, .102], [.136, .110], [.135, .13], [.118, .137]], .012);
  const lettuce = loft(36, [[.08,.127],[.134,.13],[.151,.143],[.14,.154],[.084,.153]],
    ([r, y], a) => {
      const wave = Math.sin(9*a + .55) + .31*Math.sin(4*a);
      const edge = r + .007*wave;
      return [edge*Math.cos(a), y + .012*wave*(r/.15)**3, edge*Math.sin(a)];
    });
  const crown = rounded(20, [[.11,.146], [.13,.156], [.135,.176], [.127,.204],
    [.108,.227], [.080,.245], [.046,.254], [.017,.256]], .006);
  const matte: BakePart[] = [
    { geo: heel, color: 0xe98f3a, ao: [0, .05, .48, 1] },
    { geo: beef, color: 0x7c3b27, ao: [.043, .089, .45, 1] },
    { geo: cheese, color: 0xffcb33, ao: [.052, .10, .61, 1] },
    { geo: lettuce, color: 0x7fbf42, ao: [.121, .159, .50, 1] },
    { geo: crown, color: 0xee9a4e, pos: [0, 0, -.015], ao: [.15, .235, .58, 1] },
  ];
  const seed = pebble(.015, .005, .007, 6);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const r = .017 + .009 * i;
    const h = .257 - r*r * 2.34;
    matte.push({ geo: seed, color: 0xffebad, pos: [r*Math.cos(a), h, r*Math.sin(a) - .015],
      rot: [r * 4.4 * Math.sin(a), a * 2.4, -r * 4.4 * Math.cos(a)] });
  }
  return finish(matte, [{ geo: tomato, color: 0xf3472b, ao: [.096, .133, .60, 1] }]);
}

function pizza(): Dish {
  // A rounded point and an arched rear crust rather than a straight triangle.
  const wedge = (base: number, height: number, scale: number) => {
    const edge = new THREE.Shape();
    edge.moveTo(-.021, -.149);
    edge.quadraticCurveTo(0, -.169, .021, -.149);
    edge.quadraticCurveTo(.091, -.034, .131, .066);
    edge.quadraticCurveTo(.146, .091, .115, .109);
    edge.quadraticCurveTo(0, .166, -.115, .109);
    edge.quadraticCurveTo(-.146, .091, -.131, .066);
    edge.quadraticCurveTo(-.091, -.034, -.021, -.149);
    edge.closePath();
    const geo = new THREE.ExtrudeGeometry(edge, { depth: height - .017, bevelThickness: .0085,
      bevelSize: .008, bevelSegments: 2, curveSegments: 4 });
    return geo.rotateX(-Math.PI / 2).scale(scale, 1, scale * .945).translate(0, base + .0085, 0);
  };
  const crust = buildSculptedTaperedTubeGeo(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.123,.05,-.082), new THREE.Vector3(-.099,.061,-.098),
    new THREE.Vector3(0,.073,-.121), new THREE.Vector3(.099,.065,-.098),
    new THREE.Vector3(.123,.05,-.082),
  ]), .032, .032, 14, 9);
  const matte: BakePart[] = [
    { geo: wedge(0,.044,1), color: 0xe29946, ao: [0,.042,.48,1] },
    { geo: wedge(.033,.026,.988), color: 0xd84220, ao: [.034,.06,.68,1] },
    { geo: wedge(.047,.027,.95), color: 0xffce63, ao: [.043,.074,.70,1] },
    { geo: crust, color: 0xed9137, ao: [.034,.10,.47,1] },
  ];
  const tomato = rounded(12, [[.024, 0], [.037,.005], [.038,.018], [.032,.024], [.021,.023]]);
  const gloss: BakePart[] = [];
  const pulp = pebble(.010, .003, .005, 5);
  for (const [x, z] of [[-.063,-.033], [.057,-.036], [-.007,.055]]) {
    gloss.push({ geo: tomato, color: 0xf33a21, pos: [x, .069, z], ao: [0,.019,.63,1] });
    for (let k = 0; k < 3; k++) {
      const a = k*tau/3 + 14*x;
      matte.push({ geo: pulp, color: 0xff9260, pos: [x + .021*Math.cos(a), .093, z + .021*Math.sin(a)],
        rot: [0, Math.PI/2 - a, 0] });
    }
  }
  const basil = buildSculptedLeafletGeo(.062, .045, .012, 6);
  for (const [x, z, yaw] of [[-.007,.009,.77],[-.007,.009,2.05], [.018,.018,-.84]]) {
    matte.push({ geo: basil, color: 0x4da154, pos: [x,.073,z], rot: [0,yaw,.16] });
  }
  // Deepen the slice and bring the wide crust forward to leave corner clearance when rotated.
  const dish = finish(matte, gloss);
  for (const geo of [dish.matte, dish.gloss!]) geo.scale(1.02, 1.42, 1.08).translate(0, 0, .017);
  return dish;
}

export function buildSavoryMenu(): Record<SavoryId, Dish> {
  return {
    nori_onigiri: onigiri(),
    shrimp_sushi: nigiri(),
    cheese_burger: burger(),
    tomato_pizza: pizza(),
  };
}
