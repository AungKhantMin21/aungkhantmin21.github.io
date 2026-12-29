import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone as skeletonClone} from 'three/addons/utils/SkeletonUtils.js';
import {T,PI,TAU,clamp} from './state.js';
import {renderer} from './renderer.js';
import {scene,canvasTex} from './world.js';

// ---------- aircraft models: real CC-BY GLBs (nose points to -Z, up +Y; contract: {g, prop, wingL, wingR, tailG}) ----------
const maxAniso=(()=>{try{const c=renderer.capabilities;return Math.max(1,Math.min(8,(c&&c.getMaxAnisotropy)?c.getMaxAnisotropy():4))}catch(e){return 4}})();
const SPIT_SCALE=1.135,SPIT_HUB_Y=0.064,SPIT_HUB_Z=3.49;
const BF_SCALE=0.0103,BF_LIFT=130.5;
const bladeMat=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.42,metalness:.35,side:T.DoubleSide,envMapIntensity:.8});
const propDiscTex=canvasTex(256,256,(g,w,h)=>{
 const cx=128,cy=128;
 const gr=g.createRadialGradient(cx,cy,10,cx,cy,124);
 gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.3,'rgba(240,242,240,.03)');
 gr.addColorStop(.68,'rgba(238,240,238,.09)');gr.addColorStop(.9,'rgba(245,244,236,.16)');gr.addColorStop(.985,'rgba(240,238,225,.13)');gr.addColorStop(1,'rgba(240,238,225,0)');
 g.fillStyle=gr;g.beginPath();g.arc(cx,cy,124,0,TAU);g.fill();
 // faint blade ghosts
 for(let b=0;b<3;b++){
   const a0=b*TAU/3;
   for(let k=0;k<5;k++){
     const a=a0+(k-2)*.085;
     g.save();g.translate(cx,cy);g.rotate(a);
     const lg=g.createLinearGradient(0,0,0,-122);lg.addColorStop(0,'rgba(230,232,230,0)');lg.addColorStop(.45,'rgba(230,232,230,.07)');lg.addColorStop(1,'rgba(235,232,220,.02)');
     g.fillStyle=lg;g.beginPath();g.moveTo(-4,-16);g.lineTo(-7,-118);g.lineTo(7,-118);g.lineTo(4,-16);g.closePath();g.fill();g.restore();
   }
   // yellow-ish tip ghost arc
   g.strokeStyle='rgba(228,200,110,.10)';g.lineWidth=9;g.beginPath();g.arc(cx,cy,113,a0-.18,a0+.18);g.stroke();
 }
 for(let i=0;i<70;i++){
   const a=Math.random()*TAU,r0=28+Math.random()*82;
   g.strokeStyle=`rgba(235,238,238,${.03+Math.random()*.055})`;g.lineWidth=1+Math.random()*2;
   g.beginPath();g.arc(cx,cy,r0,a,a+.35+Math.random()*.9);g.stroke();
 }
});
propDiscTex.colorSpace=T.SRGBColorSpace;propDiscTex.anisotropy=maxAniso;
function buildBlade(R){
 const pos=[],col=[],idx=[];
 const NR=9,NC=8,dark=new T.Color('#1c1d1f'),tipCol=new T.Color('#d9b13c');
 const ringPts=[];
 for(let i=0;i<=NR;i++){
   const f=i/NR,r=.15+(R-.15)*f;
   const chord=.19+.13*Math.sin(Math.min(1,f*1.25)*PI)+.03*(1-f);
   const thick=.075*(1-.55*f)+.018;
   const beta=(48-24*f)*PI/180,cu=Math.cos(beta),su=Math.sin(beta);
   const zOff=-.03*f;
   const ring=[];
   for(let j=0;j<NC;j++){
     const phi=j/NC*TAU,a=Math.cos(phi)*chord*.5,b=Math.sin(phi)*thick*.5;
     // chord mostly tangential (X), tilted forward toward -Z by pitch; thickness normal mostly Z
     const px=a*cu+b*su,py=r,pz=a*(-su)+b*cu+zOff;
     ring.push(pos.length/3);
     pos.push(px,py,pz);
     const c=f>.86?tipCol:dark;col.push(c.r,c.g,c.b);
   }
   ringPts.push(ring);
 }
 const addTri=(ia,ib,ic)=>{idx.push(ia,ib,ic)};
 for(let i=0;i<NR;i++)for(let j=0;j<NC;j++){
   const a=ringPts[i][j],b=ringPts[i][(j+1)%NC],c=ringPts[i+1][j],d=ringPts[i+1][(j+1)%NC];
   addTri(a,c,b);addTri(b,c,d);
 }
 // tip cap
 const top=ringPts[NR],cx=0,cy=R,cz=-.03;
 pos.push(cx,cy,cz);col.push(tipCol.r,tipCol.g,tipCol.b);
 const ci=pos.length/3-1;
 for(let j=0;j<NC;j++)addTri(ci,top[j],top[(j+1)%NC]);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));
 g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildSpitSpinner(){
 // spinner front half, local -Z toward the nose; base sits at z=+0.093 (cowl opening), tip at -0.417
 const L=.51;
 const prof=[[.300,0],[.310,.08],[.300,.20],[.270,.36],[.210,.55],[.130,.73],[.050,.89],[.012,.985],[.002,1]];
 const g=new T.LatheGeometry(prof.map(p=>new T.Vector2(p[0],p[1]*L)),20);
 g.rotateX(-PI/2);g.translate(0,0,(SPIT_HUB_Z-3.407)*SPIT_SCALE);
 return g;
}
const spitSpinnerGeo=buildSpitSpinner();
// build a compact sub-geometry from triangle vertex indices, de-quantising all attributes (plain Float32 + Uint32 index)
function makeSubGeometry(srcGeo,tris,matrix){
 const remap=new Map(),order=[];
 const index=new Uint32Array(tris.length);
 for(let i=0;i<tris.length;i++){
   const v=tris[i];let n=remap.get(v);
   if(n===undefined){n=order.length;remap.set(v,n);order.push(v)}
   index[i]=n;
 }
 const out=new T.BufferGeometry();
 for(const name in srcGeo.attributes){
   const src=srcGeo.attributes[name],is=src.itemSize;
   const arr=new Float32Array(order.length*is);
   for(let i=0;i<order.length;i++){
     const oi=order[i];
     for(let c=0;c<is;c++)arr[i*is+c]=src.getComponent(oi,c);
   }
   out.setAttribute(name,new T.BufferAttribute(arr,is));
 }
 out.setIndex(new T.BufferAttribute(index,1));
 if(matrix)out.applyMatrix4(matrix);
 out.computeBoundingBox();out.computeBoundingSphere();
 return out;
}
function allTriIndices(geo){
 const out=[],ix=geo.index;
 if(ix){for(let i=0;i<ix.count;i++)out.push(ix.getX(i))}
 else{const n=geo.attributes.position.count;for(let i=0;i<n;i++)out.push(i)}
 return out;
}
function tuneMat(m,env){if(!m)return;m.envMapIntensity=env;for(const k of ['map','normalMap','roughnessMap','metalnessMap']){const tx=m[k];if(tx){tx.anisotropy=maxAniso;tx.needsUpdate=true}}}
// trim a clip to its t>=start loop segment (Bf 109 FakeFly: keys at 2..3 hold gear-up pose and spin the rotor)
function trimSpinClip(src,start){
 const out=src.clone();out.name=src.name+'_spin';
 for(const tr of out.tracks){
   const times=[],vals=[],n=tr.times.length,stride=tr.values.length/n;
   for(let i=0;i<n;i++){
     if(tr.times[i]>=start-1e-4){
       times.push(Math.max(0,tr.times[i]-start));
       for(let c=0;c<stride;c++)vals.push(tr.values[i*stride+c]);
     }
   }
   if(!times.length){times.push(0);for(let c=0;c<stride;c++)vals.push(tr.values[c])}
   tr.times=new Float32Array(times);tr.values=new Float32Array(vals);
 }
 out.duration=1;out.resetDuration();
 return out;
}
let MODEL_DATA=null;
function getAircraftData(){return MODEL_DATA}
async function loadAircraftModels(){
 if(MODEL_DATA)return MODEL_DATA;
 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 const [spitGLTF,bfGLTF]=await Promise.all([
   loader.loadAsync('laythuye/models/spitfire.glb'),
   loader.loadAsync('laythuye/models/bf109.glb')
 ]);
 // ---- Spitfire Mk.IIa: static 3 meshes; split the merged Plane mesh into body / wingL / wingR / tail ----
 const ss=spitGLTF.scene;ss.updateMatrixWorld(true);
 let planeMesh=null,cabinMesh=null,glassMesh=null;
 ss.traverse(o=>{if(!o.isMesh)return;const n=o.material&&o.material.name;if(n==='Plane')planeMesh=o;else if(n==='Cabin')cabinMesh=o;else if(n==='GLASS')glassMesh=o});
 const pg=planeMesh.geometry,pix=pg.index,ppos=pg.attributes.position;
 const v=new T.Vector3(),vN=ppos.count,wp=new Float32Array(vN*3);
 for(let i=0;i<vN;i++){
   v.set(ppos.getComponent(i,0),ppos.getComponent(i,1),ppos.getComponent(i,2)).applyMatrix4(planeMesh.matrixWorld);
   wp[i*3]=v.x;wp[i*3+1]=v.y;wp[i*3+2]=v.z;
 }
 // measured Plane world bounds (model faces +Z): x ±5.028, y -0.842..1.531, z -3.916..3.855
 const WX=0.47;            // outboard of fuselage half-width ≈0.383; wing roots start at |x|≈0.49
 const WZ0=0.15,WZ1=2.45;  // wing chord range (leading edge z≈2.35, trailing z≈0.198)
 const TZ=-2.55;           // aft of the tailplane break (tailplane leading edge z≈-2.61)
 const PROPZ=3.41;         // spinner/blade cluster ahead of the cowl (cowl ends z≈3.408)
 const tris={body:[],wingL:[],wingR:[],tail:[]};
 const triCount=pix.count/3;
 for(let t=0;t<triCount;t++){
   const ia=pix.getX(t*3),ib=pix.getX(t*3+1),ic=pix.getX(t*3+2);
   const cx=(wp[ia*3]+wp[ib*3]+wp[ic*3])/3,cz=(wp[ia*3+2]+wp[ib*3+2]+wp[ic*3+2])/3;
   if(cz>PROPZ)continue;  // static spinner + blades: split out and replaced by the spinning procedural prop below
   let key='body';
   if(cz<TZ)key='tail';
   else if(cz>WZ0&&cz<WZ1&&Math.abs(cx)>WX)key=cx>0?'wingL':'wingR'; // model faces +Z, so +X is port / left
   tris[key].push(ia,ib,ic);
 }
 const Sx=new T.Matrix4().makeScale(SPIT_SCALE,SPIT_SCALE,SPIT_SCALE),Ry=new T.Matrix4().makeRotationY(PI);
 const Mroot=new T.Matrix4().multiplyMatrices(Sx,Ry);            // model +Z nose -> game -Z nose
 const Mplane=new T.Matrix4().multiplyMatrices(Mroot,planeMesh.matrixWorld);
 const spit={
   bodyGeo:makeSubGeometry(pg,tris.body,Mplane),
   wingLGeo:makeSubGeometry(pg,tris.wingL,Mplane),
   wingRGeo:makeSubGeometry(pg,tris.wingR,Mplane),
   tailGeo:makeSubGeometry(pg,tris.tail,Mplane),
   cabinGeo:makeSubGeometry(cabinMesh.geometry,allTriIndices(cabinMesh.geometry),new T.Matrix4().multiplyMatrices(Mroot,cabinMesh.matrixWorld)),
   glassGeo:makeSubGeometry(glassMesh.geometry,allTriIndices(glassMesh.geometry),new T.Matrix4().multiplyMatrices(Mroot,glassMesh.matrixWorld)),
   planeMat:planeMesh.material,cabinMat:cabinMesh.material,glassMat:glassMesh.material
 };
 tuneMat(spit.planeMat,1.05);tuneMat(spit.cabinMat,1);tuneMat(spit.glassMat,1.1);
 // ---- Bf 109 F-2: skinned millimetre model, nose +X -> rotate to -Z; FakeFly clip gives gear-up + blur blades ----
 const bfRoot=bfGLTF.scene;bfRoot.updateMatrixWorld(true);
 bfRoot.rotation.set(0,PI/2,0);
 bfRoot.scale.setScalar(BF_SCALE);
 bfRoot.position.set(0,BF_LIFT*BF_SCALE,0);     // lift fuselage axis (y≈-130.5 mm) onto the origin
 const seen=new Set();
 bfRoot.traverse(o=>{
   if(!o.isMesh)return;
   const m=o.material;if(m&&!seen.has(m)){seen.add(m);tuneMat(m,m.name==='Glass_Mat'?1.2:.95)}
   o.frustumCulled=false;
   const fx=m&&(m.transparent||m.name==='Glass_Mat'||m.name==='Fake_Blades_Mat');
   o.castShadow=!fx;o.receiveShadow=!fx;
 });
 const flyClip=bfGLTF.animations.find(a=>a.name==='FakeFly')||bfGLTF.animations[0];
 MODEL_DATA={spit,bf:{root:bfRoot,clip:flyClip?trimSpinClip(flyClip,2):null}};
 return MODEL_DATA;
}
function buildSpitfire(D){
 const g=new T.Group();
 const mk=(geo,mat,cast=true,recv=true)=>{const me=new T.Mesh(geo,mat);me.castShadow=cast;me.receiveShadow=recv;return me};
 const body=mk(D.bodyGeo,D.planeMat);
 const wingL=mk(D.wingLGeo,D.planeMat);
 const wingR=mk(D.wingRGeo,D.planeMat);
 const tailG=mk(D.tailGeo,D.planeMat);
 const cabin=mk(D.cabinGeo,D.cabinMat,false,true);
 const glass=mk(D.glassGeo,D.glassMat,false,false);
 g.add(body,wingL,wingR,tailG,cabin,glass);
 // procedural spinning propeller at the nose (original static spinner/blades were split out above)
 const prop=new T.Group();
 prop.position.set(0,SPIT_HUB_Y*SPIT_SCALE,-SPIT_HUB_Z*SPIT_SCALE);
 g.add(prop);
 const spinnerMat=new T.MeshStandardMaterial({color:'#5c6556',roughness:.34,metalness:.42,envMapIntensity:1.05});
 const spinner=mk(spitSpinnerGeo,spinnerMat);prop.add(spinner);
 const hubBack=new T.Mesh(new T.CircleGeometry(.301,20),new T.MeshStandardMaterial({color:'#23261f',roughness:.6,metalness:.3}));
 hubBack.position.z=.094;hubBack.castShadow=false;hubBack.receiveShadow=false;prop.add(hubBack);
 const bladeGeo=buildBlade(1.66);
 for(let i=0;i<3;i++){
   const h=new T.Group();h.rotation.z=i*TAU/3;prop.add(h);
   const b=mk(bladeGeo,bladeMat,true,false);h.add(b);
 }
 const discMat=new T.MeshBasicMaterial({map:propDiscTex,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide,color:new T.Color(1.05,1.05,1.02),fog:false});
 const disc=new T.Mesh(new T.CircleGeometry(1.74,40),discMat);
 disc.position.z=.06;disc.castShadow=false;disc.receiveShadow=false;prop.add(disc);
 g.userData.ctrl={disc};
 scene.add(g);
 return {g,prop,wingL,wingR,tailG};
}
function buildBf109(bf){
 const g=new T.Group();
 const vis=skeletonClone(bf.root);
 g.add(vis);
 const mixer=new T.AnimationMixer(vis);
 let action=null;
 if(bf.clip){action=mixer.clipAction(bf.clip);action.setLoop(T.LoopRepeat,Infinity);action.play();mixer.update(0)}
 const wingL=new T.Object3D(),wingR=new T.Object3D(),tailG=new T.Object3D();
 wingL.userData.noPart=wingR.userData.noPart=tailG.userData.noPart=true;
 const prop=new T.Object3D();
 g.add(wingL,wingR,tailG,prop);
 g.userData.ctrl={is109:true,mixer,action};
 scene.add(g);
 return {g,prop,wingL,wingR,tailG};
}

// visual prop animation (never feeds back into physics): Spitfire blur disc + Bf 109 FakeFly rotor/gear-up clip
function updatePlaneVisual(p,dt){
 const m=p.model;if(!m||!m.g)return;
 const c=m.g.userData.ctrl;if(!c)return;
 if(c.is109){
   const run=!(p.dm&&p.dm.engDead)&&p.fuel>0;
   if(c.action)c.action.timeScale=run?1:.05;
   c.mixer.update(dt);
   return;
 }
 if(c.disc){
   const run=!(p.dm&&p.dm.engDead)&&p.fuel>0;
   const pw=clamp(p.power||p.thr||.8,0,1);
   c.disc.material.opacity=run?(.12+.44*pw):.05;
 }
}

export {maxAniso, loadAircraftModels, getAircraftData, buildSpitfire, buildBf109, updatePlaneVisual};
