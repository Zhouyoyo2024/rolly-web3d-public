import * as T from "three";
export type Finish="oak"|"slate"|"bronze"|"leaf"|"linen"|"fur"|"curd"|"rind"|"clay"|"pastry"|"wool"|"ivory"|"ink"|"snow"|"ice"|"wet"|"lacquer"|"granite"|"pine";
type Maps={map:T.DataTexture;normal:T.DataTexture;rough:T.DataTexture};
const library=new Map<Finish,Maps>();
const tau=Math.PI*2,clamp=(x:number)=>Math.min(1,Math.max(0,x)),mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const fract=(x:number)=>x-Math.floor(x);
function hash(x:number,y:number,seed:number){let h=Math.imul(x+7,374761393)^Math.imul(y+11,668265263)^Math.imul(seed,1442695);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295}
function lattice(u:number,v:number,nx:number,ny:number,s:number){
 const x=fract(u)*nx,y=fract(v)*ny,i=Math.floor(x),j=Math.floor(y);
 const fx=fract(x),fy=fract(y),a=fx*fx*(3-2*fx),b=fy*fy*(3-2*fy);
 return mix(mix(hash(i,j,s),hash((i+1)%nx,j,s),a),mix(hash(i,(j+1)%ny,s),hash((i+1)%nx,(j+1)%ny,s),a),b)
}
function texture(data:Uint8Array,size:number,color=false){
 const t=new T.DataTexture(data,size,size,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;if(color)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;
}
function maps(kind:Finish):Maps{
 const old=library.get(kind);if(old)return old;
 const N=kind==="oak"||kind==="slate"||kind==="curd"||kind==="rind"?256:128, height=new Float32Array(N*N),al=new Uint8Array(N*N*4),nr=new Uint8Array(N*N*4),ro=new Uint8Array(N*N*4);
 const idx=["oak","slate","bronze","leaf","linen","fur","rind","clay","pastry","wool","ivory","ink","curd","snow","ice","wet","lacquer","granite","pine"].indexOf(kind)+1;
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i,u=i/N,v=j/N,h=hash(i,j,idx),n=lattice(u,v,5,5,idx),f=lattice(u,v,18,14,idx+12),m=lattice(u,v,2,2,idx+2);let hgt=0,light=1,rough=.8,red=1,green=1,blue=1;
 switch(kind){
 case "oak":{const bend=.023*Math.sin(tau*u*2)+.021*Math.sin(tau*(u+v))+.052*(m-.5);
 const long=lattice(u,v+bend,6,86,51),fine=lattice(u,v+bend,12,120,54);
 const rings=.5+.5*Math.cos(tau*(v*17 + .52*Math.sin(tau*u) + n*.8));
 // Elliptical knots interrupt the long grain, with porous springwood around them.
 const dd=Math.hypot((fract(u-.27+.5)-.5)*1.7,(fract(v-.55+.5)-.5)*4.9),knot=Math.exp(-35*dd*dd),kr=.5+.5*Math.sin(120*dd);
 hgt=.31*long+.11*rings+.11*fine-.16*knot*(.3+.7*kr);
 light=.68+.16*long+.075*rings+.075*fine+.045*h-.28*knot*(.28+.72*kr);red=1.0;green=.979;blue=.943;rough=.73+.16*(1-long);break}
 case "slate":{const stone=.46*n+.27*f+.14*lattice(u,v,49,47,91)+.13*h;const ridge=Math.abs(Math.sin(tau*(u*1.6+v*2+n*.91+.32*m)));const fiss=.23*Math.exp(-ridge*52);
 hgt=.62*stone-fiss;light=.69+.35*stone-fiss*.6+(h>.973?.11:0);rough=.76+.22*f;break}
 case "bronze":{const brush=lattice(u,v+.004*Math.sin(tau*u*2),5,86,44),patina=Math.max(0,n-.59)*2.3;light=.72+.22*brush+.08*f-.13*patina;red=1-patina*.13;green=1;blue=.96+patina*.12;hgt=.19*brush+.07*f;rough=.45+.22*brush+.17*patina;break}
 case "leaf":{const center=Math.min(v,1-v,Math.abs(v-.5)),spine=Math.exp(-center*95);const branch=Math.exp(-Math.abs(Math.sin(tau*(u*6+Math.abs(v-.5)*4+.13*n)))*13);
 light=.74+.12*n+.09*f+.065*branch+.07*spine;hgt=.17*n+.17*branch+.38*spine;rough=.58+.14*(1-n);green=1;blue=.965;break}
 case "linen":case "wool":{const a=Math.cos(tau*u*(kind==="linen"?28:19)),b=Math.cos(tau*v*(kind==="linen"?25:17)),thread=Math.max(a*.56,b*.53)+.23*Math.sin(tau*(u*8+v*6));hgt=.31*thread+.14*h;light=.86+.10*thread+.065*(h-.5);rough=.9+.08*n;break}
 case "fur":{const strands=lattice(u+.025*Math.sin(tau*v)+.029*n,v,64,7,16),soft=lattice(u,v,18,3,12),under=lattice(u,v,10,8,28),guard=lattice(u+.017*Math.sin(tau*v*2),v,91,12,31);hgt=.18*strands+.10*soft+.07*guard;light=.73+.17*strands+.07*soft+.085*under+.035*guard;rough=.91;red=1;green=.988;blue=.965;break}
 case "curd":case "rind":{
 // Rounded pores in the cut curd rather than white digital speckle; the rind has finer irregular skin.
 const grid=kind==="curd"?23:32,cellX=Math.floor(u*grid),cellY=Math.floor(v*grid),fx=u*grid-cellX,fy=v*grid-cellY;
 let pit=0,lip=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++){
   const a=(cellX+xx+grid)%grid,b=(cellY+yy+grid)%grid,k=hash(a,b,63);if(k<(kind==="curd"?.33:.52))continue;
   const dx=(fx-xx-.16-.68*hash(a,b,64)),dy=(fy-yy-.16-.68*hash(a,b,65)),r=.055+hash(a,b,66)*.18;
   const d=Math.hypot(dx*(.8+.45*k),dy),q=d/r;pit=Math.max(pit,Math.exp(-3.4*q*q)*(q<1.15?1:0));lip=Math.max(lip,Math.exp(-Math.pow((q-1.1)*5,2)));
 }
 const micro=.46*lattice(u,v,72,64,72)+.25*f+.29*h;
 const mottled=lattice(u,v,7,8,71);
 hgt=.10*micro+.055*f-(kind==="curd"?.22:.14)*pit+.04*lip;
 light=(kind==="curd"?.86:.79)+.075*mottled+.07*f+.027*micro-.14*pit+.027*lip;
 red=1;green=.965+.035*mottled;blue=.90+.08*n;rough=.77+.14*(1-micro)+.08*pit;
 break}
 case "granite":{const mineral=.39*n+.27*f+.20*lattice(u,v,41,37,106)+.14*h,vein=Math.exp(-Math.abs(Math.sin(tau*(u*2.5+v*1.5+n*1.15)))*22);
 hgt=.38*mineral-.14*vein;light=.68+.28*mineral-.10*vein+(h>.985?.055:0);green=.99;blue=.965+.04*n;rough=.82+.15*f;break}
 case "pine":{const needle=lattice(u+.02*Math.sin(tau*v*3),v,40,14,115),tuft=lattice(u,v,12,9,117),tips=Math.max(0,needle-.52);
 hgt=.22*needle+.09*tuft;light=.68+.20*needle+.16*tuft+.075*tips;red=.94+.06*tuft;green=1;blue=.91+.07*n;rough=.90+.07*f;break}
 case "snow":{const powder=.24*n+.32*f+.35*h+.09*lattice(u,v,48,44,95);hgt=.13*powder;light=.89+.105*powder+(h>.982?.07:0);red=.98;green=1;blue=1;rough=.88+.10*f;break}
 case "ice":{const cloud=.46*n+.33*f+.21*m;const vein=Math.abs(Math.sin(tau*(2.1*u+1.8*v+.55*n+.18*Math.sin(tau*v))));const crack=Math.exp(-vein*32)*(.45+.55*f);const frost=Math.max(0,cloud-.56)*2;hgt=.055*cloud-.105*crack+.02*h;light=.73+.22*cloud+.14*crack+.06*frost;red=.90+.04*cloud;green=.97;blue=1;rough=.17+.46*frost+.17*crack;break}
 case "wet":{const puddle=Math.max(0,n-.45)*1.35;hgt=.14*f+.06*h;light=.76+.19*f-.14*puddle;red=.96;green=.99;blue=1;rough=.64-.37*puddle+.12*h;break}
 case "lacquer":{hgt=.12*f+.04*n;light=.78+.15*n+.06*f;red=1;green=.98;blue=.94;rough=.44+.18*f;break}
 case "clay":case "pastry":{const warm=Math.max(0,n-.36);hgt=.24*f+.11*h+.13*n;light=.72+.15*n+.12*f+.06*h;rough=.78+.19*(1-n);green=.962+warm*.025;blue=.916+warm*.05;break}
 default:light=.94+.047*f;rough=kind==="ink"?.24:.61;hgt=.05*n;
 }
 height[k]=hgt;const off=k*4;al[off]=255*clamp(light*red);al[off+1]=255*clamp(light*green);al[off+2]=255*clamp(light*blue);al[off+3]=255;ro[off]=ro[off+1]=ro[off+2]=255*clamp(rough);ro[off+3]=255;
 }
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i,d=(x:number,y:number)=>height[((y+N)%N)*N+(x+N)%N];const x=(d(i-1,j)-d(i+1,j))*3.1,y=(d(i,j-1)-d(i,j+1))*3.1,inv=1/Math.hypot(x,y,1);nr[k*4]=(x*inv*.5+.5)*255;nr[k*4+1]=(y*inv*.5+.5)*255;nr[k*4+2]=(inv*.5+.5)*255;nr[k*4+3]=255}
 const bundle={map:texture(al,N,true),normal:texture(nr,N),rough:texture(ro,N)};library.set(kind,bundle);return bundle;
}
export function surface(kind:Finish, color:T.ColorRepresentation=0xffffff,low=false,vertexColors=false):T.Material{
 const t=maps(kind);if(low)return new T.MeshLambertMaterial({color,map:t.map,vertexColors});
 const scale=kind==="oak"?.52:kind==="slate"?.78:kind==="curd"?.42:kind==="rind"?.39:kind==="fur"?.21:kind==="bronze"?.36:kind==="ice"?.24:kind==="snow"?.23:kind==="wet"?.37:.52;
 const m=new T.MeshStandardMaterial({color,map:t.map,normalMap:t.normal,normalScale:new T.Vector2(scale,scale),roughness:1,roughnessMap:t.rough,metalness:kind==="bronze"?.63:kind==="ink"?.05:0,vertexColors,envMapIntensity:kind==="bronze"?1.22:kind==="ice"?.9:kind==="wet"?.65:(kind==="curd"||kind==="rind")?.19:.3});
 return m;
}
let contact:T.DataTexture|undefined;
export function softShadow(){if(contact)return contact;
 const N=64,a=new Uint8Array(N*N*4);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const r=Math.hypot((x+.5-N/2)/(N/2),(y+.5-N/2)/(N/2));let v=clamp(1-r);v=v*v*(3-2*v);const i=(y*N+x)*4;a[i]=a[i+1]=a[i+2]=255;a[i+3]=Math.round(193*v*v)}
 const t=texture(a,N);t.wrapS=t.wrapT=T.ClampToEdgeWrapping;contact=t;return t;
}
export function terrainDetail(kind:Finish){return maps(kind)}


let dome:T.DataTexture|undefined;
// Low-resolution studio sky for environmental reflections only. The visible sky and every prop are scene geometry.
export function studioDome(){
 if(dome)return dome;const w=128,h=64,p=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const a=(x+.5)/w*Math.PI*2,el=((y+.5)/h-.5)*Math.PI,up=Math.sin(el),sky=Math.max(0,up),ground=Math.max(0,-up),u=Math.cos(el)*Math.cos(a),v=Math.cos(el)*Math.sin(a);
 const warm=Math.exp(-7*((u-.64)**2+(v-.55)**2+(up-.52)**2)),cool=Math.exp(-4*((u+.66)**2+(v+.22)**2+(up-.71)**2)),i=(w*y+x)*4;
 p[i]=Math.min(255,104+69*sky+125*warm+29*cool-27*ground);p[i+1]=Math.min(255,106+73*sky+105*warm+48*cool-38*ground);p[i+2]=Math.min(255,112+81*sky+76*warm+68*cool-51*ground);p[i+3]=255;
 }dome=new T.DataTexture(p,w,h,T.RGBAFormat);dome.mapping=T.EquirectangularReflectionMapping;dome.colorSpace=T.SRGBColorSpace;dome.magFilter=T.LinearFilter;dome.minFilter=T.LinearFilter;dome.needsUpdate=true;return dome
}

