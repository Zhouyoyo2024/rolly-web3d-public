import {C} from "./Config";
import {choreography,type FallStyle} from "./FallChoreo";
export const FALL_TICKS=78, EDGE_TICKS=16;
const sat=(x:number)=>Math.max(0,Math.min(1,x));
export const smooth=(a:number,b:number,x:number)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export type Vec3={x:number;y:number;z:number};
export interface GroundPlane {point:Vec3;normal:Vec3;coverage?:number}
export interface FallSeed {lean:number;leanV:number;roll:number;spinStep:number;yaw:number;turn:number;speed:number;face:number;x:number;y:number;z:number;vx:number;vy:number;vz:number;floor:number|null;ground?:GroundPlane|null;rest?:GroundPlane|null;quick?:boolean;style?:FallStyle}
export function warningBand(lean:number,was:boolean){return Math.abs(lean)>=(was?35:C.warn)}
export const fallDuration=(s:FallSeed|null|undefined)=>s?.quick?EDGE_TICKS:(s?.rest&&s.style==="roll"?92:s?.rest&&s.style==="brace"?88:FALL_TICKS);
// Keep the result of the physical step immutable. Render a momentum-driven, contact-resolved follow-through.
// Tilt finishes exactly perpendicular to the wheel axle (parallel to the support surface).
export function fallMotion(s:FallSeed, ticks:number){
 const duration=fallDuration(s),seconds=Math.min(s.quick?duration:FALL_TICKS,Math.max(0,ticks))*C.dt,t=sat(ticks/(s.quick?duration:FALL_TICKS));
 const candidate=s.rest&&!s.quick&&(s.style==="roll"||s.style==="brace")?choreography(s.style,sat(ticks/duration)):null;
 const sign=Math.sign(s.lean)||Math.sign(s.turn)||1,initial=-s.lean*.009;
 const stable=s.rest!==undefined?s.rest!==null:s.floor!==null&&!s.quick;
 const rot=smooth(0,.67,t),settle=smooth(.66,1,t),detach=smooth(.08,.80,t);
 // Damped roll onto the broad face, with a tiny bounded compression/release before full rest.
 const recoil=.025*Math.sin((t-.67)*Math.PI*7)*smooth(.62,.70,t)*(1-settle);
 const tiltBlend=rot*(1-recoil);
 const angle=mix(initial,-sign*(stable?Math.PI/2:1.36),rot)-s.leanV*.009*seconds*Math.exp(-seconds*7)*(1-rot)+sign*recoil;
 const travel=(1-Math.exp(-seconds*6.8))/6.8;
 const sideways= Math.sin(s.yaw),sideX=Math.cos(s.yaw),sideZ=-sideways;
 const wheelX=s.x+s.vx*travel-sign*sideX*.13*detach,wheelZ=s.z+s.vz*travel-sign*sideZ*.13*detach;
 // Exact geometric support is solved in the renderer against the selected ground plane.
 const radius=.724,half=.262;
 const support=radius*Math.abs(Math.cos(angle))+half*Math.abs(Math.sin(angle));
 const initialSupport=radius*Math.abs(Math.cos(initial))+half*Math.abs(Math.sin(initial));
 const baseFloor=s.floor??s.y-initialSupport;
 const wheelY=stable?baseFloor+support+(s.y-baseFloor-initialSupport)*(1-rot):
   s.y+Math.max(-7.5,s.vy)*seconds*.70-2.8*seconds*seconds;
 // The mouse leaves the wheel on its falling side, braces first, then tucks hips and knees.
 const launch=smooth(.06,.52,t),plant=smooth(.13,.64,t),rest=smooth(.58,.98,t);
 const mouseX=mix(-Math.sin(initial)*C.r,sign*1.12,launch);
 const mouseY=stable?mix(Math.cos(initial)*C.r,.245+baseFloor-wheelY,plant)+.040*Math.sin(Math.PI*plant):
   mix(Math.cos(initial)*C.r,-.05,detach);
 const mouseZ=mix(0,-.24,detach);
 const mouseTilt=mix(initial,-sign*1.52,smooth(.04,.77,t))+sign*.045*Math.sin((t-.72)*Math.PI*6)*smooth(.64,.74,t)*(1-settle);
 const anim=candidate;
 const blend=anim?smooth(.025,.36,anim.t):detach;
 // Separate hips trajectory from wheel roll. Heights end near the terrain;
 // actual mesh support and the paw constraints resolve small residual gaps.
 const cx=anim?mix(-Math.sin(initial)*C.r,sign*(anim.style==="roll"?1.17:1.21),anim.x):mouseX;
 const cy=anim?baseFloor-wheelY+mix(.17,s.y-baseFloor+Math.cos(initial)*C.r,anim.h):mouseY;
 const ct=anim?mix(initial,-sign*(anim.style==="roll"?1.48:1.56),anim.tilt):mouseTilt;
 return {t:anim?.t??t,sign,detach:blend,settle:anim?smooth(.74,1,anim.t):settle,angle,tiltBlend,stable,wheelX,wheelY,wheelZ,
   yaw:s.yaw+s.turn*travel*.36,spin:s.roll+s.spinStep*60*travel,
   mouseX:cx,mouseY:cy,mouseZ:anim?anim.z:mouseZ,mouseTilt:ct,candidate,reach:anim?anim.spread:smooth(.04,.30,t)*(1-.78*smooth(.36,.78,t)),
   brace:anim?anim.brace:smooth(.08,.38,t)*(1-smooth(.46,.88,t)),plant:anim?anim.ground:plant,rest:anim?smooth(.70,1,anim.t):rest,curl:anim?anim.tuck:smooth(.16,.62,t),
   impact:anim?anim.squish:smooth(.44,.58,t)*(1-smooth(.62,.82,t))};
}

