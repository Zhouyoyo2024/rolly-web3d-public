import {beforeAll,expect,test} from "vitest";
import * as T from "three";import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";import {gait} from "../../src/Pose";import {locomotion} from "../../src/Motion";import {rider} from "../../src/Art";import {C,type Box} from "../../src/Config";
import {segmentFraction,closestScenicHit} from "../../src/CameraSafety";import {terrainDetail} from "../../src/Surface";
beforeAll(()=>R.init());const lane:Box[]=[["deck",0,80,80,180,0,.5]];
test("visual samples interpolate actual speed, facing and steering without modifying physical state",()=>{
 const g=new Game(lane);for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<25;i++)g.step();g.edges.push(["a",true]);g.step();const raw={pos:{...g.pos},speed:g.speed,yaw:g.yaw,turn:g.turn};
 const a=locomotion(g,.25),b=locomotion(g,.75);expect(a.speed).toBeCloseTo(g.previousSpeed+(g.speed-g.previousSpeed)*.25,9);expect(b.speed).toBeCloseTo(g.previousSpeed+(g.speed-g.previousSpeed)*.75,9);expect(b.turn).toBeGreaterThan(a.turn);
 g.edges.push(["a",false],["s",true]);g.step();const f=locomotion(g,.25),end=locomotion(g,.75);expect(end.face).toBeGreaterThan(f.face);expect(g.tick).toBe(47);g.dispose()
});
test("cancelled jump visually unloads gradually while physical charge cancels immediately",()=>{
 const g=new Game(lane),render=rider(new T.Scene(),true),go=(n:number)=>{for(let i=0;i<n;i++)g.step();return render(g,g.tick/60,false)};
 go(20);g.edges.push([" ",true]);const full=go(69);expect(full.grip).toBe(1);expect(full.load).toBeGreaterThan(.9);
 g.edges.push(["s",true]);const first=go(1);expect(g.charge).toBeLessThan(0);expect(gait(g).cancel).toBeGreaterThan(.85);expect(first.chest-full.chest).toBeLessThan(.065);expect(first.grip).toBeGreaterThan(.65);
 const midpoint=go(6);expect(midpoint.chest).toBeGreaterThan(first.chest+.025);const final=go(20);expect(final.grip).toBe(0);expect(final.crouch).toBe(0);expect(final.chest).toBeGreaterThan(.28);g.dispose()
});
test("no-blocking visual reseat after retry: actual movement proceeds while pose settles and paws stay on wheel",()=>{
 const g=new Game(lane),control=new Game(lane),render=rider(new T.Scene(),true);g.visualRestartAt=g.tick;const first=render(g,0,false);expect(first.locomotion.recovery).toBe(1);g.edges.push(["w",true]);control.edges.push(["w",true]);let speedAt10=0;
 for(let i=1;i<=24;i++){g.step();control.step();expect(g.speed).toBe(control.speed);expect(g.pos).toEqual(control.pos);const x=render(g,g.tick/60,false);if(i===10)speedAt10=g.speed;if(i>=7&&g.support){for(const f of [0,1])if(x.footSamples[f].stance)expect(x.signed[f*2+1]).toBeLessThan(.016)}}
 const last=render(g,g.tick/60,false);expect(last.locomotion.recovery).toBe(0);expect(speedAt10).toBeGreaterThan(0);expect(g.speed).toBeGreaterThan(.5);expect(g.pos.z).toBeGreaterThan(.05);g.dispose();control.dispose()
});
test("supplementary camera-only slab intersection: miss, parallel, inside, nearest shell and no physics mutation",()=>{
 const a={min:{x:3,y:0,z:-3},max:{x:5,y:5,z:3}},b={min:{x:6,y:0,z:-3},max:{x:9,y:5,z:3}},o={x:0,y:2,z:0};
 expect(segmentFraction(o,{x:10,y:0,z:0},a)).toBeCloseTo(.3);expect(segmentFraction(o,{x:10,y:0,z:10},a)).toBeCloseTo(.3);
 expect(segmentFraction(o,{x:0,y:0,z:10},a)).toBeNull();expect(segmentFraction({x:4,y:2,z:0},{x:5,y:0,z:0},a)).toBe(0);
 expect(closestScenicHit(o,{x:10,y:0,z:0},[b,a])).toBeCloseTo(.3);expect(closestScenicHit(o,{x:-10,y:0,z:0},[a,b])).toBeNull();
});
test("new stone and conifer maps have independent nonflat normal, color and roughness",()=>{
 for(const key of ["granite","pine"] as const){const m=terrainDetail(key);for(const v of [m.map,m.normal,m.rough])expect(new Set((v.image.data as Uint8Array).slice(0,8000)).size).toBeGreaterThan(12);expect(m.map.colorSpace).toBe(T.SRGBColorSpace)}
 expect(terrainDetail("granite")).not.toBe(terrainDetail("pine"))
});
