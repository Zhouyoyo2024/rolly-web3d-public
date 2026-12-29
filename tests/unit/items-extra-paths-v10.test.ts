// Input-only authored-level pickup regression. Starts each real level at its
// normal spawn with the standard Game/Rapier solver; no coordinate, inventory,
// velocity, mode or physics setters, no teleport. These are optional item
// excursions, not the separate all-level no-item race tapes.
import {beforeAll,expect,test} from "vitest";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {chapters} from "../../src/Campaign";
import {adventurePilot} from "../adventure-route";
import {safeX,clockPathX} from "../../src/Adventure";
import type {View} from "../route";
import {mkdirSync,writeFileSync} from "node:fs";
beforeAll(async()=>R.init());
const out="evidence/items-v10-authored";
const wrap=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
function view(g:Game,chapter:number):View{return {chapter,tick:g.tick,mode:g.mode,position:{...g.pos},speed:g.speed,yaw:g.yaw,velocity:g.velocity,rareCollected:g.adventure.rares.size>0}}
const all=["w","a","d","s"," ","e"];
function setKeys(g:Game,keys:Set<string>){for(const k of all)if(g.keys.has(k)!==keys.has(k))g.edges.push([k,keys.has(k)])}
function aim(g:Game,keys:Set<string>,target:number,look=2.4,cap=2.15,max=.62){
 keys.delete("a");keys.delete("d");keys.delete("s");
 if(g.speed>cap)keys.delete("w");else keys.add("w");
 const desired=Math.max(-max,Math.min(max,Math.atan2(target-g.pos.x,look))),err=wrap(desired-g.yaw);
 if(err>.038)keys.add("a");else if(err<-.038)keys.add("d");
 if(Math.abs(err)>.42&&g.speed>2.70){keys.delete("w");keys.add("s")}
}
const result=(g:Game)=>({tick:g.tick,pos:{...g.pos},speed:g.speed,yaw:g.yaw,state:g.state,mode:g.mode,held:g.items.held,active:g.items.active,uses:g.itemUses,route:g.adventure.route,secret:[...g.adventure.secrets]});
interface Options{chapter:number;targets:string[];route?:"safe"|"shortcut";control?:(g:Game,k:Set<string>,target:string)=>void;max?:number;completeSpring?:boolean}
// Use every pickup once when legally possible. An existing active effect may
// coexist with a held pickup; stop safely if a later target is the final item
// and only its timer blocks use.
function execute(o:Options){
 const L=chapters[o.chapter-1],g=new Game(L.boxes,0,0,L),pilot=adventurePilot(o.chapter,o.route??"safe");
 const observations:Record<string,{pick?:ReturnType<typeof result>;use?:ReturnType<typeof result>}>={};
 const tape:{tick:number;keys:string[]}[]=[],log:ReturnType<typeof result>[]=[];
 let previousKeys="",previousUses=0,lastHeld:string|null=null,finish=false,springDone=false;
 try{
  for(let i=0;i<20;i++)g.step();
  for(let i=0;i<(o.max??8500)&&g.mode==="PLAYING";i++){
   const next=o.targets.find(id=>!observations[id]?.use)??"";
   const k=pilot(view(g,o.chapter));o.control?.(g,k,next);
   // Before activating the final target, wait on a safe flat deck only if
   // the first effect is still running. Never turn the held slot into a buff
   // without an actual E edge.
   if(g.items.held&&g.items.active&&lastHeld===next&&o.targets.at(-1)===next){
    k.clear();k.add("s");
   }
   if(g.items.held&&!g.items.active&&g.state==="GROUND"&&g.charge<0&&!g.land&&!g.keys.has("e")){
    if(!(g.items.held==="honey"&&k.has("s")))k.add("e");
   }
   if(o.completeSpring&&g.items.active?.kind==="spring"&&g.pos.z>=56.65&&g.pos.z<61.05){k.add("w");k.add(" ")}
   const signature=[...k].sort().join("|");if(signature!==previousKeys){tape.push({tick:g.tick,keys:[...k]});previousKeys=signature}
   setKeys(g,k);const oldPicked=new Set(g.items.picked);g.step();
   for(const id of g.items.picked)if(!oldPicked.has(id)){
    observations[id]??={};observations[id].pick=result(g);lastHeld=id;
   }
   if(g.itemUses>previousUses){
    if(lastHeld){observations[lastHeld]??={};observations[lastHeld].use=result(g)}
    previousUses=g.itemUses;lastHeld=null;
   }
   if(g.events.some(e=>e.name==="spring-jump"))springDone=true;
   if(i%120===0)log.push(result(g));
   finish=o.targets.every(id=>observations[id]?.use)&&(!o.completeSpring||springDone&&g.events.some(e=>e.name==="land"&&e.z>64));
   if(finish)break;
  }
  const summary={chapter:o.chapter,name:L.name,targets:o.targets,finish,springDone,result:result(g),observations,tape,log,reason:g.reason,events:g.events};
  mkdirSync(out,{recursive:true});writeFileSync(out+"/"+o.targets.join("+")+".json",JSON.stringify(summary,null,2));
  console.log("ITEM AUTHORED",JSON.stringify({chapter:o.chapter,targets:o.targets,finish,observations,final:summary.result,reason:g.reason}));
  expect(g.mode).toBe("PLAYING");
  for(const id of o.targets){expect(observations[id]?.pick,id+" pickup").toBeTruthy();expect(observations[id]?.use,id+" E use").toBeTruthy();}
  if(o.completeSpring){expect(springDone).toBe(true);expect(g.events.some(e=>e.name==="land"&&e.z>64)).toBe(true)}
  expect(finish).toBe(true);
  return summary;
 }finally{g.dispose()}
}
test("13 conveyor second item on side lane",()=>execute({chapter:13,targets:["conveyor-balance"],control(g,keys,target){if(target&&g.pos.z>18.5)aim(g,keys,-3.20,2.7,2.1)}}));
test("14 elevator exits upper landing and reaches second honey",()=>execute({chapter:14,targets:["gearlift-honey"],control(g,keys,target){if(target&&g.pos.z>27.4)aim(g,keys,-1.7,2.4,2.1)}}));
test("16 safe branch side-lane pinecone",()=>execute({chapter:16,route:"safe",targets:["waterfall-balance"],control(g,keys,target){if(target&&g.pos.z>9)aim(g,keys,-3.35,2.5,2.0)}}));
test("16 shortcut compass and subsequent honey, no hidden route auto-selection",()=>{
 const r=execute({chapter:16,route:"shortcut",targets:["waterfall-compass","waterfall-honey"],control(g,keys,target){
  if(g.pos.z>25.3){
   // The compass is slightly to the left on the original shortcut. Steer
   // to it deliberately; keep the subsequent honey on the central old route.
   const x=target==="waterfall-compass"?.54:0;aim(g,keys,x,2.1,2.0);
  }
 }});
 expect(r.result.secret).toEqual([]);expect(r.result.route).toBe("shortcut");
});
test("17 both sorting mail route pickups",()=>execute({chapter:17,targets:["sorting-honey","sorting-balance"],control(g,keys,target){if(target==="sorting-balance"&&g.pos.z>=25&&g.pos.z<29.4)aim(g,keys,0,2.5,2.1)}}));
test("18 original start pinecone",()=>execute({chapter:18,targets:["clock-balance"]}));
test("18 curved route honey and spring-aided legal jump",()=>execute({chapter:18,targets:["clock-honey","clock-spring"],completeSpring:true,control(g,keys,target){
 if(target==="clock-honey"&&g.pos.z>=29&&g.pos.z<35.6)aim(g,keys,clockPathX(g.pos.z+2),2.0,2.25,.68);
}}));
test("16 compass can be used to reach the real hidden seal within the hint lifetime, not required or automatic",()=>{
 const L=chapters[15],g=new Game(L.boxes,0,0,L),pilot=adventurePilot(16,"hidden");
 let picked:ReturnType<typeof result>|null=null,used:ReturnType<typeof result>|null=null,found:ReturnType<typeof result>|null=null;
 const tape:{tick:number;keys:string[]}[]=[],a=L.adventure!.secret!;
 let last="";
 try{
  for(let i=0;i<20;i++)g.step();
  for(let i=0;i<4500&&g.mode==="PLAYING";i++){
   const k=pilot(view(g,16));
   if(g.items.held==="compass"&&!g.items.active&&g.state==="GROUND"&&!g.land&&!g.keys.has("e"))k.add("e");
   const signature=[...k].sort().join("|");if(signature!==last){tape.push({tick:g.tick,keys:[...k]});last=signature}
   setKeys(g,k);g.step();
   if(!picked&&g.items.picked.has("waterfall-compass"))picked=result(g);
   if(!used&&g.items.active?.kind==="compass")used=result(g);
   if(g.adventure.secrets.has(a.id)){found=result(g);break}
  }
  const row={picked,used,found,target:a,tape,events:g.events,reason:g.reason};
  mkdirSync(out,{recursive:true});writeFileSync(out+"/compass-real-hidden-route.json",JSON.stringify(row,null,2));
  console.log("COMPASS REAL SECRET",JSON.stringify({picked,used,found,target:a,reason:g.reason}));
  expect(g.mode).toBe("PLAYING");expect(picked).not.toBeNull();expect(used).not.toBeNull();expect(found).not.toBeNull();
  expect(used!.secret).toEqual([]);expect(found!.secret).toEqual([a.id]);expect(found!.active?.kind).toBe("compass");
  expect(found!.active!.remainingTicks).toBeGreaterThan(0);
 }finally{g.dispose()}
});
