import * as T from 'three';
import { makeCanvas } from '../../platform';
import type { Facility } from '../../core/shop';
import { buildAcnhWildflowerGeo, buildSculptedDriftwoodPlankGeo, buildSculptedTaperedTubeGeo,
  getDriftwoodTextures, getHempRopeTextures, makeAcnhMat, mergeSculptedGeos, turnCeramic } from './acnhSculpt';

export type Point = [number, number, number];
type Geo = T.BufferGeometry;
const { sin, cos, PI } = Math;
export const ivory = 0xfff4da, brass = 0xffb529, mint = 0x42d8be;
export const fabric = [mint, 0xff5c59, 0xffd158];
export const timbers = [0xffbc6b, 0xbd784d, 0xfff4e3];
export const bulbs = [0xffd66a, 0xff9081, 0x75ffe5];

function radial() {
  const c = makeCanvas(64, 64), ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, alpha] of [[0, 1], [.52, .56], [1, 0]]) g.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}

export function shopFinishes() {
  const wood = getDriftwoodTextures(), braid = getHempRopeTextures(), falloff = radial();
  const base = { vertexColors: true, roughness: .78 };
  return {
    wood: makeAcnhMat({ ...base, ...wood, normalScale: new T.Vector2(.65, .65) }),
    rope: makeAcnhMat({ ...base, ...braid, normalScale: new T.Vector2(.55, .55) }),
    clay: makeAcnhMat({ ...base, roughness: .48 }),
    weave: makeAcnhMat({ ...base, normalMap: braid.normalMap, normalScale: new T.Vector2(.12, .12) }),
    glass: makeAcnhMat({ ...base, transparent: true, depthWrite: false, opacity: .12, roughness: .08 }),
    shadow: new T.MeshBasicMaterial({ map: falloff, transparent: true, depthWrite: false, color: 0x612f1e, opacity: .47 }),
    glow: new T.MeshBasicMaterial({ map: falloff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true }),
    bulb: new T.MeshBasicMaterial({ vertexColors: true }),
  };
}
type Finishes = ReturnType<typeof shopFinishes>;
type Surface = keyof Finishes;

function paint(g: Geo, tint: number, gain = 1) {
  const color = new T.Color(tint).multiplyScalar(gain), pos = g.attributes.position;
  let a = g.attributes.color;
  if (!a) {
    a = new T.BufferAttribute(new Float32Array(3 * pos.count), 3);
    const n = g.attributes.normal;
    for (let j = 0; j < pos.count; j++) {
      const k = .83 + .17 * n.getY(j);
      a.setXYZ(j, k, k, k);
    }
    g.setAttribute('color', a);
  }
  for (let i = 0; i < pos.count; i++) a.setXYZ(i, a.getX(i)*color.r, a.getY(i)*color.g, a.getZ(i)*color.b);
}

// The pick ranges follow the same triangle order after nonindexed merging. One
// draw per finish still leaves every decoration independently interactive.
export class Craft {
  private parts = new Map<Surface, { geometry: Geo[]; ends: number[]; ids: Facility[] }>();
  id: Facility = 'counter';

  add(geo: Geo, at: Point, tint = 0xffffff, kind: Surface = 'clay', rot?: Point) {
    if (rot) geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)));
    if (kind !== 'shadow') paint(geo, tint, kind === 'wood' ? 1.74 : kind === 'rope' ? 1.55 : 1);
    geo.translate(...at);
    if (!this.parts.has(kind)) this.parts.set(kind, { geometry: [], ends: [], ids: [] });
    const batch = this.parts.get(kind)!;
    batch.geometry.push(geo);
    batch.ends.push((batch.ends[batch.ends.length - 1] || 0) + (geo.index ?? geo.attributes.position).count / 3);
    batch.ids.push(this.id);
  }

  finish(parent: T.Group, finishes: Finishes) {
    for (const [surface, { geometry, ends, ids }] of this.parts) {
      const mesh = new T.Mesh(mergeSculptedGeos(geometry), finishes[surface]);
      mesh.castShadow = mesh.receiveShadow = !mesh.material.transparent && surface !== 'bulb';
      if (surface === 'glass') mesh.renderOrder = 8;
      if (surface === 'glow') mesh.renderOrder = 9;
      if (surface !== 'shadow' && surface !== 'glow') mesh.userData.resolve = (index: number) => ids[ends.findIndex(end => index < end)];
      else mesh.raycast = () => {};
      parent.add(mesh);
      for (const part of geometry) part.dispose();
    }
    this.parts.clear();
  }

  shadow(at: Point, w: number, d: number) {
    this.add(new T.PlaneGeometry(w, d).rotateX(-PI / 2), at, 0xffffff, 'shadow');
  }

  plank(at: Point, w: number, d: number, t: number, color: number, rot?: Point) {
    const plank = buildSculptedDriftwoodPlankGeo(w,d,t,3+at[0]*5+at[2]).translate(0,-t/2,0);
    const { position, color: ao } = plank.attributes;
    // End grain and the lower bevel pick up less bounce than the sunlit edge.
    for (let i=0;i<position.count;i++) {
      const u=Math.abs(position.getX(i)/w)*2;
      const v=T.MathUtils.clamp(.5-position.getY(i)/t,0,1);
      const k=(1-.24*T.MathUtils.smoothstep(u,.89,1))*(1-.19*v*v);
      ao.setXYZ(i,ao.getX(i)*k,ao.getY(i)*k*(1-.07*v),ao.getZ(i)*k*(1-.09*v));
    }
    this.add(plank,at,color,'wood',rot);
  }

  /** A woven napkin. The checks follow the arc length over the
   * lip of the wood and the flutes deepen towards the free, stitched hem. */
  runner(x:number, z:number) {
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0,.012,-.397), new T.Vector3(0,.022,.315), new T.Vector3(0,.018,.431),
      new T.Vector3(0,-.018,.487), new T.Vector3(0,-.11,.493), new T.Vector3(0,-.32,.491),
    ]);
    const g=new T.BufferGeometry();
    const rows=34, cols=24;
    const pos:number[]=[], uv:number[]=[], colors:number[]=[], indices:number[]=[];
    const white=new T.Color(0xfff8d7), teal=new T.Color(0x22aead);
    const stitch:Point[]=[];
    for(let j=0;j<=rows;j++) {
      const v=j/rows, center=path.getPointAt(v), tangent=path.getTangentAt(v);
      for(let i=0;i<=cols;i++) {
        const u=i/cols, ripple=sin(u*PI*6+v)*(.004+.017*v*v*v);
        const a=(u-.5)*.583, b=center.y+tangent.z*ripple, c=center.z-tangent.y*ripple;
        pos.push(a,b,c);
        uv.push(u*4,v*7);
        if (j===rows-1) stitch.push([x+a,1.061+b,z+c+.003]);
        if (j===rows || i===cols) continue;
        for (const [di,dj] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
          const k=((i>>1)&1)+((j>>1)&1);
          const color=white.clone().lerp(teal,[.04,.54,1][k]).multiplyScalar(.9+.09*tangent.z+.07*sin(6*u*PI));
          colors.push(color.r,color.g,color.b);
          indices.push((cols+1)*(j+dj)+i+di);
        }
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(pos.length),3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const cloth=g.toNonIndexed();
    cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    this.add(cloth,[x,1.061,z],0xffffff,'weave');
    g.dispose();
    this.cord(stitch,.009,ivory,'rope',24);
    for(let i=1;i<cols;i+=3) {
      const [sx,sy,sz]=stitch[i];
      this.cord([[sx,sy-.017,sz],[sx+.007,sy-.073,sz+.009],[sx+.015,sy-.095,sz+.006]],.01,ivory,'rope',4);
    }
  }

  // Soft rolled bevel on both ends, including the underside of each small fitting.
  drum(at: Point, r: number, h: number, color: number, kind: Surface = 'wood', rot?: Point, n = 14) {
    const b = Math.min(h * .32, r * .28), t = h / 2;
    this.add(turnCeramic([[0,-t],[r-b,-t],[r-b*.22,b*.25-t],[r,b-t],[r,t-b],[r-b*.22,t-b*.25],[r-b,t],[0,t]], n), at, color, kind, rot);
  }

  gem(at: Point, scale: Point, color: number, kind: Surface = 'clay', rot?: Point, n = 12) {
    this.add(turnCeramic(Array.from({ length: 9 }, (_, i) => [sin(PI*i/8), -cos(PI*i/8)]), n).scale(...scale), at, color, kind, rot);
  }

  cord(points: Point[], r: number, color: number, kind: Surface = 'rope', steps = 12) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    this.add(buildSculptedTaperedTubeGeo(path, r, r, steps, 8), [0,0,0], color, kind);
  }

  bloom(at: Point, scale: number, color = ivory, rot: Point = [1.13,0,0]) {
    this.add(buildAcnhWildflowerGeo(color).scale(scale, scale, scale), at, 0xffffff, 'clay', rot);
  }

  lamp(at: Point, r: number, color: number) {
    this.gem(at, [r, r*1.08, r], color, 'bulb');
    this.add(new T.PlaneGeometry(7*r, 7*r), [at[0], at[1], at[2]+r], color, 'glow', [0,-.4,0]);
  }

  // Raised sun and surf emblem from the original lemonade bottle.
  emblem([x,y,z]: Point, k: number, tint: number) {
    this.gem([x,y+.072*k,z], [.099*k,.08*k,.015*k], brass);
    for (let i = -2; i <= 2; i++) {
      const a = i*.68;
      this.gem([x+.15*k*sin(a),y+(.059+.146*cos(a))*k,z], [.014*k,.034*k,.014*k], brass, 'clay', [0,0,-a]);
    }
    for (const h of [0,-.084]) this.cord(Array.from({ length: 15 }, (_, j) =>
      [x+(j-7)*k*.032, y+(h+.024*sin((j-7)*.72))*k,z+.01]), .023*k, tint, 'clay', 22);
  }

  // A continuous, double-skinned revolved canopy. Each cloth gore bows
  // outward, with a rounded scallop at its hem and dark piping at the seam.
  canopy(at: Point, width: number, depth: number, height: number, color: number, thatch = false) {
    const sectors = thatch ? 28 : 12, segs = sectors*8;
    const profile: [number, number][] = [
      [0,.87],[.3,.78],[.6,.59],[.82,.33],[.964,.05],[.99,0],[1,.035],[.994,.115],
      [.94,.276],[.84,.49],[.67,.698],[.48,.835],[.26,.945],[.09,.996],[0,1],
    ];
    const g = turnCeramic(profile, segs);
    const p = g.attributes.position, tex = g.attributes.uv;
    for (let i=0; i<p.count; i++) {
      const a = (Math.floor(i / profile.length) % segs) * PI * 2 / segs;
      const [r,h] = profile[i % profile.length];
      const lobe = Math.sqrt(.5 - .5*cos(a*sectors));
      const rad = r * (.984 + .018*lobe);
      const y = h - .145 * lobe * Math.pow(r, 5);
      p.setXYZ(i, sin(a)*rad*width, height*y, cos(a)*rad*depth);
      tex.setXY(i, a*3, r*2);
    }
    g.computeVertexNormals();
    const cloth = g.toNonIndexed(), n = cloth.attributes.position.count;
    const col = new T.BufferAttribute(new Float32Array(n*3),3);
    const face = new T.Color();
    for (let i=0; i<n; i+=3) {
      const uv = cloth.attributes.uv;
      const f = Math.floor((uv.getX(i)+uv.getX(i+1)+uv.getX(i+2))*sectors / (18*PI));
      face.set(thatch ? [color,0xffce7f,0xffb351][f%3] : f%2 ? ivory : color);
      for (let v=i; v<i+3; v++) {
        const a = cloth.attributes.uv.getX(v) / 3;
        const k = (.91-.09*cos(a*sectors)) * (.74+.26*cloth.attributes.normal.getY(v));
        col.setXYZ(v,face.r*k,face.g*k,face.b*k);
      }
    }
    cloth.setAttribute('color', col);
    this.add(cloth, at, 0xffffff, 'weave');
    g.dispose();
  }
}
