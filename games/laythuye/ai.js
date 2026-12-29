import {T,G,clamp,rnd,_q,_v,_v2,_v3,AY,AC,mission} from './state.js';
import {SUND,groundH} from './world.js';
import {tofFor,gunFor,runGuns,spawnBomb,msg} from './sim.js';
import {sfx} from './audio.js';

// ---------- the two aircraft ----------
const RANKS=[
 {n:'Rookie',react:.42,err:.016,gMax:5,gTol:5.1,cone:.05,range:450,lead:.75,smart:.15},
 {n:'Veteran',react:.24,err:.01,gMax:6,gTol:5.6,cone:.035,range:550,lead:.9,smart:.55},
 {n:'Ace',react:.13,err:.006,gMax:6.8,gTol:6,cone:.025,range:600,lead:1,smart:.9},
 {n:'Legend',react:.08,err:.004,gMax:7.3,gTol:6.3,cone:.02,range:650,lead:1,smart:1}];
const CALLSIGNS=['Grey Wolf','Red Fox','Viper','Iron Hawk','Shadow','Hammer','Black Kite','Night Owl','Falke','Storm'];

// ---------- target selection (Duel never re-picks: the enemy always targets the player) ----------
function pickTarget(entry,dt){
 if(mission&&mission.legacyDuel){for(const e of AC)if(e.isPlayer)return e;return null}
 const ai=entry.ai;if(!ai)return null;
 ai.nextPick=(ai.nextPick??0)-dt;
 let cur=entry.target||null;
 if(cur&&(cur.p.dead||cur.p.gone)){cur=null;ai.nextPick=0}
 if(ai.nextPick>0)return cur;
 let best=null,bd=Infinity;
 for(const e of AC){
   if(e===entry||e.team===entry.team)continue;
   const p=e.p;if(p.dead||p.gone)continue;
   const d=entry.p.pos.distanceToSquared(p.pos);
   if(d<bd||(d===bd&&(!best||e.id<best.id))){best=e;bd=d}
 }
 ai.nextPick=1.5+Math.random()*1.5;
 if(best!==entry.target){ai.ghost=null;entry.target=best}
 return best;
}

// ---------- enemy pilot ----------
function canSee(me,tg){if(tg.dead)return true;const d=me.pos.distanceTo(tg.pos);
 if(tg.inCloud&&d>70)return'cloud';if(me.inCloud&&d>160)return'cloud';
 if(d>320&&_v.subVectors(tg.pos,me.pos).normalize().dot(SUND)>.976)return'sun';return true}
function aiThink(me,real,AI,rank,dt){
 if(me.dead)return;
 if(!AI.ghost)AI.ghost={pos:new T.Vector3(),vel:new T.Vector3(),fwd:new T.Vector3(),up:new T.Vector3(),speed:0,dead:false,since:0,lost:0};
 if(AI.ghost.lost===0&&AI.ghost.pos.lengthSq()===0){AI.ghost.pos.copy(real.pos);AI.ghost.vel.copy(real.vel);AI.ghost.fwd.copy(real.fwd)}
 const gh=AI.ghost;gh.since+=dt;gh.dead=real.dead;const tg=gh;
 AI.t-=dt;AI.fireT-=dt;
 const hurt=me.dm.pilot===1;
 if(me.dm.engDead||me.disabled){AI.fireT=0;const tgtPitch=me.fwd.y>-.08?.15:me.fwd.y<-.2?.35:0;me.in.pitch+=(tgtPitch-me.in.pitch)*Math.min(1,dt*3);me.in.roll+=(clamp(-me.right.y*2,-1,1)-me.in.roll)*Math.min(1,dt*3);me.in.yaw=0;me.thr=0;return}
 if(AI.t<=0){AI.t=rank.react*rnd(.8,1.2)*(hurt?1.8:1);
   const sees=canSee(me,real);AI.seen=sees===true;AI.why=sees===true?'':sees;
   if(AI.seen||gh.lost===undefined){gh.pos.copy(real.pos);gh.vel.copy(real.vel);gh.fwd.copy(real.fwd);gh.speed=real.speed;gh.lost=0}
   else{gh.pos.addScaledVector(gh.vel,gh.since);gh.lost+=gh.since;if(gh.lost>5){gh.vel.applyAxisAngle(AY,.25*gh.since)}}
   gh.since=0;
   const toT=_v.subVectors(tg.pos,me.pos),dist=toT.length();
   const angOff=me.fwd.angleTo(toT);
   const aspect=tg.fwd.angleTo(_v2.subVectors(me.pos,tg.pos));
   const threat=AI.seen&&!tg.dead&&dist<1000&&aspect<.45&&angOff>1.3;
   const alt=me.pos.y-groundH(me.pos.x,me.pos.z);
   let aim=_v3;
   if(me.dm.fire>0&&alt>500){AI.mode='extend';aim.copy(me.fwd).setY(0).normalize().multiplyScalar(500).add(me.pos);aim.y-=650}
   else if(alt<320+Math.max(0,-me.vel.y)*3.5){AI.mode='recover';aim.copy(me.fwd).setY(0).normalize().multiplyScalar(600).add(me.pos);aim.y+=700}
   else if(AI.maneuver&&AI.manT>0){aim.copy(AI.maneuver).add(me.pos);}
   else if(threat){AI.mode='defend';
     if(Math.random()<rank.smart*.25&&me.speed>150&&alt>900){AI.maneuver=new T.Vector3(0,900,0).addScaledVector(me.fwd,300);AI.manT=rnd(1.5,2.5)}
     else if(Math.random()<rank.smart*.2&&alt>1200){AI.maneuver=new T.Vector3(0,-700,0).addScaledVector(me.fwd,500).addScaledVector(me.right,rnd(-400,400));AI.manT=rnd(1.2,2)}
     aim.copy(tg.pos);}
   else if(me.fuel<55&&!tg.dead){AI.mode='rtb';aim.copy(me.pos).add(_v2.set(0,120,-2000))}
   else if(me.speed<78&&angOff>.9&&!tg.dead){AI.mode='extend';aim.copy(me.fwd).setY(0).normalize().multiplyScalar(1000).add(me.pos);aim.y-=250}
   else{AI.mode='attack';
     if(tg.dead){aim.copy(me.fwd).multiplyScalar(500).add(me.pos);aim.addScaledVector(me.right,200)}
     else{const tof=tofFor(gunFor(me),dist);
       if(dist>1300)aim.copy(tg.pos).addScaledVector(tg.vel,1.2);
       else if(dist<260&&me.speed-tg.speed>25&&angOff<.6&&rank.smart>.4)aim.copy(tg.pos).addScaledVector(tg.vel,-.5);
       else{aim.copy(tg.pos).addScaledVector(_v2.subVectors(tg.vel,me.vel),tof*rank.lead);aim.y+=.5*G*tof*tof}
       const closing=-_v2.subVectors(tg.vel,me.vel).dot(_v.subVectors(tg.pos,me.pos).normalize());
       if(dist<650&&closing>dist*.35&&aspect<.7){aim.copy(tg.pos).addScaledVector(me.right,170).addScaledVector(me.up,40)}
       else AI.side=0}}
   AI.aim=(AI.aim||new T.Vector3()).copy(aim);
   // convert the aim point into stick commands
   const d=_v.subVectors(aim,me.pos).normalize();_q.copy(me.q).invert();d.applyQuaternion(_q);
   const off=Math.acos(clamp(-d.z,-1,1)),rollErr=Math.atan2(d.x,d.y);
   let pitch,roll,yaw=0;
   if(off<.1){pitch=clamp(d.y*12,-1,1);yaw=clamp(d.x*10,-1,1);roll=clamp(rollErr*.25,-.4,.4)*(Math.abs(rollErr)<1.6?1:0)-clamp(me.right.y*1.5,-.3,.3)*(Math.abs(rollErr)<1.6?0:1)}
   else{roll=clamp(rollErr*2.2,-1,1);pitch=clamp(off*7,0,1)*(Math.abs(rollErr)<1.1?1:Math.abs(rollErr)<1.8?.4:.1);
     if(d.y<0&&Math.abs(rollErr)>2.6&&off<.5){pitch=clamp(d.y*3,-.6,0);roll=clamp(rollErr*.6,-.5,.5)}}
   pitch*=Math.min(1,rank.gMax/8)*(AI.mode==='recover'||AI.mode==='defend'?1.15:(.85+.15*rank.smart));
   if(me.bl>.5)pitch*=.55;if(hurt)pitch*=.8;
   AI.cmd.pitch=pitch;AI.cmd.roll=roll;AI.cmd.yaw=yaw;
   let thr=1;if(AI.mode==='attack'&&dist<350&&me.speed-tg.speed>20&&rank.smart>.4)thr=.35;if(AI.mode==='rtb')thr=.8;
   me.thr=thr;
   // gunnery
   if(AI.seen&&(AI.mode==='attack'||AI.mode==='defend')&&!tg.dead&&dist<rank.range){const tof=tofFor(gunFor(me),dist),lp=_v2.copy(tg.pos).addScaledVector(_v3.subVectors(tg.vel,me.vel),tof);lp.y+=.5*G*tof*tof;const ang=me.fwd.angleTo(lp.sub(me.pos));if(ang<rank.cone||(dist<380&&ang<rank.cone*2.2))AI.fireT=rank.react*1.3+.12}
 }
 if(AI.maneuver){AI.manT-=dt;if(AI.manT<=0)AI.maneuver=null}
 const k=Math.min(1,dt*9);me.in.pitch+=(AI.cmd.pitch-me.in.pitch)*k;me.in.roll+=(AI.cmd.roll-me.in.roll)*k;me.in.yaw+=(AI.cmd.yaw-me.in.yaw)*k;
 runGuns(me,AI.fireT>0&&!me.out,dt,rank.err*(hurt?1.6:1));
}

// ---------- bomber waypoint autopilot (no dogfighting, no guns) ----------
// Mission flight def carries a world-space route; line-following PD on roll, altitude hold on pitch.
function bomberThink(me,entry,dt){
 if(me.dead)return;
 const dm=me.dm;
 if(dm.engDead||me.disabled){
   // no power: wings level, hold attitude and let drag/stall bring it down
   me.thr=0;
   const bank=Math.atan2(me.right.y,me.up.y);
   const k=Math.min(1,dt*2);
   me.in.roll+=(clamp(bank*1.5,-.6,.6)-me.in.roll)*k;
   // nose slightly down so a dead bomber glides into the sea instead of coasting for minutes
   const pitchNow=Math.asin(clamp(me.fwd.y,-1,1));
   me.in.pitch=clamp((-0.18-pitchNow)*2.5,-.6,.6);
   me.in.yaw=0;
   return;
 }
 me.thr=1;
 // bomb salvo: start when a bomb dropped now would land at/just past the harbour centre, then one every interval
 const cfg=entry.bombCfg;
 if(cfg&&entry.bombsLeft>0){
  const hb=mission&&mission.harbour;
  if(!entry.dropped&&hb){
   const T=Math.sqrt(2*Math.max(0,me.pos.y-8)/G);
   if(Math.hypot(me.pos.x-hb.x,me.pos.z-hb.z)<=me.speed*T+80){
    entry.dropped=true;entry.bombT=0;msg('BOMBS RELEASED — STOP THEM');sfx.warn();
   }
  }
  if(entry.dropped){
   entry.bombT-=dt;
   while(entry.bombT<=0&&entry.bombsLeft>0){
    _v.copy(me.pos);_v.y-=2.5;
    _v2.copy(me.vel);_v2.x+=rnd(-cfg.jitter,cfg.jitter);_v2.z+=rnd(-cfg.jitter,cfg.jitter);
    spawnBomb(_v,_v2);
    entry.bombsLeft--;entry.bombT+=cfg.interval;
   }
  }
 }
 const route=entry.route;
 if(!route||!route.length)return;
 let idx=entry.wp||0,wp=route[idx];
 if(wp){
   const dx=wp[0]-me.pos.x,dy=wp[1]-me.pos.y,dz=wp[2]-me.pos.z;
   if(Math.hypot(dx,dy,dz)<150){
     if(idx<route.length-1){entry.wp=++idx;wp=route[idx]}
     else{const hl=Math.hypot(me.fwd.x,me.fwd.z)||1;entry.hold=[me.fwd.x/hl,me.fwd.z/hl];entry.holdY=wp[1];entry.wp=route.length;wp=null}
   }
 }
 const bank=Math.atan2(me.right.y,me.up.y);       // negative = right wing down
 let targetBank,altY;
 if(wp){
   // leg line passes through the waypoint: previous leg for later points, initial heading for the first leg
   let lx,lz;
   if(idx>0){const pv=route[idx-1];const dx=wp[0]-pv[0],dz=wp[2]-pv[2],d=Math.hypot(dx,dz)||1;lx=dx/d;lz=dz/d}
   else{if(!entry.legDir){const fl=Math.hypot(me.fwd.x,me.fwd.z)||1;entry.legDir=[me.fwd.x/fl,me.fwd.z/fl]}
     lx=entry.legDir[0];lz=entry.legDir[1]}
   const px=-lz,pz=lx;                             // starboard normal of the leg line
   const rx=me.pos.x-wp[0],rz=me.pos.z-wp[2];
   const cross=rx*px+rz*pz;                        // + = right of course line
   const vCross=me.vel.x*px+me.vel.z*pz;
   const bankCmd=clamp(Math.atan2(-cross*.2-vCross*.8,G),-.5,.5); // >0 = bank right
   targetBank=-bankCmd;
   altY=wp[1];
 }else{
   // past the final waypoint: hold the last heading and altitude
   const hx=entry.hold?entry.hold[0]:me.fwd.x,hz=entry.hold?entry.hold[1]:me.fwd.z;
   const fl=Math.hypot(me.fwd.x,me.fwd.z)||1,fx=me.fwd.x/fl,fz=me.fwd.z/fl;
   const err=Math.atan2(hx*(-fz)+hz*fx,hx*fx+hz*fz);
   targetBank=clamp(-err*2.5,-.6,.6);
   altY=entry.holdY??me.pos.y;
 }
 me.in.roll=clamp((bank-targetBank)*2.2,-1,1);
 // altitude hold: desired pitch from altitude error, damped by climb rate
 const pitchNow=Math.asin(clamp(me.fwd.y,-1,1));
 const targetPitch=clamp((altY-me.pos.y)*.003-me.vel.y*.012,-.12,.12);
 me.in.pitch=clamp((targetPitch-pitchNow)*3,-.6,.6);
 me.in.yaw=0;
}

export {RANKS, CALLSIGNS, canSee, aiThink, pickTarget, bomberThink};
