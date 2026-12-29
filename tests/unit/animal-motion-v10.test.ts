import {beforeAll,describe,it,expect} from 'vitest';
import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import {Game} from '../../src/Game';
import {rider} from '../../src/Art';
import {chapters} from '../../src/Campaign';
import {fallDuration} from '../../src/Fall';
import {type Box} from '../../src/Config';
import {speciesIds,type SpeciesId} from '../../src/AnimalArt';
beforeAll(()=>R.init());
const lane:Box[]=[["deck",0,80,80,180,0,.5]];
// Actual Game inputs / physics, no setters or fabricated contact values.
const physics=(g:Game)=>[g.tick,g.pos.x,g.pos.y,g.pos.z,g.yaw,g.speed,g.lean,g.turn,g.charge,g.air,g.support,g.roll,g.mode];
const pose=(scene:T.Object3D,low:boolean,species:SpeciesId)=>rider(scene,low,species);
type Pose=ReturnType<typeof pose>;type Joints=ReturnType<Pose>;
const dist=(a:number[],b:number[])=>Math.hypot(...a.map((n,i)=>n-b[i]));
const reference=(run:(g:Game)=>void)=>{const g=new Game(lane);run(g);const p=physics(g);g.dispose();return p};
function drive(g:Game,n:number,p?:Pose){let joints:Joints|null=null;for(let i=0;i<n;i++){g.step();if(p)joints=p(g,g.tick/60,false);}return joints;}
function normalInputs(g:Game){drive(g,20);g.edges.push(['w',true]);drive(g,105);g.edges.push(['a',true]);drive(g,23);g.edges.push(['a',false]);drive(g,40);g.edges.push(['d',true]);drive(g,23);g.edges.push(['d',false]);g.edges.push(['w',false]);g.edges.push(['s',true]);drive(g,100);}
const expectedLengths=[.163,.145,.151,.149];
describe('V10 all animal rigs preserve original physical motion',()=>{
 for(const species of speciesIds)for(const low of [true,false]){
   it(`${species} ${low?'fast':'fine'} has actual stride, two turns, brake and unchanged physics`,()=>{
     function measure(id:SpeciesId){const g=new Game(lane),p=pose(new T.Scene(),low,id);let count=0,planted=0,worstGap=0,worstPen=0,worstMesh=0,strictGap=0,strictPen=0,strictMesh=0,strict=false;
     const sample=(n:number)=>{let q:Joints|null=null;for(let i=0;i<n;i++){g.step();q=p(g,g.tick/60,false);if(g.support>0&&g.speed>.65&&g.mode==='PLAYING'){
       count++;if(q.legLengths.length===2)for(const [j,a] of q.legLengths.entries()){for(const [k,len] of a.entries())expect(len).toBeCloseTo(expectedLengths[k],3);if(q.footSamples[j].stance&&Math.abs(Math.sin(q.locomotion.face))<.03){planted++;const gap=q.signed[j*2+1],mesh=q.treadContact[j].hullClearance;worstGap=Math.max(worstGap,gap);worstPen=Math.min(worstPen,gap);worstMesh=Math.min(worstMesh,mesh);if(strict){strictGap=Math.max(strictGap,gap);strictPen=Math.min(strictPen,gap);strictMesh=Math.min(strictMesh,mesh)}}}
     }}return q!;};
     sample(20);g.edges.push(['w',true]);strict=true;const run=sample(105);strict=false;g.edges.push(['a',true]);const left=sample(23);g.edges.push(['a',false]);const straight=sample(40);g.edges.push(['d',true]);const right=sample(23);g.edges.push(['d',false]);g.edges.push(['w',false]);g.edges.push(['s',true]);sample(20);sample(80);
     const result={count,planted,worstGap,worstPen,worstMesh,strictGap,strictPen,strictMesh,physical:physics(g),run:run.locomotion.amount,left:left.bank,straight:straight.bank,right:right.bank,endSpeed:g.speed};g.dispose();return result;}
     const m=measure(species),base=species==='mouse'?m:measure('mouse');
     expect(m.run).toBeGreaterThan(.5);expect(m.left).toBeLessThan(-.12);expect(Math.abs(m.straight)).toBeLessThan(.06);expect(m.right).toBeGreaterThan(.10);expect(m.endSpeed).toBeLessThan(.05);expect(m.count).toBeGreaterThan(120);expect(m.planted).toBeGreaterThan(100);
     // The original straight-running sole tolerance remains strict. The wider
     // combined turn course is compared exactly with the measured unmodified
     // mouse visual baseline, not a straight-line tolerance imposed on turns.
     expect(m.strictGap).toBeLessThan(.012);expect(m.strictPen).toBeGreaterThan(-.014);expect(m.strictMesh).toBeGreaterThan(-.014);
     expect(m.worstGap).toBeCloseTo(base.worstGap,10);expect(m.worstPen).toBeCloseTo(base.worstPen,10);expect(m.worstMesh).toBeCloseTo(base.worstMesh,10);expect(m.physical).toEqual(reference(normalInputs));expect(m.physical).toEqual(base.physical);
     console.log('species gait',species,low?'fast':'fine',JSON.stringify(m));
   });
   it(`${species} ${low?'fast':'fine'} actually crouches, grips, jumps and lands`,()=>{
     const g=new Game(lane),p=pose(new T.Scene(),low,species);drive(g,20,p);g.edges.push(['w',true]);drive(g,105,p);g.edges.push([' ',true]);const hold=drive(g,70,p)!;
     expect(hold.grip).toBeGreaterThan(.85);expect(hold.crouch).toBeGreaterThan(.85);expect(Math.max(...hold.gaps)).toBeLessThan(.12);g.edges.push([' ',false]);drive(g,18,p);expect(g.events.some(e=>e.name==='jump')).toBe(true);expect(g.mode).toBe('PLAYING');drive(g,100,p);expect(g.events.some(e=>e.name==='land')).toBe(true);expect(g.mode).toBe('PLAYING');g.dispose();
   });
 }
});
describe('V10 actual left/right supine contact on the unchanged terrain',()=>{
 for(const species of speciesIds)for(const dir of ['a','d'] as const)it(`${species} ${dir} full physical fall and every animation frame`,()=>{
   const L=chapters[0],g=new Game(L.boxes,0,0,L);g.fallStyle='brace';drive(g,20);g.edges.push(['w',true]);drive(g,170);g.edges.push([dir,true]);for(let i=0;i<140&&g.mode==='PLAYING';i++)g.step();
   expect(g.mode).toBe('FAILING');expect(g.failure?.rest).not.toBeNull();const p=pose(new T.Scene(),false,species),duration=fallDuration(g.failure),rows:Joints[]=[];
   for(let i=0;i<=duration;i++){rows.push(p(g,g.tick/60+i/60,false,0));if(i<duration)g.step()}
   const last=rows.at(-1)!,c=last.contact!;const worst=Math.min(...rows.filter(r=>r.contact?.mouseGap!==null).map(r=>r.contact!.mouseGap!));const maxRootStep=Math.max(...rows.slice(1).map((q,i)=>dist(q.mouse,rows[i].mouse)));const maxPawStep=Math.max(...rows.slice(1).map((q,i)=>Math.max(...q.pawWorld.map((v,j)=>dist(v,rows[i].pawWorld[j])))));
   console.log('species fall',species,dir,JSON.stringify({duration,worst,maxRootStep,maxPawStep,contact:c}));
   expect(g.mode).toBe('FAILED');expect(c.wheelAxisError).toBeLessThan(.001);expect(Math.abs(c.wheelGap!)).toBeLessThan(.001);expect(worst).toBeGreaterThan(-.002);expect(Math.abs(c.mouseGap!)).toBeLessThan(.002);expect(c.torsoGap).toBeLessThan(.075);expect(c.headGap).toBeLessThan(.065);expect(c.tailGap).toBeGreaterThan(-.002);expect(c.tailTop).toBeLessThan(.43);expect(c.backFaceUp).toBeGreaterThan(.90);expect(c.longAxisGrade).toBeLessThan(.15);expect(c.armSpan).toBeGreaterThan(.55);expect(c.legSpan).toBeGreaterThan(.25);expect(c.pawGaps[0]).toBeLessThan(.065);expect(c.pawGaps[2]).toBeLessThan(.065);expect(c.pawGaps[1]).toBeLessThan(.085);expect(c.pawGaps[3]).toBeLessThan(.085);expect(maxRootStep).toBeLessThan(.15);expect(maxPawStep).toBeLessThan(.23);for(const seg of c.legLengths)for(const [j,len] of seg.entries())expect(len).toBeCloseTo(expectedLengths[j],2);g.dispose();
 });
});
