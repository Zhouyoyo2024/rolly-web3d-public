import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {surface,type Finish} from './Surface';

/** Original, articulated visual species. No gameplay, collision, speed or mass modifiers. */
export type SpeciesId='mouse'|'squirrel'|'rabbit'|'hamster';
export const speciesIds:readonly SpeciesId[]=['mouse','squirrel','rabbit','hamster'];
export const isSpeciesId=(v:unknown):v is SpeciesId=>typeof v==='string'&&speciesIds.includes(v as SpeciesId);
type Scale3=readonly [number,number,number];
export interface AnimalProfile {
  id:SpeciesId;name:string;fur:number;cream:number;pink:number;nose:number;earFur:number;earPink:number;tail:number;tailTip:number;
  torso:Scale3;tummy:Scale3;head:Scale3;muzzle:Scale3;snout:Scale3;eyeX:number;eyeY:number;eyeZ:number;eyeWidth:number;earBaseX:number;earBaseY:number;
}
const profiles:Record<SpeciesId,AnimalProfile>={
 mouse:{id:'mouse',name:'奶酪邮差',fur:0xb56e46,cream:0xf2d3ac,pink:0xda9994,nose:0x361c25,earFur:0xb56e46,earPink:0xda9994,tail:0xec8872,tailTip:0xec8872,torso:[.194,.266,.17],tummy:[.151,.21,.119],head:[.288,.259,.247],muzzle:[.257,.14,.169],snout:[.065,.047,.048],eyeX:.112,eyeY:.038,eyeZ:.224,eyeWidth:1,earBaseX:.229,earBaseY:.173},
 squirrel:{id:'squirrel',name:'森林小松鼠',fur:0xb86438,cream:0xf3d7ae,pink:0xdca78f,nose:0x4a2b28,earFur:0xb86b42,earPink:0xdba28f,tail:0x9e4f2e,tailTip:0xd28f4c,torso:[.186,.266,.172],tummy:[.139,.211,.123],head:[.269,.259,.246],muzzle:[.215,.132,.152],snout:[.051,.038,.037],eyeX:.109,eyeY:.047,eyeZ:.231,eyeWidth:1.14,earBaseX:.193,earBaseY:.195},
 rabbit:{id:'rabbit',name:'月白小兔',fur:0x989fae,cream:0xf3eee4,pink:0xdca8ac,nose:0xbe7885,earFur:0xa6adbc,earPink:0xe4b4ba,tail:0xf6eee0,tailTip:0xf8f0e4,torso:[.181,.266,.164],tummy:[.134,.209,.118],head:[.263,.271,.244],muzzle:[.221,.135,.157],snout:[.045,.035,.037],eyeX:.112,eyeY:.050,eyeZ:.230,eyeWidth:1.18,earBaseX:.147,earBaseY:.218},
 hamster:{id:'hamster',name:'团团小仓鼠',fur:0xd3a05f,cream:0xfae5c0,pink:0xe5b29e,nose:0x795047,earFur:0xb88659,earPink:0xddad9b,tail:0xd5a16e,tailTip:0xead1aa,torso:[.211,.249,.181],tummy:[.173,.199,.127],head:[.302,.254,.257],muzzle:[.271,.152,.165],snout:[.047,.037,.037],eyeX:.123,eyeY:.044,eyeZ:.244,eyeWidth:1.09,earBaseX:.203,earBaseY:.178},
};
export function animalProfile(species:SpeciesId){return profiles[species]??profiles.mouse;}
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const color=(v:number)=>new T.Color(v);
function mat(finish:Finish,tint:number,low:boolean,vertexColors=false):T.Material{
 return low?new T.MeshLambertMaterial({color:tint,vertexColors}):surface(finish,tint,false,vertexColors);
}
function make(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material,finish:Finish,unbaked=false){
 const mesh=new T.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;mesh.userData.finish=finish;if(unbaked)mesh.userData.unbaked=true;parent.add(mesh);return mesh;
}
type ColorMaterial=T.Material&{color:T.Color};
const colored=(m:T.Material):m is ColorMaterial=>'color'in m&&m.color instanceof T.Color;
function changeColor(mesh:T.Mesh,tint:number){if(Array.isArray(mesh.material))return;const old=mesh.material;if(!colored(old))return;const m=old.clone() as ColorMaterial;m.color.setHex(tint);mesh.material=m;}

type Part='torso'|'head'|'muzzle'|'nose';
/** Smoothly sculpt connected volume instead of sticking on oversized spherical primitives. */
function deform(x:number,y:number,z:number,id:SpeciesId,part:Part):[number,number,number]{
 let sx=1,sy=1,sz=1,ox=0,oy=0,oz=0;
 const cheek=Math.exp(-(((y+.31)/.54)**2)),front=smooth(-.15,.65,z);
 if(part==='head'){
   if(id==='squirrel'){sx*=.96+.088*cheek-.042*smooth(.3,1,y);sz*=1+.06*cheek*front;oy+=.018*(1-x*x)*front;}
   else if(id==='rabbit'){sx*=.92+.12*cheek;sz*=1+.07*cheek*front;oy+=.012*front;}
   else if(id==='hamster'){sx*=1+.13*cheek*front;sz*=1+.07*cheek*front;oy-=.025*cheek*Math.abs(x);}
 }else if(part==='torso'){
   const lower=1-smooth(-.62,.55,y);if(id==='squirrel'){sx*=.97+.06*lower;sz*=1+.025*lower;}else if(id==='rabbit'){sx*=.94+.07*lower;sz*=1+.027*lower;}else if(id==='hamster'){sx*=1+.055*lower;sz*=1+.045*lower;}
 }else if(part==='muzzle'){
   if(id==='squirrel'){sx*=1-.10*smooth(-.1,.9,z);oz+=.045*front*cheek;}
   if(id==='rabbit'){const cleft=Math.exp(-((x/.24)**2))*smooth(.45,.95,z);z-=.085*cleft;sy*=.99;}
   if(id==='hamster'){sx*=1+.07*cheek;z+=.05*front*(1-Math.exp(-((x/.25)**2)));}
 }else if(part==='nose'){
   if(id==='rabbit'||id==='hamster')sx*=.76+.31*smooth(-.85,.55,y);if(id==='squirrel')sy*=.9;
 }
 return [x*sx+ox,y*sy+oy,z*sz+oz];
}
function sculpt(mesh:T.Mesh,scale:Scale3,id:SpeciesId,part:Part){
 const geometry=mesh.geometry.clone();const p=geometry.getAttribute('position');
 for(let i=0;i<p.count;i++)p.setXYZ(i,...deform(p.getX(i),p.getY(i),p.getZ(i),id,part));
 p.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;mesh.scale.set(...scale);
}
function recolorCoat(parent:T.Object3D,source:Scale3,target:Scale3,id:SpeciesId,part:'head'|'torso',fur:number){
 const old=color(profiles.mouse.fur),next=color(fur);const ratios=[next.r/Math.max(.04,old.r),next.g/Math.max(.04,old.g),next.b/Math.max(.04,old.b)];
 for(const o of parent.children){if(!(o instanceof T.Mesh)||!o.userData.unbaked||Array.isArray(o.material)||!o.material.vertexColors||o.geometry.hasAttribute('uv'))continue;
   const p=o.geometry.getAttribute('position'),c=o.geometry.getAttribute('color');if(!p||!c)continue;
   // Coat mesh is made per avatar. Follow exactly the same silhouette deformation
   // so guard hairs never float above a reshaped head or penetrate the fabric.
   for(let i=0;i<p.count;i++){const q=deform(p.getX(i)/source[0],p.getY(i)/source[1],p.getZ(i)/source[2],id,part);p.setXYZ(i,q[0]*target[0],q[1]*target[1],q[2]*target[2]);
      c.setXYZ(i,clamp(c.getX(i)*ratios[0]),clamp(c.getY(i)*ratios[1]),clamp(c.getZ(i)*ratios[2]));}
   p.needsUpdate=c.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere();
 }
}
export interface AnimalModelParts {mouse:T.Group;body:T.Group;head:T.Group;cap:T.Group;torso:T.Mesh;tummy:T.Mesh;headShell:T.Mesh;muzzle:T.Mesh;nose:T.Mesh;eyes:T.Group[]}
/** Called before the unchanged skeleton's bake and real support-hull construction. */
export function applyAnimalModel(species:SpeciesId,low:boolean,parts:AnimalModelParts){
 if(species==='mouse')return;
 const a=animalProfile(species),{mouse,body,head,torso,tummy,headShell,muzzle,nose,eyes}=parts;
 mouse.userData.species=species;
 const palette=new Map([[profiles.mouse.fur,a.fur],[profiles.mouse.cream,a.cream],[profiles.mouse.pink,a.pink]]), cache=new Map<T.Material,T.Material>();
 // Original paw, limb, torso and facial meshes keep their actual shape/rig anchors
 // except the explicitly sculpted body and head shells; all wardrobe colors are untouched.
 mouse.traverse(o=>{if(!(o instanceof T.Mesh)||Array.isArray(o.material)||!colored(o.material))return;const old=o.material,newTint=palette.get(old.color.getHex());if(newTint===undefined)return;
    if(!cache.has(old)){const m=old.clone() as ColorMaterial;m.color.setHex(newTint);cache.set(old,m)}o.material=cache.get(old)!;
 });
 recolorCoat(body,profiles.mouse.torso,a.torso,species,'torso',a.fur);
 recolorCoat(head,profiles.mouse.head,a.head,species,'head',a.fur);
 sculpt(torso,a.torso,species,'torso');sculpt(headShell,a.head,species,'head');tummy.scale.set(...a.tummy);sculpt(muzzle,a.muzzle,species,'muzzle');sculpt(nose,a.snout,species,'nose');changeColor(nose,a.nose);
 nose.position.set(0,species==='rabbit'?-.042:-.050,species==='hamster'?.334:species==='rabbit'?.320:.311);
 // Preserve the tiny specular nose fleck, but fit it to the actual changed nose surface.
 for(const child of head.children){if(!(child instanceof T.Mesh)||Array.isArray(child.material)||!colored(child.material))continue;
   if(child.material.color.getHex()===0xffffff&&child.position.z>.34&&child.scale.x<.025){child.position.set(-.013,nose.position.y+.010,nose.position.z+a.snout[2]*.87);child.scale.setScalar(.009);}
   else if(species==='hamster'&&child.material.color.getHex()===0x361c25&&child.geometry.type==='TubeGeometry'){
     child.geometry.computeBoundingBox();const box=child.geometry.boundingBox;if(box&&box.max.y<0&&box.min.z>.255){const g=child.geometry.clone();g.translate(0,.005,.026);child.geometry=g;}
   }
 }
 muzzle.position.z=species==='hamster'?.154:species==='rabbit'?.142:.139;
 if(species==='hamster')muzzle.position.y=-.072;
 if(species==='rabbit'){parts.cap.scale.x*=.81;parts.cap.position.z+=.024;parts.cap.position.y+=.004;}
 // Fit cheek tint shapes to the actual sculpted muzzle surface. They must not
 // hover at the old mouse's wider outer cheek coordinates.
 for(const child of head.children){if(!(child instanceof T.Mesh)||Array.isArray(child.material)||!colored(child.material)||child.material.color.getHex()!==a.pink||Math.abs(child.scale.x-.041)>.001)continue;
   const side=Math.sign(child.position.x)||1,x=a.muzzle[0]*.67,y=-.078,insideX=x/a.muzzle[0],insideY=(y-muzzle.position.y)/a.muzzle[1],z=muzzle.position.z+a.muzzle[2]*Math.sqrt(Math.max(0,1-insideX*insideX-insideY*insideY));child.position.set(side*x,y,z+.002);child.scale.set(.036,.020,.010);child.rotation.y=side*.26;
 }
 for(const [i,eye] of eyes.entries()){const side=i===0?-1:1;eye.position.set(side*a.eyeX,a.eyeY,a.eyeZ);eye.scale.x=a.eyeWidth;eye.scale.z=1.07;}
 // Sculpted muzzle and distinctive additions sit inside the animated facial envelope.
 if(species==='rabbit'){
   // Small adjoining incisors at the lip, not a dangling cartoon plate.
   const teethMat=mat('ivory',0xfff8e8,low);
   for(const s of [-1,1]){const t=make(head,new RoundedBoxGeometry(.025,.032,.012,low?1:2,.005),teethMat,'ivory');t.position.set(s*.012,-.148,.304);t.rotation.z=s*.025;}
 }else if(species==='squirrel'){
   // Tawny tapered cream cheek patches, partly sunk into the face with smooth edges.
   const creamMat=mat('fur',a.cream,low);for(const s of [-1,1]){
     const cheek=make(head,new T.SphereGeometry(1,low?12:20,low?8:14),creamMat,'fur');cheek.position.set(s*.151,-.072,.200);cheek.scale.set(.077,.064,.054);cheek.rotation.z=s*.28;
   }
 }else if(species==='hamster'){
   // Soft broad cheek pouches, a continuous bulging head rather than separate spheres.
   // Slight highlight patches are almost flush against the sculpted underlying skin.
   const creamMat=mat('fur',0xf8d9a8,low);for(const s of [-1,1]){
     const cheek=make(head,new T.SphereGeometry(1,low?12:20,low?8:14),creamMat,'fur');cheek.position.set(s*.203,-.103,.177);cheek.scale.set(.072,.073,.055);cheek.rotation.z=s*.12;
   }
 }
}

interface EarSpec {height:number;start:number;half:number;depth:number;sway:number;bend:number;power:number;taper:number}
const ears:Record<Exclude<SpeciesId,'mouse'>,EarSpec>={
 squirrel:{height:.235,start:-.076,half:.102,depth:.039,sway:.024,bend:.016,power:.72,taper:.48},
 rabbit:{height:.407,start:-.045,half:.078,depth:.034,sway:.040,bend:.018,power:.53,taper:.17},
 hamster:{height:.174,start:-.054,half:.111,depth:.042,sway:.017,bend:-.004,power:.72,taper:.0},
};
function earAt(a:EarSpec,t:number,side:number){const wave=Math.sin(Math.PI*clamp(t)),width=.009+a.half*Math.pow(Math.max(0,wave),a.power)*(1-a.taper*t),depth=.009+a.depth*Math.pow(Math.max(0,wave),.64);return {cx:side*a.sway*t*t,cy:a.start+a.height*t,cz:a.bend*t*t,width,depth};}
function earOuterGeometry(a:EarSpec,side:number,low:boolean,tint:number){
 const rows=low?11:20,segments=low?12:24,p:number[]=[],uv:number[]=[],normColor:number[]=[],ix:number[]=[];const base=color(tint),tip=base.clone().multiplyScalar(.82);
 for(let i=0;i<=rows;i++){const t=i/rows,q=earAt(a,t,side);for(let j=0;j<=segments;j++){const u=j/segments,angle=u*2*Math.PI;
   p.push(q.cx+q.width*Math.sin(angle),q.cy,q.cz+q.depth*Math.cos(angle));uv.push(u,t);
   const c=base.clone().lerp(tip,smooth(.68,.98,t)).multiplyScalar(.91+.09*Math.cos(angle));normColor.push(c.r,c.g,c.b);
 }}
 for(let i=0;i<rows;i++)for(let j=0;j<segments;j++){const k=i*(segments+1)+j,n=k+segments+1;ix.push(k,k+1,n,n,k+1,n+1);}
 // close the tapered ear at both caps; vertices remain on the original shell.
 for(const row of [0,rows]){const t=row/rows,q=earAt(a,t,side),center=p.length/3;p.push(q.cx,q.cy,q.cz);uv.push(.5,t);normColor.push(base.r,base.g,base.b);for(let j=0;j<segments;j++){const k=row*(segments+1)+j;if(row===0)ix.push(center,k+1,k);else ix.push(center,k,k+1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(normColor,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
function earInteriorGeometry(a:EarSpec,side:number,low:boolean,tint:number){
 const rows=low?10:17,segments=low?8:14,p:number[]=[],uv:number[]=[],colors:number[]=[],ix:number[]=[];const base=color(tint),warm=base.clone().lerp(color(0xf6d7bf),.25);
 for(let i=0;i<=rows;i++){const u=i/rows,t=.094+.795*u,q=earAt(a,t,side),widthFactor=.73*Math.pow(Math.max(.001,Math.sin(Math.PI*u)),.33);for(let j=0;j<=segments;j++){
   const v=(j/segments)*2-1,ratio=v*widthFactor,front=Math.sqrt(Math.max(0,1-ratio*ratio));
   const rise=.0034+.0018*(1-v*v);p.push(q.cx+ratio*q.width,q.cy,q.cz+q.depth*front+rise);uv.push(j/segments,u);
   const c=base.clone().lerp(warm,.62*(1-v*v)*Math.sin(Math.PI*u)).multiplyScalar(.73+.27*(1-Math.abs(v)));colors.push(c.r,c.g,c.b);
 }}
 for(let i=0;i<rows;i++)for(let j=0;j<segments;j++){const k=i*(segments+1)+j,n=k+segments+1;ix.push(k,k+1,n,n,k+1,n+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
/** Distinct curved/cupped ears, attached to existing independently animated ear pivots. */
export function buildAnimalEar(ear:T.Group,species:SpeciesId,side:number,low:boolean){
 if(species==='mouse')return false;
 const spec=ears[species],a=animalProfile(species);ear.position.x=side*a.earBaseX;ear.position.y=a.earBaseY;
 const outside=make(ear,earOuterGeometry(spec,side,low,a.earFur),mat('fur',0xffffff,low,true),'fur',true);outside.name=species+' outer ear';
 const innerMat=mat('clay',0xffffff,low,true);innerMat.side=T.DoubleSide;
 const inside=make(ear,earInteriorGeometry(spec,side,low,a.earPink),innerMat,'clay',true);inside.name=species+' inner ear';
 if(species==='squirrel'){
   // Three tapered tufts are part of the ear, so they follow its actual fold.
   const q=earAt(spec,.99,side),tipMat=mat('fur',0x86492d,low);
   for(let i=-1;i<=1;i++){const h=.032+.011*(1-Math.abs(i));const geom=new T.ConeGeometry(.010,h,low?6:9,1);const tuft=make(ear,geom,tipMat,'fur');tuft.position.set(q.cx+i*.012,q.cy+h*.20,q.cz-.003);tuft.rotation.z=-.2*side-.27*i;}
 }
 return true;
}
export interface AnimalEarPose {detach:number;settle:number;hug:number;run:number}
/** Move only species-specific flexible silhouette parts on the existing ear animation. */
export function poseAnimalEar(ear:T.Group,species:SpeciesId,side:number,state:AnimalEarPose){
 if(species==='mouse')return;const a=animalProfile(species),rest=smooth(.25,.97,state.settle),detach=clamp(state.detach),hug=clamp(state.hug),run=clamp(state.run);
 ear.position.x+=side*(a.earBaseX-.229);ear.position.y+=a.earBaseY-.173;
 if(species==='rabbit'){
   // Rabbit ears trail with momentum. At supine rest they open into the
   // head's own tangent plane instead of propping up the entire torso.
   ear.rotation.x-=.13*run+.12*hug;ear.rotation.z+=side*.08*run;
   ear.rotation.x=mix(ear.rotation.x,.035,rest);ear.rotation.y=mix(ear.rotation.y,side*.06,rest);ear.rotation.z=mix(ear.rotation.z,side*.96,rest);
   ear.scale.y*=1-.10*hug-.10*detach*(1-rest);ear.scale.z*=1-.22*rest;
 }else if(species==='squirrel'){
   ear.rotation.z+=side*(-.09+.07*run);ear.rotation.x=mix(ear.rotation.x,.035,rest*.82);ear.rotation.z=mix(ear.rotation.z,side*.64,rest*.63);
 }else{
   ear.rotation.z+=side*.07;ear.rotation.x=mix(ear.rotation.x,.02,rest*.78);ear.scale.z*=1-.13*rest;
 }
}

export interface AnimalTail {curve:T.CatmullRomCurve3;geometry:T.BufferGeometry;material:T.Material;tipPosition:T.Vector3;tipScale:T.Vector3;tipMaterial:T.Material;forward:T.Vector3;ringStride:number}
const paths:Record<Exclude<SpeciesId,'mouse'>,number[][]>={
 squirrel:[[0,0,0],[.025,.021,-.13],[.12,.15,-.30],[.28,.32,-.45],[.42,.48,-.47],[.39,.60,-.38],[.29,.65,-.29]],
 rabbit:[[0,0,0],[.006,.011,-.050],[.012,.026,-.102],[.016,.04,-.152],[.019,.052,-.200]],
 hamster:[[0,0,0],[.006,-.003,-.022],[.010,.002,-.053],[.013,.012,-.074]],
};
const tailRadius=(id:Exclude<SpeciesId,'mouse'>,t:number)=>{
 if(id==='squirrel')return .008+.027*(1-t)+.203*Math.pow(Math.sin(Math.PI*t),.72)*Math.pow(Math.max(.001,t),.36);
 if(id==='rabbit')return .010+.106*Math.pow(Math.sin(Math.PI*t),.53);
 return .009+.027*Math.pow(Math.sin(Math.PI*t),.73);
};
/** 17 anatomical sleeve rings match the existing soft ground-contact solver; denser radial sampling prevents a faceted tail. */
export function createAnimalTail(species:SpeciesId,low:boolean):AnimalTail|null{
 if(species==='mouse')return null;
 const a=animalProfile(species),curve=new T.CatmullRomCurve3(paths[species].map(p=>new T.Vector3(...p)));
 const segments=low?12:20,ringStride=segments+1;const geometry=new T.TubeGeometry(curve,16,.021,segments,false);const p=geometry.getAttribute('position'),colors:number[]=[],base=color(a.tail),tip=color(a.tailTip);
 const center=new T.Vector3(),v=new T.Vector3();
 for(let i=0;i<p.count;i++){
   const ring=Math.min(16,Math.floor(i/ringStride)),t=ring/16,j=i%ringStride,angle=j/segments*2*Math.PI,r=tailRadius(species,t);
   curve.getPointAt(t,center);v.fromBufferAttribute(p,i).sub(center).normalize();
   // Small organic fur lobes survive in silhouette with shared smooth normals.
   const ridge=species==='squirrel'?1+.052*Math.cos(3*angle+2.7*t)*Math.sin(Math.PI*t):species==='rabbit'?1+.033*Math.cos(5*angle+2*t)*Math.sin(Math.PI*t):1;
   v.multiplyScalar(r*ridge).add(center);p.setXYZ(i,v.x,v.y,v.z);
   const c=base.clone().lerp(tip,smooth(.32,.97,t)*.81).multiplyScalar((species==='squirrel'?.88+.12*Math.cos(angle-.3):.94+.06*Math.cos(angle)));
   colors.push(c.r,c.g,c.b);
 }
 p.needsUpdate=true;geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
 // UV seam has coincident vertices. Average their normals so a lit seam cannot
 // turn the plush tail into a hard polygonal tube.
 const normals=geometry.getAttribute('normal'),n0=new T.Vector3(),n1=new T.Vector3();for(let i=0;i<=16;i++){const l=i*ringStride,r=l+segments;n0.fromBufferAttribute(normals,l);n1.fromBufferAttribute(normals,r);n0.add(n1).normalize();normals.setXYZ(l,n0.x,n0.y,n0.z);normals.setXYZ(r,n0.x,n0.y,n0.z)}normals.needsUpdate=true;
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
 const endpoint=curve.getPointAt(1),r=tailRadius(species,1),forward=new T.Vector3(endpoint.x,0,endpoint.z).normalize();
 return {curve,geometry,material:mat('fur',0xffffff,low,true),tipPosition:endpoint.clone(),tipScale:new T.Vector3(r,r,r),tipMaterial:mat('fur',a.tailTip,low),forward,ringStride};
}
/** Real minimum signed projection of a sleeve ring, not a fixed mouse-tail radius. */
export function animalTailRingLift(vertices:Float32Array,ring:number,matrix:T.Matrix4,base:T.Vector3,normal:T.Vector3,ringStride=9){
 let gap=Infinity;const m=matrix.elements,start=ring*ringStride*3,end=start+ringStride*3;
 // Real scene transforms are affine. Pull the ground normal through the
 // matrix once and project all original sleeve vertices without allocation.
 // Keep a general homogeneous-transform fallback for non-affine callers.
 if(m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1){
  const ax=normal.x*m[0]+normal.y*m[1]+normal.z*m[2],ay=normal.x*m[4]+normal.y*m[5]+normal.z*m[6],az=normal.x*m[8]+normal.y*m[9]+normal.z*m[10];
  const offset=normal.x*(m[12]-base.x)+normal.y*(m[13]-base.y)+normal.z*(m[14]-base.z);
  for(let i=start;i<end;i+=3)gap=Math.min(gap,offset+ax*vertices[i]+ay*vertices[i+1]+az*vertices[i+2]);
 }else{
  const v=new T.Vector3();for(let i=start;i<end;i+=3){v.set(vertices[i],vertices[i+1],vertices[i+2]).applyMatrix4(matrix).sub(base);gap=Math.min(gap,v.dot(normal));}
 }
 return .010-gap;
}
