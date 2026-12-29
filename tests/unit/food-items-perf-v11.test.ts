// Ownership and resource invariants independent of timing. The separate
// V10/V11 CPU and rendered comparison script measures actual costs.
import * as T from "three";
import {expect,test} from "vitest";
import {createFoodRig,createFoodVisual,type FoodId} from "../../src/FoodRigs";
import {createItemVisual,animateItemVisual} from "../../src/ItemArt";
import {itemKinds} from "../../src/Items";
type Alternate=Exclude<FoodId,"classic">;
function meshes(root:T.Object3D){const a:T.Mesh[]=[];root.traverse(o=>{if(o instanceof T.Mesh)a.push(o)});return a}
const fakeWheel=()=>{const w=new T.Group(),original=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());w.add(original);return {w,original}};
test("multiple avatars share only immutable food resources; transforms/visibility/selection remain per rig",()=>{
 const {w:a,original:oa}=fakeWheel(),{w:b,original:ob}=fakeWheel(),ra=createFoodRig(a),rb=createFoodRig(b);
 ra.apply("donut");rb.apply("donut");
 const ga=a.getObjectByName("food-wheel-donut")!,gb=b.getObjectByName("food-wheel-donut")!;
 expect(ga).not.toBe(gb);expect(ga.parent).toBe(a);expect(gb.parent).toBe(b);
 const ma=meshes(ga),mb=meshes(gb);expect(ma.length).toBe(mb.length);
 for(let i=0;i<ma.length;i++){expect(ma[i]).not.toBe(mb[i]);expect(ma[i].geometry).toBe(mb[i].geometry);expect(ma[i].material).toBe(mb[i].material)}
 a.position.x=3;a.rotation.x=.9;b.position.y=2;b.rotation.x=-.7;a.updateMatrixWorld(true);b.updateMatrixWorld(true);
 expect(ga.getWorldPosition(new T.Vector3()).toArray()).toEqual([3,0,0]);expect(gb.getWorldPosition(new T.Vector3()).toArray()).toEqual([0,2,0]);
 const plane={point:{x:0,y:0,z:0},normal:{x:0,y:1,z:0}};
 expect(rb.support()!.min(plane)-ra.support()!.min(plane)).toBeCloseTo(2,2);
 ra.apply("classic");expect(ga.visible).toBe(false);expect(gb.visible).toBe(true);expect(oa.visible).toBe(true);expect(ob.visible).toBe(false);expect(rb.selected).toBe("donut");
 let disposedG=0,disposedM=0;
 const geometry=new Set(ma.map(q=>q.geometry)),materials=new Set(ma.flatMap(q=>Array.isArray(q.material)?q.material:[q.material]));
 geometry.forEach(g=>g.addEventListener("dispose",()=>disposedG++));materials.forEach(m=>m.addEventListener("dispose",()=>disposedM++));
 ra.dispose();expect(disposedG).toBe(0);expect(disposedM).toBe(0);expect(rb.support()!.count).toBeGreaterThan(0);
 rb.dispose();rb.dispose();expect(disposedG).toBe(geometry.size);expect(disposedM).toBe(materials.size);expect(ob.visible).toBe(true);
 const {w:c}=fakeWheel(),rc=createFoodRig(c);rc.apply("donut");
 const next=meshes(c.getObjectByName("food-wheel-donut")!);expect(geometry.has(next[0].geometry)).toBe(false);rc.dispose();
});
test("different quality and independently owned visual do not accidentally dispose/reuse template resource",()=>{
 const {w:a}=fakeWheel(),{w:b}=fakeWheel(),ra=createFoodRig(a,false),rb=createFoodRig(b,true);
 ra.apply("cookie");rb.apply("cookie");
 const ha=meshes(a.getObjectByName("food-wheel-cookie")!),lo=meshes(b.getObjectByName("food-wheel-cookie")!);
 expect(ha[0].geometry).not.toBe(lo[0].geometry);
 const direct=createFoodVisual("cookie",false),directMesh=meshes(direct);
 expect(directMesh[0].geometry).not.toBe(ha[0].geometry);
 let disposed=0;ha[0].geometry.addEventListener("dispose",()=>disposed++);
 directMesh.forEach(m=>m.geometry.dispose());expect(disposed).toBe(0);
 rb.dispose();expect(disposed).toBe(0);ra.dispose();expect(disposed).toBe(1);
});
test("cinnamon same material merged to four draws, all side detail still present",()=>{
 for(const low of [false,true]){
  const g=createFoodVisual("cinnamon",low),m=meshes(g);expect(m).toHaveLength(4);
  expect(m.map(q=>q.name)).toEqual(["cinnamon-baked-bread","cinnamon-deep-roll-swirl","cinnamon-caramel-edge","cinnamon-baked-tread-seam"]);
  for(const item of m.slice(1)){item.geometry.computeBoundingBox();expect(item.geometry.boundingBox!.min.x).toBeLessThan(0);expect(item.geometry.boundingBox!.max.x).toBeGreaterThan(0)}
 }
});
test("item static batches preserve floating child/ring animation, independent positions and standard disposal",()=>{
 const expected={honey:8,grip:5,balance:5,spring:4,compass:10};
 for(const low of [false,true])for(const kind of itemKinds){
  const o=createItemVisual(kind,low),other=createItemVisual(kind,low),all=meshes(o);
  expect(all.length,kind).toBeLessThanOrEqual(expected[kind]);
  expect(o.getObjectByName("item-ring")?.parent).toBe(o);
  expect(o.getObjectByName("item-float")?.parent).toBe(o);
  const pos=new T.Vector3(3,2,8);o.position.copy(pos);animateItemVisual(o,1.7);animateItemVisual(other,.25);
  expect(o.position.equals(pos)).toBe(true);expect(o.getObjectByName("item-float")?.rotation.y).toBeCloseTo(1.53);
  expect(other.getObjectByName("item-float")?.rotation.y).toBeCloseTo(.225);
  for(const m of all){expect(m.geometry.getAttribute("position").count).toBeGreaterThan(0);if(m instanceof T.InstancedMesh){expect(m.count).toBeGreaterThan(1);expect(m.boundingBox).not.toBeNull()}}
  // Instance matrices and merged geometry use the same standard ownership
  // path as World.dispose; no hidden full-resolution backup geometry.
  const gs=new Set(all.map(m=>m.geometry)),ms=new Set(all.flatMap(m=>Array.isArray(m.material)?m.material:[m.material]));
  expect([...gs].every(g=>g.getAttribute("position")?.count>0)).toBe(true);
  for(const m of all)if(m instanceof T.InstancedMesh)m.dispose();
  gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
  // Other simultaneously constructed item never shares owned geometry.
  const om=meshes(other);expect(om.some(m=>gs.has(m.geometry))).toBe(false);
  om.forEach(m=>{if(m instanceof T.InstancedMesh)m.dispose()});
  new Set(om.map(m=>m.geometry)).forEach(g=>g.dispose());new Set(om.flatMap(m=>Array.isArray(m.material)?m.material:[m.material])).forEach(m=>m.dispose());
 }
});
