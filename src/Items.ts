// Fixed-step inventory: simulation state only. Rendering and wall clocks must
// never mutate it. One carried item and at most one timed effect.
export type ItemKind = "honey" | "grip" | "balance" | "spring" | "compass";
export const SPRING_JUMP_MULTIPLIER=1.18;
export interface ItemSpawn {
  id: string;
  kind: ItemKind;
  x: number;
  z: number;
  /** The pickup centre in world coordinates (default .72, the wheel centre on a level deck). */
  y?: number;
}
interface ItemDefinition {
  name: string;
  label: string;
  hint: string;
  durationTicks: number;
  durationSeconds: number;
  color: number;
}
export const itemDefs: Readonly<Record<ItemKind, Readonly<ItemDefinition>>> = Object.freeze({
  honey: Object.freeze({name:"蜂蜜糖",label:"蜂蜜糖",hint:"3 秒提升主动前进加速度与速度上限；不自动推进，刹车即结束。",durationTicks:180,durationSeconds:3,color:0xe9a33a}),
  grip: Object.freeze({name:"防滑爪套",label:"防滑爪套",hint:"4 秒增强冰雪/湿地的抓地和制动；不能立即解除已发生的打滑。",durationTicks:240,durationSeconds:4,color:0x4bb9c1}),
  balance: Object.freeze({name:"松果平衡",label:"松果平衡",hint:"3 秒加强平衡恢复；仍会失衡、碰撞或坠落。",durationTicks:180,durationSeconds:3,color:0xca8453}),
  spring: Object.freeze({name:"弹力弹簧",label:"弹力弹簧",hint:"8 秒内下一次合法蓄力跳的起跳速度提升18%；不自动起跳。仅一次，逾期失效。",durationTicks:480,durationSeconds:8,color:0xe8b85d}),
  compass: Object.freeze({name:"探险罗盘",label:"探险罗盘",hint:"6 秒内在附近提示可发现的秘密通道或珍藏；不代操作，不改变运动物理。",durationTicks:360,durationSeconds:6,color:0x5eb8a4}),
});
export const itemKinds = Object.freeze(["honey","grip","balance","spring","compass"] as const);
const isKind = (k:unknown): k is ItemKind => typeof k==="string" && Object.hasOwn(itemDefs,k);

export interface ItemEffect {
  /** Multiply active drive impulse, not current velocity. */
  power:number;
  /** Multiply the target drive speed, not a velocity clamp. */
  maxSpeed:number;
  /** Apply these four traction factors only on ice, snow or wet terrain. */
  brake:number; grip:number; turn:number; accel:number;
  /** Scale desired body lean, restoring spring, and damping during balance recovery. */
  leanResponse:number; leanSpring:number; leanRestore:number;
  /** Existing skid state must continue normally; no magic immunity. */
  spinRecover:number;
}
const neutral: Readonly<ItemEffect> = Object.freeze({power:1,maxSpeed:1,brake:1,grip:1,turn:1,accel:1,leanResponse:1,leanSpring:1,leanRestore:1,spinRecover:1});
const effectsFor: Readonly<Record<ItemKind,Readonly<ItemEffect>>> = Object.freeze({
  honey: Object.freeze({...neutral,power:1.38,maxSpeed:1.18}),
  grip: Object.freeze({...neutral,brake:1.8,grip:1.8,turn:1.12,accel:1.24}),
  balance: Object.freeze({...neutral,leanResponse:.78,leanSpring:1.35,leanRestore:1.12}),
  // Spring is consumed atomically by the existing legal jump branch only.
  // Compass affects visual/route hints only, never solver parameters.
  spring: neutral,
  compass: neutral,
});
export interface ItemActive {readonly kind:ItemKind;readonly remainingTicks:number}
export interface ItemUseContext {
  mode:string;
  ground:boolean;
  charging:boolean;
  braking:boolean;
  /** Grip must never instantly cancel an existing skid. */
  spinning?:boolean;
  /** Explicit false means there is no eligible secret/collectible to reveal. */
  compassAvailable?:boolean;
}
export interface ItemSnapshot {
  readonly version:1;
  readonly stageKey:string;
  readonly held:ItemKind|null;
  readonly picked:readonly string[];
}
const finite = (n:unknown): n is number => typeof n==="number" && Number.isFinite(n);
export class Items {
  readonly spawns: readonly Readonly<ItemSpawn>[];
  private readonly byId = new Map<string,Readonly<ItemSpawn>>();
  private readonly stageKey:string;
  private pickedIds = new Set<string>();
  private carried:ItemKind|null = null;
  private running:ItemActive|null = null;
  constructor(spawns:readonly ItemSpawn[] = []) {
    this.spawns = Object.freeze(spawns.map(i=>{
      if(!i || typeof i.id!=="string" || !i.id.trim() || this.byId.has(i.id) ||
        !isKind(i.kind) || !finite(i.x) || !finite(i.z) || (i.y!==undefined && !finite(i.y))) {
        throw new TypeError("Invalid or duplicate item spawn");
      }
      const copy:Readonly<ItemSpawn> = Object.freeze({...i});
      this.byId.set(copy.id,copy);
      return copy;
    }));
    // Sort IDs so recreating the same chapter with a different iteration order
    // keeps the snapshot valid, but a different chapter/layout cannot import it.
    this.stageKey = JSON.stringify([...this.spawns].sort((a,b)=>a.id.localeCompare(b.id))
      .map(({id,kind,x,y,z})=>[id,kind,x,y??.72,z]));
  }
  get held():ItemKind|null { return this.carried; }
  get active():ItemActive|null { return this.running; }
  get picked():ReadonlySet<string> { return this.pickedIds; }
  pickup(id:string):boolean {
    const spawn=this.byId.get(id);
    if(this.carried || !spawn || this.pickedIds.has(id)) return false;
    this.pickedIds.add(id);
    this.carried=spawn.kind;
    return true;
  }
  pickupNear(pos:{x:number;y:number;z:number}, radius=.78):Readonly<ItemSpawn>|null {
    if(this.carried || !finite(pos.x) || !finite(pos.y) || !finite(pos.z) || !finite(radius) || radius<=0) return null;
    const r2=radius*radius;
    let best:Readonly<ItemSpawn>|null=null, bestD2=Infinity;
    for(const spawn of this.spawns){
      if(this.pickedIds.has(spawn.id) || Math.abs(pos.y-(spawn.y??.72))>.62) continue;
      const d2=(spawn.x-pos.x)**2+(spawn.z-pos.z)**2;
      if(d2<=r2 && d2<bestD2){best=spawn;bestD2=d2}
    }
    return best && this.pickup(best.id) ? best : null;
  }
  tryUse(context:ItemUseContext):boolean {
    if(!this.carried || this.running || context.mode!=="PLAYING" || !context.ground ||
       context.charging || (context.braking && this.carried==="honey") ||
       (this.carried==="compass" && context.compassAvailable===false)) return false;
    this.running=Object.freeze({kind:this.carried,remainingTicks:itemDefs[this.carried].durationTicks});
    this.carried=null;
    return true;
  }
  /** Call before physics when S is held. Other item effects are unaffected. */
  cancelHoney():boolean {
    if(this.running?.kind!=="honey") return false;
    this.running=null;
    return true;
  }
  /** Call *only* when the existing charged-jump release is legal. The E key
   *  merely arms the item. A consumed or expired spring returns unit power. */
  consumeSpring():number {
    if(this.running?.kind!=="spring") return 1;
    this.running=null;
    return SPRING_JUMP_MULTIPLIER;
  }
  /** Exactly once after a successful simulation step; never from RAF. */
  tick(playing=true,braking=false):void {
    if(!playing || !this.running) return;
    if(braking && this.cancelHoney()) return;
    if(this.running.remainingTicks<=1) this.running=null;
    else this.running=Object.freeze({kind:this.running.kind,remainingTicks:this.running.remainingTicks-1});
  }
  effects():Readonly<ItemEffect> { return this.running ? effectsFor[this.running.kind] : neutral; }
  /** Checkpoint preserves only ownership/collection. No running effect is replayed. */
  snapshot():ItemSnapshot {
    return Object.freeze({version:1,stageKey:this.stageKey,held:this.carried,picked:Object.freeze([...this.pickedIds])});
  }
  restore(snapshot:ItemSnapshot):boolean {
    if(!snapshot || snapshot.version!==1 || snapshot.stageKey!==this.stageKey || !Array.isArray(snapshot.picked) ||
       !(snapshot.held===null || isKind(snapshot.held))) return false;
    const ids=new Set(snapshot.picked);
    if(ids.size!==snapshot.picked.length || [...ids].some(id=>!this.byId.has(id))) return false;
    if(snapshot.held && ![...ids].some(id=>this.byId.get(id)!.kind===snapshot.held)) return false;
    this.pickedIds=ids;
    this.carried=snapshot.held;
    this.running=null;
    return true;
  }
  reset():void { this.pickedIds.clear(); this.carried=null; this.running=null; }
}
