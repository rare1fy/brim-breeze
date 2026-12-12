import * as THREE from 'three';
import type { GuestAnimalId } from '../../assets/animalModelsData';
import { bakeAndMerge, type BakePart } from '../look/materials';
import { buildSculptedLeafletGeo, turnCeramic } from './acnhSculpt';

type Point = [number, number, number];
type Profile = [radius: number, height: number][];
type Sculpt = (p: THREE.Vector3, angle: number) => void;
const { sin, cos, PI, pow } = Math;
const ivory = 0xfff2cf;
const gold = 0xffbd38;
const coral = 0xf25447;
const mint = 0x42beb2;

// Close both ends with triangle fans, welding the seam before bending the surface.
// The profile is listed from the foot to the lip in local Y.
function clay(n: number, profile: Profile, sculpt?: Sculpt) {
  const last = profile.length;
  const geom = turnCeramic([[0, profile[0][1]], ...profile, [0, profile[last - 1][1]]], n);
  const pos = geom.attributes.position;
  const p = new THREE.Vector3();
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const col = i * (last + 2), next = ((i + 1) % n) * (last + 2);
    indices.push(0, next + 1, col + 1, last + 1, col + last, next + last);
    for (let j = 1; j < last; j++) {
      const a = col + j, b = next + j;
      indices.push(a, b, a + 1, b + 1, a + 1, b);
    }
    if (sculpt) for (let j = 0; j < last + 2; j++) {
      p.fromBufferAttribute(pos, col + j);
      sculpt(p, 2 * PI * i / n);
      pos.setXYZ(col + j, p.x, p.y, p.z);
    }
  }
  geom.setIndex(indices);
  if (sculpt) geom.computeVertexNormals();
  else geom.normalizeNormals();
  return geom;
}

function bead(color: number, pos: Point, scale: Point, tilt = 0, segments = 8): BakePart {
  const geo = clay(segments, [[.42, -.93], [.87, -.54], [1, 0], [.87, .54], [.42, .93]]);
  return { geo, pos, scale, color, rot: [0, 0, tilt], ao: [-.9, .8, .58, 1] };
}

function pot(color: number): BakePart[] {
  return [
    { geo: clay(16, [[.077,0],[.09,.005],[.095,.016],[.112,.105],[.108,.119]]),
      color, ao: [0,.1,.45,1] },
    { geo: clay(16, [[.109,.087],[.113,.091],[.114,.101]]), color: ivory },
    { geo: clay(16, [[.11,.097],[.123,.103],[.125,.123],[.119,.132],[.104,.132]]),
      color, ao: [.097,.127,.46,1.1] },
    { geo: clay(14, [[.104,.129],[.108,.135],[.075,.143]]), color: 0x6b3b2b, ao: [.129,.144,.45,1] },
  ];
}

// The counter foliage uses a ridged midrib. Add a second skin with reversed
// winding, since the small keepsakes can also be viewed straight on.
function leaf(pos: Point, length: number, width: number, rot: Point, color: number): BakePart {
  const geo = buildSculptedLeafletGeo(length, width, length * .23, 5);
  geo.rotateX(cos(rot[1]) < 0 ? -.72 : .72).rotateZ(rot[2]).rotateY(rot[1]).rotateX(rot[0]);
  const buf = geo.attributes.position, normal = geo.attributes.normal;
  const xyz: number[] = [], triangles = Array.from(geo.index!.array);
  for (let i = 0; i < buf.count; i++) xyz.push(buf.getX(i), buf.getY(i), buf.getZ(i));
  for (let i = 0; i < buf.count; i++) {
    xyz.push(buf.getX(i) - .003 * normal.getX(i), buf.getY(i) - .003 * normal.getY(i), buf.getZ(i) - .003 * normal.getZ(i));
  }
  triangles.push(...triangles.map(i => i + buf.count).reverse());
  // Perimeter of the six three-vertex sections (tip and base included).
  const edge = [0,1,2,5,8,11,14,17,16,15,12,9,6,3];
  edge.forEach((a,i) => {
    const b = edge[(i + 1) % edge.length];
    triangles.push(a,a + buf.count,b,b,a + buf.count,b + buf.count);
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  out.setIndex(triangles);
  out.computeVertexNormals();
  geo.dispose();
  return { geo: out, pos, color, ao: [-.028,.065,.66,1.05] };
}

function bamboo(): BakePart[] {
  const parts = pot(0xe45c37);
  for (const side of [-1, 1]) {
    const tall = side === -1;
    const stalk = clay(8, [[.029,0],[.023,.102],[.029,.107],[.028,.118],[.024,.12],
      [.022,.201],[.028,.207],[.027,.217],[.023,.219],[.023,.262],[.019,.268]]);
    const h = tall ? 1 : .76;
    parts.push({ geo: stalk, color: tall ? 0x69ac3c : 0xa2c63c, ao: [0,.24,.39,1],
      pos: [side*.032,.126,0], rot: [0,0,-side*.115], scale: [1,h,1] });
    for (const joint of [.108, .208]) {
      const collar = clay(8, [[.027,0],[.03,.003],[.028,.009]]);
      parts.push({ geo: collar, color: 0xc4d75b, pos: [side*(.032+.115*joint*h),.126+.993*joint*h,0],
        rot: [0,0,-side*.115], scale: [1,h,1] });
    }
    parts.push({ geo: clay(8, [[.016,0],[.015,.005]]), color: 0xf1e990,
      pos: [side*(.032+.115*.266*h),.126+.993*.266*h,0], rot: [0,0,-side*.115] });
    for (const [height, direction] of [[.11,side],[.207,side],[.213,-side]]) {
      const pos: Point = [side*(.032 + height*h*.115), .126 + height*h, .008];
      parts.push(leaf(pos, direction === side ? .117 : .092, .042,
        [.13, direction === 1 ? -.16 : PI + .16, height < .15 ? .17 : .70],
        direction === side ? 0x398f49 : 0x71bb3e));
    }
  }
  const blossom = clay(20, [[.023,-.006],[.025,0],[.021,.006]], (v,a) => {
    const r = 1 + .23 * cos(5*a);
    v.x *= r;
    v.z *= r;
  });
  parts.push({ geo: blossom, color: ivory, pos: [0,.051,.102], rot: [PI/2-.18,0,0] },
    bead(gold, [0,.051,.109], [.011,.011,.006], 0, 6));
  return parts;
}

function carrot(): BakePart[] {
  const parts = pot(0x59bcb6);
  const body = clay(16, [[.038,.129],[.064,.18],[.079,.233],[.079,.259],[.07,.277],[.053,.289],[.031,.292]],
    p => { p.x += (p.y-.13)*.1; });
  parts.push({ geo: body, color: 0xff8325, ao: [.131,.27,.5,1.1] });
  for (const [x,y,z] of [[-.019,.193,.058],[.043,.222,.066],[-.024,.256,.067]]) {
    parts.push(bead(0xc45124, [x,y,z], [.02,.004,.007], .04, 6));
  }
  for (const [angle, yaw, len, color] of [[.62,-.1,.144,0x5daf3a],[.68,PI,.151,0x3c983b],
    [1.31,0,.147,0x8dc93a],[1.13,PI-.88,.132,0x68b53b],[.96,-1.27,.117,0x4b9132]]) {
    parts.push(leaf([.017,.284,0], len, .078, [0,yaw,angle], color));
  }
  parts.push(bead(ivory, [-.018,.052,.101], [.015,.023,.008], .36),
    bead(ivory, [.018,.052,.101], [.015,.023,.008], -.36));
  return parts;
}

function crown(): BakePart[] {
  // The six peaks grow from a continuous scalloped circlet on a velvet cushion.
  const peaks = clay(36, [[.113,.075],[.12,.088],[.126,.158],[.137,.192],[.133,.198],
    [.117,.198],[.113,.19],[.105,.138],[.102,.106]], (v,a) => {
    if (v.y > .15) v.y += .104 * pow((1+cos(a*6))*.5, 1.6) * Math.min(1,(v.y-.15)/.04);
  });
  const parts: BakePart[] = [
    { geo: clay(20, [[.103,0],[.135,.007],[.146,.03],[.143,.059],[.124,.079],[.094,.09]]),
      color: 0xad285d, ao: [0,.065,.46,1] },
    { geo: clay(20, [[.145,.023],[.151,.028],[.15,.039],[.143,.043]]), color: gold },
    { geo: peaks, color: gold, ao: [.081,.26,.54,1.04] },
    { geo: clay(20, [[.12,.081],[.135,.085],[.136,.103],[.118,.115]]), color: 0xffdb64 },
  ];
  for (let k = 0; k < 6; k++) {
    const a = k*PI/3;
    parts.push(bead(0xffdc68, [.126*sin(a),.304,.126*cos(a)], [.024,.024,.024], 0, 6));
  }
  parts.push(bead(0xc57019, [0,.176,.126], [.05,.059,.02]),
    bead(0x20bace, [0,.178,.138], [.04,.049,.02]),
    bead(ivory, [-.012,.197,.155], [.008,.01,.004], 0, 6));
  return parts;
}

function boat(): BakePart[] {
  // Carve an oval keel, broad gunwale and curled ends out of the same mould.
  const hull = (profile: Profile) => clay(18, profile, p => {
    p.z *= .53;
    p.y += .038 * (p.x/.17) ** 4;
  });
  const parts: BakePart[] = [
    { geo: clay(16, [[.102,0],[.137,.009],[.146,.027],[.12,.049]]), color: mint, ao: [0,.045,.55,1] },
    { geo: hull([[.099,.035],[.13,.051],[.156,.083],[.164,.108]]), color: 0x2465a1, ao: [.03,.11,.42,1] },
    { geo: hull([[.16,.09],[.171,.1],[.169,.117],[.154,.121]]), color: ivory, ao: [.09,.12,.65,1] },
    { geo: clay(8, [[.011,.117],[.011,.407],[.008,.415]]), color: 0x8e4d2d },
  ];
  // Each sail has its own convex belly. Its luff stays sewn to the mast.
  function sail(side: number, h: number, w: number, color: number, foot: number) {
    const geo = clay(12, [[.74,0],[1,.055],[.85,.23],[.57,.51],[.3,.8],[.09,.974],[.05,1]],
      p => {
        const t = p.y, belly = sin(PI*t);
        p.x = side * (w * (.91*(1-t) + .05))/2 + p.x*w*.5;
        p.y = foot + h*t + .014*(p.x/w)**2;
        p.z = p.z*.018 + Math.abs(p.x/w)*belly*.065;
      });
    parts.push({ geo, color, ao: [foot,foot+h,.71,1.02] });
  }
  sail(1,.226,.14,coral,.132);
  sail(-1,.171,.132,ivory,.13);
  for (const x of [-.066,0,.066]) parts.push(bead(0xffd763,[x,.075,x ? .072 : .079],[.013,.013,.006],0,6));
  const flag = clay(8, [[.023,0],[.026,.012],[.022,.043],[.009,.083],[.005,.091]],
    p => { p.x += .005*sin(85*p.y); p.z *= .37; });
  parts.push({ geo: flag, color: gold, pos: [0,.389,0], rot: [0,0,PI/2] });
  return parts;
}

function fish(): BakePart[] {
  const parts: BakePart[] = [
    { geo: clay(16, [[.106,0],[.133,.01],[.134,.033],[.12,.047],[.095,.053]]), color: 0x207898, ao:[0,.05,.41,1] },
    { geo: clay(16, [[.133,.013],[.138,.02],[.135,.027]]), color: ivory },
    { geo: clay(10, [[.044,.05],[.03,.06],[.019,.089],[.018,.169]]), color: gold, ao:[.05,.12,.45,1] },
  ];
  // A little carved fish above the tide, with a coral forked tail and porcelain eyes.
  const body = clay(14, [[.032,-.127],[.073,-.103],[.092,-.062],[.095,-.021],
    [.078,.036],[.04,.101],[.022,.133]], p => { p.z *= .82; p.x += .027*(p.y/.136)**2; });
  parts.push({ geo: body, color: 0x3bc3cc, pos: [-.035,.211,0], rot: [0,0,-PI/2], ao: [-.126,.025,.81,1.08] },
    bead(coral,[-.008,.291,0],[.037,.054,.022],-.56),
    bead(coral,[.118,.232,0],[.029,.069,.021],-.59),
    bead(coral,[.121,.152,0],[.027,.062,.022],.78));
  for (const side of [-1,1]) {
    parts.push(bead(ivory,[-.102,.228,.065*side],[.032,.032,.013]),
      bead(0x2c2a44,[-.11,.231,.076*side],[.017,.019,.009]),
      bead(ivory,[-.115,.239,.084*side],[.006,.006,.003],0,6),
      bead(gold,[.002,.197,.071*side],[.045,.023,.012],-.34));
  }
  return parts;
}

function honeyPot(): BakePart[] {
  const jar = clay(20, [[.094,0],[.116,.01],[.14,.049],[.147,.104],[.142,.149],
    [.11,.193],[.106,.207],[.122,.213],[.124,.234],[.115,.241]]);
  // Rounded lobes get longer on the way down the shoulder of the jar.
  const honey = clay(36, [[.123,.218],[.128,.222],[.128,.235],[.12,.246],[.078,.251]], (p,a) => {
    const drips = pow(.5+.5*cos(5*a+1), 3) * (.69+.31*cos(3*a));
    const depth = drips * Math.max(0,.23-p.y) * 6.1;
    p.y -= depth;
    p.x *= 1 + depth*2.86;
    p.z *= 1 + depth*2.86;
  });
  const parts: BakePart[] = [
    { geo: jar, color: 0x42aba2, ao: [0,.176,.45,1] },
    { geo: honey, color: 0xffa316, ao: [.144,.25,.67,1.06] },
    { geo: clay(9, [[.013,0],[.012,.128]]), color: 0x96532e, pos: [.024,.232,0], rot: [0,0,-.56] },
  ];
  const head: Profile = [];
  for (let i=0; i<4; i++) {
    const y = .026*i, r = i === 0 || i === 3 ? .036 : .046;
    head.push([.021,y],[r,y+.004],[r,y+.019],[.021,y+.023]);
  }
  parts.push({ geo: clay(10, head), pos: [.081,.322,0], rot: [0,0,-.56], color: 0xe59440, ao:[0,.1,.55,1] });
  // Two wings and a single dark band retain the bee motif at tray scale.
  parts.push(bead(0x6c351d, [0,.098,.144],[.055,.035,.023], -.19),
    bead(gold, [-.028,.103,.15],[.023,.032,.019],-.19),
    bead(gold, [.02,.094,.151],[.017,.031,.017],-.19),
    bead(ivory, [-.027,.137,.143],[.019,.033,.01],.74),
    bead(ivory, [.013,.134,.146],[.019,.033,.01],-.57));
  return parts;
}

const recipes: Record<GuestAnimalId, () => BakePart[]> = {
  red_panda: bamboo, fox: crown, cat: fish, puppy: boat, bunny: carrot, bear: honeyPot,
};

/** One static mesh per displayed keepsake. Foot at y=0, decorated face toward +Z. */
export function buildGuestKeepsake(id: GuestAnimalId): THREE.BufferGeometry {
  const parts = recipes[id]();
  const geometry = bakeAndMerge(parts);
  for (const part of parts) part.geo.dispose();
  return geometry;
}
