// Real Game + Rapier integration: E is never a physics impulse by itself.
import {expect,test,beforeAll,afterEach} from "vitest";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {chapters,type Chapter} from "../../src/Campaign";
import type {Box} from "../../src/Config";
import type {ItemSpawn} from "../../src/Items";
beforeAll(async()=>{await R.init()});
const worlds:Game[]=[];afterEach(()=>{while(worlds.length)worlds.pop()!.dispose()});
const box:Box=["item-v10-flat",0,30,140,120,0,.45];
function setup(spawns:ItemSpawn[]=[],secret=false,secretAtStart=false){
 const L:Chapter={...chapters[15],id:"v10-special-item-fixture",boxes:[box],gates:[],crumbs:[],wind:null,sweepers:[],surfaces:[],
  adventure:{items:spawns,rares:[],...(secret?{secret:{id:"fixture-secret",name:"测试秘印",x:secretAtStart?0:30,z:secretAtStart?0:40,y:.72}}:{})}};
 const g=new Game(L.boxes,0,0,L);worlds.push(g);run(g,20);expect(g.state).toBe("GROUND");return g;
}
function run(g:Game,n:number){while(n-->0)g.step()}
function key(g:Game,k:string,on=true){g.edges.push([k,on])}
function tap(g:Game,k:string){key(g,k);key(g,k,false);g.step()}
function jump(g:Game,charge=69){
 key(g," ");run(g,charge);key(g," ",false);let peak=g.pos.y,first=0,jumpedAt=0;
 for(let i=0;i<200;i++){g.step();if(g.jump&&!jumpedAt){jumpedAt=g.tick;first=g.velocity.y}peak=Math.max(peak,g.pos.y);if(jumpedAt&&g.state==="GROUND")break}
 expect(jumpedAt).toBeGreaterThan(0);expect(g.mode).toBe("PLAYING");expect(g.state).toBe("GROUND");return {first,peak,jumpedAt};
}
test("real Rapier: spring raises only the next valid charged jump, never auto-launches",()=>{
 const a=setup(),b=setup([{id:"s",kind:"spring",x:0,z:0}]);expect(b.items.held).toBe("spring");
 tap(b,"e");run(a,1);
 expect(b.items.active?.kind).toBe("spring");expect(b.items.active?.remainingTicks).toBe(479);expect(b.jump).toBe(false);
 run(a,60);run(b,60);expect(b.state).toBe("GROUND");expect(b.pos.y).toBeCloseTo(a.pos.y,5);expect(b.speed).toBeLessThan(.01);
 const plain=jump(a),boost=jump(b);expect(boost.first).toBeGreaterThan(plain.first*1.15);expect(boost.first).toBeLessThan(plain.first*1.22);
 expect(boost.peak).toBeGreaterThan(plain.peak+.40);expect(b.items.active).toBeNull();
 expect(b.events.filter(e=>e.name==="spring-jump")).toHaveLength(1);
 const next=jump(b),nextPlain=jump(a);expect(next.peak).toBeCloseTo(nextPlain.peak,3);expect(b.events.filter(e=>e.name==="spring-jump")).toHaveLength(1);
 console.log("SPRING REAL",JSON.stringify({plain,boost,next,nextPlain}));
});
test("actual E rejected while charging, no use or unintended jump; expired spring is normal jump",()=>{
 const g=setup([{id:"s",kind:"spring",x:0,z:0}]);
 key(g," ");key(g,"e");key(g,"e",false);g.step();expect(g.state).toBe("CHARGE");
 expect(g.items.held).toBe("spring");expect(g.items.active).toBeNull();expect(g.itemUses).toBe(0);
 key(g,"s");key(g," ",false);run(g,32);key(g,"s",false);run(g,25);
 tap(g,"e");expect(g.items.active?.kind).toBe("spring");
 g.mode="PAUSED";run(g,900);expect(g.items.active?.remainingTicks).toBe(479);g.mode="PLAYING";
 run(g,479);expect(g.items.active).toBeNull();const j=jump(g);expect(j.peak).toBeLessThan(2.6);
 expect(g.events.filter(e=>e.name==="spring-jump")).toHaveLength(0);
});
test("actual compass identical physics to no item; a discovered secret rejects E without consuming",()=>{
 const a=setup([],true),b=setup([{id:"c",kind:"compass",x:0,z:0}],true);
 tap(b,"e");run(a,1);expect(b.items.active?.kind).toBe("compass");
 for(const g of [a,b])key(g,"w");run(a,70);run(b,70);
 for(const g of [a,b])key(g,"a");run(a,20);run(b,20);
 for(const g of [a,b])key(g,"a",false);run(a,25);run(b,25);
 for(const k of ["x","y","z"] as const)expect(b.pos[k]).toBeCloseTo(a.pos[k],7);
 expect(b.speed).toBeCloseTo(a.speed,7);expect(b.yaw).toBeCloseTo(a.yaw,7);
 expect(b.adventure.secrets.size).toBe(0);expect(b.items.active?.remainingTicks).toBe(244);
 const discovered=setup([{id:"c",kind:"compass",x:0,z:0}],true,true);
 expect(discovered.adventure.secrets.has("fixture-secret")).toBe(true);
 tap(discovered,"e");expect(discovered.items.held).toBe("compass");expect(discovered.itemUses).toBe(0);
 const none=setup([{id:"c",kind:"compass",x:0,z:0}],false);
 tap(none,"e");expect(none.items.held).toBe("compass");expect(none.items.active).toBeNull();
 console.log("COMPASS REAL",JSON.stringify({position:a.pos,speed:a.speed,yaw:a.yaw,remaining:b.items.active?.remainingTicks,noRouteAutofill:b.adventure.secrets.size}));
});
