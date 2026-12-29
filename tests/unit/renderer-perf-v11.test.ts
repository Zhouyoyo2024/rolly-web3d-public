import {beforeAll,test,expect} from "vitest";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {indexedExact,spatialGroups,mergeRigidChildren} from "../../src/GeometryReuse";
import {world} from "../../src/World";
import {Game} from "../../src/Game";
import {chapters} from "../../src/Campaign";
import {rider} from "../../src/Art";
import {defaultCosmetics} from "../../src/AdventureProgress";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
const expanded=(g:T.BufferGeometry,k:string)=>{
 const a=g.getAttribute(k),n=g.index?.count??a.count,out:number[]=[];
 for(let i=0;i<n;i++){const v=g.index?.getX(i)??i;for(let c=0;c<a.itemSize;c++)out.push(a.array[v*a.itemSize+c])}return out
};
test("lossless vertex indexing preserves every original triangle attribute, groups and independent colors",()=>{
 const box=new RoundedBoxGeometry(1,1,1,2,.035),old=box.index?box.toNonIndexed():box.clone();
 const result=indexedExact(old);for(const k of Object.keys(old.attributes))expect(expanded(result,k)).toEqual(expanded(old,k));
 expect(result.groups).toEqual(old.groups);expect(result.index!.count).toBe(old.getAttribute("position").count);
 expect(result.getAttribute("position").count).toBeLessThan(old.getAttribute("position").count);
});
test("spatial batching never omits or transforms an instance and a real local light frustum submits fewer triangles",()=>{
 const geo=new T.BoxGeometry(2,2,2),rows=Array.from({length:120},(_,i)=>({m:new T.Matrix4().makeTranslation((i%4-2)*3,0,Math.floor(i/4)*3)}));
 const grouped=spatialGroups(rows,12,36);expect(grouped.flat()).toHaveLength(rows.length);expect(new Set(grouped.flat())).toEqual(new Set(rows));
 const light=new T.OrthographicCamera(-7,7,7,-7,.1,38);light.position.set(8,9,-6);light.lookAt(0,0,0);light.updateMatrixWorld(true);const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse));
 const build=(r:typeof rows)=>{const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial(),r.length);r.forEach(({m:x},i)=>m.setMatrixAt(i,x));m.computeBoundingSphere();m.updateMatrixWorld();return m};
 let submitted=0;const full=build(rows);expect(full.intersectsFrustum(frustum)).toBe(true);
 for(const group of grouped){const mesh=build(group);const hit=mesh.intersectsFrustum(frustum);if(hit)submitted+=group.length;for(const row of group)if(build([row]).intersectsFrustum(frustum))expect(hit).toBe(true)}
 expect(submitted).toBeLessThan(rows.length*.75);
});
test("rigid batching preserves expanded relative triangles and distinct materials",()=>{
 const root=new T.Group(),a=new T.Mesh(new T.BoxGeometry(1,2,3),new T.MeshStandardMaterial({color:0xf3ca99})),b=new T.Mesh(new T.BoxGeometry(1,1,2),new T.MeshStandardMaterial({color:0xf3ca99})),c=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color:0x315e51}));a.position.set(2,1,3);b.rotation.z=.25;b.position.set(-1,2,5);root.add(a,b,c);
 const before=[a,b].flatMap(m=>{m.updateMatrix();const g=m.geometry.clone();g.applyMatrix4(m.matrix);return expanded(g,"position")});mergeRigidChildren(root);expect(root.children).toHaveLength(2);
 const merged=root.children.find(o=>o instanceof T.Mesh&&o!==c) as T.Mesh;expect(expanded(merged.geometry,"position")).toEqual(before);
});
test("same-stage and later-stage scenery reuse identical static resources, detach inactive world and keep shared geometry alive",()=>{
 const old=globalThis.document;
 const mock={createElement(){return {width:1,height:1,getContext(){return {fillStyle:"",strokeStyle:"",lineWidth:0,textAlign:"",textBaseline:"",font:"",fillRect(){},strokeRect(){},fillText(){}}}}}};
 Object.defineProperty(globalThis,"document",{value:mock,configurable:true});
 try{const scene=new T.Scene(),w1=world(scene,chapters[0],true);const instances=(s:T.Scene)=>{const out:T.InstancedMesh[]=[];s.traverse(o=>{if(o instanceof T.InstancedMesh&&!o.matrixAutoUpdate)out.push(o)});return out};const first=instances(scene);expect(first.length).toBeGreaterThan(0);const stat=w1.visualStats();expect(stat.staticInstances).toBeGreaterThan(0);expect(first.reduce((n,m)=>n+m.count,0)).toBe(stat.staticInstances);
  w1.deactivate();expect(scene.children).toHaveLength(0);w1.activate();expect(instances(scene)[0]).toBe(first[0]);let disposed=0;first[0].geometry.addEventListener("dispose",()=>disposed++);
  w1.dispose();expect(disposed).toBe(0);const w2=world(scene,chapters[17],true),later=instances(scene);expect(later.some(m=>first.some(f=>f.geometry===m.geometry&&f.material===m.material))).toBe(true);expect(w2.visualStats().staticInstances).toBeGreaterThan(0);w2.dispose();expect(disposed).toBe(0)
 }finally{Object.defineProperty(globalThis,"document",{value:old,configurable:true})}
});
test("cached original cheese exactly matches between species and independent tint buffers remain isolated",()=>{
 const a=new T.Scene(),b=new T.Scene(),ra=rider(a,true,"mouse"),rb=rider(b,true,"rabbit");
 function wheel(scene:T.Scene){let m:T.Mesh|null=null;scene.traverse(o=>{if(o instanceof T.Mesh&&Array.isArray(o.material)&&o.geometry.getAttribute("color"))m=o});if(!m)throw Error("classic wheel missing");return m as T.Mesh}
 const ma=wheel(a),mb=wheel(b),base=expanded(ma.geometry,"color");expect(expanded(mb.geometry,"color")).toEqual(base);expect(expanded(ma.geometry,"position")).toEqual(expanded(mb.geometry,"position"));
 ra.applyCosmetics({...defaultCosmetics(),cheese:"ivory"});expect(expanded(ma.geometry,"color")).not.toEqual(base);expect(expanded(mb.geometry,"color")).toEqual(base);ra.applyCosmetics(defaultCosmetics());expect(expanded(ma.geometry,"color")).toEqual(base);expect(rb.cosmeticState().cheese).toBe("classic")
});
beforeAll(async()=>R.init());
const fixture=JSON.parse(readFileSync("tests/unit/fixtures/v10-physics-tapes.json","utf8")) as {name:string;chapter:string;tape:{t:number;keys:string[]}[];end:{x:number;z:number;tick:number;reason:string;events:unknown[];stamps:number;adventure:unknown;uses?:number}}[];
const counts:{name:string;oldQueries:number;newQueries:number}[]=[];
for(const row of fixture)test("bit-exact V10 full real keyboard tape: "+row.name,()=>{
 const L=chapters.find(l=>l.id===row.chapter)!;const g=new Game(L.boxes,0,0,L);let previous=new Set<string>(),nextIndex=0,queries=0;
 const perStep=[...g.surfaces.keys()].filter(c=>!c.isSensor()).length;
 for(let i=0;i<=row.end.tick+2&&g.mode==="PLAYING";i++){
  if(row.tape[nextIndex]?.t===i){const next=new Set(row.tape[nextIndex++].keys);for(const k of ["w","s","a","d"," ","e"])if(previous.has(k)!==next.has(k))g.edges.push([k,next.has(k)]);previous=next}g.step();queries+=g.supportQueries;
 }
 expect(g.mode).toBe("WON");expect(g.tick).toBe(row.end.tick);expect(g.pos.x).toBe(row.end.x);expect(g.pos.z).toBe(row.end.z);expect(g.events).toEqual(row.end.events);expect(g.collected.size).toBe(row.end.stamps);expect(g.adventure.view(g.tick)).toEqual(row.end.adventure);if(row.end.uses!==undefined)expect(g.itemUses).toBe(row.end.uses);
 expect(queries).toBeLessThan(perStep*g.tick);counts.push({name:row.name,oldQueries:perStep*g.tick,newQueries:queries});g.dispose();
});
test("record total actual narrow-phase candidate reduction",()=>{expect(counts).toHaveLength(fixture.length);const old=counts.reduce((s,r)=>s+r.oldQueries,0),next=counts.reduce((s,r)=>s+r.newQueries,0);expect(next).toBeLessThan(old*.4);mkdirSync("evidence/v11-physics",{recursive:true});writeFileSync("evidence/v11-physics/contact-queries.json",JSON.stringify({routes:counts,oldQueries:old,newQueries:next,reduction:1-next/old},null,2))});
