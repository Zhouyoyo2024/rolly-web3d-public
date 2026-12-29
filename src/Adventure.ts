import type {Chapter,Palette} from "./Campaign";
import type {Box} from "./Config";
import type {ItemSpawn} from "./Items";

export type Mechanism="belt"|"lift"|"float"|"turntable";
export interface Belt {id:string;from:number;to:number;x:number;width:number;speed:number}
export interface MovingDeck {id:string;kind:Exclude<Mechanism,"belt">;x:number;z:number;w:number;d:number;h:number;top:number;phase?:number;rise?:number;disk?:boolean}
export interface Rare {id:string;x:number;z:number;y?:number}
export interface Parcel {id:string;color:"blue"|"gold";name:string;x:number;z:number;targetX:number;targetZ:number;gateZ:number}
export interface Secret extends Rare { name:string }
export interface AdventureSpec {secret?:Secret;belts?:Belt[];decks?:MovingDeck[];rares:Rare[];items:ItemSpawn[];parcels?:Parcel[];branch?:boolean}
export interface DeckPose {x:number;y:number;z:number;yaw:number;roll:number}
export interface AdventureSnapshot {rares:string[];secrets:string[];parcel:string|null;delivered:string[];route:"safe"|"shortcut"|null}
export interface AdventureView extends AdventureSnapshot {platforms:{id:string;kind:MovingDeck["kind"];pose:DeckPose}[];mechanicZone:string;beltSpeed:number;gates:{id:string;open:number}[];supportDeck:string|null}

const lane=(name:string,x:number,z0:number,z1:number,w:number,top=0):Box=>[name,x,(z0+z1)/2,w,z1-z0,top,.46];
const flag=(name:string,x:number,z:number,w:number,top=0):Box=>[name,x,z,w,1.25,top+2,2];
const ramp=(name:string,x:number,z0:number,z1:number,w:number,from:number,to:number):Box=>[name,x,(z0+z1)/2,w,Math.hypot(z1-z0,to-from),(from+to)/2,.46,-Math.atan2(to-from,z1-z0)];
const item=(id:string,kind:ItemSpawn["kind"],x:number,z:number,y=.72):ItemSpawn=>({id,kind,x,z,y});
const rare=(id:string,x:number,z:number,y=.72):Rare=>({id,x,z,y});
const deck=(id:string,kind:MovingDeck["kind"],z:number,w:number,d:number,top=0,phase=0,rise=.9):MovingDeck=>({id,kind,x:0,z,w,d,h:.44,top,phase,rise,disk:kind==="turntable"});
const toy:Palette={sky:0x748e99,horizon:0xf9d79b,fog:0xc0b5a0,floor:0x685d50,boards:[0xbfa77a,0xd6b37c,0x9eaeb0],trim:0x544f50,accent:0xbf6b47,shadow:0x584d42};
const forest:Palette={sky:0x79a8a7,horizon:0xe7d1a8,fog:0xa7c5b2,floor:0x526e61,boards:[0xb49066,0xcba77b,0x9d846d],trim:0x455e51,accent:0x3b966f,shadow:0x3c5b54};
const clock:Palette={sky:0x404863,horizon:0xf4c7a2,fog:0x9890a4,floor:0x635966,boards:[0xa9978d,0xc4aea1,0x9da1b1],trim:0x554559,accent:0xd5a65e,shadow:0x493e56};
// Two geometrically separate physical branches; the safe track curves farther
// through the forest, the direct line jumps the gorge and carries the rare seal.
export const safeX=(z:number)=>z<9?0:z<17?-4.35*Math.min(1,(z-9)/8):z<33?-4.35-.95*Math.sin((z-17)/16*Math.PI):z<42?-4.35*(42-z)/9:0;
const safeRoad:Box[]=[];
for(let z=9;z<42;z+=2){const n=Math.min(z+2,42),a=safeX(z),b=safeX(n);safeRoad.push(["safeTrail",(a+b)/2,(z+n)/2,3.0,Math.hypot(b-a,n-z)+.60,0,.46,0,Math.atan2(b-a,n-z)])}
// Curved continuous collider strips rather than a paint-only bend or secret.
function curvedRoad(name:string,from:number,to:number,width:number,fn:(z:number)=>number):Box[]{
 const out:Box[]=[];for(let z=from;z<to;z+=1.5){const n=Math.min(to,z+1.5),a=fn(z),b=fn(n);out.push([name,(a+b)/2,(z+n)/2,width,Math.hypot(b-a,n-z)+.60,0,.46,0,Math.atan2(b-a,n-z)])}return out;
}
const clamp01=(x:number)=>Math.max(0,Math.min(1,x));
export const secretX=(z:number)=>3.65*Math.sin(Math.PI*clamp01((z-29)/13));
export const clockPathX=(z:number)=>2.45*Math.sin(2*Math.PI*clamp01((z-22.5)/21));
const hiddenRoad=curvedRoad("hiddenTrail",29,42,2.85,secretX);
const clockRoad=curvedRoad("clockCurve",22.5,43.5,3.8,clockPathX);
export const adventureChapters:Chapter[]=[
 {id:"conveyor",name:"积木输送带",en:"THE TOY CONVEYOR",line:"沿玩具工坊的双色输送带送货。顺向皮带助推，逆向皮带拖慢；保持平衡或选择平稳侧道。",tip:"顺带松 W 控速，逆带适度加速；E 使用拾取的道具。",badge:"积木邮章",mark:"13",difficulty:4,par:34,end:49,save:25,spawnX:0,theme:"workshop",palette:toy,
 boxes:[lane("toyFloor",0,-6,53,9.2),flag("save",0,25,8.8),flag("end",0,49,8.8)],jumps:[],crumbs:[[0,4],[0,25.8],[0,46]],gates:[],wind:null,
 adventure:{belts:[{id:"belt-forward",from:8,to:20,x:0,width:4.4,speed:2.25},{id:"belt-back",from:29,to:41,x:0,width:4.4,speed:-1.45}],rares:[rare("conveyor-gold",-3.35,16)],items:[item("conveyor-honey","honey",0,5.6),item("conveyor-balance","balance",-3.2,27)]}},
 {id:"gearlift",name:"齿轮升降台",en:"THE GEAR ELEVATOR",line:"工作台之间有真正上下升降的齿轮托盘。等托盘与入口齐平再登上，抬高后从另一端离开。",tip:"黄线前刹车，升降台低位登台，高位驶出。",badge:"齿轮邮章",mark:"14",difficulty:5,par:56,end:47,save:32,spawnX:0,theme:"workshop",palette:toy,
 boxes:[lane("toyFloor",0,-6,12.1,6.5),lane("upperFloor",0,19.85,25.5,6.1,.9),ramp("downRamp",0,25.35,30.25,6.1,.9,0),lane("toyFloor",0,30.1,51,6.5),flag("save",0,32,6),flag("end",0,47,6)],jumps:[],crumbs:[[0,4],[0,32.8],[0,45]],gates:[],wind:null,
 adventure:{decks:[deck("gear-elevator","lift",16,6.1,8.1,0,0,.9)],rares:[rare("gearlift-gold",2.0,23,.9+.72)],items:[item("gearlift-balance","balance",0,6),item("gearlift-honey","honey",-1.7,34)]}},
 {id:"floatbridge",name:"溪谷浮木桥",en:"THE FLOATING LOGS",line:"溪水带动浮木板上下起伏；车轮偏在一侧会压低桥面，慢速居中，避免在湿木上急转。",tip:"浮桥逐段起伏并倾斜，建议 2.2m/s 居中轻转。",badge:"溪流邮章",mark:"15",difficulty:5,par:56,end:52,save:35,spawnX:0,theme:"woodland",palette:forest,
 boxes:[lane("forestFloor",0,-6,10.1,7),lane("island",0,33.9,56,6),flag("save",0,35,5.6),flag("end",0,52,5.6)],jumps:[],crumbs:[[0,4],[0,35.8],[0,49]],gates:[],wind:null,surfaces:[{from:10,to:34,kind:"wet"}],
 adventure:{decks:Array.from({length:6},(_,i)=>deck("float-"+i,"float",12+4*i,3.5,4.12,0,i*1.11)),rares:[rare("floatbridge-gold",2.0,40)],items:[item("float-balance","balance",0,6.5),item("float-grip","grip",0,12)]}},
 {id:"waterfall",name:"瀑布树栈",en:"THE WATERFALL TRAILS",line:"右侧青木栈道平缓但更长，直行窄桥需要蓄力跃过断崖，可收珍藏邮章；两条路在瀑布下重新相遇。",tip:"右侧青色长路更稳；直走红色窄桥需蓄力跳，敢冒险才可拾珍藏。",badge:"瀑布邮章",mark:"16",difficulty:5,par:58,end:52,save:43,spawnX:0,theme:"woodland",palette:forest,
 boxes:[lane("forestFloor",0,-6,10.1,10.5),...safeRoad,lane("dangerTrail",0,9.9,22.2,2.7),lane("dangerTrail",0,24.5,42.1,2.7),...hiddenRoad,lane("merge",0,41.9,56,7),flag("save",0,43,6.6),flag("end",0,52,6.6)],jumps:[[16.8,21.2]],crumbs:[[0,4],[0,43.8],[0,49]],gates:[],wind:null,
 adventure:{branch:true,secret:{id:"waterfall-moss-seal",name:"苔石秘印",x:secretX(35.5),z:35.5,y:.72},rares:[rare("waterfall-gold",0,27)],items:[item("waterfall-balance","balance",-3.35,13.5),item("waterfall-honey","honey",0,31),item("waterfall-compass","compass",.75,28.8)]}},
 {id:"sorting",name:"神秘邮包",en:"THE SECRET PARCELS",line:"先取蓝色邮包交至蓝色分拣台，再取金色邮包交至金色分拣台。完成交接才能升起对应的门。",tip:"蓝包在左（+X）→ 蓝台，再取金包右（−X）→ 金台。不要撞未开启的门。",badge:"分拣邮章",mark:"17",difficulty:5,par:70,end:52,save:24,spawnX:0,theme:"clockwork",palette:clock,
 boxes:[lane("clockFloor",0,-6,56,9.2),flag("save",0,24,8.8),flag("end",0,52,8.8)],jumps:[],crumbs:[[0,4],[0,24.8],[0,49]],gates:[],wind:null,
 adventure:{parcels:[{id:"blue-mail",color:"blue",name:"蓝色邮包",x:2.0,z:9,targetX:2,targetZ:15,gateZ:20},{id:"gold-mail",color:"gold",name:"金色邮包",x:-2,z:31,targetX:-2,targetZ:37,gateZ:43}],rares:[rare("sorting-gold",1.8,46)],items:[item("sorting-honey","honey",0,5.5),item("sorting-balance","balance",0,28)]}},
 {id:"turntable",name:"钟楼大转盘",en:"THE CLOCKTOWER FINALE",line:"旋转钟盘之后是连续弯道、横向滚动齿轮和断桥跳跃。掌握四种挑战，抵达钟楼终站。",tip:"低速出盘；连续弯轻按 A/D，观察齿轮通过时机，再蓄力跨桥。",badge:"钟楼邮章",mark:"18",difficulty:6,par:86,end:82,save:44,spawnX:0,theme:"clockwork",palette:clock,
 boxes:[lane("clockFloor",0,-6,11.2,6.5),lane("clockFloor",0,19.8,23,6.5),...clockRoad,lane("clockFloor",0,43.3,53.1,6.6),lane("clockFloor",0,52.9,62.2,5.8),lane("clockFloor",0,64.5,86,6.6),flag("save",0,44,6.4),flag("end",0,82,6.2)],jumps:[[56.8,61.2]],crumbs:[[0,4],[0,44.8],[0,79]],gates:[],sweepers:[{z:48.5,radius:.62,amplitude:2.55,period:5.8,phase:.3}],wind:null,
 adventure:{decks:[deck("clock-dial","turntable",15.5,9.0,9.0)],rares:[rare("turntable-gold",2.15,75)],items:[item("clock-balance","balance",0,6.5),item("clock-honey","honey",clockPathX(34.5),34.5),item("clock-spring","spring",0,55)]}}
];
export const beltAt=(spec:AdventureSpec|undefined,p:{x:number;z:number})=>spec?.belts?.find(b=>p.z>=b.from&&p.z<b.to&&Math.abs(p.x-b.x)<=b.width/2);
export function liftFraction(tick:number,phase=0){
 const t=((tick/60+phase)%9+9)%9;
 if(t<3)return 0;if(t<4.8)return .5-.5*Math.cos(Math.PI*(t-3)/1.8);
 if(t<7.2)return 1;return .5+.5*Math.cos(Math.PI*(t-7.2)/1.8)
}
export function platformPose(d:MovingDeck,tick:number,load=0):DeckPose {
 const t=tick/60+(d.phase??0);
 if(d.kind==="lift")return {x:d.x,y:d.top+(d.rise??.9)*liftFraction(tick,d.phase),z:d.z,yaw:0,roll:0};
 if(d.kind==="float")return {x:d.x,y:d.top+.055*Math.sin(t*1.7),z:d.z,yaw:.025*Math.sin(t*.95),roll:.065*Math.sin(t*1.27)-.105*Math.max(-1,Math.min(1,load))};
 return {x:d.x,y:d.top,z:d.z,yaw:t*.32,roll:0};
}
export function near(p:{x:number;y:number;z:number},q:{x:number;z:number;y?:number},r=.85){return Math.hypot(p.x-q.x,p.z-q.z)<=r&&Math.abs(p.y-(q.y??.72))<1.0}
export class AdventureRun {
 rares=new Set<string>();secrets=new Set<string>();parcel:string|null=null;delivered=new Map<string,number>();route:"safe"|"shortcut"|null=null;
 platformPoses=new Map<string,DeckPose>();load=new Map<string,number>();supportDeck:string|null=null;
 beltSpeed=0;mechanicZone="";
 constructor(public spec?:AdventureSpec){for(const d of spec?.decks??[])this.platformPoses.set(d.id,platformPose(d,0))}
 step(tick:number,p:{x:number;y:number;z:number},emit:(name:string)=>void){
  const spec=this.spec;if(!spec)return;
  for(const r of spec.rares)if(!this.rares.has(r.id)&&near(p,r,.75)){this.rares.add(r.id);emit("rare:"+r.id)}
  if(spec.secret&&!this.secrets.has(spec.secret.id)&&near(p,spec.secret,.78)){this.secrets.add(spec.secret.id);emit("secret:"+spec.secret.id)}
  if(spec.branch&&p.z>=19&&p.z<33&&this.route===null){this.route=p.x<-2.2?"safe":"shortcut";emit("route:"+this.route)}
  for(const row of spec.parcels??[]){
   if(!this.parcel&&!this.delivered.has(row.id)&&near(p,row,1.1)){this.parcel=row.id;emit("parcel:"+row.id)}
   if(this.parcel===row.id&&near(p,{x:row.targetX,z:row.targetZ},1.25)){
    this.parcel=null;this.delivered.set(row.id,tick);emit("deliver:"+row.id);
   }
  }
 }
 gateOpen(id:string,tick:number){const t=this.delivered.get(id);return t===undefined?0:Math.min(1,Math.max(0,(tick-t)/52))}
 complete(){return (this.spec?.parcels??[]).every(p=>this.delivered.has(p.id))}
 snapshot():AdventureSnapshot{return {rares:[...this.rares],secrets:[...this.secrets],parcel:this.parcel,delivered:[...this.delivered.keys()],route:this.route}}
 restore(s:AdventureSnapshot,tick:number){this.rares=new Set(s.rares);this.secrets=new Set(s.secrets??[]);this.parcel=s.parcel;this.delivered=new Map(s.delivered.map(id=>[id,tick-60]));this.route=s.route}
 view(tick:number):AdventureView{return {...this.snapshot(),platforms:(this.spec?.decks??[]).map(d=>({id:d.id,kind:d.kind,pose:this.platformPoses.get(d.id)!})),mechanicZone:this.mechanicZone,beltSpeed:this.beltSpeed,gates:(this.spec?.parcels??[]).map(p=>({id:p.id,open:this.gateOpen(p.id,tick)})),supportDeck:this.supportDeck}}
}
