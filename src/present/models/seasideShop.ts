import * as T from 'three';
import type { ShopView, Facility } from '../../core/shop';
import type { SkuId } from '../../core/skus';
import { OPENING } from '../../core/opening';
import type { SkuMeshInstance, SkuModelFactory } from './skus3d';
import { createRiggedAnimal, type RiggedAnimalInstance, type GuestAnimalId, type AnimalModelId } from './animalActors3d';
import { buildGuestKeepsake } from './guestKeepsakes';
import { Craft, type Point, brass, bulbs, fabric, ivory, mint, shopFinishes, timbers } from './shopCraft';
import { beachY } from './shopCoast';
import { turnCeramic } from './acnhSculpt';

const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep;
const honey = timbers[0], bark = timbers[1];
// Measured from the counter centre toward the back wall. The rear edge is
// .461 away and the animated apron/paws reach another .38 from the feet.
const ownerInset = .89;
const shelfInset = ownerInset + .90; // leave room for the hat, including its sway
type Hit = Facility | GuestAnimalId;
type Role = 'owner' | 'arrival' | 'visitor' | 'musician' | 'seated';
interface Actor { rig: RiggedAnimalInstance; role: Role; base: Point; angle: number }
interface Shot { x:number; y:number; z:number; width:number }

// Shared by the visible posts and the four front lanterns mirrored in the sea.
export function pierPost(i: number): Point {
  const angle = i * PI / 8;
  return [3.032 * sin(angle), .685, .82 + 3.032 * cos(angle)];
}

/** All dimensions relative to the counter. Z increases towards the surf.
 * Refit only on a layout change. A visitor's walk, waves, lamps and music
 * animate in place, independent of the camera and save state. */
export class SeasideShop {
  readonly root = new T.Group();
  readonly bottleAnchor = new T.Group();
  private readonly room = new T.Group();
  private readonly banner = new T.Group();
  private readonly tray = new T.Group();
  private readonly trayShadow = new T.Group();
  private readonly pawShadow = new T.Group();
  private readonly ground = new T.Vector3();
  private berry?: T.Object3D;
  private berryRest?: T.Vector3;
  private readonly berryStart = new T.Vector3();
  private readonly ukulele = new T.Group();
  private readonly lantern = new T.PointLight(0xffaf55, 0, 5, 1.5);
  private readonly finishes = shopFinishes();
  private readonly rigs = new Map<AnimalModelId, RiggedAnimalInstance>();
  private readonly food = new Map<SkuId, SkuMeshInstance>();
  private readonly actors: Actor[] = [];
  private state?: ShopView;

  constructor(private factory: SkuModelFactory) {
    this.root.add(this.room, this.banner, this.bottleAnchor, this.lantern, this.tray, this.trayShadow, this.pawShadow);
    for(const [group,size] of [[this.trayShadow,1.04],[this.pawShadow,.814]] as const) {
      const contact=new Craft();
      contact.shadow([0,0,0],size,size*.796);
      contact.finish(group,this.finishes);
    }
    const flag = new Craft();
    flag.id = 'sign';
    flag.plank([0,-.323,.023],1.086,.5,.071,bark,[PI/2,0,0]);
    flag.plank([0,-.322,.063],1.017,.449,.039,ivory,[PI/2,0,0]);
    flag.emblem([0,-.373,.092],1.126,mint);
    for (const x of [-.41,.41]) {
      flag.cord([[x,-.164,-.01],[x-.017,.004,-.023],[x,.026,.057],[x,-.079,.113],[x,-.156,.087]],.019,ivory);
      flag.drum([x,-.15,.094],.043,.025,brass,'clay',[PI/2,0,0]);
      flag.gem([x,-.15,.111],[.022,.026,.026],ivory,'rope');
      flag.bloom([x*.928,-.356,.105],.594,0xff9472);
      flag.gem([x*.818,-.408,.101],[.036,.017,.014],0x45a87d,'clay',[0,0,-x]);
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
      shelf:[.91,1.81,z-shelfInset+.13,2.8], case:[1,1.5,z,2.35], counter:[0,1,.25,4.3],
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
    const half = hut ? 1.86 : bar || built.case !== undefined ? 1.64 : 1.45;
    this.banner.position.set(0,1.047,z+.477);
    this.banner.rotation.set(-.047,0,0);
    this.banner.scale.setScalar(1);
    this.banner.visible=true;
    this.tray.visible=this.trayShadow.visible=this.pawShadow.visible=intro;
    if (intro && !this.tray.children.length) this.prepareCake();
    for (const x of [-.41,.41]) {
      p.drum([x,1.029,z+.451],.028,.118,bark,'wood',[PI/2,0,0]);
      p.gem([x,1.032,z+.516],[.039,.041,.033],brass);
    }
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

    if (!bar && !menu && !visit) this.firstDay(p,intro);
    if (!bar) this.bottleAnchor.position.y=1.091;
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
    if (!menu && built.lights !== undefined) this.festoon(p,hut,bulbs[built.lights], party);
    if (built.shelf !== undefined && !menu && !visit) this.shelf(p,timbers[built.shelf],z-shelfInset);
    if (!intro && !visit) {
      if (menu || built.case !== undefined) {
        this.showcase(p,menu,dish,dishes,z,fabric[built.case ?? 0],view.rank);
      } else {
        p.shadow([.91,1.056,z],.75,.61);
        this.serve(dishes[0] ?? 'berry_cake',[.91,1.056,z],1.55);
      }
    }
    if (!intro && !visit && !menu) p.shadow([-.9,bar ? 1.057 : 1.088,z+.08],.464,.395);
    if (visit) {
      p.id = 'case';
      p.add(buildGuestKeepsake(guest).scale(1.58,1.58,1.58),[.149,1.054,z+.2]);
      p.shadow([.149,1.057,z+.2],.52,.422);
      this.seat(guest,'visitor',[.699,.013,z+.907],-1.661,1.862);
    }
    if (intro) this.seat('cat','arrival',[.78,.002,1.36],-2.24,1.471);
    // The opening has its own choreographed footwork. In the lobby keep the
    // feet on the step, with the shoulders between the parasol and the case.
    const ownerZ = intro ? -.88 : z-ownerInset;
    const ownerX = intro ? 0 : visit ? -.10 : .16;
    const stepY = intro ? .326 : .352, legHeight = intro ? .282 : .308;
    if (!menu) this.seat('shiba','owner',[ownerX,intro ? .43 : stepY+.092,ownerZ],visit ? .311 : -.13,1.966);
    p.plank([0,stepY,ownerZ],1.812,.9,.183,tint);
    for (const s of [-1,1]) p.plank([s*.68,legHeight/2-.009,ownerZ],legHeight,.528,.18,tint,[0,0,PI/2]);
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
    for (const {rig} of this.actors) {
      rig.root.removeFromParent();
      rig.resetPose();
    }
    this.actors.length = 0;
    for (const entry of this.food.values()) entry.root.removeFromParent();
    for (const child of this.room.children) (child as T.Mesh).geometry.dispose();
    this.room.clear();
  }

  dispose() {
    this.clearRoom();
    for (const group of [this.banner, this.ukulele, this.tray, this.trayShadow, this.pawShadow]) {
      for (const child of group.children) if (child instanceof T.Mesh) child.geometry.dispose();
    }
    for (const rig of this.rigs.values()) rig.skeleton.dispose();
    for (const item of this.food.values()) item.root.traverse(m => {
      if (m instanceof T.Mesh && m.material instanceof T.ShaderMaterial) m.material.dispose();
    });
    this.finishes.shadow.map?.dispose();
    for (const mat of Object.values(this.finishes)) mat.dispose();
  }


  private firstDay(p:Craft, intro:boolean) {
    p.id='counter';
    p.runner(-.982,0);
    // Round pegs fasten each splayed leg and linen lashings bind the feet.
    for (const s of [-1,1]) {
      const x=s*1.30;
      p.plank([s*1.023,.56,.298],.76,.085,.12,honey,[0,0,-s*.78]);
      for (let i=0;i<3;i++) p.drum([x+s*(.02-i*.006),.123+i*.038,.301],.147,.045,ivory,'rope',[0,0,PI/2*.12*s]);
      p.shadow([x,.008,.305],.45,.48);
      p.shadow([x,.008,-.295],.39,.39);
      p.drum([s*1.207,.71,.415],.042,.038,brass,'clay',[PI/2,0,0]);
    }
    if (!intro) return;
    // A pot of baking tools, and the berries saved for our first customer.
    const x=-1.093, y=1.09;
    p.shadow([x,y+.008,-.046],.538,.53);
    p.add(turnCeramic([[0,0],[.134,0],[.157,.024],[.171,.237],[.184,.254],[.185,.293],[.166,.297],
      [.148,.275],[.135,.047],[0,.035]],24),[x,y,-.056],0x169884);
    p.add(turnCeramic([[.162,.246],[.188,.25],[.189,.272],[.163,.276],[.162,.246]],26),[x,y,-.056],ivory);
    p.bloom([x,y+.153,.104],.824);
    p.drum([x+.074,y+.294,-.066],.028,.473,honey,'wood',[0,0,-.093]);
    p.gem([x+.105,y+.546,-.066],[.079,.12,.037],honey,'wood',[0,0,-.093]);
    p.drum([x-.104,y+.246,-.048],.037,.373,bark,'wood',[0,0,.394]);
    for(let i=0;i<4;i++) {
      const a=PI*i/4, dx=.083*cos(a), dz=.083*sin(a);
      p.cord([[x-.166,y+.397,-.048],[x-.226+dx,y+.536,-.048+dz],[x-.262,y+.674,-.048],
        [x-.226-dx,y+.536,-.048-dz],[x-.166,y+.397,-.048]],.009,ivory,'clay',16);
    }
    p.shadow([1.192,1.063,-.039],.707,.575);
    p.add(turnCeramic([[0,0],[.162,0],[.224,.05],[.246,.125],[.236,.149],[.204,.138],[.17,.043],[0,.04]],24),
      [1.192,1.062,-.039],mint);
    p.drum([1.192,1.189,-.039],.247,.019,ivory,'clay',undefined,24);
    for (let i=0;i<3;i++) {
      const a=i*2*PI/3;
      this.strawberry(p,[1.192+.107*cos(a),1.243,-.039+.107*sin(a)],.1);
    }
    p.bloom([1.274,1.245,.149],.626);
  }

  private strawberry(p:Craft,[x,y,z]:Point,r:number) {
    p.add(turnCeramic([[0,-1.1],[.435,-.93],[.848,-.38],[1,.15],[.935,.49],[.66,.77],[0,.79]],16)
      .scale(r,r,r),[x,y,z],0xff2941);
    for(let i=0;i<5;i++) {
      const a=i*PI*.4;
      p.gem([x+.468*r*sin(a),y+.728*r,z+.468*r*cos(a)],[.27*r,.14*r,.594*r],0x70af37,'clay',[0,a,0],8);
    }
    for(let i=-1;i<=1;i++) p.gem([x+i*r*.55,y+.1*r,z+r*(i?.827:.997)],[.009,.014,.009],0xffda62);
  }

  private prepareCake() {
    const p = new Craft();
    p.id='case';
    p.add(turnCeramic([[0,0],[.247,0],[.281,.031],[.406,.056],[.435,.087],[.428,.105],[.379,.098],[.327,.074],[0,.074]],40),[0,0,0],ivory);
    p.drum([0,.082,0],.436,.019,brass,'clay',undefined,40);
    for(let i=0;i<28;i++) {
      const a=2*PI*i/28;
      p.gem([.401*cos(a),.092,.401*sin(a)],[.048,.023,.048],ivory);
    }
    this.strawberry(p,[-.278,.187,.053],.077);
    this.strawberry(p,[-.217,.178,.176],.062);
    p.bloom([.24,.107,.186],.67,0xff8880,[.34,0,0]);
    p.bloom([.308,.105,.088],.603,ivory,[.4,0,0]);
    // Fluted vanilla kisses piped over the edge of the slice.
    for (let i=-2;i<=2;i++) {
      const a=i*.486;
      const kiss=turnCeramic([[0,-.019],[.043,-.014],[.051,.016],[.048,.04],[.027,.056],[0,.078]],24);
      const pos=kiss.attributes.position;
      for(let j=0;j<pos.count;j++) {
        const x=pos.getX(j), y=pos.getY(j), z=pos.getZ(j);
        const f=.93+.093*sin(6*Math.atan2(x,z)+y*33);
        pos.setXYZ(j,x*f+.016*(y/.078)**3,y,z*f);
      }
      kiss.computeVertexNormals();
      p.add(kiss,[.149*sin(a),.493,.098*cos(a)],ivory);
    }
    p.finish(this.tray,this.finishes);
    const cake = this.factory.create('berry_cake');
    cake.root.remove(cake.contact);
    cake.root.scale.setScalar(1.73);
    cake.root.position.y=.094;
    cake.root.rotation.y=-.216;
    this.tray.add(cake.root);
    // The plate stays on the counter. Convert the garnish's starting point in
    // the fruit bowl once into the scaled, rotated cake model's coordinates.
    this.placeTray(0);
    this.tray.scale.setScalar(.86);
    this.berry=cake.root.children[0]?.children.find(m=>m.position.y>.2);
    if(this.berry?.parent) {
      this.berryRest=this.berry.position.clone();
      this.root.localToWorld(this.berryStart.set(1.192,1.313,-.039));
      this.berry.parent.worldToLocal(this.berryStart);
    }
  }

  private hut(p: Craft, {built}: ShopView) {
    p.id='roof';
    const trim = fabric[built.roof!], high=built.stage!==undefined;
    for (const x of [-1.77,1.77]) {
      p.drum([x,1.39,.11],.102,2.84,honey);
      for (let j=0;j<3;j++) p.drum([x,1.91+j*.061,.11],.126,.064,ivory,'rope');
      for (let i=0;i<8;i++) p.plank([x,.19+.333*i,-.89],1.85,.343,.105,honey,[PI/2,0,PI/2]);
    }
    for (let i=0;i<8;i++) p.plank([0,.19+.335*i,-1.76],3.72,.345,.138,honey,[PI/2,0,0]);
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
    const x = hut ? 1.77 : 1.57, z = hut ? .263 : -1.45, h = hut ? 2.704 : 2.633;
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

  private shelf(p: Craft, tint: number, z: number) {
    p.id = 'shelf';
    for (const s of [-1,1]) p.drum([s*1.39,1.012,z-.04],.065,2.068,tint);
    for (let j=0;j<2;j++) {
      p.plank([0,1.15+j*.51,z],2.93,.38,.076,tint);
      for (let i=-3;i<=3;i++) {
        if (!i) continue;
        const color=[0xfb734e,mint,brass][(i+j+3)%3], x=.379*i, y=1.187+j*.51;
        p.add(turnCeramic([[0,0],[.079,0],[.09,.022],[.094,.193],[.084,.24],[.042,.294],[.044,.36],[0,.36]],12),[x,y,z+.05],color);
        p.drum([x,y+.36,z+.05],.049,.043,brass,'clay');
        p.drum([x,y+.123,z+.05],.097,.087,ivory,'clay');
      }
    }
  }

  private showcase(p: Craft, close: boolean, dish: SkuId, dishes: SkuId[], z:number, trim:number, rank:number) {
    p.id = 'case';
    // Keep the left post clear of the owner's waving paw in the lobby view.
    const x = close ? 0 : 1.10, w = close ? .909 : .487;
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
      const [x, lampY, z] = pierPost(i);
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
        p.lamp([x,lampY,z],.131,bulbs[lamp]);
        p.drum([x,.814,z],.115,.043,brass,'clay');
        p.id='pier';
      }
    }
  }


  private placeTray(slide:number) {
    this.tray.position.set(.49+.03*slide,1.055,.036+.023*slide);
    this.tray.rotation.y=-.45*(1-slide);
    this.trayShadow.position.set(this.tray.position.x,1.056,this.tray.position.z);
    this.trayShadow.scale.setScalar(.86);
  }

  private openingProps(t:number) {
    // A gust rocks the hung sign about the line through the two brass pegs.
    const gust = smooth(t,2.18,2.74)-smooth(t,3.41,4.15);
    const release=Math.max(0,t-4.15);
    const swing=Math.exp(-release*3.5)*sin(release*13);
    this.banner.rotation.x=-.078-.28*gust-.069*swing;

    this.placeTray(smooth(t,10.27,10.68));

    if(this.berry && this.berryRest) {
      const flight=T.MathUtils.clamp((t-9.47)/.8,0,1), hit=Math.max(0,t-10.27);
      this.berry.position.lerpVectors(this.berryStart,this.berryRest,flight);
      this.berry.position.y+=1.36*flight*(1-flight)+.023*Math.abs(sin(hit*20))*Math.exp(-hit*9);
      this.berry.rotation.z=-.24+2*PI*flight;
    }
  }

  private perform({rig:r, base}:Actor,t:number) {
    const arc=(start:number,end:number)=>{
      const u=T.MathUtils.clamp((t-start)/(end-start),0,1);
      return 4*u*(1-u);
    };
    const window=(a:number,b:number,c:number,d:number)=>smooth(t,a,b)-smooth(t,c,d);
    const beat=sin(t*3.92);
    if (r.id==='cat') {
      const u=T.MathUtils.clamp((t-OPENING.arrival)/2.4,0,1);
      const walk=u*(1+.27*u*(1-u)), stride=sin(walk*PI*12), steps=Math.abs(stride);
      const order=window(7.455,7.803,8.31,8.747), hop=arc(7.586,8.091);
      const dip=arc(7.34,7.585)+arc(8.09,8.31);
      const eager=window(9.181,10.1,11.6,12.729), delight=arc(10.64,11.039);
      const turn=smooth(t,11.38,12.64);
      r.root.visible=t>=OPENING.arrival && !!(r.mesh.material as T.MeshStandardMaterial).map?.image;
      // Pass the outer edge of the stand before rounding its corner. The
      // quarter ellipse leaves room for both the guest's head and swinging paws.
      const corner=Math.max(0,(walk-.535)/.465)*PI/2;
      const x=base[0]+1.36*cos(corner);
      const z=base[2]-.76+.76*sin(corner)-2.2*Math.max(0,1-walk/.535);
      this.ground.set(x,0,z);
      this.root.localToWorld(this.ground);
      this.ground.y=beachY(this.ground.x,this.ground.z);
      this.root.worldToLocal(this.ground);
      r.root.position.set(x,this.ground.y+.002+.043*steps+.266*hop+.104*delight,z);
      r.root.rotation.y=-1.48*smooth(walk,.49,.85)-.77*smooth(walk,.83,1)+.74*order+.36*eager+1.681*turn+.059*stride;
      this.pawShadow.visible=r.root.visible;
      this.pawShadow.position.set(x,this.ground.y+.022,z);
      this.pawShadow.scale.setScalar(1-.176*steps-.242*hop);
      r.rotWorld('Pelvis',.046*steps,.106*stride,.062*stride);
      r.rotWorld('Spine',.061*steps-.107*order+.096*dip+.127*eager,.039*beat,-.119*order+.033*beat);
      r.rotWorld('Head',-.16-.081*order-.19*eager+.049*beat,-.074*order+.18*turn,-.117*stride+.157*eager);
      r.rotWorld('Tail',.196*order,.491*sin(t*6.39),.063*beat);
      for(const s of [-1,1]) {
        const suffix=s>0?'_L':'_R', lift=s>0 ? order+.58*turn : .33*order;
        r.rotWorld('Ear'+suffix,.104*stride-.174*order,0,s*(.105*beat+.193*hop));
        r.rotWorld('Leg'+suffix,s*stride*.667-.239*hop,0,s*.154*hop);
        r.rotWorld('UpperArm'+suffix,-.043+s*stride*.513-.893*eager,-s*(.293+.22*eager),s*(.042+lift*(1.4+.146*sin(16*t))+.137*delight));
        r.rotWorld('ForeArm'+suffix,-.128,0,s*lift*(.353+.21*sin(16*t-.54)));
      }
      return;
    }

    const pull=arc(2.36,3.16), tug=arc(3.36,4.178);
    const effort=window(1.9,2.338,4.04,4.382), cheer=window(4.113,4.47,4.853,5.285);
    const greet=window(5.111,6.34,8.426,8.939), reply=arc(8.14,8.769);
    const bend=window(8.409,8.925,9.065,9.676), carry=window(9.05,9.574,10.2,10.573);
    const present=window(10.337,10.729,11.061,11.54), inspect=arc(10.94,11.97);
    const invite=smooth(t,11.585,12.182), hop=arc(4.292,4.753)+.716*arc(10.441,10.903);
    const sidestep=smooth(t,9.113,9.581);
    r.root.visible=!!(r.mesh.material as T.MeshStandardMaterial).map?.image;
    r.root.position.set(base[0]+.05*(tug-pull)-.091*bend+.045*greet-.158*sidestep,
      base[1]+.142*hop+.014*(pull+tug),base[2]+.018*effort-.052*bend);
    r.root.rotation.y=-.13+.362*greet+.713*bend+.469*carry+.301*inspect-.137*invite;
    r.rotWorld('Pelvis',.043*effort+.061*bend,0,.046*(pull-tug));
    r.rotWorld('Spine',.138*effort+.082*bend-.075*carry+.046*inspect,.114*greet,.103*(pull-tug)-.11*invite+.036*beat);
    r.rotWorld('Head',-.123+.247*effort-.129*hop+.223*bend+.131*reply+.169*inspect+.067*beat,
      .395*greet+.233*(tug-pull)+.293*inspect-.173*invite,.125*(tug-pull)+.102*invite+.054*beat);
    r.rotWorld('Tail',.115,.34*sin(t*6.57),0);
    r.rotWorld('TailCurl',0,0,.169*sin(t*8.91));
    for (const s of [-1,1]) {
      const suffix=s>0?'_L':'_R';
      const lift=cheer+.74*present+(s<0 ? invite+.739*reply : .183*invite);
      const raise=s>0 ? tug : pull;
      const wave=sin(t*12);
      r.rotWorld('Ear'+suffix,.098*beat+.138*bend,0,s*(.167*hop-.162*effort+.075*beat));
      r.rotWorld('Leg'+suffix,-.143*hop-.24*bend,0,s*(.142*hop+.053*beat));
      r.offsetPos('UpperArm'+suffix,0,.028*lift+.047*raise,0);
      r.rotWorld('UpperArm'+suffix,(-.794-.248*effort-.286*raise-.381*carry)*(1-lift)-.135*bend,
        -s*(.74+(.34-.422*s)*carry+.256*effort-.485*lift),s*(.05+lift*(1.24+.166*wave)));
      r.rotWorld('ForeArm'+suffix,-.198-.204*raise-.133*carry,0,s*lift*(.454+.174*sin(t*12-.53)));
    }
  }

  update(_dt: number, clock: number, night:number) {
    const view=this.state;
    if (!view) return;
    const intro=view.focus==='intro';
    const t=intro?view.intro:clock;
    if (intro) this.openingProps(t);
    else this.banner.rotation.x=-.047-.048*Math.abs(sin(t*1.4));
    this.lantern.position.set(0,2.327,view.tier>=4 ? 1.774 : .85);
    this.lantern.intensity=(view.focus==='menu'?.17:0)+night*(view.tier>=4?2.98:1.738);
    this.finishes.glow.opacity=(.038+night*.413)*(.92+.08*sin(t*3.11));
    this.finishes.bulb.color.setScalar(.881+night*1.19);
    this.finishes.wood.emissive.setHex(0x95400a).multiplyScalar(night*.235);
    this.finishes.weave.emissive.setHex(0xd17827).multiplyScalar(night*.129);
    for (const {liquidUniforms} of this.food.values()) if (liquidUniforms) liquidUniforms.uTime.value=t;
    for (const actor of this.actors) {
      if (intro) this.perform(actor,t);
      else this.animate(actor,t,view.party);
    }
  }

  private animate({rig:r, role, base, angle}: Actor,t:number,party:boolean) {
    const owner=role==='owner', singing=role==='musician', sit=role==='seated';
    const beat=sin(t*(party||singing?6.2:2.86)+angle*3);
    const wave=party && !singing ? .78 : 0;
    const jump=singing || party && !sit ? Math.abs(beat)*.071 : 0;
    r.root.visible=!!(r.mesh.material as T.MeshStandardMaterial).map?.image;
    r.root.position.set(base[0],base[1]+jump,base[2]);
    r.root.rotation.y=angle+beat*.026;
    r.rotWorld('Spine',.02*beat,beat*.038,beat*(singing?.098:.046));
    r.rotWorld('Head',-.104+.044*beat,.056*sin(t*1.41),.053*beat);
    r.rotWorld('Tail',.075, .26*sin(t*5.59),0);
    if (singing) {
      this.ukulele.position.set(-.047,.337+.013*beat,.202);
      this.ukulele.rotation.set(-.15,.03,.288+.049*beat);
    }
    for(const s of [-1,1]) {
      const suffix=s>0?'_L':'_R';
      const lift = s>0 ? wave : 0;
      r.rotWorld('Ear'+suffix, .073*beat,0,s*.056*beat);
      r.rotWorld('Leg'+suffix,sit ? -.971 : 0,0,0);
      if (singing) {
        r.rotWorld('UpperArm'+suffix,s>0 ? -1.217 : -.911+.19*sin(t*12.4),-s*.726,s*.018);
        r.rotWorld('ForeArm'+suffix,-.24,-s*.291,0);
      } else {
        const forward=owner ? -.712 : sit||role==='visitor' ? -.955 : .046;
        r.rotWorld('UpperArm'+suffix, forward*(1-lift),-s*(owner ? .716 : .387),
          s*(.049+(owner ? .023 : .114)*beat+lift*(1.168+.184*sin(t*11))));
        r.rotWorld('ForeArm'+suffix,-.185,0,s*lift*(.386+.131*sin(t*10-.36)));
      }
    }
  }
}
