import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('This terrace requires WebGL2.');
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.setClearColor(0xb5a1ce);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(27, 1, .1, 200);
const hud = document.createElement('canvas');
hud.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
document.body.appendChild(hud);
const ui = hud.getContext('2d')!;
canvas.style.touchAction = 'none';
const tau = Math.PI * 2;
let seed = 3109;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const cream = '#fff0d6', gold = '#e5ad65', mint = '#93e0cc';
const world = new THREE.Group();
scene.add(world);
const bands = new Uint8Array(32 * 4);
for (let i = 0; i < 32; i++) {
  const tone = i < 13 ? 89 : i < 23 ? 178 : 246;
  bands.set([tone, tone, tone, 255], i * 4);
}
const gradient = new THREE.DataTexture(bands, 32, 1);
gradient.minFilter = gradient.magFilter = THREE.LinearFilter;
gradient.needsUpdate = true;
const toon = new THREE.MeshToonMaterial({ gradientMap: gradient });
toon.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float edge = 1.0-smoothstep(0.045,0.31,abs(dot(normal, normalize(vViewPosition))));
    outgoingLight=mix(outgoingLight,vec3(.102,.025,.085),edge*.30);
    #include <opaque_fragment>`);
};
const flat = new THREE.MeshBasicMaterial();
scene.add(new THREE.HemisphereLight('#ffefe6','#e4c4e6',1.15));
const key = new THREE.DirectionalLight('#fff3dc',1.65);
key.position.set(-5,11,-3); scene.add(key);

// Collect opaque ceramic and confectionery details into shared GPU batches.
const geometries = new Map<string,THREE.BufferGeometry>();
function geo(key:string, make:()=>THREE.BufferGeometry) {
  let geometry=geometries.get(key);
  if (!geometry) { geometry=make(); geometries.set(key,geometry); }
  return geometry;
}
const ball = new THREE.SphereGeometry(1,20,14);
const unit = new THREE.CylinderGeometry(1,1,1,32);
const batches = new Map<string,{g:THREE.BufferGeometry,m:THREE.Material, matrices:THREE.Matrix4[], colors:THREE.Color[]}>();
const pose = new THREE.Object3D();
function part(g:THREE.BufferGeometry,c:string,x:number,y:number,z:number,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0,m:THREE.Material=toon) {
  const id=g.uuid+m.uuid;
  if(!batches.has(id)) batches.set(id,{g,m,matrices:[],colors:[]});
  pose.position.set(x,y,z); pose.rotation.set(rx,ry,rz); pose.scale.set(sx,sy,sz); pose.updateMatrix();
  const b=batches.get(id)!; b.matrices.push(pose.matrix.clone()); b.colors.push(new THREE.Color(c));
}
function egg(c:string,x:number,y:number,z:number,a:number,b:number,d:number,rz=0) { part(ball,c,x,y,z,a,b,d,0,0,rz); }
function box(c:string,x:number,y:number,z:number,w:number,h:number,d:number,r=.08,ry=0) {
  const g=geo([w,h,d,r].join('/'),()=>new RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2,h/2,d/2)));
  part(g,c,x,y,z,1,1,1,0,ry);
}
function cyl(c:string,x:number,y:number,z:number,a:number,b:number,h:number,n=32) {
  if(a===b && n===32) part(unit,c,x,y,z,a,h,a);
  else part(geo('c'+[a,b,h,n],()=>new THREE.CylinderGeometry(a,b,h,n)),c,x,y,z);
}
function tor(c:string,x:number,y:number,z:number,r:number,t:number,sx=1,sz=1) {
  part(geo('t'+[r,t],()=>new THREE.TorusGeometry(r,t,8,40)),c,x,y,z,sx,sz,1,Math.PI/2);
}
function wire(c:string,coords:number[][],r:number,glow=false) {
  const path = new THREE.CatmullRomCurve3(coords.map(p=>new THREE.Vector3(...p as [number,number,number])));
  part(new THREE.TubeGeometry(path,Math.max(14,coords.length*5),r,7,false),c,0,0,0,1,1,1,0,0,0,glow?flat:toon);
}
function badgeTexture(paint:(c:CanvasRenderingContext2D)=>void,size=256) {
  const s=document.createElement('canvas'); s.width=s.height=size;
  paint(s.getContext('2d')!);
  const t=new THREE.CanvasTexture(s); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function sticker(t:THREE.Texture,x:number,y:number,z:number,w:number,d:number){
  const m=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false});
  const p=new THREE.Mesh(new THREE.PlaneGeometry(w,d),m); p.rotation.x=-Math.PI/2; p.position.set(x,y,z); world.add(p);
}
const shadow=badgeTexture(c=>{
  const g=c.createRadialGradient(128,128,25,128,128,128);g.addColorStop(0,'rgba(105,46,95,.32)');g.addColorStop(.75,'rgba(105,46,95,.19)');g.addColorStop(1,'rgba(105,46,95,0)');c.fillStyle=g;c.fillRect(0,0,256,256);
});

// Hand-painted horizon detail, projected with the animated water onto a curved backdrop.
const scenery=document.createElement('canvas'); scenery.width=2048; scenery.height=640;
const art=scenery.getContext('2d')!;
function shape(points:number[][],color:string){
  art.beginPath(); points.forEach(([x,y],i)=>i?art.lineTo(x,y):art.moveTo(x,y));art.closePath();art.fillStyle=color;art.fill();
}
function cloud(x:number,y:number,s:number) {
  art.save();art.translate(x,y);art.scale(s,s);
  art.beginPath(); art.moveTo(-118,8);art.bezierCurveTo(-112,2,-100,0,-86,1);art.bezierCurveTo(-86,-13,-63,-21,-49,-13);
  art.bezierCurveTo(-41,-47,-1,-52,15,-30);art.bezierCurveTo(30,-35,48,-26,49,-13);
  art.bezierCurveTo(70,-18,83,-10,84,-5);art.quadraticCurveTo(112,-4,125,6);art.bezierCurveTo(68,14,-79,14,-118,8);
  const g=art.createLinearGradient(0,-45,0,13);g.addColorStop(0,'#fff1d0');g.addColorStop(.6,'#ffd1ce');g.addColorStop(1,'#e5abc8');art.fillStyle=g;art.fill();
  art.restore();
}
for(const [x,y,s] of [[100,120,1.35],[475,83,.86],[770,120,.64],[1225,90,.76],[1460,144,.72],[1860,100,1.65],[875,148,.37],[1100,55,.29]])cloud(x,y,s);
function palm(x:number,y:number,h:number,lean:number,col:string){
  art.save();art.translate(x,y);art.scale(h/150,h/150);
  art.fillStyle=col;art.beginPath();art.moveTo(-5,0);art.quadraticCurveTo(lean*.1,-72,lean,-150);art.quadraticCurveTo(lean+2,-77,5,0);art.fill();
  for(let i=0;i<11;i++){
    const dir=i%2?1:-1, span=dir*(30+(i%6)*12), rise=-48+(i%5)*14;
    const frond=(t:number)=>[lean+span*t,-150+rise*t+48*t*t-38*Math.sin(Math.PI*t)];
    art.strokeStyle=col;art.lineWidth=2.3;art.beginPath();
    for(let j=0;j<=24;j++){const [a,b]=frond(j/24);j?art.lineTo(a,b):art.moveTo(a,b);}art.stroke();
    for(let j=1;j<18;j++){const t=j/18,[a,b]=frond(t),[e,f]=frond(t+.07),len=14*Math.sin(Math.PI*t)+2;
      shape([[a,b],[e+dir*5,f+len],[e,f]],col);}
  }art.restore();
}
shape([[0,190],[0,159],[170,147],[320,165],[460,155],[700,182],[815,190]],'#b99bc1');
shape([[1210,190],[1340,177],[1430,174],[1505,154],[1610,166],[1770,148],[2048,154],[2048,191]],'#c4a2c4');
for(const [x,h,l] of [[644,70,18],[675,43,-8],[1370,61,-17],[1395,40,6],[350,106,24],[1660,94,-18]])palm(x,184,h,l,'#ac91b1');
// Feathery overhanging fronds frame the sky at either side of the portrait crop.
for (const side of [-1, 1]) {
  art.save(); art.translate(1024 + side * 363, -6); art.scale(-side, 1);
  for (let j = 0; j < 5; j++) {
    const dx = 42 + j * 22, dy = 109 - j * 22;
    const spine = (t:number) => [dx*t, dy*t + 17*t*t - 13*Math.sin(Math.PI*t)];
    art.strokeStyle = '#b097bd'; art.lineWidth = 2;
    art.beginPath(); art.moveTo(0,0); art.quadraticCurveTo(dx*.55,dy*.30,dx,dy+17); art.stroke();
    for (let k=2;k<18;k++) {
      const t=k/18,[x,y]=spine(t),[a,b]=spine(t+.065),len=18*Math.sin(Math.PI*t);
      shape([[x,y],[a+len*.4,b+len],[a,b]],'#b097bd');
      shape([[x,y],[a+len*.7,b-len*.48],[a,b]],'#b7a1c4');
    }
  }
  art.restore();
}
function sail(x:number,y:number,s:number) {
  art.save();art.translate(x,y);art.scale(s,s);shape([[-11,0],[14,0],[9,4],[-7,4]],'#946f9e');
  shape([[0,-25],[0,-2],[-10,-2]],'#ffefcf');shape([[2,-19],[11,-2],[2,-2]],'#e99fb2');art.restore();
}
sail(1152,213,.92);sail(890,202,.47);sail(812,235,.9);
const detail=new THREE.CanvasTexture(scenery);detail.colorSpace=THREE.NoColorSpace;
const horizon=new THREE.ShaderMaterial({side:THREE.DoubleSide,depthWrite:false,uniforms:{
  clock:{value:0}, resolution:{value:new THREE.Vector2()},paint:{value:detail},portrait:{value:1}
},vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
uniform float clock,portrait;uniform vec2 resolution;uniform sampler2D paint;
float hash(vec2 p){return fract(sin(dot(p,vec2(42.7,113.1)))*4375.545);}
void main(){
 vec2 uv=gl_FragCoord.xy/resolution;float y=1.-uv.y;
 vec2 p=vec2((uv.x-.5)*resolution.x/resolution.y,y);
 float hor=.207; vec2 q=p-vec2(.024,.171);float r=length(q);
 vec3 sky=mix(vec3(.67,.59,.84),vec3(.97,.69,.81),smoothstep(-.02,.13,y));
 sky=mix(sky,vec3(1.,.845,.71),smoothstep(.12,hor,y));
 sky+=vec3(.065,.036,.006)*exp(-r*10.);
 for(int i=0;i<3;i++){float a=.081+float(i)*.017; sky=mix(sky,vec3(1.,.90,.78),.48*(1.-smoothstep(.0003,.0014,abs(r-a))));}
 float disk=1.-smoothstep(.062,.063,r);
 float bands=mix(1.,smoothstep(.16,.32,fract((y-.163)*167.)),smoothstep(.156,.181,y));
 sky=mix(sky,mix(vec3(1.,.93,.69),vec3(.95,.40,.63),smoothstep(.11,.226,y)),disk*bands);
 float depth=max(0.,y-hor);vec3 sea=mix(vec3(.94,.71,.78),vec3(.48,.81,.84),smoothstep(0.,.10,depth));
 float row=floor(depth*830.);float jitter=hash(vec2(row,31.));
 float shine=pow(max(0.,sin(p.x*(74.+jitter*90.)+row*1.7+clock*(.4+jitter))),4.);
 sea+=vec3(.12,.09,.09)*shine*(.3+.7*jitter);
 float reflection=exp(-abs(p.x-.024+sin(row*2.+clock*.65)*.008)/(.022+depth*.27));
 sea=mix(sea,vec3(1.,.88,.69),reflection*(.36+.53*shine));
 vec2 cell=vec2(p.x*37.,depth*137.); vec2 id=floor(cell);vec2 star=fract(cell)-.5;
 float glint=max(0.,1.-abs(star.x)*5.-abs(star.y)*9.)+max(0.,1.-abs(star.x)*25.-abs(star.y)*2.4);
 sea=mix(sea,vec3(1.,.97,.82),clamp(glint,0.,1.)*step(.78,hash(id))* (.65+.35*sin(clock*1.4+id.y)));
 vec3 color=mix(sky,sea,smoothstep(hor-.0007,hor+.0007,y));
 vec2 tuv=vec2(.5+p.x*.70,1.-(y/hor)*190./640.);
 vec4 a=texture2D(paint,tuv);color=mix(color,a.rgb,a.a*step(0.,tuv.x)*step(tuv.x,1.));
 gl_FragColor=vec4(color,1.);
}`});
const cyc=new THREE.Mesh(new THREE.CylinderGeometry(62,62,400,96,1,true),horizon);
cyc.renderOrder=-10;scene.add(cyc);

// The bowed back edge follows the rail. Terrazzo chips sit flush with its top.
const boardD=7.52, rear=-boardD/2-.65;
function railZ(x:number){return rear+.009*x*x;}
const slab=new THREE.Shape();
slab.moveTo(-16,-railZ(-16));slab.quadraticCurveTo(0,-rear+2.304,16,-railZ(16));slab.lineTo(16,-14);slab.lineTo(-16,-14);slab.closePath();
const deck=new THREE.ExtrudeGeometry(slab,{depth:.28,bevelEnabled:false,curveSegments:64});
deck.rotateX(-Math.PI/2);part(deck,'#dcc4da',0,-.33,0);
const chip = new THREE.CylinderGeometry(1,1,1,5);
for(let i=0;i<1300;i++){const x=random()*30-15,z=rear+random()*17;
  if(z<railZ(x)+.08)continue;const r=.014+random()*.052;
  part(chip,['#eab9ca','#c6b3d4','#f8e3d3','#abd3cd'][i%4],x,-.047,z,r,.004,r*.57,0,random()*tau);
}
const railLine=(height:number)=>Array.from({length:41},(_,i)=>{const x=(i-20)*.75;return [x,height,railZ(x)];});
wire('#c99ab7',railLine(.04),.115);wire('#f5cecb',railLine(.45),.11);wire('#ffe4a4',railLine(.495),.053,true);
wire('#a8eee1',railLine(.085),.037,true);
for(let i=-22;i<=22;i++){const x=i*.66,z=railZ(x);
  cyl('#d4a8c0',x,.22,z,.052,.068,.38);egg(cream,x,.46,z,.105,.095,.105);
  wire('#f1d6e2',[[x,.36,z],[x+.16,.19,railZ(x+.16)],[x+.33,.13,railZ(x+.33)],[x+.50,.19,railZ(x+.50)],[x+.66,.36,railZ(x+.66)]],.044);
}
box('#af8ea9',0,.055,0,8.3,.21,7.65,.18);
box('#91ccc5',0,.17,0,8.32,.19,7.68,.18);
box('#fce2cc',0,.268,0,8.28,.105,7.64,.19);
box('#ddbdcf',0,.319,0,8.12,.10,7.49,.17);
for(let i=-19;i<=19;i++)box(i%2?'#eed3d3':'#b9d5d0',i*.202,.188,3.834,.196,.095,.019,.01);
const slotX=.519,slotZ=.405;
function cell(i:number){return {x:(i%4-1.5)*2.01,z:(Math.floor(i/4)-1.5)*1.85};}
function tray(x:number,z:number,y:number){
  box('#bc98a7',x+.021,y+.04,z+.042,1.87,.12,1.62,.13);
  box('#ecc491',x,y+.083,z,1.86,.148,1.62,.16);
  box('#fff0df',x,y+.146,z,1.83,.17,1.59,.15);
  box('#f2dccc',x,y+.221,z,1.70,.052,1.46,.09);
  for(let j=0;j<6;j++){const a=x+(j%3-1)*slotX,b=z+(Math.floor(j/3)-.5)*slotZ*1.52;
    cyl('#e6c2ad',a,y+.252,b,.239,.242,.012);cyl('#d2adbb',a,y+.263,b,.207,.207,.009);
    tor('#ffefd5',a,y+.267,b,.220,.016);
  }
}
const flavors=['rose_martini','blue_mojito','peach_bellini','violet_fizz','berry_cake','caramel_pudding','matcha_mousse','choco_cupcake'] as const;
type Flavor=typeof flavors[number];
const syrup=['#f279a3','#49c4cb','#ffab67','#af88db'];
function berry(x:number,y:number,z:number,r:number){
  egg('#de4e70',x,y,z,r,r*1.15,r*.93,-.2);
  for(let k=0;k<4;k++){const a=k*1.57+.5;egg('#ffd49e',x+r*.87*Math.cos(a),y+.014,z+r*.82*Math.sin(a),r*.093,r*.17,r*.09);}
  for(let k=0;k<3;k++)part(ball,'#76b498',x+.027*Math.cos(k*2.1),y+r,z+.027*Math.sin(k*2.1),.047,.014,.021,0,-k*2.1);
}
function citrus(x:number,y:number,z:number,r:number,lime:boolean){
  const citrusColor=lime?'#92c654':'#f7a451';
  const angle=-.82;
  for(const [radius,depth,col] of [[r,.042,citrusColor],[r*.86,.046,'#fff2bc'],[r*.72,.05,lime?'#d0e781':'#ffbd69']] as const)
    part(unit,col,x,y,z,radius,depth,radius,angle);
  for(let k=0;k<6;k++){const a=k*tau/6;
    const dx=Math.cos(a)*r*.68,dz=Math.sin(a)*r*.68;
    wire('#fff2cb',[[x,y+.020,z-.019],[x+dx,y+.020+dz*.731,z-.019+dz*.682]],.0045);
  }
}
function drink(x:number,y:number,z:number,k:number){
  const stem=k===0||k===2,top=k===2?.165:.214,base=k===0?.047:k===2?.091:.149;
  const bottom=y+(stem?.15:.036),h=k===0?.218:k===2?.335:.306;
  if(stem){cyl('#b8c2cc',x,y+.027,z,.128,.143,.036);cyl('#f5e6dd',x,y+.101,z,.033,.047,.138);}
  cyl('#b4c8d4',x,bottom+h/2,z,top,base,h);
  cyl(syrup[k],x,bottom+h*.59,z,top*1.008,base+(top-base)*.19+.003,h*.80);
  tor('#fff0e8',x,bottom+h,z,top,.014);
  cyl(syrup[k],x,bottom+h+.004,z,top*.93,top*.93,.008);
  egg('#fff6e5',x-.092,bottom+h*.82,z+.123,.018,.059,.015,-.25);
  if(k===0){wire('#dbb378',[[x-.12,bottom+h+.025,z-.051],[x+.19,bottom+h+.07,z+.021]],.008);berry(x+.105,bottom+h+.066,z+.015,.056);}
  if(k===1||k===3){
    for(let j=0;j<2;j++)box('#d5f4ee',x+(j-.5)*.135,bottom+h+.014,z+.03*(j?1:-1),.103,.053,.095,.021,j*.72+.1);
    wire(k===3?'#eca7cf':'#e7b17f',[[x+.105,bottom+h-.023,z-.07],[x+.15,bottom+h+.158,z-.094]],.014);
    if(k===1)citrus(x-.104,bottom+h+.055,z-.095,.105,true);
    else {for(let j=0;j<3;j++)egg('#78629d',x-.12+j*.044,bottom+h+.032,z-.064+(j%2)*.04,.04,.04,.04);}
  }
  if(k===2)citrus(x-.083,bottom+h+.057,z-.039,.094,false);
}
function cake(x:number,y:number,z:number,k:number){
  cyl(cream,x,y+.018,z,.226,.216,.035);
  if(k===4||k===6){
    const colors=k===4?['#d58a87','#fff0d9','#ed96ac','#ffc0cc']:['#b99669','#f6e7c3','#8dc28c','#b6db9e'];
    for(let j=0;j<4;j++)box(colors[j],x,y+.063+j*.062,z,.375,.071,.346,.025);
    egg(cream,x-.027,y+.306,z,.112,.066,.097);
    if(k===4)berry(x+.035,y+.37,z-.015,.082);
    else {part(ball,'#519b75',x+.032,y+.353,z-.013,.094,.025,.041,-.25,-.72);box('#b48263',x-.082,y+.345,z-.075,.049,.13,.031,.009,-.32);}
  } else if(k===5){
    cyl('#e7ae64',x,y+.152,z,.148,.205,.241,14);cyl('#b96f48',x,y+.273,z,.153,.159,.049,14);
    egg('#fff0d5',x,y+.313,z,.09,.05,.078);egg('#ec7488',x+.046,y+.357,z-.01,.053,.052,.05);
  }else{
    cyl('#d798a4',x,y+.115,z,.192,.145,.19,14);
    for(let j=0;j<14;j++){const a=j*tau/14;egg('#f3c1c2',x+.165*Math.cos(a),y+.12,z+.165*Math.sin(a),.019,.077,.019);}
    egg('#8b594d',x,y+.231,z,.20,.126,.196);
    for(let j=0;j<7;j++){const a=j*tau/7;egg('#a66b62',x+.108*Math.cos(a),y+.293,z+.108*Math.sin(a),.083,.073,.083);}
    egg('#bc8174',x,y+.343,z,.105,.095,.106);berry(x+.012,y+.421,z,.062);
  }
}
function serve(x:number,z:number,y:number,order:(Flavor|null)[]){
  tray(x,z,y);order.forEach((f,j)=>{if(!f)return;const k=flavors.indexOf(f);
    const a=x+(j%3-1)*slotX,b=z+(Math.floor(j/3)-.5)*slotZ*1.52;
    if(k<4)drink(a,y+.267,b,k);else cake(a,y+.267,b,k);
  });
}
function gift(x:number,z:number,y:number){
  sticker(shadow,x+.04,y+.006,z+.06,1.83,1.57);
  box('#d686a3',x,y+.24,z,1.33,.47,1.13,.092);
  box('#f6afc4',x,y+.50,z,1.41,.18,1.20,.085);
  box('#ffe4bd',x,y+.596,z,.218,.02,1.2,.009);
  box('#eb85aa',x,y+.61,z,1.40,.031,.20,.012);
  box('#f7cba9',x,y+.261,z+.57,.217,.49,.035,.014);
  for(const side of [-1,1]){
    const path=new THREE.CubicBezierCurve3(new THREE.Vector3(x,y+.66,z),new THREE.Vector3(x+side*.64,y+1.17,z-.07),new THREE.Vector3(x+side*.70,y+.50,z-.32),new THREE.Vector3(x,y+.66,z));
    const pos:number[]=[],idx:number[]=[];
    for(let i=0;i<=28;i++){const p=path.getPoint(i/28);for(const d of [-1,0,1])pos.push(p.x,p.y+(d===0?.018:0),p.z+d*.09);if(i<28)for(let j=0;j<2;j++){const n=i*3+j;idx.push(n,n+3,n+1,n+1,n+3,n+4);}}
    const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));b.setIndex(idx);b.computeVertexNormals();
    const mat=toon.clone();mat.side=THREE.DoubleSide;mat.color.set('#e577a2');world.add(new THREE.Mesh(b,mat));
    const edge=Array.from({length:13},(_,i)=>{const p=path.getPoint(i/12);return [p.x,p.y,p.z+.09];});wire('#ffc6bb',edge,.014);
    wire('#e78bac',[[x,y+.65,z],[x+side*.17,y+.65,z+.20],[x+side*.35,y+.614,z+.43]],.058);
  }egg('#ffbdc6',x,y+.68,z,.123,.101,.11);
}
const seal=badgeTexture(c=>{c.fillStyle='#b97853';c.beginPath();c.arc(128,128,123,0,tau);c.fill();c.fillStyle='#ffd991';c.beginPath();c.arc(128,123,113,0,tau);c.fill();c.strokeStyle='#fff1c7';c.lineWidth=6;c.beginPath();c.arc(128,123,97,0,tau);c.stroke();c.fillStyle='#81516a';c.font='bold 153px Georgia';c.textAlign='center';c.fillText('2',128,173);});
const crystal=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:`varying vec3 N,V;void main(){vec4 p=modelViewMatrix*vec4(position,1.);N=normalMatrix*normal;V=-p.xyz;gl_Position=projectionMatrix*p;}`,fragmentShader:`varying vec3 N,V;void main(){float f=pow(1.-max(0.,dot(normalize(N),normalize(V))),1.6);gl_FragColor=vec4(mix(vec3(.77,.91,.95),vec3(.98,.91,1.),f),.31+.59*f);}`});
function cloche(x:number,z:number,y:number){
  cyl('#bf93ac',x,y+.062,z,.711,.67,.115);cyl('#f5d5ac',x,y+.13,z,.697,.70,.06);
  cyl('#bda6ca',x,y+.163,z,.62,.62,.035);
  for(const s of [-1,1])cake(x+s*.205,y+.18,z+.018,s<0?4:6);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,40,24,0,tau,0,Math.PI/2),crystal);
  dome.scale.set(.642,.738,.642);dome.position.set(x,y+.175,z);world.add(dome);
  tor('#f6e1b9',x,y+.177,z,.644,.03);cyl(gold,x,y+.937,z,.076,.096,.072);egg('#f8d59b',x,y+1.022,z,.107,.096,.107);
  wire('#fff6f2',[[x-.497,y+.48,z+.313],[x-.445,y+.62,z+.304],[x-.352,y+.73,z+.295]],.024);
  sticker(seal,x+.32,y+.71,z+.444,.44,.44);
}
const layout:(number[]|'gift'|'dome'|null)[]=[
  [4,4,-1,4,0,-1],[1,1,6,1,-1,6],'gift',[2,2,-1,5,5,2],
  'dome',[6,6,-1,6,3,3],[0,-1,0,4,0,-1],[7,7,5,7,-1,-1],
  [2,5,5,-1,5,-1],null,[3,3,-1,1,3,1],'dome',
  'gift',[4,-1,4,0,4,-1],[1,1,6,-1,6,-1],[7,2,-1,7,7,2]
];
const surface=.37;
function frame(x:number,y:number,z:number,w:number,d:number,r:number,c:string,t:number){
  const points:THREE.Vector2[]=[];
  for(let j=0;j<4;j++){const a=j*Math.PI/2;
    for(let i=0;i<=7;i++){const b=a+i*Math.PI/14;points.push(new THREE.Vector2((j===0||j===3?1:-1)*(w/2-r)+r*Math.cos(b),(j<2?1:-1)*(d/2-r)+r*Math.sin(b)));}}
  const curve=new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(v.x,0,v.y)),true);
  part(geo('frame'+[w,d,r,t],()=>new THREE.TubeGeometry(curve,100,t,8,true)),c,x,y,z,1,1,1,0,0,0,flat);
}
layout.forEach((v,i)=>{const {x,z}=cell(i);
  box('#eecba5',x,surface+.017,z,1.95,.052,1.72,.13);box('#c8a8bd',x,surface+.047,z,1.89,.047,1.66,.12);
  if(v==='gift')gift(x,z,.45);else if(v==='dome')cloche(x,z,.45);else if(v)serve(x,z,.45,v.map(n=>flavors[n]??null));
  else{box('#acccbc',x,.453,z,1.79,.047,1.53,.1);frame(x,.49,z,1.85,1.60,.15,'#ffe399',.047);frame(x,.50,z,1.74,1.49,.12,'#affff0',.034);
    box('#f9f6c8',x,.49,z,.50,.022,.072,.021);box('#f9f6c8',x,.49,z,.072,.022,.50,.021);
  }
});
const dockZ=5.14;
box('#bc98b2',0,.07,dockZ,6.98,.21,2.03,.16);box(mint,0,.181,dockZ,6.96,.15,2.04,.15);box('#f7dfce',0,.26,dockZ,6.88,.11,1.99,.15);
const hands=[[5,2,-1,2,-1,5],[0,4,0,-1,4,-1],[3,7,-1,7,-1,3]];
hands.forEach((v,i)=>serve((i-1)*2.24,dockZ,.33,v.map(n=>flavors[n]??null)));
const target=cell(9);
const transfer=new THREE.CubicBezierCurve3(new THREE.Vector3(-2.24,1,dockZ-.48),new THREE.Vector3(-2.8,2.1,3.30),new THREE.Vector3(-1,1.8,2.07),new THREE.Vector3(target.x,.56,target.z));
for(let j=0;j<=17;j++){const p=transfer.getPoint(j/17);const r=j%4===0?.056:.028;part(ball,'#fff0ae',p.x,p.y,p.z,r,r,r,0,0,0,flat);}
const pearl = new THREE.Mesh(new THREE.OctahedronGeometry(.083),new THREE.MeshBasicMaterial({color:'#fff9de'}));
scene.add(pearl);
for(const b of batches.values()){
 const instances=new THREE.InstancedMesh(b.g,b.m,b.colors.length);
 b.matrices.forEach((m,i)=>{instances.setMatrixAt(i,m);instances.setColorAt(i,b.colors[i]);});world.add(instances);
}

type Icon='sun'|'audio'|'reset'|'undo'|'hammer'|'swap'|'clear'|'gift'|'glass'|'slice'|'pudding';
function icon(id:Icon,x:number,y:number,size:number){
  ui.save();ui.translate(x,y);ui.scale(size/24,size/24);ui.lineWidth=1.65;ui.lineCap='round';ui.lineJoin='round';
  const line=(...v:number[])=>{ui.beginPath();ui.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)ui.lineTo(v[i],v[i+1]);ui.stroke();};
  const fill=(pts:number[],color:string)=>{ui.beginPath();ui.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)ui.lineTo(pts[i],pts[i+1]);ui.closePath();ui.fillStyle=color;ui.fill();ui.stroke();};
  const arc=(a:number,b:number,r:number,start:number,end:number)=>{ui.beginPath();ui.arc(a,b,r,start,end);ui.stroke();};
  ui.strokeStyle='#865774';
  if(id==='sun'){ui.fillStyle='#f4a08b';ui.beginPath();ui.arc(0,0,6,Math.PI,tau);ui.fill();ui.stroke();line(-9,1,9,1);line(-6,5,6,5);line(-3,8,3,8);for(let j=0;j<5;j++){const a=Math.PI+j*Math.PI/4;line(8*Math.cos(a),8*Math.sin(a),10*Math.cos(a),10*Math.sin(a));}}
  if(id==='audio'){fill([-9,-3,-5,-3,1,-8,1,8,-5,3,-9,3],'#d5bbd6');if(muted){line(5,-3,10,3);line(10,-3,5,3);}else{arc(0,0,6,-.7,.7);arc(0,0,10,-.7,.7);}}
  if(id==='reset'){arc(0,1,7,-1.98,3.8);line(-8,-7,-7,-2,-2,-4);}
  if(id==='undo'){ui.beginPath();ui.moveTo(7,7);ui.bezierCurveTo(13,-5,0,-6,-7,-3);ui.stroke();line(-2,-9,-8,-3,-2,1);}
  if(id==='hammer'){fill([-6,8,3,-4,6,-2,-3,10],'#e6b789');fill([-3,-6,1,-11,10,-4,6,1],'#e59bb1');}
  if(id==='swap'){line(-9,-4,8,-4,4,-8);line(9,4,-8,4,-4,8);}
  if(id==='clear'){for(let j=0;j<3;j++){ui.fillStyle=['#bba3cc','#ebabbf','#9fcfc6'][j];ui.fillRect(-6,-9+j*7,9,5);ui.strokeRect(-6,-9+j*7,9,5);}line(7,-8,7,8,10,5);}
  if(id==='gift'){fill([-8,-2,8,-2,8,8,-8,8],'#eca3bb');fill([-9,-5,9,-5,9,-1,-9,-1],'#ffd3cd');line(0,-5,0,8);arc(-3,-7,3,0,tau);arc(3,-7,3,0,tau);}
  if(id==='glass'){fill([-9,-7,9,-7,1,2,-1,2],'#ef91ad');line(0,2,0,9);line(-5,9,5,9);line(3,-6,7,-11);}
  if(id==='slice'){fill([-9,-2,2,-8,9,-3,9,7,-9,7],'#ef9fb2');fill([-9,-2,2,-8,9,-3,-2,2],'#ffe6d7');line(-8,4,8,4);ui.fillStyle='#d85f7b';ui.beginPath();ui.arc(1,-7,2.7,0,tau);ui.fill();}
  if(id==='pudding'){fill([-9,6,-5,-6,5,-6,9,6],'#efbf77');fill([-5,-6,5,-6,6,-3,-6,-3],'#c48567');line(-10,8,10,8);}
  ui.restore();
}
let width=1,height=1,scale=1,origin=0,muted=true,ready=false;
function pill(x:number,y:number,w:number,h:number,tint='#ffefe6'){
  ui.save();ui.shadowColor='rgba(102,60,99,.20)';ui.shadowBlur=7;ui.shadowOffsetY=3;
  const g=ui.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'#fffaf1');g.addColorStop(1,tint);ui.fillStyle=g;
  ui.beginPath();ui.roundRect(x,y,w,h,h/2);ui.fill();ui.shadowColor='transparent';ui.lineWidth=1.1;ui.strokeStyle='#bd94ae';ui.stroke();
  ui.strokeStyle='rgba(255,255,255,.85)';ui.beginPath();ui.roundRect(x+2.3,y+2.3,w-4.6,h-4.6,(h-4.6)/2);ui.stroke();ui.restore();
}
const font='"Microsoft YaHei","PingFang SC",sans-serif';
function label(value:string,x:number,y:number,size:number,weight=600,color='#704766'){
  ui.fillStyle=color;ui.font=weight+' '+size+'px '+font;ui.textBaseline='middle';ui.textAlign='center';ui.fillText(value,x,y);
}
function drawHUD(){
  ui.setTransform(1,0,0,1,0,0);ui.clearRect(0,0,hud.width,hud.height);
  const factor=hud.width/width;ui.setTransform(factor*scale,0,0,factor*scale,origin*factor,0);
  const bottom=height/scale;
  pill(15,16,185,39,'#f8dce4');icon('sun',35,35,21);
  label('L5',61,36,15,800);ui.fillStyle='#dab3bc';ui.fillRect(77,25,1,21);
  label('糖果落日露台',137,36,15,700);
  pill(312,16,37,37,'#f0dfea');pill(359,16,37,37,'#e7e1f1');icon('audio',330.5,34.5,19);icon('reset',377.5,34.5,19);
  pill(16,65,225,30,'#f7e5e7');
  (['glass','slice','pudding','gift'] as Icon[]).forEach((id,i)=>{const x=30+i*56;icon(id,x,79.7,18);label(i===3?'×2':'0/2',x+25,80,13,700);if(i<3){ui.fillStyle='#e4c8d4';ui.fillRect(x+40,72,1,15);}});
  (['撤回','碎盘锤','换一批','清整列']).forEach((s,i)=>{const x=14+i*97;const col=['#e1d8ef','#f3d9de','#d9e9de','#f4e4c8'][i];
    pill(x,bottom-67,92,43,col);icon((['undo','hammer','swap','clear'] as Icon[])[i],x+22,bottom-46,20);label(s,x+59,bottom-45,13,700);
  });
}
function resize(){
  width=Math.max(1,canvas.clientWidth);height=Math.max(1,canvas.clientHeight);
  const dpr=Math.min(window.devicePixelRatio||1,2);renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);
  hud.width=Math.round(width*dpr);hud.height=Math.round(height*dpr);
  scale=Math.min(width/412,height/820);origin=(width-scale*412)/2;
  camera.aspect=width/height;
  const span=Math.max(18.75,9.28/camera.aspect),dist=span/(2*Math.tan(27*Math.PI/360));
  // Keep the rail near 30% of the screen, independent of the device aspect.
  const aim=rear+.20*span/.866;
  camera.position.set(0,.45+dist*Math.sin(Math.PI/3),aim+dist*.5);
  camera.lookAt(0,.45,aim);camera.updateProjectionMatrix();
  horizon.uniforms.resolution.value.set(canvas.width,canvas.height);drawHUD();
}
let elapsed=0,last=performance.now();
canvas.addEventListener('pointerup',e=>{
  const x=(e.clientX-origin)/scale,y=e.clientY/scale;
  if(y>=15&&y<=54&&x>=311&&x<=350){muted=!muted;drawHUD();}
  if(y>=15&&y<=54&&x>=358&&x<=397){elapsed=0;drawHUD();}
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let shaderFailure=false;
renderer.debug.onShaderError=(ctx,program,vs,fs)=>{
  shaderFailure=true;console.error(ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));
};
resize();new ResizeObserver(resize).observe(canvas);
function render(now:number){
  if(!reduced.matches)elapsed+=Math.min((now-last)/1000,.08);
  last=now;horizon.uniforms.clock.value=elapsed;transfer.getPoint((elapsed*.30+.54)%1,pearl.position);pearl.rotation.y=elapsed;renderer.render(scene,camera);
  if(!ready&&!shaderFailure&&gl!.getError()===gl!.NO_ERROR&&!gl!.isContextLost()){ready=true;(window as any).__conceptReady = true;}
  requestAnimationFrame(render);
}
requestAnimationFrame(render);



