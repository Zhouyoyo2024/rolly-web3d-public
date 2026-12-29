import {test,expect} from "vitest";
import * as T from "three";
import {blankAdventure,readAdventure,saveAdventure,adventureKey,cosmeticAllowed,cosmeticCategories,cosmeticOptions,defaultCosmetics,selectCosmetic,achievements,RaceRun,type GhostFrame} from "../../src/AdventureProgress";
import {createWardrobeRig} from "../../src/WardrobeArt";
const ids=["conveyor","gearlift","floatbridge","waterfall","sorting","turntable"];
const rares=Object.fromEntries(ids.map(id=>[id,{id:id+"-gold"}])),secrets={waterfall:{id:"waterfall-moss-seal"}};
const mem=()=>{const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)}};
const frame=(t:number):GhostFrame=>({tick:t,x:0,y:.72,z:t/30,yaw:0,lean:0,roll:t/30,face:0});
function win(d:ReturnType<typeof blankAdventure>,id:string,secret=false){const r=new RaceRun(d,id,rares[id],id==="waterfall"?secrets.waterfall:undefined);for(let t=0;t<=120;t++)r.observe(frame(t),{checkpoint:t>=60,normalStamps:t>=120?3:1,itemUses:0,won:t===120,rareIds:t>=50?[rares[id].id]:[],secretIds:secret&&t>=50?["waterfall-moss-seal"]:[]});return r.finish(frame(120),3)}
test("all 33 choices unlock progressively via genuine completed observations; no locked selection bypass",()=>{
 const d=blankAdventure();expect(cosmeticCategories.flatMap(k=>cosmeticOptions[k])).toHaveLength(33);for(const k of cosmeticCategories)expect(cosmeticOptions[k].filter(op=>cosmeticAllowed(d,k,op.id))).toHaveLength(1);
 expect(selectCosmetic(d,"species","rabbit")).toBe(false);expect(selectCosmetic(d,"food","cake")).toBe(false);
 for(const id of ids)expect(win(d,id,id==="waterfall").completed).toBe(true);
 expect(achievements(d)).toEqual({rare:6,secret:1,mission:6,clean:6,noItem:6});
 for(const k of cosmeticCategories)for(const op of cosmeticOptions[k])expect(selectCosmetic(d,k,op.id)).toBe(true);
 expect(selectCosmetic(d,"food","cake")).toBe(true);const s=mem();expect(saveAdventure(s,d)).toBe(true);
 const next=readAdventure(s,ids,ids,rares,secrets);expect(next.cosmetics).toEqual(d.cosmetics);expect(achievements(next)).toEqual(achievements(d));expect(selectCosmetic(next,"cheese","ivory")).toBe(true);expect(next.cosmetics.food).toBe("classic");
});
test("old finale achievement stays earned but old route ghost cannot be reused as new route score",()=>{const d=blankAdventure();win(d,"turntable");delete d.levels.turntable.routeRevision;const s=mem();saveAdventure(s,d);
 const next=readAdventure(s,ids,ids,rares,secrets);expect(next.levels.turntable).toMatchObject({legacyCleanBest:120,legacyNoItemBest:120,rareId:"turntable-gold",mission:true,routeRevision:"v10-final"});expect(next.levels.turntable.ghost).toBeUndefined();expect(next.levels.turntable.cleanBest).toBeUndefined();expect(achievements(next).clean).toBe(1);win(next,"turntable");expect(next.levels.turntable.cleanBest).toBe(120);expect(next.levels.turntable.ghost?.duration).toBe(120);expect(next.levels.turntable.legacyCleanBest).toBe(120)
});
test("secret is not granted to an uncompleted stage, wrong ID or downstream checkpoint rollback",()=>{const d=blankAdventure(),r=new RaceRun(d,"waterfall",rares.waterfall,secrets.waterfall);
 r.observe(frame(0),{checkpoint:false,normalStamps:0,itemUses:0,secretIds:[]});r.observe(frame(50),{checkpoint:true,normalStamps:1,itemUses:0,secretIds:[]});r.observe(frame(70),{checkpoint:true,normalStamps:2,itemUses:0,secretIds:["waterfall-moss-seal"]});expect(r.collectedSecret).toBe(true);r.retry(frame(70),true);expect(r.collectedSecret).toBe(false);r.observe(frame(90),{checkpoint:true,normalStamps:3,itemUses:0,won:true,secretIds:["foreign-secret"]});expect(r.finish(frame(90),3).secret).toBe(false);expect(d.levels.waterfall.secretId).toBeUndefined();
 const s=mem();s.setItem(adventureKey,JSON.stringify({version:1,levels:{waterfall:{secretId:"waterfall-moss-seal"}},cosmetics:{scarf:"night-cloak"}}));expect(readAdventure(s,ids,[],rares,secrets).cosmetics.scarf).toBe("classic");
});
for(const low of [false,true])test("twelve actual new silhouette accessories and originals restore, "+(low?"fast":"fine"),()=>{
 const body=new T.Group(),cap=new T.Group(),bag=new T.Group(),scarf=new T.Mesh(new T.BoxGeometry(.12,.05,.2));body.add(scarf,bag);const oldCap=new T.Mesh(new T.SphereGeometry(.12)),oldBag=new T.Mesh(new T.BoxGeometry(.18,.1,.1));cap.add(oldCap);bag.add(oldBag);
 const root=new T.Group();root.add(body,cap);const rig=createWardrobeRig({body,cap,bag,scarf},low,"mouse"),base=defaultCosmetics();for(const key of ["scarf","hat","bag"] as const){
  const hashes=new Set<string>();for(const op of cosmeticOptions[key].slice(3)){expect(rig.apply({...base,[key]:op.id})).toBe(true);const group=root.getObjectByName("wardrobe-"+op.id)!;expect(group.visible).toBe(true);expect(group).toBeInstanceOf(T.Group);let count=0;const geom:string[]=[];group.traverse(o=>{if(o instanceof T.Mesh){const a=o.geometry.getAttribute("position");expect(a.count).toBeGreaterThan(20);expect(Array.from(a.array).every(Number.isFinite)).toBe(true);count+=a.count;geom.push(a.count+":"+Array.from(a.array.slice(0,24) as Float32Array).map(v=>v.toFixed(4)).join())}});expect(count).toBeGreaterThan(100);hashes.add(geom.join("|"));expect([scarf,oldCap,oldBag][["scarf","hat","bag"].indexOf(key)].visible).toBe(false)
  }expect(hashes.size).toBe(4);rig.apply(base);expect(scarf.visible&&oldCap.visible&&oldBag.visible).toBe(true)
 }
});
