import R from "@dimforge/rapier3d-compat";
import { C, course, clamp, type Box } from "./Config";
import {gait} from "./Pose";
import {fallDuration,warningBand,type FallSeed,type GroundPlane} from "./Fall";
import type {FallStyle} from "./FallChoreo";
import {gateBottom, type Chapter} from "./Campaign";
import {surfaceAt,traction,speedZoneAt,sweeperX,type SurfaceKind} from "./Themes";
import {Items,type ItemSnapshot} from "./Items";
import {AdventureRun,beltAt,platformPose,type MovingDeck,type DeckPose,type AdventureSnapshot} from "./Adventure";
const landingOffsets=[[0,0],[.28,0],[-.28,0],[0,.28],[0,-.28]] as const;
function deckRotation(p:DeckPose){const y=p.yaw/2,z=p.roll/2;return {x:Math.sin(y)*Math.sin(z),y:Math.sin(y)*Math.cos(z),z:Math.cos(y)*Math.sin(z),w:Math.cos(y)*Math.cos(z)}}
export class Game {
  items:Items; itemUses=0; itemCheckpoint?:ItemSnapshot;
  adventure:AdventureRun; adventureCheckpoint?:AdventureSnapshot;
  private moving=new Map<string,{deck:MovingDeck,body:R.RigidBody}>();
  private sortGates=new Map<string,R.RigidBody>();
  private deckVelocity={x:0,z:0};
  collected = new Set<number>();
  inputBuffer = 0;
  previous = {x:0,y:C.r,z:0};
  previousYaw=0;
  // Render-only samples: never feed the physics solver. They keep the
  // articulated character smooth between actual 60Hz simulation ticks.
  previousSpeed=0;previousLean=0;previousTurn=0;previousFace=0;
  visualRestartAt:number|null=null;
  visualCancelled:{tick:number;charge:number;age:number}|null=null;
  gripTarget=0;
  lastSupportY=0;
  world = new R.World({ x: 0, y: -C.g, z: 0 });
  queue = new R.EventQueue(true);
  body = this.world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .enabledRotations(false, true, false)
      .setCcdEnabled(true)
      .setCanSleep(false),
  );
  wheel = this.world.createCollider(
    R.ColliderDesc.roundCylinder(C.width / 2 - 0.03, C.r - 0.03, 0.03)
      .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
      .setMass(C.mass)
      .setFriction(0.02)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min)
      .setRestitution(0.05)
      .setActiveEvents(1),
    this.body,
  );
  surfaces = new Map<R.Collider, string>();
  // Contacts returned by Rapier's narrow phase are a small subset of the
  // static colliders. Keep registration order for simultaneous moving decks.
  private surfaceMeta=new Map<number,{collider:R.Collider;name:string;order:number;sensor:boolean}>();
  private sensors:{collider:R.Collider;name:string}[]=[];
  supportQueries=0;
  private registerSurface(collider:R.Collider,name:string){const sensor=collider.isSensor(),order=this.surfaces.size;this.surfaces.set(collider,name);this.surfaceMeta.set(collider.handle,{collider,name,order,sensor});if(sensor)this.sensors.push({collider,name})}

  constructor(boxes: Box[] = course, z = 0, speed = 0, public chapter?:Chapter, x=0) {
    this.world.timestep = C.dt;
    this.items=new Items(chapter?.adventure?.items??[]);this.adventure=new AdventureRun(chapter?.adventure);
    this.body.setTranslation({ x, y: C.r + 0.06, z }, true);
    this.previous={...this.body.translation()};
    this.body.setLinvel({ x: 0, y: 0, z: speed }, true);
    for (const [name, x, z, w, d, y, h, a = 0, heading=0] of boxes) {
      const col = this.world.createCollider(
        R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(x, y - h / 2, z)
          .setRotation({ x: Math.sin(a/2)*Math.cos(heading/2), y: Math.cos(a/2)*Math.sin(heading/2), z: -Math.sin(a/2)*Math.sin(heading/2), w: Math.cos(a/2)*Math.cos(heading/2) })
          .setFriction(0.2)
          .setSensor(["save", "end"].includes(name))
          .setActiveEvents(1),
      );
      this.registerSurface(col,name);
    }
    for(const d of chapter?.adventure?.decks??[]){
      const p=platformPose(d,0),body=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x,p.y-d.h/2,p.z).setRotation(deckRotation(p)));
      const col=this.world.createCollider((d.disk?R.ColliderDesc.cylinder(d.h/2,d.w/2):R.ColliderDesc.cuboid(d.w/2,d.h/2,d.d/2)).setFriction(.22).setActiveEvents(1),body);
      this.registerSurface(col,"deck:"+d.id);this.moving.set(d.id,{deck:d,body});
    }
    for(const p of chapter?.adventure?.parcels??[]){
      const body=this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1.56,p.gateZ));
      const col=this.world.createCollider(R.ColliderDesc.cuboid(4.6,1.55,.19).setFriction(.2).setActiveEvents(1),body);
      this.registerSurface(col,"sort:"+p.id);this.sortGates.set(p.id,body)
    }
  }
  // Kinematic deck pose and physical collider share the exact same simulation
  // state. Only horizontal deck velocity is coupled to the wheel; vertical
  // support and collisions come from Rapier itself.
  private updateMechanisms(before:{x:number;y:number;z:number},ground:boolean){
    const a=this.adventure;let targetX=0,targetZ=0,attached=false;
    for(const [id,{deck,body}] of this.moving){
      const prev=a.platformPoses.get(id)!,on=ground&&a.supportDeck===id;
      let load=a.load.get(id)??0,goal=on?Math.max(-1,Math.min(1,(before.x-deck.x)/(deck.w*.42))):0;
      load+=(goal-load)*.035;a.load.set(id,load);
      const next=platformPose(deck,this.tick+1,load);
      body.setNextKinematicTranslation({x:next.x,y:next.y-deck.h/2,z:next.z});body.setNextKinematicRotation(deckRotation(next));a.platformPoses.set(id,next);
      if(on){attached=true;const omega=(next.yaw-prev.yaw)/C.dt;targetX=(next.x-prev.x)/C.dt+omega*(before.z-next.z);targetZ=(next.z-prev.z)/C.dt-omega*(before.x-next.x)}
    }
    for(const p of this.chapter?.adventure?.parcels??[]){this.sortGates.get(p.id)?.setNextKinematicTranslation({x:0,y:1.56+3.6*a.gateOpen(p.id,this.tick+1),z:p.gateZ})}
    const prev=this.deckVelocity;let x=0,z=0,dx=0,dz=0;
    if(attached){x=prev.x+clamp(targetX-prev.x,.055);z=prev.z+clamp(targetZ-prev.z,.055);dx=x-prev.x;dz=z-prev.z}
    this.deckVelocity={x,z};
    return {dx,dz,vx:attached?prev.x:0,vz:attached?prev.z:0};
  }
  restoreCheckpoint(old:Game){
    this.itemUses=old.itemUses;this.itemCheckpoint=old.itemCheckpoint;this.adventureCheckpoint=old.adventureCheckpoint;
    if(old.itemCheckpoint)this.items.restore(old.itemCheckpoint);
    if(old.adventureCheckpoint)this.adventure.restore(old.adventureCheckpoint,this.tick);
    for(const [id,{deck,body}] of this.moving){const p=platformPose(deck,this.tick);this.adventure.platformPoses.set(id,p);body.setTranslation({x:p.x,y:p.y-deck.h/2,z:p.z},true);body.setRotation(deckRotation(p),true)}
    for(const p of this.chapter?.adventure?.parcels??[]){this.sortGates.get(p.id)?.setTranslation({x:0,y:1.56+3.6*this.adventure.gateOpen(p.id,this.tick),z:p.gateZ},true)}
  }
  // Query only real route colliders (never sensors or the rider's own wheel).
  groundAt(x:number,z:number,fromY:number,maxDrop=2.6):GroundPlane|null{
    const ray=new R.Ray({x,y:fromY,z},{x:0,y:-1,z:0});
    const hit=this.world.castRayAndGetNormal(ray,maxDrop,false,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.wheel);
    if(!hit||hit.normal.y<.61)return null;
    return {point:{x,y:fromY-hit.timeOfImpact,z},normal:{...hit.normal}};
  }
  // A disk lying on its face needs the center and a majority of the actual rim over the same plane.
  restPlane(x:number,z:number,fromY:number):GroundPlane|null{
    const p=this.groundAt(x,z,fromY);if(!p)return null;
    let hits=0;for(let i=0;i<12;i++){const a=2*Math.PI*i/12;
      const q=this.groundAt(x+.69*Math.cos(a),z+.69*Math.sin(a),fromY);
      if(q&&Math.abs((q.point.x-p.point.x)*p.normal.x+(q.point.y-p.point.y)*p.normal.y+(q.point.z-p.point.z)*p.normal.z)<.035&&q.normal.x*p.normal.x+q.normal.y*p.normal.y+q.normal.z*p.normal.z>.95)hits++;
    }
    return hits>=8?{...p,coverage:(hits+1)/13}:null;
  }
  // Conservative swept landing opportunity: allow any compatible lower deck encountered
  // by the descending wheel, including its side/tread. Run only after irrecoverable-drop candidate.
  futureLanding(v:{x:number;y:number;z:number}):boolean{
    const p=this.pos;
    for(let t=0;t<=1.15;t+=.05){
      const y=p.y+v.y*t-C.g*t*t*.5;
      for(const [dx,dz] of landingOffsets){
        const ground=this.groundAt(p.x+v.x*t+dx,p.z+v.z*t+dz,y+.12,C.r+.35);
        if(ground&&y-ground.point.y>=.12&&y-ground.point.y<=C.r+.25)return true;
      }
    }
    return false;
  }
  dispose() {
    this.queue.free();
    this.world.free();
  }
  tick = 0;
  mode = "PLAYING";
  reason = "";
  checkpoint = false;
  retries = 0;
  events: { tick: number; name: string; z: number }[] = [];
  keys = new Set<string>();
  edges: [string, boolean][] = [];
  yaw = 0;
  lean = 0;
  leanV = 0;
  danger = 0;
  warning = false;
  fallStyle:FallStyle="brace";
  failure: (FallSeed & {pose:ReturnType<typeof gait>; running:boolean}) | null = null;
  turn = 0;
  surface:SurfaceKind="dry";
  skidTicks=0;skidDirection=0;skidHold=0;skidCooldown=0;skidWarning=false;
  speedViolation=0;
  get spinning(){return this.skidTicks>0}
  get velocity(){const v=this.body.linvel();return {x:v.x,y:v.y,z:v.z}}

  roll = 0;
  speed = 0;
  air = 0;
  support = 0;
  land = 0;
  charge = -1;
  release = false;
  jump = false;
  face = 0;
  age = 0;
  impact = 0;
  flash = 0;
  get pos() {
    return this.body.translation();
  }
  get q() {
    return Math.min(1, Math.max(0, this.charge / C.full));
  }
  get state() {
    return this.land
      ? "LAND"
      : this.air || !this.support
        ? "AIRBORNE"
        : this.charge >= 0
          ? "CHARGE"
          : "GROUND";
  }
  event(name: string) {
    this.events.push({ name, tick: this.tick, z: this.pos.z });
    if (this.events.length > 512) this.events.shift();
  }
  cancel() {
    if (this.charge >= 0) {
      this.visualCancelled={tick:this.tick,charge:this.charge,age:this.tick-this.start};
      this.event("cancel");
    }
    this.release = false;
    this.charge = -1;
  }
  clear() {
    this.inputBuffer=0;
    this.keys.clear();
    this.edges = [];
    this.cancel();
  }
  step() {
    if (this.mode === "FAILING") {
      if (++this.age >= fallDuration(this.failure)) this.mode = "FAILED";
      return;
    }
    if (this.mode !== "PLAYING") return;
    const before = this.pos,
      angle = this.yaw;
    this.previous={...before}; this.previousYaw=angle;
    this.previousSpeed=this.speed;this.previousLean=this.lean;this.previousTurn=this.turn;this.previousFace=this.face;
    const b = this.body,
      dt = C.dt,
      rawV = b.linvel(),
      deckMove=this.updateMechanisms(before,this.support>0&&!this.air),
      v = {x:rawV.x-deckMove.vx,y:rawV.y,z:rawV.z-deckMove.vz},
      s = Math.hypot(v.x, v.z),
      sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw),
      forward = v.x * sin + v.z * cos,
      side = v.x * cos - v.z * sin;
    const key = (k: string) => this.keys.has(k);
    let useItem=false;
    for (const [k, on] of this.edges) {
      if(k==="e"&&on&&!key("e"))useItem=true;
      if (on) this.keys.add(k);
      else this.keys.delete(k);
      if (k === "s" && on) this.cancel();
      if (k === " ") {
        if (!on) this.inputBuffer=0;
        if(on && this.chapter && this.charge<0 && this.air>0 && !this.jump && v.y<0) this.inputBuffer=6;
        if (
          on &&
          this.charge < 0 &&
          this.state === "GROUND" &&
          !this.face &&
          !key("s")
        ) {
          this.start = this.tick;
          this.charge = 0;
          this.event("charge");
        }
        if (!on && this.charge >= 0 && !this.release) {
          this.release = true;
          this.event("release");
        }
      }
    }
    this.edges = [];
    if(this.inputBuffer>0){this.inputBuffer--;if(key(" ")&&!key("s")&&!this.face&&this.state==="GROUND"&&this.charge<0){this.charge=0;this.start=this.tick;this.inputBuffer=0;this.event("charge")}}
    const ground = this.support > 0 && !this.air,
      brake = ground && !this.land && key("s");
    this.surface=surfaceAt(this.chapter,before.z);
    if(key("s"))this.items.cancelHoney();
    if(useItem){const used=this.items.held;if(this.items.tryUse({mode:this.mode,ground:ground&&!this.land,charging:this.charge>=0,braking:key("s"),spinning:this.spinning,compassAvailable:!!this.chapter?.adventure?.secret&&!this.adventure.secrets.has(this.chapter.adventure.secret.id)})){this.itemUses++;this.event("item-use:"+used)}else if(used)this.event("item-rejected")}
    const effect=this.items.effects(),baseRoad=traction[this.surface],road=this.surface==="dry"?baseRoad:{...baseRoad,brake:Math.min(1,baseRoad.brake*effect.brake),grip:Math.min(1,baseRoad.grip*effect.grip),turn:Math.min(1,baseRoad.turn*effect.turn),accel:Math.min(1,baseRoad.accel*effect.accel)},steerInput=+key("a")-+key("d"),slippery=this.surface==="snow"||this.surface==="ice";
    if(this.skidCooldown>0)this.skidCooldown--;
    if(ground&&slippery&&!this.skidTicks&&!this.skidCooldown&&Math.abs(steerInput)>0&&s>(this.surface==="ice"?3.05:3.48)){
      this.skidHold+=1+(Math.abs(side)>s*.22?1:0);
      if(this.skidHold>=24){
        this.skidTicks=112;this.skidDirection=Math.sign(steerInput);this.skidHold=0;this.skidCooldown=158;this.event("ice-skid");
      }
    }else this.skidHold=Math.max(0,this.skidHold-2);
    this.skidWarning=ground&&slippery&&(this.skidHold>7||this.skidTicks>0);
    const loseGrip=this.skidTicks>0;
    if(this.skidTicks>0){this.skidTicks--;if(!this.skidTicks)this.event("skid-recovered")}

    if (brake) this.cancel();
    this.face = Math.max(
      0,
      Math.min(C.turn, this.face + (brake && (s > 0.05 || this.face) ? 1 : -1)),
    );
    const braking = brake && (this.face >= (C.turn * 5) / 6 || s < 0.05);
    const charging = this.charge >= 0,
      drive =
        ground &&
        !this.land &&
        !key("s") &&
        !this.face &&
        key("w") &&
        !charging&&!loseGrip;
    let dx = 0,
      dz = 0,
      dy = 0;
    const drag = ground ? (charging ? C.chargeDrag : C.drag)*road.drag+(loseGrip?.77:0) : C.airDrag;
    const loss = braking
      ? Math.min(1, (C.brake*road.brake * dt) / (s || 1)+(loseGrip?.87*dt:0))
      : drive
        ? 0
        : 1 - Math.exp(-drag * dt);
    const power = drive
      ? C.drive * (ground?road.drive:1) * effect.power * Math.max(0, 1 - Math.max(0, forward) / (C.max*effect.maxSpeed)) * dt
      : 0;
    const friction =
      ground && !braking ? side * (1 - Math.exp(-C.grip * road.grip * dt)) : 0;
    dx = power * sin - friction * cos - loss * v.x;
    dz = power * cos + friction * sin - loss * v.z;
    let target =
      steerInput *
      (C.idle + (C.steer - C.idle) * Math.min(1, s / C.max)) *
      (ground ? (charging ? 0.35 : 1) : 0.2) *
      (this.chapter ? 1-.2*Math.min(1,s/C.max) : 1)*(ground?road.turn:1);
    // Angular slip is actual Rapier rotation, with finite yaw acceleration and
    // decaying angular momentum. Translational velocity retains inertia.
    if(loseGrip){
      const phase=(112-this.skidTicks)/112,decay=1-Math.max(0,(phase-.68)/.32);
      target=this.skidDirection*(4.90*Math.max(.18,decay));
    }
    this.turn += clamp(target - this.turn, (loseGrip?14:C.yawAccel*(ground?road.accel:1))*dt);
    b.setAngvel({ x: 0, y: this.turn, z: 0 }, true);
    if (charging) {
      if (this.air > C.grace) this.cancel();
      else if (this.release && this.tick - this.start >= C.pose + C.grab) {
        const spring=this.items.consumeSpring();
        dy = (C.minJump + (C.maxJump - C.minJump) * this.q)*spring - v.y;
        if(spring!==1)this.event("spring-jump");
        this.jump = true;
        this.event("jump");
        this.release = false;
        this.charge = -1;
        this.support = 0;
      } else {
        if (!this.release) this.charge++;
      }
    }
    const belt=ground?beltAt(this.chapter?.adventure,before):null;
    this.adventure.beltSpeed=belt?.speed??0;this.adventure.mechanicZone=belt?belt.id:this.adventure.supportDeck??"";
    if(belt){dz+=clamp((belt.speed-rawV.z)*.67,2.3)*dt;dx+=clamp(-rawV.x*.34,.8)*dt}
    dx+=deckMove.dx;dz+=deckMove.dz;
    const wind=this.chapter?.wind;
    if(wind && before.z>=wind[0] && before.z<=wind[1]) dx+=Math.sin((before.z-wind[0])/(wind[1]-wind[0])*Math.PI)*0.85*dt;
    const m = b.mass();
    b.applyImpulse({ x: dx * m, y: dy * m, z: dz * m }, true);
    this.world.step(this.queue);
    this.tick++;
    const after=b.translation();
    const u = b.linvel(),
      rot = b.rotation();
    this.yaw = 2 * Math.atan2(rot.y, rot.w);
    this.speed = Math.hypot(u.x, u.z);
    const mid =
      angle +
      Math.atan2(Math.sin(this.yaw - angle), Math.cos(this.yaw - angle)) / 2;
    const ds =
      (after.x - before.x) * Math.sin(mid) +
      (after.z - before.z) * Math.cos(mid);
    this.spinStep = ground
      ? (Math.sign(ds) *
          Math.hypot(ds, Math.abs(ds) > 0.0001 ? after.y - before.y : 0)) /
        C.r
      : this.spinStep * 0.998;
    this.roll += this.spinStep;
    this.impact = Math.max(0, this.impact - 1);
    this.flash = Math.max(0, this.flash - 1);
    this.queue.drainCollisionEvents((a, b, on) => {
      if (on && s - this.speed > 0.45) {
        this.impact = 24;
        this.event("hit");
      }
    });
    let supportDeck:string|null=null,supportOrder=-1;
    let supported=false,save=false,end=false;
    this.supportQueries=0;
    for(const {collider,name} of this.sensors)if(this.world.intersectionPair(this.wheel,collider)){if(name==="save")save=true;else end=true}
    this.world.contactPairsWith(this.wheel,c=>{
      const meta=this.surfaceMeta.get(c.handle);
      if(!meta||meta.sensor)return;
      this.supportQueries++;
      this.world.contactPair(this.wheel,meta.collider,(man,flip)=>{
        if(man.normal().y*(flip?1:-1)>.6)for(let i=0;i<man.numContacts();i++)if(man.contactDist(i)<.02){supported=true;if(meta.name.startsWith("deck:")&&meta.order>supportOrder){supportDeck=meta.name.slice(5);supportOrder=meta.order}}
      });
    });
    this.adventure.supportDeck=supportDeck;
    if (this.land) this.land--;
    if (supported && u.y < 1 && !dy) {
      this.lastSupportY=after.y-C.r;
      this.support++;
      if (this.support >= 2 && this.air) {
        if (this.air > 6) {
          this.land = 9;
          this.event("land");
        }
        this.air = 0;
        this.jump = false;
        this.cancel();
      }
    } else {
      this.support = 0;
      this.air++;
      if (this.air > C.grace) this.cancel();
    }
    const desired = clamp(
      (C.k * Math.atan2(this.speed * b.angvel().y*(ground&&slippery?(loseGrip?road.grip*.55:Math.max(.35,road.grip)):1), C.g) * 180) / Math.PI,
      65,
    );
    this.leanV +=
      (C.wn ** 2 * effect.leanSpring * (desired*effect.leanResponse - this.lean) - 2 * C.zeta * C.wn * effect.leanRestore * this.leanV) * dt;
    this.lean += this.leanV * dt;
    this.danger = Math.abs(this.lean) > C.fail ? this.danger + 1 : 0;
    this.warning=warningBand(this.lean,this.warning);
    const barrier=this.chapter?.gates.some((z,i)=> Math.abs(after.z-z)<C.r+.14 && Math.abs(after.x)<2.76 && after.y+C.r>gateBottom(this.tick,i,this.chapter) && after.y-C.r<gateBottom(this.tick,i,this.chapter)+.31)??false;
    this.chapter?.crumbs.forEach(([cx,cz],i)=>{if(!this.collected.has(i)&&Math.hypot(after.x-cx,after.z-cz)<.82&&Math.abs(after.y-1)<1.15){this.collected.add(i);this.event("stamp")}});
    const picked=this.items.pickupNear(after);if(picked)this.event("item-pick:"+picked.id);
    this.items.tick(true,key("s"));
    this.adventure.step(this.tick,after,n=>this.event(n));
    const zone=speedZoneAt(this.chapter,after.z);
    if(zone&&supported&&this.speed>zone.limit+.22)this.speedViolation++;else this.speedViolation=Math.max(0,this.speedViolation-3);
    const speeding=this.speedViolation>=32;
    const ballHit=this.chapter?.sweepers?.some(s=>{
      const xx=sweeperX(s,this.tick),dist=Math.hypot(after.x-xx,after.z-s.z);
      return dist<s.radius+.48&&after.y-C.r<s.radius*2+.05&&after.y+C.r>.025;
    })??false;
    const lowDrop=!supported&&this.air>7&&u.y<-.55&&(after.y<this.lastSupportY+C.r-.29||after.y<C.death);
    const quick=lowDrop&&!this.futureLanding(u);
    if (quick || this.danger >= C.hold || barrier || speeding || ballHit) {
      this.reason = speeding?"校园慢行区超速":ballHit?(this.chapter?.id==="turntable"?"撞上滚动齿轮":"撞上滚动练习球"):barrier?(this.chapter?.gateStyle==="lantern"?"撞上福灯门":this.chapter?.gateStyle==="school"?"闯过课间红灯":this.chapter?.gateStyle==="snow"?"滑过冰雪停车线":"撞上潮汐闸") : quick ? "掉下平台" : "转弯失衡";
      const base=supported?this.groundAt(after.x,after.z,after.y+.25,2.5):null;
      const sg=Math.sign(this.lean)||Math.sign(this.turn)||1;
      const rest=base&&!quick?this.restPlane(after.x+u.x/6.8-sg*Math.cos(this.yaw)*.13,after.z+u.z/6.8+sg*Math.sin(this.yaw)*.13,after.y+.44):null;
      this.failure={...after,style:this.fallStyle,lean:this.lean,leanV:this.leanV,roll:this.roll,spinStep:this.spinStep,
        yaw:this.yaw,turn:this.turn,speed:this.speed,face:this.face,vx:u.x,vy:u.y,vz:u.z,
        floor:base?.point.y??null,ground:base,rest,quick:(quick||!rest)&&!barrier&&!speeding&&!ballHit,
        pose:gait(this),running:this.keys.has("w")||!!this.face};
      this.mode = "FAILING";
      this.age=0;
      this.clear();
      this.event("fail");
    } else if (ground && supported) {
      if (save && !this.checkpoint) {
        this.checkpoint = true;
        this.itemCheckpoint=this.items.snapshot();this.adventureCheckpoint=this.adventure.snapshot();
        this.flash = 95;
        this.event("checkpoint");
      }
      if (end && this.checkpoint && this.adventure.complete()) {
        this.mode = "WON";
        this.clear();
        this.event("win");
      }
    }
  }
  spinStep = 0;
  start = 0;
}
