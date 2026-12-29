import {C} from "./Config";
import type {Game} from "./Game";
const sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(a:number,b:number,v:number)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t)};
function since(g:Game,kind:string){for(let i=g.events.length-1;i>=0;i--){const e=g.events[i];if(e.name===kind)return g.tick-e.tick}return 99999}
// Kinematic animation only. The rigidbody, collision envelope and input timing do not depend on pose.
export function gait(g:Game){
 const held=g.charge>=0, age=held?g.tick-g.start:0,q=held?g.q:0,jAge=g.jump?since(g,"jump"):9999,lAge=!g.jump&&!held?since(g,"land"):9999;
 const rec=lAge<24?1-smooth(6,24,lAge):0,release=g.jump?Math.sin(Math.PI*sat((jAge+.2)/11)):0;
 // Cancelling a held jump used to switch a fully flattened mouse to an
 // upright one in a single physics tick. Release only visual loading over
 // 0.20 s; physical cancellation, braking and the next jump remain instant.
 const c=g.visualCancelled,cAge=c?g.tick-c.tick:99999;
 const cancel=!held&&!g.jump&&c&&cAge<12?1-smooth(0,12,cAge):0;
 const cs=cancel&&c?smooth(0,6,c.age)*cancel:0,cg=cancel&&c?smooth(6.1,11,c.age)*(1-smooth(0,8,cAge)):0,cl=cancel&&c?smooth(.01,1,c.charge/C.full)*cancel:0;
 const squash=held?smooth(0,6,age):g.jump?1-.21*release:Math.max(.79*rec,cs);
 const grip=held?smooth(6.1,11,age):g.jump?1:Math.max(rec,cg);
 const load=held?smooth(.01,1,q):g.jump?.60+(.32*release):Math.max(rec*.74,cl);
 const impact=lAge<22?(1-smooth(0,18,lAge))*smooth(-2,3,lAge):0;
 return {squash,grip,load,release,impact,rec,q,held,age,jAge,lAge,cancel};
}
export const GEO={tread:.724,face:.258,handR:.039,sole:.033,physics:C.r};
export function handContact(s:number,load:number,roll:number,release:number){
 // Finger pads grip the near shoulder of the lateral face; small opposing re-grips
 // allow the wheel to continue revolving without either paw orbiting the axle.
 const a=.36+.115*load+.035*release+.012*Math.sin(roll*2+s*.8),r=.694-.009*load;
 return {x:s*(GEO.face+GEO.handR-.0023),y:r*Math.cos(a)-C.r,z:r*Math.sin(a),a};
}
export function footContact(s:number,load:number,roll:number,release:number){
 const a=-.28-.105*load-.083*release+.014*Math.sin(roll*2+s),r=GEO.tread+GEO.sole-.002;
 return {x:s*(.136+.015*load),y:r*Math.cos(a)-C.r,z:r*Math.sin(a),a};
}
