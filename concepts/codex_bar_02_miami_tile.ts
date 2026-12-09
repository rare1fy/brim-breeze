import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

if (!document.querySelector('meta[name="viewport"]')) {
  const viewport=document.createElement('meta');
  viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';
  document.head.appendChild(viewport);
}
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('This concept requires WebGL2.');
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.debug.onShaderError = (context, program, vertex, fragment) => {
  throw new Error([context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment)].join('\n'));
};
Object.assign(document.body.style, { margin:'0', overflow:'hidden', background:'#203d4b' });
Object.assign(canvas.style,{ display:'block', width:'100vw', height:'100dvh' });
const scene = new THREE.Scene(), coast = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .05, 280);
const seaCamera = new THREE.PerspectiveCamera(12, 1, .1, 390);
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
 vec3 c=mix(vec3(.014,.37,.38),vec3(.055,.32,.39),farSea);
 float swell=noise(q*vec2(.20,1.6)+vec2(0.,time*.31));float sparkle=noise(q*vec2(.68,6.4)-vec2(time*.17,time*.45));
 c+=vec3(.04,.20,.19)*(swell-.35)+vec3(.11,.22,.20)*smoothstep(.65,.84,sparkle);
 float spread=2.4+farSea*8.;float offset=(q.x-.062*q.y)/spread;float path=exp(-offset*offset);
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
const cloudMat=material('#f8b9a7',.92);
for(const [x,y,z,size] of [[-25,6,-110,1.25],[20,7,-102,.85],[7,12,-133,.47],[-49,13,-97,1.8],[49,4,-82,1.4]]){
 for(let i=0;i<6;i++)oval(coast,cloudMat,x+i*size*1.42,y+Math.sin(i*.7)*size*.48,z+rand(),size*(1.7+rand()),size*(.45+rand()*.55),size*1.15);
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

function label(p:THREE.Object3D,words:string,x:number,y:number,z:number,w:number,h:number,ink:string,font:string){
 const map=texture(1024,168,c=>{c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.font=font;c.fillText(words,512,89,985);});
 const o=mesh(p,new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.4}),x,y,z);o.castShadow=false;return o;
}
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
  shader.uniforms.resortTime=clock;
  shader.vertexShader='varying vec3 liquidPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nliquidPoint=position;');
  shader.fragmentShader='varying vec3 liquidPoint; uniform float resortTime;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float bead=sin(liquidPoint.x*85.)*sin(liquidPoint.z*91.+liquidPoint.y*51.-resortTime);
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
box(trayProto,gold,1.126,.083,.852,0,.043,0,.09);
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

// A kiln-fired tile has a rolled edge, tiny glaze variations and an unglazed grout bed.
const glaze = material('#ffffff', .19, .05, {clearcoat: 1, clearcoatRoughness: .115});
const grout = material('#488b84', .78);
const teakMap = texture(512,128,c=>{
 c.fillStyle='#b47340'; c.fillRect(0,0,512,128);
 for(let i=0;i<430;i++){
  const y=rand()*128;
  c.strokeStyle=i%3?'rgba(91,43,15,.14)':'rgba(255,202,127,.24)';
  c.lineWidth=.3+rand()*1.3;c.beginPath();c.moveTo(0,y);
  c.bezierCurveTo(170,y-3-rand()*3,300,y+rand()*7,512,y+rand()*2);c.stroke();
 }
});
const teak=material('#ffffff',.31,0,{map:teakMap,clearcoat:.42});
function tiledSurface(parent:THREE.Object3D,width:number,depth:number,top:number,z:number){
 const cols=Math.ceil(width/.70),rows=Math.ceil(depth/.62),dx=width/cols,dz=depth/rows;
 box(parent,grout,width,.18,depth,0,top-.112,z);
 const tiles=new THREE.InstancedMesh(new RoundedBoxGeometry(dx-.013,.082,dz-.013,1,.027),glaze,rows*cols);
 const tones=['#65c2af','#79cbbb','#73c3b5','#69bbad','#82cbbb','#6ac7b7'];
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  const i=row*cols+col;
  tiles.setMatrixAt(i,new THREE.Matrix4().makeTranslation((col+.5-cols/2)*dx,top-.041,z+(row+.5-rows/2)*dz));
  tiles.setColorAt(i,new THREE.Color(tones[Math.floor(rand()*tones.length)]));
 }
 tiles.castShadow=tiles.receiveShadow=true;parent.add(tiles);
}
const backShelf=group(scene,0,0,-3.45);
// Local Z runs from -1 to 0. Resize stretches the shelf to the projected shoreline.
tiledSurface(backShelf,88,1,.85,-.5);
box(scene,teak,88,.86,.22,0,.34,-3.43,.065);
box(scene,gold,88,.035,.046,0,.59,-3.30);
luminous(scene,neon,[[-44,.68,-3.30],[0,.68,-3.30],[44,.68,-3.30]],.025);
tiledSurface(scene,36,9.0,-.055,.94);
box(scene,teak,36,.32,.30,0,-.18,5.47,.095);
luminous(scene,aqua,[[-18,-.22,5.625],[0,-.22,5.625],[18,-.22,5.625]],.023);
box(scene,deep,54,6,.3,0,-3.28,5.40);
for(let x=-8;x<8;x+=.16)box(scene,teal,.09,5,.1,x,-2.87,5.56,.035);
const seaBounce=new THREE.PointLight(0x62ffe3,8,7);seaBounce.position.set(2.3,.55,3.7);scene.add(seaBounce);

const ledge=group(scene,0,.85,-3.95);
const copper=material('#d59069',.19,.89);
const shaker=group(ledge,-2.72,0,0);
lathe(shaker,copper,[[.01,0],[.165,0],[.183,.055],[.232,.62],[.239,.66],[.226,.69],[.213,.73],[.17,.80],[.114,.83],[.112,.90],[.129,.91],[.12,1],[.003,1.01]]);
for(const [r,y] of [[.23,.66],[.207,.734],[.123,.92]])ring(shaker,gold,r,.01,y);
function bottle(x:number,h:number,color:string,brand:string){
 const b=group(ledge,x,0,-.14);b.scale.setScalar(h);
 const bottleGlass=material(color,.14,.09,{clearcoat:1,transparent:true,opacity:.78});
 lathe(b,bottleGlass,[[.001,0],[.154,.012],[.165,.055],[.165,.64],[.151,.72],[.072,.80],[.062,.99],[.076,1.0],[.07,1.04],[.001,1.04]]);
 cyl(b,gold,0,1.057,0,.072,.074,.076);
 cyl(b,cream,0,.39,0,.169,.169,.26);
 label(b,brand,0,.39,.171,.26,.10,'#624b48','bold 120px Georgia');
 ring(b,gold,.167,.009,.53);ring(b,gold,.167,.009,.256);
}
bottle(-2.10,1.1,'#59c6bc','MINT');bottle(-1.72,.83,'#f6a3a6','ROSÉ');
const jar=group(ledge,-1.24,0,.055);
lathe(jar,cream,[[.02,0],[.15,.015],[.18,.08],[.156,.34],[.162,.37],[.14,.38],[.134,.30]]);
ring(jar,teal,.162,.015,.355);
for(let i=0;i<4;i++){
 const straw=group(jar,(i-1.5)*.058,.24,(i%2-.5)*.075);straw.rotation.z=(1.4-i)*.17;
 for(let j=0;j<9;j++)cyl(straw,j%2?cream:[coral,teal,pink,gold][i],0,.04+j*.052,0,.014,.014,.053,10);
}
for(const [i,x] of [-.13,.15].entries()){
 const parasol=group(jar,x,.31,i*.05-.09);parasol.rotation.z=i?-.34:.28;
 cyl(parasol,wood,0,.22,0,.008,.008,.44);
 const cap=mesh(parasol,new THREE.ConeGeometry(.187,.112,10),i?pink:coral,0,.45,0);
 for(let j=0;j<10;j++){const a=j*pi/5;tube(cap,cream,[[0,.057,0],[.186*Math.sin(a),-.055,.186*Math.cos(a)]],.004);}
}
const sign=group(ledge,.04,0,-.02);
box(sign,teak,1.83,.79,.11,0,.42,0,.07);box(sign,deep,1.76,.73,.13,0,.42,.013,.065);
label(sign,'Miami',0,.48,.086,1.49,.46,'#ffdeb2','italic bold 148px Georgia');
label(sign,'C O C K T A I L    B A R',0,.23,.087,1.28,.10,'#aef3db','bold 100px Arial');
for(const x of [-.79,.79])oval(sign,gold,x,.44,.09,.025,.025,.013);
const flamingo=group(ledge,1.47,0,-.15);
cyl(flamingo,gold,0,.045,0,.27,.30,.09);
for(const x of [-.08,.065])cyl(flamingo,gold,x,.26,0,.016,.02,.44);
luminous(flamingo,neon,[[-.40,.73,0],[-.16,.52,0],[.07,.51,0],[.20,.64,0],[.14,.83,0],[.105,1.04,0],[.22,1.14,0],[.37,1.09,0],[.403,1,0]],.036);
luminous(flamingo,neon,[[-.4,.73,0],[-.18,.71,0],[.014,.63,0],[.13,.65,0]],.032);
const garnishBoard=group(ledge,2.20,0,.12);garnishBoard.rotation.y=-.16;
box(garnishBoard,teak,.76,.064,.42,0,.035,0,.045);
for(let i=0;i<4;i++){
 const wheel=group(garnishBoard,(i-1.5)*.139,.09,-.03+.038*(i%2));wheel.rotation.z=.08+i*.024;
 cyl(wheel,i%2?caramel:lime,0,0,0,.108,.108,.045);
 cyl(wheel,i%2?custard:limePulp,0,.026,0,.094,.094,.01);
 for(let j=0;j<7;j++){const a=j*2*pi/7;tube(wheel,cream,[[0,.033,0],[.083*Math.sin(a),.033,.083*Math.cos(a)]],.003);}
}
const menu=group(ledge,2.87,0,-.09);menu.rotation.x=-.17;
for(const x of [-.18,.18])box(menu,gold,.037,.69,.045,x,.34,0);
box(menu,gold,.51,.60,.052,0,.39,.035);box(menu,cream,.465,.55,.054,0,.39,.049);
label(menu,'MENU',0,.51,.079,.38,.125,'#73402f','bold 120px Georgia');
for(let j=0;j<3;j++)box(menu,coral,.24-j*.034,.011,.006,0,.39-j*.065,.082);

const stepX=1.32,stepZ=1.15;
const dockZ=4.15;
box(scene,teak,4.58,.14,1.23,0,.023,dockZ,.06);
box(scene,deep,4.51,.07,1.17,0,.108,dockZ,.033);
perimeter(scene,gold,4.5,1.17,.142,dockZ,.018);
perimeter(scene,neon,4.55,1.21,.078,dockZ,.016,true);
const dockTitle=label(scene,'—   H A N D    T R A Y   —',0,-.040,3.17,1.65,.16,'#154f50','bold 105px Georgia');
dockTitle.rotation.x=-pi/2;
const layout:(number[]|'gift'|'cloche'|null)[]=[
 [0,4,-1,4,0], 'gift',[1,1,6,6,-1,1], 'cloche',
 [5,2,5,-1,2], [3,-1,3,7],null,[4,4,-1,0,4],
 'cloche',[1,1,-1,6],[1,-1,1,-1,6], 'gift',
 [7,-1,7,3,-1],null,[2,5,-1,-1,5],[6,6,4,-1,4]
];
let active!:THREE.Group;
layout.forEach((item,i)=>{
 const x=(i%4-1.5)*stepX,z=(Math.floor(i/4)-1.5)*stepZ;
 box(scene,well,1.25,.048,1.02,x,-.035,z,.07);
 box(scene,deep,1.21,.062,.98,x,-.022,z,.08);
 if(i===9){perimeter(group(scene,x,0,z),gold,1.25,1,.063,0,.027);perimeter(group(scene,x,0,z),aqua,1.23,.99,.093,0,.022,true);}
 if(Array.isArray(item)){const o=tray(scene,item,x,i===9?.28:.055,z);if(i===9)active=o;}
 else if(item==='gift')gift(group(scene,x,.048,z));else if(item==='cloche')cloche(group(scene,x,.048,z));
});
for(const [i,items] of [[0,4,0,-1,4],[1,6,-1,1,6],[2,7,2,-1,7]].entries())tray(scene,items,(i-1)*1.43,.145,dockZ);
const arcPoint=(t:number)=>V(-.53+1.08*t,.73-.19*t+.38*4*t*(1-t),.62-.08*Math.sin(t*pi));
const arcPts=Array.from({length:19},(_,i)=>arcPoint(i/18).toArray());
luminous(scene,ivory,arcPts,.012);
const spark=oval(scene,aqua,0,0,0,.045,.045,.045);

// Batch fixed opaque parts by finish to keep the resort practical on mobile GPUs.
// Transparent crystal stays individually sortable. Liquids keep local coordinates.
function batchStatic(root:THREE.Object3D,skip:Set<THREE.Object3D>){
 root.updateWorldMatrix(true,true);const inverse=root.matrixWorld.clone().invert();
 const batches=new Map<THREE.Material,THREE.Mesh[]>();
 function collect(o:THREE.Object3D){
  if(skip.has(o))return;
  if(o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material instanceof THREE.MeshStandardMaterial && !o.material.transparent && !drinks.includes(o.material as THREE.MeshPhysicalMaterial)){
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
batchStatic(scene,new Set([active,spark,backShelf]));batchStatic(active,new Set());batchStatic(coast,new Set());
const hud=document.createElement('canvas');hud.setAttribute('aria-label','L5 迈阿密落日吧 · 目标与道具');
Object.assign(hud.style,{position:'fixed',inset:'0',width:'100vw',height:'100dvh',pointerEvents:'none'});document.body.appendChild(hud);
const ctx=hud.getContext('2d')!;
function paintHud(w:number,h:number,dpr:number){
 hud.width=Math.round(w*dpr);hud.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
 const s=Math.min(1.12,w/412,h/730),margin=15*s;
 function pill(x:number,y:number,width:number,height:number){
  const fill=ctx.createLinearGradient(0,y,0,y+height);fill.addColorStop(0,'rgba(255,246,224,.90)');fill.addColorStop(1,'rgba(255,218,206,.80)');
  ctx.beginPath();ctx.roundRect(x,y,width,height,height*.49);ctx.fillStyle=fill;ctx.shadowColor='#412c3a44';ctx.shadowBlur=7*s;ctx.shadowOffsetY=2*s;ctx.fill();ctx.shadowBlur=ctx.shadowOffsetY=0;
  ctx.strokeStyle='#fff6decc';ctx.lineWidth=s;ctx.stroke();
 }
 function text(t:string,x:number,y:number,size:number,color='#473b47',weight='600'){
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

 const headerWidth=374*s, hx=(w-headerWidth)/2, hy=10*s;
 pill(hx,hy,147*s,29*s);text('L5',hx+20*s,hy+14.5*s,12,'#ad5155','800');
 text('迈阿密落日吧',hx+92*s,hy+14.5*s,13);
 pill(hx+153*s,hy,221*s,29*s);
 ['glass','cup','cake','gift'].forEach((it,i)=>{
  const x=hx+(169+i*54)*s;icon(x,hy+14*s,it,['#b94669','#278584','#a06949','#b54e74'][i]);
  text(i===3?'×2':'0/2',x+23*s,hy+15*s,11);
 });
 const bw=86*s,total=bw*4+18*s,by=h-margin-34*s;
 ['撤回','碎盘锤','换一批','清整列'].forEach((name,i)=>{
  const x=(w-total)/2+i*(bw+6*s);pill(x,by,bw,34*s);
  icon(x+18*s,by+17*s,['undo','hammer','swap','column'][i],'#9f6260');text(name,x+bw*.64,by+17*s,12);
 });
}

// A separate distant lens allows the sea horizon to read behind the pitched work surface.
coast.add(seaCamera);
const rig=group(seaCamera,0,0,-6);
const wire=material('#5c4635',.6);
const festoon=group(rig,0,0,0);
const bulbGold=glow('#ffdb83',2.5);
function wireY(x:number){return .62-.50*(1-x*x);}
tube(festoon,wire,Array.from({length:25},(_,i)=>{const x=i/12-1;return [x,wireY(x),0];}),.007);
const bulbs:THREE.Group[]=[];
for(let i=0;i<14;i++){
 const x=-.97+i*1.94/13;const lamp=group(rig,0,wireY(x)-.025,0);
 cyl(lamp,wire,0,0,0,.012,.014,.055,10);oval(lamp,bulbGold,0,-.044,0,.025,.037,.025);
 oval(lamp,haloMat('#ffcc80'),0,-.044,0,.049,.058,.049).castShadow=false;bulbs.push(lamp);
}
const eaves=[-1,1].map(side=>{
 const beam=group(rig,0,.60,0);beam.rotation.z=side*.30;
 for(let i=0;i<4;i++){const pole=cyl(beam,teak,0,i*.077,0,.051,.053,.95);pole.rotation.z=pi/2;}
 return beam;
});
const pitch=THREE.MathUtils.degToRad(48),seaFraction=.16;
let stripHeight=0;
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight,aspect=w/h,dpr=Math.min(window.devicePixelRatio||1,1.75);
 renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
 camera.aspect=aspect;
 const distance=Math.max(15.6,2.67/(aspect*Math.tan(pi/10))+1.58);
 camera.position.set(0,distance*Math.sin(pitch),distance*Math.cos(pitch));
 camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 // Intersect the 16%-height camera ray with the top plane of the back bar.
 const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,1-2*seaFraction),camera);
 const back=new THREE.Vector3();ray.ray.intersectPlane(new THREE.Plane(V(0,1,0),-.85),back);
 backShelf.scale.z=backShelf.position.z-back.z;
 sunLight.shadow.autoUpdate=false;sunLight.shadow.needsUpdate=true;
 const projected=(1-back.clone().project(camera).y)/2;
 if(Math.abs(projected-seaFraction)>.0001 || backShelf.scale.z<=0)throw new Error('Invalid back-bar projection');
 canvas.dataset.sceneryHeightPx=(h*projected).toFixed(2);
 stripHeight=Math.ceil(h*projected)+1;
 seaCamera.aspect=w/stripHeight;seaCamera.position.set(0,2.15,6);seaCamera.rotation.x=-.014;
 seaCamera.updateProjectionMatrix();const halfWidth=6*Math.tan(pi/30)*seaCamera.aspect;
 festoon.scale.x=halfWidth;
 bulbs.forEach((b,i)=>b.position.x=(-.97+i*1.94/13)*halfWidth);
 eaves.forEach((b,i)=>b.position.x=(i?1:-1)*halfWidth);
 paintHud(w,h,dpr);
}
resize();window.addEventListener('resize',resize);
let first=true;
function frame(ms:number){
 const t=ms*.001;clock.value=t;
 spark.position.copy(arcPoint((t*.62)%1));
 const w=canvas.clientWidth,h=canvas.clientHeight;
 renderer.setViewport(0,0,w,h);renderer.clear();
 renderer.setViewport(0,h-stripHeight,w,stripHeight);renderer.render(coast,seaCamera);
 renderer.setViewport(0,0,w,h);renderer.clearDepth();renderer.render(scene,camera);
 if(first){
  if(gl!.getError()!==gl!.NO_ERROR)throw new Error('WebGL error during first frame');
  (window as any).__conceptReady = true;
  first=false;
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
