// Real authored winter route and collision colliders, without positioning or
// inventory injection. These controls are also replayed in the browser.
import {beforeAll,expect,test} from "vitest";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {chapters} from "../../src/Campaign";
import {C} from "../../src/Config";
beforeAll(async()=>R.init());
const keys=(g:Game,wanted:Set<string>)=>{for(const k of ["w","a","d","s","e"]){if(g.keys.has(k)!==wanted.has(k))g.edges.push([k,wanted.has(k)])}};
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
function aim(g:Game,target:number,zTarget:number,max=.80,cap=2.35){
 const desired=Math.max(-max,Math.min(max,Math.atan2(target-g.pos.x,Math.max(2.2,zTarget-g.pos.z))));
 const e=wrap(desired-g.yaw),wanted=new Set<string>();
 if(g.speed<cap)wanted.add("w");if(e>.038)wanted.add("a");else if(e<-.038)wanted.add("d");keys(g,wanted);
}
for(const idx of [8,9])test("winter authored pickup route "+chapters[idx].name,()=>{
 const L=chapters[idx],g=new Game(L.boxes,0,0,L);
 try{
  for(let i=0;i<20;i++)g.step();
  let collected=0;
  for(let i=0;i<950&&g.mode==="PLAYING";i++){
   aim(g,-2.3,5.3);g.step();
   if(g.items.held==="grip"){collected=g.tick;break}
  }
  expect(g.items.held).toBe("grip");expect(g.mode).toBe("PLAYING");
  const pick={tick:g.tick,pos:{...g.pos},speed:g.speed,yaw:g.yaw};
  const goal=idx===8?7.8:9.7,kind=idx===8?"snow":"ice";
  for(let i=0;i<950&&g.mode==="PLAYING";i++){
   aim(g,idx===8?-1.65:-.45,goal+3,.85,2.2);g.step();
   if(g.surface===kind&&g.pos.z>=goal&&g.state==="GROUND")break;
  }
  const start={tick:g.tick,pos:{...g.pos},speed:g.speed,yaw:g.yaw,surface:g.surface,mode:g.mode,state:g.state};
  expect(g.surface).toBe(kind);expect(g.mode).toBe("PLAYING");expect(g.state).toBe("GROUND");expect(g.pos.z).toBeGreaterThanOrEqual(goal);
  keys(g,new Set(["e","s"]));g.step();expect(g.items.active?.kind).toBe("grip");
  let n=1;while(g.speed>.05&&n<240&&g.mode==="PLAYING"){g.step();n++}
  expect(g.mode).toBe("PLAYING");expect(g.speed).toBeLessThan(.05);
  console.log("WINTER AUTHORED PICKUP",JSON.stringify({name:L.name,pick,start,stop:{pos:{...g.pos},speed:g.speed,ticks:n},active:g.items.active,collected}));
 }finally{g.dispose()}
});
test("all authored pickups are unique and sit at plausible support height in actual solid geometry",()=>{
 const ids=new Set<string>();const rows:unknown[]=[];
 for(const L of chapters){
  const g=new Game(L.boxes,0,0,L);
  try{
   g.world.step();
   for(const spawn of g.items.spawns){
    expect(ids.has(spawn.id)).toBe(false);ids.add(spawn.id);
    const y=spawn.y??C.r,ground=g.groundAt(spawn.x,spawn.z,y+.30,1.6);
    expect(ground,L.name+" "+spawn.id).not.toBeNull();
    const delta=y-ground!.point.y-C.r;expect(Math.abs(delta),L.name+" "+spawn.id).toBeLessThan(.24);
    rows.push({chapter:L.name,id:spawn.id,kind:spawn.kind,y,ground:ground!.point.y,delta});
   }
  }finally{g.dispose()}
 }
 console.log("ALL AUTHORED SUPPORTS",JSON.stringify(rows));expect(ids.size).toBe(16);expect(ids.has("waterfall-compass")).toBe(true);expect(ids.has("clock-spring")).toBe(true);
});
