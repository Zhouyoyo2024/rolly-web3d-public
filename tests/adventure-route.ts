import {safeX,liftFraction,clockPathX,secretX} from "../src/Adventure";
import {sweeperX} from "../src/Themes";
import {chapters} from "../src/Campaign";
import type {View} from "./route";
// Only normal keyboard decisions; no transform/setter or inventory cheat.
export function adventurePilot(chapter:number, route:"safe"|"shortcut"|"hidden"="safe",rare=false){
 let liftBoarded=false,liftExit=false,liftGo=false,ballGo=false;
 return(v:View)=>{
 const {x,y,z}=v.position,keys=new Set<string>(["w"]);
 const cap=(n:number)=>{if(v.speed>n)keys.delete("w")};
 const stop=()=>{keys.delete("w");keys.add("s")};
 const aim=(target:number,look=3)=>{const desired=Math.max(-.55,Math.min(.55,Math.atan2(target-x,look))),err=Math.atan2(Math.sin(desired-v.yaw),Math.cos(desired-v.yaw));if(err>.043)keys.add("a");else if(err<-.043)keys.add("d");if(Math.abs(err)>.32&&v.speed>2.55)stop()};
 if(chapter===13){aim(rare&&z>=7&&z<17?-3.35:0,2.4);cap(rare&&z>6&&z<22?2.1:3.5)}
 if(chapter===14){
   aim(rare&&z>=19.3&&z<24.2?2.2:0,2.3);if(z<10.1)cap(2.1);
   if(z>=10.1&&!liftGo){stop();const phase=(v.tick/60)%9;if(v.speed<.12&&phase<.3){liftGo=true;keys.delete("s");keys.add("w")}}
   if(liftGo&&!liftBoarded&&z>=10.1){cap(2.25);if(z>14.65)liftBoarded=true}
   if(liftBoarded&&!liftExit){stop();if(v.speed<.12&&liftFraction(v.tick)>.985){liftExit=true;keys.delete("s");keys.add("w")}}
   if(liftExit&&z<22.1)cap(2.55);if(rare&&z>19&&z<31)cap(1.65);
 }
 if(chapter===15){aim(rare&&z>35.8&&z<41.1?2:0,2.4);if(z<35||rare&&z<46)cap(2.10)}
 if(chapter===16){
   if(route==="safe"){aim(safeX(z+3.0));if(z>5&&z<44)cap(2.2)}
   else{aim(route==="hidden"&&z>27?secretX(z+2.6):0);if(route==="hidden"&&z>27&&z<44)cap(1.95);if(z>=16.68&&z<21.05)keys.add(" ")}
 }
 if(chapter===17){
   const target=z<5?0:z<20.8?2:z<27?0:rare&&z>=38.2&&z<46.15?1.8:z<43.8?-2:0;
   aim(target,2.7);if(z>4&&z<45)cap(2.3);if(rare&&z>=44)cap(1.6);
 }
 if(chapter===18){
  aim(z>=21&&z<43.4?clockPathX(z+2.65):0,2.5);if(z>7&&z<44)cap(z>21?2.0:2.45);
  if(z>43&&z<49.85&&!ballGo){stop();if(v.speed<.12){
   const ball=chapters[17].sweepers![0],d=Math.max(.1,ball.z-z);let t=0;while(t<5&&5*(t-(1-Math.exp(-.6*t))/.6)<d)t+=.025;
   if([-.42,-.26,-.10,.08,.25,.42].every(dt=>Math.abs(sweeperX(ball,v.tick+(t+.29+dt)*60))>ball.radius+.62)){ballGo=true;keys.delete("s");keys.add("w")}
  }}
  if(z>=56.68&&z<61.05)keys.add(" ");
  if(rare&&z>70.2){keys.delete("a");keys.delete("d");const target=v.rareCollected?0:2.15,desired=Math.max(-.86,Math.min(.86,Math.atan2(target-x,2.1))),err=Math.atan2(Math.sin(desired-v.yaw),Math.cos(desired-v.yaw));if(err>.035)keys.add("a");if(err<-.035)keys.add("d");cap(2.15);if(Math.abs(err)>.36&&v.speed>2.5)stop()}
 }
 return keys;
 }
}
