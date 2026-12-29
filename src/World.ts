import {indexedExact,spatialGroups,mergeRigidChildren} from "./GeometryReuse";
import * as T from "three";
import {surface,softShadow,studioDome,type Finish} from "./Surface";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {gateBottom,gateLift,type Chapter} from "./Campaign";
import {containsDeck} from "./Config";
import {closestScenicHit,type Bounds} from "./CameraSafety";
import {surfaceAt,sweeperX} from "./Themes";
import {createItemVisual,animateItemVisual} from "./ItemArt";
import type {Game} from "./Game";
// One instanced draw per primitive: every bench, flower and window remains true 3D.
const PI=Math.PI;
// Every stage uses the exact same primitive meshes/material definitions for a
// given detail level. Keep these immutable for the app lifetime; instance
// transforms, palette colors, signs, mechanisms and other scene state are local.
const resourceCache=new Map<boolean,{geos:Record<string,T.BufferGeometry>;material:T.Material;surfaceMats:Map<string,T.Material>}>();
const sharedGeometries=new Set<T.BufferGeometry>(),sharedMaterials=new Set<T.Material>();
function worldResources(low:boolean){let old=resourceCache.get(low);if(old)return old;
const geos:Record<string,T.BufferGeometry>={b:new T.BoxGeometry(),bev:low?new T.BoxGeometry():new RoundedBoxGeometry(1,1,1,2,.035),s:new T.SphereGeometry(1,low?10:20,low?7:13),c:new T.CylinderGeometry(1,1,1,low?10:22),p:new T.ConeGeometry(1,1,24),t:new T.TorusGeometry(1,.10,low?4:8,low?18:40),arc:new T.TorusGeometry(1,.105,low?4:8,low?12:30,PI),leaf:new T.SphereGeometry(1,low?8:14,low?5:9),roof:new T.ConeGeometry(1,1,4)};
// Irregular, tessellated rock profiles: stable silhouettes with surface-space mineral textures.
const rockGeo=new T.IcosahedronGeometry(1,low?1:3);
const rockPos=rockGeo.getAttribute("position");for(let i=0;i<rockPos.count;i++){
 const x=rockPos.getX(i),y=rockPos.getY(i),z=rockPos.getZ(i);
 const f=1+.075*Math.sin(x*12+y*4.1)*Math.cos(z*8.4-y*7)+.046*Math.sin((x+z)*19);
 rockPos.setXYZ(i,x*f,y*f,z*f)
}rockGeo.computeVertexNormals();
if(!low){const normals=rockGeo.getAttribute("normal"),n=new T.Vector3(),r=new T.Vector3();
 for(let i=0;i<normals.count;i++){n.fromBufferAttribute(normals,i);r.fromBufferAttribute(rockPos,i).normalize();n.lerp(r,.64).normalize();normals.setXYZ(i,n.x,n.y,n.z)}normals.needsUpdate=true;}
geos.rock=rockGeo;
geos.pine=low?new T.ConeGeometry(1,1,10,1):new T.LatheGeometry([
 new T.Vector2(0,-.5),new T.Vector2(.88,-.5),new T.Vector2(1,-.45),new T.Vector2(.84,-.29),new T.Vector2(.55,-.13),new T.Vector2(.31,.14),new T.Vector2(0,.5)
],18);
// Exact indexing only after custom rock normals are final.
for(const key of Object.keys(geos)){const g=geos[key];if(!g.index){geos[key]=indexedExact(g);g.dispose()}}
const material=low?new T.MeshLambertMaterial():new T.MeshStandardMaterial({roughness:.70,metalness:.09});
 const surfaceMats=new Map<string,T.Material>();const data={geos,material,surfaceMats};resourceCache.set(low,data);
 for(const g of Object.values(geos))sharedGeometries.add(g);sharedMaterials.add(material);return data;
}
export function world(scene:T.Scene,L:Chapter, low=false){
const root=new T.Group();scene.add(root);const pal=L.palette;const spring=L.theme==="spring",winter=L.theme==="winter",campus=L.theme==="campus";
const environment=low?null:studioDome(),fog=new T.FogExp2(pal.fog,.018),background=new T.Color(pal.sky);
function activate(){if(root.parent!==scene)scene.add(root);scene.environment=environment;scene.environmentIntensity=.34;scene.fog=fog;scene.background=background}
activate();
const shared=worldResources(low),{geos,material,surfaceMats}=shared;
const cake=0xffd999, metal=0xb48a58, dark=pal.trim;
const batches=new Map<string,{m:T.Matrix4;c:T.Color}[]>();const temp=new T.Object3D();
const cameraBoxes:Bounds[]=[],cameraBounds=new T.Box3(),localBox=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5));

function put(k:string,x:number,y:number,z:number,sx:number,sy:number,sz:number,col:number,rx=0,ry=0,rz=0){temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(sx,sy,sz);temp.updateMatrix();
 if((k==="b"||k==="bev")&&sx>.9&&sy>1.05&&sz>.15&&y+sy/2>.85&&(Math.abs(x)>4.5||z<-7.6)){
  cameraBounds.copy(localBox).applyMatrix4(temp.matrix).expandByScalar(.08);
  cameraBoxes.push({min:{...cameraBounds.min},max:{...cameraBounds.max}});
 }
 const board=pal.boards.includes(col),grain:Finish|"plain"|"glaze"=col===0xe2edf3?"snow":col===0xaad8e7?"ice":col===0x9eafa8?"wet":spring&&(col===0xa23037||col===0xcb4339||col===0xce4a39)?"lacquer":col===0xc4dde0?"glaze":col===0xb2ad8d?"clay":board?((L.id==="garden"||L.id==="festival"||spring||campus||winter)?"slate":"oak"):low?"plain":col===metal||col===dark&&L.id==="orbit"?"bronze":k==="rock"?"granite":k==="pine"?"pine":k==="leaf"?"leaf":[0xb07858,0xe3b78c,0x936346,0x794c42,0x815a46,0x67564b].includes(col)?"oak":[0xf3c57f,0xca8747,0xd8b98d].includes(col)?"pastry":[0xa55841,0xb66f4b,0xd28b60,0xa7523e].includes(col)?"clay":k==="b"&&sy>.2&&sx>1?"slate":"plain";
 if(!low&&k==="b"&&sy>.14&&sx>.15&&sz>.15&&Math.max(sx,sy,sz)<9)k="bev";k=k+"|"+grain;if(!batches.has(k))batches.set(k,[]);batches.get(k)!.push({m:temp.matrix.clone(),c:new T.Color(col)});}
const b=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0)=>put("b",x,y,z,w,h,d,c,rx,ry,rz);
const egg=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0)=>put("s",x,y,z,w,h,d,c,rx,ry,rz);
const cyl=(x:number,y:number,z:number,r:number,h:number,c:number,rx=0,ry=0,rz=0)=>put("c",x,y,z,r,h,r,c,rx,ry,rz);
const hoop=(x:number,y:number,z:number,r:number,c:number,rx=0,ry=0,rz=0)=>put("t",x,y,z,r,r,r,c,rx,ry,rz);
function rod(a:number[],v:number[],r:number,c:number){const start=new T.Vector3(...a),delta=new T.Vector3(...v).sub(start),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());const e=new T.Euler().setFromQuaternion(q);cyl(start.x+delta.x*.5,start.y+delta.y*.5,start.z+delta.z*.5,r,delta.length(),c,e.x,e.y,e.z)}
const sky=new T.Mesh(new T.SphereGeometry(85,28,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(pal.sky)},bottom:{value:new T.Color(pal.horizon)}},vertexShader:"varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"uniform vec3 top;uniform vec3 bottom;varying vec3 p;void main(){float h=smoothstep(-0.19,0.72,normalize(p).y);gl_FragColor=vec4(mix(bottom,top,h),1.);\n#include <colorspace_fragment>\n}"}));root.add(sky);if(low){sky.visible=false;scene.background=new T.Color(pal.sky).lerp(new T.Color(pal.horizon),.56)}
const fill=new T.HemisphereLight(winter?0xe2f3ff:L.id==="harbor"?0xd6e8fa:0xf8eddd,pal.shadow,1.43),sun=new T.DirectionalLight(winter?0xe3f4ff:spring?0xffcf8e:L.id==="orbit"?0xf3d7f8:L.id==="harbor"?0xb9d5ff:0xffdda6,2.83),rim=new T.DirectionalLight(pal.sky,1.2);root.add(fill,sun,sun.target,rim);rim.position.set(-6,6,-9);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:.1,far:38});sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.014;sun.shadow.bias=-.00016;sun.shadow.radius=2.2;
let seed=129+L.difficulty*39;const rand=()=>(seed=Math.imul(seed,1664525)+1013904223|0,(seed>>>0)/4294967296);
let segment=0;for(const [n,x,z,w,d,y,h,a=0,heading=0] of L.boxes){segment++;
 const c=Math.cos(heading),sn=Math.sin(heading),px=(xx:number,zz:number)=>x+xx*c+zz*sn,pz=(xx:number,zz:number)=>z-xx*sn+zz*c;
 const bed=(xx:number,yy:number,zz:number,ww:number,hh:number,dd:number,color:number)=>b(px(xx,zz),yy+(L.adventure?y:0),pz(xx,zz),ww,hh,dd,color,0,heading);

 if(n==="save"||n==="end"){const fin=n==="end",c=fin?pal.accent:0x47ba99;
 for(const side of [-1,1]){const xx=x+side*(w/2+.08);cyl(xx,1.08,z,.055,2.35,metal);egg(xx,2.28,z,.11,.13,.11,cake);b(xx+side*.28,1.87,z,.55,.36,.045,c);b(xx+side*.28,1.9,z,.45,.035,.051,0xffdab0)}
 if(fin){rod([x-w/2,2.46,z],[x+w/2,2.46,z],.038,metal);for(let j=0;j<14;j++){const xx=x+w*((j+.5)/14-.5);b(xx,2.39,z,w/14,.15,.05,j%2?c:cake);put("p",xx,2.21,z,w/30,.3,.04,j%2?cake:c,0,0,PI)}}
 for(let j=0;j<14;j++)b(x+w*((j+.5)/14-.5),.012,z,w/14,.018,.24,j%2?c:cake);continue}
 if(n==="downRamp"){b(x,y-h/2,z,w,h,d,pal.boards[1],a,heading);for(let j=-1;j<=1;j++)b(x+j*w*.31,y+.015,z,.045,.025,d*.99,0xd6c6a0,a,heading);continue}
 if(n==="block"||n==="ramp"){b(x,y-h/2,z,w,h,d,n==="ramp"?metal:0xb95b42,a);for(let j=-1;j<=1;j++)b(x+j*w*.27,y-h/2,z-d*.5-.012,.12,h*.85,.025,cake,.0,.0,-.4);continue}
 const seam=(n==="curve"||n==="clockCurve"||n==="hiddenTrail")?(segment%4)*.0008:0;
 bed(0,-.29+seam,0,w,.5,d,pal.floor);bed(0,-.53,0,w*.96,.1,d*.997,dark);
 if(L.id==="garden"||L.id==="festival"){bed(0,-.1,0,w+.07,.095,d, L.id==="garden"?0xae9469:0xbacbda)}
 const N=Math.ceil(d/(L.id==="bakery"?.9:n==="curve"?.8:1.32));for(let i=0;i<N;i++){
 const zz=-d*.5+(i+.5)*d/N,road=surfaceAt(L,pz(0,zz)),boardColor=n==="hiddenTrail"?[0x637c59,0x7a805c,0x747b62][i%3]:road==="snow"?0xe2edf3:road==="ice"?0xaad8e7:road==="wet"?0x9eafa8:winter?[0xb0b4ad,0xbfc3bb,0xa9b2ad][i%3]:pal.boards[i%pal.boards.length];
 bed(0,-.058+seam,zz,w,.115,d/N-.012,boardColor);
 if(winter&&road!=="dry"){for(const sd of [-1,1]){bed(sd*(w/2-.14),.027+seam,zz,.23,.043,d/N-.03,0xe2edf3);if(i%2===0)egg(px(sd*(w/2-.18),zz),.042,pz(sd*(w/2-.18),zz),.16,.075,.43,0xe2edf3)}}else if(winter&&i%2===0){for(const sd of [-1,1])bed(sd*(w/2-.46),.013,zz,.32,.012,d/N-.05,0xcab78c)}
 if(campus&&i%2===0){for(const sd of [-1,1])bed(sd*w*.32,.012,zz,.065,.012,d/N-.10,0xf3e7cf)}
 if(spring&&i%3===0){bed(0,.012,zz,.42,.012,.10,0xf1c77f);for(const sd of [-1,1])bed(sd*.23,.014,zz+.17,.09,.012,.29,0xb97443)}
 for(const side of [-1,1]){const xx=side*(w/2-.19);if(n!=="hiddenTrail")bed(xx,.011+seam,zz,.075,.02,d/N-.08,i%3===0?pal.accent:cake);else if(i%2===0)put("leaf",px(xx,zz),.028,pz(xx,zz),.22,.055,.38,0x566e49,0,heading);if(i%3===0)cyl(px(xx-side*.14,zz),.013+seam,pz(xx-side*.14,zz),.043,.019,metal)}
 if(L.id==="bakery"&&i%2===0){const xx=(rand()-.5)*w*.54;bed(xx,.002,zz,(.12+rand()*.12)*w,.005,.014,0xce925e)}
 if((n==="curve"||n==="iceCurve"||n==="clockCurve")&&i%3===0){bed(0,.016+seam,zz,.38,.016,.065,0x487e75);for(const side of [-1,1])b(px(.115*side,zz+.12),.02+seam,pz(.115*side,zz+.12),.27,.016,.055,0x487e75,0,heading+side*.57)}
 }
 for(const side of [-1,1])for(let j=1;j<d;j+=4){const xx=side*w*.4,zz=-d/2+j;bed(xx,-1.42,zz,.23,1.7,.25,dark);rod([px(xx,zz),-1.6,pz(xx,zz)],[px(xx,zz+.93),0,pz(xx,zz+.93)],.07,metal)}

}
for(const [green,red] of L.jumps){for(const [z,col] of [[green,0x198f77],[red,0xc04b34]]){b(0,.015,z,2.8,.018,.54,col);for(const s of [-1,1])b(.14*s,.031,z,.42,.015,.075,0xfff4cd,0,s*.54)}}
for(const z of L.gates){b(0,.019,z-(winter?6.8:3.8),3.8,.025,.32,0xd8a85f);for(const side of [-1,1]){b(side*2.55,1.92,z,.27,3.85,.39,spring?0xa23037:campus?0x72828b:0x4c565a);b(side*2.55,3.9,z,.56,.34,.57,metal);rod([side*2.55,.45,z-.55],[side*2.55,2,z],.1,metal)}}
const signTextures:T.Texture[]=[];
function sign(x:number,z:number,lines:string[],bg:string,fg:string="#fff6dc",y=1.62,w=1.64,h=.94){
 const canvas=document.createElement("canvas");canvas.width=384;canvas.height=224;const c=canvas.getContext("2d")!;c.fillStyle=bg;c.fillRect(0,0,384,224);c.strokeStyle="#fffbe2";c.lineWidth=7;c.strokeRect(12,12,360,200);c.fillStyle=fg;c.textAlign="center";c.textBaseline="middle";c.font="bold 52px system-ui, sans-serif";c.fillText(lines[0],192,lines.length>1?70:112,340);if(lines.length>1){c.font="bold 31px system-ui, sans-serif";c.fillText(lines[1],192,156,340)}const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.minFilter=T.LinearFilter;signTextures.push(tex);
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));m.position.set(x,y,z);m.rotation.y=Math.PI;root.add(m);cyl(x,.65,z,.052,1.4,metal);
}
for(const speed of L.speedZones??[]){for(let x=-2.12;x<=2.15;x+=.61)b(x,.024,speed.from,.42,.022,.55,0xf9f0d6);for(let z=speed.from+1;z<speed.to;z+=1.1)b(0,.018,z,.12,.012,.64,0xf5deb0);sign(-3.12,speed.from-2.6,["减速 2.6","校内限速"],"#28685d");}
for(const ball of L.sweepers??[]){for(let x=-3.1;x<=3.1;x+=.52)b(x,.026,ball.z,.36,.018,.24,0xfac66f);sign(4.3,ball.z-3,[L.id==="turntable"?"滚动齿轮":"练习球","观察再过"],"#a35a37");}
if(winter)for(const zone of L.surfaces??[]){const x=L.path==="ice"?0:-3.4;sign(x-3.0,zone.from-1,[zone.kind==="ice"?"结冰路面":"积雪路面","提前减速 / 轻转"],"#31698e");}

const leaves=[0x477b67,0x77aa79,0x3c8059,0x8eb383];
if(L.theme==="workshop"){
 // Miniature wooden toy atelier: copper drive wheels, tall joinery shelving,
 // painted blocks, spools, and work lamps are independent solid models.
 b(0,-3.2,L.end*.5,90,.35,L.end+50,0x77685a);
 for(let i=0;i<7;i++)for(const sd of [-1,1]){
  const x=sd*8.7,z=-5+i*8.9,w=4.8,d=5.3;
  b(x,.0,z,w,.24,d,0x976b46);
  for(const dx of [-2.15,2.15])for(const dz of [-2.35,2.35])b(x+dx,2.23,z+dz,.23,4.6,.23,0x8c674c);
  for(const yy of [.68,2.14,3.65]){
   b(x,yy,z,w,.14,d,0xb38b61);
   for(let j=0;j<5;j++){const xx=x+(j-2)*.77,zz=z+(j%2?.75:-.5),h=.48+.26*rand(),col=[0xbd6752,0xd4aa60,0x65958d,0x7b8ca7][(i+j)%4];b(xx,yy+h*.5+.08,zz,.64,h,.74,col,0,(rand()-.5)*.28);b(xx,yy+h+.091,zz,.42,.035,.45,0xe8d1a5)}
  }
  const gx=sd*5.9,gz=z+2.6,gy=1.9;
  put("c",gx,gy,gz,.77,.22,.77,0x996e40,0,0,PI/2);
  for(let k=0;k<12;k++){const a=k*PI/6;b(gx,gy+Math.cos(a)*.83,gz+Math.sin(a)*.83,.28,.28,.23,0xb99559,a,0,0)}
  cyl(gx,.77,gz,.074,1.55,dark);
  if(i%2===0){cyl(x,4.95,z,.09,1.3,dark);put("p",x,4.35,z,.72,.39,.72,0x66756a,PI);egg(x,4.19,z,.36,.12,.36,0xffdca2)}
 }
 for(const row of L.adventure?.belts??[]){const col=row.speed>0?0x497f68:0xa57846;
  b(row.x,.024,(row.from+row.to)/2,row.width,.042,row.to-row.from,col);
  for(const side of [-1,1])b(row.x+side*(row.width*.5-.06),.055,(row.from+row.to)/2,.12,.12,row.to-row.from,0xc7aa70);
  sign(row.x-3.7,row.from-2,[row.speed>0?"顺向输送":"逆向输送",row.speed>0?"松 W 控速":"稳住加速"],row.speed>0?"#3b6d5c":"#956943")
 }
 if(L.id==="gearlift"){
  for(const sd of [-1,1])for(const z of [11.8,20.1]){
   b(sd*3.35,1.5,z,.24,3.5,.27,0x8a7657);b(sd*3.35,1.5,z,.09,3.2,.07,0xd8b565);
  }
  for(const sd of [-1,1])rod([sd*3.35,3.12,11.8],[sd*3.35,3.12,20.1],.12,metal);
  sign(-3.6,9.2,["升降平台","低位登台 / 高位离开"],"#735e43", "#fff1d4",1.64,2.2);
  b(0,.016,10.35,5.9,.022,.28,0xe6b653);b(0,.923,20.4,5.7,.025,.27,0x6aa687)
 }
}else if(L.theme==="woodland"){
 b(0,-3.45,L.end*.5,100,.30,L.end+70,0x4c8290);
 for(let i=0;i<(low?26:44);i++){const side=i%2?1:-1,x=side*(8.4+rand()*10),z=-10+i*(L.end+19)/(low?26:44),h=1.7+rand()*3.2;
  put("rock",x,-2.1,z,2.4+rand()*2.2,h,2.1+rand()*2.3,0x758c77,.14,rand()*PI,.2);put("rock",x-side*.85,-1.45,z-.1,1.35,h*.65,1.8,0x9ca28b,.13,.36,.12);
  const tx=x+side*.35,ty=-2+h*.49,r=.75+rand()*.55;cyl(tx,ty+.9*r,z,.09*r,2.1*r,0x7a634a);
  for(let k=0;k<4;k++)put("pine",tx,ty+(1.08+k*.56)*r,z,(1.08-k*.15)*r,1.4*r,(1.08-k*.15)*r,[0x305950,0x47765d,0x5d8965,0x74946c][k]);
  if(!low)for(let k=0;k<5;k++){const a=k*PI*.4;put("leaf",x+.8*Math.cos(a),-.65,z+.8*Math.sin(a),.34,.19,.57,leaves[k%4],.2,a,.35)}
 }
 for(let i=0;i<48;i++){const x=(rand()-.5)*60,z=-7+rand()*(L.end+14);b(x,-3.282,z,.035,.013,1.2+rand()*3.4,0x95bcb4,0,rand()*.15)}
 if(L.id==="floatbridge"){
  sign(-3.8,7.6,["浮木桥","低速居中"],"#42695a");
  for(let z=11;z<35;z+=4.1)for(const sd of [-1,1]){cyl(sd*2.28,-.75,z,.11,2.1,0x8c7453);hoop(sd*2.28,.3,z,.11,0xd4b27a)}
 }else{
  sign(-4.8,7.2,["青木长路","稳健路线"],"#3b795e");sign(2.25,9.4,["断崖捷径","蓄力跳 / 珍藏邮章"],"#a65a43", "#fff5db",1.65,2.1);
  for(let k=0;k<12;k++){const z=11+k*2.5,bx=-4.9+Math.sin(k*.22)*-.5;b(bx,.02,z,.17,.018,.33,0x69a67c)}
  // The concealed spur is an unmarked, moss-covered route; the rock arch frames its far edge
  // but does not block the playable wheel/skeleton envelope. No sign or HUD location without compass.
  for(let i=0;i<5;i++){const z=30.4+i*2.65,x=4.9+(i===2?.55:0);put("rock",x,-.15,z,.9+.12*i,.89+.18*i,1.0,0x657b65,.08,.2,.16);
   cyl(x+.5,1.1,z,.12,3.0,0x7b6348);for(let j=0;j<3;j++)put("leaf",x+.25*Math.sin(j*2),2.65+j*.27,z+.35*j,.78,.52,.82,leaves[j],.2,.3*j);
  }
  // A waterfall behind the route, layered rock, white shallow stream glints;
  // decorative elements are deliberately outside physical play lanes.
  for(let i=0;i<14;i++){const x=8.0+Math.cos(i)*.6,z=20+i*.66;put("rock",x,-.38,z,4.4,4.4+rand()*2.4,1.55,0x78928a,.24,.05,.08)}
  for(let i=0;i<9;i++){const z=21.2+i*.55;b(5.77,-.05,z,.11,5.5-i*.07,.55,i%2?0xa7d5ca:0xd2ebe0);egg(5.52,-2.64,z,.78,.33,.49,0xd4ece4)}
 }
}else if(L.theme==="clockwork"){
 b(0,-3.30,L.end*.5,100,.35,L.end+55,0x6d626d);
 for(let i=0;i<7;i++)for(const sd of [-1,1]){
  const x=sd*9.8,z=-6+i*9.2;
  b(x,-.9,z,4.7,2.2,7.2,0x9b8579);b(x,2.7,z,4.3,5.5,7.0,0xb39a8d);
  b(x,5.45,z,4.6,.25,7.45,0x826a67);
  for(let k=0;k<3;k++){const zz=z+(k-1)*2.0;b(x-sd*2.22,2.18,zz,.10,2.65,1.46,0x6a777e);b(x-sd*2.30,2.18,zz,.035,.10,1.35,0xd8b87d);b(x-sd*2.30,2.18,zz,.04,2.55,.08,0xd8b87d)}
  cyl(sd*5.6,1.2,z,.14,2.55,0x806657);egg(sd*5.6,2.64,z,.27,.31,.27,0xf4d08b);put("roof",sd*5.6,2.97,z,.54,.31,.54,dark);
  for(let k=0;k<3;k++){const xx=sd*5.15+k*sd*.46,bz=z+3.3; b(xx,.41,bz,.61,.81,.61,[0xb29164,0x74979f,0xc6a474][k]);b(xx,.58,bz-.32,.32,.26,.025,0xe7d0ac)}
 }
 const cz=L.end+4;
 b(0,3.5,cz,7.2,8,3.7,0x99867e);put("roof",0,8.22,cz,8.3,2.2,4.5,0x675968,0,PI/4);
 put("c",0,5.7,cz-1.92,1.56,.17,1.56,0xf1d6a0,PI/2);put("t",0,5.7,cz-2.05,1.49,1.49,.8,0xad8650);
 for(let i=0;i<12;i++){const a=i*PI/6;b(Math.sin(a)*1.24,5.7+Math.cos(a)*1.24,cz-2.12,.11,.23,.065,0x765c52,0,0,-a)}
 rod([0,5.7,cz-2.18],[.67,6.42,cz-2.18],.055,dark);rod([0,5.7,cz-2.21],[-.36,6.15,cz-2.21],.085,dark);
 for(const p of L.adventure?.parcels??[]){const col=p.color==="blue"?0x6799bc:0xd7b057;
  b(p.targetX,.03,p.targetZ,2.65,.045,1.95,col);sign(p.targetX+Math.sign(p.targetX)*1.7,p.targetZ,[p.color==="blue"?"蓝色分拣台":"金色分拣台","带对应邮包经过"],p.color==="blue"?"#507a9d":"#9c7542");
  for(const sd of [-1,1])b(sd*4.65,2.07,p.gateZ,.26,4.3,.35,0x9b7955);
  sign(-4.8,p.z-3,[p.name,"拾取后送至同色台"],p.color==="blue"?"#507a9d":"#9c7542")
 }
 if(L.id==="turntable"){sign(-3.8,8.5,["钟楼转盘","减速 / 逆向修正"],"#8a715b");sign(-3.7,22.2,["连续弯","提前减速轻转"],"#72665b");sign(-3.4,54.1,["断桥挑战","蓄力跳跃"],"#926e4c");
  for(let z=59;z<84;z+=9)for(const sd of [-1,1]){cyl(sd*5.6,1.2,z,.14,2.55,0x806657);egg(sd*5.6,2.64,z,.27,.31,.27,0xf4d08b);put("roof",sd*5.6,2.97,z,.54,.31,.54,dark)}
 }
}else if(L.id==="bakery"){
 {
 // A built set, not a backdrop image: leaded window, hanging copper pans, spice jars
 // and a flour-dusted rolling pin on the bench behind the starting position.
 b(0,-1.83,-9.65,18,3.60,3.45,0xb07858);b(0,.055,-9.65,18.5,.29,3.65,0xe3b78c);
 b(0,2.50,-12.1,30,13.2,.54,0xb2ad8d);b(0,.32,-11.76,29.9,.14,.16,0x815a46);
 for(let x=-10;x<=10;x+=5){b(x,3.45,-11.75,3.8,4.05,.18,0x815a46);b(x,3.48,-11.64,3.50,3.74,.11,0xc4dde0);
 for(let i=-1;i<=1;i++)b(x+i*.87,3.48,-11.52,.064,3.78,.095,0x815a46);
 for(let i=-1;i<=1;i++)b(x,3.48+i*.94,-11.52,3.55,.065,.095,0x815a46);
 if(!low){for(let j=0;j<3;j++)b(x+.61+j*.16,4.14+j*.09,-11.56,.046,.91,.014,0xdeebdf,0,0,-.57)}
 b(x,1.41,-11.46,4.12,.16,.72,0xe3b78c)}
 for(let j=-3;j<=3;j++){const x=j*1.46+.5,z=-9.56,h=.68+(j+4)%3*.16;
 cyl(x,.23+h/2,z,.31,h,[0xc1906a,0x7c9786,0xa66d56][(j+3)%3]);cyl(x,.26+h,z,.32,.11,0xb48a58);b(x,.48,z+.316,.41,.22,.016,0xf3dbac);
 for(let k=-1;k<=1;k++)b(x+.04*k,.48,z+.328,.017,.10,.008,0x815a46)}
 for(const side of [-1,1]){const xx=side*5.2; cyl(xx,.75,-8.71,.33,.75,0xb48a58);hoop(xx,1.12,-8.71,.32,0xb48a58,PI/2);rod([xx,.73,-8.59],[xx+side*.60,.97,-8.24],.085,0x815a46)}
 cyl(1.6,.47,-8.29,.19,1.5,0xf0c398,0,0,PI/2);for(const d of [-1,1])cyl(1.6+d*.92,.47,-8.29,.087,.33,0x936346,0,0,PI/2);
 for(let j=0;j<14;j++){const x=4.74+(j%5)*.17,z=-8.18-Math.floor(j/5)*.18;egg(x,.24,z,.09,.023,.10,0xe5cfa3)}
 }
 b(0,-4.32,22,82,.32,123,0xac9785);for(let zz=-20;zz<68;zz+=4.5){b(0,-4.145,zz,78,.01,.033,0xc7b49a)}for(let xx=-36;xx<=36;xx+=4.5)b(xx,-4.14,22,.033,.012,112,0xc7b49a);
 for(const side of [-1,1])for(let i=0;i<5;i++){
 const z=i*10-7+(side>0?2.4:0),xx=side*(9+i%2*2),kind=(i+(side===1?1:0))%3;
 b(xx,-1.25,z,5.4,2.9,7.2,0xb07858);b(xx,.25,z,5.75,.26,7.55,0xe3b78c);
 if(kind===0){b(xx,.94,z+1.6,3.35,1.08,1.75,0xa55841);egg(xx,1.46,z+1.55,1.71,1.71,.91,0xb66f4b);put("arc",xx,1.38,z+.68,1.29,1.31,1.3,cake);egg(xx,1.22,z+.67,1.12,.97,.12,0x55362e);egg(xx,.96,z+.49,.73,.32,.09,0xb55d34);
 if(!low){for(let n=0;n<15;n++){const a=(n+.5)*PI/15,px=xx+1.34*Math.cos(a),py=1.37+1.34*Math.sin(a);b(px,py,z+.59,.27,.18,.20,n%3?0xbb7c58:0xca9066,0,0,a-PI/2)}for(let n=-2;n<=2;n++){put("p",xx+n*.18,.96+.10*Math.cos(n),z+.39,.135,.48+.16*Math.cos(n),.06,n%2===0?0xffc977:0xdf8540,0,0,n*.09);egg(xx+n*.2,.77,z+.34,.24,.072,.09,0x845537)}}
 cyl(xx+side*1.65,2.5,z+2.4,.26,3.6,0xa7523e);cyl(xx+side*1.65,4.28,z+2.4,.34,.22,metal);
 for(let u=0;u<4;u++)egg(xx+side*1.65+u*.21,4.7+u*.47,z+2.4+u*.12,.22+u*.08,.20+u*.07,.22+u*.08,0xefcfb4);
 }else if(kind===1){for(let j=0;j<6;j++){let tx=xx+(j-2.5)*.7;b(tx,3.2,z+.15,.71,.18,3.95,j%2?0xa34839:cake,-.15);b(tx,2.86,z-1.8,.71,.35,.14,j%2?0xa34839:cake)}for(const k of [-1,1]){cyl(xx+k*1.92,1.67,z-1.2,.08,2.8,0x694e38);cyl(xx+k*1.92,1.67,z+1.55,.08,2.8,0x694e38)}
 for(let k=0;k<3;k++){let bx=xx+(k-1)*1.02;b(bx,.54,z-1.06,.89,.17,1.72,0x936346);for(let a=0;a<2;a++){egg(bx,.82,z-1.58+a*.83,.43,.33,.41,0xca8747);for(let j=-1;j<=1;j++)b(bx+j*.15,1.10,z-1.58+a*.83,.035,.03,.29,0xf3c57f,-.2,.2)}}
 }else{for(let k=-1;k<=1;k++){const bx=xx+k*1.12,h=1.47+(k+1)*.26;cyl(bx,.37+h/2,z+.55,.48,h,[0xba6950,0x8d5361,0xbe8a4d][k+1]);cyl(bx,.42+h,z+.55,.51,.18,0x7d6951);b(bx,1.08,z+.052,.61,.51,.038,0xf2dbac);egg(bx,1.08,z+.019,.16,.15,.026,[0xba6950,0x8d5361,0xbe8a4d][k+1]);egg(bx-.045,1.26,z+.018,.09,.035,.019,0x688663,0,0,-.25)}
 for(let k=0;k<2;k++){egg(xx-1+k*1.38,.8,z-1.7,.59,.51,.44,0xd8b98d);hoop(xx-1+k*1.38,1.15,z-1.7,.25,0x9a7958,PI/2)}}
 }
 for(let i=0;i<11;i++){const x=(i%2?1:-1)*(16+rand()*8),y=5+rand()*2.5,z=i*6-5;egg(x,y,z,2, .50,1.4,0xffeaca);egg(x+1,y+.3,z,1.26,.68,1.1,0xffeaca)}
 for(let i=0;i<14;i++){const side=i%2?1:-1,x=side*(17+rand()*10),z=-13+i*5;egg(x,-2,z,6,3+rand()*4,5,0xb6bc90)}
}else if(L.id==="garden"){
 b(0,-3.43,21,85,.35,120,0x778a72);
 for(const s of [-1,1]){b(s*5.55,-3.18,20,6.0,.42,78,0x8d8162);b(s*5.55,-2.95,20,5.55,.1,77,0x526f53);
 for(let i=0;i<39;i++){const x=s*(3.3+rand()*4.6),z=-11+rand()*68,y=-2.89;for(let j=0;j<3;j++)put("leaf",x+Math.cos(j*2)*.3,y+.2,z+Math.sin(j*2)*.3,.23,.26,.66,leaves[(i+j)%4],-.32,j*2)}
 }
 // Paired glass panes on the side walls, with independent metal mullions and a warm stone base.
 const glassGeo=new T.BoxGeometry(.04,5.3,7.6), glassMat=new T.MeshPhongMaterial({color:0xb8e0d4,transparent:true,opacity:.17,depthWrite:false,shininess:62});
 const glass=new T.InstancedMesh(glassGeo,glassMat,18);
 for(let i=0;i<18;i++){const s=i%2?1:-1,zz=-4+8*Math.floor(i/2);temp.position.set(s*8.02,2.65,zz);temp.rotation.set(0,0,0);temp.scale.set(1,1,1);temp.updateMatrix();glass.setMatrixAt(i,temp.matrix);b(s*8.04,.025,zz,.27,.36,7.95,dark);rod([s*8.0,1,zz-3.7],[s*8.0,4.8,zz+3.7],.035,metal)}
 glass.computeBoundingSphere();root.add(glass);
 for(let k=0;k<9;k++){const z=-8+k*8;for(const s of [-1,1]){const x=8.0*s;rod([x,-2,z],[x,5.8,z],.082,dark);rod([x,5.8,z],[0,8.7,z],.09,dark);rod([x,5.8,z],[x,5.8,z+8],.072,metal);b(x,-.4,z,2.1,.23,7.3,0x815a46)}
 rod([0,8.7,z],[0,8.7,z+8],.085,metal)}
 for(let i=0;i<28;i++){const s=i%2?1:-1,x=s*(6.2+rand()*3.1),z=-7+i*2.12;const scale=.75+rand()*.6;cyl(x,-.05,z,.58*scale,.84,0xb66f4b);cyl(x,.41,z,.65*scale,.2,0xd28b60);const h=.85+rand()*1.3;rod([x,.5,z],[x,h+1,z],.039,0x53845a);
 for(let j=0;j<7;j++){const a=j*2.4;put("leaf",x+Math.cos(a)*.46,h*(.42+j*.065)+.51,z+Math.sin(a)*.46,.31,.10,.78,leaves[j%4],-.56,-a,.08)}
 if(!low){for(let k=0;k<3;k++){const w=rand()*PI*2;egg(x+Math.cos(w)*.46,-.28,z+Math.sin(w)*.46,.12,.08,.13,0xa29b82)}}
 if(i%3===0){for(let j=0;j<6;j++){const a=j*PI/3;egg(x+.3*Math.cos(a),h+1,z+.3*Math.sin(a),.28,.13,.24,0xe39e96)}egg(x,h+1.09,z,.19,.14,.19,0xeeb34e)}}
}else if(L.id==="harbor"){
 b(0,-2.4,21,150,.18,155,0x405e71);for(let i=0;i<165;i++){const x=(rand()-.5)*105,z=(rand()-.24)*115;b(x,-2.285,z,1+rand()*3,.017,.04,rand()>.5?0x768e99:0x557585)}
 for(const [x,z,h] of [[-8,15,7],[10,42,9]]){cyl(x,-1,z,2.5,1.4,0x627684);for(let j=0;j<5;j++)cyl(x,-.35+h*(j+.5)/5,z,1.15-j*.085,h/5,j%2?0xa55853:0xe3cfa5);cyl(x,h-.24,z,1.19,.27,dark);cyl(x,h+.27,z,.67,.95,0xffd081);put("p",x,h+1.06,z,1.1,.77,1.1,dark);hoop(x,h-.02,z,1.12,metal,PI/2)}
 if(!low)for(let k=0;k<14;k++){const s=k%2?1:-1,xx=s*(5.4+(k%3)*1.3),zz=k*4.5-7;cyl(xx,-1.1,zz,.12,2.55,0x67564b);hoop(xx,.10,zz,.14,metal,PI/2);hoop(xx,.015,zz,.14,metal,PI/2)}
 for(let i=0;i<11;i++){const x=(i%2?1:-1)*(7.5+rand()*7),z=i*5-7;egg(x,-1.82,z,1.15,.68,2.95,0x794c42);b(x,-1.38,z,1.6,.17,3.8,cake);cyl(x,1,z,.06,4.6,metal);put("p",x+.35,1.38,z,.65,3.5,1.49,i%2?0xd19983:0xbcc8b2);for(let m=0;m<2;m++)cyl(x+(m*2-1)*1.6,-.8,z+1,.14,2.3,0x67564b)}
}else if(L.id==="ridge"){
 // Alpine switchback: deep canyon, firs and weathered stone rather than reusing greenhouse scenery.
 b(0,-5.55,28,130,.3,150,0x6c8585);
 for(let i=0;i<24;i++){const side=i%2?1:-1,x=side*(7.8+rand()*14),z=-15+i*3.7,sy=2.0+rand()*4.6;
 put("rock",x,-4.6,z,3.7+rand()*5,sy,4.2+rand()*5,[0x827661,0x8b9991,0xa09580][i%3],.2,-rand()*.7,.28);
 if(!low){put("rock",x-side*.85,-3.9,z-.7,3.0,sy*.71,3.1,0x8d9d87,.1,.6,.27);for(let j=0;j<3;j++)put("rock",x-side*(2.8+j*.45),-3.1-j*.51,z+j*.33,1.25+j*.2,.55,.87,0xa19580,0,.7,.2)}
 const tx=x*.86,tz=z+.4,ty=-2.4+sy*.34,sz=.65+rand()*.85;cyl(tx,ty+sz*.55,tz,.115*sz,2.2*sz,0x67564b);
 for(let j=0;j<4;j++)put("pine",tx,ty+sz*(.9+j*.54),tz,(1.0-j*.17)*sz,(1.32-j*.11)*sz,(1.0-j*.17)*sz,[0x355c50,0x456d57,0x597e5f,0x648b69][j]);
 if(!low)for(let j=0;j<3;j++)for(let k=0;k<5;k++){const a=2*PI*k/5+j*.7,rad=(.55-j*.1)*sz;put("pine",tx+Math.cos(a)*rad,ty+sz*(.54+j*.53),tz+Math.sin(a)*rad,(.37-j*.05)*sz,.67*sz,(.4-j*.05)*sz,[0x365d4f,0x446f5b,0x638b6c][j],Math.sin(a)*.16,a,Math.cos(a)*.16)}
 if(!low)for(let k=0;k<4;k++)egg(tx+(rand()-.5)*2,ty-.4,tz+(rand()-.5)*2,.22+rand()*.3,.17,.29,0xa69b86)}
 for(const [x,z] of [[0,7],[2.8,18],[0,29],[-2.3,41],[0,50]]){for(const sg of [-1,1]){const xx=x+sg*2.05;cyl(xx,.61,z,.047,1.3,metal);b(xx+sg*.2,1.22,z,.41,.29,.046,pal.accent);b(xx+sg*.19,1.25,z,.32,.035,.06,cake)}}
}else if(L.id==="festival"){
 // Winter ravine, icy ledges and distinct brass lanterns. Mechanic marks remain saturated and readable.
 b(0,-3.84,33,120,.28,150,0x9cadc0);
 for(let i=0;i<30;i++){const side=i%2?1:-1,x=side*(7.5+rand()*14),z=-11+i*3.15;
 const peak=1.1+rand()*1.8,ry=3.2+rand()*4.7,rx=3.0+rand()*3,rz=3.4+rand()*3,az=rand()*PI;
 put("rock",x,-3.5,z,rx,ry,rz,[0x6d8199,0x778da6,0x9aafbf][i%3],.19,az,.21);
 put("rock",x-side*.5,-3.5+ry*.52,z-.35,rx*.72,ry*.55,rz*.68,[0xced7dc,0xd3dce3,0xc0ceda][i%3],.14,az,.19);
 if(!low){put("rock",x+side*.85,-1.4+peak*.31,z+.85,rx*.41,ry*.58,rz*.41,0xaebfcb,.25,az+.6,.24);
 for(let n=0;n<3;n++)put("rock",x-side*(rx*.78+n*.36),-2.75+n*.18,z-n*.35,1.16,.62,.74,n%2?0xd9e1e9:0x9badbf,.12,az,.13)}
 if(!low){for(let k=0;k<3;k++){const xx=x+(rand()-.5)*2;put("p",xx,-1.6+rand()*.6,z+(rand()-.5)*3,.17+rand()*.3,.9+rand()*1.2,.2+rand()*.4,0xc0d1df,0,rand()*PI,.17)}}}
 for(let i=0;i<11;i++){const z=3+i*6,xx=(i%2?1:-1)*3.45;cyl(xx,-.9,z,.075,3.7,dark);b(xx,1.0,z,.30,.09,.30,metal);egg(xx,1.25,z,.18,.27,.18,0xffe3a0);put("roof",xx,1.55,z,.35,.22,.35,0x985d50);b(xx,1.02,z,.27,.045,.28,0xf4c575)}
 b(-6.0,1.20,69,5.7,3.1,3.7,0x936346);put("roof",-6.0,3.48,69,6.5,2.1,4.9,0x9baec0,0,PI/4);b(-6.1,1.73,67.1,2.6,.93,.05,0xf4c575);b(-6.1,1.73,67.04,2.0,.70,.04,0x526f82);
}else if(spring){
 // Lantern street: a coherent miniature Chinese market, complete roof silhouettes,
 // timber portals, lattice windows, fabric lantern ribs and red/gold decorations.
 const red=0xcb4339,deep=0xa23037,gold=0xe9b957,iv=0xe9c592,roof=0x743b3e;
 b(0,-4.18,L.end/2,110,.40,L.end+48,0xa78b72);
 for(let i=0;i<Math.ceil((L.end+12)/8.4);i++)for(const side of [-1,1]){
  const z=-5+i*8.4+(side>0?1.5:0),x=side*(8.7+(i%2)*.7),w=5.6,h=2.45+(i%3)*.35,d=6;
  b(x,-1.16,z,w+.5,2.1,d+.5,0x846254);b(x,h*.5-.13,z,w,h,d,0xd4ad85);
  for(const dx of [-w/2+.38,w/2-.38])for(const dz of [-d/2+.18,d/2-.18])cyl(x+dx,h*.47,z+dz,.13,h+1,deep);
  b(x,h+.02,z,w+.65,.25,d+.56,deep);b(x,h+.43,z,w+.47,.53,d+.36,roof);
  for(const q of [-1,1]){b(x+q*w*.25,h+.68,z,w*.63,.17,d+.85,roof,0,0,q*.24);b(x+q*(w*.53),h+.4,z,.26,.13,d+.96,gold)}
  b(x,h+1.08,z,.24,.20,d+.24,gold);
  for(let k=-1;k<=1;k++){const xx=x+k*1.58;b(xx,1.32,z-d/2-.025,1.18,1.45,.13,deep);b(xx,1.32,z-d/2-.11,.9,1.18,.03,0xe4af71);for(let j=-1;j<=1;j++)b(xx+j*.27,1.32,z-d/2-.14,.035,1.15,.035,deep);for(let m=-1;m<=1;m++)b(xx,1.32+m*.28,z-d/2-.16,.87,.035,.045,deep)}
  // Gold diamond and stone plinth; no texture billboard substitutes.
  b(x,.53,z-d/2-.18,.55,.55,.06,red,0,0,PI/4);b(x,.53,z-d/2-.224,.14,.14,.025,gold,0,0,PI/4);
  for(let k=0;k<4;k++){const xx=x+(k-1.5)*.86,zz=z-d/2-.55;rod([xx,h-.14,zz],[xx,h-.58,zz],.014,metal);egg(xx,h-.86,zz,.27,.35,.27,red);cyl(xx,h-1.21,zz,.12,.09,gold);cyl(xx,h-.52,zz,.13,.085,gold);for(let v=0;v<(low?3:8);v++){const a=v*PI*2/(low?3:8);rod([xx+.20*Math.cos(a),h-.62,zz+.20*Math.sin(a)],[xx+.20*Math.cos(a),h-1.10,zz+.20*Math.sin(a)],.014,gold)}rod([xx,h-1.24,zz],[xx,h-1.51,zz],.017,red)}
  for(let k=0;k<3;k++){const zz=z-d*.32+k*1.6,xx=x-side*1.88;cyl(xx,.17,zz,.48,.35,0xb86a42);egg(xx,.47,zz,.29,.24,.29,0xe8a045);egg(xx+.18,.46,zz+.10,.20,.18,.20,0xe9bf64)}
 }
 for(let z=5;z<L.end;z+=7.4){for(const side of [-1,1]){const x=side*3.9;cyl(x,1.15,z,.05,2.35,deep);egg(x,2.42,z,.23,.29,.23,red);cyl(x,2.7,z,.13,.06,gold);cyl(x,2.13,z,.11,.07,gold);rod([x,2.10,z],[x,1.87,z],.018,red)}}
 if(L.id==="dragondance"){
  // Original ceremonial dragon lantern: curved segmented body held by poles,
  // not a second skin on the street. Positioned beyond the playable deck.
  for(const side of [-1,1]){
   const x=side*4.5,z0=17.2;for(let k=0;k<11;k++){
    const zz=z0+k*.54,yy=2.65+.40*Math.sin(k*.69),xx=x+.23*Math.sin(k*.52);
    egg(xx,yy,zz,.30,.39,.41,k%2?0xc94836:0xe05a3e,0,0,Math.sin(k*.68)*.18);hoop(xx,yy,zz,.27,gold,0,PI/2);
    if(k%2===0){cyl(xx,yy*.49,zz,.035,yy*.98,deep);if(!low)for(let v=0;v<4;v++)egg(xx+.25*Math.cos(v*PI/2),yy+.24*Math.sin(v*PI/2),zz,.07,.075,.045,gold)}
   }
   const headY=3.05;egg(x,headY,z0-.49,.43,.48,.50,red);egg(x,headY-.11,z0-.84,.30,.22,.40,gold);
   for(const sg of [-1,1]){egg(x+sg*.28,headY+.14,z0-.82,.115,.115,.105,0xffeab9);egg(x+sg*.28,headY+.14,z0-.91,.052,.06,.045,0x4a362b);put("p",x+sg*.25,headY+.51,z0-.35,.09,.39,.10,gold,0,0,-sg*.25);rod([x+sg*.18,headY-.12,z0-.85],[x+sg*.68,headY-.34,z0-.9],.028,gold)}
   for(let k=0;k<3;k++)put("p",x,headY+.38,z0+.12+k*.15,.11,.28,.13,gold);
  }
 }
 for(const z of L.gates){rod([-2.8,4.18,z],[2.8,4.18,z],.105,deep);for(let k=-2;k<=2;k++){egg(k*1.03,3.64,z,.24,.28,.25,red);cyl(k*1.03,3.38,z,.10,.07,gold)}sign(-3.65,z-5,["福灯门","红灯停 / 绿灯行"],"#9e3338")}
 for(let i=0;i<30;i++){const x=(i%2?1:-1)*(14+rand()*9),z=-10+i*2.9;egg(x,-1.7,z,3.0,2.5+rand()*3.2,3.7,0x9b746f)}
}else if(winter){
 // Layered snowbanks and icy stone, snow-capped firs, frozen lake and grip bands.
 b(0,-4.05,L.end/2,105,.35,L.end+65,0xa5c9dc);
 for(let i=0;i<31;i++){const side=i%2?1:-1,x=side*(8.8+rand()*10),z=-10+i*2.55,sy=2.2+rand()*2.8;
 put("rock",x,-3.1,z,3.1+rand()*2.6,sy,3.8,0x89aabd,.12,rand()*PI,.09);
 put("rock",x-.25*side,-2.5+sy*.27,z-.4,2.8,sy*.60,3.3,0xe2edf3,.11,rand()*PI,.08);
 const tx=x-side*1.15,tz=z+.2,scale=.7+rand()*.65,base=-1.0+sy*.24;
 cyl(tx,base+.9*scale,tz,.10*scale,2.4*scale,0x756c64);
 for(let j=0;j<4;j++){const r=(1.10-j*.18)*scale,y=base+(1.15+j*.54)*scale;put("pine",tx,y,tz,r,1.5*scale,r,0x426d6f);put("pine",tx,y+.24*scale,tz,r*.86,1.18*scale,r*.86,0xe2edf3)}
 if(!low)for(let k=0;k<3;k++)egg(x+(rand()-.5)*2,-1.8+rand()*.5,z+(rand()-.5)*2,.26,.18,.43,0xe2edf3)
 }
 for(let z=4;z<L.end;z+=6.8){for(const side of [-1,1]){const x=side*(L.path==="ice"?4.4:5.6);cyl(x,.72,z,.065,1.65,0x65899c);egg(x,1.62,z,.17,.23,.17,0xffdaa0);put("roof",x,1.94,z,.30,.23,.30,0x7c9db0);cyl(x,1.4,z,.20,.07,metal)}}
 for(let i=0;i<25;i++){const x=(rand()-.5)*65,z=-10+rand()*(L.end+25);b(x,-3.856,z,.025,.012,2+rand()*4,0xd2e6f0,0,rand()*PI)}
 if(L.path==="ice")for(let z=9;z<=48;z+=4){const x=0;for(const side of [-1,1]){cyl(x+side*4.2,.77,z,.045,1.65,0x6198b4);egg(x+side*4.2,1.56,z,.15,.16,.15,0xe6f4f7)}}
}else if(campus){
 // School courtyard with tiled corridors, real classroom windows and a
 // running-track scene with sporting equipment. Distinct from previous sets.
 b(0,-4.2,L.end/2,104,.35,L.end+55,0x89a595);
 for(let i=0;i<6;i++)for(const sd of [-1,1]){
  const x=sd*(9.6+(i%2)*1.0),z=-4+i*9.7,w=5.7,d=8.6,h=L.id==="sportsday"?2.7:3.7;
  b(x,-1.8,z,w+.4,3.1,d+.4,0xb3a18a);b(x,h*.5-.14,z,w,h,d,i%2?0xd2c5ae:0xe2d4bd);b(x,h+.02,z,w+.24,.22,d+.27,0x708c87);
  for(let k=0;k<4;k++){const zz=z-d*.5+1.2+k*2.05,xx=x-sd*(w/2+.025);b(xx,1.65,zz,.11,1.2,1.55,0x7ba4ad);b(xx-sd*.07,1.65,zz,.045,1.20,.065,0xf1e5cf);b(xx-sd*.07,1.62,zz,.055,.06,1.5,0xf1e5cf);b(xx,1.0,zz,.3,.09,1.74,0x798e88)}
  b(x,h*.51,z-d/2-.03,2.05,1.75,.12,0xb2c0b5);b(x,h*.51,z-d/2-.10,.08,1.7,.05,0x746d62);
  for(let j=0;j<3;j++){const zz=z-d*.32+j*2.6,xx=x-sd*3.52;const color=j%2?0x875b48:0x725846;b(xx,.4,zz,1.05,.16,1.6,color);for(const dx of [-.39,.39])for(const dz of [-.61,.61])b(xx+dx,-.03,zz+dz,.085,.8,.085,0x686e69);for(let q=0;q<3;q++)b(xx+.09,.54+q*.12,zz+.13,.55,.093,.79,[0x396d79,0xd4a55c,0xb35e52][q],0,q*.15)}
 }
 // Human-scale school bell, hoops, track lanes and a painted low-speed path.
 for(let i=0;i<5;i++){const x=(i%2?1:-1)*5.9,z=2+i*10.5;cyl(x,.82,z,.055,2.4,0x667c86);egg(x,2.28,z,.26,.28,.23,0xdeb76c);cyl(x,2.08,z,.24,.06,metal)}
 if(L.id==="sportsday"){for(const sd of [-1,1]){const x=sd*4.85;for(let z=0;z<L.end;z+=1.6)b(x,.016,z,.06,.017,1.45,0xf1dbbc);for(let i=0;i<3;i++){const z=9+i*16;cyl(x,1.42,z,.075,3.1,0x607b86);b(x,2.95,z,.75,.54,.08,0xe4e1cf);hoop(x,2.65,z+.22,.26,0xe67f4b,PI/2);for(let k=0;k<7;k++){const a=k*PI*2/7;rod([x+.22*Math.cos(a),2.63,z+.22+.22*Math.sin(a)],[x+.13*Math.cos(a),2.27,z+.22+.13*Math.sin(a)],.012,0xf1e9cf)}}}}
 else{for(const z of L.gates){for(let k=-4;k<=4;k++)b(k*.51,.032,z-.65,.34,.02,1.20,0xf3ead5);sign(3.35,z-4.1,["课间通行","灯绿再行"],"#2b7065")}}
 for(let i=0;i<20;i++){const sd=i%2?1:-1,x=sd*(12.5+rand()*7),z=-7+i*3.6;egg(x,-1.4,z,2.1,2.5+rand()*2,2.1,0x7da287)}
}else{
 for(let i=0;i<200;i++){const a=rand()*2*PI,r=18+rand()*36; const y=2+rand()*28;egg(Math.cos(a)*r,y,Math.sin(a)*r+20,.035+rand()*.055,.07,.07,i%4===0?0xf4c575:0xe6dcea)}
 for(let i=0;i<10;i++){const a=i*2.4,x=(i%2?1:-1)*(8+rand()*7),y=1+rand()*6,z=i*6-9;const r=.8+rand()*1.8;egg(x,y,z,r,r,r,[0x9b85b5,0x739ba7,0xe4b47a][i%3]);if(i%3!==1){hoop(x,y,z,r*1.5,metal,1.04,.15,a);hoop(x,y,z,r*1.35,cake,1.04,.15,a)}}
 if(!low){for(let i=0;i<6;i++){const x=(i%2?1:-1)*(7.9+(i%3)*1.2),z=i*9-3,r=.92+(i%3)*.18;hoop(x,.7,z,r,metal);hoop(x,.7,z,r*.43,0x9b765b);for(let n=0;n<12;n++){const a=n*PI/6; b(x+Math.cos(a)*r,.7+Math.sin(a)*r,z,.19,.33,.23,metal,0,0,a-PI/2)}for(let n=0;n<4;n++){const a=n*PI/4; b(x,.7,z,r*1.8,.07,.07,metal,0,0,a)}}}
 for(let i=0;i<4;i++){const zz=i*15-3;put("arc",0,-.5,zz,6.3,5.6,.9,metal);for(let j=0;j<9;j++){const a=j*PI/8;egg(6.32*Math.cos(a),-.5+5.63*Math.sin(a),zz,.135,.135,.11,cake)}}
}
// Material batches preserve instancing; textures follow the surface, never the screen.
let totalInstances=0,spatialMeshes=0,logicalBatches=batches.size;
for(const [id,items] of batches){const [k,kind]=id.split("|");if(!surfaceMats.has(kind)){const mat=kind==="plain"?material:kind==="glaze"?new T.MeshStandardMaterial({color:0xffffff,roughness:.19,metalness:.12,emissive:0x405561,emissiveIntensity:.22}):surface(kind as Finish,0xffffff,low);
 if(kind==="oak"||kind==="slate"){mat.onBeforeCompile=shader=>{shader.vertexShader=shader.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
 #ifdef USE_INSTANCING
 vec2 shift=fract(vec2(sin(dot(instanceMatrix[3].xyz,vec3(2.13,.7,7.8))),sin(dot(instanceMatrix[3].xyz,vec3(9.2,2.7,4.3))))*1451.13);
 #ifdef USE_MAP
 vMapUv = vMapUv * vec2(1.4,.87) + shift;
 #endif
 #ifdef USE_NORMALMAP
 vNormalMapUv = vNormalMapUv * vec2(1.4,.87) + shift;
 #endif
 #ifdef USE_ROUGHNESSMAP
 vRoughnessMapUv = vRoughnessMapUv * vec2(1.4,.87) + shift;
 #endif
 #endif`)};mat.customProgramCacheKey=()=>"plank-variation-v2";}
 surfaceMats.set(kind,mat);sharedMaterials.add(mat)}
 // Keep the original coarse material draw batches unless measured scenery
 // benefits from spatial culling. Fine bakery added 37 calls for only 1.2%
 // fewer submitted triangles; the fine clock tower reduced both metrics.
 // No unmeasured stage gets extra per-frame draw submissions by default.
 for(const group of (low||L.id!=="turntable"?[items]:spatialGroups(items,18,60,32))){const im=new T.InstancedMesh(geos[k],surfaceMats.get(kind)!,group.length);group.forEach(({m,c},i)=>{im.setMatrixAt(i,m);im.setColorAt(i,c)});im.castShadow=k!=="s"&&k!=="leaf";im.receiveShadow=true;im.computeBoundingSphere();root.add(im);totalInstances+=group.length;spatialMeshes++}
}
// Fixed scenery never moves with the player or camera. Preserve matrices rather
// than multiplying every static instance/sign/window through an identity root.
for(const object of root.children){if(object===sky||object===sun||object===sun.target||object===fill||object===rim)continue;object.updateMatrixWorld(true);object.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false})}

const make=(geo:T.BufferGeometry,color:number)=>{const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.48,metalness:.19}));root.add(m);return m};
// Actual mechanism render nodes follow the same per-step transform as Rapier.
const dynamicParts=(L.adventure?.decks??[]).map(d=>{
 const node=new T.Group();root.add(node);
 const add=(geo:T.BufferGeometry,color:number,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,low?new T.MeshLambertMaterial({color}):new T.MeshStandardMaterial({color,roughness:.64,metalness:.18}));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;node.add(m);return m};
 if(d.disk){
  add(new T.CylinderGeometry(d.w/2,d.w/2,d.h,low?36:64),0xa78a63,0,-d.h/2,0);
  add(new T.CylinderGeometry(d.w/2-.12,d.w/2-.12,.015,48),0x716575,0,.008,0);
  for(let i=0;i<16;i++){const a=i*PI/8,r=d.w/2-.52,m=add(new T.BoxGeometry(.13,.027,.68),i%4?0xe3c8a1:0xf3dcad,Math.sin(a)*r,.022,Math.cos(a)*r);m.rotation.y=a}
  add(new T.CylinderGeometry(.44,.44,.029,32),0xc5a268,0,.024,0);
 }else{
  add(new T.BoxGeometry(d.w,d.h,d.d),d.kind==="float"?0x826a50:0x8e7960,0,-d.h/2,0);
  const n=Math.ceil(d.d/.58);for(let k=0;k<n;k++){add(new T.BoxGeometry(d.w-.045,.035,d.d/n-.025),[0xc6a679,0xb18e65,0xd3b68b][k%3],0,-.016,(k+.5)*d.d/n-d.d/2)}
  for(const sd of [-1,1]){add(new T.BoxGeometry(.12,.035,d.d-.05),d.kind==="float"?0xbda37b:0xe0bb6d,sd*(d.w/2-.1),.015,0)}
 }
 mergeRigidChildren(node);return {d,node};
});
const beltArrows=(L.adventure?.belts??[]).map(row=>{
 const poses:{x:number;angle:number;z:number}[]=[],geo=new T.BoxGeometry(.62,.022,.075),mat=new T.MeshBasicMaterial({color:0xf0dcaa});
 for(let z=row.from+.45;z<row.to;z+=1.22)for(const sd of [-1,1])poses.push({x:row.x+sd*.22,angle:sd*Math.sign(row.speed)*.62,z});
 const mesh=new T.InstancedMesh(geo,mat,poses.length),matrix=new T.Matrix4();mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 poses.forEach((p,i)=>mesh.setMatrixAt(i,matrix.makeRotationY(p.angle).setPosition(p.x,.06,p.z)));
 // All arrow animation positions remain within this conservative fixed bound.
 mesh.boundingSphere=new T.Sphere(new T.Vector3(row.x,.06,(row.from+row.to)/2),Math.hypot((row.to-row.from)/2+.65,1.0));
 root.add(mesh);return {row,mesh,poses,matrix,tick:NaN}
});
const itemNodes=(L.adventure?.items??[]).map(item=>{const node=createItemVisual(item.kind,low);node.position.set(item.x,item.y??.72,item.z);root.add(node);return {item,node}});
const rareNodes=(L.adventure?.rares??[]).map(r=>{const node=new T.Group(),gold=0xf8cd5b;root.add(node);const body=new T.Mesh(new T.CylinderGeometry(.32,.32,.115,8),new T.MeshStandardMaterial({color:gold,roughness:.32,metalness:.65}));body.rotation.x=PI/2;node.add(body);const rim=new T.Mesh(new T.TorusGeometry(.23,.025,5,24),new T.MeshStandardMaterial({color:0xffedac,metalness:.45}));rim.position.z=.07;node.add(rim);const star=new T.Mesh(new T.OctahedronGeometry(.13),new T.MeshStandardMaterial({color:0xfff0aa,emissive:0x8a5e1a,emissiveIntensity:.45}));star.position.z=.13;node.add(star);node.position.set(r.x,(r.y??.72)+.36,r.z);return {r,node}});
const secretNode=L.adventure?.secret?(()=>{const q=L.adventure.secret,rootNode=new T.Group(),seal=new T.Mesh(new T.CylinderGeometry(.24,.24,.09,8),new T.MeshStandardMaterial({color:0x88b69a,roughness:.43,metalness:.52}));seal.rotation.x=PI/2;rootNode.add(seal);
 const rim=new T.Mesh(new T.TorusGeometry(.18,.022,6,24),new T.MeshStandardMaterial({color:0xe7d78f,roughness:.36,metalness:.55}));rim.position.z=.055;rootNode.add(rim);const core=new T.Mesh(new T.OctahedronGeometry(.10),new T.MeshStandardMaterial({color:0xccf3b7,emissive:0x326e36,emissiveIntensity:.22}));core.position.z=.09;rootNode.add(core);rootNode.position.set(q.x,(q.y??.72)+.22,q.z);rootNode.visible=false;root.add(rootNode);return {q,node:rootNode,core}})():null;
const parcelNodes=(L.adventure?.parcels??[]).map(p=>{
 const color=p.color==="blue"?0x689cbe:0xe2b75c,node=new T.Group();root.add(node);
 const add=(geo:T.BufferGeometry,color:number,x:number,y:number,z:number)=>{const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.66}));m.position.set(x,y,z);node.add(m);return m};
 add(new T.BoxGeometry(.52,.42,.40),color,0,0,0);add(new T.BoxGeometry(.085,.44,.42),0xf5e5ba,0,0,0);add(new T.BoxGeometry(.54,.44,.075),0xf5e5ba,0,0,0);
 node.position.set(p.x,.86,p.z);
 const gate=make(new T.BoxGeometry(9.2,3.1,.38),p.color==="blue"?0x597f9b:0xa58348);gate.position.set(0,1.56,p.gateZ);
 for(let k=0;k<12;k++){const m=new T.Mesh(new T.BoxGeometry(.09,2.98,.405),new T.MeshStandardMaterial({color:0xe6d4ad,roughness:.67}));m.position.x=(k-5.5)*.73;gate.add(m)}
 mergeRigidChildren(node);mergeRigidChildren(gate);return {p,node,gate};
});
const stamps=L.crumbs.map(([x,z])=>{const m=make(spring?new T.BoxGeometry(.41,.53,.065):new T.CylinderGeometry(.25,.25,.085,6),spring?0xc63435:winter?0xc2ebff:campus?0xe0b36b:0xffc453);
 if(spring){const seal=new T.Mesh(new T.BoxGeometry(.14,.14,.027),new T.MeshStandardMaterial({color:0xf4ce70,metalness:.5,roughness:.4}));seal.position.set(0,.025,.04);seal.rotation.z=PI/4;m.add(seal)}
 m.position.set(x,1.08,z);m.rotation.x=spring?0:PI/2;return m});
const gates=L.gates.map((z)=>{const m=make(new T.BoxGeometry(5.25,.31,.34),pal.accent);m.position.z=z;for(let i=0;i<9;i++){const band=new T.Mesh(new T.BoxGeometry(.18,.32,.35),new T.MeshStandardMaterial({color:cake}));band.position.x=(i-4)*.54;m.add(band)} const lamp=make(new T.SphereGeometry(.18,12,8),0xaa3a3a);lamp.position.set(2.55,3.9,z-.35);mergeRigidChildren(m);return {m,lamp}});
const sweepers=(L.sweepers??[]).map(s=>{const gear=L.id==="turntable",m=make(new T.SphereGeometry(s.radius*(gear?.84:1),low?14:24,low?10:16),gear?0xb28b56:0xe58c48);
 if(gear){for(let i=0;i<12;i++){const a=i*PI/6,teeth=new T.Mesh(new T.BoxGeometry(.19,.16,.38),new T.MeshStandardMaterial({color:i%2?0xc3a265:0x977a50,metalness:.57,roughness:.42}));teeth.position.set(Math.sin(a)*s.radius*.86,Math.cos(a)*s.radius*.86,0);teeth.rotation.z=-a;m.add(teeth)}
  for(const side of [-1,1]){const hub=new T.Mesh(new T.CylinderGeometry(.23,.23,.075,low?12:24),new T.MeshStandardMaterial({color:0x9a7951,metalness:.55,roughness:.36}));hub.rotation.x=PI/2;hub.position.z=side*.46;m.add(hub)}
 }
 for(const r of [0,PI/2]){const seam=new T.Mesh(new T.TorusGeometry(s.radius*(gear?.80:.993),.018,5,low?16:40),new T.MeshStandardMaterial({color:0x6b3e32,roughness:.75}));seam.rotation.x=r;m.add(seam)}
 mergeRigidChildren(m);m.position.set(0,s.radius,s.z);return {m,s}});
 let snow: T.Points|null=null;
 const snowTime={value:0};
 if(winter){const n=low?180:480,positions=new Float32Array(n*3),indices=new Float32Array(n);for(let k=0;k<n;k++){positions[k*3]=(rand()-.5)*25;positions[k*3+1]=rand()*9;positions[k*3+2]=(rand()-.5)*34;indices[k]=k}const geo=new T.BufferGeometry();geo.setAttribute("position",new T.BufferAttribute(positions,3));geo.setAttribute("snowIndex",new T.BufferAttribute(indices,1));
 const snowMat=new T.PointsMaterial({color:0xf7fcff,size:low?.052:.067,sizeAttenuation:true,transparent:true,opacity:.83,map:softShadow(),depthWrite:false});
 snowMat.onBeforeCompile=shader=>{shader.uniforms.uRollySnow=snowTime;shader.vertexShader="uniform float uRollySnow; attribute float snowIndex;\n"+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
 transformed.x += sin(uRollySnow*.55 + snowIndex*.18)*.65;
 transformed.y = mod(mod(position.y-uRollySnow*(.70+mod(snowIndex,7.)*.047),9.)+9.,9.);
 `)};snowMat.customProgramCacheKey=()=>"rolly-v8-gpu-snow";
 snow=new T.Points(geo,snowMat);snow.frustumCulled=false;root.add(snow)}
const shadow=new T.Mesh(new T.PlaneGeometry(1.26,1.75),new T.MeshBasicMaterial({color:pal.shadow,map:softShadow(),transparent:true,opacity:.91,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));root.add(shadow);
const planeNormal=new T.Vector3(),shadowZ=new T.Vector3(0,0,1);
type Flake={x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;size:number};
const particles:Flake[]=[],powder=low?null:new T.InstancedMesh(new T.SphereGeometry(1,6,4),new T.MeshLambertMaterial({color:winter?0xf1faff:0xd2b08a}),24);
if(powder){powder.count=0;powder.frustumCulled=false;root.add(powder)}
let lastTick=-1,lastT=0,emittedTick=-4,lastGame:Game|null=null;
return {activate,deactivate:()=>{scene.remove(root);lastGame=null},cameraHit:(o:T.Vector3,d:T.Vector3)=>closestScenicHit(o,d,cameraBoxes),visualStats:()=>({sceneryBounds:cameraBoxes.length,powder:powder?.count??0,snow:snow?.geometry.getAttribute("position").count??0,staticInstances:totalInstances,staticDrawGroups:spatialMeshes,logicalBatches}),
 update(g:Game,t:number,visual=g.pos,ground?:ReturnType<Game["groundAt"]>){const {x,y,z}=visual;sky.position.set(x,0,z);sun.position.set(x+8,9,z-6);sun.target.position.set(x,0,z);
 const floor=ground===undefined?g.groundAt(x,z,y+.24,2.75):ground;
 const height=floor?y-floor.point.y:99;
 shadow.visible=!!floor&&height<2.3&&height>.12;
 if(shadow.visible&&floor){planeNormal.set(floor.normal.x,floor.normal.y,floor.normal.z).normalize();shadow.quaternion.setFromUnitVectors(shadowZ,planeNormal);shadow.position.set(floor.point.x,floor.point.y,floor.point.z).addScaledVector(planeNormal,.013);
 shadow.scale.set(Math.max(.58,1-(height-.72)*.25),Math.max(.65,1-(height-.72)*.14),1);(shadow.material as T.MeshBasicMaterial).opacity=Math.max(.22,.86-(height-.72)*.32);}
 // A few real 3-D powder grains eject from the contact patch during a skid.
 // Only the rich renderer adds this single instanced draw; gameplay is untouched.
 if(powder){if(g!==lastGame||g.tick<lastTick){particles.length=0;emittedTick=g.tick-4;lastGame=g}const dt=Math.max(0,Math.min(.10,t-lastT));lastT=t;lastTick=g.tick;
 const snowy=g.surface==="snow"||g.surface==="ice",active=g.mode==="PLAYING"&&!!floor&&g.support>0&&g.speed>1.0&&(snowy||Math.abs(g.lean)>29||g.face>10);
 if(active&&g.tick-emittedTick>=Math.max(2,g.spinning?2:5)&&floor){emittedTick=g.tick;const n=g.spinning?3:2;for(let i=0;i<n;i++){
   const side=rand()>.5?1:-1,mag=.13+rand()*.24,back=.18+rand()*.22,sn=Math.sin(g.yaw),cs=Math.cos(g.yaw),kick=g.spinning?.72:.28;
   particles.push({x:x+side*mag*cs-back*sn,y:floor.point.y+.055,z:z-side*mag*sn-back*cs,vx:cs*side*(.28+rand()*kick)-sn*.46*g.speed,vy:.32+rand()*.78,vz:-sn*side*(.28+rand()*kick)-cs*.46*g.speed,life:.28+rand()*.26,size:.023+rand()*.030});
 }}while(particles.length>24)particles.shift();let i=0;for(const f of particles){f.life-=dt;if(f.life<=0)continue;f.vy-=dt*2.1;f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;temp.position.set(f.x,f.y,f.z);temp.rotation.set(0,0,0);temp.scale.setScalar(f.size*Math.min(1,f.life*6));temp.updateMatrix();powder.setMatrixAt(i++,temp.matrix);}const oldCount=powder.count;powder.count=i;if(i>0||oldCount!==i)powder.instanceMatrix.needsUpdate=true;for(let j=particles.length-1;j>=0;j--)if(particles[j].life<=0)particles.splice(j,1)}
 stamps.forEach((m,i)=>{m.visible=!g.collected.has(i);m.rotation.z=t*2.6+i;m.rotation.y=Math.sin(t*1.6+i)*.65;m.position.y=1.08+Math.sin(t*2.8+i)*.11});gates.forEach(({m,lamp},i)=>{m.position.y=gateBottom(g.tick,i,L)+.155;(lamp.material as T.MeshStandardMaterial).color.setHex(gateLift(L,g.tick,i)>.78?0x5ee8b1:0xff775d)});
 sweepers.forEach(({m,s})=>{const bx=sweeperX(s,g.tick);m.position.x=bx;m.rotation.z=-bx/s.radius});
 const visualTick=g.mode==="READY"?t*60:g.tick;
 dynamicParts.forEach(({d,node})=>{const p=g.adventure.platformPoses.get(d.id);if(p){node.rotation.set(0,p.yaw,p.roll,"YXZ");node.position.set(p.x,p.y,p.z)}});
 for(const arrows of beltArrows){if(arrows.tick===visualTick)continue;arrows.tick=visualTick;const {row,mesh,poses,matrix}=arrows,span=row.to-row.from;poses.forEach((p,i)=>{const d=(Math.floor(i/2)*1.22+.45+visualTick/60*row.speed),z=row.from+((d%span)+span)%span;mesh.setMatrixAt(i,matrix.makeRotationY(p.angle).setPosition(p.x,.06,z))});mesh.instanceMatrix.needsUpdate=true}
 itemNodes.forEach(({item,node})=>{node.visible=!g.items.picked.has(item.id);if(node.visible)animateItemVisual(node,t)});
 rareNodes.forEach(({r,node})=>{node.visible=!g.adventure.rares.has(r.id);node.rotation.y=t*1.6;node.position.y=(r.y??.72)+.36+.07*Math.sin(t*2.5)});
 if(secretNode){const {q,node,core}=secretNode,d=Math.hypot(g.pos.x-q.x,g.pos.z-q.z),compass=g.items.active?.kind==="compass";node.visible=g.mode==="PLAYING"&&!g.adventure.secrets.has(q.id)&&(d<4.5||compass&&d<12);node.rotation.y=t*.88;node.position.y=(q.y??.72)+.22+.045*Math.sin(t*2.4);(core.material as T.MeshStandardMaterial).emissiveIntensity=compass?.95:.22}
 parcelNodes.forEach(({p,node,gate})=>{node.visible=!g.adventure.delivered.has(p.id)&&g.adventure.parcel!==p.id;node.rotation.y=.32*Math.sin(t*2.1);gate.position.y=1.56+3.6*g.adventure.gateOpen(p.id,g.tick)});

 if(snow){snow.position.set(x,0,z);snowTime.value=t}

 },dispose(){scene.remove(root);const mats=new Set<T.Material>(),gs=new Set<T.BufferGeometry>();root.traverse(o=>{if(o instanceof T.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m);if(o instanceof T.InstancedMesh)o.dispose()}});gs.forEach(g=>{if(!sharedGeometries.has(g))g.dispose()});mats.forEach(m=>{if(!sharedMaterials.has(m))m.dispose()});signTextures.forEach(t=>t.dispose());if(snow){snow.geometry.dispose();(snow.material as T.Material).dispose()}sun.dispose()}};
}




