import * as T from "three";
import {ConvexHull} from "three/examples/jsm/math/ConvexHull.js";
import type {GroundPlane} from "./Fall";
type Proxy={mesh:T.Mesh;points:Float32Array};
const cache=new WeakMap<T.BufferGeometry,Float32Array>();
function hullPoints(g:T.BufferGeometry){
 const c=cache.get(g);if(c)return c;
 const a=g.getAttribute("position"),unique=new Map<string,T.Vector3>();
 for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),k=x.toFixed(6)+","+y.toFixed(6)+","+z.toFixed(6);if(!unique.has(k))unique.set(k,new T.Vector3(x,y,z))}
 const points=[...unique.values()];let hull=points;
 if(points.length>12){try{const h=new ConvexHull().setFromPoints(points),used=new Set<T.Vector3>();for(const f of h.faces){let e=f.edge;do{used.add(e.head().point);e=e.next}while(e!==f.edge)}if(used.size>=4)hull=[...used]}catch{/* planar accessory: keep actual vertices */}}
 const out=new Float32Array(hull.length*3);hull.forEach((p,i)=>p.toArray(out,i*3));cache.set(g,out);return out;
}
export function supportProbe(root:T.Object3D,include:(mesh:T.Mesh)=>boolean=()=>true){
 const proxies:Proxy[]=[];root.traverse(o=>{if(o instanceof T.Mesh&&include(o)&&o.geometry.hasAttribute("position"))proxies.push({mesh:o,points:hullPoints(o.geometry)})});
 function min(plane:GroundPlane){const n=plane.normal,p=plane.point;let value=Infinity;
   for(const {mesh,points} of proxies){const m=mesh.matrixWorld.elements,ax=n.x*m[0]+n.y*m[1]+n.z*m[2],ay=n.x*m[4]+n.y*m[5]+n.z*m[6],az=n.x*m[8]+n.y*m[9]+n.z*m[10],b=n.x*(m[12]-p.x)+n.y*(m[13]-p.y)+n.z*(m[14]-p.z);
     for(let i=0;i<points.length;i+=3)value=Math.min(value,b+ax*points[i]+ay*points[i+1]+az*points[i+2]);}
   return value;
 }
 // Independent collision-envelope measurement using each actual hull vertex.
 const matrix=new T.Matrix4(),inverse=new T.Matrix4();
 function cylinderClearance(wheelFrame:T.Object3D){inverse.copy(wheelFrame.matrixWorld).invert();let min=Infinity;
  for(const {mesh,points} of proxies){const m=matrix.multiplyMatrices(inverse,mesh.matrixWorld).elements;
   for(let i=0;i<points.length;i+=3){const a=points[i],b=points[i+1],c=points[i+2],x=m[0]*a+m[4]*b+m[8]*c+m[12],y=m[1]*a+m[5]*b+m[9]*c+m[13],z=m[2]*a+m[6]*b+m[10]*c+m[14];min=Math.min(min,Math.max(Math.abs(x)-.262,Math.hypot(y,z)-.724));}}
  return min;
 }
 return {min,cylinderClearance,count:proxies.reduce((n,p)=>n+p.points.length/3,0)}
}

