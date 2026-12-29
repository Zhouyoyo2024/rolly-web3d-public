// These exercise the actual Rapier Game.step path. Fixtures isolate equal
// controls and surfaces without replacing forces, collision events or timers.
import {expect,test,beforeAll,afterEach} from "vitest";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {chapters,type Chapter} from "../../src/Campaign";
import {C,type Box} from "../../src/Config";
import type {ItemKind,ItemSpawn} from "../../src/Items";
import type {SurfaceKind} from "../../src/Themes";
beforeAll(async()=>{await R.init()});
const worlds:Game[]=[];
afterEach(()=>{while(worlds.length)worlds.pop()!.dispose()});
const deck:Box=["item-benchmark",0,30,80,120,0,.46];
function fixture(items:ItemSpawn[]=[],kind:SurfaceKind="dry",boxes:Box[]=[deck]):Chapter {
  return {...chapters[12],id:"item-test-"+kind,boxes,crumbs:[],wind:null,gates:[],
    surfaces:[{kind,from:-50,to:90}],speedZones:[],sweepers:[],
    adventure:{items,rares:[]}};
}
function run(g:Game,n:number){for(let i=0;i<n;i++)g.step()}
function setup(item?:ItemKind,kind:SurfaceKind="dry"){
  const L=fixture(item?[{id:item,kind:item,x:0,z:0}]:[],kind);
  const g=new Game(L.boxes,0,0,L);worlds.push(g);
  run(g,20);expect(g.state).toBe("GROUND");
  if(item)expect(g.items.held).toBe(item);
  return g;
}
function edge(g:Game,key:string,on=true){g.edges.push([key,on]);}
function use(g:Game){edge(g,"e");g.step();edge(g,"e",false)}
function pause(g:Game){g.mode="PAUSED";g.clear()}
const result=(g:Game)=>({mode:g.mode,ticks:g.tick,speed:g.speed,pos:{...g.pos},lean:g.lean,held:g.items.held,active:g.items.active});

test("actual physics: honey at rest never moves rider without W, pauses freeze fixed ticks",()=>{
  const g=setup("honey");use(g);const tick=g.tick,z=g.pos.z;
  expect(g.items.active?.remainingTicks).toBe(179);
  run(g,48);expect(g.items.active?.remainingTicks).toBe(131);
  expect(Math.abs(g.pos.z-z)).toBeLessThan(.005);expect(g.speed).toBeLessThan(.01);
  const before=g.items.active;pause(g);run(g,1000);
  expect(g.tick).toBe(tick+48);expect(g.items.active).toEqual(before);
  g.mode="PLAYING";run(g,131);expect(g.items.active).toBeNull();
});
test("actual physics: equal W-driven 120 ticks honey acceleration and distance increase; S cancels boost",()=>{
  const a=setup(), b=setup("honey");
  edge(b,"e");edge(a,"w");edge(b,"w");
  run(a,120);run(b,120);
  console.log("HONEY REAL",JSON.stringify({plain:result(a),boosted:result(b)}));
  expect(b.speed).toBeGreaterThan(a.speed*1.16);
  expect(b.pos.z).toBeGreaterThan(a.pos.z*1.16);
  expect(b.items.active?.remainingTicks).toBe(60);
  edge(b,"s");b.step();expect(b.items.active).toBeNull();expect(b.itemUses).toBe(1);
  // A second fixture already travelling near the default cap proves the
  // bonus increases achievable speed, rather than only initial acceleration.
  const nearA=setup(),nearB=setup("honey");
  for(const g of [nearA,nearB]){g.body.setLinvel({x:0,y:0,z:5},true);edge(g,"w")}
  edge(nearB,"e");run(nearA,120);run(nearB,120);
  console.log("HONEY REAL CAP",JSON.stringify({plain:nearA.speed,boosted:nearB.speed,nominal:C.max}));
  expect(nearB.speed).toBeGreaterThan(C.max+.35);
  expect(nearA.speed).toBeLessThanOrEqual(C.max+.05);
});
test("actual equal initial speed brake: grip materially shortens ice, does not boost dry-road brake",()=>{
  function braking(kind:SurfaceKind,item:boolean){
    const g=setup(item?"grip":undefined,kind),start=g.pos.z;g.body.setLinvel({x:0,y:0,z:4},true);
    if(item)edge(g,"e");edge(g,"s");
    for(let i=0;i<850;i++){g.step();if(g.speed<.05)break}
    expect(g.mode).toBe("PLAYING");expect(g.speed).toBeLessThan(.05);
    if(item)expect(g.itemUses).toBe(1);
    return {distance:g.pos.z-start,ticks:g.tick-20,speed:g.speed};
  }
  const dry=braking("dry",false),dryGrip=braking("dry",true),ice=braking("ice",false),iceGrip=braking("ice",true), wet=braking("wet",false),wetGrip=braking("wet",true);
  console.log("GRIP REAL",JSON.stringify({dry,dryGrip,ice,iceGrip,wet,wetGrip}));
  expect(iceGrip.distance).toBeLessThan(ice.distance*.75);expect(iceGrip.ticks).toBeLessThan(ice.ticks);
  expect(wetGrip.distance).toBeLessThan(wet.distance*.9);
  expect(dryGrip.distance).toBeCloseTo(dry.distance,5);
});
test("actual high speed icy skid can still happen and grip E does not erase its active lifetime",()=>{
  const g=setup("grip","ice");
  g.body.setLinvel({x:0,y:0,z:4.2},true);
  edge(g,"w");edge(g,"a");
  for(let i=0;i<90&&!g.spinning&&g.mode==="PLAYING";i++)g.step();
  expect(g.spinning).toBe(true);const before=g.skidTicks;
  edge(g,"a",false);edge(g,"w",false);edge(g,"e");g.step();
  const after=g.skidTicks;
  console.log("GRIP REAL SKID",JSON.stringify({before,after,active:g.items.active}));
  expect(after).toBe(before-1);expect(g.spinning).toBe(true);expect(g.items.active?.kind).toBe("grip");
});
test("actual wet control response improves with grip at equal speed; dry control unchanged",()=>{
  function turn(kind:SurfaceKind,item:boolean){
    const g=setup(item?"grip":undefined,kind);g.body.setLinvel({x:0,y:0,z:2.3},true);
    if(item)edge(g,"e");edge(g,"a");run(g,50);
    return {yaw:g.yaw,x:g.pos.x,z:g.pos.z,speed:g.speed,mode:g.mode};
  }
  const a=turn("wet",false),b=turn("wet",true),c=turn("dry",false),d=turn("dry",true);
  console.log("GRIP REAL TURN",JSON.stringify({wet:a,wetGrip:b,dry:c,dryGrip:d}));
  expect(a.mode).toBe("PLAYING");expect(b.mode).toBe("PLAYING");
  expect(b.yaw).toBeGreaterThan(a.yaw);expect(b.x).toBeGreaterThan(a.x);
  expect(c.yaw).toBeCloseTo(d.yaw,5);
});
test("actual balance lowers lean at the same control stream but never overrides an actual fall",()=>{
  const a=setup(),b=setup("balance");
  for(const g of [a,b]){g.body.setLinvel({x:0,y:0,z:3.3},true);edge(g,"w");edge(g,"a")}
  edge(b,"e");run(a,40);run(b,40);
  console.log("BALANCE REAL",JSON.stringify({plain:result(a),balanced:result(b)}));
  expect(Math.abs(b.lean)).toBeLessThan(Math.abs(a.lean)*.86);
  const short:Box=["short",0,0,4,4,0,.45],L=fixture([{id:"balance-drop",kind:"balance",x:0,z:0}],"dry",[short]);
  const g=new Game(L.boxes,0,0,L);worlds.push(g);run(g,20);use(g);edge(g,"w");
  for(let i=0;i<178&&g.mode==="PLAYING";i++)g.step();
  expect(g.mode).not.toBe("PLAYING");expect(g.reason).toBe("掉下平台");
  expect(g.items.active?.kind).toBe("balance");
});
test("actual keyboard edges and jump states: illegal E does not consume, held/repeat cannot re-trigger",()=>{
  const g=setup("balance");
  edge(g," ");edge(g,"e");g.step();
  expect(g.charge).toBeGreaterThanOrEqual(0);expect(g.items.held).toBe("balance");expect(g.itemUses).toBe(0);
  edge(g,"e",false);edge(g," ",false);
  for(let i=0;i<80;i++){g.step();if(g.state==="AIRBORNE"&&g.air>0)break}
  expect(g.state).toBe("AIRBORNE");edge(g,"e");g.step();
  expect(g.items.held).toBe("balance");expect(g.itemUses).toBe(0);
  for(let i=0;i<140;i++){g.step();if(g.state==="GROUND")break}
  expect(g.state).toBe("GROUND");edge(g,"e");g.step();
  expect(g.itemUses).toBe(0);expect(g.items.held).toBe("balance");
  edge(g,"e",false);g.step();edge(g,"e");g.step();expect(g.itemUses).toBe(1);
  expect(g.items.active?.kind).toBe("balance");expect(g.items.held).toBeNull();
});
test("actual checkpoint sensor snapshots held/pickups, retry recreates run without running boost, full restart clears",()=>{
  const items:ItemSpawn[]=[{id:"h",kind:"honey",x:0,z:0},{id:"b",kind:"balance",x:0,z:7}];
  const L=fixture(items,"dry",[deck,["save",0,3,5,1.2,2,2]]);
  L.save=3;
  const g=new Game(L.boxes,0,0,L);worlds.push(g);run(g,20);edge(g,"w");
  for(let i=0;i<180&&!g.checkpoint;i++)g.step();
  expect(g.checkpoint).toBe(true);expect(g.itemCheckpoint?.held).toBe("honey");
  expect(g.itemCheckpoint?.picked).toEqual(["h"]);
  use(g);
  for(let i=0;i<200&&!g.items.held;i++)g.step();
  expect(g.items.held).toBe("balance");
  expect(g.items.picked.has("b")).toBe(true);
  const retry=new Game(L.boxes,L.save+.8,0,L);worlds.push(retry);retry.restoreCheckpoint(g);
  expect(retry.items.held).toBe("honey");expect(retry.items.active).toBeNull();
  expect([...retry.items.picked]).toEqual(["h"]);
  run(retry,20);use(retry);edge(retry,"w");
  for(let i=0;i<180&&!retry.items.held;i++)retry.step();
  expect(retry.items.held).toBe("balance");expect(retry.items.picked.has("b")).toBe(true);
  const full=new Game(L.boxes,0,0,L);worlds.push(full);
  expect(full.items.held).toBeNull();expect(full.items.picked.size).toBe(0);expect(full.itemUses).toBe(0);
  const next=new Game(chapters[0].boxes,0,0,chapters[0]);worlds.push(next);
  expect(next.items.spawns).toHaveLength(0);expect(next.items.held).toBeNull();
  console.log("CHECKPOINT REAL",JSON.stringify({snapshot:g.itemCheckpoint,heldAfter:retry.items.held,picked:[...retry.items.picked],newItems:next.items.spawns.length}));
});
test("actual balance recovery from equal pre-existing lean after releasing steering",()=>{
  const a=setup(),b=setup("balance");
  for(const g of [a,b]){g.body.setLinvel({x:0,y:0,z:3.3},true);edge(g,"w");edge(g,"a");run(g,37);edge(g,"a",false)}
  expect(a.lean).toBeCloseTo(b.lean,5);
  const start=a.lean;edge(b,"e");
  const measure=(g:Game)=>{
    let under20=0,under5=0,peak=0,area=0;
    for(let i=1;i<=100;i++){g.step();const q=Math.abs(g.lean);area+=q;peak=Math.max(peak,q);if(!under20&&q<20)under20=i;if(!under5&&q<5)under5=i}
    return {under20,under5,peak,area,mode:g.mode};
  };
  const normal=measure(a),boost=measure(b);
  console.log("BALANCE REAL RECOVERY",JSON.stringify({start,normal,boost}));
  expect(boost.mode).toBe("PLAYING");expect(normal.mode).toBe("PLAYING");
  expect(boost.under20).toBeGreaterThan(0);expect(boost.under20).toBeLessThanOrEqual(normal.under20);
  expect(boost.area).toBeLessThan(normal.area);
});
