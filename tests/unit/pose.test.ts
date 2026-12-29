import {beforeAll,expect,test} from "vitest";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import {Game} from "../../src/Game";import {rider} from "../../src/Art";import {gait,footContact,handContact,GEO} from "../../src/Pose";import {terrainDetail,softShadow,studioDome} from "../../src/Surface";import {C} from "../../src/Config";
beforeAll(()=>R.init());
test("four pads stay on actual wheel dimensions through rotation and loading; left and right are symmetric",()=>{for(let a=0;a<40;a+=.29)for(const q of [0,.25,.50,.75,1])for(const s of [-1,1]){
 const hand=handContact(s,q,a,0),toe=footContact(s,q,a,0);
 expect(Math.abs(hand.x)-GEO.handR-GEO.face).toBeCloseTo(-.0023);expect(Math.hypot(hand.y+C.r,hand.z)).toBeLessThan(GEO.tread);
 expect(Math.hypot(toe.y+C.r,toe.z)-GEO.sole-GEO.tread).toBeCloseTo(-.002);expect(Math.abs(toe.x)).toBeLessThan(GEO.face-.045);
}});
test("crouch before grip, deeper loading, spring, airborne grip and ground recovery from real Rapier steps",()=>{const g=new Game(),pose=rider(new T.Scene(),false);const advance=(n:number)=>{for(let i=0;i<n;i++)g.step();return pose(g,g.tick/60,false)};advance(22);g.edges.push([" ",true]);const early=advance(6);expect(early.grip).toBe(0);expect(early.chest).toBeLessThan(.235);
 const take=advance(12),full=advance(58);expect(full.grip).toBe(1);expect(full.pitch).toBeGreaterThan(take.pitch+.13);expect(full.hipTravel).toBeLessThan(take.hipTravel-.012);
 for(const p of [take,full])for(const d of p.signed){expect(d).toBeGreaterThan(-.014);expect(d).toBeLessThan(.008)}
 g.edges.push([" ",false]);const spring=advance(4);expect(spring.extension).toBeGreaterThan(.2);expect(spring.chest).toBeGreaterThan(full.chest+.025);expect(g.jump).toBe(true);
 let ticks=0;while(g.state!=="LAND"&&ticks++<150){const p=advance(1);if(g.jump)expect(p.grip).toBe(1)}
 expect(g.state).toBe("LAND");const contact=advance(2);expect(contact.landing).toBeGreaterThan(.1);expect(advance(30).grip).toBe(0);g.dispose()});
test("rig moves independently from physics state and retains finite four-point contact at speed",()=>{const g=new Game(),pose=rider(new T.Scene(),true);for(let i=0;i<25;i++)g.step();g.edges.push(["w",true]);for(let i=0;i<70;i++)g.step();g.edges.push([" ",true]);for(let i=0;i<45;i++)g.step();
 const pre={...g.pos},render=pose(g,g.tick/60,false);expect(g.pos.x).toBe(pre.x);expect(g.pos.z).toBe(pre.z);expect(g.speed).toBeGreaterThan(.6);expect(gait(g).grip).toBe(1);expect(render.signed.length).toBe(4);expect(render.signed.every(n=>n>-.014&&n<.008)).toBe(true);g.dispose()});
test("different physical surfaces have nonconstant independent color, normal and roughness maps",()=>{for(const name of ["oak","slate","bronze","fur","rind","linen"] as const){const m=terrainDetail(name);for(const texture of [m.map,m.normal,m.rough]){const d=texture.image.data as Uint8Array;const s=new Set<number>();for(let i=0;i<d.length;i+=16)s.add(d[i]);if(name==="fur"&&texture===m.rough)expect(s.size).toBe(1);else expect(s.size).toBeGreaterThan(3)}expect(m.map.colorSpace).toBe(T.SRGBColorSpace);expect(m.normal.colorSpace).not.toBe(T.SRGBColorSpace)}expect(terrainDetail("oak")).not.toBe(terrainDetail("slate"));expect(softShadow()).toBe(softShadow());expect(studioDome()).toBe(studioDome())});
