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
renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.debug.onShaderError = (context, program, vertex, fragment) => {
  throw new Error([context.getProgramInfoLog(program), context.getShaderInfoLog(vertex), context.getShaderInfoLog(fragment)].join('\n'));
};
Object.assign(document.body.style, { margin:'0', overflow:'hidden', background:'#203d4b' });
Object.assign(canvas.style,{ display:'block', width:'100vw', height:'100dvh' });
const scene = new THREE.Scene(), coast = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, .05, 280);
const seaCamera = new THREE.PerspectiveCamera(38, 1, .1, 390);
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

// Raised, radiused terrazzo island. Texture uses independent aggregate chips.
const aggregate=texture(512,512,c=>{
 c.fillStyle='#f0c4a6';c.fillRect(0,0,512,512);
 const chips=['#f9e4c9','#cb8e79','#f7d9bd','#d59d8a','#a77d70','#b4aba0'];
 for(let i=0;i<4300;i++){const x=rand()*512,y=rand()*512,r=.4+rand()**3*4;
 c.fillStyle=chips[i%chips.length];c.beginPath();for(let j=0;j<5;j++){
 const a=j*2*pi/5;c.lineTo(x+Math.cos(a)*r*(.5+rand()),y+Math.sin(a)*r*.72);}c.closePath();c.fill();}
});
aggregate.wrapS=aggregate.wrapT=THREE.RepeatWrapping;aggregate.repeat.set(3,3);
const terrazzo=material('#ffffff',.42,0,{map:aggregate,clearcoat:.28,clearcoatRoughness:.32});
box(scene,terrazzo,7.65,.44,8.04,0,-.40,-.04,.16);
box(scene,gold,7.48,.085,7.93,0,-.66,-.04);
box(scene,deep,7.37,1.85,7.78,0,-1.60,-.04,.15);
for(let x=-3.50;x<=3.51;x+=.12)box(scene,teal,.065,1.64,.09,x,-1.57,3.85,.03);
// Cast brass scallop on the fluted front of the bar.
const crest=group(scene,0,-1.31,3.91);
const shellOutline=new THREE.Shape();
shellOutline.moveTo(-.09,-.15);
for(let i=0;i<=80;i++){
 const a=pi*(.06+.88*i/80),r=.29+.018*Math.cos(i/80*pi*14);
 shellOutline.lineTo(-Math.cos(a)*r*1.42,Math.sin(a)*r-.13);
}
shellOutline.lineTo(.09,-.15);shellOutline.quadraticCurveTo(0,-.19,-.09,-.15);
mesh(crest,new THREE.ExtrudeGeometry(shellOutline,{depth:.026,bevelSize:.008,bevelThickness:.008,bevelSegments:2}),gold);
for(let i=1;i<=7;i++){
 const a=pi*i/8;tube(crest,cream,[[0,-.13,.037],[-.18*Math.cos(a),.13*Math.sin(a)-.13,.042],[-.37*Math.cos(a),.27*Math.sin(a)-.13,.037]],.008);
}
box(scene,wood,29,.24,14,0,-2.61,2.0);
for(let z=-4.8;z<9;z+=.68)box(scene,deep,29,.012,.019,0,-2.482,z);
box(scene,gold,5.54,.105,4.95,0,-.105,0);
box(scene,teal,5.47,.112,4.87,0,-.05,0,.07);
perimeter(scene,aqua,5.47,4.87,-.036,0,.012,true);
box(scene,gold,4.69,.095,1.26,0,-.11,3.12,.10);
box(scene,deep,4.63,.098,1.20,0,-.075,3.12,.09);
perimeter(scene,gold,4.69,1.26,-.019,3.12,.043);
perimeter(scene,neon,4.65,1.23,-.025,3.12,.014,true);
const railZ=-3.89;
for(let i=-6;i<=6;i++){
 const x=i*1.65;box(scene,wood,.1,1.48,.12,x,-.55,railZ);
 box(scene,gold,.13,.12,.15,x,.14,railZ);box(scene,crystal,1.52,.71,.035,x+.825,-.38,railZ);
}
box(scene,wood,22,.115,.16,0,.22,railZ);
luminous(scene,neon,[[-11,.24,railZ+.09],[0,.24,railZ+.09],[11,.24,railZ+.09]],.025);

function palm(x:number,z:number,h:number,lean:number){
 const p=group(scene,x,-2.49,z),crown=V(lean,h,.06);
 tube(p,wood,[[0,0,0],[lean*.07,h*.29,0],[lean*.42,h*.68,-.09],crown.toArray()],.16);
 for(let i=0;i<12;i++){
  const a=i*2.399, reach=1.55+(i%3)*.23, rise=.54+(i%2)*.42;
  const radial=V(Math.cos(a),0,Math.sin(a)),side=V(-Math.sin(a),0,Math.cos(a));
  const point=(t:number)=>crown.clone().addScaledVector(radial,reach*t).add(V(0,Math.sin(t*pi)*rise-.56*t,0));
  tube(p,green,[0,.25,.5,.75,1].map(t=>point(t).toArray()),.022);
  const verts:number[]=[];
  for(let j=1;j<15;j++)for(const sign of [-1,1]){
   const t=j/16,base=point(t),w=.04+.33*Math.sin(pi*t)**.65;
   const mid=base.clone().addScaledVector(side,sign*w*.48).addScaledVector(radial,.07);mid.y+=.045;
   const tip=base.clone().addScaledVector(side,sign*w).addScaledVector(radial,.29);tip.y-=.15;
   const end=point(t+.075);
   for(const v of [base,mid,end,mid,tip,end])verts.push(v.x,v.y,v.z);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.computeVertexNormals();
  const m=i%3?green:darkLeaf;m.side=THREE.DoubleSide;mesh(p,g,m);
 }
 for(let i=0;i<3;i++)oval(p,wood,lean+.12*Math.cos(i*2),h-.1,.16*Math.sin(i*2),.14,.19,.14);
}
palm(-4.0,-4.7,5.25,.58);palm(4.22,-5.7,5.90,-.65);

function label(p:THREE.Object3D,words:string,x:number,y:number,z:number,w:number,h:number,ink:string,font:string){
 const map=texture(1024,168,c=>{c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.font=font;c.fillText(words,512,89,985);});
 const o=mesh(p,new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.4}),x,y,z);o.castShadow=false;return o;
}
// Resort marquee: dimensional porcelain letters hand-bent from continuous tubing.
const sign=group(scene,0,.60,-3.73);sign.rotation.x=-.12;
for(const x of [-.94,.94])cyl(sign,gold,x,-.25,0,.032,.04,.86);
box(sign,gold,2.83,.97,.15,0,.20,0,.12);box(sign,deep,2.76,.90,.16,0,.20,.02,.12);
const script=group(sign,-1.04,-.025,.13);script.scale.set(.85,.85,.85);
const letters=[
 [[.58,.60],[.46,.72],[.20,.62],[.04,.37],[.06,.16],[.25,.12],[.55,.32]],
 [[.49,.26],[.62,.43],[.75,.44],[.76,.29],[.62,.19],[.56,.25],[.69,.39],[.83,.35],[.91,.40]],
 [[.82,.22],[.92,.48],[1.04,.52],[.99,.39],[1.12,.40]],
 [[1.41,.43],[1.28,.45],[1.12,.30],[1.14,.21],[1.28,.26],[1.42,.43],[1.36,.24],[1.43,.22],[1.56,.33]],
 [[1.64,.42],[1.55,.23],[1.62,.22],[1.78,.34],[1.99,.61],[2.02,.71],[1.94,.68],[1.79,.43],[1.73,.23],[1.82,.18],[2.12,.32]]
];
for(const path of letters)luminous(script,ivory,path.map(([x,y])=>[x,y,0]),.025);
oval(script,ivory,1.69,.55,0,.033,.033,.033);
label(sign,'S U N S E T    B E A C H    C L U B',0,-.132,.11,1.95,.16,'#ffe2b8','bold 103px Georgia');
for(const x of [-1.22,1.22])oval(sign,gold,x,.21,.12,.032,.032,.018);

// Flamingo lamp and tiered macaron service on opposite bar wings.
const flamingo=group(scene,-2.86,-.16,-2.90);
cyl(flamingo,gold,0,.045,0,.31,.34,.09);
for(const x of [-.08,.065])cyl(flamingo,gold,x,.28,0,.015,.018,.46);
luminous(flamingo,neon,[[-.35,.68,0],[-.12,.50,0],[.09,.52,0],[.21,.63,0],[.14,.81,0],[.10,1.01,0],[.21,1.10,0],[.36,1.05,0],[.40,.96,0]],.038);
luminous(flamingo,neon,[[-.35,.68,0],[-.14,.68,0],[.03,.61,0],[.12,.64,0]],.031);
const stand=group(scene,2.84,-.17,-2.93);cyl(stand,gold,0,.56,0,.027,.045,1.12);
const shell=[material('#e6929a'),material('#8fb591'),material('#bd97cb'),material('#f2b16b')];
for(let k=0;k<2;k++){
 const y=.20+k*.46,r=.45-k*.12;cyl(stand,gold,0,y,0,r,r*.87,.065);cyl(stand,cream,0,y+.037,0,r*.97,r,.027);
 for(let j=0;j<5-k;j++){const a=j*2*pi/(5-k),x=Math.cos(a)*r*.62,z=Math.sin(a)*r*.62;
 oval(stand,shell[(j+k)%4],x,y+.087,z,.094,.044,.094);cyl(stand,cream,x,y+.116,z,.085,.085,.026);oval(stand,shell[(j+k)%4],x,y+.148,z,.094,.048,.094);}
}
oval(stand,gold,0,1.14,0,.068,.08,.068);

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
const stepX=1.34,stepZ=1.18;
const layout:(number[]|'gift'|'cloche'|null)[]=[
 [0,4,-1,4,0], 'gift',[1,1,6,6,-1,1], 'cloche',
 [5,2,5,-1,2], [3,-1,3,7],null,[4,4,-1,0,4],
 'cloche',[1,1,-1,6],[1,-1,1,-1,6], 'gift',
 [7,-1,7,3,-1],null,[2,5,-1,-1,5],[6,6,4,-1,4]
];
let active!:THREE.Group;
layout.forEach((item,i)=>{
 const x=(i%4-1.5)*stepX,z=(Math.floor(i/4)-1.5)*stepZ;
 box(scene,deep,1.18,.036,.93,x,.026,z,.08);
 if(i===9){perimeter(group(scene,x,0,z),gold,1.25,1,.063,0,.027);perimeter(group(scene,x,0,z),aqua,1.23,.99,.093,0,.022,true);}
 if(Array.isArray(item)){const o=tray(scene,item,x,i===9?.28:.055,z);if(i===9)active=o;}
 else if(item==='gift')gift(group(scene,x,.048,z));else if(item==='cloche')cloche(group(scene,x,.048,z));
});
for(const [i,items] of [[0,4,0,-1,4],[1,6,-1,1,6],[2,7,2,-1,7]].entries())tray(scene,items,(i-1)*1.42,-.015,3.12);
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
const hud=document.createElement('canvas');hud.setAttribute('aria-label','L5 落日海滩吧 · 目标与道具');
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
 pill(margin,margin,128*s,31*s);text('L5',margin+21*s,margin+15.5*s,12,'#9e5148','800');text('落日海滩吧',margin+79*s,margin+15.5*s,13);
 for(const [i,it] of ['sound','reset'].entries()){const x=w-margin-(2-i)*32*s-(1-i)*7*s;pill(x,margin,32*s,32*s);icon(x+16*s,margin+16*s,it,'#725a60');}
 const goalW=220*s,gx=(w-goalW)/2,gy=margin+45*s;
 pill(gx,gy,goalW,30*s);['glass','cup','cake','gift'].forEach((it,i)=>{const x=gx+(15+55*i)*s;
 icon(x,gy+15*s,it,['#b94669','#278584','#a06949','#b54e74'][i]);text(i===3?'×2':'0/2',x+24*s,gy+15.5*s,11);});
 const bw=Math.min(88*s,(w-margin*2-18*s)/4),total=bw*4+18*s,by=h-margin-34*s;
 ['撤回','碎盘锤','换一批','清整列'].forEach((name,i)=>{const x=(w-total)/2+i*(bw+6*s);pill(x,by,bw,34*s);icon(x+18*s,by+17*s,['undo','hammer','swap','column'][i],'#9f6260');text(name,x+bw*.64,by+17*s,12);});
}
const pitch=THREE.MathUtils.degToRad(43);
let cameraDistance=16, cameraYaw=0, requestedYaw=0;
function poseCamera(){
 const reach=cameraDistance*Math.cos(pitch);
 camera.position.set(reach*Math.sin(cameraYaw),cameraDistance*Math.sin(pitch),-.55+reach*Math.cos(cameraYaw));
 camera.lookAt(0,0,-.55);
 seaCamera.position.x=.8*Math.sin(cameraYaw);
 seaCamera.rotation.order='YXZ';seaCamera.rotation.y=cameraYaw*.19;
}
canvas.style.touchAction='none';
canvas.addEventListener('pointermove',e=>{
 requestedYaw=THREE.MathUtils.clamp(e.clientX/canvas.clientWidth*2-1,-1,1)*.048;
});
for(const event of ['pointerleave','pointercancel','pointerup'])canvas.addEventListener(event,()=>{requestedYaw=0;});
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight,aspect=w/h,dpr=Math.min(window.devicePixelRatio||1,1.65);
 renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);
 camera.aspect=seaCamera.aspect=aspect;
 cameraDistance=Math.max(16.4,6.42/(2*Math.tan(19*pi/180)*aspect)+1.38);
 camera.setViewOffset(w,h,0,-h*.09,w,h);camera.updateProjectionMatrix();
 seaCamera.position.set(0,2.15,6);seaCamera.rotation.x=-.234;seaCamera.updateProjectionMatrix();
 poseCamera();paintHud(w,h,dpr);
}
resize();window.addEventListener('resize',resize);
let first=true;
function frame(ms:number){
 cameraYaw+=(requestedYaw-cameraYaw)*.08;poseCamera();
 const t=ms*.001;clock.value=t;active.position.y=.28+.025*Math.sin(t*1.45);spark.position.copy(arcPoint((t*.62)%1));
 renderer.clear();renderer.render(coast,seaCamera);renderer.clearDepth();renderer.render(scene,camera);
 if(first){if(gl!.getError()!==gl!.NO_ERROR)throw new Error('WebGL error during first frame');(window as any).__conceptReady = true;first=false;}
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
