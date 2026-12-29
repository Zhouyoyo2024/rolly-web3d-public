import {beforeAll,test,expect} from "vitest";
import {writeFileSync,mkdirSync} from "node:fs";
import R from "@dimforge/rapier3d-compat";import {Game} from "../../src/Game";import {chapters} from "../../src/Campaign";import {adventurePilot} from "../adventure-route";
beforeAll(async()=>R.init());
for(let stage=13;stage<=18;stage++)test("collect all stamps and rare in "+stage,()=>{
 const L=chapters[stage-1],g=new Game(L.boxes,0,0,L),decide=adventurePilot(stage,stage===16?"shortcut":"safe",true);const tape:{t:number;keys:string[]}[]=[];let prev=new Set<string>();
 for(let i=0;i<8400&&g.mode==="PLAYING";i++){
  if(i%3===0&&i>=18){const next=decide({chapter:stage,tick:g.tick,mode:g.mode,position:g.pos,speed:g.speed,yaw:g.yaw,velocity:g.velocity,rareCollected:g.adventure.rares.size>0});if([...prev].sort().join()!==[...next].sort().join())tape.push({t:i,keys:[...next]});for(const k of ["w","s","a","d"," "])if(prev.has(k)!==next.has(k))g.edges.push([k,next.has(k)]);prev=next}g.step()
 }
 const end={z:g.pos.z,x:g.pos.x,tick:g.tick,reason:g.reason,events:g.events,stamps:g.collected.size,adventure:g.adventure.view(g.tick),uses:g.itemUses};
 console.log(L.id,JSON.stringify(end));expect(g.mode,JSON.stringify(end)).toBe("WON");expect(g.collected.size).toBe(3);expect(g.adventure.rares.has(L.adventure!.rares[0].id)).toBe(true);expect(g.itemUses).toBe(0);if(stage===16)expect(g.adventure.route).toBe("shortcut");mkdirSync("evidence",{recursive:true});writeFileSync("evidence/rare-"+L.id+".json",JSON.stringify({tape,end,chapter:L.id}));g.dispose()
});
