import * as THREE from 'three';

const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('Twilight Lounge requires WebGL2');
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, .1, 100);
scene.add(camera);
const hud = document.createElement('canvas');
hud.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
document.body.appendChild(hud);
const ctx = hud.getContext('2d')!;
const pi = Math.PI, tau = 2*pi;
let seed = 8972;
function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const time = {value:0}, size = {value:new THREE.Vector2()};
const sky = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, depthWrite:false,
  uniforms:{ t:time, res:size },
  vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  uniform vec2 res; uniform float t;
  float hash(vec2 p){return fract(sin(mod(dot(p,vec2(127.1,311.7)),6.2831))*43758.545);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  float clouds(vec2 p){return noise(p)*.52+noise(p*2.1)*.28+noise(p*4.2)*.14+noise(p*8.3)*.06;}
  void main(){
    vec2 uv=gl_FragCoord.xy/res; float aspect=res.x/res.y;
    vec2 p=vec2((uv.x-.5)*aspect,uv.y-.79);
    float sx=min(.087,aspect*.19), rad=.065;
    vec2 sun=p-vec2(sx,.033);float d=length(sun);
    vec3 col=mix(vec3(1.,.53,.48),vec3(.64,.25,.53),smoothstep(0.,.11,p.y));
    col=mix(col,vec3(.12,.10,.31),smoothstep(.075,.235,p.y));
    col+=vec3(.25,.13,.03)*exp(-8.*d);
    vec2 cp=vec2(p.x*6.+t*.014,p.y*70.);
    float n=clouds(cp);float cloud=smoothstep(.52,.73,n)*smoothstep(.008,.04,p.y);
    col=mix(col,mix(vec3(.95,.57,.52),vec3(.49,.23,.48),smoothstep(.54,.67,n)),cloud*.72);
    vec2 sp=p*240.;float star=hash(floor(sp));col+=vec3(.94,.8,.7)*step(.958,star)*exp(-22.*dot(fract(sp)-.5,fract(sp)-.5))*smoothstep(.045,.16,p.y)*(.7+.3*sin(t+star*150.));
    float stripes=mix(smoothstep(.13,.27,fract((sun.y+.08)*130.)),1.,smoothstep(-.003,.018,sun.y));
    vec3 disc=mix(vec3(.88,.21,.55),vec3(1.,.44,.50),smoothstep(-rad,.008,sun.y));
    disc=mix(disc,vec3(1.,.95,.63),smoothstep(-.01,.052,sun.y));
    col=mix(col,disc,(1.-smoothstep(rad-.0007,rad+.0007,d))*stripes);
    if(p.y<0.){
      float dep=clamp(-p.y/.12,0.,1.);
      col=mix(vec3(.57,.33,.61),vec3(.085,.15,.35),pow(dep,.62));
      float freq=1./(.012+dep*.065);
      float rip=noise(vec2(p.x*freq*2.5,p.y*freq*150.+t*1.65));
      float swell=noise(vec2(p.x*17.+t*.15,p.y*122.));
      float glow=exp(-pow(abs(p.x-sx)/(.024+dep*.12),1.25));
      col+=vec3(.24,.02,.23)*swell+vec3(.36,.13,.07)*glow;
      col+=smoothstep(.48,.88,rip)*mix(vec3(.10,.31,.36),vec3(.95,.56,.20),glow)*(.5+swell*.65);
    }
    col+=vec3(.38,.21,.16)*exp(-abs(p.y)*3400.);
    gl_FragColor=vec4(col,1.);
  }`
});
const cyclo=new THREE.Mesh(new THREE.CylinderGeometry(50,50,80,80,1,true),sky);
camera.add(cyclo); cyclo.renderOrder=-10;

// Deterministic silhouettes, drawn as individual tapered leaflets for a lacy skyline.
const palms=document.createElement('canvas'); palms.width=768;palms.height=640;
const pc=palms.getContext('2d')!;
function palm(bx:number,by:number,h:number,lean:number){
 const x=bx+lean,y=by-h;
 pc.fillStyle='#2a2047';pc.beginPath();pc.moveTo(bx-h*.027,by);
 pc.quadraticCurveTo(bx+lean*.2,by-h*.57,x-3,y);
 pc.lineTo(x+3,y);pc.quadraticCurveTo(bx+lean*.27,by-h*.56,bx+h*.022,by);pc.fill();
 for(let j=0;j<12;j++){
  const a=j*tau/12+.12*random(), dx=Math.cos(a)*h*(.37+.17*random()),dy=Math.sin(a)*h*.21;
  const point=(u:number)=>[x+dx*u,y+dy*u-h*.61*u*(1-u)+h*.13*u*u];
  pc.lineWidth=2.3;pc.strokeStyle='#2a2047';pc.beginPath();pc.moveTo(x,y);
  for(let k=1;k<=20;k++) pc.lineTo(...point(k/20) as [number,number]);pc.stroke();
  for(let k=1;k<28;k++)for(const side of [-1,1]){
   const u=k/28,[xx,yy]=point(u),len=(.24+.76*Math.sin(pi*u))*h*(.11+random()*.055);
   pc.beginPath();pc.moveTo(xx,yy);pc.quadraticCurveTo(xx+dx*.055+side*len*.39,yy+len*.32,xx+dx*.08+side*len*.55,yy+len);
   pc.quadraticCurveTo(xx+dx*.046+side*len*.20,yy+len*.52,xx,yy);pc.fill();
  }
 }
}
palm(125,660,475,70);palm(40,653,310,48);palm(695,670,540,-72);
const palmTex=new THREE.CanvasTexture(palms);palmTex.colorSpace=THREE.SRGBColorSpace;
const skyWings=[-1,1].map(side=>{
 const tex=palmTex.clone();tex.repeat.x=.5;tex.offset.x=side<0?0:.5;
 const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
 camera.add(m);m.renderOrder=-8;return m;
});

type Mat=THREE.Material;
const materialCache=new Map<string,THREE.MeshPhysicalMaterial>();
function enamel(color:string,metal=0,rough=.31,alpha=1){
 const key=[color,metal,rough,alpha].join();let m=materialCache.get(key);if(m)return m;
 m=new THREE.MeshPhysicalMaterial({color,metalness:metal,roughness:rough,clearcoat:.54,clearcoatRoughness:.19,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1});
 m.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
    float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.35);
    outgoingLight+=mix(vec3(.08,.78,.92),vec3(1.,.18,.34),smoothstep(-.65,.65,normal.x))*rim*.59;
    #include <opaque_fragment>`);
 };
 materialCache.set(key,m);return m;
}
const ivory=enamel('#fff0d9'), gold=enamel('#e6ab6b',.43), pale=enamel('#ffdda1',.32), pink=enamel('#fc9eb4'), dark=enamel('#261c42',.12), velvet=enamel('#1e1636',0,.77);
const unlit=(c:string)=>new THREE.MeshBasicMaterial({color:c});
const cyan=unlit('#8ffcf0'),coral=unlit('#ff97a4'),white=unlit('#fffaed');
const sources=new Map<string,THREE.BufferGeometry>();
function cached(key:string,make:()=>THREE.BufferGeometry){let geo=sources.get(key);if(!geo){geo=make();sources.set(key,geo);}return geo;}
const sphere=cached('ball',()=>new THREE.SphereGeometry(1,20,14));
const groups=new Map<THREE.BufferGeometry,Map<Mat,THREE.Matrix4[]>>();
function part(g:THREE.BufferGeometry,m:Mat,x:number,y:number,z:number,w=1,h=w,d=w,rx=0,ry=0,rz=0){
 let bank=groups.get(g);if(!bank){bank=new Map();groups.set(g,bank);}
 let batch=bank.get(m);if(!batch){batch=[];bank.set(m,batch);}
 const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
 batch.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(w,h,d)));
}
function bead(m:Mat,x:number,y:number,z:number,w:number,h=w,d=w){part(sphere,m,x,y,z,w,h,d);}
function cylinder(m:Mat,x:number,y:number,z:number,r:number,h:number,top=1,n=32){
 const geo=cached('c'+top+','+n,()=>new THREE.CylinderGeometry(top,1,1,n));
 part(geo,m,x,y,z,r,h,r);
}
function ring(m:Mat,x:number,y:number,z:number,r:number,t:number){
 const g=cached('r'+t/r,()=>new THREE.TorusGeometry(1,t/r,8,40));part(g,m,x,y,z,r,r,r,pi/2);
}
function path(m:Mat,pts:number[][],thick:number){
 const curve=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p as [number,number,number])));
 part(new THREE.TubeGeometry(curve,Math.max(10,pts.length*3),thick,7,false),m,0,0,0);
}
function slab(m:Mat,x:number,y:number,z:number,w:number,d:number,h:number,r:number){
 const geo=cached(['slab',w,d,h,r].join(),()=>{
 const s=new THREE.Shape();const a=w/2,b=d/2;
 s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);
 s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
 const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelThickness:.008,bevelSize:.008,bevelSegments:2,curveSegments:6});g.rotateX(-pi/2);return g;});
 part(geo,m,x,y,z);
}
function label(text:string,color:string,font:string){
 const c=document.createElement('canvas');c.width=512;c.height=128;
 const cc=c.getContext('2d')!;cc.fillStyle=color;cc.font=font;cc.textAlign='center';cc.textBaseline='middle';cc.fillText(text,256,66);
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 return new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false});
}
const plane=new THREE.PlaneGeometry(1,1);
const boardD=5.6,edge=-boardD/2-.65;
slab(dark,0,-.31,edge+10,40,20,.30,.15);
const inlay=enamel('#71536e',.31), stone=enamel('#322543'),cellRim=enamel('#805470');
for(let i=0;i<650;i++){
 const x=(random()-.5)*18,z=edge+random()*12,s=.006+random()*.018;
 bead(i%4===0?gold:inlay,x,.007,z,s,.002,s*.5);
}
for(const [y,m,r] of [[.08,coral,.022],[.18,cyan,.012]] as const){
 const tube=cached('rail',()=>new THREE.CylinderGeometry(1,1,1,12));
 part(tube,m,0,y,edge+.04,r,40,r,0,0,pi/2);
}
for(let x=-15;x<16;x+=1.08)cylinder(gold,x,.095,edge+.04,.018,.18);
slab(gold,0,.012,0,5.14,5.59,.035,.19);
slab(coral,0,.05,0,5.11,5.56,.018,.18);
slab(stone,0,.071,0,5.06,5.51,.056,.16);
const pitchX=1.23,pitchZ=1.34;
const pos=(i:number)=>[(i%4-1.5)*pitchX,(Math.floor(i/4)-1.5)*pitchZ];
for(let i=0;i<16;i++){const [x,z]=pos(i);
 slab(cellRim,x,.133,z,1.15,1.24,.018,.13);slab(velvet,x,.153,z,1.115,1.202,.018,.116);
}
const dockZ=3.62;
slab(gold,0,.018,dockZ,4.35,1.34,.044,.23);
slab(coral,0,.065,dockZ,4.32,1.31,.02,.22);
slab(dark,0,.09,dockZ,4.26,1.25,.075,.2);
const pearl=enamel('#edd5c2'),seat=enamel('#e3c2b6'),cream=enamel('#fff1cb');
const bubbles:number[]=[];
const glass=enamel('#c7efff',.12,.14,.19);
const drinkColors=['#fa467f','#13ced0','#ffa956','#a478ec'];
const juice=drinkColors.map((color,i)=>new THREE.ShaderMaterial({
 uniforms:{low:{value:new THREE.Color(color)},high:{value:new THREE.Color(['#ffb9c8','#a9ffe2','#ffe395','#fbc6ff'][i])}},
 vertexShader:`varying vec3 vN;varying vec3 vEye;varying float vH;void main(){vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vEye=-mv.xyz;vN=normalMatrix*mat3(instanceMatrix)*normal;vH=uv.y;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform vec3 low,high;varying vec3 vN,vEye;varying float vH;void main(){vec3 n=normalize(vN);float f=pow(1.-abs(dot(n,normalize(vEye))),2.);vec3 c=mix(low,high,smoothstep(.1,1.,vH)*.81);c+=mix(vec3(.05,.7,.75),vec3(.9,.13,.33),smoothstep(-.5,.5,n.x))*f*.6;c+=vec3(.7)*smoothstep(.94,.99,dot(n,normalize(vec3(-.4,.62,.68))));gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`}));
const garnish=enamel('#bc244e'),leaf=enamel('#70c896'),citrus=enamel('#ffd072');
function drink(id:number,x:number,y:number,z:number){
 const stem=id===0||id===2; const foot=stem?.075:.102, base=stem?.14:.025;
 cylinder(pale,x,y+.014,z,foot,.022);if(stem)cylinder(pearl,x,y+.076,z,.018,.13);
 const r=[.043,.087,.059,.083][id],ratio=[3.0,1.14,1.48,1.19][id],hh=[.155,.25,.225,.236][id],top=y+base+hh;
 cylinder(juice[id],x,y+base+hh*.5,z,r,hh,ratio);
 cylinder(glass,x,y+base+hh*.51,z,r*1.045,hh*1.1,ratio);
 ring(ivory,x,top+.009,z,r*ratio+.002,.007);
 bead(white,x-r*.6,top-.048,z+r*.72,.007,.033,.008);
 for(let j=0;j<3;j++)bubbles.push(x+(random()-.5)*r,y+base,z+r*.66,hh,random());
 if(id===0){bead(garnish,x+.075,top+.024,z-.044,.044);path(gold,[[x+.064,top,z-.05],[x+.119,top+.082,z-.095]],.006);}
 if(id===1||id===2){part(cached('garnishDisc',()=>new THREE.CylinderGeometry(1,1,1,20)),id===1?leaf:citrus,x+.064,top+.015,z-.04,.066,.018,.066,1.02,0,-.56);
 bead(cream,x+.064,top+.025,z-.03,.033,.027,.014);}
 if(id===1||id===3){bead(id===1?leaf:pink,x-.05,top+.017,z-.04,.027,.052,.02);bead(id===1?leaf:cream,x-.078,top+.012,z-.03,.038,.021,.017);}
}
const sponge=enamel('#d98852'),berry=enamel('#ed527f'),custard=enamel('#ffcf7e'),caramel=enamel('#ab502f'),matcha=enamel('#9bcd81'),choc=enamel('#663650');
const spiral=cached('swirl',()=>{
 const pts=Array.from({length:52},(_,k)=>{const u=k/51,a=u*tau*2.6,r=.087*(1-u);return new THREE.Vector3(r*Math.cos(a),.12*u,r*Math.sin(a));});
 return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),50,.026,8,false);
});
const wedge=cached('wedge',()=>{const s=new THREE.Shape();s.moveTo(-.13,-.09);s.lineTo(.12,-.075);s.lineTo(-.036,.145);s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:1,bevelSize:.008,bevelThickness:.006,bevelSegments:2});g.rotateX(-pi/2);return g;});
function sweet(id:number,x:number,y:number,z:number){
 cylinder(pale,x,y+.009,z,.143,.014);
 if(id===4){let base=y+.019;for(const [m,h] of [[sponge,.048],[cream,.027],[berry,.019],[sponge,.043],[pink,.034]] as const){part(wedge,m,x,base,z,1,h,1,0,-.28);base+=h;}
 bead(garnish,x-.04,base+.035,z+.01,.047,.055,.045);bead(cream,x+.035,base+.017,z+.014,.04,.027,.036);}
 if(id===5){cylinder(custard,x,y+.109,z,.124,.17,.79,12);cylinder(caramel,x,y+.198,z,.101,.026,.97,12);bead(cream,x-.018,y+.221,z,.047,.026,.038);bead(garnish,x+.018,y+.249,z,.026);}
 if(id===6){slab(cream,x,y+.022,z,.209,.206,.05,.036);slab(matcha,x,y+.073,z,.219,.216,.11,.039);slab(enamel('#cee6a3'),x,y+.184,z,.218,.214,.022,.039);bead(cream,x,y+.22,z,.05,.033,.045);part(sphere,leaf,x+.035,y+.252,z,.024,.047,.015,0,0,-.75);}
 if(id===7){cylinder(choc,x,y+.083,z,.088,.132,1.32,12);
 for(let j=0;j<12;j++){const a=j*tau/12;bead(caramel,x+.105*Math.cos(a),y+.108,z+.105*Math.sin(a),.009,.049,.009);}
 bead(choc,x,y+.151,z,.123,.053,.12);part(spiral,pink,x,y+.18,z);bead(garnish,x,y+.302,z,.03);}
}
function tray(x:number,z:number,ids:number[]){
 slab(gold,x,.184,z,1.055,1.025,.05,.145);slab(ivory,x,.233,z,1.037,1.006,.057,.134);
 for(let j=0;j<6;j++){const xx=x+(j%3-1)*.322,zz=z+(Math.floor(j/3)-.5)*.433;
 cylinder(seat,xx,.297,zz,.149,.012);cylinder(pearl,xx,.306,zz,.134,.008);
 const id=ids[j];if(id>=0){if(id<4)drink(id,xx,.312,zz);else sweet(id,xx,.312,zz);}
 }
}
function gift(x:number,z:number,alt:boolean){
 const ribbon=alt?gold:enamel('#b82c60'),silk=alt?enamel('#efa4ba'):enamel('#f5b4cb');
 slab(silk,x,.176,z,.81,.79,.32,.07);slab(pink,x,.489,z,.86,.84,.092,.07);
 slab(ribbon,x,.586,z,.124,.84,.018,.011);slab(ribbon,x,.592,z,.85,.12,.018,.01);
 slab(ribbon,x,.181,z+.398,.124,.018,.309,.006);
 for(const k of [-1,1]){
 const pts=[[x,.64,z],[x+k*.16,.824,z-.065],[x+k*.26,.751,z-.024],[x+k*.17,.658,z+.034],[x,.64,z]];
 path(ribbon,pts,.035);path(pale,pts.map(([a,b,c])=>[a,b+.016,c-.011]),.008);
 path(ribbon,[[x,.64,z],[x+k*.081,.635,z+.12],[x+k*.154,.618,z+.21]],.032);
 }bead(pale,x,.656,z,.067,.059,.054);
}
const badge=label('2','#fff4b9','bold 103px Georgia');
function cloche(x:number,z:number){
 cylinder(gold,x,.212,z,.45,.072);cylinder(enamel('#5e415e'),x,.257,z,.427,.04);sweet(4,x,.28,z);
 const dome=cached('dome',()=>new THREE.SphereGeometry(1,36,24,0,tau,0,pi/2));
 part(dome,enamel('#a8e7f1',.16,.13,.25),x,.282,z,.423,.54,.423);
 ring(pale,x,.285,z,.424,.016);bead(gold,x,.85,z,.068,.061,.068);
 path(ivory,[[x-.29,.48,z+.235],[x-.265,.595,z+.211],[x-.211,.682,z+.186]],.014);
 bead(gold,x,.51,z+.366,.131,.13,.08);bead(enamel('#805572'),x,.537,z+.407,.103,.105,.061);
 part(plane,badge,x,.568,z+.462,.63,.18,1,-.63);
}
const content:Record<number,number[]>={
 0:[0,0,-1,0,4,-1],2:[6,-1,6,6,-1,1],3:[3,3,-1,3,-1,3],
 4:[1,-1,1,1,6,-1],6:[5,5,-1,5,-1,2],8:[4,4,-1,-1,0,4],
 10:[1,1,-1,1,-1,1],13:[7,-1,7,7,3,-1],14:[2,2,-1,-1,5,2]};
for(const [i,ids] of Object.entries(content)){const [x,z]=pos(+i);tray(x,z,ids);}
for(const i of [1,12]){const [x,z]=pos(i);gift(x,z,i===12);}
for(const i of [7,15]){const [x,z]=pos(i);cloche(x,z);}
tray(-1.29,dockZ,[0,4,-1,4,-1,0]);tray(0,dockZ,[1,1,-1,1,-1,1]);tray(1.29,dockZ,[7,3,-1,-1,7,3]);
const [tx,tz]=pos(9);
for(const k of [-1,1])for(const l of [-1,1]){
 path(cyan,[[tx+k*.25,.211,tz+l*.50],[tx+k*.43,.211,tz+l*.49],[tx+k*.48,.211,tz+l*.43],[tx+k*.48,.211,tz+l*.31]],.017);
}
ring(gold,tx,.206,tz,.256,.012);ring(cyan,tx,.214,tz,.195,.009);
path(pale,[[tx-.085,.22,tz],[tx+.085,.22,tz]],.012);path(pale,[[tx,.22,tz-.085],[tx,.22,tz+.085]],.012);
const transfer=new THREE.QuadraticBezierCurve3(new THREE.Vector3(tx,.24,tz),new THREE.Vector3(tx+.51,1.02,tz-.10),new THREE.Vector3(tx+1.06,.56,tz));
for(let i=1;i<14;i++){const p=transfer.getPoint(i/14);bead(pale,p.x,p.y,p.z,.022);}
const spark=new THREE.Mesh(sphere,white);scene.add(spark);spark.scale.setScalar(.038);
// A small bent-neon coupe on the ocean ledge.
const lampX=-2.12,lampZ=edge+.17;
cylinder(gold,lampX,.06,lampZ,.17,.07);path(coral,[[lampX-.24,.66,lampZ],[lampX,.40,lampZ],[lampX+.24,.66,lampZ]],.019);
path(coral,[[lampX-.24,.66,lampZ],[lampX+.24,.66,lampZ]],.014);path(coral,[[lampX,.40,lampZ],[lampX,.14,lampZ]],.015);
path(coral,[[lampX-.12,.13,lampZ],[lampX+.12,.13,lampZ]],.013);
bead(pink,lampX+.125,.706,lampZ,.047);
for(const [geo,bank] of groups)for(const [mat,matrices] of bank){
 const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);matrices.forEach((mx,i)=>mesh.setMatrixAt(i,mx));scene.add(mesh);
}
scene.add(new THREE.HemisphereLight(0xffe1ed,0x9580ad,1.75));
for(const [color,power,x,y,z] of [[0xffeed1,2.35,-4,8,3],[0xff7197,1.12,3,4,-5],[0x86e7ff,.82,-4,3,-2]]){
 const l=new THREE.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);
}
function particles(isBubble:boolean){
 const data:number[]=[],motion:number[]=[];
 if(isBubble){for(let j=0;j<bubbles.length;j+=5){data.push(...bubbles.slice(j,j+3));motion.push(bubbles[j+3],bubbles[j+4]);}}
 else for(let i=0;i<85;i++){data.push((random()-.5)*12,.5+random()*2.5,edge+random()*8);motion.push(random(),random());}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(data,3));geo.setAttribute('a',new THREE.Float32BufferAttribute(motion,2));
 const mat=new THREE.ShaderMaterial({uniforms:{t:time,dpr:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 vertexShader:`attribute vec2 a;uniform float t,dpr;varying float glow;void main(){vec3 p=position;float u=fract(a.y+t*${isBubble?'.28':'.063'});glow=sin(u*3.14159);${isBubble?'p.y+=u*a.x;':'p.y+=u*.48;p.x+=sin(t*.28+a.y*45.)*.085;'}gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=dpr*${isBubble?'1.5':'(2.5+a.x*3.)'};}`,
 fragmentShader:`varying float glow;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(${isBubble?'vec3(.84,1.,.96)':'mix(vec3(1.,.45,.64),vec3(1.,.87,.58),glow)'},(1.-smoothstep(0.,1.,r))*glow*.85);}`});
 const p=new THREE.Points(geo,mat);p.renderOrder=4;scene.add(p);return mat;
}
const effects=[particles(true),particles(false)];
// HUD uses CSS-pixel coordinates within a portrait-safe central column.
let width=1,height=1,dpr=1,unit=1,left=0,muted=true;
function capsule(x:number,y:number,w:number,h:number,r=h/2){
 const grad=ctx.createLinearGradient(x,y,x,y+h);grad.addColorStop(0,'rgba(76,46,76,.95)');grad.addColorStop(1,'rgba(37,25,57,.96)');
 ctx.fillStyle=grad;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();ctx.lineWidth=.9;ctx.strokeStyle='#d19a92';ctx.stroke();
}
function textAt(s:string,x:number,y:number,font:string,color:string,align:CanvasTextAlign='center'){
 ctx.font=font;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(s,x,y);
}
function icon(name:string,x:number,y:number,scale:number,color:string){
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.lineCap='round';
 const line=(p:number[][])=>{ctx.beginPath();p.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();};
 const arc=(a:number,b:number,r:number,from:number,to:number)=>{ctx.beginPath();ctx.arc(a,b,r,from,to);ctx.stroke();};
 switch(name){
 case 'audio':line([[-8,-3],[-5,-3],[0,-7],[0,7],[-5,3],[-8,3],[-8,-3]]);if(muted){line([[4,-3],[9,3]]);line([[9,-3],[4,3]]);}else arc(0,0,7,-.8,.8);break;
 case 'reset':arc(0,0,7,-2.3,2.55);line([[-7,-7],[-7,-2],[-2,-3]]);break;
 case 'undo':line([[-9,-3],[-3,-8]]);line([[-9,-3],[-3,2]]);ctx.beginPath();ctx.moveTo(-8,-3);ctx.bezierCurveTo(7,-7,10,-1,7,7);ctx.stroke();break;
 case 'hammer':ctx.rotate(-.62);ctx.strokeRect(-8,-8,16,7);ctx.strokeRect(-2,-1,4,12);break;
 case 'shuffle':line([[-9,-5],[-5,-5],[4,5],[9,5]]);line([[6,2],[9,5],[6,8]]);line([[-9,5],[-5,5],[-2,2]]);line([[2,-2],[5,-5],[9,-5]]);line([[6,-8],[9,-5],[6,-2]]);break;
 case 'column':for(const yy of [-7,-1,5])ctx.strokeRect(-7,yy,6,4);line([[5,-7],[5,8]]);line([[2,5],[5,8],[8,5]]);break;
 case 'coupe':line([[-9,-6],[9,-6],[0,3],[-9,-6]]);line([[0,3],[0,9]]);line([[-5,9],[5,9]]);break;
 case 'cake':line([[-8,1],[8,1],[8,7],[-8,7],[-8,1],[-2,-6],[8,1]]);line([[-7,4],[7,4]]);arc(-2,-6,2,0,tau);break;
 case 'fizz':line([[-6,-6],[-4,8],[5,8],[7,-6],[-6,-6]]);line([[1,0],[5,-10],[8,-10]]);break;
 case 'gift':ctx.strokeRect(-8,-2,16,11);ctx.strokeRect(-9,-5,18,4);line([[0,-5],[0,9]]);arc(-3,-7,3,0,tau);arc(3,-7,3,0,tau);break;
 }
 ctx.restore();
}
function drawHud(){
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
 ctx.translate(left,0);ctx.scale(unit,unit);const H=height/unit,Y=H*.024;
 capsule(17,Y,132,32);textAt('L5',38,Y+16,'italic bold 17px Georgia','#ffe3a2');
 ctx.fillStyle='#aa7983';ctx.fillRect(56,Y+8,1,16);
 textAt('暮色落日吧',97,Y+16,'600 13px "Microsoft YaHei", sans-serif','#fff0e2');
 for(const [j,n] of ['audio','reset'].entries()){const x=340+j*37;capsule(x-15,Y,30,30);icon(n,x,Y+15,.9,'#ffdfc7');}
 // The game wordmark sits in the open sky, clear of the striped solar disc.
 ctx.save();ctx.shadowColor='rgba(55,20,65,.55)';ctx.shadowBlur=9;ctx.shadowOffsetY=2;
 textAt('微 醺 落 日 吧',37,H*.106,'600 13px "Microsoft YaHei", sans-serif','#fff1dc','left');
 textAt('Sunset Lounge',34,H*.15,'italic 35px Georgia, serif','#fff0d7','left');ctx.restore();
 const gy=H*.258;capsule(77,gy-14,258,28);
 for(const [i,n] of ['coupe','cake','fizz','gift'].entries()){
 const x=92+i*64;icon(n,x,gy,.75,['#ffa5bd','#ffce9d','#95f8e4','#ffc7b8'][i]);textAt(i===3?'×2':'0/2',x+24,gy+1,'600 13px Georgia','#fff0d8');
 if(i<3){ctx.fillStyle='#926679';ctx.fillRect(x+44,gy-6,1,12);}
 }
 const by=H*.949;
 for(const [i,name] of ['撤回','碎盘锤','换一批','清整列'].entries()){
 const x=52+i*102;capsule(x-42,by-18,84,36,13);icon(['undo','hammer','shuffle','column'][i],x-22,by,.83,i===2?'#aff3e9':'#ffd59a');
 textAt(name,x+10,by+.5,'600 12px "Microsoft YaHei", sans-serif','#fce7dd');
 }
}
function resize(){
 width=canvas.clientWidth||innerWidth;height=canvas.clientHeight||innerHeight;dpr=Math.min(devicePixelRatio||1,2);
 renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);renderer.getDrawingBufferSize(size.value);
 hud.width=Math.round(width*dpr);hud.height=Math.round(height*dpr);
 unit=Math.min(width/412,height/815);left=(width-412*unit)/2;
 camera.aspect=width/height;camera.updateProjectionMatrix();
 const tilt=59*pi/180, f=Math.tan(14*pi/180);
 const dist=Math.max(22.3,2.61/(f*camera.aspect)+1.6);
 const behind=.40*f*dist/(Math.sin(tilt)-.40*f*Math.cos(tilt));
 const focusZ=edge+behind;
 camera.position.set(0,dist*Math.sin(tilt),focusZ+dist*Math.cos(tilt));camera.lookAt(0,0,focusZ);
 const backH=2*42*f,backW=backH*camera.aspect;
 skyWings.forEach((m,i)=>{const w=Math.min(backW*.27,backH*.21),h=backH*.35;m.scale.set(w,h,1);m.position.set((i?1:-1)*(backW/2-w*.40),backH*.38,-42);});
 effects.forEach(m=>m.uniforms.dpr.value=dpr);drawHud();
}
window.addEventListener('resize',resize);resize();
let start=performance.now();
canvas.addEventListener('pointerdown',e=>{const x=(e.clientX-left)/unit,y=e.clientY/unit,Y=height/unit*.024;
 if(y>=Y&&y<=Y+32){if(Math.abs(x-340)<16){muted=!muted;drawHud();}if(Math.abs(x-377)<16)start=performance.now();}
});
let first=true, shaderFailed=false;
renderer.debug.onShaderError=(_gl,program,vs,fs)=>{
 shaderFailed=true;throw new Error([gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs)].join('\n'));
};
function frame(now:number){
 time.value=(now-start)*.001;transfer.getPoint((time.value*.53)%1,spark.position);
 renderer.render(scene,camera);
 if(first){first=false;if(shaderFailed||gl!.getError()!==gl!.NO_ERROR)throw new Error('Twilight first frame failed');
 (window as any).__conceptReady = true;}
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
