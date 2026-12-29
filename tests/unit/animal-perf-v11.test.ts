import {test,expect} from 'vitest';
import * as T from 'three';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createWardrobeRig} from '../../src/WardrobeArt';
import {createCosmeticRig} from '../../src/Cosmetics';
import {animalTailRingLift,createAnimalTail,speciesIds} from '../../src/AnimalArt';
import {cosmeticOptions,defaultCosmetics} from '../../src/AdventureProgress';

type Cost={bytes:number;vertices:number;triangles:number;meshes:number;hash:string};
function stats(g:T.Object3D):Cost{
 const h=createHash('sha256');let bytes=0,vertices=0,triangles=0,meshes=0;
 g.updateMatrixWorld(true);
 g.traverse(o=>{if(!(o instanceof T.Mesh))return;meshes++;const geo=o.geometry,flat=geo.index?geo.toNonIndexed():geo.clone();flat.applyMatrix4(o.matrixWorld);
  vertices+=geo.getAttribute('position').count;triangles+=flat.getAttribute('position').count/3;
  for(const k of Object.keys(geo.attributes)){const a=geo.attributes[k].array;bytes+=a.byteLength;}bytes+=geo.index?.array.byteLength??0;
  for(const k of Object.keys(flat.attributes).sort()){const arr=flat.attributes[k].array;h.update(k).update(Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength));}
  if(!Array.isArray(o.material)&&'color'in o.material)h.update(JSON.stringify((o.material as T.MeshStandardMaterial).color.toArray()));
  flat.dispose();
 });return {bytes,vertices,triangles,meshes,hash:h.digest('hex')};
}
const countNodes=(root:T.Object3D)=>{let n=0;root.traverse(()=>n++);return n};
const countVisible=(root:T.Object3D)=>{let n=0;root.traverseVisible(()=>n++);return n};
function wardrobeFixture(){
 const root=new T.Group(),body=new T.Group(),cap=new T.Group(),bag=new T.Group(),scarf=new T.Mesh(new T.BoxGeometry(.12,.05,.2));
 root.add(body,cap);body.add(scarf,bag);const oldCap=new T.Mesh(new T.SphereGeometry(.12)),oldBag=new T.Mesh(new T.BoxGeometry(.18,.1,.1));cap.add(oldCap);bag.add(oldBag);
 return {root,body,cap,bag,scarf,oldCap,oldBag};
}
function tailRef(v:Float32Array,ring:number,m:T.Matrix4,b:T.Vector3,n:T.Vector3,stride:number){
 let gap=Infinity;const p=new T.Vector3();for(let j=0;j<stride;j++){const i=(ring*stride+j)*3;p.set(v[i],v[i+1],v[i+2]).applyMatrix4(m).sub(b);gap=Math.min(gap,p.dot(n));}return .010-gap;
}
const median=(a:number[])=>{const s=a.slice().sort((x,y)=>x-y);return s[Math.floor(s.length/2)]};
function measure(task:()=>number,rounds=5){let checksum=0;task();const ms:number[]=[];for(let i=0;i<rounds;i++){const t=performance.now();checksum=task();ms.push(performance.now()-t)}return {medianMs:median(ms),samplesMs:ms,checksum};}
test('V11 accessory mesh triangles and exact attributes, attachment and color cost capture',()=>{
 const capture=process.env.ROLLY_C_PERF_CAPTURE,hoods:Record<string,Cost>={},nodeCost:Record<string,{active:number;attached:number;restored:number;classic:number}>={};
 for(const id of speciesIds)for(const low of [false,true]){
   const f=wardrobeFixture(),rig=createWardrobeRig(f,low,id),base=defaultCosmetics(),classic=countNodes(f.root);
   const selection={...base},cachedObjects=new Map<string,T.Object3D>();
   for(const key of ['scarf','hat','bag'] as const)for(const op of cosmeticOptions[key].slice(3)){
      selection[key]=op.id;expect(rig.apply(selection)).toBe(true);
      const g=f.root.getObjectByName('wardrobe-'+op.id)!;expect(g.visible).toBe(true);
      hoods[id+':'+low+':'+op.id]=stats(g);expect(hoods[id+':'+low+':'+op.id].triangles).toBeGreaterThan(20);cachedObjects.set(op.id,g);
   }
   const active=countVisible(f.root),attached=countNodes(f.root);
   rig.apply(base);expect(f.scarf.visible&&f.oldCap.visible&&f.oldBag.visible).toBe(true);
   const restored=countNodes(f.root);nodeCost[id+':'+low]={active,attached,restored,classic};
   expect(attached).toBeLessThanOrEqual(active+3);expect(restored).toBe(classic);
   for(const g of cachedObjects.values()){expect(g.parent).toBeNull();expect(g.visible).toBe(false);}
   // Every cached variant can return without rebuilding or changing its source geometry.
   expect(rig.apply({...base,hat:'party'})).toBe(true);const party=f.root.getObjectByName('wardrobe-party')!;
   const asBefore=stats(party);expect(asBefore).toEqual(hoods[id+':'+low+':party']);expect(party).toBe(cachedObjects.get('party'));
 }
 // Captured from exact V10 source before optimization; compare every rendered
 // triangle corner plus transformed normals, UVs and material, not just counts.
 const golden=JSON.parse(readFileSync(new URL('./fixtures/wardrobe-v10-golden.json',import.meta.url),'utf8'));
 expect(Object.keys(hoods).sort()).toEqual(Object.keys(golden).sort());
 for(const [id,metrics] of Object.entries(hoods))expect({hash:metrics.hash,triangles:metrics.triangles,meshes:metrics.meshes}).toEqual(golden[id]);
 expect(Object.values(hoods).reduce((n,r)=>n+r.bytes,0)).toBeLessThan(6600000);
 const d=defaultCosmetics(),colors=new Float32Array(32768*3);for(let i=0;i<colors.length;i++)colors[i]=(i%1021)/1020;
 const cap=new T.Group(),bag=new T.Group(),body=new T.Group(),wheel=new T.Group(),scarf=new T.Group(),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(colors.length),3));g.setAttribute('color',new T.BufferAttribute(colors,3));
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:0xffffff,vertexColors:true}));wheel.add(mesh);const cr=createCosmeticRig({cap,bag,body,wheel,scarf});const source=Array.from(colors);
 const actualColors:Record<string,string>={};
 for(const id of ['aged','ivory','classic']){cr.apply({...d,cheese:id});
   const data=mesh.geometry.getAttribute('color').array;
   const opt=new T.Color(cosmeticOptions.cheese.find(o=>o.id===id)!.color);
   for(let i=0;i<source.length;i+=3){
    const rgb=new T.Color(source[i],source[i+1],source[i+2]);let expected: T.Color;
    if(id==='classic')expected=rgb;
    else if(id==='ivory')expected=opt.clone().multiplyScalar(Math.min(1,(.2126*rgb.r+.7152*rgb.g+.0722*rgb.b)*1.10+.12));
    else expected=rgb.multiply(opt).lerp(opt,.13);
    expect(data[i]).toBe(Math.fround(expected.r));expect(data[i+1]).toBe(Math.fround(expected.g));expect(data[i+2]).toBe(Math.fround(expected.b));
   }
   actualColors[id]=createHash('sha256').update(Buffer.from(data.buffer,data.byteOffset,data.byteLength)).digest('hex');
 }
 cr.dispose();expect(mesh.geometry).toBe(g);expect(Array.from(g.getAttribute('color').array)).toEqual(source);
 // Visual/performance captures only opt-in; deterministic correctness is covered in normal suite.
 if(capture){
   const fixture=()=>{const m=new T.Mesh(g,new T.MeshStandardMaterial({color:0xffffff,vertexColors:true}));wheel.clear();wheel.add(m);const rig=createCosmeticRig({cap,bag,body,wheel,scarf});return {m,rig}};
   const v=fixture(),colorTiming=measure(()=>{let s=0;for(let i=0;i<12;i++){for(const id of ['aged','ivory','classic'])v.rig.apply({...d,cheese:id});s+=v.m.geometry.getAttribute('color').getX(42)}return s});
   v.rig.dispose();
   writeFileSync(capture,JSON.stringify({hoods,nodeCost,actualColors,colorTiming},null,2));
 }
},45000);
test('V11 actual tail rings preserve minimum signed projections and non-affine fallback',()=>{
 const frames=Array.from({length:60},(_,i)=>{
   const v=new T.Vector3(Math.sin(i*.19),Math.cos(i*.31),Math.sin(i*.47)),q=new T.Quaternion().setFromEuler(new T.Euler(i*.07,i*.12,i*.21)),s=new T.Vector3(.71+i*.003,.59+i*.005,1.05),m=new T.Matrix4().compose(v,q,s);
   const b=new T.Vector3(i*.01,.3,-.03),n=new T.Vector3(Math.sin(i*.02),1,Math.cos(i*.03)*.2).normalize();
   return {m,b,n};
 });
 const tails=speciesIds.slice(1).flatMap(id=>[false,true].map(low=>{const t=createAnimalTail(id,low)!;return {v:t.geometry.getAttribute('position').array as Float32Array,stride:t.ringStride};}));
 let maxError=0;for(const {v,stride} of tails)for(const {m,b,n}of frames)for(let ring=0;ring<17;ring++){
   const a=animalTailRingLift(v,ring,m,b,n,stride),expected=tailRef(v,ring,m,b,n,stride);maxError=Math.max(maxError,Math.abs(a-expected));
   expect(a).toBeCloseTo(expected,12);
 }
 const p=new T.Matrix4().makePerspective(-1,1,1,-1,.1,10),v=new Float32Array([.1,.2,-.4,.3,.2,-.5,.2,-.4,-.3]),base=new T.Vector3(.4,.2,-.5),n=new T.Vector3(.1,.9,.2);
 expect(animalTailRingLift(v,0,p,base,n,3)).toBeCloseTo(tailRef(v,0,p,base,n,3),12);
 if(process.env.ROLLY_C_TAIL_CAPTURE){
   const run=(fn:typeof tailRef)=>measure(()=>{let s=0;for(let k=0;k<12;k++)for(const {v,stride} of tails)for(const {m,b,n} of frames)for(let ring=0;ring<17;ring++)s+=fn(v,ring,m,b,n,stride);return s});
   const old=run(tailRef),actual=run(animalTailRingLift);expect(actual.checksum).toBeCloseTo(old.checksum,7);
   writeFileSync(process.env.ROLLY_C_TAIL_CAPTURE,JSON.stringify({maxError,old,actual},null,2));
 }
});
