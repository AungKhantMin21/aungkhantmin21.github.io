import {$,rnd,clamp,coarse,GTOLS,rankSel,gTolSel,PL,EN,rank,callsign,enModel,AUTO,AC,duel,mission,customCfg,newAI,setEN,setAI,setRank,setCallsign,setDuel,setState,setPaused,setMission} from './state.js';
import {SPEC} from './data/planes.js';
import {ERAS,DEFAULT_ERA} from './data/eras.js';
import {MAPS,DEFAULT_MAP} from './data/maps.js';
import {MISSIONS,DEFAULT_MISSION,CUSTOM_CAP,CUSTOM_CAP_COARSE,buildCustomMission} from './data/missions.js';
import {RANKS,CALLSIGNS} from './ai.js';
import {mkAir,resetAir,place,clearWorldBits,BUL,PARTS,setOilScreen,setHitLog,setMsgs,setEscapeT,setBingoSaid,setFightT,setMerged,setMinDist,setEndT,setOutcome,setHitFlash,setBanner,outcome,refreshDesignated,setDesignatedT,bombsLive,resetHarbour,harbourHP} from './sim.js';
import {initAudio,startLoops,sfx} from './audio.js';
import {show,camOff,addBanditDown} from './main.js';
import {buildSpitfire,buildBf109,getAircraftData} from './models.js';
import {radio,clearRadio} from './radio.js';
import {ISL,groundH} from './world.js';
import {GT,resetGround,spawnTargets} from './ground.js';

// ---------- mission framework ----------
const allyModels=[],missionEvents=[];
function hidePools(){for(const m of enModel)m.g.visible=false;for(const m of allyModels)m.g.visible=false}
function resolveEnv(def){return{era:ERAS[def.era]||ERAS[DEFAULT_ERA],map:MAPS[def.map]||MAPS[DEFAULT_MAP]}}
function resolvePlane(env,id){
 const p=env.era&&env.era.planes;
 return SPEC[id]?id:(p&&SPEC[p[id]]?p[id]:id);
}
function resolveRank(f,def){
 if(def.legacyDuel)return RANKS[Math.min(3,rankSel+Math.floor((duel-1)/2))];
 if(f.rank==='menu')return RANKS[rankSel];
 return RANKS.find(r=>r.n===f.rank)||RANKS[rankSel];
}
function pickCallsign(used){
 for(let n=0;n<20;n++){const c=CALLSIGNS[Math.floor(Math.random()*CALLSIGNS.length)];if(!used.has(c)){used.add(c);return c}}
 const c=CALLSIGNS.find(x=>!used.has(x))||CALLSIGNS[0];used.add(c);return c;
}
function missionEvent(type,p,why){
 if(!mission||mission.legacyDuel)return;
 const ac=p.ac,cs=ac?ac.callsign:'';
 const shooter=p.lastHitBy;
 const by=shooter?(shooter.ac&&shooter.ac.isPlayer?'Player':shooter.ac?shooter.ac.callsign:''):'';
 missionEvents.push({type,team:p.team,callsign:cs,plane:ac?ac.plane:'',why,by,byTeam:shooter?shooter.team:''});
 if(type==='kill'&&PL&&p.team!==PL.team){
   if(p.lastHitBy===PL)addBanditDown();
   if(!outcome)setBanner({t:0,big:'BANDIT DOWN!',small:`${why} · "${cs}"`});
 }
}
function missionObjective(def=mission){
 const o=def&&def.objectives&&def.objectives[0];if(!o)return null;
 if(o.type==='destroy'){let dead=0;for(const e of AC){if(e.team!==o.team)continue;if(o.kind&&e.kind!==o.kind)continue;if(o.role&&e.role!==o.role)continue;if(e.p.dead||e.p.gone)dead++}
   return{obj:o,text:o.text,done:dead>=o.count,count:dead,total:o.count}}
 if(o.type==='strike'){const dead=GT.filter(g=>g.dead).length;return{obj:o,text:o.text,done:dead>=o.count,count:dead,total:o.count}}
 return{obj:o,text:o.text||'',done:false,count:0,total:o.count||0};
}
function evaluateMission(dt){
 if(!mission||mission.legacyDuel||outcome)return;
 const hb=mission.harbour;
 if(hb&&harbourHP<=0){setOutcome('lose','harbour');setEndT(5);setBanner({t:0,big:'HARBOUR DESTROYED',small:'The bombers got through'});return}
 const pr=mission.protect;
 if(pr){let alive=0;for(const e of AC)if(e.team===pr.team&&e.kind===pr.kind&&!e.p.dead&&!e.p.gone){alive++;break}
  if(!alive){setOutcome('lose','bombers');setEndT(5);setBanner({t:0,big:'BOMBERS LOST',small:'The bombers were shot down'});return}}
 const st=missionObjective();
 if(st&&st.done){
   if(hb&&bombsLive()>0)return;
   setOutcome('win');setEndT(5);setBanner({t:0,big:'MISSION COMPLETE',small:mission.winText||'All bandits destroyed'});return
 }
}
// ---------- Strike: pick a non-harbour island, solve a ~30 m slope point toward origin, lay out the outpost ----------
const STRIKE_OFFSETS=[[0,0],[14,0],[28,0],[-12,6],[10,20],[42,0],[24,20],[56,0]];
function prepareStrike(def){
 let isl=null,bd=Infinity,fallback=null,fbD=Infinity;
 for(const s of ISL){
  if(s.bx===0&&s.bz===2600)continue;
  const D=Math.hypot(s.bx,s.bz)||1,ux=-s.bx/D,uz=-s.bz/D;
  let dc=0;
  for(;dc<s.r*.8;dc+=2){if(groundH(s.bx+ux*dc,s.bz+uz*dc)<35)break}
  const fits=dc<s.r*.8;
  if(fits&&D<bd){isl=s;bd=D}
  if(D<fbD){fallback=s;fbD=D}
 }
 if(!isl)isl=fallback;
 if(!isl)return null;
 const D=Math.hypot(isl.bx,isl.bz)||1,ux=-isl.bx/D,uz=-isl.bz/D,tx=-uz,tz=ux;
 let d=0;
 for(;d<isl.r*1.1;d+=2){if(groundH(isl.bx+ux*d,isl.bz+uz*d)<35)break}
 d=clamp(d,isl.r*.2,isl.r*.8);
 const ax=isl.bx+ux*d,az=isl.bz+uz*d;
 const sx=ax+ux*4500,sz=az+uz*4500,yaw=Math.atan2(ux,uz);
 const kinds=(def.strike.targets&&def.strike.targets.length?def.strike.targets:MISSIONS.strike.strike.targets).slice(0,8);
 const list=[];
 for(let i=0;i<kinds.length;i++){
  const off=STRIKE_OFFSETS[i]||[i*14,0],a=off[0];let ro=off[1];
  let x=ax+tx*a+ux*ro,z=az+tz*a+uz*ro;
  for(let k=0;k<40&&groundH(x,z)<4;k++){ro-=2;x=ax+tx*a+ux*ro;z=az+tz*a+uz*ro}
  const kind=kinds[i];
  const tyaw=kind==='gun'?Math.atan2(-ux,-uz):Math.atan2(-tx,-tz);
  list.push({kind,x,z,yaw:tyaw});
 }
 resetGround();spawnTargets(list);
 def.strike.area={x:ax,z:az};
 const dist=Math.hypot(sx-ax,sz-az);
 return {ax,az,sx,sz,yaw,thr:.9,count:GT.length,
  banner:{t:0,big:'STRIKE',small:`${GT.length} TARGETS · 12 O'CLOCK LOW · ${(dist/1000).toFixed(1)} KM`}};
}
function startMission(id){
 const def=id==='custom'?buildCustomMission(customCfg,coarse?CUSTOM_CAP_COARSE:CUSTOM_CAP):(MISSIONS[id]||MISSIONS[DEFAULT_MISSION]),env=resolveEnv(def);
 clearRadio();def._bombsAwayT=-999;
 setMission(def);
 initAudio();startLoops();
 if(def.legacyDuel)setDuel(duel+1);
 hidePools();clearWorldBits();resetHarbour(def.harbour);resetGround();
 const strike=!def.legacyDuel&&def.strike?prepareStrike(def):null;
 // callsigns are chosen before resetAir so Duel keeps the original RNG order
 const used=new Set(),plan=[];
 for(const f of def.flights)for(let i=0;i<(f.count||1);i++)plan.push({f,rank:resolveRank(f,def),callsign:f.callsigns?pickCallsign(used):''});
 AC.length=0;
 const playerEntry={id:0,team:'allies',kind:'fighter',isPlayer:true,p:PL,ai:null,rank:null,callsign:'',plane:resolvePlane(env,def.player.plane),target:null};
 AC.push(playerEntry);PL.ac=playerEntry;PL.team='allies';
 resetAir(PL,SPEC[playerEntry.plane].fuel);
 const st=def.player.start;
 if(strike)place(PL,strike.sx,1500,strike.sz,strike.yaw);else place(PL,st.x,st.y,st.z,st.yaw||0);
 PL.thr=strike?strike.thr:(def.player.thr??.9);PL.gTol=GTOLS[gTolSel].tol;PL.lastHitBy=null;
 let bfSlot=0,allySlot=0;
 for(const it of plan){
   const f=it.f,pid=resolvePlane(env,f.plane),spec=SPEC[pid];
   let model;
   if(pid==='bf109'||spec.model==='bf'){
     const slot=def.legacyDuel?RANKS.indexOf(it.rank):bfSlot++;
     while(enModel.length<=slot){const m=buildBf109(getAircraftData().bf);m.g.visible=false;enModel.push(m)}
     model=enModel[slot];
   }else{
     const slot=allySlot++;
     while(allyModels.length<=slot){const m=buildSpitfire(getAircraftData().spit);m.g.visible=false;allyModels.push(m)}
     model=allyModels[slot];
   }
   model.g.scale.setScalar(spec.scale||1);
   const p=mkAir(model,spec);
   const entry={id:AC.length,team:f.team,kind:f.kind||'fighter',isPlayer:false,p,ai:newAI(),rank:it.rank,callsign:it.callsign,plane:pid,target:null,route:f.route||null,wp:0,bombCfg:f.bombs||null,bombsLeft:f.bombs?f.bombs.count:0,bombT:0,dropped:false};
   p.ac=entry;p.team=f.team;
   resetAir(p,spec.fuel);
   const sp=f.spawn,sx=sp.x[0]===sp.x[1]?sp.x[0]:rnd(sp.x[0],sp.x[1]),sy=(sp.yBase||0)+(sp.y[0]===sp.y[1]?sp.y[0]:rnd(sp.y[0],sp.y[1])),sz=sp.z[0]===sp.z[1]?sp.z[0]:rnd(sp.z[0],sp.z[1]);
   place(p,sx,sy,sz,sp.yaw);
   if(f.speed){p.speed=f.speed;p.vel.copy(p.fwd).multiplyScalar(f.speed)}
   p.thr=f.thr??(f.team==='axis'?.95:.9);p.gTol=it.rank.gTol;
   if(f.bailT)p.bailT=rnd(2.5,7)*(1.4-it.rank.smart*.6);
   AC.push(entry);
 }
 if(!def.legacyDuel){
  const enemyFighters=new Map(),allyFighters=[];
  for(const e of AC){
   if(e.isPlayer||e.kind!=='fighter')continue;
   if(e.team===playerEntry.team){e.wingSlot=allyFighters.length;allyFighters.push(e)}
   else{let arr=enemyFighters.get(e.team);if(!arr){arr=[];enemyFighters.set(e.team,arr)}arr.push(e)}
  }
  for(const arr of enemyFighters.values()){
   for(let i=0;i<arr.length;i++){
    const e=arr[i];e.slot=i;e.leader=null;e.wingman=null;
    if(i%2===1){const l=arr[i-1];e.leader=l;l.wingman=e}
   }
  }
 }
 setOilScreen(0);setHitLog([]);setMsgs([]);setEscapeT(0);setBingoSaid(false);
 for(const b of BUL){b.life=0;b.m.visible=false}for(const p of PARTS){p.life=0;p.s.visible=false}
 AUTO.ghost=null;AUTO.seen=true;AUTO.why='';AUTO.t=0;AUTO.mode='attack';AUTO.maneuver=null;AUTO.manT=0;AUTO.fireT=0;AUTO.cmd={pitch:0,roll:0,yaw:0};
 missionEvents.length=0;
 setState('fight');setPaused(false);setFightT(0);setMerged(false);setMinDist(1e9);setEndT(0);setOutcome(null);setHitFlash(0);
 const enemyEntry=AC.find(e=>!e.isPlayer&&e.team!==playerEntry.team)||AC[1];
 if(def.legacyDuel){
   setRank(enemyEntry.rank);setCallsign(enemyEntry.callsign);enemyEntry.target=playerEntry;
   setEN(enemyEntry.p);setAI(enemyEntry.ai);
   setBanner({t:0,big:`BANDIT · ${rank.n.toUpperCase()}`,small:`"${callsign}" · 12 o'clock · 2.7 km`});
 }else{
   if(enemyEntry){setRank(enemyEntry.rank);setCallsign(enemyEntry.callsign)}
   setDesignatedT(0);refreshDesignated();
   setBanner(strike?strike.banner:(def.banner?{t:0,big:def.banner.big,small:def.banner.small}:{t:0,big:def.title.toUpperCase(),small:def.brief}));
   const type=def.id==='custom'?String(def.title||'').toLowerCase():def.id;
   let rl;
   if(type==='intercept'){const n=AC.filter(e=>e.team!==playerEntry.team&&e.kind==='bomber').length;rl=`TALLY HO — ${n} BOMBERS TWELVE O'CLOCK LOW`}
   else if(type==='escort')rl='PROTECT THE BOMBERS — BOUNCE THEM OFF';
   else if(type==='strike')rl='TARGETS TWELVE O\'CLOCK LOW — STRAFE THE OUTPOST';
   else rl="BANDITS TWELVE O'CLOCK — CLEARED TO ENGAGE";
   radio('CONTROL',rl,1.0);
 }
 show(null);$('hudbtns').hidden=false;camOff.set(0,4.6,21);sfx.call();
 try{if(coarse&&document.documentElement.requestFullscreen&&!document.fullscreenElement)document.documentElement.requestFullscreen().then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{})}catch(e){}
 try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}
}
const startDuel=()=>startMission('duel');

export {startMission,startDuel,missionEvent,evaluateMission,missionObjective,missionEvents,MISSIONS,DEFAULT_MISSION};
