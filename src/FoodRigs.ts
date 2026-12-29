import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {indexedExact} from "./GeometryReuse";
import {surface,type Finish} from "./Surface";
import {supportProbe} from "./Contact";

// Cosmetics only. All alternatives inherit the existing wheel's *same* roll,
// physics collider, radius, jump and contact rig. Shapes fit the actual visible
// cheese envelope, not a cosmetic scale arbitrarily applied to the player.
export type FoodId = "classic" | "donut" | "cookie" | "cinnamon" | "cake";
export const foodOptions = Object.freeze([
  {id:"classic",name:"经典奶酪轮",description:"邮差最熟悉的瑞士奶酪"},
  {id:"donut",name:"草莓糖霜甜甜圈",description:"贯穿的环孔、草莓糖霜、彩色糖粒"},
  {id:"cookie",name:"巧克力碎曲奇",description:"酥松焦糖饼底与真实可可巧克力块"},
  {id:"cinnamon",name:"焦糖肉桂卷",description:"柔软金黄面包，裹着盘旋的肉桂糖纹"},
  {id:"cake",name:"草莓年轮蛋糕",description:"奶油外衣、烘烤年轮与草莓夹心"},
] satisfies readonly {id:FoodId;name:string;description:string}[]);
export const foodIds=Object.freeze(foodOptions.map(x=>x.id));
export const FOOD_RADIUS=.724, FOOD_HALF_WIDTH=.262;
type Alternate=Exclude<FoodId,"classic">;
type Profile={x:number;r:number};
type Probe=ReturnType<typeof supportProbe>;
const pi=Math.PI,tau=2*pi;
const rand=(seed:number)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296};
const clamp=(x:number,l:number,h:number)=>Math.max(l,Math.min(h,x));
const point=(x:number,r:number,a:number)=>new T.Vector3(x,r*Math.cos(a),r*Math.sin(a));
function obj(p:T.Object3D,g:T.BufferGeometry,m:T.Material,name:string){
 const mesh=new T.Mesh(g,m);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;p.add(mesh);return mesh;
}
function material(c:number,low:boolean,roughness=.66,vertexColors=false,metalness=0){
 return low?new T.MeshLambertMaterial({color:c,vertexColors}):new T.MeshStandardMaterial({color:c,roughness,metalness,vertexColors});
}
function textured(kind:Finish,color:number,low:boolean,vertexColors=false){return surface(kind,color,low,vertexColors)}
// Closed solid profiles have a rounded shoulder but a wide, continuous flat
// outside tread and a lateral gripping band between radii .68–.70.
const outerProfile=(radius=.721,side=.259):Profile[]=>[
 {x:-side,r:0},{x:-side,r:.18},{x:-side,r:.41},{x:-side,r:.59},{x:-side,r:.676},
 {x:-side+.003,r:.694},{x:-side+.011,r:.708},{x:-side+.025,r:.717},{x:-.207,r:radius},
 {x:0,r:radius},{x:.207,r:radius},{x:side-.025,r:.717},{x:side-.011,r:.708},
 {x:side-.003,r:.694},{x:side,r:.676},{x:side,r:.59},{x:side,r:.41},{x:side,r:.18},{x:side,r:0},
];
function lathe(profile:Profile[],low:boolean,wobble=0,seed=0){
 const segments=low?64:112,g=new T.LatheGeometry(profile.map(p=>new T.Vector2(p.r,p.x)),segments);
 g.rotateZ(-pi/2);
 if(wobble){const a=g.getAttribute("position");for(let i=0;i<a.count;i++){
  const x=a.getX(i),y=a.getY(i),z=a.getZ(i),r=Math.hypot(y,z),t=Math.atan2(z,y);
  if(r>.001){const q=1+wobble*(.55*Math.sin(t*11+seed)+.26*Math.sin(t*23+seed*.6)+.19*Math.sin(t*7))*Math.pow(r/.724,2);
   a.setXYZ(i,x,y*q,z*q)}
 }a.needsUpdate=true;}
 // Lathe has separate UV seam vertices. Force the positional seam to be
 // byte-identical after irregular baking and average its lighting normals.
 const p=g.getAttribute("position"),stride=profile.length,end=segments*stride;
 for(let i=0;i<stride;i++)p.setXYZ(end+i,p.getX(i),p.getY(i),p.getZ(i));
 p.needsUpdate=true;g.computeVertexNormals();
 const n=g.getAttribute("normal"),v=new T.Vector3();
 for(let i=0;i<stride;i++){v.set(n.getX(i)+n.getX(end+i),n.getY(i)+n.getY(end+i),n.getZ(i)+n.getZ(end+i)).normalize();n.setXYZ(i,v.x,v.y,v.z);n.setXYZ(end+i,v.x,v.y,v.z)}
 // True planar UVs for cut food faces avoid radial texture fan-out at
 // the baked spiral center; tread keeps cylindrical texture wrap.
 const uv=g.getAttribute("uv");
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(y,z);
  if(r<.0001&&Math.abs(x)>.24)n.setXYZ(i,Math.sign(x),0,0);
  if(Math.abs(n.getX(i))>.66||(Math.abs(x)>.25&&r<.69))uv.setXY(i,.5+y/1.46,.5+z/1.46)
 }
 uv.needsUpdate=true;n.needsUpdate=true;return g;
}
function tint(g:T.BufferGeometry,face:number,crust:number,seed:number){
 const p=g.getAttribute("position"),n=g.getAttribute("normal"),colors=new Float32Array(p.count*3),f=new T.Color(face),c=new T.Color(crust),tmp=new T.Color();
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=Math.hypot(y,z),a=Math.atan2(z,y),faceWeight=Math.abs(x)>.25&&r<.65?1:Math.abs(n.getX(i));
  const mottled=.05*Math.sin(15*y+11*z+seed)+.032*Math.sin(24*y-17*z+9*x+seed)+.035*Math.cos(26*y-15*z);
  const edge=clamp((r-.60)/.124,0,1);
  tmp.copy(f).lerp(c,clamp((1-faceWeight)*.67+.21*edge+mottled,0,1));
  tmp.multiplyScalar(1+.035*Math.sin(x*31+a*14)*clamp(r/.30,0,1)*(1-faceWeight)+.025*Math.cos(y*24+z*11));tmp.toArray(colors,i*3);
 }g.setAttribute("color",new T.BufferAttribute(colors,3));return g;
}
interface Decoration{p:T.Vector3;q:T.Quaternion;s:T.Vector3;color:number}
function decorationBatch(parent:T.Object3D,base:T.BufferGeometry,instances:Decoration[],low:boolean,name:string,roughness=.55){
 // Non-indexed primitive triangles often duplicate identical complete
 // vertices. Make an exact-attribute indexed base before copying decorative
 // pieces; geometry, normals, UVs and triangle count remain unchanged.
 if(!base.index){const compact=indexedExact(base);base.dispose();base=compact}
 const geometries:T.BufferGeometry[]=[],m=new T.Matrix4(),color=new T.Color();
 for(const d of instances){
  const g=base.clone();g.applyMatrix4(m.compose(d.p,d.q,d.s));
  const n=g.getAttribute("position").count,colors=new Float32Array(n*3);color.setHex(d.color);for(let i=0;i<n;i++)color.toArray(colors,i*3);
  g.setAttribute("color",new T.BufferAttribute(colors,3));geometries.push(g);
 }
 const merged=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());base.dispose();
 if(!merged)throw new Error("Food decoration mesh could not be merged");
 return obj(parent,merged,material(0xffffff,low,roughness,true),name);
}
// Build a true open ring with a flattened, puffy tread, side gripping faces,
// a softly rounded inner opening, and a subtly irregular baked outline.
function donut(p:T.Group,low:boolean){
 const profile:Profile[]=[
  {x:-.259,r:.265},{x:-.259,r:.31},{x:-.259,r:.5},{x:-.259,r:.676},
  {x:-.256,r:.694},{x:-.248,r:.707},{x:-.234,r:.716},{x:-.207,r:.720},
  {x:0,r:.720},{x:.207,r:.720},{x:.234,r:.716},{x:.248,r:.707},{x:.256,r:.694},
  {x:.259,r:.676},{x:.259,r:.5},{x:.259,r:.31},{x:.259,r:.265},
  {x:.253,r:.236},{x:.236,r:.213},{x:.207,r:.205},{x:0,r:.205},{x:-.207,r:.205},
  {x:-.236,r:.213},{x:-.253,r:.236},{x:-.259,r:.265},
 ];
 obj(p,tint(lathe(profile,low,.002,2),0xe3aa62,0xbb743c,3),textured("pastry",0xffffff,low,true),"donut-baked-open-ring");
 // A genuine continuous glazing surface follows the real shoulder and tread;
 // the edge runs irregularly around the opening, exposing actual baked dough.
 // Roll radius remains at .724; sprinkles sit inside that envelope.
 const n=low?64:112, pos:number[]=[],uv:number[]=[],idx:number[]=[],colors:number[]=[];
 const pink=new T.Color(0xef9aab),deep=new T.Color(0xd9829c),tintColor=new T.Color();
 for(let i=0;i<=n;i++){
  const a=i===n?0:i/n*tau,dripL=.395+.055*Math.sin(a*5+.4)+.023*Math.sin(a*11-1),dripR=.385+.060*Math.sin(a*6-.3)+.018*Math.cos(a*13);
  const row:Profile[]=[
   {x:-.262,r:dripL},{x:-.263,r:.56},{x:-.263,r:.680},{x:-.260,r:.696},
   {x:-.252,r:.710},{x:-.235,r:.720},{x:-.205,r:.724},{x:0,r:.724},{x:.205,r:.724},
   {x:.235,r:.720},{x:.252,r:.710},{x:.260,r:.696},{x:.263,r:.680},
   {x:.263,r:.56},{x:.262,r:dripR},
  ];
  for(let j=0;j<row.length;j++){
   const {x,r}=row[j],v=point(x,r,a);v.toArray(pos,pos.length);if(Math.abs(x)>.260&&r<.704)uv.push(.5+v.y/1.46,.5+v.z/1.46);else uv.push(i/n,j/(row.length-1));
   tintColor.copy(pink).lerp(deep,.14+.09*Math.sin(a*5)+.07*Math.cos(a*13+j*.6));tintColor.toArray(colors,colors.length);
  }
  if(i<n)for(let j=0;j<row.length-1;j++){const stride=row.length,k=i*stride+j;idx.push(k,k+stride,k+stride+1,k,k+stride+1,k+1)}
 }
 const frosting=new T.BufferGeometry();frosting.setAttribute("position",new T.Float32BufferAttribute(pos,3));frosting.setAttribute("uv",new T.Float32BufferAttribute(uv,2));frosting.setAttribute("color",new T.Float32BufferAttribute(colors,3));frosting.setIndex(idx);frosting.computeVertexNormals();
 const gn=frosting.getAttribute("normal"),gv=new T.Vector3(),stride=15;
 for(let i=0;i<stride;i++){gv.set(gn.getX(i)+gn.getX(n*stride+i),gn.getY(i)+gn.getY(n*stride+i),gn.getZ(i)+gn.getZ(n*stride+i)).normalize();gn.setXYZ(i,gv.x,gv.y,gv.z);gn.setXYZ(n*stride+i,gv.x,gv.y,gv.z)}gn.needsUpdate=true;
 let icing:T.Material;
 if(low)icing=material(0xffffff,true,.45,true);
 else {const base=textured("ivory",0xffffff,false,true) as T.MeshStandardMaterial;icing=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,map:base.map,normalMap:base.normalMap,normalScale:new T.Vector2(.14,.14),roughnessMap:base.roughnessMap,roughness:.78,clearcoat:.18,clearcoatRoughness:.46});base.dispose()}
 obj(p,frosting,icing,"donut-soft-pink-glaze");
 // Short candy rods are individual 3D capsules merged into one colored draw.
 // The flat tread has a few sugar flecks, never uneven collision geometry.
 const r=rand(4206),pieces:Decoration[]=[],palette=[0xf8e4a2,0xfffcdf,0xe38473,0x6ec3ba,0x508d98,0xf1c36a,0x9c83c1];
 const axis=new T.Vector3(0,1,0),q=new T.Quaternion();
 for(const side of [-1,1])for(let i=0;i<(low?28:52);i++){
  const a=r()*tau,rad=.46+r()*.182,angle=a+(r()-.5)*1.4;
  const tangent=new T.Vector3(0,Math.cos(angle),Math.sin(angle)).normalize();
  q.setFromUnitVectors(axis,tangent);
  pieces.push({p:point(side*.2615,rad,a),q:q.clone(),s:new T.Vector3(.76,.75+r()*.42,.76),color:palette[Math.floor(r()*palette.length)]})
 }
 for(let i=0;i<(low?18:36);i++){
  const a=r()*tau,x=(r()-.5)*.35,tangent=new T.Vector3(.30, -Math.sin(a),Math.cos(a)).normalize();q.setFromUnitVectors(axis,tangent);
  // Mostly embedded: candy top is no more than .726 units from the axle.
  pieces.push({p:point(x,.717,a),q:q.clone(),s:new T.Vector3(.7,.76+r()*.23,.7),color:palette[Math.floor(r()*palette.length)]})
 }
 decorationBatch(p,new T.CapsuleGeometry(.008,.037,low?3:4,low?5:8),pieces,low,"donut-candy-sprinkles",.47);
}
function cookie(p:T.Group,low:boolean){
 obj(p,tint(lathe(outerProfile(.724,.262),low,.0033,8),0xd69a57,0x9c5930,9),textured("pastry",0xffffff,low,true),"cookie-golden-baked-solid");
 const r=rand(9018),pieces:Decoration[]=[],choc=[0x55302c,0x65402e,0x7e4633,0x442927,0x824b35];
 const xAxis=new T.Vector3(1,0,0),q=new T.Quaternion(),local=new T.Quaternion();
 for(const side of [-1,1])for(let i=0;i<(low?22:38);i++){
  // Golden dough remains visible between naturally varied chocolate pockets.
  const a=i*2.399963+(r()-.5)*.24,rad=.095+.545*Math.sqrt((i+.7)/(low?22:38)),angle=r()*tau;
  q.setFromAxisAngle(xAxis,angle);pieces.push({p:point(side*.261,rad,a),q:q.clone(),s:new T.Vector3(.0065,.025+r()*.037,.019+r()*.028),color:choc[Math.floor(r()*choc.length)]});
 }
 for(let i=0;i<(low?16:30);i++){
  const a=i/(low?16:30)*tau+(r()-.5)*.14,x=(r()-.5)*.35;
  // Chocolate is embedded into the tread, not sticking out as a wheel bump.
  q.setFromUnitVectors(xAxis,new T.Vector3(0,Math.cos(a),Math.sin(a)));
  local.setFromAxisAngle(xAxis,r()*tau);q.multiply(local);
  pieces.push({p:point(x,.719,a),q:q.clone(),s:new T.Vector3(.007,.022+r()*.021,.025+r()*.025),color:choc[Math.floor(r()*choc.length)]});
 }
 decorationBatch(p,new T.IcosahedronGeometry(1,low?0:1),pieces,low,"cookie-real-chocolate-chunks",.72);
}
function stripeGeometry(curve:T.Curve<T.Vector3>,x:number,r:number,low:boolean){
 const g=new T.TubeGeometry(curve,low?88:160,r,low?5:8,false);g.scale(.25,1,1);g.translate(x,0,0);return g;
}
function mergeFoodPart(p:T.Group,parts:T.BufferGeometry[],m:T.Material,name:string){
 const g=mergeGeometries(parts);parts.forEach(q=>q.dispose());if(!g)throw new Error("Food part geometry mismatch");return obj(p,g,m,name);
}
function cinnamon(p:T.Group,low:boolean){
 obj(p,tint(lathe(outerProfile(.724,.258),low,.0023,11),0xf2c27d,0xbf7138,12),textured("pastry",0xffffff,low,true),"cinnamon-baked-bread");
 const dark:T.BufferGeometry[]=[],light:T.BufferGeometry[]=[],seams:T.BufferGeometry[]=[];
 for(const side of [-1,1]){
  const path:T.Vector3[]=[],detail:T.Vector3[]=[];
  for(let i=0;i<=96;i++){
   const t=i/96,a=t*2.6*tau+.25,rad=.035+.622*t;
   path.push(point(0,rad,a));detail.push(point(0,rad+.026,a));
  }
  dark.push(stripeGeometry(new T.CatmullRomCurve3(path),side*.258,.025,low));
  light.push(stripeGeometry(new T.CatmullRomCurve3(detail),side*.257,.011,low));
 }
 // Both real spiral faces share their material and move with the same
 // rotating rigid wheel, so render each material once rather than per side.
 mergeFoodPart(p,dark,textured("pastry",0x8c462c,low),"cinnamon-deep-roll-swirl");
 mergeFoodPart(p,light,textured("pastry",0xd89557,low),"cinnamon-caramel-edge");
 const seamProfiles:[number,number,number][]=[[-.145,.714,.009],[.138,.714,.008]];
 for(const [x,r,tube] of seamProfiles){
  const g=new T.TorusGeometry(r,tube,low?5:8,low?64:112);g.rotateY(pi/2);g.translate(x,0,0);seams.push(g);
 }
 mergeFoodPart(p,seams,textured("pastry",0xb97842,low),"cinnamon-baked-tread-seam");
}
function cake(p:T.Group,low:boolean){
 obj(p,tint(lathe(outerProfile(.722,.258),low,.0015,19),0xf5d898,0xffecd0,18),textured("pastry",0xffffff,low,true),"cake-sponge-body");
 // Ivory pudding-glaze shell, rounded onto the edges. Actual thin concentric
 // cake rings follow in alternating sponge/cream/jam cross-sections.
 const shell=[{x:-.262,r:.663},{x:-.262,r:.683},{x:-.259,r:.698},{x:-.250,r:.712},{x:-.233,r:.720},{x:-.207,r:.724},{x:0,r:.724},{x:.207,r:.724},{x:.233,r:.720},{x:.250,r:.712},{x:.259,r:.698},{x:.262,r:.683},{x:.262,r:.663}];
 obj(p,lathe(shell,low),textured("ivory",0xffebce,low),"cake-vanilla-icing-rolled-tread");
 const bands=[0,.10,.134,.206,.238,.31,.341,.416,.449,.524,.554,.63,.664],cols=[0xf5d299,0xcb735a,0xfff0d7,0xd19b66,0xf5cc8b,0xe0a779,0xffead2,0xd18559,0xf2ca87,0xd78e69,0xffe6c7,0xc85f58];
 // Merge the annular face ribbons into a single colored mesh per side to
 // reduce draw calls, yet the color boundaries are true modeled rings.
 const rings:T.BufferGeometry[]=[];
 for(const side of [-1,1])for(let i=0;i<cols.length;i++){
  const g=new T.RingGeometry(bands[i],bands[i+1],low?56:96,1);g.rotateY(side*pi/2);g.translate(side*(.260+(i%3)*.0007),0,0);
  const c=new T.Color(cols[i]),n=g.getAttribute("position").count,a=new Float32Array(n*3);for(let j=0;j<n;j++)c.toArray(a,j*3);g.setAttribute("color",new T.BufferAttribute(a,3));rings.push(g);
 }
 const merged=mergeGeometries(rings);rings.forEach(g=>g.dispose());if(!merged)throw new Error("cake ring batch");
 obj(p,merged,textured("pastry",0xffffff,low,true),"cake-modeled-baumkuchen-rings");
 // Fruit syrup dots are small, pale red filled pockets on the outer icing.
 const fruit:Decoration[]=[],rr=rand(197),axis=new T.Vector3(1,0,0),q=new T.Quaternion();
 for(const side of [-1,1])for(let i=0;i<10;i++){
  const a=i/10*tau+side*.14;
  q.setFromAxisAngle(axis,a);fruit.push({p:point(side*.261,.614+.012*Math.cos(a*3),a),q:q.clone(),s:new T.Vector3(.0045,.017+.008*rr(),.018+.006*rr()),color:i%2?0xc96c6e:0xe68d8a});
 }
 for(let i=0;i<(low?18:30);i++){
  const a=i/(low?18:30)*tau;
  q.setFromUnitVectors(axis,new T.Vector3(0,Math.cos(a),Math.sin(a)));
  fruit.push({p:point(.115*Math.sin(a*3),.720,a),q:q.clone(),s:new T.Vector3(.004,.018,.020),color:i%2?0xe8a09b:0xd37b7d});
 }
 decorationBatch(p,new T.SphereGeometry(1,low?8:12,low?5:8),fruit,low,"cake-strawberry-jam-pockets",.46);
}
/** New visible food only; never creates collision shapes or phases. */
export function createFoodVisual(id:Alternate,low=false):T.Group {
 const g=new T.Group();g.name="food-wheel-"+id;g.userData.foodId=id;
 if(id==="donut")donut(g,low);else if(id==="cookie")cookie(g,low);else if(id==="cinnamon")cinnamon(g,low);else if(id==="cake")cake(g,low);else throw new Error("Unknown food");
 return g;
}
// Every avatar (and each quality setting) used to generate identical food
// geometry, textures' material wrappers and convex hulls separately. These
// food models are immutable rigid meshes: share only geometry/material
// references, never Object3D transforms, visibility, or the selected state.
// The public createFoodVisual() remains independently owned for standalone
// QA/other callers; only FoodRig manages shared clones with reference counts.
type SharedFood={template:T.Group;users:number};
const sharedFoodTemplates=new Map<string,SharedFood>();
function disposeFoodResources(group:T.Group){
 const gs=new Set<T.BufferGeometry>(),ms=new Set<T.Material>();
 group.traverse(node=>{if(node instanceof T.Mesh){gs.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])ms.add(m);if(node instanceof T.InstancedMesh)node.dispose()}});
 gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
 // Surface owns shared texture maps; a food never disposes their GPU storage.
}
function acquireFoodVisual(id:Alternate,low:boolean){
 const key=id+":"+low;let entry=sharedFoodTemplates.get(key);
 if(!entry){entry={template:createFoodVisual(id,low),users:0};sharedFoodTemplates.set(key,entry)}
 const group=entry.template.clone(true);entry.users++;let released=false;
 return {group,release(){
  if(released)return;released=true;
  if(--entry.users===0){sharedFoodTemplates.delete(key);disposeFoodResources(entry.template)}
 }};
}
export interface FoodRig {readonly selected:FoodId;apply(id:FoodId):boolean;support():Probe|null;dispose():void}
export function createFoodRig(wheel:T.Group,low=false):FoodRig{
 const originals=wheel.children.map(node=>({node,visible:node.visible}));
 const alts=new Map<Alternate,{group:T.Group;probe:Probe;release:()=>void}>();
 let selected:FoodId="classic",disposed=false;
 function restoreClassic(){for(const {node,visible} of originals)node.visible=visible}
 return {
  get selected(){return selected},
  apply(id:FoodId){
   if(disposed||!foodIds.includes(id))return false;
   if(selected===id)return true;
   if(id==="classic"){restoreClassic();for(const a of alts.values())a.group.visible=false;selected="classic";return true}
   let a=alts.get(id);
   if(!a){const lease=acquireFoodVisual(id,low);wheel.add(lease.group);a={...lease,probe:supportProbe(lease.group)};alts.set(id,a)}
   for(const {node} of originals)node.visible=false;
   for(const [key,entry] of alts)entry.group.visible=key===id;
   selected=id;return true;
  },
  support(){return selected==="classic"?null:alts.get(selected)?.probe??null},
  dispose(){
   if(disposed)return;disposed=true;restoreClassic();
   for(const {group,release} of alts.values()){wheel.remove(group);release()}
   alts.clear();selected="classic";
  },
 };
}
