import * as T from 'three';
import {cosmeticOptions,defaultCosmetics,type CosmeticCategory,type CosmeticSelection} from './AdventureProgress';

type TintCategory='scarf'|'hat'|'bag'|'cheese';
const tintCategories:readonly TintCategory[]=['scarf','hat','bag','cheese'];
const tintIds={scarf:['classic','forest','violet'],hat:['classic','starlight','festival'],bag:['classic','workshop','night'],cheese:['classic','aged','ivory']};
type ColorMaterial=T.Material&{color:T.Color};
const isColorMaterial=(v:T.Material):v is ColorMaterial=>'color' in v && v.color instanceof T.Color;
const c=(n:number)=>new T.Color(n);
const palettes:Record<Exclude<TintCategory,'cheese'>,number[]>={
 scarf:[0xb44434],hat:[0x287771,0x205e61,0x718f71],bag:[0x775044,0xc19865],
};
export interface CosmeticParts {body:T.Object3D;cap:T.Object3D;bag:T.Object3D;wheel:T.Object3D;scarf:T.Object3D}
interface AttributePatch {category:TintCategory;mesh:T.Mesh;original:T.BufferGeometry;base:T.BufferAttribute;clone:T.BufferGeometry;indices:{index:number;shade:number}[]|null}
interface MaterialPatch {category:TintCategory;original:T.Material|T.Material[];mesh:T.Mesh;clones:T.Material[];base:{mat:ColorMaterial;color:T.Color;shade:number}[]}
const eq=(a:T.Color,b:T.Color)=>Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b)<.002;
/** Actual material/vertex-color swaps, not physics properties or geometry transforms. */
export function createCosmeticRig(parts:CosmeticParts){
 const attributes:AttributePatch[]=[],materials:MaterialPatch[]=[];let selected=defaultCosmetics();const done=new Set<T.Mesh>();
 const paletteColors={scarf:palettes.scarf.map(c),hat:palettes.hat.map(c),bag:palettes.bag.map(c)};
 const shades={scarf:[1],hat:[1,.67,1.22],bag:[1,1.34]};
 function register(mesh:T.Object3D,category:TintCategory){
   if(!(mesh instanceof T.Mesh)||done.has(mesh))return;
   const colors=mesh.geometry.getAttribute('color');
   const isMeshColors=colors&&colors.itemSize===3&& (Array.isArray(mesh.material)?mesh.material.some(m=>m.vertexColors):mesh.material.vertexColors);
   const match=(rgb:T.Color)=>category==='cheese'?0:paletteColors[category].findIndex(p=>eq(p,rgb));
   if(isMeshColors){
      // Cheese applies to every vertex. Do not allocate tens of thousands
      // of per-vertex index records merely to enumerate a contiguous buffer.
      const ids:{index:number;shade:number}[]|null=category==='cheese'?null:[];
      if(ids){const rgb=new T.Color();for(let i=0;i<colors.count;i++){rgb.setRGB(colors.getX(i),colors.getY(i),colors.getZ(i));const n=match(rgb);if(n>=0)ids.push({index:i,shade:shades[category as Exclude<TintCategory,'cheese'>][n]});}
        if(!ids.length)return;}
      done.add(mesh);
      // The baked geometry belongs to this avatar; cloning keeps independently cached low/high avatars isolated.
      const original=mesh.geometry,clone=original.clone(),base=(colors as T.BufferAttribute).clone();mesh.geometry=clone;
      attributes.push({category,mesh,original,base,clone,indices:ids});return;
   }
   const list=Array.isArray(mesh.material)?mesh.material:[mesh.material];const matches=list.map(m=>isColorMaterial(m)?match(m.color):-1);if(matches.every(n=>n<0))return;done.add(mesh);
   const clones=list.map((m,i)=>matches[i]>=0?m.clone():m),base:{mat:ColorMaterial;color:T.Color;shade:number}[]=[];
   for(let i=0;i<clones.length;i++){const n=matches[i],m=clones[i];if(n>=0&&isColorMaterial(m))base.push({mat:m,color:m.color.clone(),shade:category==='cheese'?1:shades[category][n]});}
   materials.push({category,mesh,original:mesh.material,clones:clones.filter((m,i)=>m!==list[i]),base});mesh.material=Array.isArray(mesh.material)?clones:clones[0];
 }
 // Only direct body meshes may contain the baked collar. Never tint head/fur/paws or leather accidentally.
 parts.body.children.forEach(o=>register(o,'scarf'));register(parts.scarf,'scarf');
 parts.cap.traverse(o=>register(o,'hat'));parts.bag.traverse(o=>register(o,'bag'));parts.wheel.traverse(o=>register(o,'cheese'));
 function recolor(rgb:T.Color,category:TintCategory,id:string,shade:number,color:T.Color){
   if(category==='cheese'){
     // Preserve all baked hole-wall variation, trim, normal maps, and cut-face detail.
     // Ivory is a warm cream, not just a lower-brightness yellow.
     if(id==='ivory'){const luminance=.2126*rgb.r+.7152*rgb.g+.0722*rgb.b;return rgb.copy(color).multiplyScalar(Math.min(1,luminance*1.10+.12));}
     return rgb.multiply(color).lerp(color,.13);
   }
   return rgb.copy(color).multiplyScalar(shade);
 }
 // One palette lookup and scratch color per category, not one per vertex.
 // No material/base data is aliased to this scratch value.
 const scratch=new T.Color();
 function apply(next:CosmeticSelection){
   const resolved=defaultCosmetics();for(const k of tintCategories)if(tintIds[k].includes(next[k]))resolved[k]=next[k];
   for(const category of tintCategories){
     if(selected[category]===resolved[category])continue;const id=resolved[category],color=c(cosmeticOptions[category].find(o=>o.id===id)?.color??0xffffff);
     for(const patch of attributes){if(patch.category!==category)continue;const target=patch.clone.getAttribute('color');const {base,indices}=patch;
       if(!indices&&id==='classic'&&target instanceof T.BufferAttribute){target.copyArray(base.array);}
       else if(!indices){
        for(let i=0;i<base.count;i++){scratch.setRGB(base.getX(i),base.getY(i),base.getZ(i));if(id!=='classic')recolor(scratch,category,id,1,color);target.setXYZ(i,scratch.r,scratch.g,scratch.b);}
       }else{
        for(const {index:i,shade} of indices){scratch.setRGB(base.getX(i),base.getY(i),base.getZ(i));if(id!=='classic')recolor(scratch,category,id,shade,color);target.setXYZ(i,scratch.r,scratch.g,scratch.b);}
       }
       target.needsUpdate=true;
     }
     for(const patch of materials){if(patch.category!==category)continue;for(const row of patch.base)row.mat.color.copy(id==='classic'?row.color:recolor(scratch.copy(row.color),category,id,row.shade,color));}
   }
   selected=resolved;
 }
 function dispose(){for(const patch of attributes){patch.mesh.geometry=patch.original;patch.clone.dispose();}for(const patch of materials){patch.mesh.material=patch.original;patch.clones.forEach(m=>m.dispose());}}
 return {apply,dispose,get selected(){return {...selected};},get counts(){return {attributes:attributes.length,materials:materials.length};}};
}
