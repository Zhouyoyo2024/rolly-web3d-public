import * as T from 'three';
import {C} from './Config';
import {interpolateGhost,type GhostTrack} from './AdventureProgress';

/** A render-only ghost, never added to Rapier's world. */
export class GhostRider {
 readonly node=new T.Group();
 private tilt=new T.Group();private wheel=new T.Group();private mouse=new T.Group();
 private limbs:T.Mesh[]=[];
 private ghostMaterial=new T.MeshBasicMaterial({color:0x6ce8dc,transparent:true,opacity:.23,depthWrite:false});
 private accent=new T.MeshBasicMaterial({color:0xd8fff3,transparent:true,opacity:.38,depthWrite:false});
 private sphere=new T.SphereGeometry(1,12,8);
 private geometries:T.BufferGeometry[]=[this.sphere];
 private track:GhostTrack|null=null;
 constructor(parent:T.Object3D){
   this.node.name='Rolly personal best ghost';this.node.userData.renderOnly=true;this.node.visible=false;parent.add(this.node);this.node.add(this.tilt);this.tilt.add(this.wheel,this.mouse);
   const cylinder=new T.CylinderGeometry(C.r*.985,C.r*.985,C.width*.92,28,1,false);cylinder.rotateZ(Math.PI/2);this.geometries.push(cylinder);
   const wheel=new T.Mesh(cylinder,this.ghostMaterial);this.wheel.add(wheel);
   const ring=new T.TorusGeometry(C.r*.91,.018,6,28);ring.rotateY(Math.PI/2);this.geometries.push(ring);
   for(const s of [-1,1]){const rim=new T.Mesh(ring,this.accent);rim.position.x=s*C.width*.47;this.wheel.add(rim);}
   // A different spectral rider, recognizable from the default rear camera.
   const ellipsoid=(x:number,y:number,z:number,sx:number,sy:number,sz:number,accent=false)=>{const mesh=new T.Mesh(this.sphere,accent?this.accent:this.ghostMaterial);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);this.mouse.add(mesh);return mesh;};
   this.mouse.position.y=C.r;
   ellipsoid(0,.36,0,.19,.25,.17);ellipsoid(0,.72,.03,.27,.24,.24);
   for(const s of [-1,1]){ellipsoid(s*.23,.88,.0,.135,.15,.066,true);this.limbs.push(ellipsoid(s*.17,.35,.03,.055,.11,.065),ellipsoid(s*.11,.095,0,.058,.13,.075,true));}
   ellipsoid(0,.97,-.02,.17,.06,.14,true);ellipsoid(.105,.35,-.135,.10,.12,.06,true);
   const trail=new T.CatmullRomCurve3([new T.Vector3(0,.30,-.11),new T.Vector3(.12,.18,-.3),new T.Vector3(.29,.12,-.48),new T.Vector3(.38,.25,-.53)]);const tail=new T.TubeGeometry(trail,12,.014,5,false);this.geometries.push(tail);this.mouse.add(new T.Mesh(tail,this.accent));
   this.node.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=false;o.renderOrder=2;}});
 }
 setTrack(track:GhostTrack|null|undefined){this.track=track??null;this.node.visible=false;}
 update(tick:number,playerPos?:{x:number;y:number;z:number},visible=true){
   const frame=visible?interpolateGhost(this.track,tick):null;
   if(!frame||(playerPos&&Math.hypot(frame.x-playerPos.x,frame.y-playerPos.y,frame.z-playerPos.z)<.95)){this.node.visible=false;return false;}
   this.node.visible=true;this.node.position.set(frame.x,frame.y,frame.z);this.node.rotation.y=frame.yaw;
   this.tilt.rotation.z=-frame.lean*.009;this.wheel.rotation.x=frame.roll;
   this.mouse.rotation.y=Math.PI*Math.min(1,Math.max(0,frame.face/C.turn));
   const gait=Math.sin(frame.roll*4);
   for(let i=0;i<this.limbs.length;i++){const m=this.limbs[i],leg=i%2===1,sign=i<2?-1:1; m.rotation.x=sign*gait*(leg?.33:.27);if(leg)m.position.z=.055*gait*sign;}
   return true;
 }
 dispose(){this.node.removeFromParent();this.geometries.forEach(g=>g.dispose());this.ghostMaterial.dispose();this.accent.dispose();this.track=null;}
}
