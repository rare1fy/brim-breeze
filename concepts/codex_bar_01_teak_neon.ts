import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('This concept requires WebGL2.');
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.debug.onShaderError = (context, program, vertex, fragment) => {
  throw new Error([context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment)].join('\n'));
};
Object.assign(document.body.style, { margin:'0', overflow:'hidden', background:'#203d4b' });
Object.assign(canvas.style,{ display:'block', width:'100vw', height:'100dvh' });
const scene = new THREE.Scene(), coast = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .05, 280);
const seaCamera = new THREE.PerspectiveCamera(36, 1, .1, 390);
const V = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const pi = Math.PI;
const material = (color:THREE.ColorRepresentation, roughness=.42, metalness=0, extra:THREE.MeshPhysicalMaterialParameters={}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...extra });
const cream=material('#fff1d6',.24,0,{clearcoat:.55}), gold=material('#e5b469',.26,.78),
  teal=material('#177978',.62), deep=material('#115359',.45), coral=material('#df655c'),
  wood=material('#b76e44',.5), green=material('#398967'), darkLeaf=material('#206f63'),
  pink=material('#ff9eae',.3,0,{sheen:1,sheenColor:0xffd7dc}), berry=material('#bd244a',.17,0,{clearcoat:.95}),
  crystal=material('#e3ffff',.08,.21,{clearcoat:1,transparent:true,opacity:.29,depthWrite:false}),
  ice=material('#cbfffa',.12,.16,{transparent:true,opacity:.74,clearcoat:1});
const glow=(c:string,k:number)=>material(c,.21,.15,{emissive:c,emissiveIntensity:k});
const aqua=glow('#4bffe0',1.15), neon=glow('#ff6685',1.35), ivory=glow('#ffe2a2',.85);
// Thin clear vessels transmit face-on and pick up the sky at grazing angles.
crystal.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
  float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.4);
  diffuseColor.a = .12 + .60 * edge;
  outgoingLight += edge * vec3(.47,.73,.78);
  #include <opaque_fragment>`);
};
function mesh(p:THREE.Object3D,g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0){
  const o=new THREE.Mesh(g,m); o.position.set(x,y,z); o.castShadow=o.receiveShadow=true;p.add(o);return o;
}
function group(p:THREE.Object3D,x=0,y=0,z=0){const o=new THREE.Group();o.position.set(x,y,z);p.add(o);return o;}
function box(p:THREE.Object3D,m:THREE.Material,w:number,h:number,d:number,x:number,y:number,z:number,r=.05){
  return mesh(p,new RoundedBoxGeometry(w,h,d,2,Math.min(r,h*.48,d*.48,w*.48)),m,x,y,z);
}
const sphere=new THREE.SphereGeometry(1,24,16);
function oval(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,a:number,b:number,c:number){
  const o=mesh(p,sphere,m,x,y,z);o.scale.set(a,b,c);return o;
}
function cyl(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,top:number,bottom:number,h:number,n=36){
  return mesh(p,new THREE.CylinderGeometry(top,bottom,h,n),m,x,y,z);
}
function tube(p:THREE.Object3D,m:THREE.Material,points:number[][],r:number,closed=false){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z)),closed);
  return mesh(p,new THREE.TubeGeometry(curve,Math.max(16,points.length*5),r,8,closed),m);
}
const haloMat=(color:THREE.ColorRepresentation)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:.1,blending:THREE.AdditiveBlending,depthWrite:false});
function luminous(p:THREE.Object3D,m:THREE.MeshPhysicalMaterial,pts:number[][],r:number,closed=false){
  tube(p,m,pts,r,closed);const o=tube(p,haloMat(m.color),pts,r*2.7,closed);o.castShadow=false;
}
function perimeter(p:THREE.Object3D,m:THREE.MeshPhysicalMaterial,w:number,d:number,y:number,z:number,r:number,lit=false){
  const pts:number[][]=[],corner=.14;
  for(let i=0;i<4;i++) for(let j=0;j<=6;j++){
    const a=(i+j/6)*pi/2;
    pts.push([(i===0||i===3?1:-1)*(w/2-corner)+Math.cos(a)*corner,y,z+(i<2?1:-1)*(d/2-corner)+Math.sin(a)*corner]);
  }
  if(lit) luminous(p,m,pts,r,true);else tube(p,m,pts,r,true);
}
let seed=31267;
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
function texture(w:number,h:number,paint:(ctx:CanvasRenderingContext2D)=>void){
  const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d')!);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
}
const finish='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const envScene=new THREE.Scene();
const skyVertex='varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
function sky(p:THREE.Scene,r:number,environment:boolean){
  const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:skyVertex,fragmentShader:`
    varying vec3 dir;
    void main(){vec3 n=normalize(dir);
    vec3 c=mix(vec3(.98,.35,.22),vec3(.70,.22,.36),smoothstep(.00,.12,n.y));
    c=mix(c,vec3(.20,.19,.47),smoothstep(.09,.36,n.y));
    c=mix(c,vec3(.033,.105,.23),smoothstep(.32,.80,n.y));
    c=mix(c,vec3(.035,.34,.37),smoothstep(.0,.26,-n.y));
    c+=vec3(.9,.38,.095)*pow(max(0.,dot(n,normalize(vec3(-.085,.03,-1.)))),35.);
    gl_FragColor=vec4(c,1.);${environment?'':finish}}`});
  const dome=mesh(p,new THREE.SphereGeometry(r,48,32),m);dome.castShadow=dome.receiveShadow=false;dome.renderOrder=-10;
}
sky(envScene,25,true);
for(const [x,y,z,w,h,color,strength] of [
  [-7,3,-5,7,3,0xffad62,3.7],[5,4,0,2,7,0xffd8ce,2.1],[0,6,5,6,1.2,0xffedde,2],
  [4,-2,-4,6,2,0x50ddcd,1.7],[-4,1,5,1.3,5,0xff8a91,1.9]
]){
  const panel=mesh(envScene,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(strength),side:THREE.DoubleSide}),x,y,z);panel.lookAt(0,0,0);
}
const pmrem=new THREE.PMREMGenerator(renderer);
const reflection=pmrem.fromScene(envScene,.025,.1,45);
scene.environment=coast.environment=reflection.texture;pmrem.dispose();
function light(p:THREE.Scene){
  const key=new THREE.DirectionalLight(0xffcc97,2.45);key.position.set(-6,4.7,-4.2);p.add(key);
  p.add(new THREE.HemisphereLight(0xffdfcc,0x557d81,.67));
  const rim=new THREE.DirectionalLight(0x6de4dd,1.05);rim.position.set(4,3,-4);p.add(rim);return key;
}
const sunLight=light(scene);light(coast);sunLight.castShadow=true;sunLight.shadow.mapSize.set(2048,2048);
Object.assign(sunLight.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.1,far:24});
sunLight.shadow.normalBias=.013;sunLight.shadow.bias=-.0002;
const lampLight=new THREE.PointLight(0xff5984,5,5);lampLight.position.set(-2.9,1,-3);scene.add(lampLight);

// The scenic pass has its own optical axis: the actual horizon is outside the
// board lens's 24–62 degree downward field. Both passes use world-space meshes.
sky(coast,285,false);
const oceanGeo=new THREE.PlaneGeometry(260,150,96,64);oceanGeo.rotateX(-pi/2);
const clock={value:0};
const oceanMaterial=new THREE.ShaderMaterial({uniforms:{time:clock},vertexShader:`
 uniform float time; varying vec3 wp;
 void main(){vec3 p=position;p.y+=.12*sin(p.z*.39+time*.7+p.x*.08)+.065*sin(p.x*.57+p.z*.6-time*.43);
 wp=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
 fragmentShader:`uniform float time; varying vec3 wp;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec2 q=wp.xz;float farSea=smoothstep(8.,124.,-q.y);
 vec3 c=mix(vec3(.014,.37,.38),vec3(.145,.19,.36),farSea);
 float swell=noise(q*vec2(.20,1.6)+vec2(0.,time*.31));float sparkle=noise(q*vec2(.68,6.4)-vec2(time*.17,time*.45));
 c+=vec3(.04,.20,.19)*(swell-.35)+vec3(.11,.22,.20)*smoothstep(.65,.84,sparkle);
 float spread=2.4+farSea*8.;float path=exp(-pow((q.x-.062*q.y)/spread,2.));
 c+=path*(vec3(.43,.14,.08)+vec3(2.1,.85,.23)*smoothstep(.43,.80,.56*swell+.44*sparkle));
 float shore=1.-smoothstep(.0,.12,abs(sin(q.y*1.06+noise(q*.26)*2.-time*.5)));
 c+=vec3(.39,.58,.50)*shore*(1.-smoothstep(5.,14.,-q.y));gl_FragColor=vec4(c,1.);${finish}}`});
const water=mesh(coast,oceanGeo,oceanMaterial,0,-2.2,-80);water.castShadow=false;
// Extruded circular segments leave actual sky-visible gaps in the lower sun.
const sun=group(coast,-7.8,3.1,-125),R=5.8;
for(const [low,high] of [[-.99,-.86],[-.78,-.62],[-.54,-.38],[-.30,-.14],[-.065,1]]){
  const s=new THREE.Shape(), min=Math.asin(low),max=Math.asin(high);
  for(let i=0;i<=36;i++){const a=min+(max-min)*i/36;const x=R*Math.cos(a),y=R*Math.sin(a);if(!i)s.moveTo(x,y);else s.lineTo(x,y);}
  for(let i=36;i>=0;i--){const a=min+(max-min)*i/36;s.lineTo(-R*Math.cos(a),R*Math.sin(a));}s.closePath();
  mesh(sun,new THREE.ExtrudeGeometry(s,{depth:.3,bevelEnabled:false}),glow(high>0?'#ffe1a1':'#ff9b72',1.05));
}
// Distant green headlands and a single late sail.
for(const side of [-1,1])for(let i=0;i<5;i++)
 oval(coast,material(i%2?'#74647e':'#817181',.98),side*(23+i*5),-2.6,-91-i*2,6+rand()*6,1+i*.53,3+i);
function sail(x:number,z:number,k:number){
 const boat=group(coast,x,-2.04,z);boat.scale.setScalar(k);
 oval(boat,wood,0,0,0,.9,.14,.26);cyl(boat,gold,0,.93,0,.022,.022,1.86);
 for(const side of [-1,1]){const s=new THREE.Shape();s.moveTo(side*.06,.22);s.lineTo(side*(side<0?.83:.53),.30);s.quadraticCurveTo(side*.35,1.11,side*.05,side<0?1.85:1.47);s.closePath();
 mesh(boat,new THREE.ExtrudeGeometry(s,{depth:.025,bevelEnabled:false}),side<0?cream:coral);}
}
sail(4.2,-47,.96);sail(-10,-72,.64);

function lathe(p:THREE.Object3D,m:THREE.Material,profile:number[][]){
 return mesh(p,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),32),m);
}
function ring(p:THREE.Object3D,m:THREE.Material,r:number,wire:number,y:number){
 const o=mesh(p,new THREE.TorusGeometry(r,wire,8,36),m,0,y,0);o.rotation.x=pi/2;return o;
}
const drinkIds=['rose_martini','blue_mojito','peach_bellini','violet_fizz'] as const;
const pastryIds=['berry_cake','caramel_pudding','matcha_mousse','choco_cupcake'] as const;
const drinks=['#ef3871','#0bbbd7','#ff9449','#a472de'].map(color=>{
 const m=material(color,.14,.03,{clearcoat:1,emissive:color,emissiveIntensity:.14});
 m.onBeforeCompile=shader=>{
  shader.uniforms.barTime=clock;
  shader.vertexShader='uniform float barTime; varying vec3 liquidPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nliquidPoint=position; transformed.y += .009 * smoothstep(.20,.34,position.y) * sin(14.*position.x + barTime*1.7 + position.z*8.);');
  shader.fragmentShader='varying vec3 liquidPoint; uniform float barTime;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float bead=sin(liquidPoint.x*85.)*sin(liquidPoint.z*91.+liquidPoint.y*51.-barTime);
    totalEmissiveRadiance+=diffuse*(.13*smoothstep(.1,.45,liquidPoint.y)+.26*smoothstep(.91,1.,bead));`);
 };return m;
});
const lime=material('#91bc50'), limePulp=material('#dcf39b'), stem=material('#557547'),
 sponge=material('#e9b069'), cocoa=material('#663c30'), matcha=material('#82aa61',.23,0,{clearcoat:.55}),
 caramel=material('#b65c26',.15,0,{clearcoat:1}), custard=material('#ffd48a',.33), blush=material('#ffbbcb');
function cherry(p:THREE.Object3D,x:number,y:number,z:number,r:number){
 oval(p,berry,x,y,z,r,r*.94,r);tube(p,stem,[[x,y+r*.8,z],[x+.014,y+r*1.8,z],[x+.038,y+r*2.2,z]],.006);
}
function cocktail(p:THREE.Group,id:number){
 p.name=drinkIds[id];const foot=id===1?.035:.165;
 const rad=[.157,.123,.114,.158][id],height=[.42,.46,.46,.36][id];
 const body:number[][]=id===0?[[.024,foot],[rad,height]]:
 id===1?[[.094,foot],[rad,height]]:id===2?[[.035,foot],[.093,.215],[rad,.32],[rad*.83,height]]:[[.032,foot],[rad*.86,.23],[rad,.30],[rad*.98,height]];
 const lip=body[body.length-1][0];
 lathe(p,crystal,[[.001,0],[.092,0],[.096,.014],[.022,.03],[.015,foot-.01],...body,[lip-.006,height+.002],...body.slice(0,-1).reverse().map(([r,y])=>[Math.max(.007,r-.007),y+.012])]).renderOrder=4;
 lathe(p,drinks[id],[[.001,foot+.012],...body.map(([r,y],i)=>[r*(i===body.length-1?.88:.91),i===body.length-1?y-.035:y+.013]),[.001,height-.035]]);
 ring(p,crystal,lip,.006,height).renderOrder=5;
 if(id===0||id===3)cherry(p,lip*.64,height+.016,.006,.041);
 if(id!==0){
 for(let i=0;i<2;i++){const cube=box(p,ice,.074,.071,.064,(i-.5)*.094,height-.034,.018-i*.046,.012);cube.rotation.set(.21+i,.56*i,.3);cube.renderOrder=3;}
 const citrus=group(p,-lip*.84,height-.015,0);citrus.rotation.z=.26;citrus.rotation.x=1.22;
 cyl(citrus,id===2?caramel:lime,0,0,0,.066,.066,.023);cyl(citrus,id===2?custard:limePulp,0,.014,0,.055,.055,.006);
 for(let i=0;i<6;i++){const a=i*pi/3;tube(citrus,cream,[[0,.02,0],[.05*Math.cos(a),.02,.05*Math.sin(a)]],.002);}
 tube(p,id===3?pink:cream,[[.016,height-.106,-.035],[.048,height+.038,-.04],[.083,height+.12,-.052]],.009);
 }
}
function pastry(p:THREE.Group,id:number){
 p.name=pastryIds[id];
 if(id===0){
  const s=new THREE.Shape();s.moveTo(-.143,-.10);s.quadraticCurveTo(0,-.16,.143,-.10);s.lineTo(.045,.16);s.quadraticCurveTo(.025,.18,.018,.16);s.closePath();
  for(const [i,h] of [.085,.045,.078,.033].entries()){
   const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelThickness:.007,bevelSize:.009,bevelSegments:2});g.rotateX(-pi/2);
   mesh(p,g,[sponge,cream,blush,berry][i],0,[.012,.098,.146,.225][i],0);}
  oval(p,cream,-.033,.28,.014,.069,.046,.065);cherry(p,.027,.312,.022,.051);
 }else if(id===1){
  lathe(p,custard,[[.001,.01],[.13,.01],[.147,.03],[.109,.21],[.097,.225],[.001,.225]]);
  lathe(p,caramel,[[.113,.194],[.111,.218],[.10,.235],[.001,.236]]);
  oval(p,cream,0,.249,0,.061,.043,.058);cherry(p,.026,.286,0,.035);
 }else if(id===2){
  for(const [i,y] of [.033,.078,.143,.213].entries())box(p,[sponge,cream,matcha,matcha][i],.264,[.06,.027,.106,.049][i],.255,0,y,0,.024);
  oval(p,cream,-.045,.25,0,.07,.041,.055);const leaf=oval(p,green,.032,.28,0,.065,.018,.03);leaf.rotation.z=.4;
 }else{
  cyl(p,blush,0,.08,0,.136,.095,.15,16);
  for(let j=0;j<12;j++){const a=j*pi/6;tube(p,pink,[[.093*Math.cos(a),.016,.093*Math.sin(a)],[.132*Math.cos(a),.145,.132*Math.sin(a)]],.007);}
  oval(p,cocoa,0,.157,0,.143,.071,.137);
  const pts=Array.from({length:58},(_,i)=>{const t=i/57,a=t*pi*4.7,r=.097*(1-t);return [Math.cos(a)*r,.192+.14*t,Math.sin(a)*r];});
  tube(p,blush,pts,.036);cherry(p,.014,.35,0,.03);
 }
}
const prototypes=Array.from({length:8},(_,i)=>{const p=new THREE.Group();if(i<4)cocktail(p,i);else pastry(p,i-4);return p;});
const well=material('#dfc6aa',.55), wellRim=material('#efdbc2',.52);
const trayProto=new THREE.Group();
box(trayProto,material('#df9c85',.25,.77),1.139,.083,.866,0,.045,0,.09);
box(trayProto,cream,1.114,.087,.841,0,.066,0,.09);
const slots=Array.from({length:6},(_,i)=>[(i%3-1)*.337,(Math.floor(i/3)-.5)*.37]);
for(const [x,z] of slots){cyl(trayProto,well,x,.11,z,.129,.13,.006);ring(group(trayProto,x,.114,z),wellRim,.13,.011,0);}
const tray=(p:THREE.Object3D,items:number[],x:number,y:number,z:number)=>{
 const o=trayProto.clone();p.add(o);o.position.set(x,y,z);
 items.forEach((id,i)=>{if(id<0)return;const item=prototypes[id].clone();item.position.set(slots[i][0],.118,slots[i][1]);item.rotation.y=.17*(i%3)-.15;o.add(item);});
 return o;
};
function gift(p:THREE.Group){
 box(p,blush,.73,.39,.61,0,.22,0,.068);box(p,pink,.78,.105,.67,0,.445,0,.045);
 const satin=material('#d3476e',.28,.18,{sheen:1,sheenColor:0xffc5bd});
 box(p,satin,.125,.484,.678,0,.25,0,.02);box(p,satin,.783,.095,.096,0,.451,0,.02);
 for(const side of [-1,1]){
  const pts=[[0,.51,0],[side*.10,.63,-.025],[side*.228,.64,.005],[side*.216,.55,.037],[side*.09,.52,.02],[0,.51,0]];
  const curve=new THREE.CatmullRomCurve3(pts.map(([x,y,z])=>V(x,y,z)));
  const o=mesh(p,new THREE.TubeGeometry(curve,30,.041,10,false),satin);o.scale.z=1.4;
 }oval(p,pink,0,.54,0,.077,.055,.06);
}
const badgeMap=texture(128,128,c=>{c.fillStyle='#ffe1a0';c.fillRect(0,0,128,128);c.strokeStyle='#b48546';c.lineWidth=4;c.beginPath();c.arc(64,64,55,0,pi*2);c.stroke();c.fillStyle='#583d30';c.textAlign='center';c.font='bold 83px Georgia';c.fillText('2',64,92);});
const badge=material('#ffffff',.32,.32,{map:badgeMap});
function cloche(p:THREE.Group){
 cyl(p,gold,0,.039,0,.438,.418,.078);cyl(p,cream,0,.083,0,.42,.42,.027);
 pastry(group(p,0,.10,0),1);
 const profile=Array.from({length:18},(_,i)=>{const a=i*pi/34;return [.388*Math.cos(a),.111+.45*Math.sin(a)];});
 lathe(p,crystal,profile).renderOrder=4;ring(p,gold,.391,.014,.117);
 oval(p,gold,0,.602,0,.064,.061,.064);
 const coin=group(p,0,.28,.367);coin.rotation.x=pi/2-.54;cyl(coin,gold,0,0,0,.123,.123,.027);cyl(coin,badge,0,.015,0,.115,.115,.004);
}

// Long teak fibres, wandering pores and fine chatoyance under a clear lacquer.
const grain=texture(1024,256,c=>{
 c.fillStyle='#78432e';c.fillRect(0,0,1024,256);
 for(let i=0;i<2500;i++){
  const y=rand()*260-2,x=rand()*1150-130,length=15+rand()**2*530;
  c.strokeStyle=i%3?'rgba(55,22,20,.16)':'rgba(238,166,97,.23)';
  c.lineWidth=.4+rand()*1.6;c.beginPath();c.moveTo(x,y);
  c.bezierCurveTo(x+length*.3,y-4,x+length*.7,y+6,x+length,y+2);c.stroke();
 }
});
grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
grain.repeat.set(7,1);
const teak=material('#e2bfa4',.34,0,{map:grain,clearcoat:.78,clearcoatRoughness:.22});
const espresso=material('#33242c',.48),leather=material('#175052',.63);
const brass=material('#d6aa70',.34,.82,{anisotropy:.4});
const rose=material('#dd9b84',.28,.85),amber=glow('#ffae4f',2);
const pocketRim=material('#bc826a',.32,.61,{emissive:'#ff805b',emissiveIntensity:.17});
const backZ=-6.85,backY=.90,frontZ=4.97;
box(scene,espresso,96,4,frontZ-backZ,0,-2.12,(backZ+frontZ)/2);
for(let z=backZ;z<frontZ-.001;z+=.54){
 const depth=Math.min(.54,frontZ-z);
 box(scene,teak,96,.17,depth-.008,0,-.12,z+depth/2,.028);
}
// The raised bottle shelf has a fluted face, brass nosing and two neon returns.
box(scene,teak,96,.95,2.96,0,backY-.49,backZ+1.48);
box(scene,teak,96,.095,2.98,0,backY-.0475,backZ+1.49);
const shelfFront=backZ+2.98;
box(scene,leather,96,.70,.05,0,.40,shelfFront);
for(let x=-9;x<9;x+=.115)box(scene,deep,.048,.62,.045,x,.40,shelfFront+.028,.02);
for(const [height,m,r] of [[.86,brass,.044],[.77,neon,.018],[.095,aqua,.012]] as const)
 luminous(scene,m,[[-48,height,shelfFront+.06],[0,height,shelfFront+.06],[48,height,shelfFront+.06]],r);
for(const [y,m,r] of [[-.12,brass,.064],[-.23,neon,.029],[-.31,aqua,.016]] as const)
 luminous(scene,m,[[-48,y,frontZ],[0,y,frontZ],[48,y,frontZ]],r);

// Hand-painted enamel maker's plaque set into the middle of the back bar.
const marque=group(scene,0,backY+.03,-4.40);
marque.rotation.x=-.70;
box(marque,brass,2.20,.75,.075,0,.34,0,.055);
box(marque,leather,2.14,.69,.080,0,.34,.014,.045);
const lettering=texture(768,256,c=>{
 c.textAlign='center';c.fillStyle='#ffeaca';c.font='italic 108px Georgia';c.fillText('Sundown',384,139);
 c.fillStyle='#f2be88';c.font='600 24px Georgia';c.fillText('S E A S I D E   C O C K T A I L   B A R',384,204);
 c.fillRect(75,168,618,2);
});
mesh(marque,new THREE.PlaneGeometry(2.06,.68),new THREE.MeshBasicMaterial({map:lettering,transparent:true}),0,.34,.056);
for(const x of [-.99,.99])oval(marque,brass,x,.34,.064,.022,.022,.013);

// The wider landscape view exposes the bartender's two service stations.
for(const side of [-1,1]){
 const service=group(scene,side*5.45,backY,-4.91);
 box(service,brass,2.08,.055,.82,0,.028,0);
 box(service,espresso,2.04,.059,.79,0,.043,0);
 for(let i=0;i<4;i++){
  const p=group(service,(i-1.5)*.43,.075,.04*Math.cos(i));
  const h=[.85,1.08,.94,.70][i],r=.12+.018*(i%2);
  const glass=material(['#427161','#a64b43','#c68a4b','#6e8494'][i],.15,.16,{clearcoat:1});
  lathe(p,glass,[[.001,0],[r,0],[r*1.1,.05],[r*1.1,h*.57],[r*.95,h*.62],[r*.37,h*.72],[r*.37,h],[.001,h]]);
  cyl(p,brass,0,h-.03,0,r*.44,r*.44,.09);
  cyl(p,cream,0,h*.33,0,r*1.12,r*1.12,h*.22);
  cyl(p,i%2?coral:deep,0,h*.34,0,r*1.13,r*1.13,h*.045);
 }
}

const shaker=group(scene,-2.58,backY,-4.73);
lathe(shaker,rose,[[.01,0],[.20,.01],[.23,.06],[.303,.76],[.30,.83],[.25,.86],[.24,.91],[.14,1.04],[.135,1.17],[.16,1.18],[.16,1.24],[.135,1.26],[.001,1.26]]);
for(const [r,y] of [[.286,.73],[.30,.82],[.141,1.06]])ring(shaker,brass,r,.011,y);
const measure=group(scene,-2.04,backY,-4.30);
lathe(measure,rose,[[.14,.01],[.155,.02],[.054,.22],[.056,.26],[.178,.48],[.184,.51],[.169,.51],[.046,.274]]);
ring(measure,gold,.059,.014,.245);
const bucket=group(scene,-1.66,backY,-5.23);
const frost=material('#c7eff2',.22,.18,{opacity:.41,transparent:true,depthWrite:false,clearcoat:1});
lathe(bucket,frost,[[.01,0],[.29,.02],[.33,.06],[.43,.59],[.425,.66],[.401,.66],[.30,.10],[.01,.08]]).renderOrder=5;
ring(bucket,rose,.422,.019,.65);ring(bucket,brass,.31,.021,.05);
tube(bucket,brass,[[-.405,.53,0],[-.39,.68,-.10],[0,.87,-.22],[.39,.67,-.10],[.405,.53,0]],.017);
const bottle=group(bucket,-.065,.14,-.02);bottle.rotation.z=.23;
const wine=material('#ad5f6e',.13,.22,{clearcoat:1});
lathe(bottle,wine,[[.01,0],[.15,.01],[.165,.08],[.166,.60],[.153,.67],[.07,.78],[.06,1.11],[.07,1.13],[.07,1.19],[.001,1.19]]);
cyl(bottle,cream,0,.48,0,.168,.168,.28);cyl(bottle,rose,0,1.105,0,.073,.066,.18);
const frozen=material('#b4f9f5',.17,.07,{clearcoat:1,transparent:true,opacity:.84,emissive:'#36b8bb',emissiveIntensity:.32});
for(let i=0;i<12;i++){const a=i*2.4,r=.22+(i%2)*.064;
 const cube=box(bucket,frozen,.17,.16,.18,r*Math.cos(a),.46+.15*rand(),r*Math.sin(a),.029);cube.rotation.set(rand(),a,rand());}

const martiniLamp=group(scene,1.69,backY,-5.23);
cyl(martiniLamp,brass,0,.04,0,.31,.34,.08);
function neonStroke(points:number[][]){luminous(martiniLamp,neon,points,.026);}
neonStroke([[-.235,.12,0],[0,.13,0],[.235,.12,0]]);
neonStroke([[0,.13,0],[0,.46,0],[0,.59,0]]);
for(const side of [-1,1])neonStroke([[0,.58,0],[side*.22,.81,0],[side*.46,1.06,0]]);
neonStroke([[-.46,1.06,0],[0,1.06,0],[.46,1.06,0]]);
neonStroke([[-.26,.93,0],[0,.91,0],[.29,.94,0]]);
tube(martiniLamp,brass,[[.03,.81,0],[.32,1.20,0]],.012);oval(martiniLamp,berry,.26,1.12,0,.079,.077,.076);
const caddy=group(scene,2.65,backY,-5.02);
lathe(caddy,deep,[[.001,0],[.185,.01],[.222,.05],[.24,.44],[.22,.46],[.206,.43],[.192,.08]]);
ring(caddy,brass,.23,.011,.447);
for(let i=0;i<7;i++){
 const a=i*2.4,p=group(caddy,Math.cos(a)*.14,.23,Math.sin(a)*.14);
 p.rotation.z=.28*Math.cos(a);p.rotation.x=.29*Math.sin(a);
 const h=.54+.16*rand();
 cyl(p,cream,0,h/2,0,.018,.018,h,10);
 for(let j=0;j<7;j++)cyl(p,i%2?coral:deep,0,h*j/7+.025,0,.019,.019,.038,10);
}
for(const [x,h,m] of [[-.16,.96,coral],[.20,.83,aqua]] as const){
 const p=group(caddy,x,0,-.08);p.rotation.z=-x*.9;
 cyl(p,brass,0,h/2,0,.012,.012,h);
 mesh(p,new THREE.ConeGeometry(.22,.12,9),m,0,h,0);
 for(let j=0;j<9;j++){const a=j*2*pi/9;tube(p,cream,[[0,h+.062,0],[.212*Math.cos(a),h-.058,.212*Math.sin(a)]],.004);}
}
const cutting=group(scene,1.78,backY+.027,-4.24);cutting.rotation.y=-.14;
box(cutting,wood,.88,.063,.41,0,.01,0);
for(let i=0;i<3;i++){
 const wedge=group(cutting,(i-1)*.205,.047,.014);wedge.rotation.y=.61+i*.34;
 for(const [r,m,d] of [[.141,lime,.12],[.122,limePulp,.128]] as const){
  const shape=new THREE.Shape();shape.moveTo(0,0);shape.absarc(0,0,r,0,pi/2,false);shape.closePath();
  mesh(wedge,new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}),m,0,0,-d/2);
 }
}
const lantern=group(scene,2.96,backY,-4.36);
cyl(lantern,brass,0,.03,0,.146,.157,.06);
lathe(lantern,crystal,[[.14,.05],[.16,.37],[.14,.42]]).renderOrder=5;
cyl(lantern,cream,0,.13,0,.083,.085,.19);oval(lantern,amber,0,.255,0,.040,.075,.040);
for(let i=0;i<4;i++){const a=i*pi/2;cyl(lantern,brass,.144*Math.cos(a),.23,.144*Math.sin(a),.009,.009,.37);}
ring(lantern,brass,.144,.012,.418);
const bounce=(hex:number,power:number,x:number,y:number,z:number,reach:number)=>{
 const l=new THREE.PointLight(hex,power,reach);l.position.set(x,y,z);scene.add(l);
};
bounce(0xff4180,6,1.67,1.63,-5.04,5);bounce(0x33ddd5,8,-2.2,1.3,-2.7,6);
bounce(0xffac56,4,3.14,1.46,-4.2,4);bounce(0xffd994,7,0,3,-5.2,7);

const board=group(scene,0,.46,0);
board.rotation.x=.16;
box(board,teak,5.44,.23,4.80,0,-.16,0,.09);
box(board,leather,5.39,.092,4.74,0,-.047,0,.09);
perimeter(board,brass,5.36,4.72,-.005,0,.019);
const stepX=1.32,stepZ=1.15;
const layout:(number[]|'gift'|'cloche'|null)[]=[
 [0,0,4,4,-1], 'gift',[1,1,6,6,-1,1], 'cloche',
 [5,2,5,-1,2], [3,-1,3,7],[4,4,-1,0,4],[2,2,5],
 'cloche',[1,1,-1,6],null, 'gift',
 [7,-1,7,3,-1],[0,4,0,-1,4],[2,5,-1,-1,5],[6,6,4,-1,4]
];
let active!:THREE.Group;
layout.forEach((item,i)=>{
 const x=(i%4-1.5)*stepX,z=(Math.floor(i/4)-1.5)*stepZ,p=group(board,x,0,z);
 box(p,espresso,1.255,.043,1.055,0,.017,0,.08);
 perimeter(p,pocketRim,1.236,1.03,.039,0,.014);
 if(i===9||i===10){perimeter(p,gold,1.25,1.045,.060,0,.025);perimeter(p,aqua,1.21,1.01,.076,0,.020,true);}
 if(i===10){
  ring(p,aqua,.19,.012,.068);
  for(let j=0;j<4;j++){const a=j*pi/2;
   tube(p,gold,[[.23*Math.cos(a),.069,.23*Math.sin(a)],[.30*Math.cos(a),.069,.30*Math.sin(a)]],.012);}
 }
 if(Array.isArray(item)){const o=tray(p,item,0,i===9?.28:.052,0);if(i===9)active=o;}
 else if(item==='gift')gift(group(p,0,.044,0));else if(item==='cloche')cloche(group(p,0,.044,0));
});
const dock=group(scene,0,.005,3.80);
box(dock,brass,4.39,.15,1.32,0,.04,0,.09);
box(dock,espresso,4.36,.14,1.30,0,.075,0,.09);
perimeter(dock,neon,4.32,1.26,.14,0,.011,true);
for(const [i,items] of [[0,4,0,-1,4],[1,6,-1,1,6],[2,7,2,-1,7]].entries())tray(dock,items,(i-1)*1.42,.155,0);
const arcPoint=(t:number)=>V(-.55+1.20*t,.76-.66*t+1.6*t*(1-t),stepZ*.5);
luminous(board,ivory,Array.from({length:25},(_,i)=>arcPoint(i/24).toArray()),.014);
const spark=oval(board,aqua,0,0,0,.048,.048,.048);
// Tambour apron below the service rail.
for(let x=-9;x<=9;x+=.16)box(scene,teak,.134,2.7,.079,x,-1.72,frontZ,.035);
const crest=group(scene,0,-.68,frontZ+.075);
for(let i=0;i<11;i++){const a=pi*i/10;
 tube(crest,brass,[[.11*Math.cos(a),.11*Math.sin(a),0],[.205*Math.cos(a),.19*Math.sin(a),0]],.009);}
tube(crest,brass,[[-.30,-.012,0],[0,-.016,0],[.30,-.012,0]],.012);
function batchStatic(root:THREE.Object3D,skip:Set<THREE.Object3D>){
 root.updateWorldMatrix(true,true);const inverse=root.matrixWorld.clone().invert();
 const batches=new Map<THREE.Material,THREE.Mesh[]>();
 function collect(o:THREE.Object3D){
  if(skip.has(o))return;
  if(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && !o.material.transparent && !drinks.includes(o.material as THREE.MeshPhysicalMaterial)){
   const list=batches.get(o.material)??[];list.push(o);batches.set(o.material,list);
  }
  o.children.forEach(collect);
 }
 collect(root);
 for(const [m,objects] of batches){if(objects.length<2)continue;
  const geos=objects.map(o=>{const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));geo.clearGroups();
   if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
   return geo;});
  const combined=mergeGeometries(geos);if(combined){mesh(root,combined,m);objects.forEach(o=>o.removeFromParent());}geos.forEach(g=>g.dispose());
 }
}
batchStatic(scene,new Set([active,spark]));batchStatic(active,new Set());batchStatic(coast,new Set());
const hud=document.createElement('canvas');hud.setAttribute('aria-label','L5 暮色海滩吧 · 目标与道具');
Object.assign(hud.style,{position:'fixed',inset:'0',width:'100vw',height:'100dvh',pointerEvents:'none'});document.body.appendChild(hud);
const ctx=hud.getContext('2d')!;
function paintHud(w:number,h:number,dpr:number){
 hud.width=Math.round(w*dpr);hud.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 const s=Math.min(1.12,w/412,h/730),margin=15*s;
 function pill(x:number,y:number,width:number,height:number){
  const fill=ctx.createLinearGradient(0,y,0,y+height);fill.addColorStop(0,'rgba(40,33,39,.91)');fill.addColorStop(1,'rgba(24,26,32,.83)');
  ctx.beginPath();ctx.roundRect(x,y,width,height,height*.49);ctx.fillStyle=fill;ctx.shadowColor='#412c3a44';ctx.shadowBlur=7*s;ctx.shadowOffsetY=2*s;ctx.fill();ctx.shadowBlur=ctx.shadowOffsetY=0;
  ctx.strokeStyle='#d5ae7866';ctx.lineWidth=s;ctx.stroke();
 }
 function text(t:string,x:number,y:number,size:number,color='#fff1d9',weight='600'){
  ctx.font=weight+' '+size*s+'px "Microsoft YaHei", system-ui, sans-serif';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t,x,y);
 }
 function icon(x:number,y:number,kind:string,color:string){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.lineWidth=1.65;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;ctx.fillStyle=color;
  const path=(d:string,fill=false)=>{const p=new Path2D(d);if(fill)ctx.fill(p);else ctx.stroke(p);};
  const shapes:Record<string,string>={
   sound:'M-7 -2 L-3 -2 L1 -6 L1 6 L-3 2 L-7 2 Z M4 -3 Q7 0 4 3 M6 -6 Q12 0 6 6',
   reset:'M-5 -3 A6 6 0 1 1 -6 3 M-6 -7 L-6 -2 L-1 -2',
   undo:'M-7 -1 L-2 -6 M-7 -1 L-2 4 M-6 -1 H1 Q8 -1 6 6',
   hammer:'M-6 6 L2 -2 M-2 -5 L1 -8 L8 -1 L5 2 Z',
   swap:'M-7 -3 H6 L3 -6 M7 3 H-6 L-3 6',
   column:'M-6 -6 H-3 M-6 0 H-3 M-6 6 H-3 M1 -7 V7 M5 -7 V4 M3 2 L5 5 L8 2',
   glass:'M-8 -6 H8 L0 2 Z M0 2 V7 M-4 8 H4',
   cake:'M-7 -2 L1 -7 L7 -3 V6 H-7 Z M-7 1 H7',
   cup:'M-6 -6 H6 L4 7 H-4 Z M-4 -2 H5 M2 -6 L5 -10',
   gift:'M-7 -3 H7 V0 H-7 Z M-6 0 V7 H6 V0 M0 -3 V7 M0 -3 C-9 -4 -6 -12 0 -3 C7 -12 9 -4 0 -3'
  };path(shapes[kind]);ctx.restore();
 }
 pill(margin,margin,128*s,31*s);text('L5',margin+21*s,margin+15.5*s,12,'#ffb480','800');text('暮色海滩吧',margin+79*s,margin+15.5*s,13);
 for(const [i,it] of ['sound','reset'].entries()){const x=w-margin-(2-i)*32*s-(1-i)*7*s;pill(x,margin,32*s,32*s);icon(x+16*s,margin+16*s,it,'#ffe5c5');}
 const goalW=170*s,gx=Math.max(margin+133*s,(w-goalW)/2),gy=margin;
 pill(gx,gy,goalW,31*s);['glass','cup','cake','gift'].forEach((it,i)=>{const x=gx+(11+42*i)*s;
 icon(x,gy+15*s,it,['#ff98b2','#78dfd6','#f3c487','#f4a2ac'][i]);text(i===3?'×2':'0/2',x+20*s,gy+15.5*s,10);});
 const bw=Math.min(88*s,(w-margin*2-18*s)/4),total=bw*4+18*s,by=h-margin-34*s;
 ['撤回','碎盘锤','换一批','清整列'].forEach((name,i)=>{const x=(w-total)/2+i*(bw+6*s);pill(x,by,bw,34*s);icon(x+18*s,by+17*s,['undo','hammer','swap','column'][i],'#ffc589');text(name,x+bw*.64,by+17*s,12);});
}
const canopy=new THREE.Group();scene.add(canopy);
const wireFinish=material('#44303a',.49,.3);
const bulbFinish=glow('#ffe0a0',3.2);
const gleam=texture(64,64,c=>{
 const fade=c.createRadialGradient(32,32,0,32,32,32);
 fade.addColorStop(0,'rgba(255,227,169,.92)');fade.addColorStop(.16,'rgba(255,198,97,.52)');
 fade.addColorStop(.56,'rgba(255,154,56,.10)');fade.addColorStop(1,'rgba(255,146,55,0)');
 c.fillStyle=fade;c.fillRect(0,0,64,64);
});
const bloom=new THREE.SpriteMaterial({map:gleam,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
const wirePoints=Array.from({length:45},(_,i)=>{
 const x=i/22-1;return [x,.49*(Math.cosh(x*1.3)-1),0];
});
tube(canopy,wireFinish,wirePoints,.008);
for(let i=1;i<22;i++){
 const x=i/11-1,y=.49*(Math.cosh(x*1.3)-1);
 cyl(canopy,wireFinish,x,y-.033,0,.007,.010,.066,10);
 oval(canopy,bulbFinish,x,y-.088,0,.011,.041,.012);
 const glowSprite=new THREE.Sprite(bloom);glowSprite.position.set(x,y-.087,0);glowSprite.scale.set(.078,.26,1);canopy.add(glowSprite);
}
for(const side of [-1,1]){
 const beam=box(canopy,teak,.14,.85,.35,side*.99,.55,-.13,.026);beam.rotation.z=-side*.27;
 const brace=box(canopy,wood,.046,.45,.18,side*.91,.45,-.08,.018);brace.rotation.z=-side*.55;
}
const pitch=THREE.MathUtils.degToRad(48),sceneryFraction=.168;
let width=1,height=1;
function resize(){
 width=canvas.clientWidth;height=canvas.clientHeight;
 const aspect=width/height,dpr=Math.min(devicePixelRatio||1,1.65);
 renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);
 camera.aspect=aspect;
 const distance=Math.max(18.6,2.78/(Math.tan(pi/10)*aspect)+1.65);
 camera.position.set(0,distance*Math.sin(pitch),distance*Math.cos(pitch));
 camera.lookAt(0,0,0);camera.clearViewOffset();camera.updateMatrixWorld();
 // Apply vertical lens shift after fitting the near corners to the horizontal FOV.
 const edge=V(0,backY,backZ);
 const natural=(1-edge.clone().project(camera).y)/2;
 camera.setViewOffset(width,height,0,(natural-sceneryFraction)*height,width,height);
 const boundary=(1-edge.project(camera).y)/2;
 if(Math.abs(boundary-sceneryFraction)>.0001)throw new Error('Back-ledge projection outside tolerance');
 canvas.dataset.sceneryPixels=(boundary*height).toFixed(2);
 const onWirePlane=(x:number,y:number)=>{
  const v=V(x,1-y*2,.5).unproject(camera).sub(camera.position);
  return camera.position.clone().addScaledVector(v,(-5.9-camera.position.z)/v.z);
 };
 const sag=onWirePlane(0,.098),corner=onWirePlane(1,.042);
 canopy.position.copy(sag);canopy.scale.set(corner.x,(corner.y-sag.y)/wirePoints[0][1],1);
 // Render the distant shoreline with a level lens through the bar opening.
 seaCamera.fov=17;seaCamera.aspect=width/(height*sceneryFraction);
 seaCamera.position.set(0,2.15,6);seaCamera.rotation.x=-.016;seaCamera.updateProjectionMatrix();
 paintHud(width,height,dpr);
}
resize();window.addEventListener('resize',resize);
let first=true,start=performance.now();
function frame(ms:number){
 const t=(ms-start)*.001;clock.value=t;active.position.y=.28+.013*Math.sin(t*1.5);spark.position.copy(arcPoint((t*.48)%1));
 renderer.setViewport(0,0,width,height);renderer.clear();
 const band=Math.ceil(height*sceneryFraction)+2;
 renderer.setViewport(0,height-band,width,band);renderer.render(coast,seaCamera);renderer.clearDepth();
 renderer.setViewport(0,0,width,height);renderer.render(scene,camera);
 if(first){
  if(gl!.getError()!==gl!.NO_ERROR)throw new Error('WebGL error during first frame');
  (window as any).__conceptReady = true;first=false;
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
