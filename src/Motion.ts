// Visual rig only. Phase is distance along the *actual* rolling rind, never wall
// clock or keyboard-repeat. A paw on the rind follows a material point until
// toe-off; the other swings back above the surface.
import { C,clamp } from "./Config";
import { GEO } from "./Pose";
import type { Game } from "./Game";
const sat=(x:number)=>Math.max(0,Math.min(1,x));
export const ease=(a:number,b:number,x:number)=>{const f=sat((x-a)/(b-a));return f*f*(3-2*f)};
const fract=(x:number)=>x-Math.floor(x);
export const STRIDE=.81, DUTY=.60;
export interface Locomotion {
  phase:number; roll:number; speed:number; amount:number; run:number;
  face:number; brake:number; turn:number; bank:number; weight:number; slip:number;
  skid:number; bounce:number; acceleration:number; steerRate:number; recovery:number; posture:"idle"|"walk"|"run"|"brake"|"skid";
}
export function locomotion(g:Game,alpha=1):Locomotion{
  const f=g.failure,roll=f?.roll??g.roll-g.spinStep*(1-alpha);
  const lerp=(prev:number,next:number)=>next-(next-prev)*(1-alpha);
  const speed=f?.speed??lerp(g.previousSpeed,g.speed),face=ease(0,C.turn,f?.face??lerp(g.previousFace,g.face))*Math.PI,brake=face/Math.PI;
  const omega=(f?.spinStep??g.spinStep)/C.dt;
  const travel=Math.abs(omega)*C.r;
  const skid=f?0:g.spinning?ease(0,1.15,Math.abs(g.turn)):0;
  const v=f?{x:f.vx,z:f.vz}:g.velocity,yaw=f?.yaw??g.yaw;
  const lateral=v.x*Math.cos(yaw)-v.z*Math.sin(yaw);
  const slip=clamp(lateral/2.5);
  const turn=clamp((f?.turn??lerp(g.previousTurn,g.turn))*(.24+.70*speed/C.max),1);
  const actualLean=f?.lean??lerp(g.previousLean,g.lean);
  const acceleration=f?0:clamp((g.speed-g.previousSpeed)/C.dt,6)/6;
  const steerRate=f?0:clamp((g.turn-g.previousTurn)/C.dt,5)/5;
  const recovery=!f&&g.visualRestartAt!==null?1-ease(0,20,Math.max(0,g.tick-g.visualRestartAt-(1-alpha))):0;
  const amount=ease(.025,.62,travel)*(1-.69*skid);
  const run=ease(1.15,4.1,travel);
  const phase=roll/STRIDE;
  // Loading the inside leg, and then unweighting it, mimics a runner's
  // centre-of-mass adjustment. The head counter-rotates separately.
  const bank=clamp(-.080*turn-.0019*actualLean+.047*slip,.20);
  const weight=clamp(.028*turn+.0007*actualLean-.018*slip,.058);
  // The body's forward drive and side-to-side load follow the two actual
  // support steps per rolling cycle; no independent out-of-phase sine bob.
  const bounce=(.5-.5*Math.cos(phase*Math.PI*4))*amount;
  const posture=skid>.05?"skid":brake>.1?"brake":travel<.12?"idle":run>.38?"run":"walk";
  return {phase,roll,speed,amount,run,face,brake,turn,bank,weight,slip,skid,bounce,acceleration,steerRate,recovery,posture};
}
export interface Step {x:number;y:number;z:number;theta:number;swing:number;stance:boolean;lift:number;wheelTheta:number;phase:number;nx:number;ny:number;nz:number}
export function stepFoot(m:Locomotion,side:number):Step{
  const phase=fract(m.phase+(side<0?.5:0)),stance=phase<DUTY,u=(phase-DUTY)/(1-DUTY);
  // During stance d(theta)/d(roll)=1 (at normal running amplitude).
  // Both ends of the recovery arc match stance velocity in a cubic
  // Hermite curve, to avoid a mechanically sharp reversal at toe-off.
  const half=STRIDE*DUTY*.5;
  let a=(phase-DUTY*.5)*STRIDE;
  if(!stance){const t=sat(u),t2=t*t,t3=t2*t;
    a=(2*t3-3*t2+1)*half+(t3-2*t2+t)*STRIDE*(1-DUTY)+(-2*t3+3*t2)*(-half)+(t3-t2)*STRIDE*(1-DUTY);
  }
  const c=Math.cos(m.face),s=Math.sin(m.face);
  const tread=GEO.tread+GEO.sole-.0015;
  const lift=stance?0:Math.pow(Math.sin(Math.PI*sat(u)),2)*(.050+.038*m.run)*m.amount;
  const width=.105+.016*m.run+.026*m.skid+.017*Math.abs(m.turn);
  // During the physical half-turn for braking, both feet re-seat laterally on
  // the cylinder. Project their centres onto the same circular support surface
  // in wheel coordinates, including while the mouse's facing changes.
  const x=side*width+m.weight*.13;
  const z=tread*Math.sin(a*m.amount*c);
  const wz=-x*s+z*c,wy=Math.sqrt(Math.max(.05,tread*tread-wz*wz));
  const wheelTheta=Math.atan2(wz,wy),normalX=-s*Math.sin(wheelTheta),normalZ=c*Math.sin(wheelTheta);
  return {x:x+normalX*lift,y:wy-C.r+Math.cos(wheelTheta)*lift,z:z+normalZ*lift,
    theta:wheelTheta*c,swing:stance?0:Math.sin(Math.PI*sat(u)),stance:stance||m.amount<.025,lift,wheelTheta,phase,nx:normalX,ny:Math.cos(wheelTheta),nz:normalZ};
}
export function armDrive(m:Locomotion,side:number,foot:Step){
  // Contralateral pendulum with a bent elbow; unlike the V6 arm oscillation,
  // extension follows the opposite leg and the two shoulders counter-rotate.
  const pendulum=Math.sin((foot.phase-.25)*2*Math.PI)*m.amount*Math.cos(m.face);
  const out=.053*Math.abs(m.turn)+.075*m.skid+.022*Math.abs(m.slip)+.018*Math.abs(m.steerRate)+.024*m.recovery,outer=side*m.turn<0?1:.42;
  return {x:side*(.184+.023*m.run+out*outer),y:.245+.035*m.run+.022*Math.abs(pendulum)+.030*m.brake+.050*m.skid,
    z:.054-.122*pendulum*(.74+.26*m.run)+.044*m.brake-.016*m.acceleration,pendulum};
}
