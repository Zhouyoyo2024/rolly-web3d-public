import {indexedExact} from "./GeometryReuse";
import {createWardrobeRig} from "./WardrobeArt";
import {createFoodRig,foodIds,type FoodId} from "./FoodRigs";
import {defaultCosmetics,type CosmeticSelection} from "./AdventureProgress";
import {type SpeciesId,buildAnimalEar,poseAnimalEar,applyAnimalModel,createAnimalTail,animalTailRingLift} from "./AnimalArt";
import {createCosmeticRig} from "./Cosmetics";
import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {surface,type Finish} from "./Surface";
import {gait,footContact,handContact,GEO} from "./Pose";
import {locomotion,stepFoot,armDrive,type Locomotion} from "./Motion";
import {supportProbe} from "./Contact";
import {fallMotion,smooth,fallDuration} from "./Fall";
import { C } from "./Config";
import type { Game } from "./Game";
const pi = Math.PI,
  fur = 0xb56e46,
  cream = 0xf2d3ac,
  pink = 0xda9994,
  dark = 0x361c25,
  red = 0xb44434;
let buildingLow=false;const ballHigh=new T.SphereGeometry(1,24,16),ballLow=new T.SphereGeometry(1,10,7);
const finishOf=(c:number):Finish=>c===fur||c===cream?"fur":c===red||[0x287771,0x205e61].includes(c)?"linen":[0xe4bd70,0xeec16d].includes(c)?"bronze":[dark,0x251e1a,0x765036].includes(c)?"ink":[pink,0xec8872].includes(c)?"clay":[0xffd76c,0xd8750d].includes(c)?"rind":"ivory";
const materials = new Map<number, T.Material>();
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function mesh(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
) {
  const key=color+(buildingLow?0x1000000:0);
  if (!materials.has(key))
    materials.set(
      key,
      buildingLow ? new T.MeshLambertMaterial({color}) : surface(finishOf(color),color),
    );
  const o = new T.Mesh(geo, materials.get(key));
  o.userData.finish=finishOf(color);o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
function ball(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  a: number,
  b = a,
  d = a,
) {
  const o = mesh(p, buildingLow?ballLow:ballHigh, c, x, y, z);
  o.scale.set(a, b, d);
  return o;
}
function box(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.03,
) {
  return mesh(p, new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z);
}
function pipe(p: T.Object3D, c: number, r: number, ...v: number[][]) {
  return mesh(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(v.map((a) => new T.Vector3(...a))),
      16,
      r,
      8,
      false,
    ),
    c,
    0,
    0,
    0,
  );
}
const linkAxis=new T.Vector3(0,1,0),linkDelta=new T.Vector3();
function link(o: T.Mesh, a: T.Vector3, b: T.Vector3) {
  o.position.lerpVectors(a, b, 0.5);
  o.scale.y = a.distanceTo(b) * 0.59;
  o.quaternion.setFromUnitVectors(
    linkAxis,
    linkDelta.subVectors(b,a).normalize(),
  );
}
// The classic cut-face is independent of species and never changes shape.
// Cache the two immutable source meshes; each cosmetic rig gets its own color
// buffer, while support hulls initially share the exact same source geometry.
const cheeseTemplates=new Map<boolean,T.Mesh[]>();
export function rider(scene: T.Object3D, low=false,species:SpeciesId="mouse") {
  buildingLow=low;
  const root = group(scene),
    tilt = group(root),
    wheel = group(tilt),
    carrier = group(root),
    mouse = group(carrier, 0, C.r),
    body = group(mouse),
    head = group(body, 0, 0.39, 0.045);
  // A cut Swiss-style cheese: true deep eyes, irregular rounded walls, shallow blind eyes,
  // fine curd pores and a darker uncut rind. The collision/support envelope stays unchanged.
  const template=cheeseTemplates.get(low);
  if(template){for(const mesh of template)wheel.add(mesh.clone())}else{
  const cheese=new T.Shape();cheese.absarc(0,0,.712,0,pi*2,false);
  const eyes=[{u:.26,v:.31,r:.105},{u:-.31,v:.25,r:.082},{u:.09,v:-.37,r:.094},{u:-.35,v:-.21,r:.113},{u:.04,v:.015,r:.057},{u:.49,v:-.09,r:.046},
    {u:.32,v:-.36,r:.036,blind:true},{u:-.12,v:.49,r:.046,blind:true},{u:-.50,v:.04,r:.033,blind:true},
    {u:.205,v:.055,r:.028,blind:true},{u:.58,v:.20,r:.029,blind:true},{u:-.18,v:-.43,r:.027,blind:true}];
  const eyeRadius=(u:number,v:number,r:number,a:number)=>r*(1+.083*Math.cos(3*a+13*u)+.039*Math.sin(2*a+12*v)+.028*Math.cos(a*5+v*19));
  const eyeSegments=low?14:24;
  for(const {u,v,r} of eyes){const hole=new T.Path(),pts:T.Vector2[]=[];for(let n=0;n<eyeSegments;n++){const a=-2*pi*n/eyeSegments,q=eyeRadius(u,v,r,a);pts.push(new T.Vector2(u+q*Math.cos(a),v+q*.88*Math.sin(a)))}hole.moveTo(pts[0].x,pts[0].y);for(let n=1;n<=eyeSegments;n++)hole.lineTo(pts[n%eyeSegments].x,pts[n%eyeSegments].y);cheese.holes.push(hole);}
  const cut=surface("curd",0xffffff,low,true),rind=surface("rind",0xffffff,low,true);
  const cheeseGeo=new T.ExtrudeGeometry(cheese,{depth:.49,steps:1,curveSegments:low?16:40,bevelEnabled:true,bevelThickness:.017,bevelSize:.012,bevelSegments:low?1:3});
  cheeseGeo.translate(0,0,-.245);cheeseGeo.rotateY(pi/2);
  const vp=cheeseGeo.getAttribute("position"),vn=cheeseGeo.getAttribute("normal"),colors=new Float32Array(vp.count*3);
  const pale=new T.Color(0xffdf9c),outer=new T.Color(0xd39b53),wall=new T.Color(0xd5a65b),warm=new T.Color(0xf3ce83),tint=new T.Color();
  for(let i=0;i<vp.count;i++){
    const x=vp.getX(i),y=vp.getY(i),z=vp.getZ(i),radius=Math.hypot(y,z),nx=vn.getX(i);
    if(radius>.68&&Math.abs(nx)<.95){const k=Math.sqrt(1-nx*nx);vn.setXYZ(i,nx,y/radius*k,z/radius*k)}
    const axial=Math.abs(nx),depth=1-Math.min(1,Math.abs(x)/.262),outerWeight=smooth(.669,.725,radius)*(1-.70*axial);
    tint.copy(pale).lerp(warm,.27+.19*Math.sin(7*y-4*z+2*Math.sin(z*9))).lerp(outer,outerWeight);
    if(radius<.655&&axial<.85)tint.lerp(wall,(1-axial)*(.36+.62*depth));
    tint.toArray(colors,i*3)
  }
  vn.needsUpdate=true;cheeseGeo.setAttribute("color",new T.BufferAttribute(colors,3));
  const round=new T.Mesh(cheeseGeo,[cut,rind]);round.castShadow=round.receiveShadow=true;wheel.add(round);
  // For the small eyes, a real concave, closed bowl sits below each cut face. No fake flat discs.
  const bowlMat=surface("curd",0xffffff,low,true);bowlMat.side=T.DoubleSide;const bowls:T.BufferGeometry[]=[];
  for(const side of [-1,1])for(const {u,v,r,blind} of eyes){if(!blind)continue;
    const pos:number[]=[],uv:number[]=[],col:number[]=[],bands=[[1,.00],[.88,.022],[.60,.047],[.22,.064],[0,.069]],n=eyeSegments;
    for(let j=0;j<n;j++)for(let k=0;k<bands.length-1;k++)for(const [di,dk] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const a=-2*pi*(j+di)/n,[scale,depth]=bands[k+dk],q=eyeRadius(u,v,r,a)*scale;
      pos.push(side*(.253-depth),v+q*.88*Math.sin(a),-u-q*Math.cos(a));uv.push((j+di)/n,depth/.069);
      const c=new T.Color(0xf5d491).lerp(new T.Color(0xb97839),depth/.069*.69);col.push(c.r,c.g,c.b);
    }const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("color",new T.Float32BufferAttribute(col,3));g.computeVertexNormals();bowls.push(g);
  }
  const bowlGeometry=mergeGeometries(bowls);if(bowlGeometry){const bowl=new T.Mesh(bowlGeometry,bowlMat);bowl.castShadow=bowl.receiveShadow=true;bowl.userData.unbaked=true;wheel.add(bowl)}bowls.forEach(g=>g.dispose());
   for(const node of wheel.children)if(node instanceof T.Mesh&&!node.geometry.index){const old=node.geometry;node.geometry=indexedExact(old);old.dispose()}
   cheeseTemplates.set(low,wheel.children.filter((node):node is T.Mesh=>node instanceof T.Mesh).map(node=>node.clone()));
  }
  // Sparse, tapered guard hairs follow the underlying body ellipsoids; no screen-space noise.
  function coat(parent:T.Object3D,rx:number,ry:number,rz:number,count:number){
    if(low)return;let seed=151;const rand=()=>(seed=(Math.imul(1664525,seed)+1013904223)|0,(seed>>>0)/4294967296);
    const p:number[]=[],cs:number[]=[];for(let i=0;i<count;i++){
      const y=rand()*2-1,a=rand()*pi*2,k=Math.sqrt(1-y*y),x=k*Math.cos(a),z=k*Math.sin(a);if(z>.53&&y<.30)continue;
      const base=new T.Vector3(rx*x,ry*y,rz*z),n=new T.Vector3(x/rx,y/ry,z/rz).normalize(),side=new T.Vector3(z,0,-x).normalize().multiplyScalar(.0009+rand()*.0013),tip=base.clone().addScaledVector(n,.003+rand()*.006);tip.y-=.008+rand()*.006;tip.z-=.003;const shade=.71+rand()*.26;
      for(const v of [base.clone().sub(side),base.clone().add(side),tip])p.push(v.x,v.y,v.z);for(const brightness of [.77,.80,1.12])cs.push(.52*shade*brightness,.25*shade*brightness,.14*shade*brightness);
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("color",new T.Float32BufferAttribute(cs,3));g.computeVertexNormals();const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));m.userData.unbaked=true;parent.add(m);
  }
  coat(head,.288,.259,.247,3700);coat(body,.194,.266,.17,2100);
  const torso=ball(body, fur, 0, 0, 0, 0.194, 0.266, 0.17);
  const tummy=ball(body, cream, 0, -0.015, 0.079, 0.151, 0.21, 0.119);
  ball(body, red, 0, 0.166, 0, 0.211, 0.075, 0.203);
  ball(body, red, -0.12, 0.15, -0.157, 0.078);
  const scarf = box(body, red, -0.17, 0.1, -0.267, 0.12, 0.052, 0.27);
  const headShell=ball(head, fur, 0, 0, 0, 0.288, 0.259, 0.247);
  const muzzle=ball(head, cream, 0, -0.086, 0.139, 0.257, 0.14, 0.169);
  const nose=ball(head, dark, 0, -0.032, 0.325, 0.065, 0.047, 0.048);
  ball(head, 0xffffff, -0.019, -0.016, 0.367, 0.012);
  pipe(
    head,
    dark,
    0.008,
    [-0.072, -0.112, 0.293],
    [0, -0.14, 0.297],
    [0.078, -0.101, 0.293],
  );
  for (let i = 0; i < 3; i++)
    ball(
      head,
      fur,
      (i - 1) * 0.046,
      0.24,
      0.015,
      0.042,
      0.073,
      0.05,
    ).rotation.z = -0.35 + i * 0.35;
  // Hand-sewn courier bag, brass clasp and embroidered collar.
  const satchelRig=group(body);
  const satchel=box(satchelRig,0x775044,.15,.025,-.145,.185,.14,.085,.024);satchel.rotation.z=-.14;
  box(satchelRig,0xc19865,.151,.066,-.193,.18,.061,.019,.012).rotation.z=-.14;
  ball(satchelRig,0xe4bd70,.155,.049,-.204,.021,.018,.008);
  pipe(body,0x855a44,.014,[-.15,.153,.094],[-.04,.09,.18],[.12,-.015,.141],[.18,-.025,-.10]);
  for(let n=0;n<6;n++)ball(body,0xffce8d,-.13+n*.048,.164,.178- Math.abs(n-2.5)*.013,.009,.009,.006);
  const cap=group(head,0,.225,-.026);cap.rotation.z=-.12;
  ball(cap,0x287771,0,.028,0,.19,.091,.154);ball(cap,0x205e61,0,.002,.087,.202,.025,.131);
  ball(cap,0xeec16d,.017,.037,.148,.026,.027,.009);
  if(!low){for(let i=0;i<8;i++){const a=-1.18+i*.33;ball(cap,0x718f71,Math.sin(a)*.173,.051,Math.cos(a)*.131,.005,.004,.008)}for(let n=0;n<8;n++)ball(satchelRig,0xd4b997,.079+.019*n,.053,-.202,.004,.004,.003)}
  const tail = group(body, 0, -0.115, -0.1);
  const tailTube=pipe(
    tail,
    0xec8872,
    0.021,
    [0, 0, 0],
    [0.07, -0.07, -0.26],
    [0.26, -0.19, -0.49],
    [0.43, -0.1, -0.54],
    [0.46, -0.025, -0.49],
  );
  const tailTip=ball(tail, 0xec8872, 0.46, -0.025, -0.49, 0.021);
  // For the alternatives a pliant tail responds to ground contact without
  // propping up the body. Store the undeformed meshes so V4 is exactly retained.
  const customTail=createAnimalTail(species,low);if(customTail){tailTube.geometry.dispose();tailTube.geometry=customTail.geometry;tailTube.material=customTail.material;tailTip.position.copy(customTail.tipPosition);tailTip.scale.copy(customTail.tipScale);tailTip.material=customTail.tipMaterial}
  const tailBase=Float32Array.from(tailTube.geometry.getAttribute("position").array);
  const tailTipBase=tailTip.position.clone();tailTube.userData.unbaked=tailTip.userData.unbaked=true;
  let tailBent=false;
  const tailCenters=customTail?.curve??new T.CatmullRomCurve3([[0,0,0],[.07,-.07,-.26],[.26,-.19,-.49],[.43,-.1,-.54],[.46,-.025,-.49]].map(v=>new T.Vector3(...v)));
  const tailRings=Array.from({length:17},(_,i)=>tailCenters.getPointAt(i/16));
  function restoreTail(){if(!tailBent)return;const pos=tailTube.geometry.getAttribute("position");(pos.array as Float32Array).set(tailBase);pos.needsUpdate=true;tailTube.geometry.computeVertexNormals();tailTip.position.copy(tailTipBase);tailBent=false}
  function bendTail(plane:NonNullable<ReturnType<Game["groundAt"]>>){
    const n=new T.Vector3(plane.normal.x,plane.normal.y,plane.normal.z).normalize(),base=new T.Vector3(plane.point.x,plane.point.y,plane.point.z),worldInv=tail.matrixWorld.clone().invert();
    const localN=n.clone().applyMatrix4(worldInv).sub(new T.Vector3().applyMatrix4(worldInv));
    // Since the tail is thin, keep each sampled tube center a radius above
    // ground. Soft maximum yields a bend with continuous velocity/contact.
    const lay=smooth(.65,.98,tumble?.t||0);
    const lifts=tailRings.map((center,i)=>{const w=center.clone().applyMatrix4(tail.matrixWorld);const d=customTail?animalTailRingLift(tailBase,i,tail.matrixWorld,base,n,customTail.ringStride):.031-w.sub(base).dot(n),sm=.012;
      const up=(d+Math.sqrt(d*d+sm*sm))*.5,down=Math.min(0,d)*lay*smooth(0,8,i);
      return up+down;});
    const pos=tailTube.geometry.getAttribute("position");
    for(let i=0;i<pos.count;i++){const dx=lifts[Math.min(16,Math.floor(i/(customTail?.ringStride??9)))];pos.setXYZ(i,tailBase[i*3]+localN.x*dx,tailBase[i*3+1]+localN.y*dx,tailBase[i*3+2]+localN.z*dx)}
    tailTip.position.copy(tailTipBase).addScaledVector(localN,lifts[16]);
    pos.needsUpdate=true;tailTube.geometry.computeVertexNormals();tailTube.geometry.computeBoundingSphere();tail.updateWorldMatrix(true,true);tailBent=true;
  }
  function tailMin(plane:NonNullable<ReturnType<Game["groundAt"]>>,reverse=false){
    if(!tailBent)return actualTail.min(plane);
    let v=Infinity;const p=plane.point,n=plane.normal,m=new T.Vector3();
    for(const mesh of [tailTube,tailTip]){const a=mesh.geometry.getAttribute("position");for(let i=0;i<a.count;i++){m.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);v=Math.min(v,((m.x-p.x)*n.x+(m.y-p.y)*n.y+(m.z-p.z)*n.z)*(reverse?-1:1))}}
    return v;
  }
  const paws: T.Group[] = [];
  let motion=gait({charge:-1,jump:false,events:[],tick:0} as unknown as Game),rolling=0;
  const diagnostic=import.meta.env.MODE!=="production";
  let walk:Locomotion,footSamples:ReturnType<typeof stepFoot>[]=[];
  let tumble:ReturnType<typeof fallMotion>|null=null;
  let failSeed:Game["failure"]=null;
  const legLengths:number[][]=[];
  const grounding:Array<(plane:NonNullable<ReturnType<Game["groundAt"]>>)=>void>=[];
  const animalEyes:T.Group[]=[];
  const limbs = [-1, 1].map((s) => {
    const ear = group(head, s * 0.229, 0.173, -0.046);
    const newEar=buildAnimalEar(ear,species,s,low); if(!newEar){ball(ear, fur, 0, 0, 0, 0.166, 0.174, 0.073);ball(ear, pink, 0, 0, 0.034, 0.135, 0.141, 0.05)}
    const eye = group(head, s * 0.112, 0.038, 0.224);animalEyes.push(eye);
    ball(eye, 0x765036, 0, 0, 0, 0.044, 0.061, 0.026);ball(eye,0x251e1a,0,.003,.016,.031,.046,.016);if(!low){ball(eye,0xdeb78a,.015,-.021,.028,.006,.005,.003);if(!newEar)pipe(ear,0xd18c85,.004,[-.063,-.042,.076],[.004,.052,.082],[.075,.057,.071])}
    ball(eye, 0xffffff, -0.009, 0.02, 0.023, 0.013);
    pipe(
      head,
      dark,
      0.01,
      [s * 0.073, 0.123, 0.205],
      [s * 0.111, 0.145, 0.179],
      [s * 0.148, 0.131, 0.162],
    );
    if(!low){for(const [x,y] of [[.138,-.085],[.164,-.101],[.122,-.108]])ball(head,0x93654a,s*x,y,.29,.004,.004,.003)}
    ball(head, pink, s * 0.186, -0.077, 0.255, 0.041, 0.021, 0.012);
    for (let i = 0; i < 2; i++)
      pipe(
        head,
        0x623031,
        0.004,
        [s * 0.176, -0.096, 0.24],
        [s * 0.25, -0.09 - i * 0.028, 0.239],
        [s * 0.33, -0.07 - i * 0.067, 0.23],
      );
    const hand=group(mouse),foot=group(mouse);paws.push(hand,foot);const limbIndex=paws.length/2-1;
    ball(hand,cream,0,0,0,GEO.handR,.048,.063);
    ball(foot,pink,0,0,0,.056,GEO.sole,.080);
    // The outer pads give each paw a readable direction when curled around the rim.
    if(!low){for(let i=-1;i<=1;i++){
      ball(hand,0xe4b28f,-s*.014,i*.014,.047-Math.abs(i)*.004,.020,.013,.023);
      ball(foot,0xe6af9d,i*.020,-.005,.062-Math.abs(i)*.008,.015,.016,.027);
    }}
    const [arm,fore,leg,shin]=[.052,.045,.073,.050].map(r=>ball(mouse,fur,0,0,0,r));
    const shoulder=new T.Vector3(),hip=new T.Vector3(),elbow=new T.Vector3(),knee=new T.Vector3();
    const ikSpan=new T.Vector3(),ikEnd=new T.Vector3(),ikJoint=new T.Vector3(),ikPole=new T.Vector3(),soleNormal=new T.Vector3(),soleQ=new T.Quaternion(),gripQ=new T.Quaternion(),unitY=new T.Vector3(0,1,0),unitX=new T.Vector3(1,0,0);
    function unfold(a:T.Vector3,b:T.Vector3,mid:T.Vector3,pole:T.Vector3,bend:number){
      const span=ikSpan.subVectors(b,a),d=span.length();if(d<.0001)return;span.multiplyScalar(1/d);
      pole.addScaledVector(span,-pole.dot(span)).normalize();mid.lerpVectors(a,b,.52).addScaledVector(pole,Math.min(.105,bend+d*.1));
    }
    function anatomical(a:T.Vector3,b:T.Vector3,mid:T.Vector3,pole:T.Vector3,l1:number,l2:number,weight:number){
      if(weight<=0)return;
      const end=ikEnd.copy(b),span=ikSpan.subVectors(b,a),dist=span.length();if(dist<.00001)return;span.multiplyScalar(1/dist);
      const d=Math.max(Math.abs(l1-l2)+.015,Math.min(l1+l2-.006,dist));
      end.copy(a).addScaledVector(span,d);const u=(l1*l1-l2*l2+d*d)/(2*d),v=Math.sqrt(Math.max(0,l1*l1-u*u));
      pole.addScaledVector(span,-pole.dot(span)).normalize();const joint=ikJoint.copy(a).addScaledVector(span,u).addScaledVector(pole,v);
      mid.lerp(joint,weight);b.lerp(end,weight);
    }
    grounding.push(plane=>{
      if(!tumble)return;
      const candidate=tumble.candidate;
      if(candidate&&failSeed?.rest){
        if(candidate.t<.22)return;
        // Hold the planted palm at a seed-defined patch on the real deck, not
        // at a point that moves with the root. The other limbs remain free.
        const sg=tumble.sign,u=candidate.t,rolled=candidate.style==="roll",near=s===sg;
        const w=near?(rolled?smooth(.26,.39,u)*(1-smooth(.43,.51,u)):smooth(.24,.43,u)*(1-smooth(.60,.84,u))):rolled?.62*smooth(.79,.96,u):0;
        const footW=near?(rolled?.20*smooth(.36,.47,u)*(1-smooth(.48,.63,u)):smooth(.40,.64,u)*(1-smooth(.61,.89,u))):rolled?.55*smooth(.80,.97,u):0;
        const q=mouse.getWorldQuaternion(new T.Quaternion()).invert(),n=new T.Vector3(plane.normal.x,plane.normal.y,plane.normal.z).applyQuaternion(q).normalize();
        const anchor=(p:T.Group,probe:ReturnType<typeof supportProbe>,weight:number,ax:number,az:number,limit:number)=>{
          if(weight<=0)return;
          const v=new T.Vector3(sg*ax,0,az).applyAxisAngle(new T.Vector3(0,1,0),failSeed!.yaw+failSeed!.turn*.36/6.8);
          v.add(new T.Vector3(failSeed!.rest!.point.x,failSeed!.rest!.point.y,failSeed!.rest!.point.z));
          const wpos=p.getWorldPosition(new T.Vector3());
          // Slide little during the brace; projection to the physical ground
          // and IK together preserve reach instead of lengthening arm bones.
          const delta=v.sub(wpos),worldN=new T.Vector3(plane.normal.x,plane.normal.y,plane.normal.z);
          delta.addScaledVector(worldN,-delta.dot(worldN)).applyQuaternion(q);
          if(delta.length()>limit)delta.setLength(limit);
          const gap=probe.min(plane);p.position.addScaledVector(delta,weight*(rolled&&!near?0:.65)).addScaledVector(n,-Math.max(-.12,Math.min(.32,gap))*weight);
        };
        anchor(hand,actualPaws[limbIndex*2],w,rolled?1.44:1.59,rolled?-.02:-.07,.23);
        anchor(foot,actualPaws[limbIndex*2+1],footW,1.17,-.27,.16);
        const inward=rolled&&!near?smooth(.70,.96,u):0,spreadOut=rolled?0:smooth(.63,.96,u);
        // Wrists and soles settle on the deck after opening, rather than
        // hovering beside the torso. Correct toward the actual terrain normal
        // before the fixed-length anatomical reach solve.
        if(spreadOut){
          const hGap=actualPaws[limbIndex*2].min(plane),fGap=actualPaws[limbIndex*2+1].min(plane);
          hand.position.addScaledVector(n,-Math.max(-.08,Math.min(.18,hGap))*spreadOut);
          foot.position.addScaledVector(n,-Math.max(-.08,Math.min(.15,fGap))*spreadOut);
        }
        // Once the fall is absorbed, both arms open and rest on the back-facing
        // plane. Blend elbow/knee poles so no sudden locked-out cross shape.
        anatomical(shoulder,hand.position,elbow,new T.Vector3(s*(.61-1.02*inward-.50*spreadOut),-.38-.26*spreadOut,-.62+.40*spreadOut),.151,.149,1);
        anatomical(hip,foot.position,knee,new T.Vector3(s*(.27-.62*inward+.26*spreadOut),-.11-.16*spreadOut,1-.68*spreadOut),.163,.145,1);
        link(leg,hip,knee);link(shin,knee,foot.position);link(arm,shoulder,elbow);link(fore,elbow,hand.position);
        if(diagnostic)legLengths[limbIndex]=[hip.distanceTo(knee),knee.distanceTo(foot.position),shoulder.distanceTo(elbow),elbow.distanceTo(hand.position)];
        return;
      }
      if(s!==tumble.sign||tumble.t<.16)return;
      const inv=mouse.getWorldQuaternion(new T.Quaternion()).invert(),n=new T.Vector3(plane.normal.x,plane.normal.y,plane.normal.z).applyQuaternion(inv).normalize();
      const w=smooth(.16,.60,tumble.t),f=smooth(.35,.88,tumble.t);
      const palmGap=actualPaws[limbIndex*2].min(plane),soleGap=actualPaws[limbIndex*2+1].min(plane);
      if(palmGap>0)hand.position.addScaledVector(n,-Math.min(.28,palmGap)*w);
      if(soleGap>0)foot.position.addScaledVector(n,-Math.min(.19,soleGap)*f);
      anatomical(shoulder,hand.position,elbow,new T.Vector3(s*.6,-.42,-.45),.151,.149,w);
      anatomical(hip,foot.position,knee,new T.Vector3(s*.2,-.05,1),.163,.145,f);
      link(leg,hip,knee);link(shin,knee,foot.position);link(arm,shoulder,elbow);link(fore,elbow,hand.position);
      if(diagnostic)legLengths[limbIndex]=[hip.distanceTo(knee),knee.distanceTo(foot.position),shoulder.distanceTo(elbow),elbow.distanceTo(hand.position)];
    });
    return (time:number,phase:number,run:number,hug:number,grip:number,worry:number,win:boolean)=>{
      const stride=stepFoot(walk,s),step=stride.phase*2*pi,swing=Math.sin(step)*run,co=motion.load,re=motion.release;
      if(diagnostic)footSamples.push(stride);
      const d=tumble?.detach||0,near=tumble?.sign===s,soft=tumble?.rest||0;
      ear.position.x=s*(.229-(near?.073:.025)*d);ear.position.y=.173+.026*d;
      ear.scale.set(1-(near?.16:.03)*d,1-.10*d,1-(near?.20:0)*d);
      ear.rotation.z=s*(.20+.10*Math.cos(step*2)*run+.30*hug+.065*co+.18*worry+(near?.86:.24)*d);
      ear.rotation.x=-.14*hug+.055*re-.36*d+(near?-.17:0)*soft;
      if(!tumble){ear.rotation.x+=.063*walk.amount*Math.sin(step-.54)-.12*walk.run-.14*walk.skid;ear.rotation.y=-s*.12*walk.turn;ear.rotation.z+=.12*walk.turn*s-.10*walk.slip;}else ear.rotation.y=0;
      const blink=smooth(.985,.999,Math.sin(time*2.25+.31*Math.sin(time*.51)+s*.027));eye.scale.y=(1-.10*co+.13*worry)*(1-.91*blink)*(1-.44*(tumble?.settle||0));
      const ch=tumble?.candidate;
      if(ch){
        const onOther=ch.style==="roll"?smooth(1.12,2.05,ch.roll):0;
        const touching=near?1-onOther:onOther;
        const fold=ch.ear*(.42+.58*touching);
        ear.rotation.z+=s*(.50*fold-.16*ch.tail);ear.rotation.x+=-.36*fold+.20*ch.tail;
        ear.position.y-=.075*fold;ear.position.x-=s*.045*fold;
        ear.scale.y*=1-.22*fold;
        // Eye flinch follows impact, then one cautious eye opens; no permanent panic face.
        eye.scale.y=Math.max(.06,(1+.18*ch.spread)*(1-.91*ch.squish)*(1-.56*ch.tuck)+(.11*(1-touching)*ch.ground));
      }
      poseAnimalEar(ear,species,s,{detach:d,settle:tumble?.settle||0,hug,run});
      const ft=footContact(s,co,rolling,re),pt=handContact(s,co,rolling,re);
      const armMotion=armDrive(walk,s,stride),move=1-grip,regular=1-hug;
      // The contact normal is in the mouse's local frame even during the
      // brake half-turn. Both soles match the rind, not a floating plane.
      foot.position.set(stride.x*move+ft.x*grip,stride.y*move+ft.y*grip,stride.z*move+ft.z*grip);
      const normalQ=soleQ.setFromUnitVectors(unitY,soleNormal.set(stride.nx,stride.ny,stride.nz));
      foot.quaternion.copy(normalQ).slerp(gripQ.setFromAxisAngle(unitX,ft.a),grip);
      if(stride.swing>0&&!grip)foot.rotateX(-.15*stride.swing*walk.amount*Math.cos(walk.face));
      hand.position.set((armMotion.x+s*.067*worry)*move+pt.x*grip,
        (win?.70:armMotion.y+.12*worry)*move+pt.y*grip,
        armMotion.z*move+pt.z*grip);
      hand.rotation.set(pt.a*grip+.23*armMotion.pendulum*regular,.09*s*armMotion.pendulum*regular,s*(.12+.16*Math.abs(walk.turn)+.24*walk.skid)*move);
      // Fail-only poses are relative to the articulated torso, not the standing wheel coordinates.
      // Near forepaw reaches down to brace; other arm protects the chest; hips/knees tuck asymmetrically.
      if(ch&&tumble){
        const sg=tumble.sign,u=ch.t,roll=ch.style==="roll",f=smooth(.02,.26,u),spread=ch.spread,cur=ch.tuck,b=ch.brace,
          onOther=roll?smooth(1.12,2.05,ch.roll):0,groundedSide=near?1-onOther:onOther;
        // Each limb has its own silhouette: the near forepaw reaches, the
        // far forepaw shields the nose, the back legs trail then tuck in turn.
        const armReach=near?(roll?.12*b+.10*spread:.17*b+.06*spread):.07*spread;
        const handTarget=new T.Vector3(s*((near?.19:.17)+armReach-.07*cur*(near?0:1)),
          near?-.035+.08*spread+.085*cur:.13+.12*spread-.11*cur,
          near?.12+.10*b+.06*spread+.035*cur:.19+.095*spread+.035*cur).applyMatrix4(body.matrix);
        if(roll&&u>.46){
          const cover=smooth(.46,.64,u)*(1-.30*smooth(.77,1,u));
          const tucked=new T.Vector3(s*(.075+.071*groundedSide),.115-.135*groundedSide,.15+.025*cur).applyMatrix4(body.matrix);
          handTarget.lerp(tucked,cover);
        }
        const trailing=spread*(near?.40:.94);
        const footTarget=new T.Vector3(s*((near?.12:.095)+.055*spread+.06*groundedSide*b-.035*Number(roll)*smooth(.70,.94,u)*groundedSide),
          -.25-.035*trailing+.105*cur,-.07-.125*trailing+.24*cur+(near?-.035:.025)).applyMatrix4(body.matrix);
        const spreadOut=roll?0:smooth(.61,.96,u);
        if(spreadOut){
          // X-shaped relaxed supine posture: matching left/right wrists
          // with bent elbows, open palms, feet separated and knees soft.
          const openHand=new T.Vector3(s*.372,.061,-.124).applyMatrix4(body.matrix);
          const openFoot=new T.Vector3(s*.205,-.335,-.118).applyMatrix4(body.matrix);
          handTarget.lerp(openHand,spreadOut);footTarget.lerp(openFoot,spreadOut);
        }
        hand.position.lerp(handTarget,f);
        foot.position.lerp(footTarget,smooth(.045+(near?0:.05),.33+(near?0:.035),u));
        hand.rotation.x=hand.rotation.x*(1-f)+f*(-.28-.53*b+(near?0:.72)*cur);
        hand.rotation.z=s*f*(.18+.34*spread-.19*cur);hand.rotation.y=s*.13*cur*f;
        foot.rotation.x=foot.rotation.x*(1-f)+f*(-.35-.45*cur+.22*spread);
        foot.rotation.z=s*(.14+.21*spread)*f;foot.rotation.y=-s*.18*cur*f;
        if(spreadOut){hand.rotation.x*=1-spreadOut;hand.rotation.z=hand.rotation.z*(1-spreadOut)+s*.12*spreadOut;hand.rotation.y+=s*.18*spreadOut;foot.rotation.x=foot.rotation.x*(1-spreadOut)-.16*spreadOut;foot.rotation.z=foot.rotation.z*(1-spreadOut)+s*.24*spreadOut;}
      }else if(tumble){
        hand.rotation.y=foot.rotation.y=0;
        const f=smooth(.06,.58,tumble.t),brace=tumble.brace,cur=tumble.curl,sg=tumble.sign;
        const handTarget=new T.Vector3(s*(near?.22+.115*brace:.10),near?-.055+.09*brace:.105,.18+.08*brace+(near?0:.045)).applyMatrix4(body.matrix);
        const footTarget=new T.Vector3(s*(near?.135:.095),near?-.22+.065*cur:-.16-.025*cur,near?.115+.045*cur:.20+.035*cur).applyMatrix4(body.matrix);
        hand.position.lerp(handTarget,f);foot.position.lerp(footTarget,f);
        foot.rotation.x=(1-f)*foot.rotation.x+f*(-.72+(near?.15:0));foot.rotation.z=s*.12*f;
        hand.rotation.x=(1-f)*hand.rotation.x+f*(near?-.30:.60);hand.rotation.z=s*.30*f;
      }else if(grip>.99){foot.rotation.z=0;hand.rotation.y=foot.rotation.y=0}
      // Body transform is part of IK, preserving true shoulder and hip anchors during the curl.
      hip.set(s*.103,-.124,-.028).applyMatrix4(body.matrix);
      shoulder.set(s*.151,.119,.047).applyMatrix4(body.matrix);
      unfold(hip,foot.position,knee,ikPole.set(s*.63,.22,-1),.021+.030*grip);
      unfold(shoulder,hand.position,elbow,ikPole.set(s,.34,-.52),.027+.028*grip);
      if(!tumble&&hug<.001&&!win){
        // A normal stride has fixed-length thigh/shin and upper/lower arm.
        // Reach is verified against the model; planted feet remain on the
        // tread rather than being shortened or dragged with the hip.
        anatomical(hip,foot.position,knee,ikPole.set(s*.32,.12,1),.163,.145,1);
        anatomical(shoulder,hand.position,elbow,ikPole.set(s*.82,-.25,-.65),.151,.149,1);
      }
      if(tumble){const weight=ch?smooth(.035,.23,ch.t):smooth(.08,.65,tumble.t);
        anatomical(hip,foot.position,knee,new T.Vector3(s*.20,-.05,1),.163,.145,weight);
        anatomical(shoulder,hand.position,elbow,new T.Vector3(s*.68,-.46,-.30),.151,.149,weight);}
      if(diagnostic)legLengths.push([hip.distanceTo(knee),knee.distanceTo(foot.position),shoulder.distanceTo(elbow),elbow.distanceTo(hand.position)]);
      link(leg,hip,knee);link(shin,knee,foot.position);link(arm,shoulder,elbow);link(fore,elbow,hand.position);
    };
  });
  // Bake rigid details together in their moving parent's coordinates. Eyes, limbs and scarf stay independently animated.
  function bake(parent:T.Object3D,except:T.Object3D[]=[]){
    const by=new Map<string,T.Mesh[]>();for(const m of parent.children){if(!(m instanceof T.Mesh)||Array.isArray(m.material)||m.userData.unbaked||except.includes(m)||!m.geometry.hasAttribute("uv"))continue;const k=low?"plain":m.userData.finish||"ivory";if(!by.has(k))by.set(k,[]);by.get(k)!.push(m)}
    for(const [k,nodes] of by){if(nodes.length<2)continue;const gs:T.BufferGeometry[]=[];for(const m of nodes){m.updateMatrix();const src=m.geometry,geo=indexedExact(src);geo.applyMatrix4(m.matrix);const count=geo.getAttribute("position").count,color=(m.material as T.MeshStandardMaterial).color;const colors=new Float32Array(count*3);for(let i=0;i<count;i++)color.toArray(colors,i*3);geo.setAttribute("color",new T.BufferAttribute(colors,3));gs.push(geo)}const merged=mergeGeometries(gs);if(merged){const out=new T.Mesh(merged,low?new T.MeshLambertMaterial({vertexColors:true}):surface(k as Finish,0xffffff,false,true));out.castShadow=out.receiveShadow=true;parent.remove(...nodes);parent.add(out)}gs.forEach(g=>g.dispose());}
  }
  applyAnimalModel(species,low,{mouse,body,head,cap,torso,tummy,headShell,muzzle,nose,eyes:animalEyes});
  for(const item of head.children.slice())if(item instanceof T.Group)bake(item);bake(head);bake(body,[scarf]);bake(satchelRig);bake(wheel);paws.forEach(p=>bake(p));
  // Convex support samples come from the actual model vertices, cached before play.
  const classicWheel=supportProbe(wheel),actualTail=supportProbe(tail),actualPaws=paws.map(p=>supportProbe(p));
  const visible=(m:T.Object3D,until:T.Object3D)=>{for(let n:T.Object3D|null=m;n&&n!==until;n=n.parent)if(!n.visible)return false;return true};
  const beneath=(m:T.Object3D,parent:T.Object3D)=>{for(let n:T.Object3D|null=m;n;n=n.parent)if(n===parent)return true;return false};
  const torsoPart=(m:T.Mesh)=>m.parent===body||!!m.parent?.userData.wardrobeId&&m.parent?.parent===body;
  let actualWheel=classicWheel,actualMouse=supportProbe(mouse),actualCore=supportProbe(mouse,m=>!beneath(m,tail)),actualHead=supportProbe(head),actualTorso=supportProbe(body,m=>torsoPart(m)),actualTorsoCore=supportProbe(body,m=>torsoPart(m)&&m!==scarf),actualBag=supportProbe(satchelRig);
  function refreshProbes(){actualMouse=supportProbe(mouse,m=>visible(m,mouse));actualCore=supportProbe(mouse,m=>visible(m,mouse)&&!beneath(m,tail));actualHead=supportProbe(head,m=>visible(m,head));actualTorso=supportProbe(body,m=>visible(m,body)&&torsoPart(m));actualTorsoCore=supportProbe(body,m=>visible(m,body)&&torsoPart(m)&&m!==scarf);actualBag=supportProbe(satchelRig,m=>visible(m,satchelRig))}
  const xAxis=new T.Vector3(1,0,0),yAxis=new T.Vector3(0,1,0),zAxis=new T.Vector3(0,0,1);
  const mousePoint=new T.Vector3(),fallChest=new T.Vector3();
  const yawInv=new T.Quaternion(),flatQ=new T.Quaternion(),fromQ=new T.Quaternion(),slopeQ=new T.Quaternion(),normal=new T.Vector3(),axis=new T.Vector3();

  const cosmetics=createCosmeticRig({body,cap,bag:satchelRig,wheel,scarf});
  const wardrobe=createWardrobeRig({body,cap,bag:satchelRig,scarf},low,species),foods=createFoodRig(wheel,low);let selection=defaultCosmetics();selection.species=species;
  function applyCosmetics(next:CosmeticSelection){if(Object.keys(selection).every(k=>selection[k as keyof CosmeticSelection]===next[k as keyof CosmeticSelection]))return;
   cosmetics.apply(next);if(wardrobe.apply(next))refreshProbes();foods.apply(foodIds.includes(next.food as FoodId)?next.food as FoodId:"classic");actualWheel=foods.support()??classicWheel;selection={...next,species,food:foods.selected};
  }
  const animate=(g: Game, t: number, ready: boolean, alpha=1, sampled?:{motion:ReturnType<typeof gait>;fall:ReturnType<typeof fallMotion>|null;ground?:ReturnType<Game["groundAt"]>}) => {
    failSeed=g.failure;
    tumble=sampled?sampled.fall:g.failure?fallMotion(g.failure,Math.min(fallDuration(g.failure),g.age+(g.mode==="FAILING"?alpha:0))):null;
    const ch=tumble?.candidate;restoreTail();
    const activeProbe=ch?actualCore:actualMouse;
    motion=sampled?.motion??gait(g);walk=locomotion(g,alpha);footSamples=[];rolling=tumble?tumble.spin:walk.roll;
    if(tumble&&g.failure){const k=1-tumble.detach;const initial=g.failure.pose;motion={...initial,squash:initial.squash*k,grip:initial.grip*k,load:initial.load*k,release:initial.release*k,impact:Math.max(initial.impact*k,tumble.impact*.65)};}
    const win=g.mode==="WON",crouch=motion.squash,grip=motion.grip,hug=Math.max(crouch,grip),load=motion.load,ex=motion.release;
    const run=(hug||win?0:walk.amount*(.48+.52*walk.run))*(1-(tumble?.detach||0));
    legLengths.length=0;
    const detach=tumble?.detach||0, worry=smooth(29,43,Math.abs(g.lean));
    root.position.copy(g.previous).lerp(g.pos,alpha);
    if (ready) root.position.y = C.r;
    root.rotation.y = g.previousYaw + Math.atan2(Math.sin(g.yaw-g.previousYaw),Math.cos(g.yaw-g.previousYaw))*alpha;
    const animatedLean=tumble?g.lean:g.lean-(g.lean-g.previousLean)*(1-alpha);
    const angle=-animatedLean*.009;tilt.rotation.z=angle;carrier.rotation.z=angle;carrier.position.set(0,0,0);mouse.position.set(0,C.r,0);
    wheel.rotation.x=rolling;mouse.rotation.y=win?pi:walk.face;
    let wheelPlane=g.support>0&&!g.jump&&Math.abs(g.lean)>.4?(sampled?.ground===undefined?g.groundAt(root.position.x,root.position.z,root.position.y+.20,2):sampled.ground):null;
    let mousePlane:ReturnType<Game["groundAt"]>=null;
    if(tumble&&g.failure){
       root.position.set(tumble.wheelX,tumble.wheelY,tumble.wheelZ);root.rotation.y=tumble.yaw;
       yawInv.copy(root.quaternion).invert();fromQ.setFromAxisAngle(zAxis,-g.failure.lean*.009);
       const land=g.failure.rest;
       if(land&&tumble.stable){
         // The face axis must be parallel to terrain normal. Slerp the actual wheel axis,
         // not an arbitrary 80-degree Euler target; at rest the circular face is exactly coplanar.
         normal.set(land.normal.x,land.normal.y,land.normal.z).applyQuaternion(yawInv).multiplyScalar(-tumble.sign);
         flatQ.setFromUnitVectors(xAxis,normal.normalize());tilt.quaternion.copy(fromQ).slerp(flatQ,Math.min(1,tumble.tiltBlend));
         wheelPlane=g.groundAt(root.position.x,root.position.z,g.failure.y+.42,2.8)??land;
         if(tumble.settle>.85)wheelPlane=land;
       }else{
         tilt.rotation.set(0,0,tumble.angle);wheelPlane=null;
       }
       carrier.rotation.set(0,0,tumble.mouseTilt);carrier.position.set(tumble.mouseX,tumble.mouseY,tumble.mouseZ);mouse.position.set(0,0,0);
       if(land&&tumble.stable){
         normal.set(land.normal.x,land.normal.y,land.normal.z).applyQuaternion(yawInv);
         slopeQ.setFromUnitVectors(yAxis,normal.normalize());const q=new T.Quaternion().setFromAxisAngle(zAxis,tumble.mouseTilt);
         carrier.quaternion.copy(q).premultiply(new T.Quaternion().identity().slerp(slopeQ,tumble.plant));
       }
       mouse.rotation.y=walk.face*(1-detach)+(ch?-tumble.sign*ch.roll:-.42*tumble.sign*detach);
    }
    // Resolve true visible wheel support from baked convex hull; flat face settles within contact tolerance.
    if(wheelPlane&&(!tumble?Math.abs(g.lean)>.4:tumble.stable)){
      wheel.updateWorldMatrix(true,true);
      const gap=actualWheel.min(wheelPlane);
      const lift=tumble?-gap/Math.max(.61,wheelPlane.normal.y):Math.max(0,-gap/Math.max(.61,wheelPlane.normal.y));
      root.position.y+=lift; if(ch)carrier.position.y-=lift*smooth(.02,.30,ch.t);
    }
    // A low, horizontal belly tangent to the wheel, with the rump tucked behind the axle.
    const breath=(.012*(1-hug)+.0025*hug)*Math.sin(t*(4+load*2))*(1-.85*detach);
    body.position.set(0,.374+breath+run*.012*(walk.bounce-.5)-.154*crouch-.011*load+.047*ex-.012*motion.impact-.065*(tumble?.curl||0)+(win?.075*Math.abs(Math.sin(t*6)):0),-.074*crouch-.031*load+.035*ex+.075*(tumble?.curl||0));
    body.rotation.x=1.055*crouch+.27*load-.13*ex+.16*run-.014*g.impact+.54*(tumble?.curl||0)-.22*(tumble?.rest||0);
    body.rotation.z=-animatedLean*.006*(1-detach)+(Math.sin(t*2.0)*.014*load)+(tumble?.sign||0)*(.065*detach+.025*(tumble?.rest||0));
    body.scale.set(1+.034*load+.035*(tumble?.impact||0),1-.026*load+.028*ex-.07*(tumble?.impact||0),1+.018*motion.impact+.025*(tumble?.curl||0));
    if(!tumble||detach<.42){
      const stance=(1-hug)*Number(!win)*(1-smooth(0,.42,detach)),walkWeight=stance*walk.amount;
      body.position.x=stance*(walk.weight+.009*Math.sin(walk.phase*2*pi)*walk.amount);
      body.position.y+=stance*(-.019-.027*walk.run-.036*walk.brake-.032*walk.skid+.023*walk.bounce-.064*walk.recovery);
      body.position.z+=stance*(.020*walk.run-.046*walk.brake-.023*walk.skid+.012*walk.amount*Math.cos(walk.phase*2*pi)+.024*walk.acceleration-.016*walk.recovery);
      body.rotation.x+=stance*(.035+.17*walk.run-.11*walk.brake-.15*walk.skid+.058*walk.acceleration+.09*walk.recovery);
      body.rotation.z+=stance*(walk.bank-.018*walk.steerRate);
      body.rotation.y=stance*(.07*walkWeight*Math.sin(walk.phase*2*pi)+.045*walk.turn);
      body.scale.y+=.018*walkWeight*(walk.bounce-.5);
    }
    if(ch&&tumble){
      const sg=tumble.sign,u=ch.t;
      body.position.y-=.040*ch.squish+.045*ch.tuck;body.position.z+=.025*ch.tuck-.032*ch.spread;
      body.rotation.x+=ch.chest-.12*ch.spread;body.rotation.y=sg*(.19*ch.spread-.17*ch.tuck+.10*ch.tail);
      body.rotation.z+=sg*(.09*ch.spread-.12*ch.squish);
      if(ch.style==="brace"){
        const relax=smooth(.62,.96,u);body.rotation.x=body.rotation.x*(1-relax)+.035*relax;body.rotation.y*=1-relax;body.rotation.z*=1-relax;
        body.position.z-=.022*relax;body.position.y+=.010*relax;
        // The pouch slides slightly to the side; the back can settle instead
        // of balancing on a rigid bag corner.
        satchelRig.position.z=.048*relax;
      }else satchelRig.position.z=0;
      body.scale.set(1+.06*ch.squish,1-.16*ch.squish+.03*ch.spread,1+.07*ch.squish);
      // Hips release first; head and satchel drag then catch up.
      satchelRig.rotation.x=.25*ch.tail-.16*ch.squish;
    }else{if(tumble)body.rotation.y=0;satchelRig.rotation.x=0;satchelRig.position.z=0;}
    satchelRig.position.x=tumble?.sign===1?-.055*detach:0;satchelRig.rotation.y=(tumble?.sign||0)*-.15*detach+(ch?.tail||0)*.12;
    body.updateMatrix();head.position.set(-(tumble?.sign||0)*.012*detach,.39-.047*(tumble?.curl||0),.045+.055*(tumble?.curl||0));head.rotation.x=-.14-.71*crouch-.055*load+.065*ex-.31*(tumble?.reach||0)+.17*(tumble?.rest||0);
    head.rotation.y=ready?.23+Math.sin(t)*.14:Math.sin(t*1.7)*.044*(1-detach)+.16*load-(tumble?.sign||0)*.36*detach;
    head.rotation.z=-.078*load+.19*(tumble?.sign||0)*detach;
    if(ch&&tumble){
      const sg=tumble.sign,side=sg*(ch.style==="roll"?1-2*smooth(1.12,2.05,ch.roll):1);
      head.position.x-=side*(.033*ch.ground+(ch.style==="roll"?.165*smooth(.59,.85,ch.t):0));head.position.y-=.038*ch.tuck+.031*ch.squish;
      head.rotation.x+=ch.head+.21*ch.tuck;
      head.rotation.y+=sg*(.23*ch.spread-.12*ch.tail);
      head.rotation.z+=side*(.15*ch.ear-.12*ch.squish);
      if(ch.style==="brace"){
        const relax=smooth(.60,.96,ch.t);
        // Large head curls slightly forward toward the sky as shoulders relax,
        // keeping the neck attached and preventing the head from propping the torso up.
        head.position.z-=.040*relax;head.position.x*=1-relax;
        head.rotation.x=head.rotation.x*(1-relax)+.12*relax;head.rotation.y*=1-relax;head.rotation.z*=1-relax;
      }
    }
    if(!tumble){
      const free=(1-hug)*Number(!win);
      head.rotation.x-=free*(.12*walk.run+.055*walk.bounce-.12*walk.brake+.035*walk.acceleration-.065*walk.recovery);
      head.rotation.y+=free*(.15*walk.turn-.115*walk.slip-.025*Math.sin(walk.phase*2*pi)+.049*walk.steerRate);
      head.rotation.z-=free*.74*walk.bank;
      satchelRig.rotation.x=free*(.07*walk.amount*Math.sin(walk.phase*2*pi-.6)+.15*walk.brake);
    }
    // A flexible tail uncoils slightly late on release and settles after impact.
    tail.rotation.x=-.72*crouch-.17*load+.18*Math.sin(Math.min(1,motion.jAge/17)*pi)*Number(g.jump);
    tail.rotation.y=.32*Math.sin(t*3.1-.48)*(1-.95*detach)+.20*load-.12*ex+1.30*(tumble?.sign||0)*smooth(.19,.84,tumble?.t||0);
    tail.rotation.z=.15*Math.sin(t*2.8-.6)*(.4+.6*hug)*(1-.9*detach)+.13*(tumble?.sign||0)*detach;
    if(!tumble){const free=1-hug;tail.rotation.y+=free*(-.43*walk.turn+.31*walk.slip+.12*walk.amount*Math.sin(walk.phase*2*pi-.9)+.12*walk.steerRate);tail.rotation.x+=free*(.14*walk.run-.16*walk.brake-.08*walk.acceleration+.10*walk.recovery);tail.rotation.z+=free*.17*walk.turn;}
    tail.scale.set(1,1,1);
    if(ch){tail.rotation.x+=.40*ch.tail-.15*ch.spread;tail.rotation.y+=tumble!.sign*.53*ch.tail;tail.rotation.z-=.31*ch.tail;}
    if(tumble&&tumble.stable&&g.failure?.rest){
      // The tail's curved plane follows the deck after the fall. This corrects the mirrored case
      // where a fixed local-Y yaw accidentally pointed the curved tail vertically upward.
      const fade=ch?(ch.style==="roll"?smooth(.32,.86,ch.t):smooth(.30,.86,ch.t)):smooth(.27,.91,tumble.t),bn=g.failure.rest.normal,n=new T.Vector3(bn.x,bn.y,bn.z).normalize();
      const bq=body.getWorldQuaternion(new T.Quaternion());
      const toward=new T.Vector3(0,0,-1).applyQuaternion(bq);toward.addScaledVector(n,-toward.dot(n));
      const outward=new T.Vector3(tumble.sign,0,0).applyAxisAngle(yAxis,tumble.yaw);
      toward.addScaledVector(outward,.22);toward.addScaledVector(n,-toward.dot(n));if(toward.lengthSq()<.01)toward.set(0,0,-1).addScaledVector(n,n.z);toward.normalize();
      const forward=customTail?.forward.clone()??new T.Vector3(.54,0,-.84).normalize(),srcSide=new T.Vector3().crossVectors(yAxis,forward).normalize();
      const dstSide=new T.Vector3().crossVectors(n,toward).normalize();
      const src=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(srcSide,yAxis,forward)).invert();
      const worldTail=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(dstSide,n,toward)).multiply(src);
      const target=bq.clone().invert().multiply(worldTail);
      tail.quaternion.slerp(target,fade);tail.scale.y=1-.44*fade;
    }
    scarf.rotation.x=-.61+.09*Math.sin(t*6)*(1-detach)+run*.47-.28*crouch+.15*ex+(ch?.tail||0)*.22;
    const scarfLay=ch?.style==="brace"?smooth(.57,.90,ch.t):0;
    scarf.position.set(-.17-.076*scarfLay,.1-.092*scarfLay,-.267+.139*scarfLay);
    scarf.rotation.x*=1-scarfLay;scarf.rotation.y=.5*Math.PI*scarfLay;scarf.rotation.z=-.16*scarfLay;
    limbs.forEach((fn) =>
      fn(
        t,
        rolling * 4,
        run,
        hug,
        grip,
        Math.max(worry,smooth(0,24,g.impact),tumble?1-tumble.settle:0),
        win,
      ),
    );
    if(diagnostic||tumble)root.updateMatrixWorld(true);
    // Find the actual ground below the curled torso; no snap to a fictional plane over a gap.
    if(tumble&&tumble.stable&&g.failure){
      const chest=body.getWorldPosition(fallChest);
      mousePlane=g.groundAt(chest.x,chest.z,g.failure.y+.64,2.8);
      if(mousePlane){const gap=activeProbe.min(mousePlane),contact=ch?ch.ground:smooth(.16,.67,tumble.t);
        const correction=(gap<0?-gap:-gap*contact)/Math.max(.61,mousePlane.normal.y);
        carrier.position.y+=correction;root.updateMatrixWorld(true);
        grounding.forEach(fn=>fn(mousePlane!));root.updateMatrixWorld(true);
        const finalGap=activeProbe.min(mousePlane),settleGap=ch&&finalGap>0?finalGap*smooth(.70,.98,ch.t):Math.min(0,finalGap);if(settleGap!==0){carrier.position.y-=settleGap/Math.max(.61,mousePlane.normal.y);root.updateMatrixWorld(true);}
        if(ch)bendTail(mousePlane);
      }
    }
    let wheelAxisError:null|number=null;
    if(wheelPlane&&tumble&&tumble.stable){
      axis.copy(xAxis).transformDirection(tilt.matrixWorld);normal.set(wheelPlane.normal.x,wheelPlane.normal.y,wheelPlane.normal.z).normalize();
      wheelAxisError=Math.acos(Math.max(-1,Math.min(1,Math.abs(axis.dot(normal)))))*180/Math.PI;
    }
    // Signed surface separation, using actual rendered paw centers in the wheel frame.
    const signed=diagnostic?paws.map((p,i)=>{
      const ctr=tilt.worldToLocal(p.getWorldPosition(new T.Vector3())),rad=Math.hypot(ctr.y,ctr.z);
      return i%2===0?Math.max(Math.abs(ctr.x)-GEO.handR-GEO.face,rad-GEO.tread-.022):Math.max(rad-GEO.sole-GEO.tread,Math.abs(ctr.x)-GEO.face);
    }):[];
    const gaps=diagnostic?signed.map(v=>Math.max(0,v)):[];
    const treadContact=import.meta.env.MODE!=="production"?[1,3].map(i=>{
      const ctr=tilt.worldToLocal(paws[i].getWorldPosition(new T.Vector3()));
      return {theta:Math.atan2(ctr.z,ctr.y),radius:Math.hypot(ctr.y,ctr.z),x:ctr.x,hullClearance:actualPaws[i].cylinderClearance(tilt)};
    }):[];
    return {locomotion:walk,footSamples,treadContact,legLengths:diagnostic?legLengths.map(v=>[...v]):[],bank:body.rotation.z,weightX:body.position.x,headBank:head.rotation.z,tailYaw:tail.rotation.y,armSpan:paws[0].position.distanceTo(paws[2].position),crouch,grip,gaps,signed,chest:body.position.y,pitch:body.rotation.x,load,extension:ex,landing:motion.impact,
      paws:diagnostic?paws.map(p=>[p.position.x,p.position.y,p.position.z]):[],hipTravel:body.position.z,
      wheel:[root.position.x,root.position.y,root.position.z],wheelTilt:tumble?tumble.angle:tilt.rotation.z,visualYaw:root.rotation.y,
      mouse:diagnostic||tumble?mouse.getWorldPosition(mousePoint).toArray():[],mouseTilt:carrier.rotation.z,detach,
      choreography:ch??null,bodyWorld:import.meta.env.MODE!=="production"?body.getWorldPosition(new T.Vector3()).toArray():[],headWorld:import.meta.env.MODE!=="production"?head.getWorldPosition(new T.Vector3()).toArray():[],
      pawWorld:import.meta.env.MODE!=="production"?paws.map(p=>p.getWorldPosition(new T.Vector3()).toArray()):[],
      contact:(import.meta.env.MODE!=="production"&&tumble)?{backFaceUp:mousePlane?new T.Vector3(0,0,1).transformDirection(body.matrixWorld).dot(new T.Vector3(mousePlane.normal.x,mousePlane.normal.y,mousePlane.normal.z)):null,
        longAxisGrade:mousePlane?Math.abs(new T.Vector3(0,1,0).transformDirection(body.matrixWorld).dot(new T.Vector3(mousePlane.normal.x,mousePlane.normal.y,mousePlane.normal.z))):null,
        armSpan:paws[0].getWorldPosition(new T.Vector3()).distanceTo(paws[2].getWorldPosition(new T.Vector3())),legSpan:paws[1].getWorldPosition(new T.Vector3()).distanceTo(paws[3].getWorldPosition(new T.Vector3())),
        wheelAxisError,wheelGap:wheelPlane?actualWheel.min(wheelPlane):null,mouseGap:mousePlane?Math.min(activeProbe.min(mousePlane),tailMin(mousePlane)):null,headGap:mousePlane?actualHead.min(mousePlane):null,torsoGap:mousePlane?(ch?.style==="brace"?actualTorsoCore:actualTorso).min(mousePlane):null,bagGap:mousePlane?actualBag.min(mousePlane):null,tailGap:mousePlane?tailMin(mousePlane):null,tailTop:mousePlane?(tailBent?-tailMin(mousePlane,true):-actualTail.min({...mousePlane,normal:{x:-mousePlane.normal.x,y:-mousePlane.normal.y,z:-mousePlane.normal.z}})):null,pawGaps:mousePlane?actualPaws.map(p=>p.min(mousePlane!)):[],meshClearance:actualMouse.cylinderClearance(tilt),rimCoverage:g.failure?.rest?.coverage??0,legLengths:diagnostic?legLengths.map(v=>[...v]):[],wheelHullVertices:actualWheel.count,mouseHullVertices:actualMouse.count}:null};
  };
  return Object.assign(animate,{applyCosmetics,cosmeticState:()=>({...selection}),species});
}
