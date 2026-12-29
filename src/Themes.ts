import type {Chapter,Palette} from "./Campaign";
import type {Box} from "./Config";
export type SurfaceKind="dry"|"snow"|"ice"|"wet";
export interface SurfaceZone {from:number;to:number;kind:SurfaceKind}
export interface SpeedZone {from:number;to:number;limit:number;kind:"school"}
export interface Sweeper {z:number;radius:number;amplitude:number;period:number;phase:number}
export type GateStyle="lantern"|"school"|"snow";
export type ThemeId="post"|"expedition"|"spring"|"winter"|"campus"|"workshop"|"woodland"|"clockwork";
export interface Theme {id:ThemeId;name:string;en:string;icon:string;first:number;last:number;summary:string;color:string}
export const themes:Theme[]=[
 {id:"post",name:"初程邮路",en:"FIRST DELIVERY",icon:"Ⅰ",first:0,last:2,summary:"从基础操控到信号闸门",color:"#b98543"},
 {id:"expedition",name:"远行挑战",en:"HIGH COUNTRY",icon:"Ⅱ",first:3,last:5,summary:"连续跳跃、横风与S形山道",color:"#66866f"},
 {id:"spring",name:"春节喜市",en:"LUNAR NEW YEAR",icon:"春",first:6,last:7,summary:"灯笼节奏闸门、红包与双腾跃",color:"#b94e36"},
 {id:"winter",name:"冬日冰雪",en:"SNOW & ICE",icon:"雪",first:8,last:9,summary:"真实低摩擦、滑行与冰面回旋",color:"#487eae"},
 {id:"campus",name:"星光校园",en:"SCHOOL DAYS",icon:"校",first:10,last:11,summary:"限速礼让、湿路和滚动体育球",color:"#597d75"},
 {id:"workshop",name:"玩具工坊",en:"TOY WORKSHOP",icon:"齿",first:12,last:13,summary:"双向输送带与会升降的齿轮平台",color:"#b6804c"},
 {id:"woodland",name:"山林探邮",en:"WOODLAND TRAILS",icon:"林",first:14,last:15,summary:"起伏浮木与瀑布分岔捷径",color:"#537d5b"},
 {id:"clockwork",name:"钟楼秘境",en:"CLOCKWORK POST",icon:"钟",first:16,last:17,summary:"分拣神秘邮包、完成转盘终局",color:"#8a6e9c"},
];
export const themeFor=(i:number)=>themes.find(t=>i>=t.first&&i<=t.last)??themes[0];
export const themeStage=(i:number)=>i-themeFor(i).first+1;
export const themeTotal=(t:Theme)=>t.last-t.first+1;
export const surfaceLabel:Record<SurfaceKind,string>={dry:"干燥路面",snow:"积雪",ice:"结冰路面",wet:"湿滑地砖"};
interface Traction {drag:number;brake:number;grip:number;turn:number;accel:number;drive:number}
export const traction:Record<SurfaceKind,Traction>={
 dry:{drag:1,brake:1,grip:1,turn:1,accel:1,drive:1},
 snow:{drag:.35,brake:.43,grip:.38,turn:.72,accel:.76,drive:.90},
 ice:{drag:.20,brake:.29,grip:.18,turn:.62,accel:.58,drive:.84},
 wet:{drag:.66,brake:.68,grip:.60,turn:.84,accel:.86,drive:.95},
};
export function surfaceAt(L:Chapter|undefined,z:number):SurfaceKind{return L?.surfaces?.find(s=>z>=s.from&&z<s.to)?.kind??"dry"}
export const speedZoneAt=(L:Chapter|undefined,z:number)=>L?.speedZones?.find(s=>z>=s.from&&z<s.to);
export const sweeperX=(s:Sweeper,tick:number)=>s.amplitude*Math.sin((tick/60+s.phase)*Math.PI*2/s.period);
export const gateSchedule=(style:GateStyle|undefined,i:number)=>style==="lantern"?{period:8.2,closed:2.0,rise:1,openEnd:6.8,offset:i*3.1}:style==="school"?{period:9,closed:3.0,rise:.95,openEnd:7.85,offset:i*3.5}:style==="snow"?{period:9.4,closed:2.2,rise:1,openEnd:8.0,offset:i*3.2}:null;
export function themedLift(style:GateStyle|undefined,tick:number,i:number):number|null{
 const q=gateSchedule(style,i);if(!q)return null;
 const t=((tick/60+q.offset)%q.period+q.period)%q.period;
 if(t<q.closed)return 0;if(t<q.closed+q.rise)return Math.sin((t-q.closed)/q.rise*Math.PI/2);
 if(t<q.openEnd)return 1;if(t<q.openEnd+q.rise)return Math.cos((t-q.openEnd)/q.rise*Math.PI/2);return 0;
}
export function icePathX(z:number){const u=Math.max(0,Math.min(1,(z-8)/40));return 3.0*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u)}
const lane=(name:string,x:number,z0:number,z1:number,w:number):Box=>[name,x,(z0+z1)/2,w,z1-z0,0,.46];
const flag=(name:string,x:number,z:number,w:number):Box=>[name,x,z,w,1.25,2,2];
const iceCurve:Box[]=[];for(let z=8;z<48;z+=2.8){const n=Math.min(48,z+2.8),a=icePathX(z),b=icePathX(n);iceCurve.push(["iceCurve",(a+b)/2,(z+n)/2,4.65,Math.hypot(b-a,n-z)+.52,0,.46,0,Math.atan2(b-a,n-z)])}
const spring1:Palette={sky:0x6c3446,horizon:0xfad09c,fog:0xe7b78d,floor:0x8c4637,boards:[0xb77955,0xc69069,0xd3a37b],trim:0x74372f,accent:0xe95335,shadow:0x764232};
const spring2:Palette={sky:0x45304e,horizon:0xf6be8d,fog:0xbf9a98,floor:0x784339,boards:[0xa86552,0xb57d61,0xc18c6d],trim:0x65323e,accent:0xe6b647,shadow:0x593744};
const snow1:Palette={sky:0x83aebf,horizon:0xeaf4ef,fog:0xc9dee6,floor:0x8ba8b6,boards:[0xc3d8df,0xd3e1e3,0xbdcfd8],trim:0x6a8b9d,accent:0x377cae,shadow:0x547487};
const snow2:Palette={sky:0x587b9e,horizon:0xdde9f0,fog:0xb7cfe0,floor:0x6c92b1,boards:[0xa8cedc,0xc1dce8,0x9cc4d8],trim:0x52738d,accent:0x226eac,shadow:0x415d78};
const school1:Palette={sky:0x86adc4,horizon:0xffe9c5,fog:0xc5d8d8,floor:0x937f66,boards:[0xd6c5aa,0xe4d5bd,0xcebfab],trim:0x76695e,accent:0x347f78,shadow:0x4c696a};
const school2:Palette={sky:0x7aacc8,horizon:0xffd9ad,fog:0xbccfcb,floor:0x9a735b,boards:[0xa77d67,0xb78e76,0xbd9279],trim:0x5c6260,accent:0x3e8b75,shadow:0x5b6156};

export const additionalChapters:Chapter[]=[
 {id:"lanternstreet",name:"福灯长街",en:"LANTERN MARKET",line:"第一阶段：沿新春市集寄送喜帖。抓住两盏福灯亮起的时机，收集三枚红包邮戳。",tip:"红灯在黄线前减速停候；绿灯升起后直行。",badge:"福灯邮戳",mark:"07",difficulty:3,par:33,end:43,save:20,spawnX:0,boxes:[lane("springStreet",0,-6,10,7.6),lane("lanternGateLane",0,10,17,5.2),lane("springPlaza",0,17,26,7),lane("lanternGateLane",0,26,35,5.2),lane("springEnd",0,35,46,6.7),flag("save",0,20,6.5),flag("end",0,43,6.4)],jumps:[],crumbs:[[0,5],[0,22],[0,40]],gates:[13,30],gateStyle:"lantern",wind:null,palette:spring1,theme:"spring"},
 {id:"dragondance",name:"舞龙彩桥",en:"NEW YEAR BRIDGES",line:"第二阶段：穿过挂满红绸的舞龙广场，两次飞跃节庆彩桥，再赶上灯门节奏。",tip:"绿带开始蓄力、红带松开；中段灯门先停看绿灯。",badge:"彩桥邮戳",mark:"08",difficulty:5,par:39,end:52,save:20,spawnX:0,boxes:[lane("springStreet",0,-6,12.1,6.5),lane("springLanding",0,14.2,23,6.2),lane("lanternGateLane",0,23,33,5.2),lane("springBridge",0,33,40.2,5.1),lane("springLanding",0,42.2,56,5.8),flag("save",0,20,5.8),flag("end",0,52,5.5)],jumps:[[6.8,11.2],[34.3,39.4]],crumbs:[[0,4],[0,21],[0,49]],gates:[27],gateStyle:"lantern",wind:null,palette:spring2,theme:"spring"},
 {id:"snowplaza",name:"初雪滑行场",en:"FIRST SNOW PLAZA",line:"第一阶段：积雪和亮冰有真实不同抓地力。宽广雪场可练习急转打滑与滑行，末段冰门要求提前刹车。",tip:"冰雪刹车要留更长距离，保持2.2m/s附近再轻转向；打滑松W与方向键，轻按S。",badge:"雪花邮戳",mark:"09",difficulty:4,par:48,end:44,save:20,spawnX:0,boxes:[lane("winterDry",0,-6,6,8.6),lane("snowPlaza",0,6,22,14.2),lane("iceGateLane",0,22,35,5.5),lane("winterGrip",0,35,48,7.4),flag("save",0,20,12),flag("end",0,44,7)],jumps:[],crumbs:[[0,4],[0,18.5],[0,41]],gates:[29],gateStyle:"snow",surfaces:[{from:6,to:22,kind:"snow"},{from:22,to:35,kind:"ice"}],wind:null,palette:snow1,theme:"winter",adventure:{rares:[],items:[{id:"snow-grip",kind:"grip",x:-2.3,z:5.3,y:.72}]}},
 {id:"icecurve",name:"冰湖回旋道",en:"ICE LAKE SWITCHBACK",line:"第二阶段：湖面冻结的S形桥面，惯性保留方向和速度。曲线上的冰比积雪更滑，尽量低速、短按修舵。",tip:"青色线前松W；建议冰上1.6–2.2m/s，轻按A/D，切勿高速急转。",badge:"冰晶邮戳",mark:"10",difficulty:6,par:56,end:56,save:29,spawnX:icePathX(29.8),boxes:[lane("winterDry",0,-6,8.1,8),...iceCurve,lane("winterGrip",0,47.9,60,7.0),flag("save",icePathX(29),29,4.45),flag("end",0,56,6.6)],jumps:[],crumbs:[[icePathX(16),16],[icePathX(34),34],[icePathX(46),46]],gates:[],surfaces:[{from:8,to:48,kind:"ice"}],path:"ice",wind:null,palette:snow2,theme:"winter",adventure:{rares:[],items:[{id:"ice-grip",kind:"grip",x:-2.3,z:5.3,y:.72}]}},
 {id:"schoolcrossing",name:"课间斑马线",en:"SCHOOL CROSSING",line:"第一阶段：给老师送请柬。校园黄黑减速带后限速2.6m/s，铃响时横杆开放。超速持续后会失衡重试。",tip:"看到2.6限速提示提前松W；斑马线维持低速，绿灯后再经过。",badge:"课铃邮戳",mark:"11",difficulty:4,par:51,end:45,save:23,spawnX:0,boxes:[lane("schoolCorridor",0,-6,10,7.6),lane("schoolCrosswalk",0,10,19,5.3),lane("schoolYard",0,19,28,8),lane("schoolCrosswalk",0,28,37,5.3),lane("schoolEnd",0,37,49,7),flag("save",0,23,7.5),flag("end",0,45,6.8)],jumps:[],crumbs:[[0,5],[0,23],[0,40]],gates:[15,33],gateStyle:"school",speedZones:[{from:10,to:18,limit:2.6,kind:"school"},{from:28,to:36,limit:2.6,kind:"school"}],wind:null,palette:school1,theme:"campus"},
 {id:"sportsday",name:"星光运动场",en:"SPORTS DAY",line:"第二阶段：体育课的橙色练习球在赛道横向滚动。观察球的节拍，绕开或停候，在湿地砖上提前减速。",tip:"球滚过标线后再前进；湿地面不要急刹急转，最后一道沙坑要蓄力跳。",badge:"运动章",mark:"12",difficulty:6,par:62,end:62,save:28,spawnX:0,boxes:[lane("schoolTrack",0,-6,12,8.5),lane("court",0,12,24,8),lane("schoolWet",0,24,37,7.4),lane("schoolJump",0,37,49.2,6.5),lane("schoolLanding",0,51.2,66,7),flag("save",0,28,6.9),flag("end",0,62,6.6)],jumps:[[43.2,48.4]],crumbs:[[0,5],[0,28],[0,59]],gates:[],sweepers:[{z:16,radius:.67,amplitude:3.1,period:5.4,phase:.4},{z:35,radius:.70,amplitude:2.75,period:6,phase:1.5}],surfaces:[{from:24,to:37,kind:"wet"}],wind:null,palette:school2,theme:"campus"},
];
