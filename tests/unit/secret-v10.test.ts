import {beforeAll,test,expect} from "vitest";
import {writeFileSync,mkdirSync} from "node:fs";
import R from "@dimforge/rapier3d-compat";import {Game} from "../../src/Game";import {chapters} from "../../src/Campaign";import {adventurePilot} from "../adventure-route";
beforeAll(async()=>R.init());
test("physical hidden trail discovered with normal no-item keyboard movement, and retained at finish",()=>{
 const L=chapters[15],g=new Game(L.boxes,0,0,L),decide=adventurePilot(16,"hidden",true);const tape:{t:number;keys:string[]}[]=[];let prev=new Set<string>();
 for(let i=0;i<8400&&g.mode==="PLAYING";i++){
  if(i%3===0&&i>=18){const next=decide({chapter:16,tick:g.tick,mode:g.mode,position:g.pos,speed:g.speed,yaw:g.yaw,velocity:g.velocity,rareCollected:g.adventure.rares.size>0});if([...prev].sort().join()!==[...next].sort().join())tape.push({t:i,keys:[...next]});for(const k of ["w","s","a","d"," "])if(prev.has(k)!==next.has(k))g.edges.push([k,next.has(k)]);prev=next}g.step()
 }
 const end={x:g.pos.x,z:g.pos.z,tick:g.tick,reason:g.reason,events:g.events,stamps:g.collected.size,adventure:g.adventure.view(g.tick),uses:g.itemUses};
 expect(g.mode,JSON.stringify(end)).toBe("WON");expect(g.collected.size).toBe(3);expect(g.adventure.rares.size).toBe(1);expect(g.adventure.secrets.has("waterfall-moss-seal")).toBe(true);expect(g.itemUses).toBe(0);
 mkdirSync("evidence",{recursive:true});writeFileSync("evidence/hidden-waterfall.json",JSON.stringify({chapter:L.id,tape,end}));g.dispose()
});
