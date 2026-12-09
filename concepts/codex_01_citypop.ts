import * as THREE from 'three';

// All artwork is generated locally. The curved cyclorama and counter share a single camera.
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (!gl) throw new Error('WebGL2 is required for Sunset Bar');
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, .1, 160);
scene.add(camera);
const time = { value: 0 };
const resolution = { value: new THREE.Vector2() };
const tau = Math.PI * 2;
function surface(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c.getContext('2d')!;
}
function texture(c: CanvasRenderingContext2D) {
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return t;
}
let seed = 5391;
function random() { seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed / 4294967296; }
const terrainArt = surface(1600, 600);
function landscape(g: CanvasRenderingContext2D) {
  function polygon(points:number[][], color:string) {
    g.fillStyle=color; g.beginPath(); points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();
  }
  // Wind-combed clouds with a warm, sharp lower edge.
  for (const [x,y,s] of [[210,110,.8],[1030,135,.95],[540,63,.48],[1370,92,.68],[460,198,.35]]) {
    g.save();g.translate(x,y);g.scale(s,s*.6);
    for(let k=0;k<3;k++) {
      g.fillStyle=['#f79fbd','#ffbdd0','#ffd4c5'][k];g.beginPath();
      g.moveTo(-150,10+k*3);g.bezierCurveTo(-100,4,-95,-12,-65,-9);g.bezierCurveTo(-21,-10,-13,-39,11,-28);
      g.bezierCurveTo(28,-28,38,-13,63,-13);g.bezierCurveTo(97,-16,106,2,158,7);
      g.quadraticCurveTo(50,15,-150,10+k*3);g.fill();g.scale(.83,.66);g.translate(16,9);
    }g.restore();
  }
  // Distant coastal hotels, lit balconies and violet foothills.
  polygon([[0,302],[0,251],[56,226],[92,231],[142,246],[209,259],[262,273],[350,287],[413,300]],'#ad86ae');
  for(let i=0;i<35;i++){
    const x=10+i*10, h=random()*36+7, w=7+random()*9;
    g.fillStyle=i%3?'#b18fae':'#9588ab';g.fillRect(x,299-h,w,h);
    g.fillStyle='#fbc2af';g.fillRect(x,299-h,3,h);for(let a=3;a<h;a+=6)g.fillRect(x+5,299-h+a,w-6,1.4);
  }
  // Waterfront pavilion. Coral slab roofs, sea-glass clerestory and projecting balcony.
  polygon([[1270,300],[1370,271],[1450,275],[1510,252],[1600,250],[1600,306]],'#798b9f');
  g.fillStyle='#eec5bd';g.fillRect(1470,218,130,81);g.fillStyle='#55818c';g.fillRect(1485,227,115,28);
  for(let i=1485;i<1600;i+=21){g.fillStyle='#ffd5af';g.fillRect(i,226,3,30);}
  polygon([[1449,212],[1600,203],[1600,216],[1449,223]],'#faab9f');
  g.fillStyle='#cf8f9a';g.fillRect(1458,256,142,7);
  for(let i=1463;i<1600;i+=37)g.fillRect(i,261,4,36);
  // A single little lateen sail gives the ocean a sense of scale.
  polygon([[1099,345],[1127,301],[1127,344]],'#fff0d3');polygon([[1131,312],[1145,342],[1131,342]],'#ffad97');
  polygon([[1095,347],[1151,345],[1141,351],[1105,351]],'#86658a');
  function palm(x:number,y:number,s:number,flip:number) {
    g.save();g.translate(x,y);g.scale(s*flip,s);
    g.fillStyle='#394d66';g.beginPath();g.moveTo(-58,355);g.quadraticCurveTo(-53,143,0,0);g.quadraticCurveTo(-39,151,-33,355);g.fill();
    for(let f=0;f<11;f++){
      const a=-2.96+f*.31, len=125+random()*74, dx=Math.cos(a)*len,dy=Math.sin(a)*len*.59+52;
      const c=f%3?'#364f65':'#4a6673';
      const point=(t:number)=>[dx*t,dy*t-190*t*(1-t)];
      g.strokeStyle=c;g.lineWidth=3;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(dx*.5,dy*.5-95,dx,dy);g.stroke();
      for(let j=1;j<21;j++){
        const t=j/21,[bx,by]=point(t),[ex,ey]=point(t+.055);
        const l=Math.sin(Math.PI*t)**.6*34+2;
        for(const side of [-1,1])polygon([[bx,by],[ex,ey],[bx+dx*.11+side*4,by+side*l+11]],c);
      }
    }g.restore();
  }
  palm(100,107,1.15,1);palm(1521,126,1.32,-1);palm(1433,271,.36,-1);palm(1394,281,.27,1);
}
landscape(terrainArt);
const panorama = new THREE.ShaderMaterial({
  uniforms:{uTime:time,res:resolution,art:{value:texture(terrainArt)}},
  side:THREE.DoubleSide, depthWrite:false,
  vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  uniform float uTime;uniform vec2 res;uniform sampler2D art;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){
    vec2 uv=gl_FragCoord.xy/res;float y=1.-uv.y;
    float aspect=res.x/res.y;
    float x=(uv.x-.5)*aspect;
    float artW=max(aspect,.53);
    vec2 a=vec2(x/artW+.5,y/.36);
    float horizon=.18;
    vec3 col=mix(vec3(.31,.27,.57),vec3(.93,.53,.70),smoothstep(-.05,.12,y));
    col=mix(col,vec3(1.,.75,.56),smoothstep(.085,horizon,y));
    vec2 sun=vec2(x-artW*.075,y-.151);float r=length(sun);
    col+=vec3(.15,.072,.008)*exp(-r*18.);
    float disc=1.-smoothstep(.049,.050,r);
    float stripe=smoothstep(.04,.15,fract(y*240.))+step(y,.151);
    col=mix(col,mix(vec3(1.,.91,.52),mix(vec3(1.,.49,.42),vec3(1.,.30,.55),smoothstep(.16,.188,y)),smoothstep(.135,.177,y)),disc*min(1.,stripe));
    if(y>horizon){
      float d=(y-horizon)/.14;
      col=mix(vec3(.42,.38,.65),vec3(.18,.65,.71),smoothstep(0.,.66,d));
      col=mix(col,vec3(.49,.85,.79),smoothstep(.7,1.2,d));
      float row=log(1.+max(d,0.)*4.)*45.;
      vec2 p=vec2(x*(130./(1.+d*2.))+uTime*.32+sin(floor(row)*8.2)*6.,row);
      float h=hash(floor(p)); float dash=(1.-smoothstep(.18,.48,abs(fract(p.x)-.5)))*(1.-smoothstep(.03,.22,abs(fract(row)-.5)));
      float reflection=exp(-pow(abs(x-artW*.075+sin(row*2.+uTime)*.008)/(.014+.065*d),1.4));
      col=mix(col,mix(vec3(.66,.89,.87),vec3(1.,.86,.60),reflection),dash*smoothstep(.36,.82,h)*(.48+reflection*.49));
      col+=vec3(.37,.15,.023)*reflection*(.45+.35*sin(row));
    }
    vec4 ink=texture2D(art,vec2(a.x,1.-a.y));
    // Canvas artwork samples in linear space, while the painted palette above is display-referred.
    col=mix(col,pow(max(ink.rgb,vec3(0.)),vec3(1./2.2)),ink.a);
    for(int i=0;i<10;i++){float k=float(i);vec2 m=vec2((hash(vec2(k,7.))-.5)*artW,.045+hash(vec2(k,3.))*.22);
      m+=vec2(sin(uTime*.16+k),cos(uTime*.21+k))*.003;
      col+=vec3(.7,.47,.29)*(1.-smoothstep(0.,.0013,length(vec2(x,y)-m)))*(.5+.5*sin(uTime+k));}
    gl_FragColor=vec4(col,1.);
  }`
});
// A swept cyclorama turns from a horizontal sea floor to a rising sky wall.
const sweep=new THREE.PlaneGeometry(220,110,1,40), sp=sweep.attributes.position;
for(let i=0;i<sp.count;i++){const a=(sp.getY(i)/110+.5)*Math.PI*.83-.94;sp.setXYZ(i,sp.getX(i),Math.sin(a)*52,-24-Math.cos(a)*40);}
sweep.computeBoundingSphere();
const background=new THREE.Mesh(sweep,panorama);background.renderOrder=-10;camera.add(background);

const vertex=`
 varying vec3 n; varying vec3 eye; varying vec3 local; varying vec3 paint;
 void main(){local=position;vec4 p=instanceMatrix*vec4(position,1.);
 mat3 m=mat3(instanceMatrix);vec3 nn=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
 n=normalize(normalMatrix*nn);vec4 vp=modelViewMatrix*p;eye=-vp.xyz;paint=instanceColor;
 gl_Position=projectionMatrix*vp;}`;
function finishMaterial(mode:'cel'|'liquid'|'glass'){
  return new THREE.ShaderMaterial({uniforms:{uTime:time},vertexShader:vertex,
    transparent:mode==='glass',depthWrite:mode!=='glass',
    fragmentShader:`
    uniform float uTime;varying vec3 n,eye,local,paint;
    void main(){vec3 N=normalize(n),V=normalize(eye);float l=dot(N,normalize(vec3(-.48,.73,.62)));
    float b=smoothstep(-.16,-.04,l);float c=smoothstep(.55,.68,l);
    vec3 color=paint*mix(vec3(.53,.46,.69),vec3(.92,.87,.96),b);
    color=mix(color,paint*vec3(1.06,1.,.94),c);
    float rim=pow(1.-max(0.,dot(N,V)),3.);
    color+=rim*mix(vec3(.12,.42,.42),vec3(.57,.19,.12),smoothstep(-.1,.6,N.x))*.62;
    float shine=dot(reflect(-normalize(vec3(-.42,.72,.54)),N),V);
    color+=vec3(.18,.14,.12)*smoothstep(.90,.97,shine);
    float alpha=1.;
    ${mode==='liquid'?`float h=clamp(local.y,0.,1.);color*=.78+h*.28;
    color+=paint*.31*smoothstep(.44,.52,h+.018*sin(local.x*8.+uTime));
    float ang=atan(local.z,local.x);
    color+=vec3(.57,.63,.55)*smoothstep(.972,.992,cos(ang-2.13))*smoothstep(.05,.24,h)*(1.-smoothstep(.78,.95,h));
    vec2 p=vec2(ang*3.,h*4.-uTime*.42);p.y+=sin(floor(p.x)*12.);vec2 q=fract(p)-.5;
    color+=vec3(.46,.55,.51)*(1.-smoothstep(.06,.13,length(q)))*smoothstep(.04,.18,h);`:''}
    ${mode==='glass'?`color=mix(vec3(.67,.87,.89),vec3(1.,.83,.68),max(N.x,0.));alpha=.12+rim*.73+smoothstep(.89,.97,shine)*.43;`:''}
    gl_FragColor=vec4(color,alpha);
    #include <colorspace_fragment>
    }`});
}
const cel=finishMaterial('cel'),liquid=finishMaterial('liquid'),glass=finishMaterial('glass');
const geoCache=new Map<string,THREE.BufferGeometry>();
function geometry(key:string,make:()=>THREE.BufferGeometry){if(!geoCache.has(key))geoCache.set(key,make());return geoCache.get(key)!;}
function rounded(w:number,d:number,h:number,r:number){
 return geometry(['r',w,d,h,r].join(),()=>{
  const s=new THREE.Shape(),x=w/2,z=d/2;s.moveTo(-x+r,-z);s.lineTo(x-r,-z);s.quadraticCurveTo(x,-z,x,-z+r);s.lineTo(x,z-r);s.quadraticCurveTo(x,z,x-r,z);s.lineTo(-x+r,z);s.quadraticCurveTo(-x,z,-x,z-r);s.lineTo(-x,-z+r);s.quadraticCurveTo(-x,-z,-x+r,-z);
  const b=Math.min(.017,h*.2);
  return new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:6}).rotateX(-Math.PI/2);
 });
}
const sphere=new THREE.SphereGeometry(1,18,12);
const disk=new THREE.CylinderGeometry(1,1,1,36).translate(0,.5,0);
function profile(key:string,points:number[][]){return geometry(key,()=>new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),32));}
function ring(radius:number,tube:number){return geometry('ring'+radius+','+tube,()=>new THREE.TorusGeometry(radius,tube,8,40).rotateX(-Math.PI/2));}
const batches=new Map<string,{geo:THREE.BufferGeometry,mat:THREE.Material,matrices:THREE.Matrix4[],colors:THREE.Color[]}>();
function part(geo:THREE.BufferGeometry,color:string,x:number,y:number,z:number,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0,mat:THREE.Material=cel){
 const k=geo.uuid+mat.uuid;if(!batches.has(k))batches.set(k,{geo,mat,matrices:[],colors:[]});
 const b=batches.get(k)!;const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
 b.matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(sx,sy,sz)));b.colors.push(new THREE.Color(color));
}
function block(x:number,y:number,z:number,w:number,d:number,h:number,r:number,col:string){part(rounded(w,d,h,r),col,x,y,z);}
function ball(x:number,y:number,z:number,sx:number,sy:number,sz:number,c:string,rz=0){part(sphere,c,x,y,z,sx,sy,sz,0,0,rz);}
function tube(key:string,pts:number[][],rad:number){
 return geometry(key,()=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p as [number,number,number]))),Math.max(16,pts.length*2),rad,7,false));
}
function stamp(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
 const c=surface(w,h);draw(c);return new THREE.MeshBasicMaterial({map:texture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
}
function decal(x:number,y:number,z:number,w:number,d:number,mat:THREE.Material){
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);scene.add(m);return m;
}
const stone=surface(768,768);stone.fillStyle='#f4e3d5';stone.fillRect(0,0,768,768);
for(let i=0;i<5100;i++){
 const x=random()*768,y=random()*768,s=(.2+random()**3*3.8);
 stone.save();stone.translate(x,y);stone.rotate(random()*tau);
 stone.fillStyle=['#eed6cd','#e0bcb6','#c0d1c5','#fdf5e8','#dfc8b9','#a9beb9'][i%6];
 stone.beginPath();stone.moveTo(-s,0);stone.lineTo(-s*.3,-s*.64);stone.lineTo(s*.95,-s*.26);stone.lineTo(s*.42,s*.67);stone.closePath();stone.fill();stone.restore();
}
const stoneMap=texture(stone);stoneMap.wrapS=stoneMap.wrapT=THREE.RepeatWrapping;stoneMap.repeat.set(12,3);
const stepX=1.26,stepZ=1.30,boardD=stepZ*4,edge=-boardD/2-.65;
const slabEnd=14;
block(0,-.35,(edge+slabEnd)/2,64,slabEnd-edge,.32,.12,'#ed9c9b');
decal(0,-.021,(edge+slabEnd)/2,64,slabEnd-edge,new THREE.MeshBasicMaterial({map:stoneMap}));
function bar(z:number,y:number,d:number,col:string){block(0,y,z,64,d,.045,.02,col);}
bar(edge+.01,.02,.14,'#58757e');bar(edge+.016,.074,.044,'#8ef9e0');bar(edge+.135,.019,.05,'#ff819e');
const matW=5.22;
block(0,.01,0,matW,boardD+.23,.065,.18,'#28817e');
block(0,.08,0,matW-.045,boardD+.185,.033,.17,'#86e6ce');
block(0,.116,0,matW-.10,boardD+.13,.048,.15,'#3c9691');
// Fine brushed pile, lighter along the selvage, with a double stitched border.
const velvet=stamp(768,768,c=>{
 for(let i=0;i<19500;i++){
   const x=random()*768,y=random()*768;
   c.fillStyle=i%3?'rgba(207,248,219,.095)':'rgba(16,69,86,.14)';
   c.fillRect(x,y,1+random()*2,.85);
 }
 c.strokeStyle='rgba(193,237,211,.63)';c.lineWidth=1.4;c.setLineDash([4,4]);
 c.beginPath();c.roundRect(5,5,758,758,18);c.stroke();
});
decal(0,.173,0,matW-.13,boardD+.10,velvet);
const champagne='#edb37e', ivory='#fff1da';
function cell(i:number){return [(i%4-1.5)*stepX,(Math.floor(i/4)-1.5)*stepZ];}
function recess(x:number,z:number){block(x,.165,z,1.17,1.20,.019,.115,'#71b6a6');block(x,.188,z,1.13,1.16,.012,.105,'#286e73');block(x,.202,z,1.075,1.099,.008,.09,'#388582');}
for(let i=0;i<16;i++){const [x,z]=cell(i);recess(x,z);}
const shadowMat=stamp(96,96,c=>{const g=c.createRadialGradient(48,48,12,48,48,47);g.addColorStop(0,'rgba(52,38,67,.36)');g.addColorStop(1,'rgba(52,38,67,0)');c.fillStyle=g;c.fillRect(0,0,96,96);});
const shadow=(x:number,y:number,z:number,w:number,d:number)=>decal(x+.03,y,z+.04,w,d,shadowMat);
const martini=profile('martini',[[0,0],[.14,.04],[.96,.89],[1,.99],[.98,1],[0,1]]);
const flute=profile('flute',[[0,0],[.43,.05],[.76,.28],[.96,.81],[.89,1],[0,1]]);
const tumbler=profile('tumbler',[[0,0],[.79,0],[.86,.055],[1,.97],[.99,1],[0,1]]);
const gold='#ffcb7c',cherry='#ca244d';
function cherryTop(x:number,y:number,z:number,r:number){
 ball(x,y,z,r,r*.96,r,cherry);
 part(tube('stem',[[0,0,0],[.011,.031,0],[.033,.055,-.008]],.006),'#624e42',x,y+r*.75,z);
 ball(x-r*.34,y+r*.58,z+r*.53,r*.22,r*.11,r*.15,'#ffd4cc');
}
const sliceArt=stamp(128,128,c=>{
 c.translate(64,64);c.fillStyle='#70ae52';c.beginPath();c.arc(0,0,63,0,tau);c.fill();c.fillStyle='#eff7b0';c.beginPath();c.arc(0,0,56,0,tau);c.fill();
 for(let i=0;i<8;i++){c.fillStyle=i%2?'#acd968':'#c6e47b';c.beginPath();c.moveTo(0,0);c.arc(0,0,51,i*tau/8+.04,(i+1)*tau/8-.04);c.fill();}
});sliceArt.side=THREE.DoubleSide;
function drink(k:number,x:number,y:number,z:number) {
 const stem=k===0||k===2;const base=y+(stem?.112:.015);
 const radius=[.142,.115,.097,.123][k],h=[.157,.246,.235,.215][k];
 if(stem){part(disk,'#d7ece1',x,y,z,.092,.017,.092);part(disk,'#f8e5d2',x,y+.015,z,.018,.107,.018);}
 const col=['#ed5481','#18caca','#ffab61','#af82e0'][k];
 part(k===0?martini:k===2?flute:tumbler,col,x,base,z,radius,h,radius,0,0,0,liquid);
 part(ring(radius*(k===2?.90:1),.008),'#fff0de',x,base+h,z);
 part(ring(radius*.74,.003),'#ffe8cf',x,base+h+.001,z);
 const top=base+h;
 if(k===0)cherryTop(x+.065,top+.027,z-.04,.049);
 if(k===1){part(disk,'#fa82a3',x+.045,top-.07,z-.045,.011,.178,.011,.08,0,-.22);
 const lime=decal(x-.064,top+.034,z+.03,.145,.145,sliceArt);lime.rotation.set(-.68,.18,-.53);}
 if(k===2){part(disk,gold,x+.03,top-.06,z,.007,.144,.007,0,0,-.16);ball(x+.052,top+.09,z,.031,.031,.031,'#fff5df');}
 if(k===3){for(let j=0;j<5;j++){let a=j*tau/5;ball(x+.056+Math.cos(a)*.032,top+.025,z+Math.sin(a)*.032,.030,.017,.026,'#fff2e3');}ball(x+.056,top+.04,z,.016,.012,.016,gold);}
}
function wedge(){
 const s=new THREE.Shape();s.moveTo(-.125,-.092);s.quadraticCurveTo(0,-.149,.124,-.092);s.lineTo(.032,.153);s.closePath();
 return new THREE.ExtrudeGeometry(s,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2);
}
const cake=wedge();
const pudding=profile('custard',[[0,0],[.14,.01],[.145,.034],[.113,.147],[.10,.156],[0,.156]]);
const wrapper=profile('paper',[[0,0],[.095,0],[.134,.125],[0,.125]]);
const swirlPts:number[][]=[];
for(let i=0;i<=56;i++){const t=i/56,a=t*tau*2.45;swirlPts.push([Math.cos(a)*.091*(1-t),.057+t*.128,Math.sin(a)*.091*(1-t)]);}
function dessert(k:number,x:number,y:number,z:number){
 if(k===4){
 let yy=y;for(const [col,h] of [['#e7a66e',.051],['#fff2d8',.036],['#de6273',.022],['#edb886',.047],['#fff4df',.026]] as const){part(cake,col,x,yy,z,1,h,1,0,-.36);yy+=h;}
 ball(x,yy+.044,z+.037,.060,.079,.054,'#dc354f',-.22);
 for(let j=0;j<5;j++)ball(x+(j%3-1)*.022,yy+.038+Math.floor(j/3)*.03,z+.083,.004,.006,.003,'#ffd39d');
 ball(x-.018,yy+.111,z+.033,.035,.011,.019,'#57975e');
 }else if(k===5){
 part(pudding,'#ffd484',x,y,z);part(disk,'#ac502e',x,y+.146,z,.114,.019,.114);
 for(const [a,h] of [[.9,.053],[2.55,.031],[.2,.034]])ball(x+Math.cos(a)*.11,y+.145-h*.45,z+Math.sin(a)*.11,.019,h,.019,'#b85e37');
 cherryTop(x-.016,y+.197,z,.043);
 }else if(k===6){
 let yy=y;for(const [c,h] of [['#ae8552',.041],['#b6ce7b',.067],['#fff1cc',.027],['#84b16e',.067]] as const){block(x,yy,z,.23,.216,h,.022,c);yy+=h;}
 ball(x-.03,yy+.019,z,.056,.025,.031,'#e4ebaf');part(rounded(.054,.04,.009,.004),gold,x+.039,yy+.014,z,.95,1,1,0,.64,.13);
 }else{
 part(wrapper,'#a46360',x,y,z);for(let j=0;j<11;j++){let a=tau*j/11;ball(x+Math.cos(a)*.111,y+.071,z+Math.sin(a)*.111,.011,.056,.011,'#c28273');}
 ball(x,y+.127,z,.131,.064,.128,'#713e41');part(tube('icing',swirlPts,.034),'#ff9db2',x,y+.079,z);
 ball(x,y+.266,z,.021,.032,.021,'#ffd1ce',-.37);
 }
}
function tray(x:number,y:number,z:number,items:number[]){
 shadow(x,y-.011,z,1.31,1.2);block(x,y,z,1.065,1.01,.042,.13,'#bc8880');block(x,y+.043,z,1.07,1.015,.025,.13,champagne);
 block(x,y+.071,z,1.027,.969,.029,.119,ivory);
 for(let i=0;i<6;i++){
 const px=x+(i%3-1)*.312,pz=z+(Math.floor(i/3)-.5)*.421;
 part(disk,'#e4c8b5',px,y+.103,pz,.143,.006,.152);
 part(disk,'#ecd9c6',px,y+.111,pz+.006,.129,.004,.135);
 if(items[i]>=0){if(items[i]<4)drink(items[i],px,y+.117,pz);else dessert(items[i],px,y+.117,pz);}
 }
}
function gift(x:number,z:number,invert:boolean){
 const b=.222;shadow(x,b,z,1.13,1.09);
 block(x,b,z,.81,.77,.23,.066,invert?'#f4b4ba':'#ec8eaa');
 block(x,b+.238,z,.855,.808,.066,.074,invert?'#ffd0ce':'#ffaec2');
 const silk=invert?'#dc6389':'#ba4d77';block(x,b+.307,z,.113,.795,.012,.015,silk);
 block(x,b+.311,z,.836,.096,.012,.016,silk);block(x,b+.012,z+.395,.108,.016,.284,.008,silk);
 for(const dir of [-1,1]){
 const path:number[][]=[[0,.012,0],[.09,.123,-.06],[.229,.137,-.062],[.244,.077,-.008],[.124,.027,.027],[0,.016,0]];
 part(tube('bow',path,.031),silk,x,b+.325,z,dir,1,1);
 part(tube('tail',[[0,0,0],[.07,.021,.075],[.136,.008,.16],[.163,-.015,.24]],.025),'#ee7c9d',x,b+.33,z,dir,1,1);
 }ball(x,b+.368,z,.061,.046,.045,gold);
}
const badge=stamp(128,128,c=>{c.fillStyle='#ffdd91';c.beginPath();c.arc(64,64,61,0,tau);c.fill();c.strokeStyle='#af744f';c.lineWidth=3;c.stroke();c.fillStyle='#70435a';c.font='bold 78px Georgia';c.textAlign='center';c.fillText('2',64,91);});
function cloche(x:number,z:number,k:number){
 const y=.227;shadow(x,y,z,1.15,1.1);
 part(disk,'#bd8c75',x,y,z,.477,.055,.477);part(disk,ivory,x,y+.051,z,.457,.025,.457);
 dessert(k,x,y+.08,z);const dome=geometry('dome',()=>new THREE.SphereGeometry(1,44,22,0,tau,0,Math.PI*.5));
 part(dome,'white',x,y+.088,z,.424,.419,.424,0,0,0,glass);
 part(ring(.424,.018),champagne,x,y+.09,z);ball(x,y+.534,z,.061,.046,.061,gold);
 const seal=decal(x+.225,y+.21,z+.334,.239,.239,badge);seal.rotation.x=-.99;seal.renderOrder=3;
}
const arrangement:Record<number,number[]>={
 0:[0,0,-1,4,4,-1],2:[1,1,3,1,-1,-1],4:[5,5,-1,2,2,-1],5:[3,3,-1,7,-1,-1],
 7:[6,6,6,2,-1,-1],8:[4,4,-1,0,-1,-1],10:[1,1,-1,4,-1,-1],13:[7,7,-1,3,-1,-1],15:[2,2,5,-1,-1,5]
};
Object.entries(arrangement).forEach(([id,items])=>{const [x,z]=cell(+id);tray(x,.224,z,items);});
for(const i of [1,11]){const [x,z]=cell(i);gift(x,z,i===11);}
for(const i of [3,12]){const [x,z]=cell(i);cloche(x,z,i===3?4:6);}

// The preview is confined to its own well. A bead train travels toward the adjacent mojitos.
const [targetX,targetZ]=cell(9);
const targetArt=stamp(384,384,c=>{
 c.shadowColor='#5effe0';c.shadowBlur=16;c.lineWidth=6;c.strokeStyle='#9dffed';c.beginPath();c.roundRect(17,17,350,350,34);c.stroke();c.shadowBlur=0;
 c.strokeStyle='#ffe09a';c.lineWidth=8;
 for(const [x,y,angle] of [[34,34,0],[350,34,Math.PI/2],[350,350,Math.PI],[34,350,-Math.PI/2]]){
 c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(0,31);c.lineTo(0,10);c.quadraticCurveTo(0,0,10,0);c.lineTo(31,0);c.stroke();c.restore();}
 c.fillStyle='rgba(165,255,229,.12)';c.beginPath();c.roundRect(30,30,324,324,24);c.fill();
 for(let i=0;i<6;i++){c.strokeStyle='rgba(190,255,228,.48)';c.lineWidth=2;c.beginPath();c.arc(93+i%3*98,127+Math.floor(i/3)*126,33,0,tau);c.stroke();}
 c.strokeStyle='#fff2b4';c.lineWidth=6;c.beginPath();c.moveTo(192,166);c.lineTo(192,214);c.moveTo(168,190);c.lineTo(216,190);c.stroke();
});
decal(targetX,.227,targetZ,1.14,1.17,targetArt);
const arc=new THREE.QuadraticBezierCurve3(new THREE.Vector3(targetX+.19,.28,targetZ),new THREE.Vector3(targetX+.64,.95,targetZ-.15),new THREE.Vector3(targetX+1.05,.54,targetZ-.12));
const arcLine=new THREE.Mesh(new THREE.TubeGeometry(arc,42,.009,7,false),new THREE.MeshBasicMaterial({color:'#ffe09c'}));scene.add(arcLine);
const flashMat=new THREE.MeshBasicMaterial({color:'#fff4c2'});
const beads=Array.from({length:4},()=>{const m=new THREE.Mesh(sphere,flashMat);m.scale.setScalar(.024);scene.add(m);return m;});

// Inlaid lettering is painted on the counter, including a custom fan-shell house mark.
function shell(c:CanvasRenderingContext2D,x:number,y:number,s:number){
 c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=c.fillStyle as string;c.lineWidth=1.6;
 for(let i=0;i<=8;i++){let a=Math.PI*(1.03+i*.94/8);c.beginPath();c.moveTo(0,7);c.lineTo(Math.cos(a)*16,Math.sin(a)*17);c.stroke();}
 c.beginPath();c.arc(0,0,16,Math.PI,tau);c.stroke();c.fillRect(-5,7,10,2);c.restore();
}
const sign=stamp(1500,132,c=>{
 c.fillStyle='#416f71';shell(c,57,72,2.3);
 c.font='italic bold 74px Georgia,serif';c.fillText('Sunset Bar',124,91);
 c.font='bold 32px "Microsoft YaHei",sans-serif';c.fillText('微醺落日吧',558,85);
 c.fillStyle='#a6756f';c.font='bold 25px Georgia,serif';c.textAlign='right';c.fillText('P Â T I S S E R I E    •    C O C K T A I L S',1475,82);
});
decal(0,.04,(edge-.0-boardD/2)/2,5.06,.47,sign);
const dockZ=3.53;
block(0,.022,dockZ,4.83,1.39,.065,.19,'#c68583');
block(0,.089,dockZ,4.80,1.36,.036,.18,'#ffabc1');
block(0,.127,dockZ,4.73,1.29,.064,.15,'#377f82');
block(0,.193,dockZ,4.62,1.20,.017,.12,'#398b89');
for(const [i,items] of [[0,[4,4,0,-1,-1,-1]],[1,[1,1,-1,1,-1,-1]],[2,[6,6,7,-1,-1,-1]]] as [number,number[]][]){
 const x=(i-1)*1.46;
 if(i===1){block(x,.221,dockZ,1.17,1.103,.018,.13,'#97ffe2');shadow(x,.246,dockZ,1.26,1.2);}
 tray(x,i===1?.319:.221,dockZ,items);
}
for(const b of batches.values()){
 const inst=new THREE.InstancedMesh(b.geo,b.mat,b.matrices.length);
 b.matrices.forEach((m,i)=>{inst.setMatrixAt(i,m);inst.setColorAt(i,b.colors[i]);});
 if(b.mat===glass)inst.renderOrder=2;
 scene.add(inst);
}

// A transparent, resolution-independent HUD. Everything underneath remains a WebGL scene.
const hud=document.createElement('canvas');hud.setAttribute('aria-label','L5 落日海滨吧 · 目标与道具');
hud.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
document.body.appendChild(hud);
const ctx=hud.getContext('2d')!;
type Icon='audio'|'reset'|'undo'|'hammer'|'swap'|'column'|'gift'|'cocktail'|'cake'|'mousse';
function icon(c:CanvasRenderingContext2D,id:Icon,x:number,y:number,s:number,ink:string){
 c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=1.6;c.lineCap='round';c.lineJoin='round';
 const path=(p:string,fill=false)=>{const q=new Path2D(p);if(fill)c.fill(q);else c.stroke(q);};
 if(id==='audio'){path('M-8 -3 L-4 -3 L1 -7 V7 L-4 3 H-8 Z');path('M4 -4 Q8 0 4 4');}
 if(id==='reset'){path('M-6 -2 A7 7 0 1 1 -6 4 M-7 -7 V-1 H-1');}
 if(id==='undo')path('M-3 -7 L-8 -2 L-3 3 M-7 -2 H1 Q9 -2 7 6');
 if(id==='hammer'){path('M-6 7 L3 -2 M-2 -5 L2 -9 L9 -2 L5 2 Z');}
 if(id==='swap')path('M-8 -3 H7 L3 -7 M8 3 H-7 L-3 7');
 if(id==='column')path('M-7 -7 H-4 V7 H-7 Z M0 -7 H3 V7 H0 Z M8 -6 V6 M5 3 L8 6 L11 3');
 if(id==='gift'){path('M-7 -2 H7 V7 H-7 Z M-8 -4 H8 V-1 H-8 Z M0 -4 V7');path('M0 -4 C-10 -4 -6 -13 0 -4 C7 -12 10 -5 0 -4');}
 if(id==='cocktail'){path('M-8 -6 H8 L0 2 Z',true);path('M0 1 V8 M-4 8 H4');}
 if(id==='cake'){path('M-8 -2 L3 -6 L8 -2 V6 H-8 Z',true);c.strokeStyle='#ffeddd';path('M-7 2 H7');c.fillStyle='#c94f69';c.beginPath();c.arc(1,-6,2.6,0,tau);c.fill();}
 if(id==='mousse'){path('M-7 -4 L1 -8 L8 -4 V6 L0 8 L-7 5 Z',true);c.strokeStyle='#f4e8c6';path('M-6 0 L0 3 L7 0');}
 c.restore();
}
let muted=false;
function hudPaint(){
 const w=innerWidth,h=innerHeight,ratio=hud.width/w;
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
 const u=Math.min(w/412,h/860,1.28),left=(w-Math.min(w,Math.max(700*u,w*.78)))/2+16*u,right=w-left;
 function pill(x:number,y:number,bw:number,bh:number,color:string,stroke:string){
 ctx.fillStyle=color;ctx.strokeStyle=stroke;ctx.lineWidth=1;
 ctx.beginPath();ctx.roundRect(x,y,bw,bh,bh*.5);ctx.fill();ctx.stroke();
 }
 ctx.save();ctx.translate(left,17*u);ctx.scale(u,u);
 pill(0,0,143,32,'rgba(255,241,225,.88)','#ffeadc');pill(4,4,34,24,'#426f75','#426f75');
 ctx.fillStyle='#fff2d8';ctx.font='bold 13px Georgia';ctx.textAlign='center';ctx.fillText('L5',21,21);
 ctx.fillStyle='#514967';ctx.font='bold 14px "Microsoft YaHei",sans-serif';ctx.fillText('落日海滨吧',89,21);
 pill(0,40,191,28,'rgba(255,239,228,.80)','rgba(255,239,228,.9)');
 const goals:Icon[]=['cocktail','cake','mousse','gift'];goals.forEach((id,i)=>{
 const x=14+i*47;icon(ctx,id,x,54,.84,['#ab527d','#df997f','#7f9c6f','#b86882'][i]);
 ctx.fillStyle='#534b61';ctx.font='bold 12px Georgia';ctx.textAlign='left';ctx.fillText(i===3?'×2':'0/2',x+11,58);
 });ctx.restore();
 for(let i=0;i<2;i++){let x=right-(i===0?53:16)*u,y=33*u;pill(x-15*u,y-15*u,30*u,30*u,'rgba(255,241,227,.83)','#ffedde');icon(ctx,i===0?'audio':'reset',x,y,.87*u,'#60546e');if(i===0&&muted){ctx.beginPath();ctx.moveTo(x-7*u,y+7*u);ctx.lineTo(x+7*u,y-7*u);ctx.strokeStyle='#a55171';ctx.stroke();}}
 const bw=86*u,gap=7*u,start=(w-(4*bw+3*gap))/2,base=h-54*u;
 const names=['撤回','碎盘锤','换一批','清整列'];const icons:Icon[]=['undo','hammer','swap','column'];
 for(let i=0;i<4;i++){
 const x=start+i*(bw+gap);ctx.save();ctx.shadowColor='#966a7652';ctx.shadowBlur=5*u;ctx.shadowOffsetY=2*u;
 pill(x,base,bw,34*u,['#fce6db','#f4d8de','#d9ece0','#e6dff0'][i],'#fff5e8');ctx.restore();
 icon(ctx,icons[i],x+18*u,base+17*u,.87*u,'#6c5968');ctx.font='bold '+12*u+'px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.fillStyle='#5c5063';ctx.fillText(names[i],x+54*u,base+21*u);
 }
}
const pitch=THREE.MathUtils.degToRad(59);
function fit(){
 const w=innerWidth,h=innerHeight,pixel=Math.min(devicePixelRatio||1,2);
 renderer.setPixelRatio(pixel);renderer.setSize(w,h,false);renderer.getDrawingBufferSize(resolution.value);
 camera.aspect=w/h;
 // Fit the front row in width, reserving a fixed seaside window above the slab.
 const dist=Math.max(22.1,5.67/(2*Math.tan(THREE.MathUtils.degToRad(14))*camera.aspect)+1.36);
 camera.position.set(0,dist*Math.sin(pitch),dist*Math.cos(pitch));camera.lookAt(0,0,0);camera.updateMatrixWorld();
 camera.updateProjectionMatrix();
 const lip=new THREE.Vector3(0,.08,edge).project(camera);
 camera.projectionMatrix.elements[9]+=lip.y-.40;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 hud.width=Math.round(w*pixel);hud.height=Math.round(h*pixel);hudPaint();
}
fit();window.addEventListener('resize',fit);
let epoch=performance.now();
canvas.addEventListener('pointerup',e=>{
 const u=Math.min(innerWidth/412,innerHeight/860,1.28),right=innerWidth-((innerWidth-Math.min(innerWidth,Math.max(700*u,innerWidth*.78)))/2+16*u);
 if(Math.abs(e.clientY-33*u)>16*u)return;
 if(Math.abs(e.clientX-(right-53*u))<16*u){muted=!muted;hudPaint();}
 if(Math.abs(e.clientX-(right-16*u))<16*u){muted=false;epoch=performance.now();hudPaint();}
});
let ready=false, shaderError=false;
renderer.debug.onShaderError=(ctx,program,vs,fs)=>{shaderError=true;console.error(ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));};
function frame(now:number){
 time.value=(now-epoch)*.001;
 targetArt.opacity=.91+.09*Math.sin(time.value*2.4);
 beads.forEach((m,i)=>m.position.copy(arc.getPoint((time.value*.46+i/4)%1)));
 renderer.render(scene,camera);
 if(!ready){if(shaderError||gl!.getError()!==gl!.NO_ERROR)throw new Error('Sunset Bar first frame failed');
 ready=true;(window as any).__conceptReady = true;}
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
