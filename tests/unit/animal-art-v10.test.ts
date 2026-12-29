import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {animalProfile,animalTailRingLift,applyAnimalModel,buildAnimalEar,createAnimalTail,isSpeciesId,poseAnimalEar,speciesIds,type AnimalModelParts,type SpeciesId} from '../../src/AnimalArt';
const size=(root:T.Object3D)=>new T.Box3().setFromObject(root).getSize(new T.Vector3());
const digest=(g:T.BufferGeometry)=>Array.from(g.getAttribute('position').array);
function allFinite(root:T.Object3D){root.traverse(o=>{if(!(o instanceof T.Mesh))return;for(const attr of ['position','normal','uv','color']){const a=o.geometry.getAttribute(attr);if(a)expect(Array.from(a.array).every(Number.isFinite)).toBe(true);}});}
function fixture(){
 const shared=new T.SphereGeometry(1,15,12), mouse=new T.Group(),body=new T.Group(),head=new T.Group(),cap=new T.Group();mouse.add(body);body.add(head);head.add(cap);
 const fur=new T.MeshLambertMaterial({color:0xb56e46}),cream=new T.MeshLambertMaterial({color:0xf2d3ac}),pink=new T.MeshLambertMaterial({color:0xda9994});
 const make=(parent:T.Object3D,material:T.Material,scale:number[],position:number[])=>{const m=new T.Mesh(shared,material);m.scale.set(scale[0],scale[1],scale[2]);m.position.set(position[0],position[1],position[2]);parent.add(m);return m;};
 const torso=make(body,fur,[.194,.266,.17],[0,0,0]),tummy=make(body,cream,[.151,.21,.119],[0,-.015,.079]);const headShell=make(head,fur,[.288,.259,.247],[0,0,0]),muzzle=make(head,cream,[.257,.140,.169],[0,-.086,.139]),nose=make(head,new T.MeshLambertMaterial({color:0x361c25}),[.065,.047,.048],[0,-.032,.325]);
 const eye0=new T.Group(),eye1=new T.Group();head.add(eye0,eye1);eye0.position.set(-.112,.038,.224);eye1.position.set(.112,.038,.224);
 const outfit=make(cap,new T.MeshLambertMaterial({color:0x287771}),[.19,.091,.154],[0,.028,0]);const paw=make(mouse,pink,[.056,.045,.08],[.122,-.2,.04]);const fleck=make(head,new T.MeshLambertMaterial({color:0xffffff}),[.012,.012,.012],[-.019,-.016,.367]);
 const coatGeo=new T.BufferGeometry();coatGeo.setAttribute('position',new T.Float32BufferAttribute([.288,0,0,.289,.005,0,.285,0,.003],3));coatGeo.setAttribute('color',new T.Float32BufferAttribute([.52,.25,.14,.52,.25,.14,.52,.25,.14],3));coatGeo.computeVertexNormals();const coat=new T.Mesh(coatGeo,new T.MeshLambertMaterial({vertexColors:true}));coat.userData.unbaked=true;head.add(coat);
 const parts:AnimalModelParts={mouse,body,head,cap,torso,tummy,headShell,muzzle,nose,eyes:[eye0,eye1]};return {parts,shared,fur,paw,outfit,coat,fleck};
}
describe('V10 original animal geometry',()=>{
 it('validates four stable IDs and never modifies the default mouse',()=>{
   expect(speciesIds).toEqual(['mouse','squirrel','rabbit','hamster']);expect(isSpeciesId('rabbit')).toBe(true);expect(isSpeciesId('fox')).toBe(false);expect(createAnimalTail('mouse',true)).toBeNull();const ear=new T.Group();expect(buildAnimalEar(ear,'mouse',1,false)).toBe(false);expect(ear.children).toHaveLength(0);
   const f=fixture(),model=f.parts;applyAnimalModel('mouse',false,model);expect(model.headShell.geometry).toBe(f.shared);expect(model.headShell.scale.toArray()).toEqual([.288,.259,.247]);expect(model.headShell.material).toBe(f.fur);expect(f.parts.mouse.userData.species).toBeUndefined();
 });
 for(const low of [true,false])it(`${low?'fast':'fine'} ears have unique real shape/mesh, not recolored copies`,()=>{
   const built={} as Record<string,{root:T.Group,dim:T.Vector3,coords:number[]}>;
   for(const sp of ['squirrel','rabbit','hamster'] as const){const root=new T.Group();expect(buildAnimalEar(root,sp,1,low)).toBe(true);allFinite(root);const outer=root.children[0] as T.Mesh;const p=outer.geometry.getAttribute('position');expect(p.count).toBeGreaterThan(90);expect(outer.geometry.index!.count).toBeGreaterThan(150);expect(root.children[1].type).toBe('Mesh');built[sp]={root,dim:size(root),coords:digest(outer.geometry)};}
   expect(built.rabbit.dim.y).toBeGreaterThan(built.squirrel.dim.y+.12);expect(built.rabbit.dim.y).toBeGreaterThan(built.hamster.dim.y+.20);expect(built.hamster.dim.x).toBeGreaterThan(built.rabbit.dim.x+.05);expect(built.squirrel.root.children.length).toBeGreaterThan(built.hamster.root.children.length);expect(built.rabbit.coords).not.toEqual(built.squirrel.coords);
 });
 it('long rabbit ears follow lean/fold without changing the original ear pivot contract',()=>{
   const ear=new T.Group();buildAnimalEar(ear,'rabbit',1,true);ear.position.set(.229,.173,-.046);ear.rotation.set(-.9,.36,.42);poseAnimalEar(ear,'rabbit',1,{detach:1,settle:1,hug:0,run:0});expect(ear.position.x).toBeCloseTo(animalProfile('rabbit').earBaseX);expect(ear.position.y).toBeCloseTo(animalProfile('rabbit').earBaseY);expect(ear.rotation.x).toBeCloseTo(.035);expect(ear.rotation.z).toBeCloseTo(.96);expect(ear.scale.z).toBeLessThan(1);
 });
 for(const low of [true,false])it(`${low?'fast':'fine'} species tails share contact-compatible topology but distinct profiles and size`,()=>{
   const dims=new Map<string,T.Vector3>();for(const sp of ['squirrel','rabbit','hamster'] as const){const t=createAnimalTail(sp,low)!;const p=t.geometry.getAttribute('position');expect(p.count).toBe(17*t.ringStride);expect(t.ringStride).toBe(low?13:21);expect(p.array.every(Number.isFinite)).toBe(true);expect(t.geometry.getAttribute('color').count).toBe(p.count);expect(t.tipPosition.distanceTo(t.curve.getPointAt(1))).toBeLessThan(1e-7);const box=new T.Box3().setFromBufferAttribute(p as T.BufferAttribute);dims.set(sp,box.getSize(new T.Vector3()));}
   expect(dims.get('squirrel')!.length()).toBeGreaterThan(dims.get('rabbit')!.length()*2);expect(dims.get('rabbit')!.length()).toBeGreaterThan(dims.get('hamster')!.length()*2);
 });
 it('uses exact sleeve surface minimum for a rotated/scaled tail and tilted rest plane',()=>{
   const root=new T.Group();root.rotation.set(.24,.38,-.52);root.scale.set(.9,.55,1.1);root.position.set(.1,.05,.3);root.updateMatrixWorld(true);
   const t=createAnimalTail('squirrel',false)!,source=Float32Array.from(t.geometry.getAttribute('position').array),base=new T.Vector3(0,.15,0),normal=new T.Vector3(.12,.96,.21).normalize(),inverse=root.matrixWorld.clone().invert(),localNormal=normal.clone().applyMatrix4(inverse).sub(new T.Vector3().applyMatrix4(inverse));
   for(let ring=0;ring<17;ring++){
     const shift=animalTailRingLift(source,ring,root.matrixWorld,base,normal,t.ringStride);let min=Infinity;for(let j=0;j<t.ringStride;j++){const i=(ring*t.ringStride+j)*3;const q=new T.Vector3(source[i],source[i+1],source[i+2]).addScaledVector(localNormal,shift).applyMatrix4(root.matrixWorld);min=Math.min(min,q.sub(base).dot(normal));}expect(min).toBeCloseTo(.010,6);
   }
 });
 for(const sp of ['squirrel','rabbit','hamster'] as const)it(`${sp} sculpts same attached rig without touching shared base geometry, wardrobe, paw position or grip geometry`,()=>{
   const f=fixture(),before=digest(f.shared),pawPos=f.paw.position.clone(),pawScale=f.paw.scale.clone(),shirtMaterial=f.outfit.material,originalHair=digest(f.coat.geometry),nose=f.parts.nose;applyAnimalModel(sp,false,f.parts);allFinite(f.parts.mouse);
   expect(f.parts.mouse.userData.species).toBe(sp);expect(f.parts.headShell.geometry).not.toBe(f.shared);expect(digest(f.parts.headShell.geometry)).not.toEqual(before);expect(digest(f.shared)).toEqual(before);expect(digest(f.coat.geometry)).not.toEqual(originalHair);expect(f.parts.headShell.scale.toArray()).toEqual(animalProfile(sp).head);expect(f.parts.torso.scale.toArray()).toEqual(animalProfile(sp).torso);
   expect(f.outfit.material).toBe(shirtMaterial);expect(f.paw.geometry).toBe(f.shared);expect(f.paw.position).toEqual(pawPos);expect(f.paw.scale).toEqual(pawScale);expect((f.parts.headShell.material as T.MeshLambertMaterial).color.getHex()).toBe(animalProfile(sp).fur);expect(f.fur.color.getHex()).toBe(animalProfile('mouse').fur);
   expect(f.fleck.position.distanceTo(nose.position)).toBeLessThan(.048);expect(f.parts.eyes[0].position.x).toBeLessThan(0);expect(f.parts.eyes[1].position.x).toBeGreaterThan(0);
 });
});
