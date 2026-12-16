import * as THREE from 'three';
import {
  buildSculptedAcnhTerracePair, buildSculptedCoastalBoulderGeo, buildSculptedPalmTrunkGeo,
  buildSculptedPalmFrondGeos, buildSculptedTropicalBushGeo, buildAcnhWildflowerGeo, buildSculptedLeafletGeo,
  getAcnhCliffTextures, getAcnhTurfTextures, getAcnhFoliageTextures,
  getPalmBarkTextures, getPalmLeafletTextures, makeAcnhMat, mergeSculptedGeos, placeSculptedGeo,
} from './acnhSculpt';

// Positive toward the water. The shoreline slowly recedes to the right beyond
// the shop, curling around the spit in the foreground. Keep the shader and
// the ground sampler in sync so the surf, damp sand and foot contacts agree.
export const COVE_GLSL = /* glsl */ `
uniform bool uCove;
float coveDistance(float x, float z) {
  float a = z - 1.05;
  float bend = .5 * (a + sqrt(a*a + .15));
  float bank = 1.57 - .10*z - 1.47*bend + .14*sin(1.87*z) + .06*sin(z*4.);
  return (x-bank) * (1. - .45*smoothstep(.65,1.45,z));
}
`;

function bankAt(z: number): number {
  const a = z - 1.05;
  return 1.57 - .10*z - .735*(a + Math.sqrt(a*a + .15)) + .14*Math.sin(1.87*z) + .06*Math.sin(4*z);
}

export function beachY(x: number, z: number): number {
  const inland = (bankAt(z) - x) * (1 - .45 * THREE.MathUtils.smoothstep(z, .65, 1.45));
  if (inland < 0) return Math.max(-.2, .16 * inland);
  const drift = .01 * Math.sin(x*2 + z) * Math.cos(z*2 - x);
  return .12 * THREE.MathUtils.smoothstep(inland, 0, .68)
    + drift * THREE.MathUtils.smoothstep(Math.abs(x+.34) + Math.abs(z), 1.9, 3.1);
}

/** Close-spaced cross sections at the advancing tide, wider ones on dry land. */
function makeBeachStrip(wet: boolean): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, wet ? 10 : 36, 96).rotateX(-Math.PI/2);
  const { position: p, uv } = geo.attributes;
  for (let i=0; i<p.count; i++) {
    const u = .5 - p.getX(i), v = .5 - p.getZ(i);
    const z = 6 - 15*v - 34*v**6;
    const x = bankAt(z) + (wet ? .52 - u*2.7 : 2.5 - u*6.8 - 30*u**9);
    p.setXYZ(i, x, beachY(x, z), z);
    uv.setXY(i, x / 25, -z / 34);
  }
  // Rows progress from the headland toward the camera.
  geo.computeVertexNormals();
  return geo;
}

type XYZ = [number, number, number];

export function buildShopCoast(
  sandMat: THREE.MeshStandardMaterial,
  wetMat: THREE.ShaderMaterial,
  oceanMat: THREE.ShaderMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const bed = new THREE.Mesh(makeBeachStrip(false), sandMat);
  bed.receiveShadow = true;
  const tide = new THREE.Mesh(makeBeachStrip(true), wetMat);
  tide.position.y = .007;
  tide.renderOrder = 1;
  const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(130, 54, 1, 12).rotateX(-Math.PI/2), oceanMat);
  lagoon.position.set(0, .038, -20.5);
  lagoon.renderOrder = 2;
  group.add(bed, tide, lagoon);

  const cliffs: THREE.BufferGeometry[] = [];
  const turf: THREE.BufferGeometry[] = [];
  const shrubs: THREE.BufferGeometry[] = [];
  const flowers: THREE.BufferGeometry[] = [];
  const trunks: THREE.BufferGeometry[] = [];
  const stones: THREE.BufferGeometry[] = [];
  const batch = (parts: THREE.BufferGeometry[], mat: THREE.Material, casts = false) => {
    const mesh = new THREE.Mesh(mergeSculptedGeos(parts), mat);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const part of parts) part.dispose();
  };
  // Three gently stepped headlands behind the path, with one continuous
  // grassy foot running between the upper bank and the little sunlit beach.
  for (const [x,z,rx,rz,h] of [
    [-5.2,-6.05,3.91,2.81,2.86], [-4.35,-10.4,4.52,3.34,1.96],
    [-3.1,-16.2,4.9,4.8,1.45], [-4.0,-7.5,5.45,6,.16],
  ]) {
    const { cliffGeo, turfGeo } = buildSculptedAcnhTerracePair(rx, rz, h, 11, -x+z);
    if (h>1) {
      // Keep the soft return of this much larger turf lip inside the bluff.
      turfGeo.translate(0,-h,0).scale(.936,1.48,.936).translate(0,h-.035,0);
      const p=cliffGeo.attributes.position;
      for(let i=0; i<p.count; i++) {
        const u=p.getX(i), v=p.getY(i), w=p.getZ(i);
        const k=1+.044*Math.sin(u*4.2+w*3.8+v*.6)*Math.sin(v*Math.PI/h);
        p.setXYZ(i,u*k,v,w*k);
      }
      cliffGeo.computeVertexNormals();
    }
    cliffs.push(cliffGeo.translate(x, -.07, z));
    turf.push(turfGeo.translate(x, -.07, z));
  }
  batch(cliffs, makeAcnhMat({ ...getAcnhCliffTextures(), normalScale: new THREE.Vector2(.4,.4),
    color: 0x819baa, vertexColors: true, roughness: .85 }));
  batch(turf, makeAcnhMat({ ...getAcnhTurfTextures(), normalScale: new THREE.Vector2(.38,.38),
    color: 0xb8bc8d, vertexColors: true, roughness: .8 }));

  // One wind-shaped crown, instanced along the path instead of keeping a
  // second copy of every individual leaflet in the GPU's vertex buffers.
  const frond = buildSculptedPalmFrondGeos(1, 8, 1.22);
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const rot: XYZ = [.08, i*2.4, -.16 + .16*(i%3)];
    leaves.push(placeSculptedGeo(frond.bladeGeo, undefined, rot),
      placeSculptedGeo(frond.spineGeo, undefined, rot));
  }
  frond.bladeGeo.dispose();
  frond.spineGeo.dispose();
  const palms = [
    [-3.70, 2.92, -5.5, 2.72, .5], [-2.34, 2.88, -6.39, 1.96, .33],
    [-.29, .18, -4.86, 4.31, 1.06], [.89, .18, -8.31, 3.24, 1.01],
    [-.89, 1.96, -10.68, 2.36, -.44], [.96, 1.34, -15.3, 1.93, .64],
    [-3, 1.29, -17, 3.1, .27],
  ];
  const crowns = new THREE.InstancedMesh(mergeSculptedGeos(leaves), makeAcnhMat({
    ...getPalmLeafletTextures(), vertexColors: true, side: THREE.DoubleSide, roughness: .61,
    normalScale: new THREE.Vector2(.57,.57), color: 0x8fb38a, emissive: 0x405507, emissiveIntensity: .08,
  }), palms.length);
  for (const leaf of leaves) leaf.dispose();
  palms.forEach(([x,y,z,h,lean], i) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y-.15, z), new THREE.Vector3(x+lean*.19, y+h*.39, z+.10),
      new THREE.Vector3(x+lean*.63, y+h*.76, z+.08), new THREE.Vector3(x+lean, y+h, z),
    ]);
    trunks.push(buildSculptedPalmTrunkGeo(curve, h*.063, h*.031, 10, 12, .14));
    const m = new THREE.Matrix4().makeRotationY(i*1.89);
    const s = h*.261;
    m.scale(new THREE.Vector3(s,s,s)).setPosition(x+lean,y+h,z);
    crowns.setMatrixAt(i, m);
  });
  group.add(crowns);
  batch(trunks, makeAcnhMat({ ...getPalmBarkTextures(), vertexColors: true, roughness: .76 }));

  const bloom = [0xff445c, 0xffdb3c, 0xfffbec].map(c => buildAcnhWildflowerGeo(c, 0xffa421));
  const sprigs: THREE.BufferGeometry[] = [];
  const leaf = buildSculptedLeafletGeo(.76,.42,.21);
  const cluster = (x: number, y: number, z: number, r: number, seed: number, color: number) => {
    shrubs.push(buildSculptedTropicalBushGeo(r, seed).translate(x,y,z));
    if (color < 0) return;
    for (let i=0; i<8; i++) {
      const a=seed*.68+i*2.4;
      sprigs.push(placeSculptedGeo(leaf, [x+r*.41*Math.cos(a),y+r*.47,z-r*.41*Math.sin(a)],
        [.17, a, .46 + .38*Math.cos(a*3)], [r*1.23,r,r]));
    }
    for (let j=0; j<3; j++) {
      const s = r*(j === 0 ? 2.2 : 1.45);
      flowers.push(placeSculptedGeo(bloom[color],
        [x + (j-1)*r*.48, y + r*(j === 1 ? .69 : .48), z+r*.63],
        [1.10+j*.18, seed+j, -.36+j*.23], [s,s,s]));
    }
  };
  for (let i=0; i<15; i++) {
    const t = i/14;
    const z = -1.5-10.4*t, r = .48+.19*Math.cos(i*4.35);
    cluster(-2.62 + 3.22 * Math.sqrt(t), .10 + r*.35, z, r, i, i%3 === 0 ? i%4-1 : -1);
    if (i%2 === 1) cluster(-2.6+3*t, .14+r*.4, z-.15, r*1.16, i+1, i%3);
  }
  // Bougainvillea around the foot of each trunk and hanging over the rocks.
  cluster(-2.4, 3.02, -5.1, .36, 8, 2);
  cluster(-2.17, 3.02, -5.32, .28, 9, 1);
  cluster(-2.32,.62,-2.12,1.23,22,0);
  cluster(-1.88,1.23,-2.45,.85,19,0);
  cluster(-1.39,.92,-2.87,.71,23,2);
  cluster(-.76,.46,-3.30,.81,8,1);
  cluster(-1.23,.87,-4.02,1.12,4,1);
  cluster(-.37,.36,-5.11,.54,12,0);
  cluster(.3,.33,-8.13,.61,21,1);
  cluster(1.48,.22,-6.62,.29,10,2);
  cluster(-2.15,.28,-.95,.48,17,1);
  cluster(-2.32,.16,-.21,.31,12,2);
  leaf.dispose();
  for (const fl of bloom) fl.dispose();
  batch(sprigs, makeAcnhMat({ ...getPalmLeafletTextures(), vertexColors: true, side: THREE.DoubleSide,
    color: 0xb5cb89, normalScale: new THREE.Vector2(.44,.44), roughness: .56 }));
  batch(shrubs, makeAcnhMat({ ...getAcnhFoliageTextures(), color: 0x76aa7d,
    normalScale: new THREE.Vector2(.45,.45), vertexColors: true, roughness: .76 }), true);
  batch(flowers, makeAcnhMat({ vertexColors: true, roughness: .7 }));

  const rock = (x: number, y: number, z: number, r: number, height: number, tint: number) => {
    const g = buildSculptedCoastalBoulderGeo(r, height, r*.84, x+z);
    const col = g.getAttribute('color'), c = new THREE.Color(tint);
    for(let i=0;i<col.count;i++) col.setXYZ(i,col.getX(i)*c.r,col.getY(i)*c.g,col.getZ(i)*c.b);
    stones.push(g.translate(x,y,z));
  };
  for (let i=0; i<14; i++) {
    const z = -2.52-i*.60, x = .18+.09*i+.16*Math.sin(i*.64);
    rock(x, .113 + .072*THREE.MathUtils.smoothstep(i,0,7), z, .26+.054*Math.cos(i*2), .079, 0xffe9cc);
  }
  for (const [x,z,r] of [[1.43,-5,.33],[1.28,-4.63,.16],[1.57,-8,.52],[-2.06,-1.42,.43],
    [-1.99,-.97,.17], [.29,-2,.12], [.48,-2.13,.07], [-1.66,2.21,.064], [-1.52,2.27,.041],
    [-.73,1.85,.043], [-.65,1.88,.028]]) {
    rock(x, beachY(x,z)-.004, z, r, r*.77, r>.15 ? 0x8e8fa6 : 0xc6a48c);
  }
  batch(stones, makeAcnhMat({ normalMap: getAcnhCliffTextures().normalMap, vertexColors: true,
    normalScale: new THREE.Vector2(.34,.34), roughness: .89 }), true);
  return group;
}
