import * as THREE from 'three';
import {
  buildSculptedAcnhTerracePair, buildSculptedCoastalBoulderGeo, buildSculptedPalmTrunkGeo,
  buildSculptedPalmFrondGeos, buildSculptedTropicalBushGeo, buildAcnhWildflowerGeo, buildSculptedLeafletGeo,
  getAcnhCliffTextures, getAcnhTurfTextures, getAcnhFoliageTextures,
  getPalmBarkTextures, getPalmLeafletTextures, makeAcnhMat, mergeSculptedGeos, placeSculptedGeo, turnCeramic,
} from './acnhSculpt';

/** Sun/moon slopes relative to world -Z. The water sees the fixed bearing.
 * The sky draws a circular disc in screen-height units above its horizon.
 * Subtracting the level ray cancels pitch and the shop lens shift at sunset. */
export function projectSeaLight(camera: THREE.PerspectiveCamera, ray: THREE.Vector2, disc: THREE.Vector2) {
  const v = camera.matrixWorldInverse.elements;
  const depth = Math.max(.01, v[10] - v[2] * ray.x - v[6] * ray.y);
  const x = v[0] * ray.x + v[4] * ray.y - v[8];
  const y = v[1] * ray.x + v[5] * ray.y - v[9];
  const scale = camera.projectionMatrix.elements[5] * .5;
  disc.set(x / depth, y / depth - v[6] / v[5]).multiplyScalar(scale);
}

// Positive toward the water. The shoreline slowly recedes to the right beyond
// the shop, curling around the spit in the foreground. Keep the shader and
// the ground sampler in sync so the surf, damp sand and foot contacts agree.
export const COVE_GLSL = /* glsl */ `
uniform bool uCove;
float coveDistance(float x, float z) {
  float a = z - 1.05;
  float bend = .5 * (a + sqrt(a*a + .15));
  float bank = 1.57 - .10*z - 1.47*bend + .14*sin(1.87*z) + .06*sin(z*4.) + .38*exp(-.82*z*z);
  bank += .86*exp(-.72*(z+.52)*(z+.52));
  return (x-bank) * (1. - .45*smoothstep(.65,1.45,z));
}
`;

function bankAt(z: number): number {
  const a = z - 1.05;
  return 1.57 - .10*z - .735*(a + Math.sqrt(a*a + .15)) + .14*Math.sin(1.87*z) + .06*Math.sin(4*z)
    + .38*Math.exp(-.82*z*z) + .86*Math.exp(-.72*(z+.52)*(z+.52));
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
  const geo = new THREE.PlaneGeometry(1, 1, wet ? 12 : 60, 100).rotateX(-Math.PI/2);
  const { position: p, uv } = geo.attributes;
  const tint = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  for (let i=0; i<p.count; i++) {
    const u = .5 - p.getX(i), v = .5 - p.getZ(i);
    const z = 6 - 15*v - 34*v**6;
    const x = bankAt(z) + (wet ? .52 - u*2.7 : 2.5 - u*6.8 - 30*u**9);
    p.setXYZ(i, x, beachY(x, z), z);
    uv.setXY(i, x / 25, -z / 34);
    if (!wet) {
      // Ochre dunes, cool damp sand and pockets of shade at the foot of the bank.
      const dune = Math.sin(5*z+1.2*x + .7*Math.sin(3*x))*.04 + .025*Math.cos(9*z-7*x);
      const contact = Math.exp(-(((x+.41)*.91)**2+(z*1.36)**2));
      const grove = THREE.MathUtils.smoothstep(-x-z*.38,1.48,2.77);
      const bank = THREE.MathUtils.smoothstep(bankAt(z)-x,0,1.05);
      const light = .98+dune - .38*contact - .34*grove;
      tint.setXYZ(i, light*(.8+.28*bank), light*(.76+.22*bank+.10*grove), light*(.78+.3*grove+.3*contact));
    }
  }
  if (!wet) geo.setAttribute('color', tint);
  // Rows progress from the headland toward the camera.
  geo.computeVertexNormals();
  return geo;
}

type XYZ = [number, number, number];

// The same swept, folded gull wings as the in-game vista, seen closer here.
// A shared bank tilts the pair. Each shoulder then beats about its local axis.
function shoreBirds(group:THREE.Group) {
  const body = turnCeramic([[0,-.22],[.022,-.13],[.054,-.062],[.06,.034],
    [.049,.115],[.037,.14],[.014,.156],[0,.204]],9).rotateX(Math.PI*.5);
  const wing = buildSculptedLeafletGeo(.426,.156,.086,10);
  const colors = wing.attributes.color;
  for (let j=0;j<colors.count;j++) {
    const tip = THREE.MathUtils.smoothstep(wing.attributes.position.getX(j),.29,.38);
    colors.setXYZ(j, 1-.84*tip, 1-.77*tip, .96-.61*tip);
  }
  const mat = makeAcnhMat({color:0xfffef1, roughness:.72, side:THREE.DoubleSide, vertexColors:true});
  const bodies = new THREE.InstancedMesh(body, mat, 3);
  const wings = new THREE.InstancedMesh(wing, mat, 6);
  for (const mesh of [bodies,wings]) {
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
  }
  const pose = new THREE.Object3D();
  const beat = new THREE.Matrix4();
  const flap = new THREE.Euler(0,0,0,'YZX');
  return (t:number,night:number)=>{
    const light = 1 - THREE.MathUtils.smoothstep(night,.25,.72);
    bodies.visible = wings.visible = light > .01;
    if (!bodies.visible) return;
    for(let i=0;i<3;i++){
      const a=t*.22+i*.19+.16;
      const glide=THREE.MathUtils.smoothstep(Math.cos(t*1.27+i*.9),-.42,.6);
      const tilt=.31+.56*Math.sin(6*t+i*1.74)*glide;
      pose.position.set(1.4+4.52*Math.sin(a),4.09-.45*i+.29*Math.sin(a*3+i)+.036*Math.sin(t*6+i),
        -14-1.65*i-3.7*Math.cos(a));
      pose.rotation.set(.02,.72*Math.cos(a),.23*Math.sin(a*2),'YXZ');
      pose.scale.setScalar((1.14-.1*i)*light);
      pose.updateMatrix();
      bodies.setMatrixAt(i,pose.matrix);
      for(let k=0;k<2;k++) {
        beat.makeRotationFromEuler(flap.set(.26,k*Math.PI,tilt));
        wings.setMatrixAt(i*2+k,beat.premultiply(pose.matrix));
      }
    }
    bodies.instanceMatrix.needsUpdate=wings.instanceMatrix.needsUpdate=true;
  };
}

export function buildShopCoast(
  sandMat: THREE.MeshStandardMaterial,
  wetMat: THREE.ShaderMaterial,
  oceanMat: THREE.ShaderMaterial,
): { group: THREE.Group; update: (t:number, night:number) => void } {
  const group = new THREE.Group();
  const bed = new THREE.Mesh(makeBeachStrip(false), sandMat.clone());
  bed.material.vertexColors = true;
  bed.material.color = sandMat.color;
  bed.receiveShadow = true;
  const tide = new THREE.Mesh(makeBeachStrip(true), wetMat);
  tide.position.y = .007;
  tide.renderOrder = 1;
  // Keep the horizon at -47.5 while covering the foreground of the opening dolly.
  const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(164, 90, 1, 12).rotateX(-Math.PI/2), oceanMat);
  lagoon.position.set(0, .038, -2.5);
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
    color: 0xb1a2aa, vertexColors: true, roughness: .85 }));
  batch(turf, makeAcnhMat({ ...getAcnhTurfTextures(), normalScale: new THREE.Vector2(.38,.38),
    color: 0xb8bc8d, vertexColors: true, roughness: .8 }));

  // One wind-shaped crown, instanced along the path instead of keeping a
  // second copy of every individual leaflet in the GPU's vertex buffers.
  const frond = buildSculptedPalmFrondGeos(1, 8, 1.22);
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const layer = i<4 ? 0 : i<8 ? 1 : 2;
    const rot: XYZ = [.12*Math.cos(i), i*(layer<2 ? 1.76 : 2.13), -.31+.38*layer+.09*Math.cos(2*i)];
    const size: XYZ = [1.03-.13*layer+.095*Math.sin(3.6*i),1,.97];
    const blade = placeSculptedGeo(frond.bladeGeo, undefined, rot, size);
    const col = blade.attributes.color;
    const sunlight = [.5,1,1.44][layer];
    for (let j=0; j<col.count; j++) {
      col.setXYZ(j,col.getX(j)*sunlight, col.getY(j)*(.78+.18*layer), col.getZ(j)*(1.6-.52*layer));
    }
    leaves.push(blade, placeSculptedGeo(frond.spineGeo, undefined, rot, size));
  }
  frond.bladeGeo.dispose();
  frond.spineGeo.dispose();
  const palms = [
    [-3.7, 2.92, -5.5, 2.18, .38, .34],
    [-.57, .18, -5.09, 4.57, 1.16, .291], [.63, .18, -8.31, 2.36, .97,.369],
    [-.88, 1.96, -10.68, 2.17, -.71, .38], [.69, 1.34, -15.3, 1.93, -.44, .31],
  ];
  const crowns = new THREE.InstancedMesh(mergeSculptedGeos(leaves), makeAcnhMat({
    ...getPalmLeafletTextures(), vertexColors: true, side: THREE.DoubleSide, roughness: .61,
    normalScale: new THREE.Vector2(.46,.46), color: 0xaccca4, emissive: 0x195716, emissiveIntensity: .14,
  }), palms.length);
  for (const leaf of leaves) leaf.dispose();
  const coconut = turnCeramic([[0,-1],[.54,-.91],[.84,-.57],[.99,-.04],[.9,.48],[.56,.86],[.19,1.05],[0,1.08]],10);
  const nuts:THREE.BufferGeometry[]=[];
  palms.forEach(([x,y,z,h,lean], i) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y-.15, z), new THREE.Vector3(x+lean*.095, y+h*.39, z+.13),
      new THREE.Vector3(x+lean*.53, y+h*.76, z+.11), new THREE.Vector3(x+lean, y+h, z),
    ]);
    trunks.push(buildSculptedPalmTrunkGeo(curve, h*.054, h*.026, 12, 16, .14));
    for (let j=0;j<4;j++) {
      const a = i+j*Math.PI/2, r=h*(.037-.003*(j%2));
      nuts.push(placeSculptedGeo(coconut,[x+lean+r*(1.4*Math.cos(a)-.5),y-r*(1.14+.52*(j%2))+h,z+r*1.35*Math.sin(a)],
        [-.42*Math.sin(a),a,.44*Math.cos(a)],[r,r*1.16,r]));
    }
  });
  coconut.dispose();
  batch(nuts, makeAcnhMat({ color:0xff982d, roughness:.56 }));
  crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crowns.frustumCulled = false;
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
      const s = r*(j === 0 ? 1.78 : 1.32);
      flowers.push(placeSculptedGeo(bloom[color],
        [x + (j-1)*r*.48, y + r*(j === 1 ? .73 : .58), z+r*.71],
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
  cluster(-2.42,.19,.64,.45,31,0);
  cluster(-2.13,.13,.84,.21,12,2);
  cluster(.27,.24,-3.26,.32,34,0);
  cluster(.47,.21,-4.1,.24,12,2);
  cluster(.98,.21,-5.03,.26,14,1);
  cluster(1.42,.21,-6.34,.37,1,0);
  for (const [x,z,s] of [[-1.86,.77,.42],[-2.12,1.11,.33],[-1.65,1.01,.24],[.2,-2.19,.21],
    [1.12,-3.66,.25],[1.48,-4.05,.27],[1.55,-5.62,.31],[-.12,-2.41,.48]]) {
    for(let j=0;j<7;j++) sprigs.push(placeSculptedGeo(leaf,[x,beachY(x,z)-.028,z],
      [.12*j, j*2.4, .43+.17*j],[s,s,s*.73]));
  }
  leaf.dispose();
  for (const fl of bloom) fl.dispose();
  batch(sprigs, makeAcnhMat({ ...getPalmLeafletTextures(), vertexColors: true, side: THREE.DoubleSide,
    color: 0xb5cb89, normalScale: new THREE.Vector2(.44,.44), roughness: .56 }));
  batch(shrubs, makeAcnhMat({ ...getAcnhFoliageTextures(), color: 0x5caa9a,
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
  const pose = new THREE.Object3D();
  const fly = shoreBirds(group);
  const update = (t:number, night:number) => {
    fly(t,night);
    palms.forEach(([x,y,z,h,lean,width],i)=>{
      const gust = .049*Math.sin(1.39*t+z*.44)+.021*Math.sin(2.36*t+z*.52);
      pose.rotation.set(.1*Math.sin(3.9*i)+gust, i*1.87, -.17*lean+gust*.47);
      pose.position.set(x+lean,y+h,z);
      pose.scale.set(h*width,h*width*(.95+.16*Math.sin(i*3.4)),h*width);
      pose.updateMatrix();
      crowns.setMatrixAt(i,pose.matrix);
    });
    crowns.instanceMatrix.needsUpdate=true;
  };
  update(0,0);
  return {group,update};
}
