import {expect,test} from "vitest";
import {Items,SPRING_JUMP_MULTIPLIER,itemDefs,type ItemUseContext} from "../../src/Items";
const good:ItemUseContext={mode:"PLAYING",ground:true,charging:false,braking:false,compassAvailable:true};
const make=()=>new Items([{id:"s",kind:"spring",x:0,z:2},{id:"c",kind:"compass",x:0,z:5},{id:"h",kind:"honey",x:0,z:8}]);
test("spring arms without altering normal driving physics, consumes once on authorized jump method",()=>{
 const x=make();expect(x.pickup("s")).toBe(true);expect(x.tryUse({...good,charging:true})).toBe(false);
 expect(x.tryUse({...good,ground:false})).toBe(false);expect(x.held).toBe("spring");
 expect(x.tryUse(good)).toBe(true);expect(x.active?.remainingTicks).toBe(480);
 expect(Object.values(x.effects()).every(v=>v===1)).toBe(true);
 for(let i=0;i<100;i++)x.tick(true);expect(x.active?.remainingTicks).toBe(380);
 expect(x.cancelHoney()).toBe(false);
 expect(x.consumeSpring()).toBe(1.18);expect(x.consumeSpring()).toBe(1);expect(x.active).toBeNull();
 expect(SPRING_JUMP_MULTIPLIER).toBe(1.18);
});
test("expired spring cannot boost; pause and invalid subsequent E do not consume held item",()=>{
 const x=make();x.pickup("s");x.tryUse(good);expect(x.pickup("c")).toBe(true);
 expect(x.tryUse(good)).toBe(false);expect(x.held).toBe("compass");
 for(let i=0;i<900;i++)x.tick(false);expect(x.active?.remainingTicks).toBe(480);
 for(let i=0;i<479;i++)x.tick();expect(x.active?.remainingTicks).toBe(1);x.tick();expect(x.active).toBeNull();
 expect(x.consumeSpring()).toBe(1);expect(x.held).toBe("compass");
});
test("compass hint only, no target rejects without consumption, exact 360 ticks",()=>{
 const x=make();x.pickup("c");expect(x.tryUse({...good,compassAvailable:false})).toBe(false);
 expect(x.held).toBe("compass");expect(x.active).toBeNull();
 expect(x.tryUse(good)).toBe(true);expect(x.active?.remainingTicks).toBe(360);
 expect(Object.values(x.effects()).every(v=>v===1)).toBe(true);
 expect(x.consumeSpring()).toBe(1);expect(x.active?.kind).toBe("compass");
 for(let i=0;i<359;i++)x.tick();expect(x.active?.remainingTicks).toBe(1);x.tick();expect(x.active).toBeNull();
 expect(itemDefs.compass.durationSeconds).toBe(6);
});
test("checkpoint replay clears armed spring or compass, retains only checkpoint pickup ownership",()=>{
 for(const [id,kind] of [["s","spring"],["c","compass"]] as const){
  const x=make();x.pickup(id);const before=x.snapshot();x.tryUse(good);expect(x.active?.kind).toBe(kind);
  const during=x.snapshot();const retry=make();expect(retry.restore(before)).toBe(true);expect(retry.held).toBe(kind);expect(retry.active).toBeNull();
  expect(retry.restore(during)).toBe(true);expect(retry.held).toBeNull();expect(retry.active).toBeNull();expect(retry.consumeSpring()).toBe(1);
  expect(retry.pickup(id)).toBe(false);retry.reset();expect(retry.pickup(id)).toBe(true);
 }
});
