import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {RaceRun,adventureKey,blankAdventure,readAdventure,saveAdventure,interpolateGhost,achievements,cosmeticAllowed,selectCosmetic,defaultCosmetics,type AdventureData,type GhostFrame,type GhostTrack} from '../../src/AdventureProgress';
import {GhostRider} from '../../src/Ghost';
import {createCosmeticRig} from '../../src/Cosmetics';
import {storageKey} from '../../src/Campaign';
const f=(tick:number,x=0,z=tick/60,y=.72,yaw=0):GhostFrame=>({tick,x,y,z,yaw,roll:z/.72,lean:0,face:0});
const ids=['bakery','conveyor','waterfall'];const rares={'conveyor':{id:'conveyor-gold'},'waterfall':{id:'waterfall-gold'}};
class MemoryStorage {values=new Map<string,string>();getItem(key:string){return this.values.get(key)??null}setItem(key:string,val:string){this.values.set(key,val)}}
function play(data:AdventureData,id='conveyor',end=180,used=0,found=true,normal=3,retried=false){
 const rare=rares[id as keyof typeof rares],run=new RaceRun(data,id,rare);
 for(let n=0;n<=end;n++){
   if(retried&&n===120)run.retry(f(n),true);
   run.observe(f(n),{checkpoint:n>=89,normalStamps:n>=end?normal:1,itemUses:n>=120?used:0,retries:retried&&n>=120?1:0,won:n===end,rareIds:found&&rare&&n>=66?[rare.id]:[]});
 }
 return {run,result:run.finish(f(end),normal,true)};
}
describe('V9 sidecar persistence and unlock correctness',()=>{
 it('leaves valid V8 progress intact and does not invent ghosts, tasks or cosmetics',()=>{
  const s=new MemoryStorage(),legacy=JSON.stringify({version:2,best:[17,22],stars:[3,2]});s.setItem(storageKey,legacy);
  const d=readAdventure(s,ids,['bakery','conveyor'],rares);expect(Object.keys(d.levels)).toEqual([]);expect(d.cosmetics).toEqual(defaultCosmetics());expect(saveAdventure(s,d)).toBe(true);expect(s.getItem(storageKey)).toBe(legacy);
 });
 it('rejects malformed storage, read/write denied and wrong schema without touching V8',()=>{
  const s=new MemoryStorage();for(const v of ['{oops','{"version":2,"levels":{}}','{"version":1,"levels":[]}']){s.setItem(adventureKey,v);expect(readAdventure(s,ids,ids,rares).levels).toEqual({});}
  expect(readAdventure({getItem(){throw Error('blocked')}},ids,ids,rares).levels).toEqual({});expect(saveAdventure({setItem(){throw Error('quota')}},blankAdventure())).toBe(false);
 });
 it('adopts only completed known chapters and only configured rare ids; revalidates cosmetic choices',()=>{
  const s=new MemoryStorage();s.setItem(adventureKey,JSON.stringify({version:1,showGhost:false,levels:{bakery:{rareId:'conveyor-gold',mission:true,cleanBest:160},conveyor:{rareId:'conveyor-gold',mission:true,noItemBest:300},waterfall:{rareId:'waterfall-gold',mission:true,cleanBest:300},intruder:{rareId:'bad',mission:true,cleanBest:1}},cosmetics:{scarf:'forest',hat:'festival',bag:'workshop',cheese:'aged'}}));
  const d=readAdventure(s,ids,['bakery','conveyor'],rares);expect(Object.keys(d.levels).sort()).toEqual(['bakery','conveyor']);expect(d.levels.bakery.rareId).toBeUndefined();expect(d.levels.conveyor.mission).toBe(true);expect(d.cosmetics).toEqual({...defaultCosmetics(),scarf:'forest',hat:'classic',bag:'workshop',cheese:'classic'});expect(d.showGhost).toBe(false);
 });
 it('does not reward a mismatched rare identifier or claimed mission from invalid data',()=>{
  const s=new MemoryStorage();s.setItem(adventureKey,JSON.stringify({version:1,levels:{conveyor:{rareId:'waterfall-gold',mission:true,cleanBest:100,noItemBest:0}},cosmetics:{scarf:'forest'}}));const d=readAdventure(s,ids,ids,rares);expect(d.levels.conveyor).toEqual({cleanBest:100});expect(d.cosmetics.scarf).toBe('classic');
 });
 it('persists and restores a real complete trace with its checkpoint time',()=>{
  const d=blankAdventure();play(d);d.showGhost=false;expect(selectCosmetic(d,'scarf','forest')).toBe(true);const s=new MemoryStorage();expect(saveAdventure(s,d)).toBe(true);const reread=readAdventure(s,ids,['conveyor'],rares);expect(reread).toEqual(d);expect(reread.levels.conveyor.ghost?.checkpointTick).toBe(89);
 });

 it('records item-assisted ghost provenance, preserves independent no-item score and safely reads older unstated metadata',()=>{
  const d=blankAdventure();play(d,'conveyor',180,0,false);play(d,'conveyor',150,2,false);const s=new MemoryStorage();saveAdventure(s,d);
  expect(readAdventure(s,ids,ids,rares).levels.conveyor.ghost?.itemUses).toBe(2);
  expect(readAdventure(s,ids,ids,rares).levels.conveyor.noItemBest).toBe(180);
  const raw=JSON.parse(s.getItem(adventureKey)!);delete raw.levels.conveyor.ghost.itemUses;s.setItem(adventureKey,JSON.stringify(raw));expect(readAdventure(s,ids,ids,rares).levels.conveyor.ghost?.itemUses).toBeNull();
  raw.levels.conveyor.ghost.itemUses=-1;s.setItem(adventureKey,JSON.stringify(raw));expect(readAdventure(s,ids,ids,rares).levels.conveyor.ghost).toBeUndefined();
 });
 it('rejects shadow traces that truncate, duplicate ticks, alias a different best, or contain wrong frame shape',()=>{
  const d=blankAdventure();play(d);const track=d.levels.conveyor.ghost!;const s=new MemoryStorage();for(const mutated of [{...track,duration:track.duration+1},{...track,frames:track.frames.slice(0,-1)},{...track,frames:[track.frames[0],track.frames[0],...track.frames.slice(1)]},{...track,frames:[...track.frames.slice(0,-1),['nan',0,0,0,0,0,0,0]]},{...track,checkpointTick:0}]){
    s.setItem(adventureKey,JSON.stringify({version:1,levels:{conveyor:{cleanBest:track.duration,ghost:mutated}}}));const r=readAdventure(s,ids,ids,rares);expect(r.levels.conveyor.cleanBest).toBe(track.duration);expect(r.levels.conveyor.ghost).toBeUndefined();
  }
 });
});
describe('actual play event-driven run records',()=>{
 it('requires a genuine won sample and the actual checkpoint before recording',()=>{
  const d=blankAdventure(),r=new RaceRun(d,'conveyor',rares.conveyor);
  r.observe(f(0),{checkpoint:false,normalStamps:0,itemUses:0});r.observe(f(90),{checkpoint:true,normalStamps:3,itemUses:0,rareIds:['conveyor-gold']});expect(r.finish(f(90),3,true).completed).toBe(false);expect(Object.keys(d.levels)).toHaveLength(0);
  r.observe(f(120),{checkpoint:true,normalStamps:3,itemUses:0,won:true,rareIds:['conveyor-gold']});expect(r.finish(f(120),3,false).completed).toBe(false);expect(r.finish(f(120),3,true).completed).toBe(true);
 });
 it('awards only actual game rare IDs, not position guesses or foreign rare IDs',()=>{
  const d=blankAdventure(),r=new RaceRun(d,'conveyor',rares.conveyor);r.observe(f(1,0,16),{checkpoint:false,normalStamps:0,itemUses:0,rareIds:[]});expect(r.collectedRare).toBe(false);
  r.observe(f(2,0,16),{checkpoint:false,normalStamps:0,itemUses:0,rareIds:['waterfall-gold']});expect(r.collectedRare).toBe(false);
  r.observe(f(3),{checkpoint:false,normalStamps:0,itemUses:0,rareIds:['conveyor-gold']});expect(r.collectedRare).toBe(true);
 });
 it('records zero-retry shadow, no-item best, real segment time and secret task on clean win',()=>{
  const d=blankAdventure(),{result}=play(d);expect(result).toMatchObject({completed:true,duration:180,checkpointTick:89,finishSplit:91,clean:true,noItem:true,rare:true,mission:true,newGhost:true,newNoItem:true});
  expect(d.levels.conveyor.ghost?.frames.at(-1)?.[0]).toBe(180);expect(achievements(d)).toEqual({rare:1,secret:0,mission:1,clean:1,noItem:1});expect(result.unlocked.sort()).toEqual(['森林绿围巾','工坊赭金包','山径探险马甲','红莓画家贝雷帽','森林小松鼠','莓果糖霜甜甜圈'].sort());
 });
 it('does not award secret task if any normal stamp was missed',()=>{
  const d=blankAdventure();const {result}=play(d,'waterfall',180,0,true,2);expect(result.rare).toBe(true);expect(result.mission).toBe(false);expect(d.levels.waterfall.mission).toBeUndefined();
 });
 it('separates item-assisted clean record from honest no-item result, never overwrites faster records',()=>{
  const d=blankAdventure();play(d,'conveyor',180,0,false);play(d,'conveyor',150,1,false);expect(d.levels.conveyor.cleanBest).toBe(150);expect(d.levels.conveyor.noItemBest).toBe(180);expect(d.levels.conveyor.ghost?.duration).toBe(150);expect(d.levels.conveyor.ghost?.itemUses).toBe(1);
  play(d,'conveyor',240,0);expect(d.levels.conveyor.cleanBest).toBe(150);expect(d.levels.conveyor.ghost?.duration).toBe(150);expect(d.levels.conveyor.ghost?.itemUses).toBe(1);expect(d.levels.conveyor.noItemBest).toBe(180);
 });
 it('retries invalidate zero-mistake ghost and retain cumulative successful item use despite checkpoint rollback',()=>{
  const d=blankAdventure();const {result}=play(d,'conveyor',180,2,true,3,true);expect(result.clean).toBe(false);expect(result.noItem).toBe(false);expect(d.levels.conveyor.ghost).toBeUndefined();expect(d.levels.conveyor.noItemBest).toBeUndefined();expect(d.levels.conveyor.rareId).toBe('conveyor-gold');
 });
 it('checkpoint retry discards downstream rare but retains one captured before save, with no time reset',()=>{
  const r=new RaceRun(blankAdventure(),'conveyor',rares.conveyor);r.observe(f(10),{checkpoint:true,normalStamps:1,itemUses:1,rareIds:[]});r.observe(f(20),{checkpoint:true,normalStamps:2,itemUses:2,rareIds:['conveyor-gold']});r.retry(f(20),true);expect(r.collectedRare).toBe(false);expect(r.splits.checkpointTick).toBe(10);expect(r.splits.elapsedTicks).toBe(20);expect(r.itemUses).toBe(2);
  const s=new RaceRun(blankAdventure(),'conveyor',rares.conveyor);s.observe(f(5),{checkpoint:false,normalStamps:0,itemUses:0,rareIds:['conveyor-gold']});s.observe(f(10),{checkpoint:true,normalStamps:1,itemUses:0,rareIds:['conveyor-gold']});s.retry(f(20),true);expect(s.collectedRare).toBe(true);
  s.retry(f(20),false);expect(s.collectedRare).toBe(false);expect(s.splits.checkpointTick).toBeNull();
 });
 it('does not duplicate awards or mutate completed runs',()=>{
  const d=blankAdventure();const {run,result}=play(d);const saved=JSON.stringify(d);run.observe(f(300),{checkpoint:true,normalStamps:3,itemUses:1,rareIds:[]});run.retry(f(300),false);expect(run.finish(f(300),3,true)).toBe(result);expect(JSON.stringify(d)).toBe(saved);
 });
 it('does not allow unstated rare task progress from a locked cosmetic select',()=>{
  const d=blankAdventure();expect(cosmeticAllowed(d,'cheese','aged')).toBe(false);expect(selectCosmetic(d,'cheese','aged')).toBe(false);expect(d.cosmetics.cheese).toBe('classic');play(d);expect(selectCosmetic(d,'bag','workshop')).toBe(true);
 });
 it('compacts long recorded paths, retains exact first/final ticks and validates the compact trace on reload',()=>{
  const d=blankAdventure();const {result}=play(d,'conveyor',21000,0,false);expect(result.newGhost).toBe(true);const ghost=d.levels.conveyor.ghost!;expect(ghost.frames.length).toBeLessThanOrEqual(961);expect(ghost.frames[0][0]).toBe(0);expect(ghost.frames.at(-1)?.[0]).toBe(21000);const s=new MemoryStorage();saveAdventure(s,d);expect(readAdventure(s,ids,ids,rares)).toEqual(d);
 });
});
describe('render-only racing ghost and actual cosmetics',()=>{
 const track:GhostTrack={duration:60,checkpointTick:30,itemUses:0,frames:[[0,0,.72,0,3.12,0,-1,0],[60,1,.72,4,-3.12,4,1,12]]};
 it('samples the real stored route, uses shortest yaw interpolation, and hides beyond the finish',()=>{
  const at=interpolateGhost(track,30)!;expect(at.z).toBeCloseTo(2);expect(at.x).toBeCloseTo(.5);expect(Math.abs(at.yaw)).toBeCloseTo(Math.PI,2);expect(interpolateGhost(track,60)?.z).toBe(4);expect(interpolateGhost(track,61)).toBeNull();expect(interpolateGhost(null,0)).toBeNull();
 });
 it('creates a lightweight visual scene object, no physics world/collision, hides overlapping and disposes',()=>{
  const scene=new T.Scene(),ghost=new GhostRider(scene);ghost.setTrack(track);expect(ghost.update(30,{x:10,y:0,z:0})).toBe(true);expect(ghost.node.userData.renderOnly).toBe(true);expect(ghost.node.position.z).toBeCloseTo(2);let meshes=0;ghost.node.traverse(o=>{if(o instanceof T.Mesh){meshes++;expect(o.castShadow).toBe(false);expect(o.material.transparent).toBe(true);expect(o.material.depthWrite).toBe(false)}});expect(meshes).toBeGreaterThan(8);expect(ghost.update(30,{x:.5,y:.72,z:2})).toBe(false);expect(ghost.update(61)).toBe(false);ghost.dispose();expect(scene.children).toHaveLength(0);
 });
 it('updates actual scarf, hat, bag and cheese materials while preserving shared materials and geometry dimensions',()=>{
  const body=new T.Group(),cap=new T.Group(),bag=new T.Group(),wheel=new T.Group();const geo=new T.BoxGeometry(1,1,1),shared=new T.MeshLambertMaterial({color:0xb44434});
  const scarf=new T.Mesh(geo,shared),other=new T.Mesh(geo,shared);body.add(scarf);const hm=new T.Mesh(geo,new T.MeshLambertMaterial({color:0x287771}));cap.add(hm);const bm=new T.Mesh(geo,new T.MeshLambertMaterial({color:0x775044}));bag.add(bm);const wm=new T.Mesh(geo,[new T.MeshLambertMaterial({color:0xffffff}),new T.MeshLambertMaterial({color:0xffdf9c})]);wheel.add(wm);
  const initialDims=new T.Box3().setFromObject(wheel).getSize(new T.Vector3());const rig=createCosmeticRig({body,cap,bag,wheel,scarf});rig.apply({...defaultCosmetics(),scarf:'forest',hat:'starlight',bag:'workshop',cheese:'aged'});
  expect(scarf.material.color.getHex()).toBe(0x43886a);expect(other.material.color.getHex()).toBe(0xb44434);expect(hm.material.color.getHex()).toBe(0x446aaf);expect(bm.material.color.getHex()).toBe(0xb18a46);expect(wm.material[0].color.getHex()).not.toBe(0xffffff);expect(new T.Box3().setFromObject(wheel).getSize(new T.Vector3())).toEqual(initialDims);
  rig.apply(defaultCosmetics());expect(scarf.material.color.getHex()).toBe(0xb44434);expect(hm.material.color.getHex()).toBe(0x287771);expect(wm.material[0].color.getHex()).toBe(0xffffff);rig.dispose();expect(scarf.material).toBe(shared);
 });
 it('recolors only exact baked textile vertices, not adjacent baked fur or other avatar geometry',()=>{
  const body=new T.Group(),cap=new T.Group(),bag=new T.Group(),wheel=new T.Group(),scarf=new T.Group();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));const red=new T.Color(0xb44434),fur=new T.Color(0xb56e46);g.setAttribute('color',new T.Float32BufferAttribute([...red.toArray(),...fur.toArray(),...fur.toArray()],3));const material=new T.MeshLambertMaterial({vertexColors:true}),m=new T.Mesh(g,material),other=new T.Mesh(g,material);body.add(m);const rig=createCosmeticRig({body,cap,bag,wheel,scarf});rig.apply({...defaultCosmetics(),scarf:'violet'});
  const a=m.geometry.getAttribute('color'),b=other.geometry.getAttribute('color'),violet=new T.Color(0x8668b5);expect(a.getX(0)).toBeCloseTo(violet.r);expect(a.getY(0)).toBeCloseTo(violet.g);expect(a.getZ(0)).toBeCloseTo(violet.b);expect(a.getX(1)).toBeCloseTo(fur.r);expect(b.getX(0)).toBeCloseTo(red.r);expect(m.geometry.getAttribute('position').array).toEqual(g.getAttribute('position').array);
  rig.apply(defaultCosmetics());expect(m.geometry.getAttribute('color').getX(0)).toBeCloseTo(red.r);rig.dispose();expect(m.geometry).toBe(g);
 });
});
