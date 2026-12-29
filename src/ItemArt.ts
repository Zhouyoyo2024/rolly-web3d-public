import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {indexedExact} from "./GeometryReuse";
import {itemDefs,type ItemKind} from "./Items";

const mesh=(p:T.Object3D,g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{
  const q=new T.Mesh(g,m);q.position.set(x,y,z);q.castShadow=true;q.receiveShadow=true;p.add(q);return q;
};
const mat=(color:number,roughness=.67,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const lathe=(p:T.Object3D,points:number[][],m:T.Material,low:boolean)=>{
  return mesh(p,new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),low?14:24),m);
};
function honey(p:T.Group,low:boolean){
  const amber=mat(0xd98121,.32),lid=mat(0x754728,.65),cream=mat(0xffedba,.77),seal=mat(0xb86b29,.68);
  // A warm amber preserve jar with rounded shoulder, ridged lid, paper band
  // and embossed honeycomb seals on both sides: recognisable even from behind.
  lathe(p,[[0,-.24],[.16,-.24],[.22,-.20],[.245,-.14],[.245,.09],[.23,.15],[.16,.21],[.15,.25],[0,.25]],amber,low);
  mesh(p,new T.CylinderGeometry(.197,.195,.10,low?12:24),lid,0,.245);
  const rim=new T.TorusGeometry(.202,.012,6,low?12:24);
  for(const y of [.204,.285]){const r=mesh(p,rim,lid,0,y);r.rotation.x=Math.PI/2}
  mesh(p,new T.CylinderGeometry(.250,.250,.17,low?14:24,1,true),cream,0,-.015);
  const hex=new T.CylinderGeometry(.077,.077,.016,6);
  for(const z of [-.252,.252]){const h=mesh(p,hex,seal,0,-.01,z);h.rotation.x=Math.PI/2}
  const rib=new T.BoxGeometry(.021,.074,.029),count=low?10:16, instance=new T.InstancedMesh(rib,lid,count),o=new T.Object3D();
  for(let i=0;i<count;i++){const a=i/count*Math.PI*2;o.position.set(Math.sin(a)*.197,.244,Math.cos(a)*.197);o.rotation.set(0,a,0);o.updateMatrix();instance.setMatrixAt(i,o.matrix)}
  instance.castShadow=true;instance.instanceMatrix.needsUpdate=true;p.add(instance);
}
function grip(p:T.Group,low:boolean){
  const sole=mat(0x293e3d,.77),rubber=mat(0x387e87,.55),steel=mat(0xbbd7df,.31,.58),strap=mat(0xe4b86a,.75);
  const plate=new RoundedBoxGeometry(.235,.085,.41,low?1:2,.039);
  const cage=new RoundedBoxGeometry(.184,.12,.27,low?1:2,.043);
  const band=new T.BoxGeometry(.236,.052,.073);
  const spike=new T.CylinderGeometry(.031,.014,.075,6);
  // Matching ice cleats: teal overshoe bodies, dark traction plates, metal
  // teeth and a bright fastener make the traction purpose visually explicit.
  for(const x of [-.135,.135]){
    const shoe=new T.Group();shoe.position.set(x,.012,0);shoe.rotation.set(.42,Math.sign(x)*.12,Math.sign(x)*.09);p.add(shoe);
    mesh(shoe,plate,sole,0,-.085);
    mesh(shoe,cage,rubber,0,.004,.036);
    mesh(shoe,band,strap,0,.057,.006);
    for(const u of [-.078,.078])for(const z of [-.13,0,.13])mesh(shoe,spike,steel,u,-.142,z);
  }
}
function balance(p:T.Group,low:boolean){
  const bark=mat(0x70452e,.91),scales=mat(0xffffff,.83),stem=mat(0x58422e,.9),leaf=mat(0x619878,.72);
  // Scales are real geometry, not a painted sphere. Staggered rows allow light
  // to catch their overlapping tips while one instanced draw keeps them cheap.
  const core=mesh(p,new T.SphereGeometry(1,low?12:20,low?8:13),bark,0,-.01);core.scale.set(.145,.254,.145);
  const g=new T.SphereGeometry(1,low?8:12,low?5:8);
  const rows=[{y:-.185,r:.083,n:5,s:.077},{y:-.105,r:.135,n:7,s:.088},{y:-.013,r:.141,n:8,s:.087},{y:.083,r:.121,n:7,s:.079},{y:.168,r:.084,n:5,s:.067}];
  const count=rows.reduce((sum,row)=>sum+row.n,0),quads=new T.InstancedMesh(g,scales,count),o=new T.Object3D(),c=new T.Color();
  let i=0;
  rows.forEach((row,j)=>{for(let k=0;k<row.n;k++){
    const a=(k+j*.44)*Math.PI*2/row.n;
    o.position.set(Math.sin(a)*row.r,row.y,Math.cos(a)*row.r);
    o.rotation.set(-.44,a,0,"YXZ");
    o.scale.set(.057,row.s,.049);o.updateMatrix();
    quads.setMatrixAt(i,o.matrix);c.setHex([0xb77a47,0xcf9154,0x986036,0xe0a76c][(j+k)%4]);
    quads.setColorAt(i++,c)
  }});
  quads.castShadow=true;quads.instanceMatrix.needsUpdate=true;if(quads.instanceColor)quads.instanceColor.needsUpdate=true;p.add(quads);
  const stalk=mesh(p,new T.CylinderGeometry(.021,.028,.105,7),stem,.01,.256,0);stalk.rotation.z=-.27;
  const l=mesh(p,new T.SphereGeometry(1,low?9:13,6),leaf,.083,.267,0);l.scale.set(.102,.028,.046);l.rotation.z=.52;
}
function spring(p:T.Group,low:boolean){
  const brass=mat(0xdfae59,.40,.38),metal=mat(0x8aadb1,.31,.72),rubber=mat(0x4a6c63,.83);
  const n=low?48:96,points:T.Vector3[]=[];
  for(let i=0;i<=n;i++){const t=i/n,a=t*Math.PI*2*4.1;points.push(new T.Vector3(.139*Math.cos(a),-.176+.352*t,.139*Math.sin(a)))}
  mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points),n,.027,low?6:9,false),metal);
  for(const side of [-1,1]){
    mesh(p,new T.CylinderGeometry(.180,.180,.055,low?12:24),brass,0,side*.210,0);
    mesh(p,new T.CylinderGeometry(.145,.145,.018,low?12:24),rubber,0,side*.248,0);
    const rim=mesh(p,new T.TorusGeometry(.176,.011,6,low?16:28),brass,0,side*.209,0);rim.rotation.x=Math.PI/2;
  }
}
function compass(p:T.Group,low:boolean){
  const brass=mat(0xbc9556,.41,.57),dark=mat(0x344f49,.62),dial=mat(0xf6e5b8,.74),red=mat(0xc95244,.53),mint=mat(0x3b8e82,.58);
  const body=new T.Group();body.rotation.x=-.24;p.add(body);
  const bezel=(r:number,d:number,m:T.Material,z:number)=>{
    const o=mesh(body,new T.CylinderGeometry(r,r,d,low?16:32),m,0,0,z);o.rotation.x=Math.PI/2;return o;
  };
  bezel(.226,.095,brass,0);bezel(.210,.108,dark,0);bezel(.196,.125,dial,0);
  const rim=new T.TorusGeometry(.218,.012,6,low?18:32);
  for(const side of [-1,1]){
    mesh(body,rim,brass,0,0,side*.068);
    const tick=new T.BoxGeometry(.009,.027,.006);
    for(let i=0;i<8;i++){const a=i*Math.PI/4,o=mesh(body,tick,dark,-.169*Math.sin(a),.169*Math.cos(a),side*.066);o.rotation.z=a}
    // True two-part arrow, a compass rose with both a red north and teal tail.
    const needle=(length:number,width:number,m:T.Material,rot:number)=>{
      const shape=new T.Shape();shape.moveTo(0,length);shape.lineTo(-width,0);shape.lineTo(width,0);shape.closePath();
      const g=new T.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:false}),o=mesh(body,g,m,0,0,side*.071);o.rotation.z=rot;return o;
    };
    needle(.142,.026,red,.37);needle(.125,.021,mint,.37+Math.PI);
    const pivot=mesh(body,new T.SphereGeometry(.021,low?8:12,6),brass,0,0,side*.082);pivot.scale.z=.64;
  }
  const loop=mesh(body,new T.TorusGeometry(.047,.012,6,low?12:18),brass,0,.266);loop.rotation.y=0;
}
/**
 * Every piece inside item-float is rigidly attached to that animated group.
 * Preserve the exact authored transforms/materials, use one instance draw
 * for repeated primitive geometry and merge remaining equal-material pieces.
 * Do not batch the existing colored scales/ribs (already instanced) or the
 * separately pulsing item ring. World.dispose retains ordinary ownership.
 */
function batchStaticItem(root:T.Group){
 root.updateWorldMatrix(true,true);
 const inverse=new T.Matrix4().copy(root.matrixWorld).invert(),matrix=new T.Matrix4();
 const by=new Map<T.Material,T.Mesh[]>(),oldGeometry=new Set<T.BufferGeometry>();
 root.traverse(node=>{
  if(!(node instanceof T.Mesh)||node instanceof T.InstancedMesh||Array.isArray(node.material)||!node.visible||!node.geometry.hasAttribute("position"))return;
  const list=by.get(node.material)??[];list.push(node);by.set(node.material,list);
 });
 function relative(m:T.Mesh){return matrix.multiplyMatrices(inverse,m.matrixWorld)}
 for(const [mat,nodes] of by){
  if(nodes.length<2)continue;
  const geometries=new Map<T.BufferGeometry,T.Mesh[]>();
  for(const m of nodes){const list=geometries.get(m.geometry)??[];list.push(m);geometries.set(m.geometry,list)}
  const remaining:T.Mesh[]=[];
  for(const [geo,list] of geometries){
   if(list.length<2){remaining.push(...list);continue}
   // Keep shared base geometry once on the GPU. Matrix contains the old
   // complete nested shoe/bezel transforms in the float group's coordinates.
   const batch=new T.InstancedMesh(geo,mat,list.length);
   batch.name="item-static-instances";batch.castShadow=list[0].castShadow;batch.receiveShadow=list[0].receiveShadow;
   list.forEach((m,i)=>batch.setMatrixAt(i,relative(m)));batch.instanceMatrix.setUsage(T.StaticDrawUsage);batch.instanceMatrix.needsUpdate=true;
   batch.computeBoundingBox();batch.computeBoundingSphere();root.add(batch);
   for(const m of list){oldGeometry.add(m.geometry);m.removeFromParent()}
  }
  if(remaining.length<2)continue;
  // Unlike instancing, heterogeneous same-material shapes need baked
  // matrices. Complete vertex attributes are retained; no decimation.
  const pieces=remaining.map(m=>{
   const g=indexedExact(m.geometry);g.applyMatrix4(relative(m));return g;
  });
  const g=mergeGeometries(pieces);
  pieces.forEach(q=>q.dispose());
  if(!g)continue; // Unexpected attribute layout: preserve the source nodes.
  const batch=new T.Mesh(g,mat);batch.name="item-static-merged";batch.castShadow=remaining[0].castShadow;batch.receiveShadow=remaining[0].receiveShadow;
  root.add(batch);for(const m of remaining){oldGeometry.add(m.geometry);m.removeFromParent()}
 }
 const live=new Set<T.BufferGeometry>(),empties:T.Group[]=[];
 root.traverse(node=>{
  if(node instanceof T.Mesh){live.add(node.geometry);
   // The pre-existing scales/ribs are also rigid. Prepare their bounds
   // during construction so the first gameplay render needn't do it.
   if(node instanceof T.InstancedMesh){node.instanceMatrix.setUsage(T.StaticDrawUsage);if(!node.boundingBox)node.computeBoundingBox();if(!node.boundingSphere)node.computeBoundingSphere()}
  }else if(node!==root&&node instanceof T.Group)empties.push(node)
 });
 for(const geo of oldGeometry)if(!live.has(geo))geo.dispose();
 for(const g of empties.reverse())if(!g.children.length)g.removeFromParent();
}
type ItemVisualNodes={model:T.Object3D;ring:T.Object3D};
const itemVisualNodes=new WeakMap<T.Group,ItemVisualNodes>();
/** Root belongs to the caller: place it at item.x, item.y??.72, item.z.
 *  Child-only animation leaves world placement/collision coherent. */
export function createItemVisual(kind:ItemKind,low=false):T.Group{
  const root=new T.Group(),float=new T.Group();root.name="item-"+kind;float.name="item-float";root.add(float);
  const ring=mesh(root,new T.TorusGeometry(.34,.020,low?4:6,low?18:30),
    new T.MeshBasicMaterial({color:itemDefs[kind].color,transparent:true,opacity:.78,depthWrite:false}),0,-.32,0);
  ring.name="item-ring";ring.rotation.x=Math.PI/2;ring.castShadow=false;ring.receiveShadow=false;
  if(kind==="honey")honey(float,low);else if(kind==="grip")grip(float,low);else if(kind==="balance")balance(float,low);else if(kind==="spring")spring(float,low);else compass(float,low);
  batchStaticItem(float);
  root.userData.kind=kind;itemVisualNodes.set(root,{model:float,ring});
  return root;
}
/** t is simulation/display seconds, provided by the caller; pausing t freezes motion. */
export function animateItemVisual(group:T.Group,t:number):void{
  if(!Number.isFinite(t))return;
  let nodes=itemVisualNodes.get(group);
  if(!nodes){const model=group.getObjectByName("item-float"),ring=group.getObjectByName("item-ring");if(!model||!ring)return;nodes={model,ring};itemVisualNodes.set(group,nodes)}
  const {model,ring}=nodes;
  model.position.y=Math.sin(t*2.6)*.065;model.rotation.y=t*.9;model.rotation.z=Math.sin(t*1.4)*.055;
  ring.scale.setScalar(1+Math.sin(t*2.6+.7)*.065);
}
