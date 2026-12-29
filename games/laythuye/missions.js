import {$,PI,rnd,coarse,GTOLS,rankSel,gTolSel,PL,EN,rank,callsign,enModel,AI,AUTO,state,paused,duel,setEN,setRank,setCallsign,setDuel,setState,setPaused} from './state.js';
import {SPEC} from './data/planes.js';
import {RANKS,CALLSIGNS} from './ai.js';
import {mkAir,resetAir,place,clearWorldBits,BUL,PARTS,setOilScreen,setHitLog,setMsgs,setEscapeT,setBingoSaid,setFightT,setMerged,setMinDist,setEndT,setOutcome,setHitFlash,setBanner} from './sim.js';
import {initAudio,startLoops,sfx} from './audio.js';
import {show,camOff} from './main.js';

// ---------- duel mission start ----------
function startDuel(){
 initAudio();startLoops();setDuel(duel+1);
 setRank(RANKS[Math.min(3,rankSel+Math.floor((duel-1)/2))]);setCallsign(CALLSIGNS[Math.floor(Math.random()*CALLSIGNS.length)]);
 enModel.forEach(m=>m.g.visible=false);const mi=RANKS.indexOf(rank);setEN(mkAir(enModel[mi],SPEC.bf109));
 clearWorldBits();
 resetAir(PL,SPEC.spit.fuel);place(PL,0,1500,0,0);PL.thr=.9;PL.gTol=GTOLS[gTolSel].tol;
 resetAir(EN,SPEC.bf109.fuel);place(EN,rnd(-160,160),1500+rnd(-120,120),-2700,PI);EN.thr=.95;EN.gTol=rank.gTol;EN.bailT=rnd(2.5,7)*(1.4-rank.smart*.6);
 setOilScreen(0);setHitLog([]);setMsgs([]);setEscapeT(0);setBingoSaid(false);
 for(const b of BUL){b.life=0;b.m.visible=false}for(const p of PARTS){p.life=0;p.s.visible=false}
 for(const A of[AI,AUTO]){A.ghost=null;A.seen=true;A.why='';A.t=0;A.mode='attack';A.maneuver=null;A.manT=0;A.fireT=0;A.cmd={pitch:0,roll:0,yaw:0}}
 setState('fight');setPaused(false);setFightT(0);setMerged(false);setMinDist(1e9);setEndT(0);setOutcome(null);setHitFlash(0);
 setBanner({t:0,big:`BANDIT · ${rank.n.toUpperCase()}`,small:`"${callsign}" · 12 o'clock · 2.7 km`});
 show(null);$('hudbtns').hidden=false;camOff.set(0,4.6,21);sfx.call();
 try{if(coarse&&document.documentElement.requestFullscreen&&!document.fullscreenElement)document.documentElement.requestFullscreen().then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{})}catch(e){}
 try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}
}

export {startDuel};
