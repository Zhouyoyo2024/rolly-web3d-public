import {beforeAll,expect,test} from "vitest";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";
import {rider} from "../../src/Art";
import {locomotion,stepFoot,armDrive,STRIDE,DUTY} from "../../src/Motion";
import {C,type Box} from "../../src/Config";
import {chapters} from "../../src/Campaign";
beforeAll(()=>R.init());
const lane:Box[]=[["deck",0,80,80,180,0,.5]];
const modulo=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
test("roll-locked planted paws follow material points, alternate, and swing continuously at both stance boundaries",()=>{
 const g=new Game(lane);g.support=2;g.speed=4;g.spinStep=.095;const base=locomotion(g);
 let count=0;for(let a=0;a<8;a+=.003){
  const p={...base,amount:1,face:0,phase:a/STRIDE};
  const l=stepFoot(p,-1),r=stepFoot(p,1);expect(l.stance||r.stance).toBe(true);
  for(const s of [-1,1]){
   const f=stepFoot(p,s),n=stepFoot({...p,phase:(a+.00001)/STRIDE},s);
   if(f.stance&&n.stance){expect((n.wheelTheta-f.wheelTheta)/.00001).toBeCloseTo(1,5);count++}
   expect(Math.hypot(f.nx,f.ny,f.nz)).toBeCloseTo(1);
   expect(Math.abs(n.z-f.z)).toBeLessThan(.00005);
  }
 }
 expect(count).toBeGreaterThan(2500);g.dispose()
});
test("forelimbs counter-swing in phase with the opposite leg; not synchronized same-side flailing",()=>{
 const g=new Game(lane);g.speed=3.5;g.spinStep=.08;g.support=2;
 const m=locomotion(g);let count=0;
 for(let i=0;i<100;i++){
  const p={...m,amount:1,phase:i/100},l=stepFoot(p,-1),r=stepFoot(p,1),lh=armDrive(p,-1,l),rh=armDrive(p,1,r);
  expect(lh.pendulum+rh.pendulum).toBeCloseTo(0,8);
  if(l.z*r.z<0&&Math.abs(l.z-r.z)>.1){const delta=(lh.z-rh.z)*(l.z-r.z);if(delta<0)count++}
 }
 expect(count).toBeGreaterThan(20);g.dispose()
});
test("measured actual geometry on the rolling wheel: fixed bone lengths, sole contact and no foot teleport",()=>{
 const g=new Game(lane),pose=rider(new T.Scene(),true);let steps=0,planted=0,walked=0,ran=0,worstGap=0,worstPen=0,worstSlip=0,worstMesh=0,prior:ReturnType<typeof pose>|null=null;
 for(let i=0;i<330;i++){
   if(i===20)g.edges.push(["w",true]);if(i===190){g.edges.push(["w",false]);g.edges.push(["s",true])}if(i===284)g.edges.push(["s",false]);g.step();
   const p=pose(g,g.tick/60,false);
   if(g.speed>.65&&g.support>0&&g.mode==="PLAYING"){
    steps++;if(p.locomotion.posture==="walk")walked++;if(p.locomotion.posture==="run")ran++;
    for(const [j,v] of p.legLengths.entries()){
     for(const [k,t] of [.163,.145,.151,.149].entries())expect(v[k]).toBeCloseTo(t,3);
     if(p.footSamples[j].stance&&Math.abs(Math.sin(p.locomotion.face))<.03){
      planted++;worstGap=Math.max(worstGap,p.signed[j*2+1]);worstPen=Math.min(worstPen,p.signed[j*2+1]);worstMesh=Math.min(worstMesh,p.treadContact[j].hullClearance);
     }
     if(prior&&p.footSamples[j].stance&&prior.footSamples[j].stance&&p.locomotion.amount>.9999&&prior.locomotion.amount>.9999&&Math.abs(p.locomotion.face)<.01&&Math.abs(prior.locomotion.face)<.01){
      worstSlip=Math.max(worstSlip,Math.abs(modulo(p.treadContact[j].theta-prior.treadContact[j].theta-(p.locomotion.roll-prior.locomotion.roll))));
     }
    }
   }
   prior=p
 }
 console.log("real dry gait",JSON.stringify({steps,planted,walked,ran,worstGap,worstPen,worstSlip,worstMesh}));
 expect(steps).toBeGreaterThan(160);expect(planted).toBeGreaterThan(170);expect(walked).toBeGreaterThan(12);expect(ran).toBeGreaterThan(25);
 expect(worstGap).toBeLessThan(.012);expect(worstPen).toBeGreaterThan(-.014);expect(worstMesh).toBeGreaterThan(-.014);expect(worstSlip).toBeLessThan(.035);g.dispose()
});
test("braking turns the actor, left/right turns bank and shift weight, and releasing steering recovers",()=>{
 const g=new Game(lane),pose=rider(new T.Scene(),false);
 const go=(n:number)=>{for(let i=0;i<n;i++)g.step();return pose(g,g.tick/60,false)};
 go(20);g.edges.push(["w",true]);go(105);
 g.edges.push(["a",true]);const left=go(23);expect(left.locomotion.turn).toBeGreaterThan(.2);expect(left.bank).toBeLessThan(-.12);expect(left.weightX).toBeGreaterThan(.012);
 g.edges.push(["a",false]);const straight=go(40);expect(Math.abs(straight.bank)).toBeLessThan(.06);
 g.edges.push(["d",true]);const right=go(23);expect(right.bank).toBeGreaterThan(.10);expect(right.weightX).toBeLessThan(-.012);
 g.edges.push(["d",false]);g.edges.push(["w",false]);g.edges.push(["s",true]);const braking=go(20);expect(braking.locomotion.face).toBeGreaterThan(3.10);expect(braking.locomotion.posture).toBe("brake");go(80);expect(g.speed).toBeLessThan(.05);g.edges.push(["s",false]);const idle=go(35);expect(idle.locomotion.face).toBe(0);expect(idle.locomotion.amount).toBeLessThan(.03);g.dispose()
});
test("snow spin visibly braces arms and feet, then resumes a physical stride",()=>{
 const g=new Game(chapters[8].boxes,8,3.98,chapters[8]),pose=rider(new T.Scene(),true);
 g.support=2;g.edges.push(["w",true],["a",true]);let skid=false,skidSpan=0,last:ReturnType<typeof pose>|null=null;
 for(let i=0;i<130;i++){g.step();const p=pose(g,g.tick/60,false);if(p.locomotion.posture==="skid"){skid=true;skidSpan=Math.max(skidSpan,p.armSpan)}if(skid){g.edges.push(["w",false],["a",false],["s",true])}last=p}
 expect(skid).toBe(true);expect(skidSpan).toBeGreaterThan(.47);expect(g.mode).toBe("PLAYING");g.edges.push(["s",false]);for(let i=0;i<80;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<70;i++)g.step();
 last=pose(g,g.tick/60,false);expect(last.locomotion.skid).toBe(0);expect(last.locomotion.amount).toBeGreaterThan(.5);g.dispose()
});
