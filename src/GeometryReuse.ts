import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Exact vertex reuse. Never weld positions alone: every original position,
 * normal, UV, color and other attribute must be identical. Original index order,
 * triangle count, groups, bounding volume and material boundaries are retained.
 * No simplification or resampling is performed.
 */
export function indexedExact(source:T.BufferGeometry):T.BufferGeometry{
 const out=source.clone();
 if(source.index)return out;
 const names=Object.keys(source.attributes),count=source.getAttribute("position").count;
 // Dynamic/interleaved/morph buffers are not suitable for this static utility.
 if(Object.keys(source.morphAttributes).length||names.some(k=>!(source.getAttribute(k) instanceof T.BufferAttribute)||source.getAttribute(k).count!==count)){
  out.setIndex(Array.from({length:count},(_,i)=>i));return out;
 }
 const attrs=names.map(n=>source.getAttribute(n) as T.BufferAttribute);
 const found=new Map<string,number>(),first:number[]=[],index:number[]=[];
 for(let i=0;i<count;i++){
  let key="";
  for(const a of attrs){const off=i*a.itemSize;for(let k=0;k<a.itemSize;k++){const v=a.array[off+k];key+=(Object.is(v,-0)?"-0":String(v))+";"}key+="|"}
  let j=found.get(key);if(j===undefined){j=first.length;found.set(key,j);first.push(i)}index.push(j)
 }
 if(first.length<count){
  names.forEach((n,k)=>{const a=attrs[k],array=a.array.slice(0,first.length*a.itemSize);for(let j=0;j<first.length;j++)for(let v=0;v<a.itemSize;v++)array[j*a.itemSize+v]=a.array[first[j]*a.itemSize+v];const buf=new T.BufferAttribute(array,a.itemSize,a.normalized);buf.name=a.name;buf.setUsage(a.usage);out.setAttribute(n,buf)});
 }
 out.setIndex(index);
 return out;
}
type Instance={m:T.Matrix4};
/**
 * Split large world-spanning instance draws into conservative spatial chunks.
 * Each instance matrix is stored exactly once and untouched; Three's ordinary
 * visible-camera and light-frustum bounding-sphere checks cull entire chunks.
 * Large pieces stay valid even when overlapping cell boundaries.
 */
export function spatialGroups<TItem extends Instance>(items:readonly TItem[],cell=12,minCount=36,xCell=cell):TItem[][]{
 if(items.length<minCount)return [Array.from(items)];
 const bins=new Map<string,TItem[]>();
 for(const row of items){const e=row.m.elements,k=Math.floor((e[12]+xCell/2)/xCell)+":"+Math.floor(e[14]/cell);let bin=bins.get(k);if(!bin)bins.set(k,bin=[]);bin.push(row)}
 if(bins.size<2)return [Array.from(items)];
 const result:TItem[][]=[],sparse:TItem[]=[];
 for(const bin of bins.values()){if(bin.length>=4)result.push(bin);else sparse.push(...bin)}
 if(sparse.length)result.push(sparse);
 return result.length>1?result:[Array.from(items)];
}
/** Adjacent rigid submeshes with identical uniforms only. Preserve exact geometry and relative transform. */
export function mergeRigidChildren(parent:T.Object3D){
 const batches=new Map<string,T.Mesh[]>();
 for(const o of parent.children){if(!(o instanceof T.Mesh)||o.children.length||Array.isArray(o.material)||!(o.material instanceof T.MeshStandardMaterial||o.material instanceof T.MeshLambertMaterial)||o.material.map||o.material.normalMap||(o.material instanceof T.MeshStandardMaterial&&o.material.roughnessMap)||o.material.transparent||o.material.vertexColors)continue;
  const m=o.material as T.MeshStandardMaterial,k=[m.type,m.color.getHex(),m.roughness,m.metalness,m.side,m.flatShading,m.emissive?.getHex(),m.emissiveIntensity,o.castShadow,o.receiveShadow].join(":");
  let list=batches.get(k);if(!list)batches.set(k,list=[]);list.push(o);
 }
 for(const list of batches.values()){if(list.length<2)continue;const transformed=list.map(o=>{o.updateMatrix();const g=indexedExact(o.geometry);g.applyMatrix4(o.matrix);return g});
  const merged=mergeGeometries(transformed,false);if(merged){const first=list[0],mesh=new T.Mesh(merged,first.material);mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;parent.remove(...list);parent.add(mesh);
   const geometry=new Set(list.map(m=>m.geometry)),materials=new Set(list.map(m=>m.material as T.Material));materials.delete(first.material as T.Material);geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())}
  transformed.forEach(g=>g.dispose());
 }
}
