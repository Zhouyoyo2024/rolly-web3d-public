import R from '@dimforge/rapier3d-compat';
import {beforeAll,expect,test} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import {Game} from '../../src/Game';
import {chapters, type Chapter} from '../../src/Campaign';
import {AdventureRun,platformPose,safeX} from '../../src/Adventure';
import {RaceRun,blankAdventure,readAdventure,adventureKey,selectCosmetic,cosmeticAllowed} from '../../src/AdventureProgress';
import {C,type Box} from '../../src/Config';
beforeAll(()=>R.init());
const out='evidence/v9-independent-physics';
mkdirSync(out,{recursive:true});
const save=(name:string,value:unknown)=>{writeFileSync(out+'/'+name+'.json',JSON.stringify(value,null,2));console.log('D_PROBE',name,JSON.stringify(value).slice(0,1800))};
function stage(id:string){const l=chapters.find(x=>x.id===id);if(!l)throw Error(id+' not integrated');return l}
function steps(g:Game,n:number){for(let i=0;i<n;i++){g.step();if(g.mode!=='PLAYING')break}}
function keys(g:Game,next:Set<string>,previous=new Set<string>()){for(const k of new Set([...previous,...next]))if(next.has(k)!==previous.has(k))g.edges.push([k,next.has(k)]);return next}
function trace(g:Game){return {tick:g.tick,mode:g.mode,why:g.reason,pos:{...g.pos},speed:g.speed,yaw:g.yaw,velocity:g.velocity,adventure:g.adventure.view(g.tick),items:{held:g.items.held,active:g.items.active,picked:[...g.items.picked],uses:g.itemUses},events:[...g.events]}}
test('actual Rapier conveyor forces have right signs and remain spatially bounded',()=>{
 const L=stage('conveyor');const sample=(z:number,x:number)=>{
  const g=new Game(L.boxes,z,0,L,x);const rows=[];for(let i=0;i<150&&g.mode==='PLAYING';i++){g.step();if(i%10===0)rows.push(trace(g))}
  const r={start:{z,x},end:trace(g),rows};g.dispose();return r
 };
 const forward=sample(10,0),backward=sample(36,0),side=sample(10,3.3),between=sample(24,0);
 save('conveyor', {forward,backward,side,between});
 expect(forward.end.mode).toBe('PLAYING');expect(backward.end.mode).toBe('PLAYING');
 expect(forward.end.pos.z-10).toBeGreaterThan(.45);expect(backward.end.pos.z-36).toBeLessThan(-.3);
 expect(forward.rows.some(s=>s.adventure.beltSpeed>1)).toBe(true);expect(backward.rows.some(s=>s.adventure.beltSpeed<-1)).toBe(true);
 expect(Math.abs(side.end.pos.z-10)).toBeLessThan(.12);expect(Math.abs(between.end.pos.z-24)).toBeLessThan(.12)
});
test('lift is a moving physical support, not visual-only platform',()=>{
 const L=stage('gearlift'),g=new Game(L.boxes,16,0,L);let rows:any[]=[];
 for(let i=0;i<540&&g.mode==='PLAYING';i++){g.step();if(i%5===0){const r=trace(g);const ground=g.groundAt(g.pos.x,g.pos.z,3.0,3);rows.push({...r,ground})}}
 const y=rows.map(r=>r.pos.y), deck=rows.filter(r=>r.adventure.supportDeck==='gear-elevator');
 save('lift-contact', {end:trace(g),rows,range:[Math.min(...y),Math.max(...y)],supportSamples:deck.length});g.dispose();
 expect(deck.length).toBeGreaterThan(15);
 expect(Math.max(...y)-Math.min(...y)).toBeGreaterThan(.7);
 expect(deck.some(r=>r.adventure.platforms[0].pose.y>.8 && r.pos.y>1.45)).toBe(true);
 for(const r of deck.filter(r=>r.ground))expect(Math.abs(r.ground.point.y-r.adventure.platforms[0].pose.y)).toBeLessThan(.07);
 expect(rows.at(-1).mode).toBe('PLAYING')
});
test('weighted floating log changes tilt while the rider physically contacts the log',()=>{
 const L=stage('floatbridge');
 const trial=(x:number)=>{
  const g=new Game(L.boxes,12,0,L,x);const rows=[];for(let i=0;i<155&&g.mode==='PLAYING';i++){g.step();if(i%4===0){const s=trace(g);rows.push({...s,load:g.adventure.load.get('float-0')??0})}}
  const r={end:trace(g),rows};g.dispose();return r
 };
 const left=trial(-.9),right=trial(.9); const support=(r:any)=>r.rows.filter((x:any)=>x.adventure.supportDeck==='float-0');
 const l=support(left),rr=support(right);save('float-load',{left,right,support:[l.length,rr.length]});
 expect(l.length).toBeGreaterThan(10);expect(rr.length).toBeGreaterThan(10);
 expect(Math.min(...l.map((x:any)=>x.load))).toBeLessThan(-.12);expect(Math.max(...rr.map((x:any)=>x.load))).toBeGreaterThan(.12);
 expect(Math.max(...l.map((x:any)=>x.adventure.platforms[0].pose.roll))-Math.min(...rr.map((x:any)=>x.adventure.platforms[0].pose.roll))).toBeGreaterThan(.07)
});
test('rotating dial can carry off-centre rider in physical coordinates',()=>{
 const L=stage('turntable'),g=new Game(L.boxes,15.5,0,L,1.25),rows=[];
 for(let i=0;i<210&&g.mode==='PLAYING';i++){g.step();if(i%5===0)rows.push(trace(g))}
 const end=trace(g);g.dispose();save('turntable-contact',{end,rows});
 expect(rows.filter(x=>x.adventure.supportDeck==='clock-dial').length).toBeGreaterThan(15);
 expect(Math.abs(end.adventure.platforms[0].pose.yaw-rows[0].adventure.platforms[0].pose.yaw)).toBeGreaterThan(.75);
 expect(Math.hypot(end.pos.x-1.25,end.pos.z-15.5)).toBeGreaterThan(.35);
 expect(end.mode).toBe('PLAYING')
});
test('closed parcel gate physically prevents skipping blue delivery',()=>{
 const L=stage('sorting'),g=new Game(L.boxes,17,3,L),rows=[];keys(g,new Set(['w']));
 for(let i=0;i<250&&g.mode==='PLAYING';i++){g.step();if(i%15===0)rows.push(trace(g))}
 const end=trace(g);g.dispose();save('closed-gate',{end,rows});
 expect(end.adventure.delivered).toEqual([]);expect(end.adventure.gates.every(x=>x.open===0)).toBe(true);
 expect(end.pos.z).toBeLessThan(20.1);expect(end.mode).not.toBe('WON')
});
test('wrong desk cannot consume held blue parcel and gate timing is delayed',()=>{
 const spec=stage('sorting').adventure!, ar=new AdventureRun(spec),ev:string[]=[];
 const visit=(tick:number,x:number,z:number)=>ar.step(tick,{x,y:.72,z},n=>ev.push(n));
 visit(1,2,9);expect(ar.parcel).toBe('blue-mail');
 visit(2,-2,37);expect(ar.parcel).toBe('blue-mail');expect(ar.delivered.size).toBe(0);
 visit(3,2,15);expect(ar.parcel).toBeNull();expect(ar.gateOpen('blue-mail',3)).toBe(0);expect(ar.gateOpen('blue-mail',29)).toBeCloseTo(.5);
 expect(ar.gateOpen('blue-mail',55)).toBe(1);expect(ar.gateOpen('gold-mail',55)).toBe(0);
 expect(ar.complete()).toBe(false);visit(80,-2,31);visit(92,-2,37);expect(ar.complete()).toBe(true);
 save('parcel-wrong-desk',{events:ev,snapshot:ar.snapshot()});
});
test('one actual pick and idle honey boost does not accelerate; pause and brake safety',()=>{
 const L=stage('conveyor'),g=new Game(L.boxes,5.6,0,L),rows:any[]=[];
 steps(g,12);expect(g.items.held).toBe('honey');
 let held=keys(g,new Set(['e']));steps(g,1);const activated=trace(g);
 expect(activated.items.uses).toBe(1);expect(activated.items.active?.kind).toBe('honey');
 held=keys(g,new Set(),held);steps(g,60);const idle=trace(g);expect(Math.abs(idle.pos.z-5.6)).toBeLessThan(.15);
 const before=idle.items.active?.remainingTicks;g.mode='PAUSED';steps(g,120);expect(g.items.active?.remainingTicks).toEqual(before);
 g.mode='PLAYING';held=keys(g,new Set(['s']),held);steps(g,1);expect(g.items.active).toBeNull();
 save('honey-idle-pause-brake',{activated,idle,end:trace(g)});g.dispose();
});
test('balance cannot make a physical fall immune',()=>{
 const L=stage('gearlift');
 const box:Box=['isolated-short-deck',0,1.5,5,8,0,.46];
 const f:Chapter={...L,boxes:[box],adventure:{rares:[],items:[{id:'balance-fixture',kind:'balance',x:0,z:0}]}};
 const g=new Game(f.boxes,0,0,f);steps(g,12);expect(g.items.held).toBe('balance');let held=keys(g,new Set(['e','w']));steps(g,1);
 expect(g.itemUses).toBe(1);held=keys(g,new Set(['w']),held);steps(g,620);const end=trace(g);g.dispose();
 save('balance-fall-not-immune',end);expect(['FAILING','FAILED'].includes(end.mode)).toBe(true);expect(end.events.some(e=>e.name==='fail')).toBe(true)
});
test('independent safe waterfall route uses only steering and drive',()=>{
 const L=stage('waterfall'),g=new Game(L.boxes,0,0,L);let previous=new Set<string>(),tape:{t:number,keys:string[]}[]=[],samples=[];
 for(let i=0;i<5400&&g.mode==='PLAYING';i++){
  if(i%3===0&&i>=18){
   const {x,z}=g.pos;const look=2.75, desired=Math.max(-.62,Math.min(.62,Math.atan2(safeX(z+look)-x,look))),err=Math.atan2(Math.sin(desired-g.yaw),Math.cos(desired-g.yaw));
   const cmd=new Set<string>();
   const cap=z>5&&z<43?2.35:4.2;
   if(g.speed<cap)cmd.add('w');
   if(Math.abs(err)>.36&&g.speed>2.5){cmd.delete('w');cmd.add('s')}
   if(err>.037)cmd.add('a');if(err<-.037)cmd.add('d');
   if([...previous].sort().join()!=[...cmd].sort().join())tape.push({t:i,keys:[...cmd]});
   previous=keys(g,cmd,previous)
  }
  g.step();if(i%60===0)samples.push(trace(g));
 }
 const end=trace(g);save('waterfall-safe-live-physics',{end,tape,samples});
 if(g.mode==='WON'&&g.collected.size===3&&g.adventure.route==='safe'&&g.itemUses===0)
  writeFileSync('scripts/v9-independent-routes/waterfall-safe.json',JSON.stringify({tape,end:{tick:g.tick,z:g.pos.z,x:g.pos.x,events:g.events,stamps:g.collected.size},chapter:'waterfall-safe'}))
 g.dispose();
 expect(end.mode).toBe('WON');expect(end.adventure.route).toBe('safe');expect(end.events.filter(x=>x.name==='stamp').length).toBe(3);expect(end.items.uses).toBe(0);
});
test('old-save data alone cannot fabricate race clean/no-item/rare and unearned cosmetics',()=>{
 const ids=chapters.map(x=>x.id),known=Object.fromEntries(chapters.map(x=>[x.id,x.adventure?.rares[0]]));
 const data=readAdventure({getItem:()=>null},ids,ids.slice(0,12),known);
 expect(Object.keys(data.levels)).toHaveLength(0);expect(cosmeticAllowed(data,'scarf','forest')).toBe(false);expect(selectCosmetic(data,'hat','starlight')).toBe(false);
 const corrupted=readAdventure({getItem:k=>k===adventureKey?JSON.stringify({version:1,levels:{conveyor:{cleanBest:30,noItemBest:30,rareId:'conveyor-gold',mission:true}},cosmetics:{scarf:'forest'}}):null},ids,ids.slice(0,12),known);
 expect(corrupted.levels.conveyor).toBeUndefined();expect(corrupted.cosmetics.scarf).toBe('classic');save('migration-race-no-fabrication',{data,corrupted});
});
test('zero-mistake race and no-item record are separate and split adds precisely',()=>{
 const data=blankAdventure(),r=new RaceRun(data,'conveyor',{id:'conveyor-gold'});
 const frame=(tick:number)=>({tick,x:0,y:.72,z:tick*.05,yaw:0,roll:0,lean:0,face:0});
 for(let i=0;i<=180;i++)r.observe(frame(i),{checkpoint:i>=95,normalStamps:i===180?3:1,itemUses:0,won:i===180,rareIds:i>20?['conveyor-gold']:[]});
 const result=r.finish(frame(180),3);
 expect(result.clean).toBe(true);expect(result.noItem).toBe(true);expect(result.checkpointTick).toBe(95);expect(result.finishSplit).toBe(85);expect(result.mission).toBe(true);
 const f=new RaceRun(data,'gearlift');
 for(let i=0;i<=30;i++)f.observe(frame(i),{checkpoint:false,normalStamps:1,itemUses:0});
 f.retry(frame(30),false);
 for(let i=31;i<=220;i++)f.observe(frame(i),{checkpoint:i>=120,normalStamps:3,itemUses:0,won:i===220});
 const retried=f.finish(frame(220),3);
 expect(retried.clean).toBe(false);expect(retried.noItem).toBe(true);expect(data.levels.gearlift?.ghost).toBeUndefined();
 save('race-clean-vs-no-item',{result,retried,data});
});
