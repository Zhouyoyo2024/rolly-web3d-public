/** Independent D Rapier controlled-fixture tests; these do not count as a
 * campaign completion. Game construction chooses known start point; all
 * after-start movement uses the same live input/step interface as browser.
 * No direct award injection, position setters or fake clear. */
import {beforeAll,test,expect} from 'vitest';
import R from '@dimforge/rapier3d-compat';
import {Game} from '../../src/Game';
import {chapters} from '../../src/Campaign';
import {secretX,clockPathX} from '../../src/Adventure';
import {sweeperX} from '../../src/Themes';
import {mkdirSync,writeFileSync} from 'node:fs';
beforeAll(()=>R.init());
const stage=(id:string)=>chapters.find(x=>x.id===id)!;
const sample=(g:Game)=>({tick:g.tick,mode:g.mode,pos:{...g.pos},v:{...g.velocity},yaw:g.yaw,speed:g.speed,reason:g.reason,events:g.events,items:{held:g.items.held,active:g.items.active,uses:g.itemUses,picked:[...g.items.picked]},adventure:g.adventure.view(g.tick)});
const step=(g:Game,n:number)=>{for(let i=0;i<n;i++)g.step()};
const press=(g:Game,k:string,on:boolean)=>g.edges.push([k,on]);
function save(name:string,v:unknown){mkdirSync('evidence/v10-independent-physical',{recursive:true});writeFileSync('evidence/v10-independent-physical/'+name+'.json',JSON.stringify(v,null,2))}
test('hidden passage has real ground and only exploration triggers the secret',()=>{
 const L=stage('waterfall'),z=34,hidden=new Game(L.boxes,z,1.1,L,secretX(z)),ordinary=new Game(L.boxes,z,1.1,L,0);
 try{
  step(hidden,8);step(ordinary,8);
  const seal=L.adventure!.secret!;const ground=hidden.groundAt(seal.x,seal.z,2,2.5);expect(ground).not.toBeNull();
  const rows:any[]=[];press(hidden,'w',true);press(ordinary,'w',true);
  for(let i=0;i<65;i++){hidden.step();ordinary.step();if(i%5===0)rows.push({hidden:sample(hidden),ordinary:sample(ordinary)})}
  const a=sample(hidden),b=sample(ordinary);save('hidden-actual-ground-and-touch',{ground,seal,a,b,rows,fixture:true});
  expect(a.adventure.secrets).toContain(seal.id);expect(a.events.filter(e=>e.name==='secret:'+seal.id)).toHaveLength(1);
  expect(b.adventure.secrets).not.toContain(seal.id);expect(b.events.some(e=>e.name==='secret:'+seal.id)).toBe(false);
  expect(a.items.uses).toBe(0);expect(b.items.uses).toBe(0);
 }finally{hidden.dispose();ordinary.dispose()}
});
test('continuous finale bends have real support on both flanks, not a painted straight deck',()=>{
 const L=stage('turntable'),g=new Game(L.boxes,0,0,L);
 try{
  step(g,10);
  const positive=22.5+21/4,negative=22.5+21*3/4;
  const a=g.groundAt(clockPathX(positive),positive,2,2.5),b=g.groundAt(clockPathX(negative),negative,2,2.5);
  const straightA=g.groundAt(0,positive,2,2.5),straightB=g.groundAt(0,negative,2,2.5);
  save('finale-curves-real-decks',{a,b,straightA,straightB,positive,negative,fixture:true});
  expect(a).not.toBeNull();expect(b).not.toBeNull();expect(straightA).toBeNull();expect(straightB).toBeNull();
 }finally{g.dispose()}
});
test('moving clock gear enters a previously safe position and triggers actual game failure',()=>{
 const L=stage('turntable'),sw=L.sweepers![0],g=new Game(L.boxes,sw.z,0,L,2.42),other=new Game(L.boxes,sw.z,0,L,-2.42);
 try{
  const initial=sweeperX(sw,0);expect(Math.abs(2.42-initial)).toBeGreaterThan(sw.radius+.48);
  const rows:any[]=[];
  for(let i=0;i<45;i++){g.step();other.step();rows.push({tick:g.tick,x:sweeperX(sw,g.tick),a:sample(g),b:sample(other)});if(g.mode!=='PLAYING')break}
  const end=sample(g),safe=sample(other);save('clock-gear-real-collision',{initial,sw,rows,end,safe,fixture:true});
  expect(end.tick).toBeGreaterThan(1);expect(end.mode).toBe('FAILING');expect(end.reason).toBe('撞上滚动齿轮');
  expect(Math.abs(sweeperX(sw,end.tick)-initial)).toBeGreaterThan(.1);expect(end.events.some(e=>e.name==='fail')).toBe(true);expect(safe.mode).toBe('PLAYING');
 }finally{g.dispose();other.dispose()}
});
test('actual spring pickup/E arms only; one later legal jump increases vertical speed',()=>{
 const L=stage('turntable'),spawn=L.adventure!.items.find(i=>i.kind==='spring')!;
 const active=new Game(L.boxes,spawn.z,0,L,spawn.x),plain=new Game(L.boxes,spawn.z,0,L,spawn.x);
 try{
  step(active,22);step(plain,22);expect(active.items.held).toBe('spring');expect(plain.items.held).toBe('spring');
  press(active,'e',true);step(active,1);step(plain,1);press(active,'e',false);
  step(active,30);step(plain,30);
  const armed=sample(active),idle=sample(plain);expect(armed.items.active?.kind).toBe('spring');expect(armed.items.uses).toBe(1);
  expect(armed.events.some(e=>e.name==='jump')).toBe(false);expect(armed.pos.y).toBeCloseTo(idle.pos.y,6);expect(armed.pos.z).toBeCloseTo(idle.pos.z,6);
  press(active,' ',true);press(plain,' ',true);step(active,45);step(plain,45);
  press(active,' ',false);press(plain,' ',false);step(active,1);step(plain,1);
  const a=sample(active),b=sample(plain);save('spring-actual-legal-release',{armed,idle,a,b,ratio:a.v.y/b.v.y,fixture:true});
  expect(a.events.filter(e=>e.name==='jump')).toHaveLength(1);expect(a.events.filter(e=>e.name==='spring-jump')).toHaveLength(1);
  expect(a.items.active).toBeNull();expect(b.events.filter(e=>e.name==='jump')).toHaveLength(1);
  expect(a.v.y).toBeGreaterThan(b.v.y*1.15);expect(a.v.y).toBeLessThan(b.v.y*1.23);
 }finally{active.dispose();plain.dispose()}
});
test('actual compass pickup/E is neutral; same subsequent keys yield identical solver motion',()=>{
 const L=stage('waterfall'),spawn=L.adventure!.items.find(i=>i.kind==='compass')!;
 const use=new Game(L.boxes,spawn.z,0,L,spawn.x),plain=new Game(L.boxes,spawn.z,0,L,spawn.x);
 try{
  step(use,22);step(plain,22);expect(use.items.held).toBe('compass');expect(plain.items.held).toBe('compass');
  press(use,'e',true);step(use,1);step(plain,1);press(use,'e',false);
  expect(use.items.active?.kind).toBe('compass');expect(use.itemUses).toBe(1);
  press(use,'w',true);press(plain,'w',true);
  const rows:any[]=[];for(let i=0;i<100;i++){use.step();plain.step();
   const a=sample(use),b=sample(plain);
   expect(a.mode).toBe(b.mode);expect(a.pos.x).toBeCloseTo(b.pos.x,8);expect(a.pos.y).toBeCloseTo(b.pos.y,8);expect(a.pos.z).toBeCloseTo(b.pos.z,8);expect(a.speed).toBeCloseTo(b.speed,8);
   if(i%10===0)rows.push({a,b})}
  const a=sample(use),b=sample(plain);save('compass-neutral-real-solver',{a,b,rows,fixture:true});
  expect(a.adventure.secrets).toEqual([]);expect(b.adventure.secrets).toEqual([]);expect(a.items.active?.kind).toBe('compass');expect(b.items.active).toBeNull();
 }finally{use.dispose();plain.dispose()}
});
