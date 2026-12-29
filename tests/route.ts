import {adventurePilot} from "./adventure-route";
import {chapters,switchbackX} from "../src/Campaign";
import {gateSchedule,icePathX,sweeperX,surfaceAt} from "../src/Themes";
// Input-only autopilot used as an accessibility-style regression fixture. No state setter.
export type View = {chapter:number,tick:number,mode:string,position:{x:number;y:number;z:number},speed:number,yaw:number,velocity?:{x:number;y:number;z:number};rareCollected?:boolean};
export function pilot(chapter:number){
 if(chapter>=13)return adventurePilot(chapter);
 if(chapter>=7)return themedPilot(chapter);
 const state={gate:0,wait:false,go:false};const jumps=chapter===1?[[6.68,10.92]]:chapter===4?[[6.68,10.92],[27.65,33.15]]:chapter===6?[[6.68,10.92],[34.68,40.05],[51.6,57.06]]:[];
 return (v:View)=>{const {x,z}=v.position;const out=new Set<string>();out.add("w");
 if(jumps.some(([a,b])=>z>=a&&z<b))out.add(" ");
 if(chapter===5){
  const look=2.65,xTarget=switchbackX(z+look),aim=Math.max(-.65,Math.min(.65,Math.atan2(xTarget-x,look))),err=Math.atan2(Math.sin(aim-v.yaw),Math.cos(aim-v.yaw));
  if(z>5&&z<52&&v.speed>2.65)out.delete("w");
  if(Math.abs(err)>.34&&v.speed>2.75){out.delete("w");out.add("s")}
  if(err>.032)out.add("a");if(err<-.032)out.add("d");
 }
 if(chapter===2||chapter===4||chapter===6){const way=chapter!==2?0:z<13?1.75:z<15.9?1.55:z<31.8?-1.85:-1.6;
 if(chapter===2&&z>13&&z<33&&v.speed>2.85)out.delete("w");
 const aim=Math.max(-.53,Math.min(.53,(way-x)*.42));const err=aim-v.yaw;
 if(Math.abs(err)>.27 && v.speed>3.2){out.delete("w");out.add("s")}
 if(err>.045)out.add("a");if(err<-.045)out.add("d");}
 if((chapter===3&&state.gate<2)||(chapter===6&&state.gate<1)){const i=state.gate,bar=(chapter===6?[25]:[12,31])[i];
 if(z>=bar-7 && !state.go)state.wait=true;
 if(state.wait&&!state.go){out.delete("w");out.add("s");
 const phase=((v.tick/60+i*2.7)%7+7)%7;
 if(v.speed<.1&&phase>=1.94&&phase<2.25){state.go=true;state.wait=false;out.delete("s");out.add("w")}}
 if(z>bar+1.25){state.gate++;state.go=false;state.wait=false}}
 return out}
}


// Physical input-only fixture for the six new stages. Approach marked zones
// like a player, use low speed on ice and wait for deterministic signals.
function themedPilot(chapter:number){
 const L=chapters[chapter-1],state={gate:0,go:false,wait:false,ball:0,ballGo:false,ballWait:false},jumps=chapter===8?[[6.68,10.92],[34.18,39.22]]:chapter===12?[[43.08,48.18]]:[];
 const wrap=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
 return (v:View)=>{
  const {x,z}=v.position,out=new Set<string>(["w"]);
  const setCap=(cap:number)=>{if(v.speed>cap)out.delete("w")};
  const turnToward=(desired:number,threshold=.043)=>{const e=wrap(desired-v.yaw);if(e>threshold)out.add("a");if(e<-threshold)out.add("d")};
  if(chapter===10){
    const look=2.8,desired=Math.max(-.62,Math.min(.62,Math.atan2(icePathX(z+look)-x,look)));
    const motion=v.velocity&&v.speed>.35?Math.atan2(v.velocity.x,v.velocity.z):v.yaw;
    const slideCorrection=Math.max(-.45,Math.min(.45,1.18*wrap(desired-motion)));
    const aim=Math.max(-.85,Math.min(.85,desired+slideCorrection));
    if(z<49)setCap(z<5?2.10:1.9);
    turnToward(aim,.045);
  }else{
    const motion=v.velocity&&v.speed>.4?Math.atan2(v.velocity.x,v.velocity.z):v.yaw;
    const aim=Math.max(-.47,Math.min(.47,-x*.45));
    turnToward(aim+(chapter===9&&surfaceAt(L,z)!=="dry"?Math.max(-.2,Math.min(.2,wrap(aim-motion)*.5)):0));
  }
  if(chapter===9&&z>=3&&z<35)setCap(2.3);
  if(chapter===11&&L.speedZones?.some(s=>z>s.from-4.5&&z<s.to+.1))setCap(2.28);
  if(chapter===12&&z>21&&z<37)setCap(2.8);
  if(jumps.some(([a,b])=>z>=a&&z<b)){out.add("w");out.add(" ");}
  if(state.gate<L.gates.length){
    const i=state.gate,bar=L.gates[i],q=gateSchedule(L.gateStyle,i)!;
    if(z>=bar-(chapter===9?8.2:6.6)&&!state.go)state.wait=true;
    if(state.wait&&!state.go){
      out.delete("w");out.add("s");const phase=((v.tick/60+q.offset)%q.period+q.period)%q.period;
      if(v.speed<.11&&phase>=q.closed-.10&&phase<q.closed+.28){state.go=true;state.wait=false;out.delete("s");out.add("w")}
    }
    if(z>bar+1.3){state.gate++;state.go=false;state.wait=false}
  }
  // Wait for a real horizontal ball to clear the central line before travel.
  if(L.sweepers&&state.ball<L.sweepers.length){
    const ball=L.sweepers[state.ball];if(z>=ball.z-6.2&&!state.ballGo)state.ballWait=true;
    if(state.ballWait&&!state.ballGo){
      out.delete("w");out.add("s");
      if(v.speed<.12){
        const d=Math.max(.1,ball.z-z),drive=surfaceAt(L,z)==="wet"?.57:.6;
        let t=0;while(t<5&&5*(t-(1-Math.exp(-drive*t))/drive)<d)t+=.025;
        const center=v.tick+(t+.29)*60,margin=ball.radius+.62;
        const safe=[-.42,-.26,-.10,.08,.25,.42].every(dt=>Math.abs(sweeperX(ball,center+dt*60))>margin);
        if(safe){state.ballGo=true;state.ballWait=false;out.delete("s");out.add("w")}
      }
    }
    if(z>ball.z+1.35){state.ball++;state.ballGo=false;state.ballWait=false}
  }
  return out
 }
}
