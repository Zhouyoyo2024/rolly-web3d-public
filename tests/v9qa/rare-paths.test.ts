import {beforeAll,test,expect} from 'vitest';
import R from '@dimforge/rapier3d-compat';
import {mkdirSync,writeFileSync} from 'node:fs';
import {Game} from '../../src/Game';import {chapters} from '../../src/Campaign';import {adventurePilot} from '../adventure-route';
beforeAll(()=>R.init());
mkdirSync('evidence/v9-independent-physics',{recursive:true});mkdirSync('scripts/v9-independent-routes',{recursive:true});
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
for(let stageNo=13;stageNo<=18;stageNo++)test('rare collectible reachable and completed via physical input stage '+stageNo,()=>{
 const L=chapters[stageNo-1];const wanted=L.adventure!.rares[0];const g=new Game(L.boxes,0,0,L);const base=adventurePilot(stageNo,stageNo===16?'shortcut':'safe');
 let prev=new Set<string>(), maneuver=false;const tape:{t:number;keys:string[]}[]=[],samples:any[]=[];
 for(let i=0;i<7500&&g.mode==='PLAYING';i++){
  if(i%3===0&&i>=18){
   const {x,z}=g.pos,got=g.adventure.rares.has(wanted.id);
   const cmd=base({chapter:stageNo,tick:g.tick,mode:g.mode,position:g.pos,speed:g.speed,yaw:g.yaw,velocity:g.velocity});
   if(stageNo===13&&z>5.1&&z<25) maneuver=true;
   if(stageNo===14&&z>17.1&&g.adventure.platformPoses.get('gear-elevator')!.y>.72&&z<31) maneuver=true;
   if(stageNo===15&&z>36.2&&z<49) maneuver=true;
   if(stageNo===17&&g.adventure.delivered.has('gold-mail')&&z<51) maneuver=true;
   if(stageNo===18&&z>47.2&&z<57) maneuver=true;
   if(maneuver&&[13,14,15,17,18].includes(stageNo)){
    const target=got?0:wanted.x;
    const look=stageNo===17?1.65:2.1;
    const desired=Math.max(-.86,Math.min(.86,Math.atan2(target-x,look))),err=wrap(desired-g.yaw);
    cmd.delete('a');cmd.delete('d');if(err>.035)cmd.add('a');if(err<-.035)cmd.add('d');
    const cap=stageNo===17?(got?1.75:2.1):2.15;
    if(g.speed>cap)cmd.delete('w');else if(!cmd.has('s'))cmd.add('w');
    if(Math.abs(err)>.36&&g.speed>2.5){cmd.delete('w');cmd.add('s')}
   }
   if([...prev].sort().join()!==[...cmd].sort().join())tape.push({t:i,keys:[...cmd]});
   for(const k of new Set([...prev,...cmd]))if(prev.has(k)!==cmd.has(k))g.edges.push([k,cmd.has(k)]);prev=cmd;
  }
  g.step();if(i%60===0)samples.push({tick:g.tick,pos:{...g.pos},mode:g.mode,speed:g.speed,held:g.items.held,route:g.adventure.route,parcel:g.adventure.parcel,delivered:[...g.adventure.delivered.keys()],rares:[...g.adventure.rares],stamps:[...g.collected]})
 }
 const record={tape,end:{mode:g.mode,reason:g.reason,z:g.pos.z,x:g.pos.x,tick:g.tick,events:g.events,stamps:g.collected.size,rares:[...g.adventure.rares],uses:g.itemUses,route:g.adventure.route},chapter:L.id,samples};
 writeFileSync('evidence/v9-independent-physics/rare-'+L.id+'.json',JSON.stringify(record,null,2));
 if(g.mode==='WON'&&g.adventure.rares.has(wanted.id)&&g.collected.size===3&&g.itemUses===0)
  writeFileSync('scripts/v9-independent-routes/'+L.id+'-rare.json',JSON.stringify(record));
 g.dispose();
 expect(record.end.mode,JSON.stringify(record.end)).toBe('WON');expect(record.end.rares).toContain(wanted.id);expect(record.end.stamps).toBe(3);expect(record.end.uses).toBe(0);
});
