// Alternative animation review only. Each track uses monotone cubic Hermite tangents
// (continuous velocity, no hard stops at every keyframe). Times are normalized 60 Hz steps.
export type FallStyle="classic"|"roll"|"brace";
export type Track=readonly (readonly [number,number])[];
export function track(t:number,points:Track):number{
 const n=points.length;if(t<=points[0][0])return points[0][1];if(t>=points[n-1][0])return points[n-1][1];
 const delta=(i:number)=>(points[i+1][1]-points[i][1])/(points[i+1][0]-points[i][0]);
 const tangent=(i:number)=>{if(i===0||i===n-1)return 0;const a=delta(i-1),b=delta(i);return a*b<=0?0:2*a*b/(a+b)};
 let i=0;while(t>points[i+1][0])i++;const [a,y]=points[i],[b,z]=points[i+1],d=b-a,u=(t-a)/d,u2=u*u,u3=u2*u;
 return (2*u3-3*u2+1)*y+(u3-2*u2+u)*d*tangent(i)+(-2*u3+3*u2)*z+(u3-u2)*d*tangent(i+1);
}
const R={
 // A: first a weight shift / reach, then a low shoulder roll about the
 // mouse's own long axis, NOT a rotation of its whole wheel group.
 x:[[0,0],[.12,.10],[.28,.49],[.44,.87],[.60,.95],[.83,1],[1,1]],
 h:[[0,1],[.13,.93],[.26,.66],[.40,.22],[.48,.045],[.60,.055],[.74,.007],[.87,0],[1,0]],
 z:[[0,0],[.14,.04],[.31,-.05],[.45,-.18],[.57,-.37],[.79,-.74],[1,-.82]],
 tilt:[[0,0],[.11,.16],[.28,.64],[.44,1.04],[.57,1.10],[.79,1.02],[1,1]],
 roll:[[0,0],[.20,.05],[.34,.13],[.43,.30],[.54,1.17],[.65,2.18],[.76,2.90],[.90,3.22],[1,3.22]],
 spread:[[0,0],[.10,.54],[.22,1],[.34,.79],[.44,.34],[.62,0],[1,0]],
 tuck:[[0,0],[.22,.14],[.42,.73],[.57,1],[.72,.92],[.93,.68],[1,.68]],
 brace:[[0,0],[.20,.15],[.31,.92],[.40,1],[.49,.18],[.56,0],[.82,0],[.95,.58],[1,.58]],
 squish:[[0,0],[.31,.02],[.43,.64],[.50,.20],[.60,.41],[.71,.09],[.80,.17],[.92,0],[1,0]],
 head:[[0,0],[.13,.32],[.31,-.48],[.44,-.62],[.57,.18],[.76,-.31],[.95,-.12],[1,-.12]],
 ear:[[0,0],[.18,.20],[.37,.71],[.49,.97],[.61,.42],[.71,.69],[.93,.26],[1,.26]],
 tail:[[0,0],[.16,-.48],[.31,-.88],[.47,.38],[.63,1],[.78,-.17],[.92,.06],[1,0]],
 ground:[[0,0],[.26,0],[.43,.62],[.53,1],[1,1]],
 chest:[[0,0],[.20,-.04],[.41,.14],[.56,.31],[.75,.24],[1,.18]],
},
B={
 // B: forepaw brakes, forearm bends, the hips fold down; a short yielding
 // ribcage/neck follow-through and breathing-out pose instead of a full roll.
 x:[[0,0],[.13,.12],[.27,.48],[.43,.82],[.57,.96],[.78,1],[1,1]],
 h:[[0,1],[.10,.97],[.23,.80],[.36,.40],[.47,.15],[.59,.055],[.70,.012],[.78,.024],[.89,0],[1,0]],
 z:[[0,0],[.15,.045],[.29,.03],[.43,-.05],[.61,-.17],[.80,-.26],[1,-.28]],
 tilt:[[0,0],[.14,.18],[.31,.60],[.44,.87],[.58,.98],[.72,1.04],[.90,1],[1,1]],
 roll:[[0,0],[.15,.04],[.33,.20],[.48,.38],[.60,.55],[.72,.94],[.86,1.44],[1,1.49]],
 spread:[[0,0],[.10,.32],[.24,.70],[.39,.47],[.55,.10],[.75,0],[1,0]],
 tuck:[[0,0],[.19,.08],[.34,.24],[.52,.70],[.66,.92],[.83,.36],[1,.13]],
 brace:[[0,0],[.14,.14],[.29,.83],[.42,1],[.54,.92],[.68,.62],[.84,.15],[1,0]],
 squish:[[0,0],[.33,.02],[.47,.45],[.58,.82],[.65,.60],[.79,.18],[.84,.22],[.97,0],[1,0]],
 head:[[0,0],[.14,.34],[.29,.12],[.44,-.40],[.57,-.46],[.68,.20],[.83,-.12],[1,-.08]],
 ear:[[0,0],[.18,.25],[.42,.62],[.57,1],[.68,.51],[.82,.65],[1,.30]],
 tail:[[0,0],[.19,-.63],[.34,-.85],[.51,.62],[.68,.39],[.81,-.11],[.93,.04],[1,0]],
 ground:[[0,0],[.24,0],[.41,.48],[.51,.90],[.69,1],[1,1]],
 chest:[[0,0],[.18,-.04],[.40,.08],[.58,.24],[.75,.11],[1,.04]],
} as const;
export function choreography(style:"roll"|"brace",t:number){
 const keys=style==="roll"?R:B;
 const out={} as {[K in keyof typeof R]:number};
 for(const key of Object.keys(keys) as (keyof typeof R)[])out[key]=track(t,keys[key] as Track);
 return {...out,style,t};
}
