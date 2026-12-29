/** Standalone V9 addendum. Never overwrite or reinterpret the V8 passport. */
export const adventureKey = 'rolly.adventure.v1';
const maxTrackFrames = 960;
const maxDuration = 60 * 60 * 30; // 30 min, bounded local storage/parser work
const validId = (v:unknown):v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9:-]{0,79}$/.test(v) && v !== 'constructor';
const isRecord = (v:unknown):v is Record<string,unknown> => !!v && typeof v==='object' && !Array.isArray(v);
const ticks = (v:unknown):v is number => Number.isInteger(v) && Number(v)>0 && Number(v)<=maxDuration;
const finite = (v:unknown,limit:number):v is number => typeof v==='number' && Number.isFinite(v) && Math.abs(v)<=limit;
export interface RareCollectible {id:string}
export interface GhostFrame {tick:number;x:number;y:number;z:number;yaw:number;roll:number;lean:number;face:number}
export type PackedFrame = [number,number,number,number,number,number,number,number];
export interface GhostTrack {duration:number; frames:PackedFrame[]; checkpointTick:number; itemUses:number|null}
export interface LevelProgress {cleanBest?:number; noItemBest?:number; ghost?:GhostTrack; rareId?:string; secretId?:string; mission?:true; routeRevision?:string; legacyCleanBest?:number; legacyNoItemBest?:number}
export type CosmeticCategory = 'scarf'|'hat'|'bag'|'cheese'|'species'|'food';
export type CosmeticSelection = Record<CosmeticCategory,string>;
export interface AdventureData {version:1; levels:Record<string,LevelProgress>; cosmetics:CosmeticSelection; showGhost:boolean}
export const cosmeticCategories:readonly CosmeticCategory[]=['species','food','scarf','hat','bag','cheese'];
export const cosmeticNames:Record<CosmeticCategory,string>={scarf:'服装 / 围巾',hat:'帽子',bag:'邮差背包',cheese:'奶酪色泽',species:'旅行伙伴',food:'食物轮'};
export interface CosmeticOption {id:string;name:string;condition:string;metric:'rare'|'clean'|'mission'|'noItem'|'secret';need:number;color:number}
const choice=(id:string,name:string,metric:CosmeticOption['metric'],need:number,condition:string,color=0xffffff):CosmeticOption=>({id,name,metric,need,condition,color});
export const cosmeticOptions:Record<CosmeticCategory,readonly CosmeticOption[]>={
 scarf:[{id:'classic',name:'赤红围巾',condition:'默认',metric:'rare',need:0,color:0xb44434},{id:'forest',name:'森林绿围巾',condition:'取得 1 枚珍藏邮票',metric:'rare',need:1,color:0x43886a},{id:'violet',name:'暮色紫围巾',condition:'完成 3 项隐藏任务',metric:'mission',need:3,color:0x8668b5},choice('trail-vest','山径探险马甲','mission',1,'完成 1 项隐藏任务'),choice('festival-jacket','金扣节庆小袄','rare',2,'取得 2 枚珍藏邮票'),choice('rain-poncho','蜜黄防雨披风','rare',4,'取得 4 枚珍藏邮票'),choice('night-cloak','苔谷秘密斗篷','secret',1,'发现苔石秘印并通关')],
 hat:[{id:'classic',name:'邮差绿帽',condition:'默认',metric:'clean',need:0,color:0x287771},{id:'starlight',name:'星光蓝帽',condition:'3 关零失误通关',metric:'clean',need:3,color:0x446aaf},{id:'festival',name:'喜庆珊瑚帽',condition:'取得 2 枚珍藏邮票',metric:'rare',need:2,color:0xc44f66},choice('beret','红莓画家贝雷帽','rare',1,'取得 1 枚珍藏邮票'),choice('safari','探险宽檐帽','mission',2,'完成 2 项隐藏任务'),choice('knit','绒球针织帽','noItem',4,'4 关无道具通关'),choice('party','星星派对帽','rare',6,'取得 6 枚珍藏邮票')],
 bag:[{id:'classic',name:'原色皮包',condition:'默认',metric:'mission',need:0,color:0x775044},{id:'workshop',name:'工坊赭金包',condition:'完成 1 项隐藏任务',metric:'mission',need:1,color:0xb18a46},{id:'night',name:'夜行蓝邮包',condition:'3 关无道具通关',metric:'noItem',need:3,color:0x446b8d},choice('roundpack','圆鼓旅行背包','clean',2,'2 关零失误通关'),choice('mailbox','铜扣红邮筒包','rare',2,'取得 2 枚珍藏邮票'),choice('woven','草编苔谷篮','secret',1,'发现苔石秘印并通关'),choice('expedition','多仓探险背包','rare',6,'取得 6 枚珍藏邮票')],
 cheese:[{id:'classic',name:'经典金黄奶酪',condition:'默认',metric:'rare',need:0,color:0xffffff},{id:'aged',name:'熟成橘金奶酪',condition:'取得 3 枚珍藏邮票',metric:'rare',need:3,color:0xffa05b},{id:'ivory',name:'象牙白奶酪',condition:'取得 6 枚珍藏邮票',metric:'rare',need:6,color:0xffefd9}],
 species:[choice('mouse','奶酪邮差','rare',0,'默认'),choice('squirrel','森林小松鼠','rare',1,'取得 1 枚珍藏邮票'),choice('rabbit','月白小兔','rare',2,'取得 2 枚珍藏邮票'),choice('hamster','团团小仓鼠','rare',4,'取得 4 枚珍藏邮票')],
 food:[choice('classic','经典瑞士奶酪','rare',0,'默认'),choice('donut','莓果糖霜甜甜圈','rare',1,'取得 1 枚珍藏邮票'),choice('cookie','巧克力碎粒曲奇','noItem',3,'3 关无道具通关'),choice('cinnamon','肉桂螺旋面包卷','rare',3,'取得 3 枚珍藏邮票'),choice('cake','奶油年轮蛋糕','rare',6,'取得 6 枚珍藏邮票')],
};
export const defaultCosmetics=():CosmeticSelection=>({scarf:'classic',hat:'classic',bag:'classic',cheese:'classic',species:'mouse',food:'classic'});
export const blankAdventure=():AdventureData=>({version:1,levels:Object.create(null),cosmetics:defaultCosmetics(),showGhost:true});
export function achievements(data:AdventureData){
 const records=Object.values(data.levels);
 return {rare:new Set(records.map(r=>r.rareId).filter(Boolean)).size,secret:new Set(records.map(r=>r.secretId).filter(Boolean)).size,clean:records.filter(r=>ticks(r.cleanBest)||ticks(r.legacyCleanBest)).length,mission:records.filter(r=>r.mission===true).length,noItem:records.filter(r=>ticks(r.noItemBest)||ticks(r.legacyNoItemBest)).length};
}
export function cosmeticAllowed(data:AdventureData,category:CosmeticCategory,id:unknown){const item=cosmeticOptions[category]?.find(x=>x.id===id);return !!item&&achievements(data)[item.metric]>=item.need;}
export function selectCosmetic(data:AdventureData,category:CosmeticCategory,id:string){if(!cosmeticAllowed(data,category,id))return false;data.cosmetics[category]=id;if(category==='cheese')data.cosmetics.food='classic';return true;}
export function normalizeCosmetics(data:AdventureData){for(const key of cosmeticCategories)if(!cosmeticAllowed(data,key,data.cosmetics[key]))data.cosmetics[key]=defaultCosmetics()[key];return data.cosmetics;}
function validPacked(row:unknown):row is PackedFrame {return Array.isArray(row)&&row.length===8&&Number.isInteger(row[0])&&row[0]>=0&&row[0]<=maxDuration&&row.slice(1,4).every(v=>finite(v,10000))&&finite(row[4],Math.PI*4)&&finite(row[5],1e6)&&finite(row[6],180)&&finite(row[7],1000)&&row[7]>=0;}
function decodeTrack(raw:unknown,clean:number):GhostTrack|undefined{
 if(!isRecord(raw)||raw.duration!==clean||!ticks(raw.duration)||!ticks(raw.checkpointTick)||raw.checkpointTick>=raw.duration||!Array.isArray(raw.frames)||raw.frames.length<2||raw.frames.length>maxTrackFrames+1)return;
 let previous=-1;const frames:PackedFrame[]=[];
 for(const row of raw.frames){if(!validPacked(row)||row[0]<=previous||row[0]>clean)return;previous=row[0];frames.push([...row] as PackedFrame)}
 // An omitted or truncated replay never masquerades as the best track.
 if(frames[0][0]>2||previous!==clean)return;
 const itemUses=raw.itemUses==null?null:typeof raw.itemUses==='number'&&Number.isInteger(raw.itemUses)&&raw.itemUses>=0&&raw.itemUses<=maxDuration?raw.itemUses:undefined;
 if(itemUses===undefined)return;
 return {duration:clean,checkpointTick:raw.checkpointTick,itemUses,frames};
}
export function readAdventure(storage:Pick<Storage,'getItem'>,levelIds:Iterable<string>,completedIds:Iterable<string>,knownRare?:Readonly<Record<string,RareCollectible|undefined>>,knownSecret?:Readonly<Record<string,RareCollectible|undefined>>):AdventureData{
 const result=blankAdventure(),valid=new Set([...levelIds].filter(validId)),completed=new Set(completedIds);
 try{
   const str=storage.getItem(adventureKey);if(!str||str.length>2_450_000)return result;
   const raw:unknown=JSON.parse(str);if(!isRecord(raw)||raw.version!==1||!isRecord(raw.levels))return result;
   for(const id of valid){
     if(!completed.has(id))continue;
     const v=raw.levels[id];if(!isRecord(v))continue;
     const out:LevelProgress={};
     if(ticks(v.cleanBest)){out.cleanBest=v.cleanBest;const ghost=decodeTrack(v.ghost,v.cleanBest);if(ghost)out.ghost=ghost;}
     if(ticks(v.noItemBest))out.noItemBest=v.noItemBest;
     if(id==='turntable'){
       // A revised route cannot inherit the previous course's fastest ghost. Preserve earned unlocks and old time separately.
       if(ticks(v.legacyCleanBest))out.legacyCleanBest=v.legacyCleanBest;
       if(ticks(v.legacyNoItemBest))out.legacyNoItemBest=v.legacyNoItemBest;
       if(v.routeRevision!=='v10-final'){if(ticks(out.cleanBest))out.legacyCleanBest=out.cleanBest;if(ticks(out.noItemBest))out.legacyNoItemBest=out.noItemBest;delete out.cleanBest;delete out.noItemBest;delete out.ghost;}
       out.routeRevision='v10-final';
     }
     if(knownSecret&&validId(v.secretId)&&knownSecret[id]?.id===v.secretId)out.secretId=v.secretId;
     // Do not infer any collection from the legacy score or stars. Require a configured stable collectible.
     if(knownRare&&validId(v.rareId)&&knownRare[id]?.id===v.rareId){out.rareId=v.rareId;if(v.mission===true)out.mission=true;}
     if(Object.keys(out).length)result.levels[id]=out;
   }
   if(typeof raw.showGhost==='boolean')result.showGhost=raw.showGhost;
   if(isRecord(raw.cosmetics))for(const key of [...cosmeticCategories.filter(k=>k!=='food'),'food'] as CosmeticCategory[]){const choice=raw.cosmetics[key];if(typeof choice==='string')selectCosmetic(result,key,choice);}
 }catch{/* malformed/denied storage keeps the old passport untouched */}
 return result;
}
export function saveAdventure(storage:Pick<Storage,'setItem'>,data:AdventureData):boolean{
 try{const serialized=JSON.stringify(data);if(serialized.length>2_450_000)return false;storage.setItem(adventureKey,serialized);return true;}catch{return false;}
}
const rounded=(v:number,p=100)=>Math.round(v*p)/p;
function pack(f:GhostFrame):PackedFrame{const angle=Math.atan2(Math.sin(f.yaw),Math.cos(f.yaw));return [f.tick,rounded(f.x),rounded(f.y),rounded(f.z),rounded(angle,1000),rounded(f.roll,1000),rounded(f.lean,100),rounded(f.face,100)];}
function makeFrame(p:PackedFrame):GhostFrame{return {tick:p[0],x:p[1],y:p[2],z:p[3],yaw:p[4],roll:p[5],lean:p[6],face:p[7]};}
export function interpolateGhost(track:GhostTrack|null|undefined,tick:number):GhostFrame|null{
 if(!track||!Number.isFinite(tick)||tick<track.frames[0]?.[0]||tick>track.duration||track.frames.length<2)return null;
 let low=0,high=track.frames.length-1;
 while(high-low>1){const mid=(high+low)>>1;if(track.frames[mid][0]<=tick)low=mid;else high=mid;}
 const a=track.frames[low],b=track.frames[high],u=Math.max(0,Math.min(1,(tick-a[0])/(b[0]-a[0]))),lerp=(i:number)=>a[i]+(b[i]-a[i])*u;
 const f=makeFrame(a);f.tick=tick;f.x=lerp(1);f.y=lerp(2);f.z=lerp(3);f.yaw=a[4]+Math.atan2(Math.sin(b[4]-a[4]),Math.cos(b[4]-a[4]))*u;f.roll=lerp(5);f.lean=lerp(6);f.face=lerp(7);return f;
}
export interface RunObservation {checkpoint:boolean;normalStamps:number;itemUses:number;retries?:number;won?:boolean;rareIds?:readonly string[];secretIds?:readonly string[]}
export interface RunResult {levelId:string;completed:boolean;duration:number;checkpointTick:number|null;finishSplit:number|null;clean:boolean;noItem:boolean;rare:boolean;secret:boolean;mission:boolean;newGhost:boolean;newNoItem:boolean;unlocked:string[]}
export class RaceRun {
 private frames:PackedFrame[]=[];
 private stride=6;
 private lastTick=-1;
 private cachedResult:RunResult|null=null;
 private hasCheckpoint=false;
 private checkpointRare=false;private checkpointSecret=false;
 private observedWon=false;
 private normalStamps=0;
 itemUses=0;
 retries=0;
 collectedRare=false;collectedSecret=false;
 checkpointTick:number|null=null;
 constructor(public data:AdventureData,public levelId:string,public rare?:RareCollectible,public secret?:RareCollectible){if(!validId(levelId))throw new TypeError('Invalid adventure level id');}
 get splits(){return {checkpointTick:this.checkpointTick,elapsedTicks:Math.max(0,this.lastTick),currentSegment:this.checkpointTick===null?Math.max(0,this.lastTick):Math.max(0,this.lastTick-this.checkpointTick)};}
 stats(){return {retries:this.retries,itemUses:this.itemUses,collectedRare:this.collectedRare,collectedSecret:this.collectedSecret,normalStamps:this.normalStamps, ...this.splits};}
 private append(frame:PackedFrame,force=false){
   if(!validPacked(frame))return;
   const prev=this.frames.at(-1);
   if(prev&&frame[0]<=prev[0]){if(force&&frame[0]===prev[0])this.frames[this.frames.length-1]=frame;return;}
   if(!force&&prev&&frame[0]-prev[0]<this.stride)return;
   this.frames.push(frame);
   if(this.frames.length>maxTrackFrames&&!force){this.frames=this.frames.filter((_,i)=>i%2===0);this.stride*=2;}
 }
 observe(f:GhostFrame,o:RunObservation){
   if(this.cachedResult||!Number.isInteger(f.tick)||f.tick<this.lastTick||!validPacked(pack(f)))return false;
   this.lastTick=f.tick;
   if(Number.isInteger(o.itemUses)&&o.itemUses>=0)this.itemUses=Math.max(this.itemUses,o.itemUses);
   if(typeof o.retries==='number'&&Number.isInteger(o.retries)&&o.retries>=0)this.retries=Math.max(this.retries,o.retries);
   if(Number.isInteger(o.normalStamps)&&o.normalStamps>=0)this.normalStamps=Math.min(3,o.normalStamps);
   // Collection is authoritative from the actual game mechanic, not a second collision test.
   if(o.rareIds!==undefined)this.collectedRare=!!this.rare&&validId(this.rare.id)&&o.rareIds.includes(this.rare.id);
   if(o.secretIds!==undefined)this.collectedSecret=!!this.secret&&validId(this.secret.id)&&o.secretIds.includes(this.secret.id);
   if(o.checkpoint&&!this.hasCheckpoint){this.hasCheckpoint=true;this.checkpointTick=f.tick;this.checkpointRare=this.collectedRare;this.checkpointSecret=this.collectedSecret;}
   if(o.won&&o.checkpoint)this.observedWon=true;
   if(this.retries===0)this.append(pack(f),!!o.won);
   return true;
 }
 retry(f:GhostFrame,fromCheckpoint:boolean){
   if(this.cachedResult)return;
   this.retries++;this.frames=[];this.observedWon=false;
   // The timer and successful item-use count stay cumulative even on a checkpoint retry.
   this.lastTick=Math.max(this.lastTick,f.tick);
   this.collectedRare=fromCheckpoint&&this.checkpointRare;this.collectedSecret=fromCheckpoint&&this.checkpointSecret;
   if(!fromCheckpoint){this.hasCheckpoint=false;this.checkpointTick=null;this.checkpointRare=false;this.checkpointSecret=false;}
 }
 finish(frame:GhostFrame,normalStamps:number,canCommit=true):RunResult{
   if(this.cachedResult)return this.cachedResult;
   const completed=canCommit&&this.observedWon&&this.hasCheckpoint&&ticks(frame.tick)&&ticks(this.checkpointTick)&&this.checkpointTick<frame.tick&&frame.tick===this.lastTick&&validPacked(pack(frame));
   const out:RunResult={levelId:this.levelId,completed, duration:frame.tick,checkpointTick:this.checkpointTick,finishSplit:this.checkpointTick===null?null:frame.tick-this.checkpointTick,clean:this.retries===0,noItem:this.itemUses===0,rare:this.collectedRare,secret:this.collectedSecret,mission:this.collectedRare&&normalStamps>=3&&this.normalStamps>=3,newGhost:false,newNoItem:false,unlocked:[]};
   if(!completed)return out;
   const before=new Set(cosmeticCategories.flatMap(k=>cosmeticOptions[k].filter(x=>cosmeticAllowed(this.data,k,x.id)).map(x=>k+':'+x.id)));
   const prev=this.data.levels[this.levelId]??{};const next:LevelProgress={...prev};if(this.levelId==="turntable")next.routeRevision="v10-final";
   if(out.clean&&(next.cleanBest===undefined||frame.tick<next.cleanBest)){
      next.cleanBest=frame.tick;this.append(pack(frame),true);
      const candidate=decodeTrack({duration:frame.tick,checkpointTick:this.checkpointTick,itemUses:this.itemUses,frames:this.frames},frame.tick);if(candidate){next.ghost=candidate;out.newGhost=true;}else delete next.ghost;
   }
   if(out.noItem&&(next.noItemBest===undefined||frame.tick<next.noItemBest)){next.noItemBest=frame.tick;out.newNoItem=true;}
   if(out.rare&&this.rare&&validId(this.rare.id)){next.rareId=this.rare.id;if(out.mission)next.mission=true;}
   if(out.secret&&this.secret&&validId(this.secret.id))next.secretId=this.secret.id;
   if(Object.keys(next).length)this.data.levels[this.levelId]=next;
   out.unlocked=cosmeticCategories.flatMap(k=>cosmeticOptions[k].filter(x=>cosmeticAllowed(this.data,k,x.id)&&!before.has(k+':'+x.id)).map(x=>x.name));
   this.cachedResult=out;return out;
 }
}
