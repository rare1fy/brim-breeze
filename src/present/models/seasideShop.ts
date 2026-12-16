import * as T from 'three';
import type { ShopView, Facility } from '../../core/shop';
import type { SkuId } from '../../core/skus';
import type { SkuMeshInstance, SkuModelFactory } from './skus3d';
import { createRiggedAnimal, type RiggedAnimalInstance, type GuestAnimalId, type AnimalModelId } from './animalActors3d';
import { buildGuestKeepsake } from './guestKeepsakes';
import { Craft, type Point, brass, bulbs, fabric, ivory, mint, shopFinishes, timbers } from './shopCraft';
import { turnCeramic } from './acnhSculpt';

const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep;
const honey = timbers[0], bark = timbers[1];
type Hit = Facility | GuestAnimalId;
type Role = 'owner' | 'arrival' | 'visitor' | 'musician' | 'seated';
interface Actor { rig: RiggedAnimalInstance; role: Role; base: Point; angle: number }
interface Shot { x:number; y:number; z:number; width:number }

/** All dimensions relative to the counter. Z increases towards the surf.
 * Refit only on a layout change. A visitor's walk, waves, lamps and music
 * animate in place, independent of the camera and save state. */
export class SeasideShop {
  readonly root = new T.Group();
  readonly bottleAnchor = new T.Group();
  private readonly room = new T.Group();
  private readonly banner = new T.Group();
  private readonly ukulele = new T.Group();
  private readonly lantern = new T.PointLight(0xffaf55, 0, 5, 1.5);
  private readonly finishes = shopFinishes();
  private readonly rigs = new Map<AnimalModelId, RiggedAnimalInstance>();
  private readonly food = new Map<SkuId, SkuMeshInstance>();
  private readonly actors: Actor[] = [];
  private state?: ShopView;

  constructor(private factory: SkuModelFactory) {
    this.root.add(this.room, this.banner, this.bottleAnchor, this.lantern);
    const flag = new Craft();
    flag.id = 'sign';
    flag.plank([0,-.25,.018],1.02,.558,.048,ivory,[PI/2,0,0]);
    flag.emblem([0,-.296,.048],1.17,mint);
    for (const x of [-.41,.41]) {
      flag.cord([[x,.045,-.17],[x,.065,.04],[x,-.055,.076],[x,-.103,-.01]],.021,ivory);
      flag.gem([x,-.068,.062],[.038,.038,.032],ivory,'rope');
    }
    flag.finish(this.banner, this.finishes);
  }

  focus(view: ShopView): Shot | null {
    const z = view.tier >= 3 ? .3 : 0;
    if (view.focus === 'guest') return { x:.18, y:1.07, z:z+.32, width:3.33 };
    if (view.focus === 'menu') return { x:0, y:1.63, z:z+.11, width:2.31 };
    if (view.focus === 'intro') return { x:.12, y:1.1, z:.2, width:3.52 };
    if (view.focus !== 'build') return null;
    const shots: Partial<Record<Facility,[number,number,number,number]>> = {
      umbrella:[-.13,1.85,0,4.1], stool:[-.8,.88,.9,2.7], sign:[-1.22,.8,.7,2.35],
      planter:[-1.27,1.42,z,2.2], vinyl:[1.63,1.18,.96,2.2],
      shelf:[.91,1.81,-.98,2.8], case:[1,1.5,z,2.35], counter:[0,1,.25,4.3],
      seats:[view.tier >= 4 ? -1.14 : -.48,.82,1.7,3.65],
      garden:[-2.01,.82,.66,2.68], stage:[1.46,1.13,1.7,3.15],
    };
    const shot = shots[view.selected];
    if (!shot || (view.selected === 'umbrella' && view.tier >= 3)) return null;
    return { x:shot[0], y:shot[1], z:shot[2], width:shot[3] };
  }

  hit(ray: T.Raycaster): Hit | null {
    for (const hit of ray.intersectObject(this.root)) {
      for (let item: T.Object3D | null = hit.object; item && item !== this.root; item = item.parent) {
        if (item.userData.shopId) return item.userData.shopId;
        if (item.userData.resolve) return item.userData.resolve(hit.faceIndex);
      }
    }
    return null;
  }

  private seat(id: AnimalModelId, role: Role, base: Point, angle: number, height: number) {
    let rig = this.rigs.get(id);
    if (!rig) {
      rig = createRiggedAnimal(id);
      rig.root.userData.shopId = id === 'shiba' ? 'counter' : id;
      this.rigs.set(id,rig);
    }
    rig.root.position.set(...base);
    rig.root.scale.setScalar(height);
    rig.root.rotation.set(0,angle,0);
    this.root.add(rig.root);
    this.actors.push({rig, role, base, angle});
  }

  private serve(id: SkuId, at: Point, scale: number) {
    let dish = this.food.get(id);
    if (!dish) {
      dish = this.factory.create(id);
      dish.root.remove(dish.contact); // board's untextured instanced shadow
      dish.root.userData.shopId = 'case';
      this.food.set(id,dish);
    }
    dish.root.scale.setScalar(scale);
    dish.root.rotation.y = -.32;
    dish.root.position.set(...at);
    this.root.add(dish.root);
  }

  sync(view: ShopView) {
    const last = this.state;
    this.state = view;
    const { tier, built, focus, dishes, gifts, visitors, guest, growth, dish, party } = view;
    if (last === view) return;
    if (last && last.tier === tier && last.focus === focus && last.selected === view.selected && last.guest === guest &&
        last.growth === growth && last.rank === view.rank && last.dish === dish && last.party === party &&
        last.dishes.join() === dishes.join() && last.gifts.join() === gifts.join() &&
        last.visitors.join() === visitors.join() && JSON.stringify(last.built) === JSON.stringify(built)) return;
    this.clearRoom();
    const intro = focus === 'intro', visit = focus === 'guest', menu = focus === 'menu';
    const hut = built.roof !== undefined, pier = built.pier !== undefined;
    const preview = focus === 'build' ? view.selected : undefined;
    const bar = built.counter !== undefined, stage = built.stage !== undefined;
    const tint = timbers[built.counter ?? 0];
    const p = new Craft();
    const z = hut ? .30 : 0;
    const half = hut ? 1.86 : bar ? 1.64 : 1.45;
    this.banner.position.set(0,1.015,z+.455);
    this.bottleAnchor.visible = !menu && !visit && !intro;
    this.bottleAnchor.position.set(-.90,1.052,z+.08);
    this.bottleAnchor.userData.shopId = 'case';

    p.id = 'counter';
    for (let i=-1; i<=1; i++) p.plank([0,.975,z+i*.304],2*half,.314,.144,tint);
    for (const s of [-1,1]) {
      for (const t of [-1,1]) p.plank([s*(half-.21),.424,z+t*.30],1.05,.208,.186,tint,[0,0,PI/2+s*.19]);
      p.plank([s*(half-.2),.33,z],.84,.109,.096,tint,[0,PI/2,0]);
    }
    if (bar) {
      for (let i=0; i<12; i++) p.plank([(i-5.5)*half/6.2,.443,z+.334],.89,half/6.2,.112,tint,[0,PI/2,PI/2]);
      p.plank([0,.118,z+.417],2*half,.13,.154,tint);
    }
    p.plank([0,.781,z+.25],2*half-.14,.17,.189,tint);
    for (const s of [-1,1]) {
      for (let i=0;i<2;i++) p.gem([s*(half-.235),.777-.207*i,z+.362],[.039,.039,.032],bark);
      p.shadow([s*(half-.122),.028,z+.34],.504,.529);
    }
    if (!bar) p.plank([0,.553,z+.224],2*half-.538,.147,.281,tint);
    p.shadow([0,.03,z-.11],3.5,1.65);
    for (const s of [-1,1]) p.shadow([s*(half-.14),.035,z+.25],.72,.78);

    if (hut && !menu) this.hut(p,view);
    else if (!menu && built.umbrella !== undefined) {
      p.id = 'umbrella';
      p.drum([-1.073,1.376,-.551],.071,2.966,honey,'wood',[0,0,-.213]);
      for (let i=0;i<3;i++) p.drum([-1.062+i*.01,1.46+i*.048,-.551],.093,.056,ivory,'rope',[0,0,-.213]);
      p.cord([[-.834,2.416,-.551],[-.666,2.645,-.551],[-.2,2.773,-.551]],.057,honey,'wood');
      p.canopy([-.15,2.725,-.551],1.46,1.29,.724,fabric[built.umbrella]);
      p.gem([-.15,3.486,-.551],[.119,.117,.119],brass);
      if (built.umbrella===2) for (let i=0;i<12;i++) {
        const a = PI*(i+.5)/6;
        p.bloom([-.15+1.39*sin(a),2.873,-.551+1.245*cos(a)],.72,ivory,[1.1,a,0]);
      }
      p.shadow([-1,.034,-.59],3.62,2.89);
    }
    if (!menu && (built.lights !== undefined || party)) this.festoon(p,hut,bulbs[built.lights ?? 0], party);
    if (built.shelf !== undefined && !menu && !visit) this.shelf(p,timbers[built.shelf]);
    if (!intro && !visit) {
      if (menu || built.case !== undefined) {
        this.showcase(p,menu,dish,dishes,z,fabric[built.case ?? 0],view.rank);
      } else {
        p.shadow([.91,1.056,z],.75,.61);
        this.serve(dishes[0] ?? 'berry_cake',[.91,1.056,z],1.55);
      }
    }
    if (!intro && !visit && !menu) p.shadow([-.9,1.057,z+.08],.464,.395);
    if (visit) {
      p.id = 'case';
      p.add(buildGuestKeepsake(guest).scale(1.58,1.58,1.58),[.149,1.054,z+.2]);
      p.shadow([.149,1.057,z+.2],.52,.422);
      this.seat(guest,'visitor',[.699,.013,z+.907],-1.661,1.862);
    }
    if (intro) this.seat('cat','arrival',[.685,.002,1.331],-2.24,1.471);
    if (!menu) this.seat('shiba','owner',[visit ? -.57 : 0,.418,z-.423],visit ? .311 : -.13,1.966);
    p.plank([0,.326,z-.657],1.812,.678,.183,tint);
    for (const s of [-1,1]) p.plank([s*.68,.132,z-.654],.282,.528,.18,tint,[0,0,PI/2]);
    if (!menu && (built.planter !== undefined || gifts.length)) this.souvenirs(p,view,half,z);
    if (!intro && !visit && !menu) {
      if (built.sign !== undefined) this.menuBoard(p,fabric[built.sign],hut);
      if (built.stool !== undefined && (built.seats === undefined || preview === 'stool') && preview !== 'sign') this.stool(p,[-.82,0,1],timbers[built.stool],.66);
      if (built.vinyl !== undefined) this.vinyl(p,stage,fabric[built.vinyl]);
      const guests = [...visitors];
      if (stage) this.stage(p,guests,fabric[built.stage!]);
      if (built.seats !== undefined && preview !== 'sign' && preview !== 'stool' && preview !== 'garden') this.terrace(p,guests,pier,fabric[built.seats],timbers[built.stool ?? 0]);
      else if (guests.length) this.seat(guests[0],'visitor',[.57,0,1.065],-.74,1.21);
      if (built.garden !== undefined && preview !== 'sign') this.garden(p,fabric[built.garden]);
    }
    if (pier) this.deck(p,view);
    else if (built.lantern !== undefined) {
      p.id='lantern';
      for (const side of [-1,1]) {
        const x=side*1.415;
        p.drum([x,.375,1.067],.069,.785,bark);
        p.drum([x,.795,1.067],.133,.068,honey);
        p.lamp([x,.912,1.067],.116,bulbs[built.lantern]);
      }
    }
    p.finish(this.room,this.finishes);
  }

  private clearRoom() {
    this.ukulele.removeFromParent();
    for (const {rig} of this.actors) rig.root.removeFromParent();
    this.actors.length = 0;
    for (const entry of this.food.values()) entry.root.removeFromParent();
    for (const child of this.room.children) (child as T.Mesh).geometry.dispose();
    this.room.clear();
  }

  dispose() {
    this.clearRoom();
    for (const group of [this.banner, this.ukulele]) for (const child of group.children) (child as T.Mesh).geometry.dispose();
    for (const rig of this.rigs.values()) rig.skeleton.dispose();
    for (const item of this.food.values()) item.root.traverse(m => {
      if (m instanceof T.Mesh && m.material instanceof T.ShaderMaterial) m.material.dispose();
    });
    this.finishes.shadow.map?.dispose();
    for (const mat of Object.values(this.finishes)) mat.dispose();
  }

  private hut(p: Craft, {built}: ShopView) {
    p.id='roof';
    const trim = fabric[built.roof!], high=built.stage!==undefined;
    for (const x of [-1.77,1.77]) {
      p.drum([x,1.39,.11],.102,2.84,honey);
      for (let j=0;j<3;j++) p.drum([x,1.91+j*.061,.11],.126,.064,ivory,'rope');
      for (let i=0;i<8;i++) p.plank([x,.19+.333*i,-.77],1.61,.343,.105,honey,[PI/2,0,PI/2]);
    }
    for (let i=0;i<8;i++) p.plank([0,.19+.335*i,-1.52],3.72,.345,.138,honey,[PI/2,0,0]);
    p.plank([0,2.724,.23],3.78,.24,.26,honey);
    p.canopy([0,2.732,-.56],2.36,1.77,.89,0xffbf5c,true);
    p.canopy([0,3.162,-.56],1.77,1.39,.64,0xffca76,true);
    if (high) {
      p.drum([0,3.735,-.56],.828,.684,honey,'wood',undefined,32);
      for (let i=-3;i<=3;i++) {
        const a=i*.49;
        p.gem([.81*sin(a),3.884,-.56+.81*cos(a)],[.126,.225,.052],0xffad31,'bulb',[0,a,0]);
      }
      p.canopy([0,4.103,-.56],1.23,1.09,.51,0xffbb56,true);
      p.gem([0,4.622,-.56],[.138,.125,.138],brass);
    } else for (const side of [-1,1]) p.drum([0,3.78,-.56],.085,.71,honey,'wood',[0,0,side*.74]);
    p.id = built.umbrella !== undefined ? 'umbrella' : 'roof';
    for (let i=-5;i<=5;i++) {
      const color = (i & 1) ? fabric[built.umbrella ?? built.roof!] : ivory;
      p.add(turnCeramic([[0,-.242],[.52,-.224],[.87,-.196],[1,-.142],[1,.136],[.845,.18],[0,.19]],20)
        .scale(.165,1,.238),[i*.274,2.645,1.093],color,'weave',[-.445,0,0]);
    }
    p.id='roof';
    p.drum([0,3.212,1.02],.49,.153,trim,'clay',[PI/2,0,0],32);
    p.drum([0,3.212,1.092],.445,.122,high ? bark : ivory,'wood',[PI/2,0,0],32);
    p.emblem([0,3.172,1.16],1.60,high ? ivory : mint);
    for(const s of [-1,1]) {
      for(let i=-1; i<=1; i++) p.gem([s*(.58+i*.085),3.015+i*.065,1.116],[.095,.248,.052],i===0?0x5d9c26:0x89c731,'clay',[.5,0,-s*(.843+i*.309)]);
      p.bloom([s*.506,2.986,1.195],1.47,ivory);
    }
  }

  private festoon(p: Craft, hut: boolean, color: number, party: boolean) {
    p.id='lights';
    const x = hut ? 1.77 : 1.57, z = hut ? .263 : -.89, h = hut ? 2.704 : 2.633;
    if (!hut) for(const s of [-1,1]) {
      p.drum([s*x,h/2,z],.039,h+.075,honey);
      p.gem([s*x,h+.046,z],[.061,.071,.061],brass);
    }
    const points: Point[] = Array.from({ length: 13 },(_,i) => {
      const f = (i-6)/6;
      return [f*x,h-.16*(1-f*f),z];
    });
    p.cord(points,.014,bark);
    points.slice(1,-1).forEach(([x,y,z],i)=>{
      p.drum([x,y-.035,z],.024,.073,bark,'clay');
      p.lamp([x,y-.109,z],.064, party?bulbs[i%3]:color);
    });
  }

  private shelf(p: Craft, tint: number) {
    p.id = 'shelf';
    for (const s of [-1,1]) p.drum([s*1.39,1.012,-1.15],.065,2.068,tint);
    for (let j=0;j<2;j++) {
      p.plank([0,1.15+j*.51,-1.11],2.93,.38,.076,tint);
      for (let i=-3;i<=3;i++) {
        if (!i) continue;
        const color=[0xfb734e,mint,brass][(i+j+3)%3], x=.379*i, y=1.187+j*.51;
        p.add(turnCeramic([[0,0],[.079,0],[.09,.022],[.094,.193],[.084,.24],[.042,.294],[.044,.36],[0,.36]],12),[x,y,-1.06],color);
        p.drum([x,y+.36,-1.06],.049,.043,brass,'clay');
        p.drum([x,y+.123,-1.06],.097,.087,ivory,'clay');
      }
    }
  }

  private showcase(p: Craft, close: boolean, dish: SkuId, dishes: SkuId[], z:number, trim:number, rank:number) {
    p.id = 'case';
    const x = close ? 0 : 1.022, w = close ? .909 : .487;
    const y = 1.052;
    p.plank([x,y+.044,z],2*w+.05,close ? .88 : .745,.086,trim);
    if (close) {
      const plate=rank>=4?brass:ivory;
      p.add(turnCeramic([[0,0],[.28,0],[.275,.04],[.092,.063],[.091,.124],[.424,.16],[.448,.208],[0,.208]],28),[x,y+.086,z],plate);
      if (rank>=2) for (let i=0;i<24;i++) {
        const a=2*PI*i/24;
        p.gem([x+.427*cos(a),y+.272,z+.427*sin(a)],[.064,.039,.064],plate);
      }
      if (rank===5) for (const side of [-1,1]) {
        p.bloom([x+side*.565,y+.17,z+.163],1.044);
        p.bloom([x+side*.713,y+.149,z+.117],.841,0xff7d48);
      }
      this.serve(dish,[x,y+.298,z],dish==='berry_cake'?1.786:1.22);
    } else {
      for (const s of [-1,1]) {
        const edge=x+s*w;
        p.cord([[edge,y+.091,z+.327],[edge,y+.683,z+.327],[edge,y+.82,z+.285],
          [edge,y+.934,z+.17],[edge,y+.985,z],[edge,y+.985,z-.29],[edge,y+.091,z-.29]],.027,brass,'clay',28);
      }
      p.plank([x,y+.989,z-.116],2*w+.06,.395,.034,trim);
      const window = turnCeramic([[0,0],[.92,0],[1,.048],[1,.73],[.988,.819],[.914,.915],[.728,.968],[0,.968]],32);
      const pos = window.attributes.position;
      const flat = (n:number)=>Math.sign(n)*Math.pow(Math.abs(n),.225);
      for(let i=0;i<pos.count;i++) pos.setXYZ(i,flat(pos.getX(i))*w,pos.getY(i),flat(pos.getZ(i))*.321);
      window.computeVertexNormals();
      p.add(window,[x,y+.02,z],0xbdffff,'glass');
      const choices = dishes.length ? dishes : ['berry_cake','caramel_pudding'] as SkuId[];
      p.plank([x,y+.491,z],2*w,.648,.04,ivory);
      choices.slice(0,3).forEach((id,i)=>{
        this.serve(id,[x+(i>0 && choices.length>2 ? (i===1?-.203:.203):0),y+(i===0?.52:.088),z+.044],.89);
      });
    }
  }

  private souvenirs(p: Craft, view: ShopView, half:number, z:number) {
    p.id='planter';
    const trim=view.built.planter, list=view.gifts.filter(id=>view.focus!=='guest'||id!==view.guest).sort((a,b)=>Number(b==='red_panda')-Number(a==='red_panda'));
    if (trim!==undefined) this.planter(p,[-half+.176,1.057,z],fabric[trim],.77);
    if (!list.length) return;
    for(let i=0;i<list.length;i++) {
      const id=list[i], left=i<3, j=i%3;
      const x=left?-half-.119:half+.119, y=.93-j*.368;
      p.plank([x,y-.03,z],.567,.425,.065,honey);
      p.id = 'planter';
      const pot=buildGuestKeepsake(id), scale=j===0 ? 1.073 : .70;
      if (id==='red_panda') {
        const pos=pot.attributes.position;
        for (let k=0;k<pos.count;k++) {
          const h=pos.getY(k);
          pos.setY(k,h+Math.max(0,h-.148)*view.growth*.712);
        }
        pot.computeVertexNormals();
      }
      p.add(pot.scale(scale,scale,scale),[x,y+.005,z]);
    }
  }

  private planter(p: Craft, [x,y,z]:Point, tint:number, s:number) {
    p.add(turnCeramic([[0,0],[.111,0],[.14,.032],[.172,.225],[.189,.238],[.187,.279],[0,.279]],16).scale(s,s,s),[x,y,z],tint);
    for (let i=0;i<7;i++) {
      const a=i*PI*2/7;
      p.gem([x+.146*s*sin(a),y+.333*s,z+.146*s*cos(a)],[.085*s,.135*s,.051*s],i%2 ? 0x75c531 : 0x42a75b,'clay',[cos(a),0,-sin(a)]);
    }
    p.bloom([x,y+.445*s,z+.065*s],s*1.35,ivory);
    p.bloom([x+.106*s,y+.35*s,z+.164*s],s*.76,0xff5d3c);
  }

  private menuBoard(p: Craft, trim: number, hut: boolean) {
    p.id='sign';
    const x=hut ? -1.69 : -1.304, z=hut ? .94 : .638;
    for (const s of [-1,1]) p.plank([x,.43,z+s*.17],.976,.453,.061,honey,[0,PI/2,PI/2-s*.36]);
    p.plank([x,.508,z+.214],.429,.565,.075,trim,[.36+PI/2,0,0]);
    p.gem([x,.664,z+.195],[.164,.088,.035],ivory,'clay',[.36,0,0]);
    p.gem([x,.67,z+.223],[.071,.064,.031],0xeb5836);
    p.gem([x+.042,.729,z+.198],[.054,.023,.031],0x3f9544,'clay',[0,0,.53]);
    for (let i=0;i<3;i++) {
      const y=.531-i*.087, f=z+.248+i*.033;
      p.gem([x-.133,y,f],[.024,.024,.024],brass);
      p.gem([x+.032,y,f],[.112-i*.01,.014,.014],ivory);
    }
  }

  private stool(p: Craft, [x,y,z]: Point, trim:number, h:number) {
    p.id='stool';
    for(let i=0;i<3;i++) {
      const a = i*2*PI/3;
      p.drum([x+.171*cos(a),y+h/2,z+.171*sin(a)],.046,h,trim,'wood',[-.22*sin(a),0,.22*cos(a)]);
    }
    p.drum([x,y+h,z],.283,.124,trim,'wood',undefined,24);
    p.shadow([x,y+.029,z],.8,.78);
  }

  private terrace(p: Craft, guests: GuestAnimalId[], pier: boolean, color: number, stool: number) {
    const x = pier ? -1.48 : -.62, z = pier ? 1.97 : 1.61;
    p.id='seats';
    p.shadow([x,.031,z],2.31,1.34);
    p.drum([x,.39,z],.116,.78,bark);
    p.drum([x,.693,z],.585,.138,honey,'wood',undefined,32);
    p.drum([x,.766,z],.59,.042,color,'weave',undefined,32);
    this.planter(p,[x,.787,z],ivory,.49);
    for(const side of [-1,1]) {
      const dx=x+side*.821;
      this.stool(p,[dx,0,z-.121],stool,.354);
      p.id = 'seats';
      p.drum([x+side*.315,.821,z+.071],.076,.067,ivory,'clay');
      p.gem([x+side*.315,.919,z+.071],[.083,.097,.083],side<0?0xff5b48:brass);
      const visitor=guests.shift();
      if (visitor) this.seat(visitor,'seated',[dx,.258,z-.135],-side*.895-.18,1.17);
    }
  }

  private stage(p: Craft, guests: GuestAnimalId[], trim: number) {
    p.id='stage';
    p.drum([1.413,.113,1.65],1.103,.236,honey,'wood',undefined,40);
    p.drum([1.413,.125,1.65],1.11,.073,trim,'clay',undefined,40);
    for(let i=-4;i<=4;i++) p.lamp([1.413+1.11*sin(.37*i),.136,1.65+1.11*cos(.37*i)],.039,bulbs[0]);
    p.drum([.788,.626,2.12],.017,.785,0x482d24,'clay');
    p.drum([.788,.263,2.12],.112,.052,0x482d24,'clay');
    p.gem([.818,1.042,2.12],[.117,.054,.062],0x555069,'clay');
    p.gem([.895,1.042,2.12],[.081,.081,.081],0xdcd4ca);
    p.shadow([1.4,.238,1.72],1.1,.79);
    const artist = guests.includes('fox') ? 'fox' : 'bunny';
    if (guests.includes(artist)) guests.splice(guests.indexOf(artist),1);
    this.seat(artist,'musician',[1.427,.235,1.73],-.453,1.42);
    if (!this.ukulele.children.length) this.makeUkulele();
    this.rigs.get(artist)!.root.add(this.ukulele);
  }

  private makeUkulele() {
    const p = new Craft();
    p.id='stage';
    for (const [x,r] of [[-.143,.177],[.04,.136]]) {
      p.drum([x,0,0],r,.101,bark,'wood',[PI/2,0,0],22);
      p.drum([x,0,.047],r-.006,.021,honey,'wood',[PI/2,0,0],22);
    }
    p.drum([-.056,0,.061],.072,.015,ivory,'clay',[PI/2,0,0],20);
    p.drum([-.056,0,.07],.058,.014,0x52261a,'clay',[PI/2,0,0],20);
    p.plank([.237,0,.048],.386,.079,.053,bark,[PI/2,0,0]);
    p.plank([.463,0,.055],.148,.116,.056,honey,[PI/2,0,0]);
    p.plank([-.185,0,.072],.043,.126,.033,bark,[PI/2,0,0]);
    for (const s of [-1,1]) {
      for (let j=0;j<2;j++) {
        p.gem([.439+j*.054,.065*s,.055],[.019,.021,.018],ivory);
        const y=s*(.009+.015*j);
        p.cord([[-.187,y,.092],[.45,y,.088]],.004,ivory,'clay',3);
      }
    }
    p.finish(this.ukulele,this.finishes);
    this.ukulele.scale.setScalar(1/1.42);
  }

  private vinyl(p: Craft, stage: boolean, trim: number) {
    p.id='vinyl';
    const x = stage ? 2.109 : 1.79, z = stage ? 1.46 : .553, y = stage ? .238 : 0;
    p.shadow([x,y+.025,z],1.08,.81);
    for(let i=0;i<3;i++) p.plank([x,y+.098+i*.189,z],.612,.52,.192,i===2?trim:bark);
    p.emblem([x,y+.245,z+.269],.758,mint);
    p.drum([x,y+.592,z+.021],.232,.046,0x2f2732,'clay',undefined,26);
    p.drum([x,y+.617,z+.021],.076,.022,brass,'clay');
    p.cord([[x+.235,y+.57,z-.19],[x+.224,y+.867,z-.181],[x+.157,y+.927,z-.204]],.041,brass,'clay');
    p.add(turnCeramic([[0,0],[.031,0],[.064,.131],[.154,.265],[.294,.348],[.311,.376],[.291,.384],
      [.142,.283],[.057,.15],[.019,.067],[0,.06]],22),[x+.154,y+.91,z-.201],brass,'clay',[1.06,-.71,.39]);
  }

  private garden(p: Craft, color: number) {
    p.id='garden';
    for (let i=0;i<4;i++) {
      const x=-2.25+.178*i, z=.184+i*.32;
      this.planter(p,[x,.002,z],i%2?color:ivory,1.55-i*.154);
      p.shadow([x,.021,z],.63,.64);
    }
  }

  private deck(p: Craft, view: ShopView) {
    p.id='pier';
    const color=timbers[view.built.pier!];
    const cx=0, cz=.82;
    p.drum([cx,-.189,cz],3.211,.247,color,'wood',undefined,64);
    for (let i=-10;i<=10;i++) {
      const z=i*.296, w=2*Math.sqrt(3.207**2-z*z);
      p.plank([cx,-.088,z+cz],w,.301,.152,color);
    }
    for (let i=0;i<3;i++) p.plank([-2.53-i*.143,-.132-i*.171,2.22+i*.174],1.219,.43,.165,color,[0,-.842,0]);
    let prev: Point | null=null;
    for(let i=-8;i<=8;i++) {
      const a=i*PI/8, x=cx+3.032*sin(a), z=cz+3.032*cos(a);
      const top:Point=[x,.426,z];

      if (prev && i!==-2 && i!==-1 && i!==0) p.cord([prev,[(prev[0]+x)/2,.287,(prev[2]+z)/2],top],.03,ivory);
      prev=top;
      if (i===8) break; // close the last rope, sharing the first post
      p.drum([x,-.48,z],.099,1.96,bark);
      p.drum([x,.424,z],.121,.139,color);
      const lamp = view.built.lantern;
      if (lamp!==undefined) {
        p.id='lantern';
        p.drum([x,.54,z],.136,.085,brass,'clay');
        p.lamp([x,.685,z],.131,bulbs[lamp]);
        p.drum([x,.814,z],.115,.043,brass,'clay');
        p.id='pier';
      }
    }
  }

  update(_dt: number, clock: number, night:number) {
    const view=this.state;
    if (!view) return;
    const intro=view.focus==='intro';
    const t=intro?view.intro:clock;
    const unfurl=intro?smooth(t,2.2,3.57):1;
    this.banner.visible=unfurl>.004;
    this.banner.scale.y=Math.max(.008,unfurl+.071*sin(PI*unfurl));
    this.banner.rotation.x=-.37*(1-unfurl)-.059*Math.abs(sin(t*1.4));
    this.lantern.position.set(0,2.327,view.tier>=4 ? 1.774 : .85);
    this.lantern.intensity=(view.focus==='menu'?.17:0)+night*(view.tier>=4?2.98:1.738);
    this.finishes.glow.opacity=(.038+night*.413)*(.92+.08*sin(t*3.11));
    this.finishes.bulb.color.setScalar(.881+night*1.19);
    this.finishes.wood.emissive.setHex(0x95400a).multiplyScalar(night*.235);
    this.finishes.weave.emissive.setHex(0xd17827).multiplyScalar(night*.129);
    for (const {liquidUniforms} of this.food.values()) if (liquidUniforms) liquidUniforms.uTime.value=t;
    for (const actor of this.actors) this.animate(actor,t,intro,view.party);
  }

  private animate({rig:r, role, base, angle}: Actor,t:number,intro:boolean,party:boolean) {
    const owner=role==='owner', walk=role==='arrival', singing=role==='musician', sit=role==='seated';
    const beat=sin(t*(party||singing?6.2:2.86)+angle*3);
    const wave=owner && intro ? smooth(t,6.18,6.87) : party && !singing ? .78 : 0;
    const step=walk ? smooth(t,4,7.02) : 1;
    const stride=sin(PI*step*10);
    const jump=singing || party && !sit ? Math.abs(beat)*.071 : 0;
    r.root.visible=(!walk || t>3.85) && !!(r.mesh.material as T.MeshStandardMaterial).map?.image;
    r.root.position.set(base[0]+1.59*(1-step),base[1]+jump+ .041*Math.abs(stride),base[2]+2.28*(1-step));
    r.root.rotation.y=angle+beat*.026;
    r.rotWorld('Spine',.02*beat,beat*.038,beat*(singing?.098:.046));
    const look=owner && intro?smooth(t,4.2,6.1):0;
    r.rotWorld('Head',-.104+.044*beat+(owner && intro ? .29*(1-look):0),
      .056*sin(t*1.41)+look*.37,.053*beat);
    r.rotWorld('Tail',.075, .26*sin(t*5.59),0);
    if (singing) {
      this.ukulele.position.set(-.047,.337+.013*beat,.202);
      this.ukulele.rotation.set(-.15,.03,.288+.049*beat);
    }
    for(const s of [-1,1]) {
      const suffix=s>0?'_L':'_R';
      const lift = s>0 ? wave : 0;
      r.rotWorld('Ear'+suffix, .073*beat,0,s*.056*beat);
      r.rotWorld('Leg'+suffix,sit?-.971:s*stride*.514,0,0);
      if (singing) {
        r.rotWorld('UpperArm'+suffix,s>0 ? -1.217 : -.911+.19*sin(t*12.4),-s*.726,s*.018);
        r.rotWorld('ForeArm'+suffix,-.24,-s*.291,0);
      } else {
        const forward=owner ? -.712 : sit||role==='visitor' ? -.955 : .046;
        r.rotWorld('UpperArm'+suffix, forward*(1-lift)+s*stride*.346,-s*(owner ? .716 : .387),
          s*(.049+(owner ? .023 : .114)*beat+lift*(1.168+.184*sin(t*11))));
        r.rotWorld('ForeArm'+suffix,-.185,0,s*lift*(.386+.131*sin(t*10-.36)));
      }
    }
  }
}
