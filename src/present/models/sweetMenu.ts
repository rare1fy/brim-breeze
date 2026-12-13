import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bakeAndMerge, type BakePart } from '../look/materials';
import { mergeSculptedGeos, turnCeramic } from './acnhSculpt';

type Sweet = 'blueberry_donut' | 'honey_pancakes' | 'sea_salt_sundae' | 'watermelon_pop';
type Recipe = { matte: THREE.BufferGeometry; gloss?: THREE.BufferGeometry };
type Point = [x: number, y: number, z: number];
const TAU = 2 * Math.PI;
const { sin, cos } = Math;

// An uninterrupted sweep with shared seams. The section closes on itself for the
// doughnut. Other recipes terminate in two smooth caps.
function loft(n: number, rows: number, point: (row: number, a: number, i: number) => Point, loop = false) {
  const pos: number[] = [], indices: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) {
      pos.push(...point(j, TAU * i / n, i));
      if (!loop && j === rows - 1) continue;
      const p = j * n, q = ((j + 1) % rows) * n, next = (i + 1) % n;
      indices.push(p+i, q+i, p+next, p+next, q+i, q+next);
    }
  }
  if (!loop) {
    for (const end of [0, (rows - 1) * n]) {
      const centre = pos.length / 3;
      const c = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) c[k] += pos[3 * (end + i) + k] / n;
        const a = end + i, b = end + (i + 1) % n;
        indices.push(centre, end ? b : a, end ? a : b);
      }
      pos.push(...c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function donut(): Recipe {
  const tube = (a: number, p: number, r: number): Point => {
    const radius = .096 + r*cos(p) + .0019*sin(a * 3 + .7);
    return [radius*cos(a), Math.max(0, .047 + r*.92*sin(p) + .0015*sin(4*a)), radius*sin(a)];
  };
  const bread = loft(24, 10, (j, a) => tube(a, TAU*j/10, .056), true);
  const icing = loft(36, 8, (j, a) => {
    // An unbroken folded rim runs down the outside in large, uneven lobes.
    const edge = .56 - Math.pow(.5 + .5*cos(7*a + sin(3*a)), 3) * (.91 + .23*cos(4*a));
    const p = [edge, edge, edge*.59 + .62, 1.56, 2.19, 2.74, 2.98, 2.98][j];
    return tube(a, p, [0,7].includes(j) ? .050 : .061);
  }, true);
  const dough: BakePart[] = [{ geo: bread, color: 0xe58b43, ao: [0, .074, .53, 1.06] }];
  const glaze: BakePart[] = [{ geo: icing, color: 0x805cce, ao: [.017, .104, .43, 1.15] }];
  const sugar = new THREE.SphereGeometry(1, 6, 4);
  const colors = [0xfff5cf, 0xff7394, 0x6bf8e5, 0xffcd43];
  for (let i = 0; i < 13; i++) {
    const a = i * .434 - 1.59, p = 1.51 + .39*sin(i*2.5);
    const pt = tube(a, p, .064);
    dough.push({ geo: sugar, color: colors[i%4], pos: pt, rot: [0, -a + .8*sin(i*4), 1.57-p], scale: [.017, .0068, .007] });
  }
  const berry = new THREE.SphereGeometry(1, 8, 5);
  for (const [x, z, r] of [[-.083, -.050, .032], [-.050, -.090, .024]]) {
    glaze.push({ geo: berry, color: 0x403089, scale: [r, r*.93, r], pos: [x, .092 + r, z], ao: [-1, 1, .6, 1] });
    dough.push({ geo: sugar, color: 0x261646, scale: [.011, .004, .011], pos: [x, .091 + 1.92*r, z] });
  }
  return { matte: bakeAndMerge(dough), gloss: bakeAndMerge(glaze) };
}

function pancakes(): Recipe {
  const plate = turnCeramic([[0,0],[.115,0],[.155,.014],[.157,.023],[.145,.027],[.128,.018],[0,.018]], 18);
  const matte: BakePart[] = [{ geo: plate, color: 0xfff7e4, ao: [0,.021,.56,1] }];
  const griddle = turnCeramic([[0,0],[.105,0],[.125,.006],[.135,.018],[.134,.034],[.127,.045],[.108,.051],[0,.052]], 18);
  const toasted = turnCeramic([[.128,.044],[.117,.052],[.099,.053],[0,.053]], 18);
  for (let i = 0; i < 3; i++) {
    const pos: Point = [.006 * sin(i*4), .018 + i*.049, .005*cos(i*3)];
    matte.push({ geo: griddle, color: 0xffbd57, pos, ao: [0,.041,.32,1.03] });
    matte.push({ geo: toasted, color: 0xc46524, pos, ao: [.044,.053,.55,1] });
  }
  const honey = loft(28, 6, (j, a) => {
    const leak = Math.pow(.5 + .5*cos(4*a + .5*sin(3*a) + .46), 3);
    const r = .101 + .008*sin(7*a) + .038*Math.sqrt(leak);
    const drop = .164 - .08*leak;
    const radius = [r-.02, r-.006, r+.002, r, r-.009, .065][j];
    return [cos(a)*radius, [drop+.004, drop, drop+.012, .171, .178, .181][j], sin(a)*radius];
  });
  const butter = new RoundedBoxGeometry(.099, .035, .082, 2, .011);
  matte.push({ geo: butter, color: 0xffef80, pos: [-.013,.196,.006], rot: [0,.47,.04], ao: [-.017,.017,.63,1] });
  return { matte: bakeAndMerge(matte), gloss: bakeAndMerge([{ geo: honey, color: 0xe68224, ao: [.084,.18,.48,1] }]) };
}

function sundae(): Recipe {
  // Alternating waffle diamonds are carved into the bowl itself.
  const cup = loft(24, 9, (j,a,i) => {
    const r = .069 + .0074*j + ((i+j)%2 ? .004 : -.004);
    return [r*cos(a), .017*j, r*sin(a)];
  });
  const waffle = bakeAndMerge([{ geo: cup, color: 0xf8ad4e, ao: [0,.135,.39,1] }]);
  const rim = turnCeramic([[.11,.123],[.134,.123],[.142,.134],[.141,.147],[.134,.152],[.11,.15]], 20);
  // Keep the cream and blue ribbons on one continuous surface. The last
  // loops curl to the side instead of tapering to a centred spike.
  const ice = loft(24, 18, (j,theta) => {
    const t = j/17;
    const a = theta + 3.9*t;
    const flute = cos(4*theta);
    const curl = Math.pow(t, 5);
    const r = .135 * Math.pow(1-.987*t, .62) * (1+.136*flute);
    return [r*cos(a) - .046*curl, .143 + .224*t + .009*sin(2*theta)*(1-t), r*sin(a)+.014*curl];
  });
  const icePos = ice.getAttribute('position');
  const color = new THREE.Color();
  const tints: number[] = [];
  for (let i = 0; i < icePos.count; ++i) {
    const theta = TAU*(i%24)/24;
    const t = Math.max(0,(icePos.getY(i)-.143)/.224);
    color.setHex(cos(2*theta) >= 0 ? 0x27b8ee : 0xfffdf5);
    color.multiplyScalar((.84 + .15*cos(4*theta))*(.78+.38*Math.sqrt(t)));
    tints.push(color.r, color.g, color.b);
  }
  ice.setAttribute('color', new THREE.Float32BufferAttribute(tints,3));
  const garnish = bakeAndMerge([
    { geo: rim, color: 0xffcf78, ao: [.123,.152,.52,1] },
    { geo: new THREE.SphereGeometry(.035,10,7), color: 0xff4654, pos: [.083,.257,.026], ao: [-.035,.035,.48,1] },
    { geo: new THREE.SphereGeometry(1,8,4), color: 0x65b646, pos: [.092,.285,.012], rot: [.12,.2,.61], scale: [.044,.008,.019] },
  ]);
  return { matte: mergeSculptedGeos([waffle, ice, garnish]) };
}

function watermelon(): Recipe {
  // A rounded ice wedge swept from the tip towards the curved rind.
  // Each cross-section has a broad flat face, then rolls underneath.
  const rows = [
    [.012,-.146,.013], [.026,-.14,.029], [.042,-.121,.041], [.093,-.045,.043],
    [.119,-.002,.043], [.127,.012,.043], [.141,.035,.043], [.146,.043,.043],
    [.148,.052,.043], [.149,.066,.041], [.146,.078,.036], [.138,.085,.027],
  ];
  const slice = loft(20, rows.length, (j,a) => {
    const [w,z,h] = rows[j];
    const rounded = (s: number, power: number) => Math.sign(s)*Math.pow(Math.abs(s),power);
    const x = w * rounded(cos(a), .30);
    return [x, .043 - h*rounded(sin(a), .50), z - x*x*1.42];
  });
  const tints: number[] = [];
  const flesh = new THREE.Color();
  const bands = [0xff485f,0xff373a,0xfa253b,0xff3943,0xff4650,0xffe4c0,0xfff8d3,0x93ce3e,0x35b545,0x1d9f4d,0x148445,0x127147];
  const p = slice.getAttribute('position');
  for (let i = 0; i < p.count; ++i) {
    const row = i < rows.length * 20 ? Math.floor(i/20) : i === p.count-2 ? 0 : rows.length-1;
    flesh.setHex(bands[row]).multiplyScalar(.60+.40*p.getY(i)/.086);
    tints.push(flesh.r,flesh.g,flesh.b);
  }
  slice.setAttribute('color', new THREE.Float32BufferAttribute(tints,3));

  const stick = new RoundedBoxGeometry(.052,.029,.113,2,.014);
  const handle = bakeAndMerge([{ geo: stick, color: 0xe59b54, pos: [0,.04,.101], ao: [-.015,.015,.53,1] }]);
  const seed = new THREE.SphereGeometry(1,7,5);
  const pips: BakePart[] = [];
  for (const [x,z] of [[0,-.10],[-.034,-.065],[.034,-.065],[-.07,-.032],[0,-.024],[.07,-.032]]) {
    pips.push({ geo: seed, color: 0x49202b, pos: [x,.086,z], scale: [.009,.005,.015], rot: [0,x*6,0] });
  }
  // Keep the seeds flush with the thicker ice and the stick seated inside the rind.
  const matte = mergeSculptedGeos([slice,handle]);
  const gloss = bakeAndMerge(pips);
  for (const geo of [matte, gloss]) geo.scale(1.09, 1.42, 1.18);
  return { matte, gloss };
}

/** Built once in the same scene units as the tray wells. +Z faces the player. */
export function buildSweetMenu(): Record<Sweet, Recipe> {
  return {
    blueberry_donut: donut(),
    honey_pancakes: pancakes(),
    sea_salt_sundae: sundae(),
    watermelon_pop: watermelon(),
  };
}
