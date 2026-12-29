import {mkdirSync,writeFileSync} from "node:fs";
import {beforeAll,expect,test} from "vitest";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {chapters,blank,readPass,record,unlocked,gateLift,type Chapter} from "../../src/Campaign";
import {themes,themeFor,themeStage,traction,sweeperX,type SurfaceKind} from "../../src/Themes";
import type {Box} from "../../src/Config";
beforeAll(()=>R.init());
const box:Box=["measured-deck",0,10,150,200,0,.46];
function fixture(kind:SurfaceKind):Chapter{return {...chapters[8],boxes:[box],gates:[],crumbs:[],wind:null,surfaces:[{from:-100,to:150,kind}],speedZones:[],sweepers:[]}}
const dir="evidence/themes";mkdirSync(dir,{recursive:true});
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
function measureBrake(kind:SurfaceKind){
 const L=fixture(kind),g=new Game(L.boxes,0,4,L);g.edges.push(["s",true]);const rows=[];
 for(let i=0;i<900;i++){g.step();rows.push({tick:g.tick,speed:g.speed,z:g.pos.z,x:g.pos.x,surface:g.surface});if(g.tick>3&&g.speed<.045)break}
 const result={kind,initialSpeed:4,stopTicks:g.tick,distance:g.pos.z,stopSpeed:g.speed,mode:g.mode,rows};g.dispose();return result
}
test("actual equal initial speed 4m/s + same brake keys: snowy and frozen deck travel materially farther",()=>{
 const dry=measureBrake("dry"),snow=measureBrake("snow"),ice=measureBrake("ice");
 console.log("MEASURE BRAKE",[dry,snow,ice].map(({rows,...v})=>v));
 writeFileSync(dir+"/equal-speed-brake.json",JSON.stringify([dry,snow,ice],null,2));
 for(const q of [dry,snow,ice]){expect(q.stopSpeed).toBeLessThan(.05);expect(q.mode).toBe("PLAYING")}
 expect(snow.distance).toBeGreaterThan(dry.distance*1.65);expect(ice.distance).toBeGreaterThan(snow.distance*1.20);
 expect(ice.stopTicks).toBeGreaterThan(dry.stopTicks*1.6);
});
for(const kind of ["snow","ice"] as const)for(const key of ["a","d"] as const)test(kind+" low speed controlled turn "+key,()=>{
 const L=fixture(kind),g=new Game(L.boxes,0,1.8,L);let angle=0;const rows=[];
 g.edges.push([key,true]);for(let i=0;i<90;i++){
  const old=g.yaw;g.step();angle+=wrap(g.yaw-old);rows.push({i,angle,speed:g.speed,x:g.pos.x,z:g.pos.z,spinning:g.spinning});
 }
 console.log("LOW TURN",kind,key,angle,g.speed,g.pos);
 expect(g.mode).toBe("PLAYING");expect(g.events.some(e=>e.name==="ice-skid")).toBe(false);expect(Math.sign(angle)).toBe(key==="a"?1:-1);expect(Math.abs(angle)).toBeGreaterThan(.42);expect(Math.abs(angle)).toBeLessThan(1.65);writeFileSync(dir+"/"+kind+"-low-"+key+".json",JSON.stringify({angle,rows},null,2));g.dispose()
});
for(const kind of ["snow","ice"] as const)for(const key of ["a","d"] as const)test(kind+" high speed spin and recovery "+key,()=>{
 const L=fixture(kind),g=new Game(L.boxes,0,4.2,L);g.edges.push(["w",true],[key,true]);
 let started=0,released=0,angle=0,spinX=0,spinZ=0,spinTravel=0,spinEndSpeed=0,completed=0;const rows=[];
 for(let i=0;i<540&&g.mode==="PLAYING";i++){
   const old=g.yaw,oldPos=g.pos;g.step();
   if(g.spinning&&!started){started=g.tick;spinX=g.pos.x;spinZ=g.pos.z;g.edges.push(["w",false],[key,false],["s",true]);released=g.tick}
   if(started&&!completed){angle+=wrap(g.yaw-old);spinTravel+=Math.hypot(g.pos.x-oldPos.x,g.pos.z-oldPos.z);if(!g.spinning){completed=g.tick;spinEndSpeed=g.speed}}
   rows.push({tick:g.tick,x:g.pos.x,z:g.pos.z,yaw:g.yaw,angle,speed:g.speed,turn:g.turn,spinning:g.spinning});
   if(completed&&g.speed<.08&&Math.abs(g.turn)<.05)break;
 }
 const result={kind,key,started,released,completed,angle,spinTravel,spinEndSpeed,net:Math.hypot(g.pos.x-spinX,g.pos.z-spinZ),finalSpeed:g.speed,mode:g.mode,rows};
 console.log("SPIN",JSON.stringify({...result,rows:undefined}));
 writeFileSync(dir+"/"+kind+"-spin-"+key+".json",JSON.stringify(result,null,2));
 expect(started).toBeGreaterThan(0);expect(completed).toBeGreaterThan(started);expect(Math.abs(angle)).toBeGreaterThan(2*Math.PI);expect(spinEndSpeed).toBeLessThan(.2);expect(spinTravel).toBeLessThan(3.5);expect(Math.sign(angle)).toBe(key==="a"?1:-1);expect(g.mode).toBe("PLAYING");expect(g.speed).toBeLessThan(.1);
 g.edges.push(["s",false],["w",true]);for(let i=0;i<70;i++)g.step();
 expect(g.mode).toBe("PLAYING");expect(g.speed).toBeGreaterThan(1);expect(g.events.some(e=>e.name==="skid-recovered")).toBe(true);g.dispose()
});
test("old valid six chapters are not erased or used to fabricate new themed wins",()=>{
 const v={version:2,best:[18,22,24,21,31,42],stars:[2,3,2,3,3,2]},p=readPass({getItem:()=>JSON.stringify(v)});expect(p.best.slice(0,6)).toEqual(v.best);expect(p.stars.slice(0,6)).toEqual(v.stars);expect(p.best.slice(6)).toEqual(Array(12).fill(null));expect(unlocked(p)).toBe(6);expect(themeFor(6).id).toBe("spring");expect(themeStage(6)).toBe(1);
 record(p,8,12,3);expect(p.best[8]).toBeNull();record(p,-1,1,3);record(p,6.5,1,3);expect(p.best[-1]).toBeUndefined();record(p,6,25,3);expect(unlocked(p)).toBe(7);record(p,7,30,3);expect(unlocked(p)).toBe(8);expect(themeFor(8).id).toBe("winter");
 expect(readPass({getItem:()=>JSON.stringify(p)})).toEqual(p);const invalid=blank();invalid.best[5]=22;invalid.stars[5]=3;expect(unlocked(readPass({getItem:()=>JSON.stringify(invalid)}))).toBe(0);expect(themes.length).toBe(8)
});
test("campus speed warning and sustained actual overspeed trigger a retry, new gate timing is independent",()=>{
 const L={...chapters[10],boxes:[box],gates:[],crumbs:[],speedZones:[{from:0,to:30,limit:2.6,kind:"school" as const}]},g=new Game(L.boxes,0,4,L);g.edges.push(["w",true]);for(let i=0;i<100&&g.mode==="PLAYING";i++)g.step();expect(g.reason).toBe("校园慢行区超速");expect(g.mode).toBe("FAILING");g.dispose();
 expect(gateLift(chapters[6],0,0)).toBe(0);expect(gateLift(chapters[6],240,0)).toBe(1);expect(gateLift(chapters[10],150,0)).toBe(0);
});
test("sports court rolling obstacle location is the same deterministic input to visual/physical collision",()=>{
 const L={...chapters[11],boxes:[box],gates:[],crumbs:[],sweepers:[{z:0,radius:.7,amplitude:3,period:6,phase:0}]},g=new Game(L.boxes,0,0,L);expect(sweeperX(L.sweepers[0],0)).toBe(0);g.step();expect(g.reason).toBe("撞上滚动练习球");expect(g.mode).toBe("FAILING");g.dispose();
});

test("a completed V8 passport opens stage 13 only, without inventing new stars",()=>{const v={version:2,best:Array(12).fill(25),stars:Array(12).fill(3)},p=readPass({getItem:()=>JSON.stringify(v)});expect(p.best.slice(0,12)).toEqual(v.best);expect(p.stars.slice(0,12)).toEqual(v.stars);expect(p.best.slice(12)).toEqual(Array(6).fill(null));expect(unlocked(p)).toBe(12);record(p,14,20,3);expect(p.best[14]).toBeNull();expect(themeFor(12).id).toBe("workshop")});
