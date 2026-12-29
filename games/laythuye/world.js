import * as TSL from 'three/tsl';
import {SkyMesh} from 'three/addons/objects/SkyMesh.js';
import {T,PI,TAU,clamp,rnd,PL,EN,AY,_z,state,paused,mission} from './state.js';
import {renderer,quality} from './renderer.js';
const {Fn,uniform,texture,positionWorld,cameraPosition,time,vec2,vec3,vec4,float,normalize,dot,mix,pow,max,add,sub,mul,reflect,reflector,inverseSqrt,cameraViewMatrix,smoothstep,sqrt}=TSL;

const scene=new T.Scene();
const cam=new T.PerspectiveCamera(66,1,1,26000);
const HOR=new T.Color('#bfbcc2');
const WHITE=new T.Color('#f4f7fa');
scene.background=HOR.clone();
scene.fog=new T.FogExp2(HOR.clone(),0.000105);          // warm aerial haze matched to the horizon
const hemiL=new T.HemisphereLight('#a9c0d6','#1a3540',.85);scene.add(hemiL);
const SUND=new T.Vector3(.5,.5,-.7).normalize();

// one warm late-afternoon sun; the shadow frustum follows the player aircraft
const sunL=new T.DirectionalLight('#ffd6a6',3.1);
sunL.castShadow=true;
sunL.shadow.mapSize.set(quality.shadowMap,quality.shadowMap);
Object.assign(sunL.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:40,far:620});
sunL.shadow.camera.updateProjectionMatrix();
sunL.shadow.bias=-.0004;sunL.shadow.normalBias=.06;
scene.add(sunL,sunL.target);
// camera-side fill for the hero aircraft (short-range spot: only lights nearby aircraft/debris, not the sky or ocean)
const fillL=new T.SpotLight('#d9e8ff',2.6,46,.95,.85,0);
fillL.position.set(0,20,20);fillL.target.position.set(0,0,0);scene.add(fillL,fillL.target);

// physical sky + procedural clouds (r188 SkyMesh replaces the raw-GLSL r128 ShaderMaterial)
const sky=new SkyMesh();
sky.scale.setScalar(45000);
sky.sunPosition.value.copy(SUND);
sky.rayleigh.value=2.1;
sky.mieCoefficient.value=.0056;
sky.mieDirectionalG.value=.84;
sky.cloudCoverage.value=.36;
sky.cloudDensity.value=.34;
sky.cloudScale.value=.00021;
sky.cloudSpeed.value=.000018;
sky.cloudElevation.value=.5;
const skyGain=uniform(.11);                              // scale physical sky radiance into the exposure range
sky.material.colorNode=sky.material.colorNode.mul(skyGain);
scene.add(sky);

// sky-based image lighting (PMREM rendered from a SkyMesh clone once at startup; falls back to an equirect canvas)
let envRT=null;
try{
 const envScene=new T.Scene(),envSky=new SkyMesh();
 envSky.scale.setScalar(60);
 envSky.sunPosition.value.copy(SUND);
 envSky.rayleigh.value=sky.rayleigh.value;envSky.mieCoefficient.value=sky.mieCoefficient.value;envSky.mieDirectionalG.value=sky.mieDirectionalG.value;
 envSky.cloudCoverage.value=sky.cloudCoverage.value;envSky.cloudDensity.value=sky.cloudDensity.value;envSky.cloudScale.value=sky.cloudScale.value;envSky.cloudSpeed.value=sky.cloudSpeed.value;envSky.cloudElevation.value=sky.cloudElevation.value;
 envSky.material.colorNode=envSky.material.colorNode.mul(skyGain);
 envScene.add(envSky);
 const pmrem=new T.PMREMGenerator(renderer);
 envRT=pmrem.fromScene(envScene,.035,.1,200,{size:256});
 if(envRT&&envRT.texture){envRT.texture.mapping=T.CubeUVReflectionMapping;scene.environment=envRT.texture;scene.environmentIntensity=.62}
 pmrem.dispose();
}catch(e){
 console.warn('env map fallback',e);envRT=null;
 const eq=canvasTex(512,256,(g,w,h)=>{
   const lg=g.createLinearGradient(0,0,0,h);lg.addColorStop(0,'#5d8fc4');lg.addColorStop(.48,'#bccbd6');lg.addColorStop(.52,'#d9c4ad');lg.addColorStop(1,'#31424a');
   g.fillStyle=lg;g.fillRect(0,0,w,h);
   const sx=(Math.atan2(SUND.x,-SUND.z)/TAU+.5)*w,sy=(.5-SUND.y/2)*h;
   const rg=g.createRadialGradient(sx,sy,0,sx,sy,90);rg.addColorStop(0,'rgba(255,244,214,1)');rg.addColorStop(.25,'rgba(255,220,170,.5)');rg.addColorStop(1,'rgba(255,220,170,0)');
   g.fillStyle=rg;g.fillRect(0,0,w,h);
 });
 eq.mapping=T.EquirectangularReflectionMapping;eq.colorSpace=T.SRGBColorSpace;scene.environment=eq;scene.environmentIntensity=.5;
}
function canvasTex(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);return new T.CanvasTexture(c)}
// ---------- ocean: TSL node material (multi-scale normals, Fresnel, sun glitter, optional planar reflection) ----------
let waterNormTex=null;
try{
 waterNormTex=await new T.TextureLoader().loadAsync('https://threejs.org/examples/textures/waternormals.jpg');
}catch(e){
 waterNormTex=canvasTex(256,256,(g,w,h)=>{                  // procedural fallback normal map if the texture is unreachable
   const img=g.createImageData(w,h),d=img.data;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const u=x/w*TAU,v=y/h*TAU;
     const dx=Math.cos(u*3+v)*.55+Math.cos(u*7+v*2)*.28+Math.cos(v*5-u*3)*.2;
     const dy=Math.cos(v*4+u)*.55+Math.cos(v*9+u*2)*.28+Math.cos(u*6-v*3)*.2;
     const i=(y*w+x)*4;d[i]=128+dx*48;d[i+1]=128+dy*48;d[i+2]=246;d[i+3]=255;
   }
   g.putImageData(img,0,0);
 });
}
waterNormTex.wrapS=waterNormTex.wrapT=T.RepeatWrapping;
waterNormTex.anisotropy=4;

const ocean=new T.Mesh(new T.PlaneGeometry(60000,60000),new T.NodeMaterial());
ocean.rotation.x=-PI/2;ocean.position.y=0;ocean.frustumCulled=false;scene.add(ocean);
const waterSunDir=uniform(SUND.clone());
const waterSunCol=uniform(new T.Color('#ffd2a1'));
const waterDeep=uniform(new T.Color('#08252d'));
const waterHorizon=uniform(new T.Color('#d4ad8a'));
const waterZenith=uniform(new T.Color('#4478ad'));
const waterShallowA=uniform(new T.Color('#1f8f86'));
const waterShallowB=uniform(new T.Color('#57c2b0'));
const waterFoamCol=uniform(new T.Color('#f4fbfb'));
// per-island shoreline uniforms shared by both water variants (fixed 12 slots):
// U=(wrapped cx, wrapped cz, waterline radius Rw, strength), V=(shallow width, foam width, phase, lapping offset)
const MAX_ISL=12;
const shoreU=Array.from({length:MAX_ISL},()=>uniform(new T.Vector4(0,0,0,0)));
const shoreV=Array.from({length:MAX_ISL},()=>uniform(new T.Vector4(1,.1,0,0)));
let waterMatSoft=null,waterMatRefl=null,waterReflNode=null;

function buildWaterColor(refl){
 const wn=texture(waterNormTex);
 const noise=Fn(()=>{
   const p=positionWorld.xz,t=time;
   const s0=wn.sample(p.mul(1/41).add(t.mul(vec2(1/17,1/29))));
   const s1=wn.sample(p.mul(1/47).sub(t.mul(vec2(1/13,-1/23))).add(vec2(.37,.11)));
   const s2=wn.sample(p.mul(1/520).add(t.mul(vec2(1/101,1/97))));
   const s3=wn.sample(p.mul(1/3300).sub(t.mul(vec2(1/211,1/197))));
   return s0.add(s1).add(s2).add(s3).mul(.5).sub(1);
 });
 const col=Fn(()=>{
   const p=positionWorld;
   const nz=noise();
   // shoreline: shallow turquoise shelf + animated foam band computed in the water shader (no foam meshes)
   const fm=wn.sample(p.xz.mul(1/23).add(time.mul(vec2(1/9,-1/13))));
   const brk=smoothstep(.34,.72,add(mul(fm.x,1.15),mul(fm.y,.6)).mul(.58).add(nz.x.mul(.12)));
   let calm=float(0),shallowAmt=float(0),foamAmt=float(0);
   for(let i=0;i<MAX_ISL;i++){
     const U=shoreU[i],V=shoreV[i];
     const dv=p.xz.sub(vec2(U.x,U.y));
     const dist=sqrt(dot(dv,dv));
     const x=dist.sub(U.z);                                    // signed distance from the waterline, + = seaward
     const sw=max(V.x,1.0),fw=max(V.y,.1),str=U.w;
     const tcl=clamp(x.div(sw),0.0,1.0);
     const sh=pow(sub(1.0,tcl),1.7).mul(smoothstep(0.0,fw.mul(.55),x)).mul(str);
     const q=x.sub(V.w);                                       // lapping offset precomputed per island in updWorld
     const band=smoothstep(fw.mul(-.5),fw.mul(.15),q).mul(sub(1.0,smoothstep(fw.mul(.15),fw.mul(1.6),q)));
     const fa=band.mul(brk.mul(.72).add(.28)).mul(str);
     shallowAmt=max(shallowAmt,sh);
     foamAmt=max(foamAmt,fa);
     calm=max(calm,max(sh,band.mul(str)));
   }
   const calmN=sub(1.0,calm.mul(.42));                         // calmer normals inside the shore band
   const n=normalize(nz.xzy.mul(vec3(1.5,1,1.5)).mul(vec3(calmN,1.0,calmN)));
   const toEye=cameraPosition.sub(p);
   const invD=inverseSqrt(dot(toEye,toEye));
   const eyeDir=toEye.mul(invD);
   const theta=max(dot(eyeDir,n),0.0);
   const omt=sub(1.0,theta);
   const fres=add(0.02,mul(0.98,pow(omt,5.0)));
   const sunRefl=reflect(waterSunDir.negate(),n);
   const sd=max(dot(eyeDir,sunRefl),0.0);
   const spec=add(pow(sd,220.0).mul(7.0),pow(sd,28.0).mul(.32)).mul(waterSunCol);
   const deep=waterDeep.mul(add(.55,mul(theta,.75)));
   let mirror;
   if(refl){
     const viewRight=vec2(cameraViewMatrix[0].x,cameraViewMatrix[2].x);
     const tilt=vec2(
       add(mul(n.x,viewRight.x),mul(n.z,viewRight.y)),
       sub(mul(n.z,viewRight.x),mul(n.x,viewRight.y))
     );
     refl.uvNode=refl.uvNode.add(tilt.mul(add(.0015,invD)).mul(4.0));
     mirror=refl.rgb;
   }else{
     // no planar reflection (low tier): fake the sky reflection from the reflection vector
     const R=reflect(eyeDir.negate(),n);
     const up=max(R.y,0.0);
     mirror=mix(waterHorizon,waterZenith,pow(up,.55));
     mirror=mirror.add(waterSunCol.mul(pow(max(dot(R,waterSunDir),0.0),240.0).mul(2.4)));
   }
   const c0=mix(deep,mirror.add(spec),fres);
   const sc=mix(waterShallowA,waterShallowB,clamp(add(.5,mul(nz.x,.7)),0.0,1.0));
   const c1=mix(c0,sc,clamp(shallowAmt.mul(.56),0.0,1.0));
   const c2=mix(c1,waterFoamCol,clamp(foamAmt.mul(.92),0.0,1.0));
   return vec4(c2,float(1.0));
 });
 return col();
}
function getWaterMat(){
 if(quality.reflection>0){
   if(!waterMatRefl){
     waterReflNode=reflector({resolutionScale:quality.reflection,bounces:false});
     ocean.add(waterReflNode.target);
     waterMatRefl=new T.NodeMaterial();waterMatRefl.fog=true;waterMatRefl.side=T.FrontSide;
     waterMatRefl.colorNode=buildWaterColor(waterReflNode);
   }
   waterReflNode.reflector.resolutionScale=quality.reflection;
   ocean.material=waterMatRefl;
 }else{
   if(!waterMatSoft){
     waterMatSoft=new T.NodeMaterial();waterMatSoft.fog=true;waterMatSoft.side=T.FrontSide;
     waterMatSoft.colorNode=buildWaterColor(null);
   }
   ocean.material=waterMatSoft;
 }
}
getWaterMat();
// ---------- islands (same ISL / groundH contract: radius r*1.15 at y=-10, peak h at the centre) ----------
const WORLD=22000;
const ISL=[];
const islandMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:0,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
function islandGeo(r,h,seed,segA,segR){
 const R=r*1.15,pos=[],col=[],idx=[];
 const c=new T.Color(),cWetDeep=new T.Color('#736a52'),cWet=new T.Color('#968662'),cSand=new T.Color('#e6d3a2'),cJ1=new T.Color('#2f6d33'),cJ2=new T.Color('#4f8a3a'),cJ3=new T.Color('#6a9a45'),
   cHill=new T.Color('#3f6b3a'),cRock1=new T.Color('#746c58'),cRock2=new T.Color('#9a9384');
 const hh=Math.max(1,h);
 const Rw=R*Math.max(.2,(hh-10)/hh);         // circular waterline radius (matches shader foam + old foam ring)
 const shelf=clamp(R*.055,30,65);            // steep beach shelf: 0 -> -25 m over a short radial distance
 const nA=segR;                              // rings from centre to the waterline (ring nA sits exactly at y=0)
 const ringCount=nA+4;                       // + 3 shelf rings + flat outer skirt at -25 m
 const shelfF=[.22,.5,1];
 const vert=(i,j)=>{
   const a=(j/segA)*TAU;
   const radMod=1+.07*Math.sin(3*a+seed*1.3)+.04*Math.sin(5*a+seed*2.1)+.025*Math.sin(9*a+seed*3.7);
   let d,y,u=1;
   if(i<=nA){
     d=(i/nA)*Rw;
     u=Math.min(1,d/(R*radMod));
     const prof=h*(1-d/R)-10;
     y=prof;
     if(prof>0&&i>0){
       // ridges below the collision profile, fading to zero at shore and peak
       const env=Math.pow(Math.sin(Math.min(1,u)*PI),.72);
       const n1=Math.sin(a*3+seed*2+u*11)+.6*Math.sin(a*7-seed*1.3+u*23)+.35*Math.sin(a*13+seed*4.1-u*17);
       const ridge=.20*env*(.55+.45*Math.sin(2*a+seed+u*5))+.13*env*(.5+.5*n1*.55)+.05*env*(.5+.5*Math.sin(9*a+seed*3-u*9));
       y=prof*(1-Math.max(0,Math.min(.46,ridge)));
     }
     if(i===nA)y=0;
   }else if(i<=nA+3){
     const f=shelfF[i-nA-1];
     d=Rw+shelf*f;y=-25*f;
   }else{
     d=Math.max(R*radMod,Rw+shelf*1.05);y=-25;
   }
   pos.push(Math.cos(a)*d,y,Math.sin(a)*d);
   const yy=Math.max(0,y);
   if(yy<10){
     // wet sand right at/below the waterline, drying to sand over the first few metres
     const wet=clamp(yy/1.1,0,1),dry=clamp((yy-.8)/5.2,0,1);
     c.copy(cWetDeep).lerp(cWet,wet).lerp(cSand,dry);
   }
   else if(yy<hh*.42){const k=clamp((yy-10)/(Math.max(1,hh*.42-10)),0,1);c.copy(cSand).lerp(Math.sin(a*3+u*8+seed)>.05?cJ1:cJ2,Math.pow(k,.7));}
   else if(yy<hh*.72){const k=clamp((yy-hh*.42)/(hh*.30),0,1);const v=Math.sin(a*5+u*13+seed*2);c.copy(v>.1?cJ2:cJ3).lerp(cHill,clamp(k*.8+.2*v,0,1));}
   else{const k=clamp((yy-hh*.72)/(hh*.28),0,1);const v=.5+.5*Math.sin(a*7+u*17+seed*3);c.copy(cRock1).lerp(cHill,clamp(.5-k,0,1)*.45).lerp(cRock2,clamp(k*.7+.3*v,0,1));}
   const shade=.72+.42*(.5+.5*Math.sin(a*4+u*11+seed*5))+.10*Math.sin(a*11-u*19+seed*2.3);
   col.push(c.r*shade,c.g*shade,c.b*shade);
 };
 const cy=h-10;pos.push(0,cy,0);
 c.set(cy>hh*.72?'#8a8374':'#3f6b3a');col.push(c.r,c.g,c.b);
 for(let i=1;i<=ringCount;i++)for(let j=0;j<segA;j++)vert(i,j);
 for(let j=0;j<segA;j++){const a=1+j,b=1+(j+1)%segA;idx.push(0,b,a);}
 for(let i=1;i<ringCount;i++){
   const r0=1+(i-1)*segA,r1=1+i*segA;
   for(let j=0;j<segA;j++){const j1=(j+1)%segA;
     idx.push(r0+j,r0+j1,r1+j, r0+j1,r1+j1,r1+j);}
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
for(let i=0;i<10&&i<MAX_ISL;i++){let x,z;do{x=rnd(-.5,.5)*WORLD;z=rnd(-.5,.5)*WORLD}while(Math.hypot(x,z)<3500);
 const r=rnd(500,1300),h=rnd(90,420),m=new T.Mesh(islandGeo(r,h,i*1.7,quality.seg[0],quality.seg[1]),islandMat);
 m.castShadow=true;m.receiveShadow=true;
 const Rs=r*1.15*Math.max(.2,(h-10)/h);
 scene.add(m);ISL.push({m,bx:x,bz:z,r,h,Rw:Rs,str:clamp(.62+h/550,.65,1),sw:clamp(Rs*.16,70,180),fw:clamp(Rs*.006,3.5,8),phase:x*.0007+z*.0011})}

// ---------- harbour island at (0, 2600): Intercept target, solid + shoreline foam like the other islands ----------
// Built after the 10 random islands and consumes no RNG; all port structures live in the group so updWorld wraps them together.
const HARBOUR_POS={x:0,z:2600};
const H_R=350,H_H=40,H_SEED=7.3;
const harbourGroup=new T.Group();
const HARBOUR_EMIT=[];                                      // local smoke-source positions (island space)
{
 const isl=new T.Mesh(islandGeo(H_R,H_H,H_SEED,quality.seg[0],quality.seg[1]),islandMat);isl.castShadow=true;isl.receiveShadow=true;harbourGroup.add(isl);
 const box=new T.BoxGeometry(1,1,1),tankGeo=new T.CylinderGeometry(9,9,12,12);
 // triangular prism for the pitched roof: axis along x, apex y=+1, base y=-.5, half-width z=.866
 const prismGeo=new T.CylinderGeometry(1,1,1,3);prismGeo.rotateZ(PI/2);prismGeo.rotateX(-PI/2);
 const mat=(c,r=.9,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m});
 const M={conc:mat('#d3d1c8',.95),wallRed:mat('#a8604a',.9),wallGrey:mat('#b6bbba',.9),wallOlive:mat('#9da084',.9),
  pale:mat('#f0eadc',.88),roofPale:mat('#f1f1e9',.85),roofTin:mat('#d8dcd6',.86),rust:mat('#d25a24',.82,.12),
  hull:mat('#2b3238',.86,.1),dark:mat('#444b4c',.9),tank:mat('#dfe2dd',.88,.05)};
 const add=(geo,m,x,y,z,sx=1,sy=1,sz=1,rz=0,ry=0,parent=harbourGroup)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.z=rz;o.rotation.y=ry;o.castShadow=false;o.receiveShadow=false;parent.add(o);return o};
 // analytic terrain height matching islandGeo (cone profile minus ridge relief) so bases sink 1.5 m below the lowest footprint corner
 const tg=(x,z)=>{
   const R=H_R*1.15,Rw=R*Math.max(.2,(H_H-10)/H_H),a=Math.atan2(z,x),d=Math.hypot(x,z);
   const radMod=1+.07*Math.sin(3*a+H_SEED*1.3)+.04*Math.sin(5*a+H_SEED*2.1)+.025*Math.sin(9*a+H_SEED*3.7);
   if(d>Rw){const shelf=clamp(R*.055,30,65),f=clamp((d-Rw)/shelf,0,1);return -25*f}
   const u=Math.min(1,d/(R*radMod)),prof=H_H*(1-d/R)-10;let y=prof;
   if(prof>0&&d>0){
     const env=Math.pow(Math.sin(u*PI),.72),n1=Math.sin(a*3+H_SEED*2+u*11)+.6*Math.sin(a*7-H_SEED*1.3+u*23)+.35*Math.sin(a*13+H_SEED*4.1-u*17);
     const ridge=.20*env*(.55+.45*Math.sin(2*a+H_SEED+u*5))+.13*env*(.5+.5*n1*.55)+.05*env*(.5+.5*Math.sin(9*a+H_SEED*3-u*9));
     y=prof*(1-clamp(ridge,0,.46));
   }
   return y;
 };
 const sink=(x,z,rx,rz)=>{let y=Infinity;for(const [dx,dz] of [[0,0],[rx,rz],[-rx,rz],[rx,-rz],[-rx,-rz]])y=Math.min(y,tg(x+dx,z+dz));return y-1.5};
 // three large warehouses (16-22 m tall, pale roofs) + two low dark sheds for density
 const bA=sink(-62,-58,30,11);                                 // long pitched-roof shed
 add(box,M.wallRed,-62,bA+8,-58,60,16,22);
 add(prismGeo,M.roofPale,-62,bA+16+2,-58,62,4,12/.866);        // rise 6 m: apex +22, base overlaps wall top
 const bB=sink(66,-66,29,11);                                  // big flat-roof grey warehouse
 add(box,M.wallGrey,66,bB+10,-66,58,20,22);
 add(box,M.roofPale,66,bB+20.8,-66,60,1.8,24);
 const bC=sink(-8,-124,29,10);                                 // seaward central olive warehouse
 add(box,M.wallOlive,-8,bC+10,-124,56,20,20);
 add(box,M.roofTin,-8,bC+20.8,-124,58,1.8,22);
 const s1=sink(-110,6,17,8);add(box,M.dark,-110,s1+5,6,34,10,16);
 const s2=sink(58,26,14,7);add(box,M.dark,58,s2+4.5,26,28,9,14);
 // brick chimney stack beside the grey warehouse (main smoke source)
 const st=sink(86,-44,2.25,2.25);add(box,M.wallRed,86,st+12,-44,4.5,24,4.5);
 // quay + L-shaped breakwater enclosing a visible basin (seaward -z side)
 add(box,M.conc,0,3,-292,260,14,16);                           // quay: top +10, bottom -4
 add(box,M.conc,-135,3,-335.5,14,12,103);                      // west arm running seaward
 add(box,M.conc,-30,3,-380,210,12,14);                         // outer arm curling east, leaving an entrance
 // two piers/jetties reaching from the quay into the basin
 add(box,M.conc,-105,2.5,-310,10,11,52);
 add(box,M.conc,88,2.5,-310,10,11,52);
 // cargo ships: dark hull + pale superstructure near the stern + rust funnel
 const ship=(cx,cz,yaw,L)=>{
   const g=new T.Group();g.position.set(cx,0,cz);g.rotation.y=yaw;harbourGroup.add(g);
   add(box,M.hull,0,2.5,0,L,15,17,0,0,g);                         // top +10, bottom -5
   add(box,M.pale,-L/2+24,17,0,24,14,15,0,0,g);                  // superstructure top +24
   add(box,M.rust,-L/2+15,29.5,0,7,11,7.5,0,0,g);                // funnel top +35
 };
 ship(-20,-311,0,104);                                         // alongside the quay in the basin
 ship(150,-355,-.12,100);                                      // at anchor east of the breakwater
 // tall rust crane near the quay: base + 50 m mast + 30 m jib (~55 m above ground)
 const cb=sink(102,-215,6,6);
 add(box,M.conc,102,cb+2.5,-215,12,5,12);
 add(box,M.rust,102,cb+30,-215,6,50,6);
 add(box,M.rust,114,cb+53,-215,36,4,6);
 // off-white harbour tower with dark band + cap, seaward edge
 const tb=sink(-105,-215,4,4);
 add(box,M.pale,-105,tb+18,-215,9,36,9);
 add(box,M.hull,-105,tb+29,-215,11,4,11);
 add(box,M.dark,-105,tb+37.5,-215,12,3,12);
 // oil tank farm cluster on the east slope (4 pale cylindrical tanks)
 for(const [tx,tz] of [[110,20],[134,42],[100,56],[142,8]]){
   const t=sink(tx,tz,9,9);add(tankGeo,M.tank,tx,t+6,tz);
 }
 // persistent smoke sources: chimney top + two warehouse roof vents (local island coordinates)
 HARBOUR_EMIT.push({x:86,y:st+26,z:-44},{x:-46,y:bA+24.5,z:-58},{x:10,y:bC+23.2,z:-124});
}
const H_RW=H_R*1.15*Math.max(.2,(H_H-10)/H_H);
scene.add(harbourGroup);
ISL.push({m:harbourGroup,bx:HARBOUR_POS.x,bz:HARBOUR_POS.z,r:H_R,h:H_H,Rw:H_RW,str:clamp(.62+H_H/550,.65,1),sw:clamp(H_RW*.16,70,180),fw:clamp(H_RW*.006,3.5,8),phase:1.7});

const puff=canvasTex(128,128,(g,w,h)=>{const gr=g.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.55,'rgba(255,255,255,.75)');gr.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=gr;g.fillRect(0,0,w,h)});
// wispy cauliflower puffs: many soft blobs, then a soft round mask so edges fray
const CPUFF=[0,1,2].map(()=>canvasTex(128,128,(g,w,h)=>{
 for(let i=0;i<80;i++){const a=Math.random()*TAU,rr=Math.pow(Math.random(),.75)*46,x=64+Math.cos(a)*rr,y=64+Math.sin(a)*rr*.8,rad=5+Math.random()*Math.max(4,24-rr*.3);
   const q=g.createRadialGradient(x,y,0,x,y,rad);q.addColorStop(0,'rgba(255,255,255,.34)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.beginPath();g.arc(x,y,rad,0,TAU);g.fill()}
 g.globalCompositeOperation='destination-in';const m=g.createRadialGradient(64,64,16,64,64,63);m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,w,h)}));
const CMAT=['#a7b3c0','#d8e0e8','#ffffff'].map(c=>CPUFF.map(t=>new T.SpriteMaterial({map:t,transparent:true,depthWrite:false,opacity:.82,color:new T.Color(c).multiplyScalar(1.55),fog:true})));
const CLOUDS=[];
for(let i=0;i<28;i++){const g=new T.Group(),B=rnd(190,420),cells=1+Math.floor(Math.random()*2.6),sp=[];
 for(let c=0;c<cells;c++){const cx=rnd(-1,1)*B*1.1,cz=rnd(-1,1)*B*.8,ch=rnd(.75,1.25);
   const layer=(n,yLo,yHi,sLo,sHi,tone,spread)=>{for(let k=0;k<n;k++){const size=B*rnd(sLo,sHi),s=new T.Sprite(CMAT[tone][Math.floor(Math.random()*3)]);
     const base=new T.Vector3(cx+rnd(-1,1)*B*spread,B*rnd(yLo,yHi)*ch,cz+rnd(-1,1)*B*spread*.8),ar=rnd(.62,.85);
     s.position.copy(base);s.scale.set(size,size*ar,1);g.add(s);sp.push({s,base,off:new T.Vector3(),vel:new T.Vector3(),size,ar,thin:0})}};
   layer(2,-.28,-.12,.95,1.3,0,.65);layer(3,-.06,.22,.7,1.05,1,.6);layer(2,.28,.58,.5,.8,2,.42);layer(3,-.12,.5,.24,.4,2,.95)}
 g.userData={b:new T.Vector3(rnd(-.5,.5)*WORLD,rnd(700,2600),rnd(-.5,.5)*WORLD),sp,R:B*2.3,active:false};scene.add(g);CLOUDS.push(g)}
const _cw=new T.Vector3(),_cr=new T.Vector3();let camWhite=0;
// particle emitter injected by sim.js (avoids world <-> sim circular import)
let part=null;
export function setPartEmitter(fn){part=fn}
// planes shove the puffs aside, tear off wisps, and the cloud slowly closes up again
function cloudInteract(dt,planes){
 for(const p of planes)p.inCloud=false;
 let white=0;
 for(const g of CLOUDS){const ud=g.userData,gp=g.position,R2=(ud.R+80)**2;
   const near=planes.filter(p=>!p.gone&&p.pos.distanceToSquared(gp)<R2),camNear=cam.position.distanceToSquared(gp)<R2;
   if(!near.length&&!ud.active&&!camNear)continue;
   let moving=false;
   for(const c of ud.sp){
     c.vel.addScaledVector(c.off,-.12*dt);c.vel.multiplyScalar(Math.exp(-.55*dt));
     for(const p of near){
       _cw.copy(c.base).add(c.off).add(gp).sub(p.pos);const d=_cw.length(),Rr=c.size*.42+16;
       _cr.copy(c.base).add(gp).sub(p.pos);if(_cr.length()<c.size*.4)p.inCloud=true;
       if(d<Rr){const f=1-d/Rr;_cr.copy(_cw).addScaledVector(p.fwd,-_cw.dot(p.fwd));if(_cr.lengthSq()<1e-4)_cr.copy(p.up);_cr.normalize();
         c.vel.addScaledVector(_cr,f*260*dt).addScaledVector(p.vel,f*.7*dt);c.thin=Math.min(.85,c.thin+f*dt*2.5);
         if(Math.random()<f*dt*40)wisp(p)}}
     if(camNear){_cw.copy(c.base).addScaledVector(c.off,.3).add(gp).sub(cam.position);const d=_cw.length(),r=c.size*.44*(1-c.thin*.45);if(d<r)white=Math.max(white,(1-d/r)*2)}
     if(c.thin>0)c.thin=Math.max(0,c.thin-dt*.05);
     c.off.addScaledVector(c.vel,dt);
     if(c.off.lengthSq()>.25||c.vel.lengthSq()>.25||c.thin>0){moving=true;c.s.position.copy(c.base).add(c.off);const sc=c.size*(1-.45*c.thin);c.s.scale.set(sc,sc*c.ar,1)}}
   ud.active=moving}
 camWhite+=(Math.min(1,white)-camWhite)*Math.min(1,dt*5);
 const fogC=scene.fog.color;fogC.copy(HOR).lerp(WHITE,camWhite);scene.fog.density=0.000105*(1-camWhite)+0.03*camWhite;
}
function wisp(p){const side=Math.random()<.5?-1:1;
 const at=_z.set(side*rnd(1,5.5),rnd(-.6,.8),rnd(0,5)).applyQuaternion(p.q).add(p.pos);
 part(at,new T.Vector3(rnd(-4,4),rnd(-2,3),rnd(-4,4)).addScaledVector(p.vel,.12),rnd(7,16),rnd(9,16),rnd(2.2,3.6),'#f3f6f9',false,.55)}
const wrapC=(b,c)=>b+Math.round((c-b)/WORLD)*WORLD;
// ---------- persistent harbour smoke (light grey-white plumes, drifting with the wind) ----------
const H_SMOKE={wind:new T.Vector3(4.2,0,1.4),rise:14.5,life:10,size:13,grow:3,opa:.62,col:'#eef2f1',acc:0,active:false};
const _hs=new T.Vector3(),_hv=new T.Vector3();
// local deterministic RNG so cosmetic harbour smoke never perturbs the gameplay RNG stream
let _smkSeed=0x51f15e;
const smkRand=()=>{_smkSeed=(Math.imul(_smkSeed,1664525)+1013904223)|0;return ((_smkSeed>>>8)&0xffffff)/0x1000000};
function smokePuff(age,ox,oz){
 for(const e of HARBOUR_EMIT){
  const s0=H_SMOKE.size*(.8+smkRand()*.4);
  _hv.set(H_SMOKE.wind.x+(smkRand()-.5)*.8,H_SMOKE.rise+smkRand()*1.4,H_SMOKE.wind.z+(smkRand()-.5)*.8);
  _hs.set(ox+e.x+(smkRand()-.5)*3,e.y,oz+e.z+(smkRand()-.5)*3);
  if(age<=0){part(_hs,_hv,s0,H_SMOKE.grow,H_SMOKE.life,H_SMOKE.col,false,H_SMOKE.opa,0,.04);}
  else{
   const k=(1-Math.exp(-.04*age))/.04;
   const p=part(_hs.set(_hs.x+_hv.x*k,_hs.y+_hv.y*k,_hs.z+_hv.z*k),_hv,s0+H_SMOKE.grow*age,H_SMOKE.grow,Math.max(.25,H_SMOKE.life-age),H_SMOKE.col,false,H_SMOKE.opa,0,.04);
   p.max=H_SMOKE.life;p.m.opacity=H_SMOKE.opa*Math.min(1,(H_SMOKE.life-age)/H_SMOKE.life*1.6);
  }
 }
}
function stepHarbourSmoke(dt,ox,oz){
 if(!H_SMOKE.active){H_SMOKE.active=true;H_SMOKE.acc=0;
  for(let a=H_SMOKE.life/12;a<H_SMOKE.life;a+=H_SMOKE.life/11)smokePuff(a,ox,oz);
 }
 H_SMOKE.acc+=dt;
 while(H_SMOKE.acc>=.56){H_SMOKE.acc-=.56;smokePuff(0,ox,oz)}
}
let _lastWorldT=0;
function updWorld(){
 const cx=cam.position.x,cz=cam.position.z,now=performance.now(),t=now/1000;
 const wdt=_lastWorldT?clamp((now-_lastWorldT)/1000,0,.1):0;_lastWorldT=now;
 sky.position.copy(cam.position);
 for(const g of CLOUDS){const b=g.userData.b,nx=wrapC(b.x,cx),nz=wrapC(b.z,cz);if(nx!==g.position.x||nz!==g.position.z){g.position.set(nx,b.y,nz)}else g.position.y=b.y}
 for(const s of ISL){s.m.position.set(wrapC(s.bx,cx),0,wrapC(s.bz,cz));}
 for(let i=0;i<MAX_ISL;i++){const s=ISL[i],U=shoreU[i].value,V=shoreV[i].value;
   if(!s){U.set(0,0,0,0);V.set(1,.1,0,0);continue}
   U.set(wrapC(s.bx,cx),wrapC(s.bz,cz),s.Rw,s.str);
   V.set(s.sw,s.fw,s.phase,Math.sin(t*.7+s.phase)*s.fw*.45);
 }
 // harbour smoke: only in the harbour mission, while flying, and when the harbour is within ~4 km
 const inFight=(state==='fight'||state==='end')&&mission&&mission.harbour;
 if(inFight) {
  const hx=wrapC(HARBOUR_POS.x,cx),hz=wrapC(HARBOUR_POS.z,cz);
  if(Math.hypot(cx-hx,cz-hz)<4200){if(part&&!paused)stepHarbourSmoke(wdt,hx,hz);}
  else H_SMOKE.active=false;
 }else H_SMOKE.active=false;
 const fp=(PL.gone&&EN)?EN.pos:PL.pos;
 sunL.position.copy(fp).addScaledVector(SUND,320);
 sunL.target.position.copy(fp);sunL.target.updateMatrixWorld();
 fillL.position.copy(cam.position).addScaledVector(AY,3.5);
 fillL.target.position.copy(fp);fillL.target.updateMatrixWorld();
}
function groundH(x,z){let h=0;for(const s of ISL){const ix=wrapC(s.bx,x),iz=wrapC(s.bz,z),d=Math.hypot(x-ix,z-iz);if(d<s.r*1.15)h=Math.max(h,s.h*(1-d/(s.r*1.15))-10)}return h}
export {scene, cam, SUND, sunL, canvasTex, MAX_ISL, shoreU, shoreV, getWaterMat, WORLD, ISL, puff, CLOUDS, camWhite, cloudInteract, wisp, wrapC, updWorld, groundH};
