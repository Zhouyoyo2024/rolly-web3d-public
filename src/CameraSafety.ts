// Camera-only obstruction: no collision objects are inserted into Rapier.
// Actual large scenic shells are registered as world AABBs; slab intersection
// protects the viewer when freely orbiting through scenery.
export type V={x:number;y:number;z:number};
export type Bounds={min:V;max:V};
export function segmentFraction(o:V,d:V,b:Bounds){let a=0,z=1;
 for(const k of ["x","y","z"] as const){
  if(Math.abs(d[k])<1e-8){if(o[k]<b.min[k]||o[k]>b.max[k])return null;continue}
  let h=(b.min[k]-o[k])/d[k],t=(b.max[k]-o[k])/d[k];if(h>t){const old=h;h=t;t=old}
  a=Math.max(a,h);z=Math.min(z,t);if(a>z)return null;
 }
 return a<=1&&z>=0?a:null;
}
export function closestScenicHit(o:V,d:V,boxes:Bounds[]){let best=1;for(const b of boxes){const t=segmentFraction(o,d,b);if(t!==null&&t>1e-5&&t<best)best=t}return best<1?best:null;}
