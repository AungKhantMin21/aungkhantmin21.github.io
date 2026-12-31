import {T,PI,clamp} from './state.js';
import {scene,groundH} from './world.js';
import {sfx} from './audio.js';

// ---------- ground targets: data + procedural low-poly models (shared geometry/materials) ----------
export const GT=[];

const KIND={
 truck:{hp:26,r:3.4,label:'TRUCK'},
 fuel:{hp:18,r:3.6,label:'FUEL'},
 gun:{hp:24,r:3.4,label:'GUN'}
};
const MAX_GT=8;

// shared unit geometries (never disposed; reused by every spawned target)
const BOX=new T.BoxGeometry(1,1,1);
const CYL=new T.CylinderGeometry(1,1,1,10);
// shared materials (3-4 muted palette + one burnt look for wrecks)
const MAT={
 olive:new T.MeshStandardMaterial({color:'#3f4a33',roughness:.9,metalness:.05}),
 canvas:new T.MeshStandardMaterial({color:'#5b5f45',roughness:.92,metalness:0}),
 rust:new T.MeshStandardMaterial({color:'#6b4a2f',roughness:.88,metalness:.08}),
 tan:new T.MeshStandardMaterial({color:'#8a7a5c',roughness:.95,metalness:0}),
 rubber:new T.MeshStandardMaterial({color:'#2a2a2a',roughness:.95,metalness:0}),
 burnt:new T.MeshStandardMaterial({color:'#1b1918',roughness:.98,metalness:0})
};

// fx injected by sim.js (no ground -> sim import, avoids circular imports)
let FX=null;
export function setGroundFx(fx){FX=fx}

function addBox(g,mat,sx,sy,sz,x,y,z,rx=0,ry=0,rz=0,shadow=false){
 const m=new T.Mesh(BOX,mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m;
}
function addCyl(g,mat,rad,len,x,y,z,rx=0,ry=0,rz=0,shadow=false){
 const m=new T.Mesh(CYL,mat);m.scale.set(rad,len,rad);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=shadow;m.receiveShadow=true;g.add(m);return m;
}

// Local models: base sits at y=0 (the group is placed at groundH-0.2 so bases sink 0.2 m).
function buildTruck(){
 const g=new T.Group();
 // olive hull box (5.2 long along Z, 2.2 wide, 2.4 tall body) + cab at front (-Z) + khaki canvas cargo behind
 addBox(g,MAT.olive,2.2,1.2,5.2,0,1.15,0,0,0,0,true);
 addBox(g,MAT.olive,1.9,2.0,1.8,0,1.75,-1.65,0,0,0,true);
 addBox(g,MAT.canvas,1.6,2.0,2.6,0,1.85,1.0,0,0,0,true);
 // 4 dark wheel cylinders r .55 (axis along X)
 for(const wx of[-1.12,1.12])for(const wz of[-1.7,1.7])addCyl(g,MAT.rubber,.55,.42,wx,.55,wz,0,0,PI/2,false);
 return g;
}
function buildFuel(){
 const g=new T.Group();
 // low plank base
 addBox(g,MAT.rust,5.2,.4,5.4,0,.2,0,0,0,0,true);
 // horizontal tank r 1.3, l 5 along X
 addCyl(g,MAT.olive,1.3,5,0,1.75,-1.25,0,0,PI/2,true);
 // 3 oil drums r .9, h 2.4 (rust / olive)
 addCyl(g,MAT.rust,.9,2.4,-1.85,1.6,1.55,0,0,0,true);
 addCyl(g,MAT.olive,.9,2.4,0,1.6,1.55,0,0,0,true);
 addCyl(g,MAT.rust,.9,2.4,1.85,1.6,1.55,0,0,0,true);
 return g;
}
function buildGun(){
 const g=new T.Group();
 // low sandbag ring: 9 tan boxes in a circle r 3.2, h .9
 const N=9;
 for(let i=0;i<N;i++){
  const a=i/N*PI*2;
  addBox(g,MAT.tan,.95,.9,.55,Math.cos(a)*3.2,.45,Math.sin(a)*3.2,0,-a+PI/2,0,true);
 }
 // gun shield, breech and barrel (l 4.5, r .16, pitched up 20 deg toward -Z)
 addBox(g,MAT.olive,2.4,1.3,.24,0,1.2,.55,-.12,0,0,true);
 addBox(g,MAT.olive,.7,.6,1.2,0,1.45,.15,0,0,0,true);
 addCyl(g,MAT.rubber,.16,4.5,0,1.9,-1.05,-(PI/2-PI*20/180),0,0,false);
 return g;
}
const BUILD={truck:buildTruck,fuel:buildFuel,gun:buildGun};

export function spawnTargets(list){
 if(!Array.isArray(list))return;
 for(const it of list){
  if(GT.length>=MAX_GT)break;
  if(!it)continue;
  const kind=KIND[it.kind]?it.kind:'truck',K=KIND[kind];
  const x=+it.x,z=+it.z,gh=groundH(x,z);
  if(!Number.isFinite(x)||!Number.isFinite(z)||gh<2)continue;
  const yaw=+it.yaw||0;
  const model=BUILD[kind]();
  model.position.set(x,gh-.2,z);
  model.rotation.y=yaw;
  scene.add(model);
  GT.push({kind,team:'axis',x,y:gh,z,pos:new T.Vector3(x,gh,z),yaw,r:K.r,hp:K.hp,maxHp:K.hp,dead:false,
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
 _fx.set(gt.x,gt.y+(gt.kind==='fuel'?2.4:2.0),gt.z);
 FX.smokeAt(_fx,true,big);
}
function firePuff(gt){
 if(!FX)return;
 _fx.set(gt.x,gt.y+(gt.kind==='fuel'?2.0:1.5),gt.z);
 FX.fireAt(_fx);
}
function burn(gt,big){
 if(FX){
  FX.explosion(_fx.set(gt.x,gt.y+1.2,gt.z),ZERO);
  if(big){FX.explosion(_fx.set(gt.x,gt.y+2.2,gt.z),ZERO);for(let i=0;i<4;i++){const a=i*1.57;FX.fireAt(_fx.set(gt.x+Math.cos(a)*1.6,gt.y+1.6,gt.z+Math.sin(a)*1.6))}}
 }
 sfx.boom(_fx.set(gt.x,gt.y+1,gt.z));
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
  gt.model.position.y-= .35;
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
