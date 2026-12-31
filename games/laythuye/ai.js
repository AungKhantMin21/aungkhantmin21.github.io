import {T,G,clamp,rnd,_q,_v,_v2,_v3,AY,AC,PL,EN,mission} from './state.js';
import {SUND,groundH} from './world.js';
import {ENG_HP} from './data/planes.js';
import {tofFor,gunFor,runGuns,spawnBomb,msg,fightT} from './sim.js';
import {sfx} from './audio.js';
import {radio} from './radio.js';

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
 let best=null,bd=Infinity,bestNP=null,bdNP=Infinity;
 for(const e of AC){
   if(e===entry||e.team===entry.team)continue;
   const p=e.p;if(p.dead||p.gone)continue;
   const d=entry.p.pos.distanceToSquared(p.pos);
   if(d<bd||(d===bd&&(!best||e.id<best.id))){best=e;bd=d}
   if(!e.isPlayer&&(d<bdNP||(d===bdNP&&(!bestNP||e.id<bestNP.id)))){bestNP=e;bdNP=d}
 }
 ai.nextPick=1.5+Math.random()*1.5;
 if(bestNP&&Math.random()<.3)best=bestNP;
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
    if(entry.callsign&&mission&&!mission.legacyDuel&&fightT-(mission._bombsAwayT??-999)>=6){mission._bombsAwayT=fightT;radio(entry.callsign,'BOMBS AWAY')}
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

// ---------- Phase 3 squads: formation, wingman and enemy pair tactics (non-duel only) ----------
const SQ_ENGAGE_R=1800,SQ_KEEP_R=2500,SQ_LEASH_ON=300,SQ_LEASH_OFF=430,SQ_FW_LEASH=240,SQ_ATK_LEASH=2600,SQ_SPLIT_T=1.5,SQ_SPLIT_CD=4.5,SQ_THREAT_T=2;
const SQ_DEAD={pos:new T.Vector3(),vel:new T.Vector3(),fwd:new T.Vector3(0,0,-1),speed:0,dead:true};
function squadOf(e){
 let s=e.squad;
 if(!s)s=e.squad={mode:'formation',aim:new T.Vector3(),tp:new T.Vector3(),splitT:0,splitCd:0,threatT:0,threatBy:null,lastShots:0,engaged:false,tgtEntry:null,brokenOff:false,side:1,sideSet:false,attacking:false,order:'auto',sixCd:0,engageCd:0,hitCd:0,rejoinCd:0,tailCd:0};
 return s;
}
function glideSquad(me,AI,dt){
 AI.fireT=0;
 const tgtPitch=me.fwd.y>-.08?.15:me.fwd.y<-.2?.35:0;
 me.in.pitch+=(tgtPitch-me.in.pitch)*Math.min(1,dt*3);
 me.in.roll+=(clamp(me.right.y*2,-1,1)-me.in.roll)*Math.min(1,dt*3);
 me.in.yaw=0;me.thr=0;
}
function steerLevel(me,AI,aim,dt,cap=1){
 const altNow=me.pos.y-groundH(me.pos.x,me.pos.z);
 if((me.vel.y<-2&&altNow<450+Math.max(0,-me.vel.y)*6)||(altNow<220&&me.vel.y<5)){
  AI.cmd.pitch=.55;AI.cmd.roll=clamp(me.right.y*2.5,-.8,.8);AI.cmd.yaw=0;return;
 }
 _v.subVectors(aim,me.pos);const len=_v.length();if(len<1){AI.cmd.pitch=AI.cmd.roll=AI.cmd.yaw=0;return}
 _v.multiplyScalar(1/len);_q.copy(me.q).invert();_v.applyQuaternion(_q);
 let yaw=clamp(_v.x*5,-1,1);
 if(_v.z>.35&&Math.abs(_v.x)<.22)yaw=(_v.x<-.02?-1:1);
 let pitch=clamp(_v.y*5,-1,1);
 AI.cmd.pitch=clamp(pitch*cap,-.42,.42);
 AI.cmd.yaw=clamp(yaw, -1,1);
 AI.cmd.roll=clamp(me.right.y*2.5,-.8,.8);
}
function applyStick(me,AI,dt){const k=Math.min(1,dt*9);me.in.pitch+=(AI.cmd.pitch-me.in.pitch)*k;me.in.roll+=(AI.cmd.roll-me.in.roll)*k;me.in.yaw+=(AI.cmd.yaw-me.in.yaw)*k}
function flyFormation(me,entry,anchor,side,abreast,back,up,dt){
 const s=squadOf(entry),AI=entry.ai;
 const fl=Math.hypot(anchor.fwd.x,anchor.fwd.z)||1,fx=anchor.fwd.x/fl,fz=anchor.fwd.z/fl,rx=-fz,rz=fx;
 const tp=s.tp.set(anchor.pos.x+rx*side*abreast-fx*back,anchor.pos.y+up,anchor.pos.z+rz*side*abreast-fz*back);
 const alt=me.pos.y-groundH(me.pos.x,me.pos.z);
 let vx,vy,vz;
 if(alt<240&&me.vel.y<0){
  vx=me.fwd.x*180;vy=75;vz=me.fwd.z*180;
 }else{
  const ex=tp.x-me.pos.x,ey=tp.y-me.pos.y,ez=tp.z-me.pos.z;
  const kp=0.12;
  let cx=ex*kp,cy=ey*kp,cz=ez*kp;
  const cm=Math.sqrt(cx*cx+cy*cy+cz*cz);
  if(cm>60){const sc=60/cm;cx*=sc;cy*=sc;cz*=sc}
  vx=anchor.vel.x+cx;vy=anchor.vel.y+cy;vz=anchor.vel.z+cz;
  const lag=ex*anchor.fwd.x+ey*anchor.fwd.y+ez*anchor.fwd.z;
  if(lag>60&&ey<=20)vy-=clamp((lag-60)*0.45,0,120);
  const cap=Math.max(147,anchor.speed+2);
  const vn0=Math.sqrt(vx*vx+vy*vy+vz*vz);
  if(vn0>cap){const sc=cap/vn0;vx*=sc;vy*=sc;vz*=sc}
  if(lag>60)me.thr=1;
 }
 const vn=Math.sqrt(vx*vx+vy*vy+vz*vz);
 s.aim.set(me.pos.x+vx*5,me.pos.y+vy*5,me.pos.z+vz*5);
 if(me.thr!==1)me.thr=clamp(anchor.thr+(vn-me.speed)*0.05,0,1);
 AI.fireT=0;AI.maneuver=null;
 steerLevel(me,AI,s.aim,dt,1);applyStick(me,AI,dt);
}
function nearestHostile(me,entry){
 let best=null,bd=Infinity;
 for(const e of AC){
  if(e===entry||e.team===entry.team)continue;
  const p=e.p;if(p.dead||p.gone)continue;
  const d=me.pos.distanceToSquared(p.pos);
  if(d<bd||(d===bd&&(!best||e.id<best.id))){best=e;bd=d}
 }
 return best;
}
function flyBreakOff(me,entry,dt){
 const s=squadOf(entry),AI=entry.ai;
 const near=nearestHostile(me,entry);
 let ax=0,az=1;
 if(near){ax=me.pos.x-near.p.pos.x;az=me.pos.z-near.p.pos.z;const l=Math.hypot(ax,az)||1;ax/=l;az/=l}
 const alt=me.pos.y-groundH(me.pos.x,me.pos.z);
 const ay=alt<700?Math.max(me.pos.y,Math.max(900,groundH(me.pos.x+ax*2200,me.pos.z+az*2200)+500)):Math.max(me.pos.y,900);
 s.aim.set(me.pos.x+ax*2200,ay,me.pos.z+az*2200);
 me.thr=alt<260?1:clamp(0.75+ (me.speed<Math.max(150,near?near.p.speed:150)?0.25:0),0,1);
 AI.fireT=0;AI.maneuver=null;
 steerLevel(me,AI,s.aim,dt);applyStick(me,AI,dt);
}
const WING_SIDES=[[1,85,70,5],[-1,85,80,5],[0,0,150,10]];
function wingmanAttack(me,entry,tgt,dt,anchor){
 const s=squadOf(entry),AI=entry.ai,rank=entry.rank,tg=tgt.p;
 AI.fireT-=dt;
 const dist=me.pos.distanceTo(tg.pos);
 if(dist>1300)s.aim.copy(tg.pos).addScaledVector(tg.vel,1.2);
 else{const tof=tofFor(gunFor(me),dist);s.aim.copy(tg.pos).addScaledVector(_v2.subVectors(tg.vel,me.vel),tof);s.aim.y+=.5*G*tof*tof}
 if(anchor&&anchor.p){const ay=anchor.p.pos.y;s.aim.y=clamp(s.aim.y,ay-120,ay+120)}
 me.thr=dist<280&&me.speed-tg.speed>20?.45:1;
 AI.maneuver=null;
 steerLevel(me,AI,s.aim,dt);
 applyStick(me,AI,dt);
 if(dist<rank.range){
  const tof=tofFor(gunFor(me),dist),lp=_v2.copy(tg.pos).addScaledVector(_v3.subVectors(tg.vel,me.vel),tof);lp.y+=.5*G*tof*tof;
  const ang=me.fwd.angleTo(lp.sub(me.pos));
  if(ang<rank.cone||(dist<380&&ang<rank.cone*2.2))AI.fireT=rank.react*1.3+.12;
 }
 const hurt=me.dm.pilot===1;
 runGuns(me,AI.fireT>0&&!me.out,dt,rank.err*(hurt?1.6:1));
}
const sqSay=(entry,s,cdKey,cd,text)=>{if(s[cdKey]>0)return;s[cdKey]=cd;radio(entry.callsign||'Wingman',text)};
function wingmanThink(me,entry,dt){
 if(me.dead)return;
 const s=squadOf(entry),AI=entry.ai;
 s.sixCd=Math.max(0,s.sixCd-dt);s.engageCd=Math.max(0,s.engageCd-dt);s.hitCd=Math.max(0,s.hitCd-dt);s.rejoinCd=Math.max(0,s.rejoinCd-dt);
 const prev=s.mode;
 if(me.dm.engDead||me.disabled){s.mode='glide';AI.fireT=0;glideSquad(me,AI,dt);return}
 if(!s.brokenOff&&(me.dm.eng<ENG_HP*.35||me.fuel<me.spec.fuel*.25)){
  s.brokenOff=true;s.mode='breakoff';s.engaged=false;s.tgtEntry=null;entry.target=null;AI.maneuver=null;
  sqSay(entry,s,'hitCd',10,"I'M HIT — BREAKING OFF");
 }
 if(s.brokenOff){s.mode='breakoff';flyBreakOff(me,entry,dt);return}
 if(!PL||PL.dead){
  // no player to cover: fight on as a normal fighter
  const te=pickTarget(entry,dt);
  s.mode='fallback';s.engaged=false;s.tgtEntry=null;
  aiThink(me,te?te.p:SQ_DEAD,AI,entry.rank,dt);return;
 }
 // hostile on the player's six (within ~700 m behind, dot with player fwd < 0)
 if(s.sixCd<=0){
  for(const e of AC){
   if(e===entry||e.team===entry.team)continue;
   const hp=e.p;if(hp.dead||hp.gone)continue;
   const dx=hp.pos.x-PL.pos.x,dy=hp.pos.y-PL.pos.y,dz=hp.pos.z-PL.pos.z;
   const d2=dx*dx+dy*dy+dz*dz;
   if(d2>700*700)continue;
   if(dx*PL.fwd.x+dy*PL.fwd.y+dz*PL.fwd.z<0){sqSay(entry,s,'sixCd',6,'BANDIT ON YOUR SIX, BREAK!');break}
  }
 }
 const order=s.order||'auto';
 const enLive=EN&&!EN.dead&&!EN.gone&&EN.ac&&EN.ac.team!==entry.team?EN.ac:null;
 const near=nearestHostile(me,entry);
 let tgt=null,atkTgt=false;
 if(order==='attack'){
  const des=PL.ac&&PL.ac.target;
  if(des&&!des.isPlayer&&des.team!==entry.team&&!des.p.dead&&!des.p.gone){tgt=des;atkTgt=true}
  else if(EN&&!EN.dead&&!EN.gone){for(const e of AC)if(e.p===EN&&e.team!==entry.team){tgt=e;atkTgt=true;break}}
 }
 if(!tgt&&order==='cover'){
  let bd=Infinity;
  for(const e of AC){
   if(e===entry||e.team===entry.team)continue;
   const hp=e.p;if(hp.dead||hp.gone)continue;
   const dx=hp.pos.x-PL.pos.x,dy=hp.pos.y-PL.pos.y,dz=hp.pos.z-PL.pos.z;
   const d2=dx*dx+dy*dy+dz*dz;
   if(d2>700*700)continue;
   if(dx*PL.fwd.x+dy*PL.fwd.y+dz*PL.fwd.z>0.25*Math.sqrt(d2))continue;   // front half is not cover
   if(d2<bd||(d2===bd&&(!tgt||e.id<tgt.id))){tgt=e;bd=d2}
  }
 }else if(!tgt&&order!=='cover'){
  // default auto hunting (also fallback when the attack order's target is gone)
  if(enLive){const dP=PL.pos.distanceToSquared(EN.pos),dW=me.pos.distanceToSquared(EN.pos);if(dP<SQ_ENGAGE_R*SQ_ENGAGE_R||dW<SQ_ENGAGE_R*SQ_ENGAGE_R)tgt=enLive}
  if(!tgt&&near&&me.pos.distanceToSquared(near.p.pos)<SQ_ENGAGE_R*SQ_ENGAGE_R)tgt=near;
  if(!tgt&&s.engaged&&s.tgtEntry&&!s.tgtEntry.p.dead&&!s.tgtEntry.p.gone&&PL.pos.distanceToSquared(s.tgtEntry.p.pos)<SQ_KEEP_R*SQ_KEEP_R)tgt=s.tgtEntry;
  if(!tgt&&enLive&&PL.pos.distanceToSquared(EN.pos)<SQ_KEEP_R*SQ_KEEP_R&&s.engaged&&s.tgtEntry===enLive)tgt=enLive;
 }
 const leash=atkTgt?SQ_ATK_LEASH:SQ_FW_LEASH;
 if(tgt&&PL.pos.distanceToSquared(me.pos)>leash*leash)tgt=null;
 if(tgt){
  s.mode='engage';s.engaged=true;s.tgtEntry=tgt;
  if(prev!=='engage'&&prev!=='attack')sqSay(entry,s,'engageCd',8,'TALLY HO — ENGAGING');
  if(entry.target!==tgt){entry.target=tgt;AI.ghost=null;AI.t=0}
  wingmanAttack(me,entry,tgt,dt,PL);return;
 }
 const rejoining=prev==='engage'||prev==='attack'||prev==='breakoff';
 s.engaged=false;s.tgtEntry=null;s.mode='formation';entry.target=null;
 if(rejoining)sqSay(entry,s,'rejoinCd',8,'REJOINING');
 const ws=WING_SIDES[(entry.wingSlot||0)%WING_SIDES.length];
 flyFormation(me,entry,PL,ws[0],ws[1],ws[2],ws[3],dt);
}
function squadWingmanThink(me,entry,dt){
 if(me.dead)return;
 const s=squadOf(entry),AI=entry.ai;
 if(s.splitCd>0)s.splitCd-=dt;if(s.tailCd>0)s.tailCd-=dt;
 if(me.dm.engDead||me.disabled){s.mode='glide';s.splitT=0;AI.fireT=0;glideSquad(me,AI,dt);return}
 const leader=entry.leader;
 if(!leader||leader.p.dead||leader.p.gone){
  s.mode='fallback';s.splitT=0;s.threatT=0;s.threatBy=null;s.attacking=false;
  const te=pickTarget(entry,dt);
  aiThink(me,te?te.p:SQ_DEAD,AI,entry.rank,dt);return;
 }
 const lp=leader.p;
 if(!s.sideSet){const dx0=me.pos.x-lp.pos.x,dy0=me.pos.y-lp.pos.y,dz0=me.pos.z-lp.pos.z;s.side=(dx0*lp.right.x+dy0*lp.right.y+dz0*lp.right.z)>=0?1:-1;s.sideSet=true}
 const prevShots=s.lastShots;s.lastShots=PL?PL.shots:0;
 const playerFiring=!!(PL&&!PL.dead&&PL.shots>prevShots);
 let threat=null,threatD2=Infinity,fromBehind=false,attackedBehind=false;
 for(const e of AC){
  if(e===entry||e.team===entry.team)continue;
  const ep=e.p;if(ep.dead||ep.gone||e.kind!=='fighter')continue;
  const dx=ep.pos.x-lp.pos.x,dy=ep.pos.y-lp.pos.y,dz=ep.pos.z-lp.pos.z;
  const d2=dx*dx+dy*dy+dz*dz;
  if(d2>SQ_ENGAGE_R*SQ_ENGAGE_R)continue;
  let isThreat;
  const behind=(-dx*lp.fwd.x-dy*lp.fwd.y-dz*lp.fwd.z)>0.1*Math.sqrt(d2);
  if(e.isPlayer){
   isThreat=(EN===lp)||(playerFiring&&d2<900*900&&behind);
  }else isThreat=e.target===leader;
  if(!isThreat)continue;
  if(behind){fromBehind=true;if(e.isPlayer&&playerFiring)attackedBehind=true}
  if(d2<threatD2){threatD2=d2;threat=e}
 }
 if(threat){s.threatT=SQ_THREAT_T;s.threatBy=threat;if(attackedBehind&&s.tailCd<=0){s.tailCd=10;radio(entry.callsign||'Wingman',"HE'S ON MY TAIL!")}}
 else if(s.threatT>0){s.threatT-=dt;if(s.threatT<=0)s.threatBy=null}
 if(s.threatT>0&&fromBehind&&s.splitCd<=0&&s.splitT<=0){
  s.splitT=SQ_SPLIT_T;s.splitCd=SQ_SPLIT_CD;
 }
 if(s.splitT>0){
  s.splitT-=dt;s.mode='split';s.attacking=false;
  me.thr=1;
  const mfl=Math.hypot(me.fwd.x,me.fwd.z)||1,mfx=me.fwd.x/mfl,mfz=me.fwd.z/mfl,mrx=-mfz,mrz=mfx;
  s.aim.set(me.pos.x+mrx*s.side*240+mfx*140,me.pos.y+55,me.pos.z+mrz*s.side*240+mfz*140);
  AI.fireT=0;AI.maneuver=null;
  steerLevel(me,AI,s.aim,dt,1.15);applyStick(me,AI,dt);return;
 }
 const tb=s.threatBy;
 const distL2=me.pos.distanceToSquared(lp.pos);
 if(s.threatT>0&&tb&&!tb.p.dead&&!tb.p.gone&&(s.attacking?distL2<SQ_LEASH_OFF*SQ_LEASH_OFF:distL2<SQ_LEASH_ON*SQ_LEASH_ON)){
  s.attacking=true;s.mode='attack';
  if(entry.target!==tb){entry.target=tb;AI.ghost=null;AI.t=0}
  wingmanAttack(me,entry,tb,dt,leader);return;
 }
 s.attacking=false;s.mode='formation';entry.target=null;
 flyFormation(me,entry,lp,s.side,220,120,6,dt);
}

function squadLeaderThink(me,entry,dt){
 const w=entry.wingman;
 if(w&&!w.p.dead&&!w.p.gone&&w.squad&&w.squad.splitT>0){
  const s=squadOf(entry);
  const fl=Math.hypot(me.fwd.x,me.fwd.z)||1,fx=me.fwd.x/fl,fz=me.fwd.z/fl,rx=-fz,rz=fx;
  const side=w.squad.side;
  s.aim.set(me.pos.x+rx*(-side)*260+fx*140,me.pos.y+60,me.pos.z+rz*(-side)*260+fz*140);
  me.thr=1;entry.ai.fireT=0;entry.ai.maneuver=null;
  steerLevel(me,entry.ai,s.aim,dt,1.15);applyStick(me,entry.ai,dt);
  return;
 }
 const te=pickTarget(entry,dt),tgt=te?te.p:SQ_DEAD;
 aiThink(me,tgt,entry.ai,entry.rank,dt);
}

// ---------- wingman command keys (desktop only; non-Duel) ----------
const WING_ACK={attack:'COPY — ATTACKING YOUR TARGET',cover:'ROGER — COVERING YOU',auto:'BACK TO PATROL'};
function wingOrder(key){
 if(!PL||!PL.team||(mission&&mission.legacyDuel))return null;
 const req=key==='1'?'attack':key==='2'?'cover':'auto';
 const wings=AC.filter(e=>!e.isPlayer&&e.team===PL.team&&e.kind==='fighter'&&!e.p.dead&&!e.p.gone);
 if(!wings.length)return null;
 const cur=squadOf(wings[0]).order||'auto';
 const next=req==='auto'||cur===req?'auto':req;
 for(const e of wings){const s=squadOf(e);s.order=next}
 radio(wings[0].callsign||'Wingman',WING_ACK[next]);
 return next;
}

export {RANKS, CALLSIGNS, canSee, aiThink, pickTarget, bomberThink, wingmanThink, squadWingmanThink, squadLeaderThink, wingOrder};
