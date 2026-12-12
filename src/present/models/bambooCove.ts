import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeAcnhMat, mergeSculptedGeos } from './acnhSculpt';

type Point = [number, number, number];
const tau = Math.PI * 2;

/** Stationary details share one lit mesh per island. Moving parts pivot in their own local spaces. */
export function buildBambooCove() {
  const root = new THREE.Group();
  const left = new THREE.Group(), right = new THREE.Group();
  root.add(left, right);
  const clay = makeAcnhMat({ vertexColors: true, roughness: 0.78 }, 0.055, 0.12);
  const silk = makeAcnhMat({ vertexColors: true, roughness: 0.61, emissive: 0xff5611 });
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, c: number, p: Point, roll = 0) => {
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const tint = new THREE.Color(c);
    g.computeBoundingBox();
    const bounds = g.boundingBox!;
    for (let i = 0; i < pos.count; i++) {
      const y = (pos.getY(i) - bounds.min.y) / Math.max(0.001, bounds.max.y - bounds.min.y);
      const ao = 0.65 + 0.4 * y;
      colors.set([tint.r * ao, tint.g * ao, tint.b * (ao * 0.84 + 0.16)], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g.rotateZ(roll).translate(...p));
  };
  const bake = (parent: THREE.Object3D, mat = clay) => {
    const m = new THREE.Mesh(mergeSculptedGeos(parts), mat);
    parts.forEach(g => g.dispose());
    parts.length = 0;
    parent.add(m);
    return m;
  };
  const oval = (c: number, p: Point, size: Point, a = 0) =>
    put(new THREE.SphereGeometry(1, 10, 7).scale(...size), c, p, a);
  const beam = (c: number, p: Point, size: Point, a = 0) =>
    put(new RoundedBoxGeometry(...size, 1, 0.027), c, p, a);
  const ring = (c: number, p: Point, radius: number, r: number) =>
    put(new THREE.TorusGeometry(radius, r, 8, 36), c, p);
  const wood = 0x9a4825, honey = 0xe18b38, gold = 0xffc453, teal = 0x14606a;

  const groves: THREE.Mesh[] = [];

  // Tiered, grassy banks with camellia bushes.
  for (const [side, parent] of [[-1, left], [1, right]] as const) {
    oval(0xedb672, [0,-1.31,0], [1.65,.44,1.04]);
    oval(0x83bf40, [0,-1.11,0], [1.51,.35,1]);
    for (let i = 0; i < 9; i++) {
      const x = (i-4) * .32;
      oval(i%2 ? 0x739b94 : 0x9caca1, [x,-1.27+.04*Math.sin(i*7),.72], [.24,.18,.23], i*.7);
    }
    for (const sign of [-1,1]) {
      const bx = sign*.97;
      for (let j = 0; j < 5; j++) {
        const x = bx + (j-2)*.14, y = -.85 + .14*Math.cos(j-2);
        oval(j%2 ? 0x66b646 : 0x359059, [x,y,.46], [.22,.28,.19], (2-j)*.44);
        for (let k = 0; k < 5; k++) {
          const a = k*tau/5;
          oval(j%2 ? 0xfff6ce : 0xff7473, [x+.056*Math.sin(a),y+.065*Math.cos(a),.65], [.045,.064,.036], -a);
        }
        oval(gold,[x,y,.685],[.044,.044,.034]);
      }
    }
    bake(parent);
    // Tapered bamboo internodes with raised pale collars and arching, pointed foliage.
    for (let j = 0; j < (side === -1 ? 6 : 4); j++) {
      const x = side*(.92-j*.29), step = [.51,.44,.49,.37,.41,.32][j];
      const lean = side*(.14-j*.063);
      for (let i = 0; i < 5; i++) {
        const u = x + lean*i, v = step*i;
        const a = -Math.atan2(lean,step);
        put(new THREE.CylinderGeometry(.062,.074,Math.hypot(lean,step)+.02,10),j%2 ? 0x7dbf45 : 0x489557,[u+lean*.5,v+step*.5,-.28*j],a);
        put(new THREE.CylinderGeometry(.078,.081,.044,10),0xbcda63,[u,v,-.28*j],a);
        if (i < 2) continue;
        for (let k = -2; k <= 2; k++) {
          const length = .29+.12*Math.cos(i+k+j), tilt = k*.78 + .72*Math.sin(i*7+j);
          const leaf = new THREE.SphereGeometry(1,7,6);
          const p = leaf.attributes.position;
          for (let n = 0; n < p.count; n++) {
            const h = (p.getY(n)+1)*.5;
            p.setXYZ(n,p.getX(n)*.077*(1.3-h),h*length*1.68,p.getZ(n)*.035+h*h*.21);
          }
          leaf.computeVertexNormals();
          put(leaf, [0x3e985a,0x8dc945,0x5dbb52][(k+2+i)%3], [u,v,-.28*j],tilt);
        }
      }
    }
    const grove = bake(parent);
    grove.position.set(side*.22,-.89,-.38);
    groves.push(grove);
  }

  // Paddle wheel on a trestle. The two hoops rotate as one around the fixed axle.
  for (const s of [-1,1]) beam(wood,[s*.28,-.72,.2],[.12,1,.14],s*.45);
  beam(honey,[0,-.99,.25],[1.47,.11,.29]);
  // Water pours over the grass lip and down between the rocks.
  for (let i=-4; i<=4; i++) {
    const x = i*.105;
    const stream = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x,-.93,.59),
      new THREE.Vector3(x,-.91,.83),
      new THREE.Vector3(x,-1.02,1.01),
      new THREE.Vector3(x,-1.44+.04*Math.cos(i*9),1.09),
    ]);
    put(new THREE.TubeGeometry(stream,8,.079,8,false),i%2 ? 0x67dddf : 0x67cede,[0,0,0]);
    oval(0xeaffff,[x,-1.37+.033*Math.sin(i*9),1.12],[.119,.083,.12]);
  }
  for (let i=0;i<8;i++) {
    const x = (i-4)*.13;
    oval(0xe9fff3,[x,-.91+.06*Math.cos(i*7),.88],[.108,.056,.09]);
  }
  bake(left);
  for (let i = 0; i < 12; i++) {
    const a = i*tau/12;
    beam(i%2 ? honey : 0xc56a2f, [.67*Math.cos(a),.67*Math.sin(a),0], [.15,.08,.35], a);
    if (i%3 === 0) beam(wood,[0,0,0],[1.25,.083,.155],a*.5);
  }
  for (const z of [-.115,.115]) ring(wood,[0,0,z],.59,.069);
  ring(honey,[0,0,.175],.59,.022);
  oval(honey,[0,0,.11],[.18,.18,.2]);
  oval(gold,[0,0,.29],[.088,.088,.066]);
  const wheel = bake(left);
  wheel.position.set(.07,-.30,.55);

  // Tea pavilion. Closed roof courses with square cross sections and upswept corners.
  beam(0xffdea2,[0,-.25,0],[1.31,1.15,.88]);
  for (const s of [-1,1]) {
    beam(0xb83d25,[s*.59,-.25,.46],[.12,1.17,.15]);
    beam(gold,[s*.59,.15,.46],[.15,.11,.19]);
    beam(wood,[s*.59,-.73,.46],[.15,.16,.19]);
  }
  for (const s of [-1,1]) {
    beam(0xca562b,[s*.72,-.59,.71],[.083,.42,.101]);
    oval(gold,[s*.72,-.37,.71],[.064,.064,.064]);
    beam(honey,[s*.72,-.499,.22],[.095,.083,1]);
  }
  beam(wood,[0,-.79,0],[1.64,.15,1.25]);
  beam(wood,[0,.265,0],[1.66,.22,1.30]);
  for (let i=-4; i<=4; i++) {
    beam(0xd46627,[i*.179,.25,.668],[.105,.148,.116]);
  }
  ring(wood,[0,-.245,.50],.347,.045);
  for (const i of [-1,0,1]) {
    beam(wood,[.155*i,-.245,.517],[.031,i===0?.65:.58,.035]);
    beam(wood,[0,-.245+.155*i,.517],[i===0?.65:.58,.031,.035]);
  }
  for (let i=0; i<6; i++) {
    const w = 1.02 - .145*i, y = .34 + .067*i + .012*i*i;
    const roof = new RoundedBoxGeometry(2*w,.185,1.47*w,3,.077);
    const p = roof.attributes.position;
    for (let j=0;j<p.count;j++) {
      const x = p.getX(j)/w, z = p.getZ(j)/(.735*w);
      p.setY(j,p.getY(j)+w*(.18*x*x*z*z-.094*z*z-.042*x*x));
    }
    roof.computeVertexNormals();
    put(roof,i%2 ? 0x248e87 : teal,[0,y,0]);
  }
  for (let k=-5; k<=5; k++) {
    const x = k*.18, bend = x*x;
    const tile = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x,.265+.167*bend,.773),
      new THREE.Vector3(x*.79,.418+.103*bend,.588),
      new THREE.Vector3(x*.52,.654+.04*bend,.388),
      new THREE.Vector3(x*.277,1.023,.18),
    ]);
    const jade = k%2 ? 0x289c94 : 0x278b86;
    put(new THREE.TubeGeometry(tile,10,.073,8,false), jade, [0,0,0]);
    oval(jade,[x,.265+.167*bend,.77],[.073,.073,.073]);
    if (Math.abs(k)===5 || !k) oval(gold,[x,.265+.167*bend,.84],[.033,.033,.021]);
  }
  oval(teal,[0,1.013,0],[.37,.106,.308]);
  oval(gold,[0,1.14,0],[.134,.15,.134]);
  oval(honey,[0,1.285,0],[.061,.097,.061]);
  bake(right);
  oval(0xffc24b,[0,-.245,.458],[.335,.335,.039]);
  bake(right,silk);
  const lanterns = [-1,1].map(s=>{
    beam(wood,[0,-.117,0],[.028,.23,.028]);
    oval(0xff4e2d,[0,-.297,0],[.135,.171,.135]);
    for (const y of [-.456,-.139]) oval(gold,[0,y,0],[.079,.034,.079]);
    oval(0xffb32e,[0,-.533,0],[.033,.09,.033]);
    const m = bake(right,silk);
    m.position.set(s*.812,.385,.74);
    return m;
  });
  right.rotation.y=-.26;
  left.rotation.y=.16;
  return {
    root,
    layout(edge: number) {
      left.position.set(-edge+.36,0,-8.5);
      right.position.set(edge-.58,0,-8.5);
    },
    update(t: number, rain: number, night: number) {
      wheel.rotation.z = -t*.39;
      silk.emissiveIntensity = .12+.60*night+.09*Math.sin(t*2);
      lanterns.forEach((m,i)=>m.rotation.z = (.16+.10*rain)*Math.sin(t*2.3+i));
      groves[0].rotation.z = .035*Math.sin(t*1.6);
      groves[1].rotation.z = .03*Math.sin(t*1.6+.9);
    },
  };
}
