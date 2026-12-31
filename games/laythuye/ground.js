import {T,PI,clamp} from './state.js';
import {scene,groundH} from './world.js';
import {sfx} from './audio.js';

// ---------- ground targets: data + procedural low-poly models (shared geometry/materials) ----------
export const GT=[];

// r = hit sphere radius, scale = model scale (local geometry sizes below are pre-scale), sep = footprint radius for spacing
const KIND={
 truck:{hp:26,r:4.8,scale:1.4,sep:4.2,label:'TRUCK'},
 fuel:{hp:18,r:5.8,scale:1.6,sep:5.3,label:'FUEL'},
 gun:{hp:24,r:4.1,scale:1.2,sep:4.6,label:'GUN'}
};
const MAX_GT=8;
const SPREAD=1.15;

// shared unit geometries (never disposed; reused by every spawned target)
const BOX=new T.BoxGeometry(1,1,1);
const CYL=new T.CylinderGeometry(1,1,1,10);
// shared materials: lighter, higher-contrast palette so each silhouette reads against the green slope
const MAT={
 olive:new T.MeshStandardMaterial({color:'#b8ab7a',roughness:.84,metalness:.03}),   // light olive-khaki truck hull / gun shield
 cab:new T.MeshStandardMaterial({color:'#d0c18d',roughness:.84,metalness:.02}),     // pale khaki cab
 canvas:new T.MeshStandardMaterial({color:'#f3e3a8',roughness:.86,metalness:0}),    // bright khaki cargo canvas
 plank:new T.MeshStandardMaterial({color:'#7a5c3a',roughness:.9,metalness:0}),      // fuel dump base
 rust:new T.MeshStandardMaterial({color:'#c45133',roughness:.78,metalness:.12}),    // rust-red drums
 steel:new T.MeshStandardMaterial({color:'#a9b7c2',roughness:.55,metalness:.25}),   // steel drum / tank bands
 pale:new T.MeshStandardMaterial({color:'#f1eddd',roughness:.78,metalness:.05}),    // pale tank / pale sandbags
 tan:new T.MeshStandardMaterial({color:'#e6d39e',roughness:.92,metalness:0}),       // pale tan sandbags
 rubber:new T.MeshStandardMaterial({color:'#1e1f1c',roughness:.9,metalness:.08}),   // wheels / dark barrel
 burnt:new T.MeshStandardMaterial({color:'#1b1918',roughness:.98,metalness:0})
};
// lift shaded sides a little so the palette still reads against the slope in afternoon light
for(const k in MAT){if(k!=='burnt'){MAT[k].emissive.copy(MAT[k].color);MAT[k].emissiveIntensity=.22}}

// fx injected by sim.js (no ground -> sim import, avoids circular imports)
let FX=null;
export function setGroundFx(fx){FX=fx}

function addBox(g,mat,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0,shadow=false){
 const m=new T.Mesh(BOX,mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m;
}
function addCyl(g,mat,rad,len,x,y,z,rx=0,ry=0,rz=0,shadow=false){
 const m=new T.Mesh(CYL,mat);m.scale.set(rad,len,rad);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m;
}

// Local models: base sits at y=0 (the group is placed at groundH-0.2 so bases sink 0.2 m), then scaled per kind.
function buildTruck(){
 const g=new T.Group();
 // olive hull (5.2 long along Z), lighter cab at front (-Z), bright khaki canvas cargo behind
 addBox(g,MAT.olive,2.2,1.2,5.2,0,1.15,0,0,0,0,true);
 addBox(g,MAT.cab,1.9,2.0,1.8,0,1.75,-1.65,0,0,0,true);
 addBox(g,MAT.canvas,2.05,2.0,2.6,0,1.95,1.0,0,0,0,true);
 // dark windscreen strip so the cab reads at distance
 addBox(g,MAT.rubber,1.45,.55,.1,0,2.15,-2.58,0,0,0,false);
 // 4 dark wheel cylinders r .55 (axis along X)
 for(const wx of[-1.12,1.12])for(const wz of[-1.7,1.7])addCyl(g,MAT.rubber,.55,.42,wx,.55,wz,0,0,PI/2,false);
 return g;
}
function buildFuel(){
 const g=new T.Group();
 // low plank base
 addBox(g,MAT.plank,5.2,.4,5.4,0,.2,0,0,0,0,true);
 // pale horizontal tank r 1.3, l 5 along X with steel bands
 addCyl(g,MAT.pale,1.3,5,0,1.75,-1.25,0,0,PI/2,true);
 addCyl(g,MAT.steel,1.34,.28,-1.5,1.75,-1.25,0,0,PI/2,false);
 addCyl(g,MAT.steel,1.34,.28,1.5,1.75,-1.25,0,0,PI/2,false);
 // 3 oil drums r .9, h 2.4 (rust-red / steel / rust-red)
 addCyl(g,MAT.rust,.9,2.4,-1.85,1.6,1.55,0,0,0,true);
 addCyl(g,MAT.steel,.9,2.4,0,1.6,1.55,0,0,0,true);
 addCyl(g,MAT.rust,.9,2.4,1.85,1.6,1.55,0,0,0,true);
 return g;
}
function buildGun(){
 const g=new T.Group();
 // low pale sandbag ring: 9 boxes in a circle r 3.2, h .9 (alternating pale/tan)
 const N=9;
 for(let i=0;i<N;i++){
  const a=i/N*PI*2;
  addBox(g,i%2?MAT.tan:MAT.pale,.95,.9,.55,Math.cos(a)*3.2,.45,Math.sin(a)*3.2,0,-a+PI/2,0,true);
 }
 // olive gun shield, steel breech and dark barrel (l 4.5, r .16, pitched up 20 deg toward -Z)
 addBox(g,MAT.olive,2.4,1.3,.24,0,1.2,.55,-.12,0,0,true);
 addBox(g,MAT.steel,.7,.6,1.2,0,1.45,.15,0,0,0,true);
 addCyl(g,MAT.rubber,.24,5.0,0,1.95,-1.2,-(PI/2-PI*20/180),0,0,false);
 return g;
}
const BUILD={truck:buildTruck,fuel:buildFuel,gun:buildGun};

export function spawnTargets(list){
 if(!Array.isArray(list))return;
 const planned=[];
 for(const it of list){
  if(planned.length>=MAX_GT-GT.length)break;
  if(!it)continue;
  const kind=KIND[it.kind]?it.kind:'truck';
  const x=+it.x,z=+it.z,gh=groundH(x,z);
  if(!Number.isFinite(x)||!Number.isFinite(z)||gh<2)continue;
  planned.push({kind,x,z,yaw:+it.yaw||0});
 }
 if(!planned.length)return;
 // spread the target cluster slightly around its centroid for the larger silhouettes
 if(planned.length>1){
  let cx=0,cz=0;for(const p of planned){cx+=p.x;cz+=p.z}cx/=planned.length;cz/=planned.length;
  for(const p of planned){p.x=cx+(p.x-cx)*SPREAD;p.z=cz+(p.z-cz)*SPREAD}
 }
 // footprint separation guard: push any overlapping pair apart along their centre line
 for(let iter=0;iter<4;iter++){
  let moved=false;
  for(let i=0;i<planned.length;i++)for(let j=i+1;j<planned.length;j++){
   const a=planned[i],b=planned[j],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
   const minD=KIND[a.kind].sep+KIND[b.kind].sep+1.5;
   if(d<minD){
    const ux=d>1e-4?dx/d:1,uz=d>1e-4?dz/d:0,push=(minD-d)*.5;
    a.x-=ux*push;a.z-=uz*push;b.x+=ux*push;b.z+=uz*push;moved=true;
   }
  }
  if(!moved)break;
 }
 for(const p of planned){
  const gh=groundH(p.x,p.z);
  if(gh<2)continue;
  const K=KIND[p.kind];
  const model=BUILD[p.kind]();
  model.position.set(p.x,gh-.2,p.z);
  model.rotation.y=p.yaw;
  model.scale.setScalar(K.scale);
  scene.add(model);
  GT.push({kind:p.kind,team:'axis',x:p.x,y:gh,z:p.z,pos:new T.Vector3(p.x,gh,p.z),yaw:p.yaw,r:K.r,scale:K.scale,hp:K.hp,maxHp:K.hp,dead:false,
   burnT:0,smokeT:0,model,fxT:0,smT:0});
 }
}

export function resetGround(){
 for(const gt of GT){if(gt.model)scene.remove(gt.model)}
 GT.length=0;
}

// ---------- damage / death ----------
const _fx=new T.Vector3();
const ZERO=new T.Vector3(0,0,0);
function smokePuff(gt,big){
 if(!FX)return;
 const sc=gt.scale||1;
 _fx.set(gt.x,gt.y+(gt.kind==='fuel'?2.4:2.1)*sc,gt.z);
 FX.smokeAt(_fx,true,big);
}
function firePuff(gt){
 if(!FX)return;
 const sc=gt.scale||1;
 _fx.set(gt.x,gt.y+(gt.kind==='fuel'?2.0:1.5)*sc,gt.z);
 FX.fireAt(_fx);
}
function burn(gt,big){
 const sc=gt.scale||1;
 if(FX){
  FX.explosion(_fx.set(gt.x,gt.y+1.2*sc,gt.z),ZERO);
  if(big){FX.explosion(_fx.set(gt.x,gt.y+2.2*sc,gt.z),ZERO);for(let i=0;i<4;i++){const a=i*1.57;FX.fireAt(_fx.set(gt.x+Math.cos(a)*1.6*sc,gt.y+1.6*sc,gt.z+Math.sin(a)*1.6*sc))}}
 }
 sfx.boom(_fx.set(gt.x,gt.y+1*sc,gt.z));
}

export function damageGT(gt,power){
 if(!gt||gt.dead)return false;
 gt.hp-=power;
 if(gt.hp>0)return false;
 gt.hp=0;gt.dead=true;
 // burnt look: darken every mesh via the shared burnt material, tilt the wreck and sink it
 if(gt.model){
  gt.model.traverse(o=>{if(o.isMesh)o.material=MAT.burnt});
  gt.model.rotation.z=gt.kind==='truck'?.16:.1;
  gt.model.position.y-=.35*(gt.scale||1);
 }
 gt.burnT=12;gt.smokeT=45;gt.fxT=0;gt.smT=0;
 burn(gt,gt.kind==='fuel');
 return true;
}

// shared ground-entity hit test: segment prev->pos vs sphere (gt.pos, gt.r) for enemy-team live targets
const _res={gt:null,killed:false};
export function hitGround(b){
 if(!GT.length||!b||!b.own)return null;
 for(const gt of GT){
  if(gt.dead||gt.team===b.own.team)continue;
  const sx=b.pos.x-b.prev.x,sy=b.pos.y-b.prev.y,sz=b.pos.z-b.prev.z;
  const fx=gt.pos.x-b.prev.x,fy=gt.pos.y-b.prev.y,fz=gt.pos.z-b.prev.z;
  const l2=sx*sx+sy*sy+sz*sz;
  const t=l2>0?clamp((fx*sx+fy*sy+fz*sz)/l2,0,1):0;
  const dx=b.prev.x+sx*t-gt.pos.x,dy=b.prev.y+sy*t-gt.pos.y,dz=b.prev.z+sz*t-gt.pos.z;
  if(dx*dx+dy*dy+dz*dz<=gt.r*gt.r){
   _res.gt=gt;_res.killed=damageGT(gt,b.g.pw);return _res;
  }
 }
 return null;
}

// ---------- per-frame FX only (burning wrecks) ----------
export function stepGround(dt){
 if(!GT.length||!FX)return;
 for(const gt of GT){
  if(!gt.dead)continue;
  if(gt.burnT>0){
   gt.burnT-=dt;gt.fxT-=dt;
   if(gt.fxT<=0){
    gt.fxT=.08;
    firePuff(gt);
    if(gt.kind==='fuel'&&Math.random()<.5)firePuff(gt);
    smokePuff(gt,Math.random()<.35);
   }
  }
  if(gt.smokeT>0){
   gt.smokeT-=dt;gt.smT-=dt;
   if(gt.smT<=0){gt.smT=gt.burnT>0?.24:.5;smokePuff(gt,false)}
  }
 }
}
