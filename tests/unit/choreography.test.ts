import {mkdirSync,writeFileSync} from "node:fs";
import {beforeAll,expect,test} from "vitest";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {rider} from "../../src/Art";
import {fallDuration,EDGE_TICKS} from "../../src/Fall";
import {choreography,track,type FallStyle} from "../../src/FallChoreo";
import {chapters} from "../../src/Campaign";
beforeAll(()=>R.init());
const reportDir=process.env.ROLLY_CHOREO_OUT||"evidence/choreography";mkdirSync(reportDir,{recursive:true});
const norm=(a:number[],b:number[])=>Math.hypot(...a.map((x,i)=>x-b[i]));
for(const style of ["classic","roll","brace"] as const)for(const dir of ["a","d"] as const)test(style+" "+dir+" actual physical trigger and all poses",()=>{
 const L=chapters[0],g=new Game(L.boxes,0,0,L);g.fallStyle=style;
 for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<170;i++)g.step();g.edges.push([dir,true]);for(let i=0;i<140&&g.mode==="PLAYING";i++)g.step();
 expect(g.mode).toBe("FAILING");expect(g.failure!.style).toBe(style);expect(g.failure!.rest).not.toBeNull();const duration=fallDuration(g.failure);
 const pose=rider(new T.Scene(),true),rows:ReturnType<typeof pose>[]=[];for(let i=0;i<=duration;i++){const p=pose(g,g.tick/60+i/60,false,0);rows.push(p);if(i<duration)g.step()}
 const q=rows.at(-1)!,c=q.contact!;const metrics={duration,seed:g.failure,
   maxRootStep:Math.max(...rows.slice(1).map((p,i)=>norm(p.mouse,rows[i].mouse))),
   maxHeadStep:Math.max(...rows.slice(1).map((p,i)=>norm(p.headWorld,rows[i].headWorld))),
   maxPawStep:Math.max(...rows.slice(1).map((p,i)=>Math.max(...p.pawWorld.map((v,j)=>norm(v,rows[i].pawWorld[j]))))),
   minGap:Math.min(...rows.filter(r=>r.contact!.mouseGap!==null).map(r=>r.contact!.mouseGap!)),
   minSeparatedClearance:Math.min(...rows.slice(Math.ceil(duration*.44)).map(r=>r.contact!.meshClearance)),
   final:c,rows};
 writeFileSync(reportDir+"/"+style+"-"+dir+".json",JSON.stringify(metrics,null,2));
 console.log(style,dir,JSON.stringify({...metrics,rows:undefined}));
 expect(g.mode).toBe("FAILED");expect(c.wheelAxisError).toBeLessThan(.001);expect(Math.abs(c.wheelGap!)).toBeLessThan(.001);
 expect(metrics.minGap).toBeGreaterThan(-.002);expect(metrics.minSeparatedClearance).toBeGreaterThan(.02);
 expect(metrics.maxRootStep).toBeLessThan(.15);expect(metrics.maxHeadStep).toBeLessThan(.18);expect(metrics.maxPawStep).toBeLessThan(.23);
 expect(Math.abs(c.mouseGap!)).toBeLessThan(.002);expect(c.torsoGap).toBeLessThan(.075);expect(c.tailTop).toBeLessThan(.43);
 if(style==="brace"){expect(c.backFaceUp).toBeGreaterThan(.90);expect(c.longAxisGrade).toBeLessThan(.15);expect(c.armSpan).toBeGreaterThan(.55);expect(c.legSpan).toBeGreaterThan(.25);expect(c.headGap).toBeLessThan(.065);expect(c.pawGaps[0]).toBeLessThan(.065);expect(c.pawGaps[2]).toBeLessThan(.065);expect(c.pawGaps[1]).toBeLessThan(.085);expect(c.pawGaps[3]).toBeLessThan(.085);}

 for(const segments of c.legLengths){expect(segments[0]).toBeCloseTo(.163,2);expect(segments[1]).toBeCloseTo(.145,2);expect(segments[2]).toBeCloseTo(.151,2);expect(segments[3]).toBeCloseTo(.149,2)}
 expect(g.events.filter(e=>e.name==="fail")).toHaveLength(1);g.dispose();
});
test("animation trajectories have continuous slopes at authored intermediate knots",()=>{
 const points=[[0,0],[.4,1],[.6,.6],[1,.8]] as const;
 for(const time of [.4,.6]){const e=1e-5,left=(track(time,points)-track(time-e,points))/e,right=(track(time+e,points)-track(time,points))/e;expect(Math.abs(left-right)).toBeLessThan(.004)}
 for(const style of ["roll","brace"] as const)for(let i=0;i<=100;i++)expect(Object.values(choreography(style,i/100)).filter(x=>typeof x==="number").every(Number.isFinite)).toBe(true);
});
test("style selection never delays quick retry on falling off an edge",()=>{
 for(const style of ["classic","roll","brace"] as FallStyle[]){const L=chapters[0],g=new Game(L.boxes,0,0,L);g.fallStyle=style;for(let i=0;i<20;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<400&&g.mode==="PLAYING";i++)g.step();expect(g.failure!.quick).toBe(true);expect(fallDuration(g.failure)).toBe(EDGE_TICKS);g.dispose()}
});
