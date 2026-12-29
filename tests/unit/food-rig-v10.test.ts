import * as T from "three";
import {expect,test} from "vitest";
import {createFoodRig,createFoodVisual,foodIds,FOOD_RADIUS,FOOD_HALF_WIDTH,type FoodId} from "../../src/FoodRigs";
import {supportProbe} from "../../src/Contact";

const choices=foodIds.filter((id):id is Exclude<FoodId,"classic">=>id!=="classic");
const circle=Array.from({length:32},(_,i)=>i/32*Math.PI*2);
const px=(x:number,r:number,a:number)=>new T.Vector3(x,r*Math.cos(a),r*Math.sin(a));
function dispose(group:T.Group){const gs=new Set<T.BufferGeometry>(),ms=new Set<T.Material>();
 group.traverse(o=>{if(o instanceof T.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m)}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
}
function measure(group:T.Group){
 group.updateMatrixWorld(true);let axial=0,radial=0,vertices=0,triangles=0,meshCount=0;
 const v=new T.Vector3();
 group.traverse(o=>{if(!(o instanceof T.Mesh))return;meshCount++;const g=o.geometry,p=g.getAttribute("position");
 vertices+=p.count;triangles+=(g.index?.count??p.count)/3;
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
  expect(Number.isFinite(v.x+v.y+v.z)).toBe(true);axial=Math.max(axial,Math.abs(v.x));radial=Math.max(radial,Math.hypot(v.y,v.z))}
 });
 return {axial,radial,vertices,triangles,meshCount};
}
function radial(group:T.Group,x:number,a:number){
 const ray=new T.Raycaster(px(x,1.15,a),px(0,1,a).negate());const hit=ray.intersectObject(group,true)[0];
 expect(hit,"missing physical tread geometry at "+x+" / "+a).toBeTruthy();return Math.hypot(hit.point.y,hit.point.z);
}
function face(group:T.Group,side:number,r:number,a:number){
 const ray=new T.Raycaster(px(side*.6,r,a),new T.Vector3(-side,0,0));const hit=ray.intersectObject(group,true)[0];
 expect(hit,"missing actual side face at "+side+" / "+r+" / "+a).toBeTruthy();return side*hit.point.x;
}
for(const id of choices)test(id+" distinct true high/low mesh, tread and gripping-face contact",()=>{
 const quality=[];
 for(const low of [false,true]){
  const group=createFoodVisual(id,low),m=measure(group);
  expect(m.radial).toBeGreaterThanOrEqual(FOOD_RADIUS-.006);
  expect(m.radial).toBeLessThanOrEqual(FOOD_RADIUS+.006);
  expect(m.axial).toBeGreaterThanOrEqual(FOOD_HALF_WIDTH-.006);
  expect(m.axial).toBeLessThanOrEqual(FOOD_HALF_WIDTH+.0065);
  expect(m.meshCount).toBeLessThanOrEqual(10);
  expect(m.vertices).toBeLessThan(42000);
  const allRadius:number[]=[],allFace:number[]=[];
  for(const a of circle){
   for(const x of [-.151,-.12,0,.12,.151])allRadius.push(radial(group,x,a));
   for(const x of [-1,1])for(const r of [.685,.694])allFace.push(face(group,x,r,a));
  }
  expect(Math.min(...allRadius)).toBeGreaterThanOrEqual(.715);
  expect(Math.max(...allRadius)).toBeLessThanOrEqual(.730);
  expect(Math.min(...allFace)).toBeGreaterThanOrEqual(.249);
  expect(Math.max(...allFace)).toBeLessThanOrEqual(.270);
  // Donut actual pass-through aperture; all other foods are physically solid.
  const bore=new T.Raycaster(new T.Vector3(-1,.001,.001),new T.Vector3(1,0,0)).intersectObject(group,true);
  expect(bore.length===0).toBe(id==="donut");
  const probe=supportProbe(group);
  expect(probe.count).toBeGreaterThan(100);
  const plane={point:{x:0,y:0,z:0},normal:{x:0,y:1,z:0}};
  let worstGround=0,worstFlat=0;
  for(const a of [0,.19,.73,1.4,2.37,3.11,4.82,5.86]){
   group.position.y=FOOD_RADIUS;group.rotation.set(a,0,0);group.updateMatrixWorld(true);
   worstGround=Math.max(worstGround,Math.abs(probe.min(plane)));
  }
  for(const s of [-1,1]){
   group.position.y=FOOD_HALF_WIDTH;group.rotation.set(0,0,s*Math.PI/2);group.updateMatrixWorld(true);
   worstFlat=Math.max(worstFlat,Math.abs(probe.min(plane)));
  }
  expect(worstGround).toBeLessThan(.009);expect(worstFlat).toBeLessThan(.009);
  quality.push({low,...m,minStep:Math.min(...allRadius),maxStep:Math.max(...allRadius),
    minGrip:Math.min(...allFace),maxGrip:Math.max(...allFace),worstGround,worstFlat,probeVertices:probe.count});
  dispose(group);
 }
 console.log("FOOD ACTUAL GEOMETRY",id,JSON.stringify(quality));
 expect(quality[1].vertices).toBeLessThan(quality[0].vertices);
 expect(quality[1].triangles).toBeLessThan(quality[0].triangles);
});
test("food ring inherits the existing wheel phase and does not accumulate children or mutate classic resources",()=>{
 const parent=new T.Group(),wheel=new T.Group();parent.add(wheel);
 const classic=new T.Mesh(new T.CylinderGeometry(.724,.724,.524),new T.MeshStandardMaterial()),hidden=new T.Group();
 classic.rotation.z=Math.PI/2;hidden.visible=false;wheel.add(classic,hidden);
 const rig=createFoodRig(wheel,false);
 expect(rig.selected).toBe("classic");expect(rig.support()).toBeNull();
 const seen=new Map<FoodId,T.Object3D>(),geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>();
 let disposedGeo=0,disposedMat=0,classicDisposal=0;
 classic.geometry.addEventListener("dispose",()=>classicDisposal++);
 for(const id of choices){
  expect(rig.apply(id)).toBe(true);expect(rig.selected).toBe(id);expect(classic.visible).toBe(false);
  const food=wheel.children.find(o=>o.name==="food-wheel-"+id)!;seen.set(id,food);expect(food.visible).toBe(true);
  expect(rig.support()?.count).toBeGreaterThan(0);
  food.traverse(o=>{if(o instanceof T.Mesh){if(!geos.has(o.geometry)){geos.add(o.geometry);o.geometry.addEventListener("dispose",()=>disposedGeo++)}
   for(const m of Array.isArray(o.material)?o.material:[o.material])if(!mats.has(m)){mats.add(m);m.addEventListener("dispose",()=>disposedMat++)}}});
  for(const roll of [0,.75,2.3,-1.8]){
   wheel.rotation.x=roll;parent.updateMatrixWorld(true);
   const expected=wheel.getWorldQuaternion(new T.Quaternion()),actual=food.getWorldQuaternion(new T.Quaternion());
   expect(Math.abs(expected.dot(actual))).toBeCloseTo(1,7);
   expect(food.position.length()).toBe(0);
  }
 }
 expect(wheel.children.length).toBe(2+choices.length);
 for(const id of [...choices].reverse()){
  expect(rig.apply(id)).toBe(true);expect(wheel.children.find(o=>o.name==="food-wheel-"+id)).toBe(seen.get(id));
  expect(wheel.children.filter(o=>o.name.startsWith("food-wheel-")&&o.visible)).toHaveLength(1);
 }
 expect(rig.apply("invalid" as FoodId)).toBe(false);expect(rig.selected).toBe("donut");
 expect(rig.apply("classic")).toBe(true);expect(classic.visible).toBe(true);expect(hidden.visible).toBe(false);
 expect(wheel.children.filter(o=>o.name.startsWith("food-wheel-")&&o.visible)).toHaveLength(0);
 expect(rig.support()).toBeNull();
 rig.dispose();rig.dispose();expect(wheel.children).toEqual([classic,hidden]);expect(disposedGeo).toBe(geos.size);expect(disposedMat).toBe(mats.size);expect(classicDisposal).toBe(0);
 expect(rig.apply("donut")).toBe(false);
 classic.geometry.dispose();(classic.material as T.Material).dispose();
});
