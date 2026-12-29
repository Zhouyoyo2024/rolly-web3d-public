import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {surface,type Finish} from "./Surface";
import type {CosmeticSelection} from "./AdventureProgress";
import {animalProfile,type SpeciesId} from "./AnimalArt";
type Kind="scarf"|"hat"|"bag";
const shapeIds:Record<Kind,readonly string[]>={scarf:["trail-vest","festival-jacket","rain-poncho","night-cloak"],hat:["beret","safari","knit","party"],bag:["roundpack","mailbox","woven","expedition"]};
/** Each garment is an articulated 3D accessory of the existing skeleton. No collision body or gameplay data. */
export function createWardrobeRig(parts:{body:T.Group;cap:T.Group;bag:T.Group;scarf:T.Mesh},low:boolean,species:SpeciesId){
 const parents={scarf:parts.body,hat:parts.cap,bag:parts.bag},originals={scarf:[parts.scarf],hat:parts.cap.children.slice(),bag:parts.bag.children.slice()};
 const cache=new Map<string,T.Group>(),selected:Record<Kind,string>={scarf:"classic",hat:"classic",bag:"classic"};
 const sq=(x:number)=>x*x,profile=animalProfile(species),width=profile.torso[0],depth=profile.torso[2];
 const materials=new Map<string,T.Material>();
 const mat=(c:number,finish:Finish="linen")=>{const key=finish+":"+c;let m=materials.get(key);if(!m){m=low?new T.MeshLambertMaterial({color:c}):surface(finish,c,false);materials.set(key,m)}return m};
 function create(category:Kind,id:string){
  const g=new T.Group();g.name="wardrobe-"+id;g.userData.wardrobeId=id;parents[category].add(g);
  function mesh(geo:T.BufferGeometry,c:number,x:number,y:number,z:number,finish:Finish="linen"){const m=new T.Mesh(geo,mat(c,finish));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;g.add(m);return m}
  const ell=(c:number,x:number,y:number,z:number,rx:number,ry:number,rz:number,finish:Finish="linen")=>{const m=mesh(new T.SphereGeometry(1,low?12:22,low?8:14),c,x,y,z,finish);m.scale.set(rx,ry,rz);return m};
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,finish:Finish="linen")=>mesh(new RoundedBoxGeometry(w,h,d,low?1:2,Math.min(w,h,d)*.18),c,x,y,z,finish);
  const band=(c:number,x:number,y:number,z:number,r:number,tube:number,sx=1,sz=1,finish:Finish="linen")=>{const m=mesh(new T.TorusGeometry(r,tube,low?5:8,low?20:40),c,x,y,z,finish);m.rotation.x=Math.PI/2;m.scale.set(sx,sz,1);return m};
  const cord=(c:number,pts:number[][],r=.008,finish:Finish="linen")=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),low?9:20,r,low?4:7,false),c,0,0,0,finish);
  // Shaped, open armholes and neck allow arm swing; round torso sections remain hugged to the body.
  function shell(c:number,rim:number,flared=false,short=false){
    const rows=low?9:16,around=low?20:34,p:number[]=[],uv:number[]=[],ix:number[]=[];
    for(let i=0;i<=rows;i++){
      const u=i/rows,y=(flared?-.125:-.16)+u*(flared?.295:.318),f=Math.sqrt(Math.max(.16,1-sq(y/profile.torso[1]))),wide=flared?1+.145*(1-u):1;
      for(let j=0;j<=around;j++){const a=-Math.PI+j*2*Math.PI/around,sa=Math.sin(a),ca=Math.cos(a),shoulder=Math.abs(sa),hole=Math.max(0,1-Math.abs((u-.81)/.23))*Math.max(0,(shoulder-.72)/.28),yt=y-hole*.073;
       p.push(sa*(width+.017)*f*wide,yt,ca*(depth+.028)*f*(ca>0?1.03:1));uv.push(j/around,u)}
    }
    for(let i=0;i<rows;i++)for(let j=0;j<around;j++){const a=i*(around+1)+j,b=a+around+1;ix.push(a,a+1,b,b,a+1,b+1)}
    const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(p,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();mesh(geo,c,0,0,0);
    // low-profile piping along natural hem, not a rigid ball or painted texture
    cord(rim,Array.from({length:17},(_,j)=>{const a=j*Math.PI/8;return [Math.sin(a)*(width+.017)*.83,flared?-.13:-.16,Math.cos(a)*(depth+.028)*.83]}),.006);
    const z=depth+.029;
    if(!short)cord(rim,[[0,.13,z*.85],[0,.02,z],[0,-.13,z*.89]],.008);
  }
  if(category==="scarf"){
    if(id==="trail-vest"){shell(0x57785d,0xd5b989);for(const side of [-1,1]){box(0xaab27c,side*.089,-.035,depth+.037,.081,.082,.014);box(0xdeca9c,side*.089,-.002,depth+.050,.084,.023,.010);ell(0xe4bf6c,side*.088,-.020,depth+.058,.009,.009,.005,"bronze")}}
    else if(id==="festival-jacket"){shell(0xb94a3f,0xe9b85b);for(let i=0;i<3;i++){const y=.085-i*.070,z=depth+.030;cord(0xffc96e,[[-.046,y,z+.001],[0,y+.011,z+.007],[.045,y,z+.001]],.005,"bronze");ell(0xeccb70,.028,y,z+.010,.009,.009,.008,"bronze")}}
    else if(id==="rain-poncho"){shell(0xe9b64d,0xa47031,true,true);ell(0xffd989,0,.125,depth*.77,.092,.035,.024);cord(0xbc7b28,[[0,.08,depth+.025],[0,-.095,depth+.043]],.008)}
    else{shell(0x45626b,0x9cc9b4,true,true);ell(0xccb272,.04,.125,depth*.88,.023,.020,.010,"bronze");cord(0x9cc9b4,[[-.09,.112,depth*.83],[0,.086,depth+.019],[.09,.11,depth*.83]],.007)}
  }else if(category==="hat"){
    // Rabbits have more central long ears. Use a narrow crown between them over the forehead.
    const k=species==="rabbit"?.68:1;
    if(id==="beret"){ell(0xa23c4b,0,.047,0,.184*k,.066,.155);ell(0xc35a60,.034*k,.091,-.012,.12*k,.038,.103);band(0x6e303b,0,.005,0,.127,.010,k,.93);cord(0x87343f,[[.032,.104,-.01],[.010,.130,.004]],.011)}
    else if(id==="safari"){ell(0xc5a774,0,.047,-.008,.141*k,.094,.116);ell(0xd6c28e,0,.012,.028,.208*k,.026,.186);band(0x815b3c,0,.047,-.008,.134,.012,k,.83,"oak");box(0x9c7848,0,.05,.110,.038,.021,.010,"bronze")}
    else if(id==="knit"){ell(0x6987a4,0,.073,0,.143*k,.109,.131);ell(0xa8bfd1,0,.018,0,.154*k,.033,.137);for(let i=0;i<(low?7:12);i++){const a=i*2*Math.PI/(low?7:12);cord(0x8daabd,[[Math.cos(a)*.139*k,.036,Math.sin(a)*.118],[Math.cos(a)*.124*k,.105,Math.sin(a)*.101],[Math.cos(a)*.058*k,.167,Math.sin(a)*.058]],.005)}ell(0xffdeac,0,.182,0,.037,.037,.037)}
    else{const cone=mesh(new T.ConeGeometry(.127*k,.24,low?14:24),0x9164a5,0,.120,.02);cone.rotation.z=.06;band(0xe3b968,0,.012,.02,.122,.013,k,1);ell(0xffca6e,0,.249,.02,.035,.035,.035,"bronze");for(let i=0;i<6;i++){const a=i*Math.PI/3;ell(i%2?0xffdc9b:0xf2acc1,Math.cos(a)*.09*k,.065,Math.sin(a)*.09+.02,.011,.011,.011)}}
  }else{
    if(id==="roundpack"){ell(0xc48a57,.11,.042,-.181,.127,.14,.064);ell(0xd9ab73,.11,.119,-.207,.105,.056,.048);box(0x88583d,.11,.013,-.237,.13,.08,.021,"oak");ell(0xe9c375,.11,.052,-.252,.02,.015,.006,"bronze")}
    else if(id==="mailbox"){box(0xb4493e,.11,.039,-.187,.21,.196,.113);box(0xe4a679,.11,.096,-.245,.178,.062,.018);box(0x462e2b,.11,.096,-.260,.12,.012,.009,"ink");box(0xf1c76b,.11,-.011,-.250,.075,.034,.012,"bronze")}
    else if(id==="woven"){ell(0xbb925d,.10,.005,-.180,.133,.11,.07,"oak");for(let i=0;i<3;i++){const yy=-.042+i*.047;cord(0xf0d0a1,Array.from({length:9},(_,j)=>{const a=j*Math.PI/4;return [.10+Math.sin(a)*.121,yy,-.18+Math.cos(a)*.064]}),.007,"oak")}cord(0x95734a,[[-.012,.067,-.18],[.10,.167,-.176],[.212,.067,-.18]],.014,"oak")}
    else{box(0x668276,.10,.035,-.189,.24,.235,.117);box(0xb3b88b,.10,.117,-.245,.212,.071,.017);for(const side of [-1,1]){box(0x8c9c78,.10+side*.056,-.023,-.255,.076,.092,.025);ell(0xf1c76b,.10+side*.056,.025,-.270,.012,.012,.006,"bronze")}const roll=mesh(new T.CylinderGeometry(.037,.037,.21,low?12:20),0xb78d61,.10,.166,-.183,"oak");roll.rotation.z=Math.PI/2}
  }
  // Bake compatible rigid details without expanding every repeated triangle
  // corner to a new vertex. Preserve exact corner order, normals, UVs and
  // material boundaries; use an index only when its bytes actually save space.
  const batches=new Map<T.Material,T.Mesh[]>();for(const o of g.children)if(o instanceof T.Mesh&&!Array.isArray(o.material)){if(!batches.has(o.material))batches.set(o.material,[]);batches.get(o.material)!.push(o)}
  for(const [material,meshes] of batches){
   if(meshes.length<2)continue;
   let vertexBytes=0,flatBytes=0,vertices=0,corners=0;
   for(const {geometry} of meshes){const count=geometry.getAttribute("position").count,cornerCount=geometry.index?.count??count;
    const bytes=Object.values(geometry.attributes).reduce((sum,attr)=>sum+attr.array.byteLength,0);
    vertices+=count;corners+=cornerCount;vertexBytes+=bytes;flatBytes+=bytes*cornerCount/count;}
   const useIndex=vertexBytes+corners*(vertices>65535?4:2)<flatBytes;
   const copies=meshes.map(m=>{
    m.updateMatrix();const c=useIndex||!m.geometry.index?m.geometry.clone():m.geometry.toNonIndexed();
    if(useIndex&&!c.index){const n=c.getAttribute("position").count,ix=n>65535?new Uint32Array(n):new Uint16Array(n);for(let i=0;i<n;i++)ix[i]=i;c.setIndex(new T.BufferAttribute(ix,1));}
    c.applyMatrix4(m.matrix);return c;
   });
   const merged=mergeGeometries(copies);
   if(merged){const m=new T.Mesh(merged,material);m.castShadow=m.receiveShadow=true;g.remove(...meshes);g.add(m);meshes.forEach(m=>m.geometry.dispose());}
   copies.forEach(c=>c.dispose());
  }
  return g;
 }
 function apply(selection:CosmeticSelection){let changed=false;for(const cat of ["scarf","hat","bag"] as const){const id=shapeIds[cat].includes(selection[cat])?selection[cat]:"classic";if(id===selected[cat])continue;
   changed=true;
   // THREE.updateMatrixWorld visits even invisible descendants. Detach inactive
   // cached outfits from the animated skeleton while retaining their exact
   // geometry/materials for the next selection. Reattachment never rebuilds.
   const previous=cache.get(selected[cat]);if(previous){previous.visible=false;previous.removeFromParent();}
   selected[cat]=id;
   originals[cat].forEach(o=>o.visible=id==="classic");
   if(id!=="classic"){
    let current=cache.get(id);if(!current){current=create(cat,id);cache.set(id,current);}
    if(current.parent!==parents[cat])parents[cat].add(current);current.visible=true;
   }
 }return changed}
 return {apply,selected:()=>({...selected})};
}
