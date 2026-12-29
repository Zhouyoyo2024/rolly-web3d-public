import {mkdirSync,writeFileSync} from "node:fs";
import {beforeAll,expect,test} from "vitest";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {rider} from "../../src/Art";
import {FALL_TICKS,EDGE_TICKS,fallMotion,warningBand} from "../../src/Fall";
import {chapters} from "../../src/Campaign";
beforeAll(()=>R.init());
test("warning is recoverable; after crossing, hysteresis prevents flicker",()=>{expect(warningBand(40,false)).toBe(true);expect(warningBand(38,true)).toBe(true);expect(warningBand(34.9,true)).toBe(false);expect(warningBand(39.9,false)).toBe(false);
const L=chapters[0],g=new Game(L.boxes,0,0,L);for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<170;i++)g.step();g.edges.push(["a",true]);
for(let i=0;i<90&&!g.warning;i++)g.step();expect(g.warning).toBe(true);expect(g.mode).toBe("PLAYING");g.edges.push(["a",false],["w",false],["s",true]);for(let i=0;i<94;i++)g.step();
expect(g.mode).toBe("PLAYING");expect(g.warning).toBe(false);expect(Math.abs(g.lean)).toBeLessThan(5);const old=g.yaw;g.edges.push(["d",true],["s",false]);for(let i=0;i<25;i++)g.step();expect(g.yaw).toBeLessThan(old-.10);g.dispose()});

function trigger(g:Game,dir:"a"|"d",advance=170){
 g.fallStyle="classic";for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<advance;i++)g.step();g.edges.push([dir,true]);for(let i=0;i<140&&g.mode==="PLAYING";i++)g.step();expect(g.mode).toBe("FAILING");expect(g.failure!.quick).not.toBe(true)
}
for(const dir of ["a","d"] as const)test("real "+dir+" tumble: circular face sits flush, natural limb lengths, independent body",()=>{
 const L=chapters[0],g=new Game(L.boxes,0,0,L);trigger(g,dir);const f=g.failure!;expect(f.floor).not.toBeNull();expect(f.rest).not.toBeNull();
 const first=fallMotion(f,0);expect(first.wheelX).toBeCloseTo(g.pos.x);expect(first.wheelY).toBeCloseTo(g.pos.y);expect(first.angle).toBeCloseTo(-g.lean*.009);expect(first.spin).toBeCloseTo(g.roll);
 const pose=rider(new T.Scene(),dir==="d"),rows=[];for(let i=0;i<=FALL_TICKS;i++){const p=pose(g,g.tick/60+i/60,false,0);rows.push(p);if(i>0){const last=rows[i-1];expect(Math.abs(p.wheelTilt-last.wheelTilt)).toBeLessThan(.13);expect(Math.hypot(...p.wheel.map((x,j)=>x-last.wheel[j]))).toBeLessThan(.14);expect(Math.hypot(...p.mouse.map((x,j)=>x-last.mouse[j]))).toBeLessThan(.22)}if(i<FALL_TICKS)g.step()}
 const q=rows.at(-1)!,c=q.contact!;mkdirSync("evidence",{recursive:true});writeFileSync("evidence/natural-contact-"+dir+".json",JSON.stringify({seed:f,rows:rows.map((r,i)=>({i,contact:r.contact,mouse:r.mouse,wheel:r.wheel,wheelTilt:r.wheelTilt,mouseTilt:r.mouseTilt,detach:r.detach}))},null,2));console.log("contact",dir,JSON.stringify({contact:c,mouse:q.mouse,wheel:q.wheel,worstMouse:Math.min(...rows.filter(r=>r.contact!.mouseGap!==null).map(r=>r.contact!.mouseGap!))}));
 expect(g.mode).toBe("FAILED");expect(q.detach).toBe(1);expect(c.wheelAxisError).toBeLessThan(.001);expect(Math.abs(c.wheelGap!)).toBeLessThan(.001);expect(Math.abs(c.mouseGap!)).toBeLessThan(.002);
 expect(c.meshClearance).toBeGreaterThan(.025);expect(c.tailTop!).toBeLessThan(.38);expect(c.tailGap!).toBeGreaterThanOrEqual(-.002);expect(c.rimCoverage).toBeGreaterThan(.65);
 for(const segments of c.legLengths){expect(segments[0]).toBeCloseTo(.163,2);expect(segments[1]).toBeCloseTo(.145,2);expect(segments[2]).toBeCloseTo(.151,2);expect(segments[3]).toBeCloseTo(.149,2)}
 expect(g.events.filter(e=>e.name==="fail")).toHaveLength(1);g.dispose();
});
test("actual sloped deck supplies its tilted normal; edge coverage cannot fake a supporting plane",()=>{
 const g=new Game([["slope",0,0,20,60,0,.45,.105]],0);trigger(g,"a",170);
 expect(g.failure!.rest).not.toBeNull();expect(Math.abs(g.failure!.rest!.normal.z)).toBeGreaterThan(.05);
 const pose=rider(new T.Scene(),true);for(let i=0;i<FALL_TICKS;i++)g.step();const p=pose(g,g.tick/60+1.3,false,0);
 writeFileSync("evidence/natural-slope.json",JSON.stringify({rest:g.failure!.rest,contact:p.contact},null,2));console.log("slope",JSON.stringify({rest:g.failure!.rest,contact:p.contact}));expect(p.contact!.wheelAxisError).toBeLessThan(.001);expect(Math.abs(p.contact!.wheelGap!)).toBeLessThan(.001);
 expect(g.restPlane(10.4,0,2)).toBeNull();g.dispose()
});
test("missed edge stops quickly but the lower landing deck remains playable",()=>{
 const g=new Game([["edge",0,0,8,10,0,.45]],0);for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<400&&g.mode==="PLAYING";i++)g.step();
 expect(g.mode).toBe("FAILING");expect(g.failure!.quick).toBe(true);writeFileSync("evidence/natural-drop.json",JSON.stringify({tick:g.tick,age:g.age,position:g.pos,mode:g.mode,quick:g.failure!.quick}));console.log("drop",g.tick,g.pos.y,g.pos.z);expect(g.pos.y).toBeGreaterThan(-.65);expect(g.pos.y).toBeLessThan(.45);for(let i=0;i<EDGE_TICKS;i++)g.step();expect(g.mode).toBe("FAILED");g.dispose();
 const lower=new Game([["start",0,0,8,10,0,.45],["lower",0,16,8,22,-1,.45]],0);for(let i=0;i<20;i++)lower.step();lower.edges.push(["w",true]);for(let i=0;i<250&&lower.mode==="PLAYING";i++)lower.step();expect(lower.mode).toBe("PLAYING");expect(lower.pos.z).toBeGreaterThan(9);expect(lower.pos.y).toBeCloseTo(-.28,1);expect(lower.support).toBeGreaterThan(0);writeFileSync("evidence/natural-lower.json",JSON.stringify({lower:lower.pos,support:lower.support,mode:lower.mode}));lower.dispose()
});
test("both directions and freefall use finite transforms; unsupported disk never pretends to be grounded",()=>{for(const sign of [-1,1])for(const floor of [0,null]){
 const seed={lean:sign*50,leanV:sign*12,roll:9,spinStep:.09,yaw:.125,turn:sign*.8,speed:3.7,face:0,x:1,y:floor===0?.72:-.12,z:11,vx:.3,vy:floor===0?0:-3,vz:3.1,floor,quick:floor===null};
 for(let i=0;i<=(seed.quick?EDGE_TICKS:FALL_TICKS);i++){const m=fallMotion(seed,i);expect(Object.values(m).filter(x=>typeof x==="number").every(Number.isFinite)).toBe(true);expect(m.detach).toBeGreaterThanOrEqual(0);expect(m.detach).toBeLessThanOrEqual(1)}
 const end=fallMotion(seed,seed.quick?EDGE_TICKS:FALL_TICKS);expect(Math.sign(end.mouseX)).toBe(sign);expect(end.stable).toBe(floor===0);if(floor===0)expect(Math.abs(end.angle)).toBeCloseTo(Math.PI/2);else expect(end.wheelY).toBeLessThan(seed.y);
}});
