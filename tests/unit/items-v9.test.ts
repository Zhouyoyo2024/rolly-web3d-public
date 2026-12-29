import {describe,expect,test} from "vitest";
import * as T from "three";
import {Items,itemDefs,itemKinds,type ItemKind,type ItemSpawn,type ItemUseContext,type ItemSnapshot} from "../../src/Items";
import {createItemVisual,animateItemVisual} from "../../src/ItemArt";

const good:ItemUseContext={mode:"PLAYING",ground:true,charging:false,braking:false,compassAvailable:true};
const spawn:ItemSpawn[]=[
  {id:"h",kind:"honey",x:0,z:2},
  {id:"g",kind:"grip",x:0,z:4},
  {id:"b",kind:"balance",x:1,z:8,y:1.72},
  {id:"s",kind:"spring",x:0,z:12},
  {id:"c",kind:"compass",x:0,z:16},
];
function equipped(kind:ItemKind){
  const item=new Items(spawn);const key={honey:"h",grip:"g",balance:"b",spring:"s",compass:"c"}[kind];
  expect(item.pickup(key)).toBe(true);return item;
}
const advance=(item:Items,n:number,playing=true,braking=false)=>{for(let i=0;i<n;i++)item.tick(playing,braking)};

describe("Rolly V9 real inventory/physics parameters",()=>{
  test("single carried slot; same spawn cannot be collected twice; no false pickup IDs",()=>{
    const x=new Items(spawn);
    expect(x.pickup("fake")).toBe(false);expect(x.held).toBeNull();
    expect(x.pickup("h")).toBe(true);
    expect(x.pickup("g")).toBe(false);expect(x.picked.has("g")).toBe(false);
    expect(x.held).toBe("honey");expect(x.tryUse(good)).toBe(true);expect(x.held).toBeNull();
    expect(x.pickup("h")).toBe(false);expect(x.pickup("g")).toBe(true);
    expect(x.tryUse(good)).toBe(false);expect(x.held).toBe("grip");
    expect(x.active?.kind).toBe("honey");advance(x,180);
    expect(x.tryUse(good)).toBe(true);expect(x.active?.kind).toBe("grip");
    expect([...x.picked]).toEqual(["h","g"]);
  });
  test("physical position pickup: nearest inside .78m, valid elevation only; no airborne phantom pickup",()=>{
    const x=new Items(spawn);
    expect(x.pickupNear({x:.79,y:.72,z:2})).toBeNull();
    expect(x.pickupNear({x:0,y:1.35,z:2})).toBeNull();
    expect(x.pickupNear({x:0,y:.72,z:2.6})?.id).toBe("h");
    expect(x.pickupNear({x:0,y:.72,z:4})).toBeNull();
    expect(x.tryUse(good)).toBe(true);
    expect(x.pickupNear({x:1,y:.72,z:8})).toBeNull();
    expect(x.pickupNear({x:1,y:1.72,z:8})?.id).toBe("b");
    const nearby=new Items([{id:"left",kind:"honey",x:.65,z:0},{id:"right",kind:"balance",x:.2,z:0}]);
    expect(nearby.pickupNear({x:0,y:.72,z:0})?.id).toBe("right");
    expect(nearby.pickupNear({x:NaN,y:.72,z:0})).toBeNull();
  });
  test("all invalid use contexts and repeated E retain the item",()=>{
    const x=equipped("honey");
    for(const context of [
      {...good,mode:"READY"}, {...good,mode:"PAUSED"}, {...good,mode:"FAILING"}, {...good,mode:"FAILED"},
      {...good,mode:"WON"}, {...good,ground:false},{...good,charging:true},{...good,braking:true}
    ]){
      expect(x.tryUse(context)).toBe(false);expect(x.held).toBe("honey");expect(x.active).toBeNull();
    }
    expect(x.tryUse(good)).toBe(true);expect(x.tryUse(good)).toBe(false);
    expect(x.active?.remainingTicks).toBe(180);
    const grip=equipped("grip");expect(grip.tryUse({...good,braking:true,spinning:true})).toBe(true);
    expect(grip.effects().spinRecover).toBe(1);
  });
  for(const kind of itemKinds)test(kind+" exact simulation duration, paused time ignored",()=>{
    const x=equipped(kind),ticks=itemDefs[kind].durationTicks;
    expect(x.tryUse(good)).toBe(true);
    expect(x.active?.remainingTicks).toBe(ticks);
    advance(x,ticks-1);expect(x.active?.remainingTicks).toBe(1);
    advance(x,600,false,true);expect(x.active?.remainingTicks).toBe(1);
    x.tick();expect(x.active).toBeNull();
    expect(Object.values(x.effects()).every(v=>v===1)).toBe(true);
    x.tick();expect(x.active).toBeNull();expect(x.tryUse(good)).toBe(false);
    expect(ticks/60).toBe(itemDefs[kind].durationSeconds);
  });
  test("honey is an impulse and cap multiplier, no direct velocity or traction/fall override",()=>{
    const x=equipped("honey");x.tryUse(good);
    expect(x.effects()).toEqual({power:1.38,maxSpeed:1.18,brake:1,grip:1,turn:1,accel:1,leanResponse:1,leanSpring:1,leanRestore:1,spinRecover:1});
    // Even if E/S arrive together, honey does not start. S also terminates an
    // already running boost before forces are evaluated by Game.
    expect(x.cancelHoney()).toBe(true);expect(x.cancelHoney()).toBe(false);expect(x.active).toBeNull();
    expect(x.effects().power).toBe(1);
    const other=equipped("honey");other.tryUse(good);other.tick(true,true);expect(other.active).toBeNull();
  });
  test("grip improves braking and grip but cannot alter speed cap, lean or skid lifetime",()=>{
    const x=equipped("grip");x.tryUse({...good,spinning:true});
    const e=x.effects();
    expect(e.brake).toBeGreaterThan(1);expect(e.grip).toBeGreaterThan(1);
    expect(e.power).toBe(1);expect(e.maxSpeed).toBe(1);expect(e.leanResponse).toBe(1);expect(e.spinRecover).toBe(1);
    expect(x.cancelHoney()).toBe(false);x.tick(true,true);expect(x.active?.remainingTicks).toBe(239);
  });
  test("balance affects lean response and recovery, but not power, braking or skid",()=>{
    const x=equipped("balance");x.tryUse(good);const e=x.effects();
    expect(e.leanResponse).toBeGreaterThan(.5);expect(e.leanResponse).toBeLessThan(1);
    expect(e.leanSpring).toBeGreaterThan(1);expect(e.leanRestore).toBeGreaterThan(1);
    expect(e.power).toBe(1);expect(e.brake).toBe(1);expect(e.spinRecover).toBe(1);
    expect(x.cancelHoney()).toBe(false);x.tick(true,true);expect(x.active?.remainingTicks).toBe(179);
  });
  test("checkpoint restart restores exact held/picked, cancels active; full restart and new level empty",()=>{
    const x=equipped("honey");x.tryUse(good);x.pickup("g");
    const cp=x.snapshot();expect(cp.held).toBe("grip");expect(cp.picked).toEqual(["h","g"]);
    advance(x,180);x.tryUse(good);x.pickup("b");
    expect(x.active?.kind).toBe("grip");expect(x.held).toBe("balance");
    expect(cp.picked).toEqual(["h","g"]);
    const retry=new Items([...spawn].reverse());expect(retry.restore(cp)).toBe(true);
    expect(retry.held).toBe("grip");expect(retry.active).toBeNull();expect([...retry.picked]).toEqual(["h","g"]);
    expect(retry.pickup("h")).toBe(false);retry.tryUse(good);expect(retry.pickup("b")).toBe(true);
    retry.reset();expect(retry.held).toBeNull();expect(retry.active).toBeNull();expect(retry.picked.size).toBe(0);expect(retry.pickup("h")).toBe(true);
    const old=new Items();expect(old.restore(cp)).toBe(false);expect(old.held).toBeNull();expect(old.picked.size).toBe(0);
    expect(old.pickupNear({x:0,y:.72,z:2})).toBeNull();expect(old.tryUse(good)).toBe(false);
    const next=new Items([{...spawn[1],z:5}]);expect(next.restore(cp)).toBe(false);expect(next.held).toBeNull();
  });
  test("checkpoint cannot mint a held kind, import unknown/duplicate IDs, mutate on rejected restore",()=>{
    const x=equipped("honey"),cp=x.snapshot();
    const invalid:ItemSnapshot[]=[
      {...cp,held:"grip"},
      {...cp,picked:["x"]},
      {...cp,picked:["h","h"]},
      {...cp,picked:[]},
      {...cp,stageKey:"other"},
    ];
    invalid.forEach(s=>expect(x.restore(s)).toBe(false));
    expect(x.held).toBe("honey");expect([...x.picked]).toEqual(["h"]);
    expect(Object.isFrozen(cp)).toBe(true);expect(Object.isFrozen(cp.picked)).toBe(true);
  });
  test("duplicate and invalid spawn definitions fail visibly, callers cannot mutate source after construction",()=>{
    expect(()=>new Items([spawn[0],{...spawn[0]}])).toThrow("Invalid or duplicate item spawn");
    expect(()=>new Items([{...spawn[0],x:Infinity}])).toThrow();
    expect(()=>new Items([{...spawn[0],y:NaN}])).toThrow();
    expect(()=>new Items([{...spawn[0],id:""}])).toThrow();
    expect(()=>new Items([{...spawn[0],kind:"fake" as ItemKind}])).toThrow();
    const s={...spawn[0]},x=new Items([s]);s.x=99;
    expect(x.pickupNear({x:0,y:.72,z:2})?.id).toBe("h");
  });
});

describe("Rolly V9 true Three.js pickup models",()=>{
  for(const kind of itemKinds)for(const low of [false,true])test(kind+" real mesh bounds, animation and finite geometry (low="+low+")",()=>{
    const o=createItemVisual(kind,low);
    let meshCount=0,vertices=0;
    o.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      meshCount++;const p=node.geometry.getAttribute("position");
      expect(p.count).toBeGreaterThan(0);vertices+=p.count;
      expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
    });
    const size=new T.Box3().setFromObject(o).getSize(new T.Vector3());
    expect(meshCount).toBeGreaterThan(2);expect(meshCount).toBeLessThan(30);
    expect(vertices).toBeGreaterThan(80);expect(vertices).toBeLessThan(18000);
    expect(size.x).toBeGreaterThan(.29);expect(size.y).toBeGreaterThan(.3);expect(size.z).toBeGreaterThan(.25);
    expect(Math.max(size.x,size.y,size.z)).toBeLessThan(.82);
    const p=new T.Vector3(2,1.72,5);o.position.copy(p);
    animateItemVisual(o,.5);const child=o.getObjectByName("item-float")!;
    expect(o.position.equals(p)).toBe(true);expect(child.rotation.y).toBe(.45);expect(child.position.y).not.toBe(0);
    expect(o.getObjectByName("item-ring")?.scale.x).not.toBe(1);
    animateItemVisual(o,0);expect(child.rotation.y).toBe(0);expect(child.position.y).toBe(0);
    // Free the real geometry/materials just as World.dispose does.
    const gs=new Set<T.BufferGeometry>(),ms=new Set<T.Material>();
    o.traverse(node=>{if(node instanceof T.Mesh){gs.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])ms.add(m);if(node instanceof T.InstancedMesh)node.dispose()}});
    gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());
  });
});
