import {clamp,rnd,invert,coarse,PL,state,paused,W,H,ins,hud,_q,AX,AY} from './state.js';
import {runGuns,msg,wingOrder} from './sim.js';
import {initAudio,sfx} from './audio.js';
import {pause,resume} from './main.js';

let lockCam=false;
// ---------- input ----------
const keys={};let stick={on:false,id:null,ox:0,oy:0,x:0,y:0},thrPtr=null,firePtrs=new Set();
const KEYMAP={w:'down',arrowup:'down',s:'up',arrowdown:'up',a:'left',arrowleft:'left',d:'right',arrowright:'right',q:'yl',e:'yr',shift:'thrUp',r:'thrUp',control:'thrDn',f:'thrDn',' ':'fire'};
const probe=document.createElement('div');probe.style.cssText='position:fixed;top:env(safe-area-inset-top,0px);left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);pointer-events:none;visibility:hidden';
const btnFire=()=>({x:W-ins.r-92,y:H-ins.b-86,r:56});
const btnLock=()=>({x:W-ins.r-196,y:H-ins.b-58,r:32});
const thrZone=()=>{const y=Math.max(ins.t+78,H*.2);return{x:W-ins.r-74,y,w:56,h:Math.max(90,H*.56-y)}};
function setThr(y){const tz=thrZone();PL.thr=clamp(1-(y-tz.y)/tz.h,0,1)}
const endPtr=e=>{if(stick.on&&e.pointerId===stick.id)stick.on=false;if(e.pointerId===thrPtr)thrPtr=null;firePtrs.delete(e.pointerId)};
function initInput(){
 addEventListener('keydown',e=>{const k=e.key.toLowerCase();
  if((k==='p'||k==='escape')&&state==='fight'){paused?resume():pause();return}
  if(k==='c'&&state==='fight'){lockCam=!lockCam;return}
  if(state==='fight'&&!coarse&&!paused&&(k==='1'||k==='2'||k==='3')){wingOrder(k);e.preventDefault();return}
  const m=KEYMAP[k];if(m&&state==='fight'){keys[m]=true;e.preventDefault()}});
 addEventListener('keyup',e=>{const m=KEYMAP[e.key.toLowerCase()];if(m)keys[m]=false});
 addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
 document.body.appendChild(probe);
 hud.addEventListener('pointerdown',e=>{
  if(state!=='fight'||paused)return;initAudio();
  const x=e.clientX,y=e.clientY,f=btnFire(),l=btnLock(),tz=thrZone();
  try{hud.setPointerCapture(e.pointerId)}catch(_){}
  if(Math.hypot(x-l.x,y-l.y)<l.r+10){lockCam=!lockCam;sfx.tone();return}
  if(x>tz.x-20&&y>tz.y-20&&y<tz.y+tz.h+20){thrPtr=e.pointerId;setThr(y);return}
  if(Math.hypot(x-f.x,y-f.y)<f.r+24||(x>W*.55&&y>H*.55)){firePtrs.add(e.pointerId);return}
  if(x<W*.5){stick={on:true,id:e.pointerId,ox:x,oy:y,x,y};return}
 });
 hud.addEventListener('pointermove',e=>{if(stick.on&&e.pointerId===stick.id){stick.x=e.clientX;stick.y=e.clientY}if(e.pointerId===thrPtr)setThr(e.clientY)});
 hud.addEventListener('pointerup',endPtr);hud.addEventListener('pointercancel',endPtr);
}
const kin={pitch:0,roll:0,yaw:0};
function playerInput(dt){
 let pitch=0,roll=0,yaw=0;
 if(stick.on){const R=70,dx=clamp((stick.x-stick.ox)/R,-1,1),dy=clamp((stick.y-stick.oy)/R,-1,1);
   const ex=v=>Math.sign(v)*Math.abs(v)**1.5;roll=ex(dx);pitch=ex(invert?-dy:dy)}
 const tp=(keys.up?1:0)-(keys.down?1:0),tr=(keys.right?1:0)-(keys.left?1:0),ty=(keys.yr?1:0)-(keys.yl?1:0);
 const r=Math.min(1,dt*5);kin.pitch+=(tp-kin.pitch)*r;kin.roll+=(tr-kin.roll)*r;kin.yaw+=(ty-kin.yaw)*r;
 if(tp||Math.abs(kin.pitch)>.02)pitch=kin.pitch;if(tr||Math.abs(kin.roll)>.02)roll=kin.roll;yaw=kin.yaw;
 if(keys.thrUp)PL.thr=Math.min(1,PL.thr+dt*.6);if(keys.thrDn)PL.thr=Math.max(0,PL.thr-dt*.6);
 const wk=PL.dm.pilot===1?.75:1;PL.in.pitch=pitch*wk;PL.in.roll=roll*wk;PL.in.yaw=yaw;
 const hasAmmo=PL.guns.some(g=>g.left>0&&!g.jam);
 const firing=(keys.fire||firePtrs.size>0)&&hasAmmo&&!PL.out;
 if(firing&&!PL.jam){PL.heat+=dt/5.5;if(Math.random()<dt*14){_q.setFromAxisAngle(AX,rnd(-.003,.0045));PL.q.multiply(_q);_q.setFromAxisAngle(AY,rnd(-.0025,.0025));PL.q.multiply(_q)}}
 else PL.heat=Math.max(0,PL.heat-dt*(PL.jam?.32:.22));
 if(PL.heat>=1&&!PL.jam){PL.heat=1;PL.jam=true;sfx.jam();msg('GUN BARRELS OVERHEATED')}
 if(PL.jam&&PL.heat<.3){PL.jam=false;sfx.ready()}
 runGuns(PL,firing&&!PL.jam,dt,.0012+PL.heat*.006);
}

export function clearInput(){for(const k in keys)keys[k]=false;firePtrs.clear();stick.on=false;thrPtr=null}

export {keys, stick, thrPtr, firePtrs, lockCam, probe, btnFire, btnLock, thrZone, setThr, endPtr, kin, playerInput, initInput};
