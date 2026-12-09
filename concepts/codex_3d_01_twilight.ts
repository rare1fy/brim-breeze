import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })!;
const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;
document.documentElement.style.cssText = 'height:100%;background:#20132e';
document.body.style.cssText = 'margin:0;overflow:hidden;height:100%';
canvas.style.cssText = 'display:block;width:100vw;height:100%;touch-action:none';
const hud = document.createElement('canvas');
hud.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
document.body.append(hud);
const ui = hud.getContext('2d')!;
const scene = new T.Scene(), coast = new T.Scene();
const cam = new T.PerspectiveCamera(38, 1, .1, 350), vista = cam.clone();
const V = (x:number,y:number,z:number) => new T.Vector3(x,y,z);
const clock = { value: 0 };
const tau = Math.PI * 2;
let seed = 8721;
function random(){ seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }
const pbr = (color:string, roughness=.32, metalness=0, coat=1) => new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:coat,clearcoatRoughness:.14,envMapIntensity:.82});
const gold=pbr('#dfa365',.23,.88), brass=pbr('#8c5947',.31,.78), china=pbr('#ffe4c7',.23), well=pbr('#ceac9c'), plum=pbr('#261b3d',.22,0,.85), mat=pbr('#433047',.53,.05,.24), silk=pbr('#ff999f',.33,.23), velvet=pbr('#cb3e66'), cream=pbr('#fff0cb'), berry=pbr('#cc2348'), leaf=pbr('#43896d'), chocolate=pbr('#502531'), sponge=pbr('#ecb07b',.62), lemon=pbr('#d9e35a'), lime=pbr('#93bc35'), cherry=pbr('#b31142'), caramel=pbr('#c77436');
const glass=new T.MeshPhysicalMaterial({color:'#fff4f5',transparent:true,opacity:.23,side:T.FrontSide,depthWrite:false,roughness:.055,metalness:.12,clearcoat:1,envMapIntensity:1.7,ior:1.52});
const ice=glass.clone(); ice.color.set('#b7faff'); ice.opacity=.66;
const railGlass=glass.clone(); railGlass.color.set('#97d7df');railGlass.opacity=.16;
const glow=(color:string,intensity:number)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.24});
const pinkNeon=glow('#ff518d',2.6), aqua=glow('#48ebdf',2), amber=glow('#ffbd62',2.3);
const env=new T.Scene(); env.background=new T.Color('#44324e');
function mesh(parent:T.Object3D,g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;
}
function group(parent:T.Object3D,x=0,y=0,z=0){const o=new T.Group();o.position.set(x,y,z); parent.add(o);return o;}
const sphere=new T.SphereGeometry(1,20,14);
function oval(p:T.Object3D,m:T.Material,x:number,y:number,z:number,a:number,b:number,c:number){const o=mesh(p,sphere,m,x,y,z);o.scale.set(a,b,c);return o;}
const cache=new Map<string,T.BufferGeometry>();
function geo(key:string,make:()=>T.BufferGeometry){let g=cache.get(key);if(!g){g=make();cache.set(key,g);}return g;}
function box(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.03){return mesh(p,geo('box'+[w,h,d,r],()=>new RoundedBoxGeometry(w,h,d,2,r)),m,x,y,z);}
function cyl(p:T.Object3D,m:T.Material,x:number,y:number,z:number,top:number,bot:number,h:number){return mesh(p,geo('cyl'+[top,bot,h],()=>new T.CylinderGeometry(top,bot,h,32)),m,x,y,z);}
function ring(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,t:number){const o=mesh(p,geo('ring'+[r,t],()=>new T.TorusGeometry(r,t,8,40)),m,x,y,z);o.rotation.x=Math.PI/2;return o;}
type Pt=[number,number,number];
function pipe(p:T.Object3D,m:T.Material,pts:Pt[],r:number,closed=false){
 const curve=new T.CatmullRomCurve3(pts.map(v=>V(...v)),closed);
 return mesh(p,new T.TubeGeometry(curve,Math.max(16,pts.length*5),r,7,closed),m);
}
function rail(p:T.Object3D,m:T.Material,w:number,d:number,y:number,z:number,r:number){
 const pts:Pt[]=[];const rad=Math.min(.18,d/3,w/3);
 for(let i=0;i<4;i++){const a=i*Math.PI/2;const cx=(i===0||i===3?1:-1)*(w/2-rad),cz=(i<2?1:-1)*(d/2-rad);
 for(let j=0;j<=6;j++){const ang=a+j*Math.PI/12;pts.push([cx+rad*Math.cos(ang),y,z+cz+rad*Math.sin(ang)]);}}
 const path=new T.CurvePath<T.Vector3>();pts.forEach((v,i)=>path.add(new T.LineCurve3(V(...v),V(...pts[(i+1)%pts.length]))));
 return mesh(p,new T.TubeGeometry(path,160,r,8,true),m);
}
function softbox(x:number,y:number,z:number,w:number,h:number,color:string,power:number){
 const panel=mesh(env,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power),side:T.DoubleSide}),x,y,z);panel.lookAt(0,0,0);
}
softbox(-7,3,-5,9,3,'#ffae68',4);softbox(6,2,1,2,9,'#6ae4ff',4);softbox(-6,1,3,2,6,'#ff508f',3);softbox(0,8,0,9,7,'#ffe4db',2);softbox(1,1,-8,8,1,'#ffa73f',5);
const generator=new T.PMREMGenerator(renderer);const reflection=generator.fromScene(env,.035);generator.dispose();env.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}});
scene.environment=coast.environment=reflection.texture;
const sun=new T.DirectionalLight('#ffd1a0',2.65);sun.position.set(-6,5,-4);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.3,far:22});sun.shadow.bias=-.00025;sun.shadow.normalBias=.009;
scene.add(sun,new T.HemisphereLight('#f0d4ef','#69516c',1.04));
function bounce(color:string,x:number,y:number,z:number,power:number){const l=new T.PointLight(color,power,14);l.position.set(x,y,z);scene.add(l);}
bounce('#ff5c93',-3,1.3,1,12);bounce('#3be8ff',3,1,-1,13);
const rim=new T.DirectionalLight('#ffac9c',2);rim.position.set(-8,5,-4);coast.add(rim,new T.HemisphereLight('#ffcec5','#ea779b',1.3));

// The distant coast has its own horizon framing, like a panoramic camera backplate.
// Both passes render depth-tested geometry. The tabletop camera remains pitched at 43 degrees.
const sky=mesh(coast,new T.SphereGeometry(240,48,28),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 dir;void main(){float h=normalize(dir).y;vec3 col=mix(vec3(.99,.37,.18),vec3(.76,.20,.33),smoothstep(-.03,.10,h));col=mix(col,vec3(.24,.11,.32),smoothstep(.06,.25,h));col=mix(col,vec3(.052,.046,.17),smoothstep(.20,.45,h));gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`}));
sky.renderOrder=-10;
const sunGroup=group(coast,-5,3.3,-125);
for(let i=0;i<9;i++){
 const lo=-6+i*.83,hi=i===8?6:lo+.38+i*.054;
 const s=new T.Shape();s.moveTo(Math.sqrt(Math.max(0,36-lo*lo)),lo);for(let j=0;j<=24;j++){const y=lo+(hi-lo)*j/24;s.lineTo(Math.sqrt(Math.max(0,36-y*y)),y);}
 for(let j=24;j>=0;j--){const y=lo+(hi-lo)*j/24;s.lineTo(-Math.sqrt(Math.max(0,36-y*y)),y);}s.closePath();
 mesh(sunGroup,new T.ShapeGeometry(s),glow(i<5?'#ff815b':'#ffe4a1',1.4));
}
const seaGeo=new T.PlaneGeometry(260,150,96,64);seaGeo.rotateX(-Math.PI/2);
const water=new T.ShaderMaterial({uniforms:{time:clock},vertexShader:`
 uniform float time;varying vec3 P;void main(){vec3 p=position;p.y+=.10*sin(p.x*.29+p.z*.44+time*.78)+.06*sin(p.z*.71-time*.5+p.x*.19);P=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
 fragmentShader:`uniform float time;varying vec3 P;
 float wave(vec2 p){return sin(p.y*3.2+p.x*.42+1.8*sin(p.x*.58+time*.36)+time)+.47*sin(p.y*5.7-p.x*.8-time*.8)+.27*sin(p.y*9.+p.x*1.2+time);}
 void main(){vec2 p=P.xz;float a=wave(p);vec3 n=normalize(vec3((a-wave(p+vec2(.04,0.)))*.52,1.,(a-wave(p+vec2(0.,.04)))*.87));
 vec3 eye=normalize(cameraPosition-P);float f=pow(1.-max(dot(n,eye),0.),3.);
 vec3 col=mix(vec3(.016,.22,.25),vec3(.105,.082,.23),smoothstep(0.,100.,-P.z));
 col=mix(col,vec3(.44,.21,.32),f*.65);float trail=exp(-pow((p.x+4.)/(1.8+.044*abs(p.y)),2.));
 float spec=pow(max(dot(n,normalize(eye+normalize(vec3(-.07,.11,-1.)))),0.),70.);
 col+=vec3(1.,.42,.135)*trail*(.095+spec*2.)+vec3(.11,.20,.23)*smoothstep(.9,1.57,a)*(.32+.68*f);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});mesh(coast,seaGeo,water,0,-2.2,-80);
const cloudMat=pbr('#efb8b6',.96,0,0);
for(const [x,y,z,size] of [[-15,5,-74,1],[10,7,-85,1.3],[22,3,-86,.9],[-24,10,-82,1.4]]){
 for(let i=0;i<8;i++)oval(coast,cloudMat,x+(i-4)*1.24*size,y+Math.sin(i*1.8)*.35,z+random(),(1.6+random())*size,(.35+random()*.6)*size,1.6);
}
const bark=pbr('#75524e',.68), fronds=[pbr('#215a59',.48),pbr('#346860',.46),pbr('#364e5c',.55)];
function palm(x:number,z:number,h:number,bend:number){
 const root=group(coast,x,-2.35,z),top=V(bend,h,0);
 pipe(root,bark,[[0,0,0],[bend*.13,h*.4,.1],[bend*.55,h*.76,.2],[bend,h,0]],h*.027);
 for(let i=0;i<11;i++){const ang=i*2.4;const dir=V(Math.cos(ang),0,Math.sin(ang)),len=h*(.39+.13*random());
 const mid=(t:number)=>top.clone().addScaledVector(dir,len*t).add(V(0,len*(.43*Math.sin(t*Math.PI)-.33*t*t),0));
 pipe(root,fronds[i%3],[0,.25,.5,.75,1].map(t=>mid(t).toArray() as Pt),.032);
 const vs:number[]=[];for(let j=1;j<17;j++){const t=j/18,a=mid(t),b=mid(t+.08),width=len*(.045+.13*Math.sin(Math.PI*t));
 for(const side of [-1,1]){const end=mid(Math.min(1,t+.14)).add(V(-dir.z*side*width,-width*.67,dir.x*side*width));vs.push(...a.toArray(),...b.toArray(),...end.toArray());}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.computeVertexNormals();fronds[i%3].side=T.DoubleSide;mesh(root,g,fronds[i%3]);}
}
palm(-4.6,-17,6.5,1.95);palm(5.7,-22,7.3,-2.4);palm(-9,-36,9,-1);palm(10,-38,10,.9);

// Lettering is printed onto the physical enamel fascia and brass medallions.
function print(p:T.Object3D,txt:string,font:string,ink:string,w:number,h:number,x:number,y:number,z:number){
 const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*h/w);const ctx=c.getContext('2d')!;
 ctx.fillStyle=ink;ctx.textBaseline='middle';ctx.textAlign='center';ctx.font=font.replace('SIZE',String(Math.floor(c.height*.76)));ctx.fillText(txt,c.width/2,c.height*.54,c.width*.96);
 const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
 const m=new T.MeshStandardMaterial({map:texture,transparent:true,depthWrite:false,roughness:.47});
 const o=mesh(p,new T.PlaneGeometry(w,h),m,x,y,z);o.castShadow=false;return o;
}
const chip=document.createElement('canvas');chip.width=chip.height=256;const cc=chip.getContext('2d')!;
cc.fillStyle='#808080';cc.fillRect(0,0,256,256);for(let i=0;i<1500;i++){cc.fillStyle=random()>.5?'#a4a4a4':'#666';cc.fillRect(random()*256,random()*256,1+random()*2,1);}
plum.bumpMap=new T.CanvasTexture(chip);plum.bumpMap.wrapS=plum.bumpMap.wrapT=T.RepeatWrapping;plum.bumpMap.repeat.set(3,3);plum.bumpScale=.005;
box(scene,plum,0,-.43,.12,7.65,.82,8.24,.17);
box(scene,brass,0,-.73,.12,7.59,.08,8.17,.035);
box(scene,mat,0,.006,-.21,5.62,.095,4.95,.055);
rail(scene,gold,5.62,4.95,.06,-.21,.018);rail(scene,pinkNeon,5.54,4.87,.067,-.21,.01);
box(scene,plum,0,.015,3.03,4.77,.14,1.39,.065);
rail(scene,aqua,4.72,1.34,.092,3.03,.015);
for(const x of [-2.4,2.4]){box(scene,gold,x,-.41,4.24,.18,.65,.075);for(const y of [-.62,-.19])oval(scene,brass,x,y,4.29,.045,.045,.016);}
print(scene,'Soleil','italic SIZEpx Georgia','#ffdcb0',1.68,.55,0,-.38,4.25);
for(const x of [-1.37,1.37])box(scene,gold,x,-.40,4.249,.69,.019,.015,.006);
for(let i=-4;i<=4;i++){const x=i*1.7;cyl(scene,gold,x,.49,-3.82,.035,.047,1.1);cyl(scene,brass,x,.035,-3.82,.092,.11,.09);
 if(i<4)box(scene,railGlass,x+.85,.47,-3.82,1.64,.91,.043);}
pipe(scene,gold,[[-7,1.05,-3.82],[0,1.05,-3.82],[7,1.05,-3.82]],.05);
pipe(scene,aqua,[[-7,1.095,-3.82],[0,1.095,-3.82],[7,1.095,-3.82]],.024);
pipe(scene,pinkNeon,[[-3.75,.07,-3.57],[0,.07,-3.57],[3.75,.07,-3.57]],.024);
const sign=group(scene,-2.08,0,-3.13);
cyl(sign,brass,0,.07,0,.27,.31,.13);cyl(sign,gold,0,.33,0,.032,.05,.52);
for(const [a,b] of [[[0,.66,0],[-.38,1.13,0]],[[-.38,1.13,0],[.39,1.13,0]],[[.39,1.13,0],[0,.66,0]],[[0,.66,0],[0,.41,0]],[[-.18,.4,0],[.18,.4,0]]] as [Pt,Pt][])pipe(sign,pinkNeon,[a,b],.026);
pipe(sign,gold,[[.13,.96,0],[.34,1.31,0]],.016);oval(sign,amber,.24,1.15,.015,.085,.084,.06);
const lantern=group(scene,2.24,0,-3.14);
cyl(lantern,gold,0,.075,0,.24,.27,.14);cyl(lantern,glass,0,.4,0,.205,.235,.57);cyl(lantern,gold,0,.7,0,.15,.24,.12);
cyl(lantern,cream,0,.24,0,.115,.12,.26);oval(lantern,amber,0,.42,0,.049,.112,.046);
for(let i=0;i<4;i++){const a=i*tau/4;pipe(lantern,brass,[[Math.cos(a)*.22,.12,Math.sin(a)*.22],[Math.cos(a)*.20,.67,Math.sin(a)*.20]],.019);}
pipe(lantern,gold,[[-.14,.72,0],[-.13,.9,0],[0,.99,0],[.13,.9,0],[.14,.72,0]],.016);
bounce('#ffaf58',2.2,.56,-3.12,2);

function lathe(profile:number[][]){return new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),32);}
const goblet=lathe([[.09,.018],[.094,.027],[.036,.039],[.019,.055],[.018,.142],[.033,.163],[.082,.184],[.138,.245],[.154,.318],[.151,.329],[.142,.324],[.131,.251],[.077,.193],[.027,.173]]);
const juiceGeo=lathe([[0,.17],[.037,.175],[.084,.199],[.127,.252],[.139,.291],[.133,.297],[0,.294]]);
function liquid(color:string){const m=pbr(color,.12,.08);m.emissive.set(color);m.emissiveIntensity=.18;
 m.onBeforeCompile=s=>{s.uniforms.uClock=clock;s.vertexShader='uniform float uClock;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y+=smoothstep(.245,.29,position.y)*.005*sin(position.x*19.+position.z*7.+uClock*1.8);');};return m;}
const juices=[liquid('#ec3974'),liquid('#19b8c1'),liquid('#ff9c33')];
function drink(p:T.Object3D,k:number){
 mesh(p,goblet,glass);mesh(p,juiceGeo,juices[k]);ring(p,gold,0,.025,0,.085,.005);ring(p,glass,0,.326,0,.148,.009);
 const cube=box(p,ice,-.043,.301,-.016,.072,.055,.068,.014);cube.rotation.y=.5;
 if(k===1){const g=group(p,.095,.324,-.035);g.rotation.z=-.3;oval(g,lime,0,0,0,.084,.084,.022);oval(g,lemon,0,0,.021,.067,.067,.007);
 for(let i=0;i<6;i++)pipe(g,cream,[[0,0,.028],[.057*Math.cos(i*tau/6),.057*Math.sin(i*tau/6),.028]],.003);}
 else if(k===0){oval(p,cherry,.091,.326,.014,.052,.051,.046);pipe(p,leaf,[[.094,.35,.012],[.115,.397,.017],[.146,.416,.02]],.006);}
 else{for(let i=0;i<5;i++)oval(p,silk,.10+.031*Math.cos(i*tau/5),.319+.02*Math.sin(i*tau/5),.028*Math.sin(i*tau/5),.036,.023,.026);oval(p,amber,.104,.337,0,.017,.012,.013);}
 pipe(p,k===1?gold:pinkNeon,[[-.045,.265,-.04],[-.103,.419,-.041]],.009);
}
const strawberryGeo=lathe([[0,0],[.047,.025],[.066,.069],[.061,.091],[.047,.101],[0,.105]]);
const wedge=(()=>{const s=new T.Shape();s.moveTo(-.137,-.107);s.quadraticCurveTo(0,-.181,.137,-.107);s.lineTo(.018,.144);s.quadraticCurveTo(0,.161,-.014,.144);s.closePath();const g=new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false,curveSegments:10});g.rotateX(-Math.PI/2);return g;})();
function cake(p:T.Object3D,k:number){
 let y=.014;const layers=k===0?[sponge,cream,velvet,cream,berry]:[chocolate,caramel,chocolate,cream,caramel];
 for(let i=0;i<5;i++){const h=[.065,.031,.057,.027,.025][i];const o=mesh(p,wedge,layers[i],0,y,0);o.scale.y=h;y+=h;}
 const spiral:Pt[]=[];for(let i=0;i<=32;i++){const t=i/32,r=.058*(1-t);spiral.push([Math.cos(t*15)*r,y+.013+t*.081,.041+r*Math.sin(t*15)]);}pipe(p,cream,spiral,.019);
 if(k===0){const g=group(p,-.012,y+.044,.035);g.rotation.z=.29;mesh(g,strawberryGeo,berry);for(let i=0;i<5;i++){const a=i*tau/5;oval(g,leaf,.025*Math.cos(a),.101,.025*Math.sin(a),.026,.008,.015);}
 for(let i=0;i<7;i++){const a=i*2.4;oval(g,cream,.058*Math.cos(a),.045+(i%3)*.016,.055*Math.sin(a),.004,.007,.003);}}
 else{for(let i=0;i<3;i++)oval(p,caramel,-.06+i*.055,y-.023,.122,.015,.037-i*.006,.012);const shard=box(p,chocolate,.046,y+.058,.01,.054,.114,.02,.006);shard.rotation.z=-.37;}
}
const centers:Pt[]=[];
for(let i=0;i<6;i++)centers.push([(i%3-1)*.345,.082,(i<3?-1:1)*.21]);
const trayShape=(()=>{const w=.585,d=.471,r=.116,s=new T.Shape();s.moveTo(-w+r,-d);s.lineTo(w-r,-d);s.quadraticCurveTo(w,-d,w,-d+r);s.lineTo(w,d-r);s.quadraticCurveTo(w,d,w-r,d);s.lineTo(-w+r,d);s.quadraticCurveTo(-w,d,-w,d-r);s.lineTo(-w,-d+r);s.quadraticCurveTo(-w,-d,-w+r,-d);
 for(const [x,,z] of centers){const hole=new T.Path();hole.absarc(x,-z,.15,0,tau,true);s.holes.push(hole);}
 const g=new T.ExtrudeGeometry(s,{depth:.028,bevelEnabled:true,bevelThickness:.009,bevelSize:.009,bevelSegments:2,curveSegments:10});g.rotateX(-Math.PI/2);return g;})();
function tray(p:T.Object3D,items:string){
 box(p,china,0,.024,0,1.175,.055,.944,.027);mesh(p,trayShape,china,0,.048,0);
 rail(p,gold,1.163,.928,.085,0,.012);
 centers.forEach(([x,,z],i)=>{cyl(p,well,x,.052,z,.148,.14,.012);
 const k=items[i];if(!k||k==='-')return;const object=group(p,x,.058,z);
 if('ptr'.includes(k))drink(object,'ptr'.indexOf(k));else cake(object,k==='s'?0:1);});
}
function gift(p:T.Object3D){
 box(p,velvet,0,.21,0,.85,.39,.72,.075);box(p,silk,0,.424,0,.89,.113,.76,.048);
 box(p,gold,0,.359,0,.859,.017,.731,.008);box(p,velvet,0,.24,0,.129,.48,.767,.014);
 box(p,velvet,0,.479,0,.88,.02,.108,.008);
 // Broad, folded satin strips with visible twist along the two loops.
 for(const side of [-1,1]){const curve=new T.CatmullRomCurve3([[0,.52,0],[side*.14,.65,-.025],[side*.285,.65,-.035],[side*.284,.56,.01],[side*.14,.532,.04],[0,.52,0]].map(a=>V(a[0],a[1],a[2])));
 const pos:number[]=[];for(let i=0;i<25;i++){for(const [j,k] of [[i,-1],[i,1],[i+1,1],[i,-1],[i+1,1],[i+1,-1]]){const t=j/25,v=curve.getPoint(t);pos.push(v.x,v.y+k*.024*Math.sin(t*Math.PI),v.z+k*.05);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();silk.side=T.DoubleSide;mesh(p,g,silk);}
 oval(p,velvet,0,.536,0,.082,.057,.061);
}
function cloche(p:T.Object3D){
 cyl(p,brass,0,.048,0,.454,.42,.074);ring(p,gold,0,.094,0,.425,.024);
 const g=group(p,0,.084,0);g.scale.setScalar(1.12);cake(g,0);
 const dome=mesh(p,new T.SphereGeometry(.425,36,24,0,tau,0,Math.PI/2),glass,0,.094,0);dome.scale.y=1.12;
 cyl(p,gold,0,.579,0,.045,.07,.043);oval(p,glass,0,.641,0,.073,.071,.073);
 const medal=cyl(p,gold,0,.277,.392,.112,.112,.028);medal.rotation.x=Math.PI/2;
 print(p,'2','bold SIZEpx Georgia','#402036',.163,.19,0,.278,.41);
}
const X=(c:number)=>(c-1.5)*1.34,Z=(r:number)=>(r-1.5)*1.18-.21;
const cells=['s--ss-','gift','t-t-t-','cloche','p--p-p','r--rr-','gift','b-b--b','cloche','p-p-p-','p--pp-','ss--s-','t-t--t','b--bb-','r-r--r','s-s--s'];
let hovering!:T.Group;
for(let i=0;i<16;i++){
 const x=X(i%4),z=Z(Math.floor(i/4)),slot=group(scene,x,.084,z);
 box(slot,brass,0,.014,0,1.246,.037,1.012,.018);box(slot,mat,0,.034,0,1.224,.035,.992,.017);
 const prop=group(slot,0,.06,0);
 if(i===9){
 ring(slot,aqua,0,.06,0,.37,.019);ring(slot,gold,0,.064,0,.29,.012);rail(slot,aqua,1.225,.977,.062,0,.022);
 hovering=prop;prop.position.y=.28;prop.rotation.y=-.085;
 const topLight=new T.SpotLight('#ffdeaf',6,2.9,.63,.24);topLight.castShadow=true;topLight.shadow.mapSize.set(512,512);topLight.shadow.bias=-.001;topLight.position.set(x,2.45,z);topLight.target.position.set(x,0,z);scene.add(topLight,topLight.target);}
 if(cells[i]==='gift')gift(prop);else if(cells[i]==='cloche')cloche(prop);else tray(prop,cells[i]);
}
for(let i=0;i<3;i++)tray(group(scene,(i-1)*1.49,.095,3.03),['t-s-tr','p-p-s-','r-b-rb'][i]);
const transfer=(t:number):Pt=>[X(1)+1.34*t,.59+.58*4*t*(1-t)-.15*t,Z(2)+.03];
pipe(scene,amber,Array.from({length:15},(_,i)=>transfer(i/14)),.012);
const pearls=Array.from({length:4},()=>oval(scene,aqua,0,0,0,.038,.038,.038));
const cabinet=pbr('#35253a',.4,.17);
box(scene,cabinet,0,-4.83,.1,7.56,8.27,8.12,.08);
for(let i=-29;i<=29;i++)box(scene,brass,i*.125,-1.78,4.172,.018,1.99,.024,.008);

// Batch repeated ceramic wells, garnish, stems and cabinet hardware into GPU instances.
function batch(root:T.Object3D,exclude:Set<T.Object3D>){
 root.updateWorldMatrix(true,true);const inverse=root.matrixWorld.clone().invert();
 const batches=new Map<string,T.Mesh[]>();
 function visit(o:T.Object3D){if(exclude.has(o))return;
 if(o instanceof T.Mesh&&!Array.isArray(o.material)&&!o.material.transparent){const key=o.geometry.uuid+o.material.uuid;const list=batches.get(key)??[];list.push(o);batches.set(key,list);}o.children.forEach(visit);}
 root.children.forEach(visit);
 for(const list of batches.values()){if(list.length<2)continue;const first=list[0],out=new T.InstancedMesh(first.geometry,first.material,list.length);
 list.forEach((o,i)=>{out.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));o.removeFromParent();});out.castShadow=first.castShadow;out.receiveShadow=first.receiveShadow;root.add(out);}
}
batch(scene,new Set([hovering,...pearls]));batch(hovering,new Set());batch(coast,new Set([sky]));
let width=1,height=1,dpr=1,muted=true,audio:AudioContext|undefined;
function resize(){
 width=window.innerWidth;height=window.innerHeight;dpr=Math.min(window.devicePixelRatio||1,1.7);
 renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);hud.width=width*dpr;hud.height=height*dpr;
 cam.aspect=vista.aspect=width/height;cam.updateProjectionMatrix();vista.updateProjectionMatrix();
 const pitch=T.MathUtils.degToRad(43),dist=Math.max(13.2,6.34/(2*Math.tan(T.MathUtils.degToRad(19))*cam.aspect));
 const focus=V(0,.11,.08);cam.position.copy(focus).add(V(0,dist*Math.sin(pitch),dist*Math.cos(pitch)));cam.lookAt(focus);
  // Shift the tabletop down on the sensor to leave open water above the handrail.
 cam.setViewOffset(width,height,0,-height*.055,width,height);
 vista.position.set(0,2.8,4);vista.rotation.x=-.237;
 drawHud();
}
function pill(x:number,y:number,w:number,h:number,r:number){ui.beginPath();ui.roundRect(x,y,w,h,r);ui.fillStyle='rgba(39,22,46,.78)';ui.fill();ui.strokeStyle='rgba(255,205,194,.5)';ui.lineWidth=.85;ui.stroke();}
function label(t:string,x:number,y:number,size:number,color='#fff2dc',font='600'){ui.fillStyle=color;ui.font=font+' '+size+'px "Microsoft YaHei", system-ui, sans-serif';ui.textBaseline='middle';ui.textAlign='center';ui.fillText(t,x,y);}
function stroke(points:number[][],color:string,w=1.6){ui.beginPath();points.forEach(([x,y],i)=>i?ui.lineTo(x,y):ui.moveTo(x,y));ui.strokeStyle=color;ui.lineWidth=w;ui.lineCap='round';ui.lineJoin='round';ui.stroke();}
function icon(id:number,x:number,y:number,s:number){
 ui.save();ui.translate(x,y);ui.scale(s,s);const col=['#ff92a8','#70e9de','#ffc47e','#ffa9bf'][id%4];
 if(id===0||id===1){stroke([[-6,-5],[6,-5],[0,2],[-6,-5]],col);stroke([[0,2],[0,7],[-4,7],[4,7]],col);stroke([[3,-4],[5,-8]],col);}
 else if(id===2){stroke([[-6,0],[5,-3],[7,4],[-6,6],[-6,0],[0,-6],[5,-3]],col);stroke([[-5,3],[5,0]],col);}
 else{stroke([[-6,-3],[6,-3],[6,6],[-6,6],[-6,-3],[6,-3]],col);stroke([[0,6],[0,-4],[-4,-7],[-5,-5],[0,-3],[4,-7],[5,-5],[0,-3]],col);}
 ui.restore();
}
const toolNames=['撤回','碎盘锤','换一批','清整列'];
function toolIcon(i:number,x:number,y:number){ui.save();ui.translate(x,y);const c='#ffd2bb';
 if(i===0){stroke([[-6,-1],[-1,-6]],c);stroke([[-6,-1],[1,-1],[5,1],[5,4],[2,6]],c);}
 if(i===1){stroke([[-5,6],[2,-2]],c,2.4);stroke([[-2,-5],[1,-8],[7,-3],[4,0],[-2,-5]],c);}
 if(i===2){stroke([[-6,-3],[5,-3],[2,-6]],c);stroke([[6,3],[-5,3],[-2,6]],c);}
 if(i===3){for(let n=-1;n<=1;n++)stroke([[n*4,-6],[n*4,5]],c,n===0?2.8:1);stroke([[-5,7],[5,7]],c);}
 ui.restore();}
function drawHud(){ui.setTransform(dpr,0,0,dpr,0,0);ui.clearRect(0,0,width,height);
 const scale=Math.min(1.2,width/395,height/620);ui.save();ui.scale(scale,scale);const w=width/scale,h=height/scale,margin=16;
 pill(margin,17,150,35,17);label('L5',margin+24,35,15,'#ffd0a1','bold');stroke([[margin+44,27],[margin+44,43]],'#c39398',.8);label('暮色霓虹吧',margin+96,35,15);
 for(let i=0;i<2;i++)pill(w-margin-32-i*40,18,32,32,16);
 const x=w-margin-56;stroke([[x-7,32],[x-4,32],[x,28],[x,40],[x-4,36],[x-7,36],[x-7,32]],'#ffe5d3');
 if(muted){stroke([[x+3,32],[x+7,36]],'#ffe5d3');stroke([[x+7,32],[x+3,36]],'#ffe5d3');}else stroke([[x+3,30],[x+6,33],[x+6,35],[x+3,38]],'#ffe5d3');
 const rx=w-margin-16;ui.beginPath();ui.arc(rx,34,6,-1.6,3.8);ui.stroke();stroke([[rx-6,28],[rx-6,32],[rx-2,32]],'#ffe5d3');
 pill(margin,60,204,28,13);for(let i=0;i<4;i++){const bx=margin+13+i*50;icon(i,bx,74,.82);label(i===3?'×2':'0/2',bx+22,74,12);if(i<3)stroke([[bx+37,68],[bx+37,80]],'#976e80',.7);}
 const pw=Math.min(91,(w-40)/4-4),space=6,start=(w-4*pw-3*space)/2;
 toolNames.forEach((name,i)=>{const bx=start+i*(pw+space);pill(bx,h-53,pw,34,17);toolIcon(i,bx+16,h-36);label(name,bx+(pw+18)/2,h-35,12);});ui.restore();
}
let phase=0;
canvas.addEventListener('pointerup',e=>{
 const scale=Math.min(1.2,width/395,height/620),x=(width-e.clientX)/scale,y=e.clientY/scale;
 if(y<18||y>50)return;if(x>=16&&x<=48){phase=performance.now()/1000;return;}
 if(x>=56&&x<=88){muted=!muted;if(!muted&&!audio){audio=new AudioContext();const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=130.81;gain.gain.value=.018;osc.connect(gain).connect(audio.destination);osc.start();}
 if(audio)void (muted?audio.suspend():audio.resume());drawHud();}
});
renderer.debug.onShaderError=(_gl,_program,vs,fs)=>{throw new Error([_gl.getShaderInfoLog(vs),_gl.getShaderInfoLog(fs)].join('\n'));};
window.addEventListener('resize',resize);resize();
function render(ms:number){const t=ms*.001-phase;clock.value=t;hovering.position.y=.28+.018*Math.sin(t*1.7);
 pearls.forEach((o,i)=>o.position.set(...transfer((t*.38+i*.25)%1)));
 renderer.clear();renderer.render(coast,vista);renderer.clearDepth();renderer.render(scene,cam);
 if(!(window as any).__conceptReady && gl.getError()===gl.NO_ERROR)(window as any).__conceptReady = true;
 requestAnimationFrame(render);}
requestAnimationFrame(render);
