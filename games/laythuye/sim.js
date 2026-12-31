import {T,PI,TAU,G,clamp,rnd,PL,EN,callsign,rank,state,GTOLS,gTolSel,AI,AC,mission,setEN,setAI,AX,AY,AZ,DOWN,_q,_v,_v2,_v3,_z} from './state.js';
import {WING_HP,TAIL_HP,FUS_HP,ENG_HP} from './data/planes.js';
import {quality} from './renderer.js';
import {scene,cam,puff,canvasTex,cloudInteract,groundH,setPartEmitter} from './world.js';
import {sfx} from './audio.js';
import {aiThink,pickTarget,bomberThink,wingmanThink,squadWingmanThink,squadLeaderThink,wingOrder} from './ai.js';
import {playerInput} from './input.js';
import {finishMission} from './main.js';
import {evaluateMission,missionEvent} from './missions.js';
import {tickRadio} from './radio.js';
import {GT,hitGround,stepGround,setGroundFx} from './ground.js';

// ---------- shared duel state (live bindings; cross-module writes go through setters) ----------
let kick=0,hitMark=0,jamMsg=0,oilScreen=0,drawKind='',hitLog=[],msgs=[],escapeT=0,bingoSaid=false,fightT=0,merged=false,minDist=1e9,endT=0,outcome=null,outcomeWhy='',banner=null,hitFlash=0,shake=0,warnT=0;

// ---------- particles, bullets ----------
const sparkTex=canvasTex(64,64,(g)=>{
 const gr=g.createRadialGradient(32,32,0,32,32,31);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);
 for(const [x1,y1,x2,y2] of [[32,2,32,62],[2,32,62,32]]){const lg=g.createLinearGradient(x1,y1,x2,y2);lg.addColorStop(0,'rgba(255,255,255,0)');lg.addColorStop(.5,'rgba(255,255,255,.5)');lg.addColorStop(1,'rgba(255,255,255,0)');g.strokeStyle=lg;g.lineWidth=2;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()}
});
const PARTS=[];
const partBudget=Math.max(180,Math.round(620*quality.particles));
for(let i=0;i<partBudget;i++){
 const mN=new T.SpriteMaterial({map:puff,transparent:true,depthWrite:false,blending:T.NormalBlending});
 const mA=new T.SpriteMaterial({map:sparkTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const s=new T.Sprite(mN);s.visible=false;scene.add(s);PARTS.push({s,mN,mA,m:mN,life:0});
}
let pIdx=0;
function part(pos,vel,size,grow,life,color,add,opa=1,grav=0,drag=1.2){const p=PARTS[pIdx=(pIdx+1)%PARTS.length];p.grav=grav;p.drag=drag;
 p.s.visible=true;p.s.position.copy(pos);p.vel=(p.vel||new T.Vector3()).copy(vel);p.size=size;p.grow=grow;p.life=p.max=life;p.opa=opa;
 p.m=add?p.mA:p.mN;p.s.material=p.m;
 p.m.color.set(color);if(add)p.m.color.multiplyScalar(2.3);p.m.opacity=opa;p.s.scale.set(size,size,1);return p}
// expanding foam rings for water splashes
const RINGS=[];
const splashRingGeo=new T.RingGeometry(1,1.14,40,2);
for(let i=0;i<14;i++){const m=new T.Mesh(splashRingGeo,new T.MeshBasicMaterial({color:new T.Color(1.35,1.45,1.5),transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide,fog:true}));
 m.rotation.x=-PI/2;m.visible=false;scene.add(m);RINGS.push({m,t:0,max:1,s0:1,s1:2,o:1,stopped:true})}
let rIdx=0;
function foamRing(pos,big){const r=RINGS[rIdx=(rIdx+1)%RINGS.length];r.m.visible=true;r.m.position.set(pos.x,.45,pos.z);r.t=0;r.max=big?2.2:1.0;r.s0=big?5:1.2;r.s1=big?36:9;r.o=big?.85:.45;r.m.scale.setScalar(r.s0);r.m.material.opacity=r.o;r.stopped=false}
function stepParts(dt){
 for(const p of PARTS){if(p.life<=0)continue;p.life-=dt;if(p.life<=0){p.s.visible=false;continue}
   p.s.position.addScaledVector(p.vel,dt);p.vel.multiplyScalar(Math.exp(-(p.drag??1.2)*dt));if(p.grav)p.vel.y-=p.grav*dt;p.size+=p.grow*dt;p.s.scale.set(p.size,p.size,1);p.m.opacity=p.opa*Math.min(1,p.life/p.max*1.6)}
 for(const r of RINGS){if(r.stopped)continue;r.t+=dt;const k=Math.min(1,r.t/r.max);if(k>=1){r.m.visible=false;r.stopped=true;continue}
   const s=r.s0+(r.s1-r.s0)*(1-(1-k)*(1-k));r.m.scale.setScalar(s);r.m.material.opacity=r.o*(1-k)}
}
function smokeAt(pos,dark,big){part(pos,_z.set(rnd(-2,2),rnd(1,4),rnd(-2,2)),big?rnd(6,10):rnd(3,5),big?9:5,big?3:2.2,dark?'#2d2a28':'#9c9c9c',false,.75)}
function fireAt(pos){part(pos,_z.set(rnd(-3,3),rnd(-3,3),rnd(-3,3)),rnd(2.5,4.5),3,.35,Math.random()<.5?'#ffb347':'#ff7a2a',true,.95)}
function explosion(pos,vel){part(pos,_z.copy(vel).multiplyScalar(.3),30,60,.35,'#fff1c0',true);
 for(let i=0;i<22;i++)part(pos,_z.set(rnd(-1,1),rnd(-1,1),rnd(-1,1)).normalize().multiplyScalar(rnd(10,45)).addScaledVector(vel,.3),rnd(5,10),8,rnd(.5,1.1),Math.random()<.5?'#ffb347':'#ff6a20',true);
 for(let i=0;i<14;i++)part(pos,_z.set(rnd(-1,1),rnd(-.5,1),rnd(-1,1)).normalize().multiplyScalar(rnd(5,22)).addScaledVector(vel,.2),rnd(8,14),12,rnd(2.5,4.5),'#2b2826',false,.85)}
function splash(pos,big){for(let i=0;i<(big?26:4);i++)part(_z.set(pos.x+rnd(-3,3)*(big?3:1),1,pos.z+rnd(-3,3)*(big?3:1)),new T.Vector3(rnd(-6,6),rnd(big?20:6,big?55:14),rnd(-6,6)),big?rnd(8,16):rnd(2,4),big?10:3,big?1.6:.6,'#f2f8fb',false,.9);
 foamRing(pos,big)}
const TGEO={big:new T.BoxGeometry(.3,.3,10),small:new T.BoxGeometry(.15,.15,8)};
const tm=(c,k)=>{const m=new T.MeshBasicMaterial({color:c,transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false,fog:false});m.color.multiplyScalar(k);return m};
const TMAT={hisp:tm('#ffc070',3.4),'303':tm('#fff2a0',3.6),mg151:tm('#ffe3c8',3.7),mg131:tm('#ff7a50',3.8)};
const BUL=[];for(let i=0;i<340;i++){const m=new T.Mesh(TGEO.small,TMAT['303']);m.visible=false;scene.add(m);BUL.push({m,pos:new T.Vector3(),prev:new T.Vector3(),vel:new T.Vector3(),life:0,own:null,g:null,vis:false})}
let bIdx=0;
function bullet(pos,vel,own,g,vis){const b=BUL[bIdx=(bIdx+1)%BUL.length];b.pos.copy(pos);b.prev.copy(pos);b.vel.copy(vel);b.life=2.1;b.own=own;b.g=g;b.vis=vis;
 if(vis){b.m.geometry=g.pw>=10?TGEO.big:TGEO.small;b.m.material=TMAT[g.type];b.m.visible=true}else b.m.visible=false}
// ---------- bombs (finned drop bombs, pooled once; nose +Z so lookAt aims the nose along velocity) ----------
const BOMBS=[];
{
 const bodyGeo=new T.CylinderGeometry(.22,.22,1.5,8);bodyGeo.rotateX(PI/2);
 const finA=new T.BoxGeometry(.62,.04,.5),finB=new T.BoxGeometry(.04,.62,.5);
 const bodyMat=new T.MeshStandardMaterial({color:'#3d4232',roughness:.8,metalness:.25});
 const finMat=new T.MeshStandardMaterial({color:'#2a2e2a',roughness:.7,metalness:.3});
 for(let i=0;i<24;i++){
  const g=new T.Group();
  const b=new T.Mesh(bodyGeo,bodyMat);g.add(b);
  const f1=new T.Mesh(finA,finMat);f1.position.z=-.62;g.add(f1);
  const f2=new T.Mesh(finB,finMat);f2.position.z=-.62;g.add(f2);
  g.visible=false;scene.add(g);
  BOMBS.push({m:g,pos:new T.Vector3(),vel:new T.Vector3(),live:false,t:0});
 }
}
let bombIdx=0;
let harbourHP=0,harbourHits=[],harbourFxT=0,harbourFxI=0;
function resetHarbour(h){harbourHP=h?h.hp:0;harbourHits.length=0;harbourFxT=0;harbourFxI=0}
function bombsLive(){let n=0;for(const b of BOMBS)if(b.live)n++;return n}
function spawnBomb(pos,vel){const b=BOMBS[bombIdx=(bombIdx+1)%BOMBS.length];b.pos.copy(pos);b.vel.copy(vel);b.live=true;b.t=0;b.m.visible=true;b.m.position.copy(pos);b.m.lookAt(_bt.copy(pos).add(vel))}
const _bt=new T.Vector3(),_bi=new T.Vector3();
function stepBombs(dt){
 for(const b of BOMBS){
  if(!b.live)continue;b.t+=dt;b.vel.y-=G*dt;b.pos.addScaledVector(b.vel,dt);
  const gh=groundH(b.pos.x,b.pos.z);
  if(b.pos.y<=gh+.4||b.pos.y<=.2){
   const water=gh<1;
   _bi.set(b.pos.x,water?0:gh,b.pos.z);
   b.live=false;b.m.visible=false;
   explosion(_bi,b.vel);sfx.boom(_bi);if(water)splash(_bi,true);
   const hb=mission&&mission.harbour;
   if(hb&&Math.hypot(_bi.x-hb.x,_bi.z-hb.z)<=hb.r){
    harbourHP=Math.max(0,harbourHP-hb.bombDamage);
    harbourHits.push({x:_bi.x,y:_bi.y,z:_bi.z});if(harbourHits.length>12)harbourHits.shift();
    msg(`HARBOUR HIT · ${Math.round(harbourHP/hb.hp*100)}%`);
   }
   continue;
  }
  b.m.position.copy(b.pos);b.m.lookAt(_bt.copy(b.pos).add(b.vel));
 }
}
// time of flight with air drag: distance s(t)=v/c*(1-e^-ct)
function tofFor(g,dist){const k=dist*g.drag/g.v;return k<.95?-Math.log(1-k)/g.drag:dist/(g.v*.35)}
// ---------- flight model ----------
function basis(p){p.fwd.set(0,0,-1).applyQuaternion(p.q);p.up.set(0,1,0).applyQuaternion(p.q);p.right.set(1,0,0).applyQuaternion(p.q)}
// Real-world reference data (see notes in reply): Spitfire Mk Vb 2x Hispano 20mm (60 rpg, ~650 rpm, ~860 m/s) + 4x .303 Browning (350 rpg, ~1150 rpm, ~745 m/s), 386 L fuel.
// Bf 109 G-6: 1x MG 151/20 (200 rds, ~700 rpm) + 2x MG 131 13mm (300 rpg, ~900 rpm), 400 L fuel.
// Damage "power" per round from Williams & Gustin relative destructiveness: .303=1, 13mm=3.2, 20mm HE=18-20.
function mkAir(model,spec){return{model,spec,pos:new T.Vector3(),q:new T.Quaternion(),vel:new T.Vector3(),fwd:new T.Vector3(),up:new T.Vector3(),right:new T.Vector3(),
 speed:135,sink:0,thr:.9,in:{pitch:0,roll:0,yaw:0},dead:false,gone:false,stall:false,g:1,gTol:5.6,bl:0,out:false,cd:0,fx:0,fx2:0,fx3:0,spin:0,shots:0,hits:0,
 heat:0,jam:false,guns:[],dm:null,fuel:100,leak:0,taken:0,power:1,bailT:6}}
function resetAir(p,fuel){
 p.dm={wing:[WING_HP,WING_HP],tail:TAIL_HP,fus:FUS_HP,eng:ENG_HP,cool:0,coolVol:1,oil:0,oilVol:1,temp:92,holes:[],fire:0,pilot:0,ail:[1,1],elev:1,rud:1,
   wingOff:[false,false],tailOff:false,engDead:false,log:{},why:''};
 p.fuel=fuel;p.leak=0;p.guns=p.spec.guns.map(g=>({...g,left:g.ammo,cd:Math.random()*.04,jam:false,n:0}));p.bl=0;p.out=false;p.taken=0;p.bailed=false;p.disabled=false;
 const m=p.model;m.wingL.visible=m.wingR.visible=m.tailG.visible=true;m.g.visible=true}
function fly(p,dt){
 const S=p.spec,dm=p.dm,v=Math.max(p.speed,1),h=Math.max(0,p.pos.y),rho=Math.exp(-h/9500);
 const wf0=Math.max(0,dm.wing[0])/WING_HP,wf1=Math.max(0,dm.wing[1])/WING_HP,wF=(wf0+wf1)/2;
 const vs=S.vs/Math.sqrt(rho)*(1+(1-wF)*.35);
 const lift=clamp((v/vs)**2,0,1);p.stall=v<vs*1.05;
 const availG=Math.max(.3,(v/vs)**2*(.55+.45*wF));
 const ctl=p.out?0:1;
 const gCmd=(p.in.pitch>=0?p.in.pitch*8:p.in.pitch*3.5)*ctl;
 const heavy=clamp(1-(v-175)/130,.4,1);                       // controls stiffen at high speed
 const gUse=clamp(gCmd*heavy,-availG*.5,availG)*(dm.tailOff?0:Math.max(.15,dm.elev));
 const pr=gUse*G/Math.max(v,25)*(p.stall?.4:1);
 const rc=clamp(v/45,.25,1)*clamp(1-(v-160)/170,.35,1);         // ailerons weak when slow, heavy when fast
 let rr=p.in.roll*ctl*S.roll*rc*(dm.ail[0]+dm.ail[1])/2*(p.stall?.5:1)+(wf0-wf1)*1.1*clamp(v/110,.3,1.4);
 if(dm.tailOff)rr+=.9;
 const yr=p.in.yaw*ctl*.35*dm.rud+(dm.tailOff?.7:0);
 _q.setFromAxisAngle(AX,pr*dt);p.q.multiply(_q);
 _q.setFromAxisAngle(AZ,-rr*dt);p.q.multiply(_q);
 _q.setFromAxisAngle(AY,-yr*dt);p.q.multiply(_q);
 p.q.normalize();basis(p);
 const gp=_v.set(0,-G,0);gp.addScaledVector(p.fwd,-gp.dot(p.fwd));gp.addScaledVector(p.up,G*Math.max(0,p.up.y)*lift*Math.min(1,.5+.5*wF));
 const a=gp.length();if(a>1e-4){_v2.crossVectors(p.fwd,gp).normalize();_q.setFromAxisAngle(_v2,a/Math.max(v,30)*dt);p.q.premultiply(_q)}
 if(p.stall){_v2.crossVectors(p.fwd,DOWN);if(_v2.lengthSq()>1e-6){_v2.normalize();_q.setFromAxisAngle(_v2,(1.25-lift)*1.1*dt);p.q.premultiply(_q)}}
 p.q.normalize();basis(p);
 p.g=gUse+Math.max(0,p.up.y)*lift;
 // propeller thrust from engine power (W/kg), supercharger holds power to ~5 km
 const run=!dm.engDead&&p.fuel>0;
 const derate=dm.temp>125?clamp(1-(dm.temp-125)/18,0,1):1;
 const altF=h<5200?1:Math.exp(-(h-5200)/7000);
 const pw=run?S.P*p.thr*altF*derate*(.45+.55*Math.max(0,dm.eng)/ENG_HP):0;
 p.power=run?p.thr*derate:0;
 const thrust=Math.min(pw/Math.max(v,30),10*(run?p.thr:0));
 const comp=v>205?1+((v-205)/32)**2:1;                           // compressibility drag in steep dives
 const drag=S.cd*rho*v*v*comp*(1+(1-wF)*.7)+1000*p.g*p.g/(rho*v*v+1); // parasite + induced drag (turning bleeds speed)
 p.speed=Math.max(15,p.speed+(thrust-drag-G*p.fwd.y-(p.recoil||0))*dt);p.recoil=0;
 p.sink=p.sink*Math.exp(-1.8*dt)+(1-lift)*G*dt;
 p.vel.copy(p.fwd).multiplyScalar(p.speed);p.vel.y-=p.sink;
 p.pos.addScaledVector(p.vel,dt);
}
// ---------- aim assist (player only) ----------
// Anchored on the bandit aircraft itself (not the lead pip): sight on/near the plane
// body gets a modest bend toward the lead-corrected intercept; sight off the plane gets nothing.
const AIM_ASSIST={
 on:true,
 rangeFull:350,   // m — full strength inside this
 rangeZero:900,   // m — no assist beyond
 coneFull:0.03,   // rad (~1.7°) — full strength inside this offset beyond the aircraft silhouette edge
 coneZero:0.11,   // rad (~6.3°) — no assist beyond this offset beyond the silhouette edge
 bodyHalf:6.0,    // m — half wingspan used to estimate the aircraft's apparent size
 bodyMin:0.03,    // rad — clamp for apparent-radius allowance (~1.7°)
 bodyMax:0.14,    // rad — clamp for apparent-radius allowance (~8°)
 maxBlend:0.7,    // at most 70% of the way from the bullet direction to the lead point (never 1)
 dispScale:0.8    // slightly less random dispersion while assisting
};
const _aaAim=new T.Vector3(),_aaDir=new T.Vector3(),_aaTo=new T.Vector3();
const NO_TARGET={pos:new T.Vector3(),vel:new T.Vector3(),fwd:new T.Vector3(0,0,-1),speed:0,dead:true};
let designatedT=0;
function refreshDesignated(){
 if(!PL||!PL.team){setEN(null);setAI(null);return}
 let best=null,bd=Infinity;
 for(const e of AC){
   const p=e.p;if(e.team===PL.team||p.dead||p.gone)continue;
   const d=PL.pos.distanceToSquared(p.pos);
   if(d<bd||(d===bd&&(!best||e.id<best.id))){best=e;bd=d}
 }
 const np=best?best.p:null;
 if(EN!==np){setEN(np);setAI(best?best.ai:null)}
 if(PL.ac)PL.ac.target=best;
}
function aimAssistWeight(p,g,o){
 if(!AIM_ASSIST.on||p!==PL||!EN||EN.dead||EN.gone)return 0;
 const dist=EN.pos.distanceTo(p.pos);
 if(dist>=AIM_ASSIST.rangeZero)return 0;
 const offBody=p.fwd.angleTo(_aaTo.subVectors(EN.pos,p.pos));
 const rBody=clamp(Math.atan(AIM_ASSIST.bodyHalf/Math.max(dist,1)),AIM_ASSIST.bodyMin,AIM_ASSIST.bodyMax);
 const off=Math.max(0,offBody-rBody);
 if(off>=AIM_ASSIST.coneZero)return 0;
 const tof=tofFor(g,dist);
 _aaAim.copy(EN.pos).addScaledVector(_aaDir.subVectors(EN.vel,p.vel),tof);
 _aaAim.y+=.5*G*tof*tof;
 _aaDir.subVectors(_aaAim,o).normalize();
 const s=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
 return s(AIM_ASSIST.rangeZero,AIM_ASSIST.rangeFull,dist)*s(AIM_ASSIST.coneZero,AIM_ASSIST.coneFull,off);
}
let sndGun=0,sndMg=0,sndE=0,sndHit=0;
function runGuns(p,trigger,dt,err){
 for(const g of p.guns){
   if(!trigger||g.jam||g.left<=0){g.cd=Math.max(0,g.cd-dt);continue}
   g.cd-=dt;while(g.cd<=0&&g.left>0){g.cd+=1/g.rof;g.left-=g.mult;fireRound(p,g,err)}}
}
function fireRound(p,g,err){
 const o=_v.set(g.off[0],g.off[1],g.off[2]).applyQuaternion(p.q).add(p.pos);
 const d=g.conv?_v2.copy(p.fwd).multiplyScalar(g.conv).add(p.pos).sub(o).normalize():_v2.copy(p.fwd);
 const aw=aimAssistWeight(p,g,o);
 const e=(err+.0012)*(aw>0?AIM_ASSIST.dispScale:1);d.x+=rnd(-e,e);d.y+=rnd(-e,e);d.z+=rnd(-e,e);d.normalize();
 if(aw>0)d.lerp(_aaDir,AIM_ASSIST.maxBlend*aw).normalize();
 g.n++;const vis=g.n%g.trace===0;
 bullet(o,_v3.copy(d).multiplyScalar(g.v).add(p.vel),p,g,vis);p.shots+=g.mult;
 p.recoil=(p.recoil||0)+g.recoil*60;
 const near=p===PL||p.pos.distanceTo(cam.position)<900;
 if(near){const mf=_v3.copy(o).addScaledVector(p.fwd,1.8),big=g.pw>=10;
   part(mf,p.vel,big?rnd(2,2.8):rnd(1,1.5),5,.06,'#ffd88a',true,.9);if(big)part(mf,p.vel,rnd(.8,1.1),0,.04,'#ffffff',true,1);
   if(Math.random()<.5)part(o,_z.copy(p.vel).multiplyScalar(.15),rnd(.8,1.4),5,rnd(.5,.9),'#c9c9c9',false,.3)}
 const now=performance.now();
 if(p===PL){kick=Math.min(1.6,kick+g.kick);
   if(g.pw>=10){if(now-sndGun>55){sndGun=now;sfx.cannon()}
     if(p.g>2.5&&Math.random()<.0025*(p.g-2.5)){g.jam=true;sfx.jam();msg(`${g.off[0]<0?'LEFT':'RIGHT'} CANNON JAMMED (G load)`)}}
   else if(now-sndMg>45){sndMg=now;sfx.mg()}}
 else if(now-sndE>50){sndE=now;sfx.egun(p.pos.distanceTo(PL.pos),g.pw>=10,p)}
}
function gunFor(p){return p.guns.find(g=>g.pw>=10&&g.left>0&&!g.jam)||p.guns.find(g=>g.left>0&&!g.jam)||p.guns[0]}
function place(p,x,y,z,yaw){p.pos.set(x,y,z);p.q.setFromAxisAngle(AY,yaw);basis(p);p.speed=135;p.sink=0;p.vel.copy(p.fwd).multiplyScalar(135);p.in.pitch=p.in.roll=p.in.yaw=0;p.dead=false;p.gone=false;p.spin=0;p.shots=0;p.hits=0;p.heat=0;p.jam=false;p.inCloud=false;p.crashed=false;p.fx=0;p.cd=0;p.flash=0}
// ---------- simulation ----------
// ---- hit boxes in aircraft space (nose = -Z) ----
const BOXES=[['fus',{x:-.7,y:-.75,z:-5.3},{x:.7,y:.95,z:4.9}],['wL',{x:-5.7,y:-.65,z:-1.65},{x:-.6,y:-.1,z:.8}],['wR',{x:.6,y:-.65,z:-1.65},{x:5.7,y:-.1,z:.8}],['tail',{x:-1.9,y:-.1,z:3.4},{x:1.9,y:2,z:5.1}]];
const _l0=new T.Vector3(),_l1=new T.Vector3(),_qi=new T.Quaternion(),_tp=new T.Vector3(),_hw=new T.Vector3();
function segBox(a,b,mn,mx){let t0=0,t1=1;for(const k of'xyz'){const d=b[k]-a[k];if(Math.abs(d)<1e-9){if(a[k]<mn[k]||a[k]>mx[k])return -1}else{let ta=(mn[k]-a[k])/d,tb=(mx[k]-a[k])/d;if(ta>tb){const q=ta;ta=tb;tb=q}t0=Math.max(t0,ta);t1=Math.min(t1,tb);if(t0>t1)return -1}}return t0}
function testHit(tgt,b,dt){
 _qi.copy(tgt.q).invert();_tp.copy(tgt.pos).addScaledVector(tgt.vel,-dt);
 _l0.subVectors(b.prev,_tp).applyQuaternion(_qi);_l1.subVectors(b.pos,tgt.pos).applyQuaternion(_qi);
 const dm=tgt.dm,hits=[];
 for(const [k,mn,mx] of BOXES){if((k==='wL'&&dm.wingOff[0])||(k==='wR'&&dm.wingOff[1])||(k==='tail'&&dm.tailOff))continue;const t=segBox(_l0,_l1,mn,mx);if(t>=0)hits.push([t,k])}
 if(!hits.length)return false;hits.sort((a,c)=>a[0]-c[0]);
 const l0=_l0.clone(),l1=_l1.clone();
 for(let i=0;i<hits.length;i++){const [t,k]=hits[i];applyHit(tgt,k,l0.clone().lerp(l1,t),b,i>0);
   if(tgt.dead||b.g.pw>=10||(k!=='tail'&&k!=='wL'&&k!=='wR')||Math.random()>.55)break}
 return true}
function ignite(p){if(p.dm.fire>0)return;p.dm.fire=.01;if(p===PL){msg('FIRE! Dive hard to blow it out');shake=Math.max(shake,1)}else if(p.ac&&PL&&p.team!==PL.team)hitNote('ON FIRE!')}
function applyHit(p,zone,h,b,through){
 const dm=p.dm,g=b.g,S=p.spec,pw=g.pw*g.mult*(through?.7:1)*(S.dmgMult??1),big=g.pw>=10,side=h.x<0?0:1;if(!through){b.own.hits+=g.mult;p.taken+=g.mult}p.lastHitBy=b.own;
 let comp=zone;
 if(zone==='fus'){if(h.z<-2.3)comp='engine';else if(h.z>S.tank[0]&&h.z<S.tank[1]&&h.y<.55)comp='fuel';else if(h.z>S.pit[0]&&h.z<S.pit[1]&&h.y>-.15)comp='pilot'}
 else if(zone==='wL'||zone==='wR'){const ax=Math.abs(h.x),zone=ax>1&&ax<2.3&&h.z>-1.3&&h.z<.15;
   if(ax>3.9)comp='aileron';else if(zone&&(S.rad==='B'||(S.rad==='R'&&side===1)))comp='radiator';else if(zone&&S.oil==='L'&&side===0)comp='oilcool';else comp='wing'}
 else if(zone==='tail')comp=h.y>.35?'rudder':'elevator';
 let label='';
 switch(comp){
   case'engine':dm.eng-=pw;if(Math.random()<(big?.6:.12))dm.oil+=big?1:.35;if(Math.random()<(big?.5:.1))dm.cool+=big?1:.4;if(Math.random()<g.inc*.5)ignite(p);label='ENGINE';
     if(dm.eng<=0)engineDies(p,'Engine destroyed');break;
   case'fuel':dm.holes.push({rate:big?.9:.1*g.mult,seal:big?(Math.random()<.25?rnd(8,15):0):(Math.random()<.65?rnd(4,12):0)});dm.fus-=pw*.3;
     if(Math.random()<g.inc*(big?1.3:.8))ignite(p);label='FUEL TANK';break;
   case'pilot':{const fromBehind=_v.copy(b.vel).normalize().dot(p.fwd)>.55;
     if(fromBehind&&Math.random()<(big?.35:.75)){label='ARMOUR PLATE';if(p===PL)sfx.armour();break}
     dm.fus-=pw*.3;const r=Math.random();
     if(r<(big?.45:.18)||(dm.pilot===1&&r<.55)){dm.pilot=2;label='PILOT';kill(p,p===PL?'You were killed in the cockpit':'Pilot killed',false);if(p!==PL)p.spin=rnd(-.8,.8)}
     else{dm.pilot=Math.max(dm.pilot,1);label='PILOT';if(p===PL)msg('YOU ARE WOUNDED')}break}
   case'radiator':dm.cool+=big?1.6:.5;dm.wing[side]-=pw*.4;label='RADIATOR';break;
   case'oilcool':dm.oil+=big?1.4:.45;dm.wing[side]-=pw*.4;label='OIL COOLER';break;
   case'aileron':dm.ail[side]=Math.max(0,dm.ail[side]-pw/16);dm.wing[side]-=pw*.6;label=side?'RIGHT AILERON':'LEFT AILERON';break;
   case'wing':dm.wing[side]-=pw;label=side?'RIGHT WING':'LEFT WING';break;
   case'elevator':dm.elev=Math.max(0,dm.elev-pw/30);dm.tail-=pw;label='ELEVATOR';break;
   case'rudder':dm.rud=Math.max(0,dm.rud-pw/25);dm.tail-=pw*.8;label='RUDDER';break;
   default:dm.fus-=pw;if(Math.random()<pw/70){dm.elev=Math.max(.2,dm.elev-.4);label='CONTROL CABLES'}else label='FUSELAGE'}
 dm.log[label]=(dm.log[label]||0)+1;
 _hw.copy(h).applyQuaternion(p.q).add(p.pos);
 for(let i=0;i<(big?5:2);i++)part(_hw,_v2.copy(p.vel).multiplyScalar(.9).add(_v.set(rnd(-15,15),rnd(-5,15),rnd(-15,15))),big?rnd(1.6,2.6):rnd(.8,1.3),1,.22,'#ffd27a',true);
 if(big){part(_hw,_v2.copy(p.vel).multiplyScalar(.85),3.5,10,.15,'#fff0c0',true);part(_hw,_v2.copy(p.vel).multiplyScalar(.5),rnd(3,5),6,1.2,'#4d4844',false,.6)}
 if(Math.random()<(big?.8:.15))part(_hw,_v2.copy(p.vel).multiplyScalar(.6).add(_v.set(rnd(-10,10),rnd(0,10),rnd(-10,10))),rnd(.5,.9),0,1.4,'#2a2a2a',false,.9,9.8);
 if(p===PL){hitFlash=big?.5:.25;shake=Math.max(shake,big?1.3:.5);sfx.hitMe()}
 else{sfx.hitE();if(b.own===PL){hitMark=.22;sfx.marker();hitNote(label)}}
}
function hitNote(t){const l=hitLog.find(x=>x.t===t);if(l){l.n++;l.life=1.6}else{hitLog.unshift({t,n:1,life:1.6});hitLog.length=Math.min(hitLog.length,4)}}
function msg(t){if(msgs[0]&&msgs[0].t===t){msgs[0].life=3;return}msgs.unshift({t,life:3});msgs.length=Math.min(msgs.length,3)}
function engineDies(p,why){const dm=p.dm;if(dm.engDead)return;dm.engDead=true;dm.eng=0;dm.why=why;
 if(mission&&mission.legacyDuel){
   if(p===EN){p.disabled=true;if(!outcome){outcome='win';endT=7;banner={t:0,big:'ENGINE KILLED',small:`${why} · "${callsign}" is going down`}}}
   else if(p===PL)msg(`${why.toUpperCase()} · GLIDE`)}
 else{
   missionEvent('engineDies',p,why);
   if(p!==PL)p.disabled=true;else msg(`${why.toUpperCase()} · GLIDE`);
 }}
function kill(p,why,boom=true){if(p.dead)return;p.dead=true;p.dm.why=(why==='Ditched in the sea'&&p.dm.why)?p.dm.why+', then ditched in the sea':why;if(!outcome)endT=5;
 if(!p.spin)p.spin=rnd(1.5,3)*(Math.random()<.5?-1:1);if(boom){explosion(p.pos,p.vel);sfx.boom(p.pos)}
 if(mission&&mission.legacyDuel){
   if(p===EN){if(outcome)return;outcome='win';banner={t:0,big:'SPLASH ONE!',small:p.dm.why}}
   else{if(outcome==='win')return;outcome='lose';banner={t:0,big:p.crashed?'CRASHED':'SHOT DOWN',small:p.dm.why}}
   return;
 }
 if(p===PL){if(outcome==='win')return;outcome='lose';banner={t:0,big:p.crashed?'CRASHED':'SHOT DOWN',small:p.dm.why};missionEvent('kill',p,why);return}
 missionEvent('kill',p,why);
}
const DEBRIS=[],CHUTES=[];
function clearWorldBits(){for(const d of DEBRIS)scene.remove(d.o);DEBRIS.length=0;for(const c of CHUTES)scene.remove(c.o);CHUTES.length=0;
 for(const b of BOMBS){b.live=false;b.m.visible=false}
 harbourHP=0;harbourHits.length=0;harbourFxT=0;harbourFxI=0}
let bfDebrisGeo=null;
const bfDebrisMat=new T.MeshStandardMaterial({color:'#5a636e',roughness:.62,metalness:.18,side:T.DoubleSide});
function bfDebrisPiece(p,side){
 if(!bfDebrisGeo){
   const s=new T.Shape();s.moveTo(-.15,-.95);s.lineTo(4.1,-.55);s.lineTo(4.25,.45);s.lineTo(-.15,1.05);s.closePath();
   bfDebrisGeo=new T.ExtrudeGeometry(s,{depth:.12,bevelEnabled:false,steps:1,curveSegments:1});
   bfDebrisGeo.translate(-2.05,-.05,-.06);bfDebrisGeo.rotateX(-PI/2);bfDebrisGeo.computeVertexNormals();
 }
 const d=new T.Mesh(bfDebrisGeo,bfDebrisMat);d.castShadow=true;d.receiveShadow=true;
 _z.set(0,0,0).addScaledVector(p.right,side*2.2).addScaledVector(p.up,side?0:.7);
 d.position.copy(p.pos).add(_z);d.quaternion.copy(p.q);
 if(!side)d.scale.set(1.25,.9,1.4);
 scene.add(d);
 DEBRIS.push({o:d,vel:p.vel.clone().addScaledVector(p.right,side*3).addScaledVector(p.up,rnd(1,6)).add(new T.Vector3(rnd(-4,4),rnd(0,5),rnd(-4,4))),av:new T.Vector3(rnd(-5,5),rnd(-4,4),rnd(-6,6)),t:0});
}
function detach(p,obj){
 if(obj.userData&&obj.userData.noPart){
   // Bf 109 is one skinned mesh: hide the aircraft and sell the loss with the wing-shaped debris piece + burst.
   obj.visible=false;p.model.g.visible=false;
   bfDebrisPiece(p,obj===p.model.wingL?-1:obj===p.model.wingR?1:0);
   for(let i=0;i<7;i++)part(p.pos,_v.set(rnd(-10,10),rnd(-2,8),rnd(-10,10)).addScaledVector(p.vel,.7),rnd(2.5,4.5),6,rnd(.35,.8),i<4?'#ffb347':'#3b3836',i<4,.8);
   return;
 }
 const d=obj.clone();obj.getWorldPosition(d.position);obj.getWorldQuaternion(d.quaternion);obj.getWorldScale(d.scale);scene.add(d);obj.visible=false;
 DEBRIS.push({o:d,vel:p.vel.clone().add(new T.Vector3(rnd(-8,8),rnd(0,10),rnd(-8,8))),av:new T.Vector3(rnd(-4,4),rnd(-4,4),rnd(-4,4)),t:0})}
function loseWing(p,i){const dm=p.dm;if(dm.wingOff[i])return;dm.wingOff[i]=true;detach(p,i?p.model.wingR:p.model.wingL);
 part(p.pos,p.vel,6,10,.4,'#ffcf80',true);p.spin=i?4.5:-4.5;kill(p,`${i?'Right':'Left'} wing shot off`,false);sfx.boom(p.pos)}
function loseTail(p){const dm=p.dm;if(dm.tailOff)return;dm.tailOff=true;detach(p,p.model.tailG);p.spin=rnd(-3,3);kill(p,'Tail shot off',false);sfx.boom(p.pos)}
const chuteGeo=new T.SphereGeometry(3.4,16,8,0,TAU,0,PI/2),chuteMat=new T.MeshStandardMaterial({color:'#ece6d2',roughness:.85,side:T.DoubleSide}),manMat=new T.MeshStandardMaterial({color:'#4a4334',roughness:.9});
function bail(p,why){if(p.bailed)return;p.bailed=true;p.dm.pilot=3;missionEvent('bail',p,why);const c=new T.Group(),can=new T.Mesh(chuteGeo,chuteMat);can.position.y=6;can.scale.y=.55;can.visible=false;c.add(can);
 c.add(new T.Mesh(new T.BoxGeometry(.5,1.6,.4),manMat));c.position.copy(p.pos).addScaledVector(p.up,2.5);scene.add(c);CHUTES.push({o:c,can,vel:p.vel.clone().multiplyScalar(.35),t:0});
 kill(p,why,false);p.spin=rnd(-1,1)}
function stepBits(dt){
 for(let i=DEBRIS.length-1;i>=0;i--){const d=DEBRIS[i];d.t+=dt;d.vel.y-=G*dt;d.vel.multiplyScalar(Math.exp(-.35*dt));d.o.position.addScaledVector(d.vel,dt);
   d.o.rotation.x+=d.av.x*dt;d.o.rotation.y+=d.av.y*dt;d.o.rotation.z+=d.av.z*dt;if(Math.random()<dt*8)smokeAt(d.o.position,true,false);
   if(d.o.position.y<0||d.t>60){splash(d.o.position,true);scene.remove(d.o);DEBRIS.splice(i,1)}}
 for(let i=CHUTES.length-1;i>=0;i--){const c=CHUTES[i];c.t+=dt;if(c.t<1.6)c.vel.y-=G*dt;else{c.can.visible=true;c.vel.lerp(_v.set(4,-6,1),1-Math.exp(-dt*1.5))}
   c.o.position.addScaledVector(c.vel,dt);c.o.rotation.z=Math.sin(c.t*.9)*.12;if(c.o.position.y<0||c.t>150){scene.remove(c.o);CHUTES.splice(i,1)}}
}
function systems(p,dt){
 const dm=p.dm;if(!dm)return;
 if(!dm.engDead&&p.fuel>0)p.fuel-=(2+8*Math.pow(p.thr,1.6))/60*dt;            // ~10 L/min at full power, ~6 L/min cruise
 let leak=0;for(const hl of dm.holes){if(hl.seal>0){hl.seal-=dt;if(hl.seal<=0)hl.rate*=.1}leak+=hl.rate}
 p.leak=leak;p.fuel=Math.max(0,p.fuel-leak*dt);
 if(!dm.engDead){dm.coolVol=Math.max(0,dm.coolVol-dm.cool*dt*.025);dm.oilVol=Math.max(0,dm.oilVol-dm.oil*dt*.02);
   const teq=88+28*p.thr*p.thr+(1-dm.coolVol)*95+(1-dm.oilVol)*70-clamp((p.speed-90)/12,0,8)+(dm.fire>0?40:0);
   dm.temp+=(teq-dm.temp)*Math.min(1,dt/9);
   if(dm.temp>142)engineDies(p,dm.cool>0?'Engine seized (coolant lost)':'Engine seized (overheated)');
   else if(dm.oilVol<=0)engineDies(p,'Engine seized (oil gone)');
   if(p.fuel<=0&&p===PL&&!p.dead)msg('OUT OF FUEL · ENGINE STOPPED')}
 if(dm.fire>0&&!p.dead){dm.fire+=dt;dm.fus-=2.2*dt;if(Math.random()<dt*6)sfx.crackle&&p.pos.distanceTo(cam.position)<400&&sfx.crackle();
   if(p.speed>168&&Math.random()<dt*.25){dm.fire=0;if(p===PL)msg('Fire blown out!')}
   else if(dm.fire>13){explosion(p.pos,p.vel);kill(p,'Fuel tank exploded',false);sfx.boom(p.pos)}
   else if(p!==PL&&dm.fire>p.bailT)bail(p,'Bailed out of a burning plane')}
 if(!p.dead){
   if(dm.fus<=0){explosion(p.pos,p.vel);kill(p,'Airframe broke up',false);sfx.boom(p.pos)}
   for(const i of[0,1])if(!p.dead&&(dm.wing[i]<=0||p.g>10.5*Math.sqrt(Math.max(.05,dm.wing[i]/WING_HP))))loseWing(p,i);
   if(!p.dead&&dm.tail<=0)loseTail(p);
   if(p!==PL&&!p.dead&&!p.bailed&&(dm.wing[0]<WING_HP*.2||dm.wing[1]<WING_HP*.2)&&Math.random()<dt*.3)bail(p,'Bailed out of a crippled plane')}
 const tol=p.gTol-(dm.pilot===1?.8:0);                                       // G-LOC: grey-out, then black-out
 if(p===PL){const gl=GTOLS[gTolSel];
   if(p.g>tol)p.bl+=(p.g-tol)*dt*gl.build;else p.bl=Math.max(0,p.bl-dt*(p.g<tol-1?gl.rec:gl.recHi));}
 else if(p.g>tol)p.bl+=(p.g-tol)*dt*.22;else p.bl=Math.max(0,p.bl-dt*(p.g<tol-1?.35:.12));
 p.bl=Math.min(p.bl,1.3);if(p.bl>=1)p.out=true;else if(p.out&&p.bl<.5)p.out=false;if(dm.pilot>=2)p.out=true;
 emitDamage(p,dt);
}
const _e=new T.Vector3();
function emitDamage(p,dt){
 const dm=p.dm;if(p.gone||p.pos.distanceTo(cam.position)>2600)return;
 p.fx-=dt;p.fx2-=dt;p.fx3-=dt;
 if(p.fx<=0){p.fx=.05;
   if(dm.cool>0&&dm.coolVol>0&&!dm.engDead){const x=p.spec.rad==='R'?1.6:(Math.random()<.5?-1.6:1.6);part(_e.set(x,-.7,-.4).applyQuaternion(p.q).add(p.pos),_v.set(0,0,0),1.2,6,1.6,'#ffffff',false,.45)}
   if(p.leak>.02)part(_e.set(rnd(-.3,.3),-.5,(p.spec.tank[0]+p.spec.tank[1])/2).applyQuaternion(p.q).add(p.pos),_v.set(0,0,0),.8,5,1.3,'#e9eff3',false,.35)}
 if(p.fx2<=0){p.fx2=.07;
   if(dm.oil>0&&dm.oilVol>0)part(_e.set(rnd(-.4,.4),-.3,-3).applyQuaternion(p.q).add(p.pos),_v.set(0,0,0),1,4,2,'#3d3529',false,.4);
   if(dm.engDead||dm.eng<ENG_HP*.5||dm.temp>128)smokeAt(_e.set(rnd(-.6,.6),0,-3.4).applyQuaternion(p.q).add(p.pos),true,false)}
 if(dm.fire>0&&p.fx3<=0){p.fx3=.03;const at=_e.set(0,-.2,dm.fire>0?(p.spec.tank[0]+p.spec.tank[1])/2:-3).applyQuaternion(p.q).add(p.pos);fireAt(at);if(Math.random()<.6)smokeAt(at,true,true)}
 if(p===PL&&dm.oil>0&&dm.oilVol>0)oilScreen=Math.min(.75,oilScreen+dm.oil*dt*.025);
}
function stepBullets(dt){
 for(const b of BUL){if(b.life<=0)continue;b.life-=dt;b.prev.copy(b.pos);b.vel.multiplyScalar(Math.exp(-b.g.drag*dt));b.vel.y-=G*dt;b.pos.addScaledVector(b.vel,dt);
   if(GT.length&&b.own){
     const h=hitGround(b);
     if(h){
       b.life=0;
       const big=b.g.pw>=10;
       part(b.pos,_v2.copy(b.vel).multiplyScalar(.15),big?2.4:1.2,4,.25,'#ffd27a',true,.9);
       if(big)part(b.pos,_v2.set(0,3,0),1.6,5,.4,'#fff1c0',true,.9);
       part(b.pos,_v2.set(rnd(-3,3),rnd(1,4),rnd(-3,3)),big?2:1.5,4,.55,'#8a7a5c',false,.65);
       if(h.killed){let left=0;for(const g of GT)if(!g.dead)left++;msg(`TARGET DESTROYED · ${left} LEFT`)}
       if(b.own===PL){hitMark=Math.max(hitMark,.15);const now=performance.now();if(now-sndHit>45){sndHit=now;sfx.hitE()}}
     }
   }
   if(b.life>0)for(const e of AC){
     const tgt=e.p;if(tgt.team===b.own.team||tgt.gone)continue;
     const seg=_v.subVectors(b.pos,b.prev),l2=seg.lengthSq(),rel=_v2.subVectors(tgt.pos,b.prev);
     const t=l2>0?clamp(rel.dot(seg)/l2,0,1):0;const cp=_v3.copy(b.prev).addScaledVector(seg,t);
     if(cp.distanceTo(tgt.pos)<9&&testHit(tgt,b,dt)){b.life=0;break}
   }
   if(b.life>0&&!(mission&&mission.legacyDuel)){
     const gh=groundH(b.pos.x,b.pos.z);
     if(gh>.01&&b.pos.y<gh+.6){
       b.life=0;
       if(b.vis||b.g.pw>=10){
         const n=b.g.pw>=10?4:2;
         for(let i=0;i<n;i++)part(_z.set(b.pos.x+rnd(-1.2,1.2),gh+.15,b.pos.z+rnd(-1.2,1.2)),_v2.set(rnd(-4,4),rnd(2,8),rnd(-4,4)),rnd(1.6,3.2),4,rnd(.4,.8),Math.random()<.5?'#8a7a5c':'#77716a',false,.65,3);
       }
     }
   }
   if(b.life>0&&b.pos.y<0){b.life=0;if(b.vis||b.g.pw>=10)splash(b.pos,false)}
   if(b.life<=0){b.m.visible=false;continue}
   if(b.vis){b.m.position.copy(b.pos);b.m.lookAt(_v.copy(b.pos).add(b.vel))}}
}
function wreck(p,dt){if(p.gone)return;
 p.vel.y-=G*dt;p.vel.multiplyScalar(Math.exp(-.15*dt));p.pos.addScaledVector(p.vel,dt);
 _q.setFromAxisAngle(AZ,p.spin*dt);p.q.multiply(_q);_v.copy(p.vel).normalize();
 basis(p);_v2.crossVectors(p.fwd,_v);if(_v2.lengthSq()>1e-6){_v2.normalize();_q.setFromAxisAngle(_v2,Math.min(1,p.fwd.angleTo(_v))*1.5*dt);p.q.premultiply(_q)}
 if(p.pos.y<groundH(p.pos.x,p.pos.z)+1){p.gone=true;p.model.g.visible=false;splash(p.pos,true);explosion(p.pos,_v.set(0,10,0));if(p.pos.distanceTo(PL.pos)<2500)sfx.splash()}}
function simulate(dt){
 fightT+=dt;
 const squads=mission&&!mission.legacyDuel;
 if(squads)tickRadio(dt);
 for(const e of AC){
   const p=e.p;
   if(e.isPlayer){if(!p.dead){playerInput(dt);fly(p,dt)}else wreck(p,dt)}
   else if(!p.dead){
     switch(e.kind){
       case 'bomber':bomberThink(p,e,dt);fly(p,dt);break;
       case 'fighter':default:{
         if(squads&&e.team===PL.team){wingmanThink(p,e,dt);fly(p,dt);break}
         if(squads&&e.leader){squadWingmanThink(p,e,dt);fly(p,dt);break}
         if(squads&&e.wingman){squadLeaderThink(p,e,dt);fly(p,dt);break}
         const te=pickTarget(e,dt),tgt=te?te.p:NO_TARGET;aiThink(p,tgt,e.ai,e.rank,dt);fly(p,dt);break}
     }
   }else wreck(p,dt);
 }
 for(const e of AC){const p=e.p;if(!p.gone&&p.pos.y<groundH(p.pos.x,p.pos.z)+1.5){p.crashed=true;if(!p.dead)kill(p,p.dm.engDead?'Ditched in the sea':p.fuel<=0?'Ran out of fuel and ditched':groundH(p.pos.x,p.pos.z)>0?'Flew into an island':'Flew into the sea',true);p.gone=true;p.model.g.visible=false;splash(p.pos,true)}
   systems(p,dt);p.flash=Math.max(0,(p.flash||0)-dt);
   if(!p.dead&&p.g>4.6&&p.pos.distanceTo(cam.position)<1500){const a=clamp((p.g-4.6)/2.5,0,1)*.5;
     for(const sx of[-5.4,5.4])part(_z.set(sx,-.38,-.4).applyQuaternion(p.q).add(p.pos),_v.set(0,0,0),1.1+a,1.4,.9,'#ffffff',false,a)}}
 cloudInteract(dt,AC.map(e=>e.p));
 const legacy=mission&&mission.legacyDuel;
 if(legacy){
   if(!PL.dead&&!EN.dead){const d=PL.pos.distanceTo(EN.pos);if(d<minDist)minDist=d;else if(!merged&&minDist<700&&d>minDist+60){merged=true;banner={t:0,big:"FIGHT'S ON",small:'Merged · get on his six'};sfx.call()}
     if(d<8){explosion(PL.pos,PL.vel);sfx.boom(PL.pos);kill(PL,'Mid-air collision',false);kill(EN,'Mid-air collision',false)}
     if(!outcome&&AI.mode==='rtb'&&d>4500){outcome='draw';drawKind='esc';endT=4;banner={t:0,big:'BANDIT ESCAPED',small:'Low on fuel, he ran for home'}}
     if(!outcome&&d>7000){escapeT+=dt;if(escapeT>8){outcome='draw';drawKind='dis';endT=3;banner={t:0,big:'DISENGAGED',small:'You broke off the fight'}}}else escapeT=0;
     if(!bingoSaid&&PL.fuel<70){bingoSaid=true;msg('BINGO FUEL · TIME TO GO HOME');sfx.warn()}}
 }else{
   if(!PL.dead&&!bingoSaid&&PL.fuel<70){bingoSaid=true;msg('BINGO FUEL · TIME TO GO HOME');sfx.warn()}
   for(let i=0;i<AC.length;i++)for(let j=i+1;j<AC.length;j++){
     const a=AC[i].p,b=AC[j].p;
     if(a.team===b.team||a.dead||b.dead)continue;
     if(a.pos.distanceTo(b.pos)<8){explosion(a.pos,a.vel);sfx.boom(a.pos);kill(a,'Mid-air collision',false);kill(b,'Mid-air collision',false)}
   }
   designatedT-=dt;if(designatedT<=0){designatedT=.2;refreshDesignated()}
 }
 if(!legacy)stepGround(dt);
 stepBullets(dt);stepBombs(dt);stepParts(dt);stepBits(dt);
 for(const l of hitLog)l.life-=dt;hitLog=hitLog.filter(l=>l.life>0);for(const m of msgs)m.life-=dt;msgs=msgs.filter(m=>m.life>0);
 hitFlash=Math.max(0,hitFlash-dt*1.4);hitMark=Math.max(0,hitMark-dt);shake=Math.max(0,shake-dt*2);
 if(!PL.dead){warnT-=dt;const alt=PL.pos.y-groundH(PL.pos.x,PL.pos.z);
   if(warnT<=0){if(alt<220&&PL.vel.y<-25){sfx.warn();warnT=.5}else if(PL.stall){sfx.stall();warnT=.4}}}
 if(!legacy&&mission&&mission.harbour&&!outcome&&harbourHits.length){
  harbourFxT-=dt;
  if(harbourFxT<=0){harbourFxT=.22;const h=harbourHits[harbourFxI++%harbourHits.length];_bt.set(h.x,h.y+1.5,h.z);fireAt(_bt);if(Math.random()<.7)smokeAt(_bt.setY(h.y+3),true,true)}
 }
 if(!legacy&&state==='fight')evaluateMission(dt);
 if(outcome&&state==='fight'){endT-=dt;if(endT<=0)finishMission()}
}

// wire the particle emitter into world cloud wisps
setPartEmitter(part);
setGroundFx({explosion,smokeAt,fireAt,part});

export function setKick(v){kick=v}
export function setOilScreen(v){oilScreen=v}
export function setHitLog(v){hitLog=v}
export function setMsgs(v){msgs=v}
export function setEscapeT(v){escapeT=v}
export function setBingoSaid(v){bingoSaid=v}
export function setFightT(v){fightT=v}
export function setMerged(v){merged=v}
export function setMinDist(v){minDist=v}
export function setEndT(v){endT=v}
export function setOutcome(v,why){outcome=v;outcomeWhy=why||''}
export function setHitFlash(v){hitFlash=v}
export function setBanner(v){banner=v}
export function setDesignatedT(v){designatedT=v}

export {wingOrder, PARTS, part, RINGS, smokeAt, fireAt, explosion, splash, foamRing, stepParts, TGEO, TMAT, BUL, bullet, BOMBS, spawnBomb, stepBombs, bombsLive, resetHarbour, harbourHP, harbourHits, tofFor, mkAir, resetAir, basis, fly, AIM_ASSIST, aimAssistWeight, runGuns, fireRound, gunFor, ignite, applyHit, testHit, hitNote, msg, engineDies, kill, clearWorldBits, bfDebrisPiece, detach, loseWing, loseTail, bail, stepBits, systems, emitDamage, stepBullets, wreck, simulate, place, BOXES, segBox, kick, hitMark, jamMsg, oilScreen, drawKind, hitLog, msgs, escapeT, bingoSaid, fightT, merged, minDist, endT, outcome, outcomeWhy, banner, hitFlash, shake, warnT, refreshDesignated};
