import * as TSL from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {T,rnd,coarse,store,GTOLS,$,PL,EN,rank,callsign,enModel,state,paused,duel,rankSel,gTolSel,invert,AC,mission,missionSel,customCfg,setCustomCfg,setPL,setEN,setAI,setRank,setState,setPaused,setDuel,setRankSel,setGTolSel,setInvert,setMission,setMissionSel,W,H,setW,setH,setIns,AX,AY,_q,_v,_v2,_v3} from './state.js';
import {renderer,PRESETS,PRESET_ORDER,quality,qName,pixelScale,setQName,setQuality,setPixelScale} from './renderer.js';
import {scene,cam,getWaterMat,sunL,updWorld,cloudInteract} from './world.js';
import {loadAircraftModels,buildSpitfire,buildBf109,updatePlaneVisual} from './models.js';
import {mkAir,resetAir,place,simulate,fly,clearWorldBits,BUL,PARTS,part,stepParts,setKick,kick,setBanner,banner,outcome,outcomeWhy,drawKind,fightT,shake} from './sim.js';
import {RANKS} from './ai.js';
import {drawHUD,setDPRH} from './hud.js';
import {probe,clearInput,lockCam,initInput} from './input.js';
import {SPEC} from './data/planes.js';
import {loops,sfx} from './audio.js';
import {startMission,missionObjective} from './missions.js';
import {clearRadio} from './radio.js';
import {resetGround} from './ground.js';
import {MISSIONS,DEFAULT_MISSION,CUSTOM_DEFAULTS,CUSTOM_CAP,CUSTOM_CAP_COARSE,clampCustom,customRange} from './data/missions.js';

let streak=0,bestStreak=+store.get('best',0)||0,totalKills=+store.get('kills',0)||0;

const camOff=new T.Vector3(0,3.6,15),camLook=new T.Vector3();
let last=0,menuT=0;
// ---------- camera ----------
const _m=new T.Matrix4(),_cq=new T.Quaternion();
function updCam(dt,menu){
 const p=PL;let target,lookAt,up=_v3.copy(p.up);
 if(menu){menuT+=dt;const a=menuT*.18;target=_v.set(Math.sin(a)*16,4+Math.sin(menuT*.3)*2,Math.cos(a)*16).add(p.pos);lookAt=_v2.copy(p.pos);up.set(0,1,0);
   cam.position.copy(target);cam.up.copy(up);cam.lookAt(lookAt);return}
 const focus=(p.dead&&p.gone)?(EN||p):p;
 if((lockCam||p.dead)&&EN&&!(EN.dead&&EN.gone)&&!(p.dead&&p.gone)){
   const src=p.dead?EN:p,dst=p.dead?(p.gone?null:p):EN;
   if(dst){const dir=_v.subVectors(dst.pos,src.pos).normalize();
     const want=_v2.copy(dir).multiplyScalar(-22).addScaledVector(src.up,5.5);camOff.lerp(want,1-Math.exp(-dt*5));
     cam.position.copy(src.pos).add(camOff);lookAt=_v.copy(dst.pos);up.copy(src.up);if(src.up.y<0)up.lerp(AY,.5)}
   else{cam.position.copy(src.pos).add(camOff);lookAt=src.pos}}
 else{const f=focus;
   const want=_v2.set(0,4.6,21).applyQuaternion(f.q);camOff.lerp(want,1-Math.exp(-dt*7));
   cam.position.copy(f.pos).add(camOff);lookAt=_v.copy(f.fwd).multiplyScalar(90).add(f.pos).addScaledVector(f.up,5.5);up.copy(f.up)}
 _m.lookAt(cam.position,lookAt,up);_cq.setFromRotationMatrix(_m);cam.quaternion.slerp(_cq,1-Math.exp(-dt*12));
 if(shake>0){cam.position.x+=rnd(-1,1)*shake*.3;cam.position.y+=rnd(-1,1)*shake*.3}
 if(kick>.01&&!PL.dead){cam.position.addScaledVector(PL.fwd,-kick*.9).addScaledVector(PL.up,rnd(-.25,.25)*kick).addScaledVector(PL.right,rnd(-.25,.25)*kick);
   _q.setFromAxisAngle(AX,rnd(-.004,.006)*kick);cam.quaternion.multiply(_q)}
 setKick(kick*Math.exp(-dt*9));
 const fov=66+kick*2.2+Math.max(0,PL.speed-130)*.02;if(Math.abs(cam.fov-fov)>.05){cam.fov=fov;cam.updateProjectionMatrix()}
}

// ---------- UI, debrief, pause, menu wiring ----------
const show=id=>['menu','result','pause'].forEach(x=>$(x).hidden=x!==id);
function renderMenu(){$('mStreak').textContent=bestStreak;$('mKills').textContent=totalKills;
 [0,1,2].forEach(i=>$('r'+i).setAttribute('aria-pressed',String(i===rankSel)));$('i0').setAttribute('aria-pressed',String(!invert));$('i1').setAttribute('aria-pressed',String(invert));
 [0,1,2].forEach(i=>$('g'+i).setAttribute('aria-pressed',String(i===gTolSel)));
 const def=MISSIONS[missionSel]||MISSIONS[DEFAULT_MISSION];
 const eb=document.querySelector('#menu .eyebrow');if(eb)eb.textContent=def.eyebrow;
 if(window.__ltySub){window.__ltySub.textContent=def.brief;window.__ltySub.classList.remove('loading')}
 document.querySelectorAll('#missionSeg [data-m]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.m===missionSel)));
 renderMenuHint()}
function renderMenuHint(){$('ctrlHint').textContent=coarse?'Left thumb: flight stick. Right side: throttle lever, FIRE, and LOCK to keep the bandit in view. Fly the diamond into your gunsight circle and fire short bursts. Hide in clouds or the sun to lose him.'
 :'S / W pitch, A / D roll, Q / E rudder, Shift / Ctrl throttle, Space fire, C locks the camera on the bandit, P pauses. Put the diamond inside the gunsight circle and fire short bursts. Hide in clouds or the sun to lose him.'}
function addBanditDown(){totalKills++;store.set('kills',totalKills)}
// ---------- custom match builder ----------
const customCap=()=>coarse?CUSTOM_CAP_COARSE:CUSTOM_CAP;
const plural=(n,one,many)=>`${n} ${n===1?one:(many||one+'s')}`;
function saveCustom(cfg){setCustomCfg(cfg);store.set('custom',JSON.stringify(cfg))}
function renderBuilder(){
 const c=customCfg,type=c.type,cap=customCap(),total=1+c.friendlyFighters+c.friendlyBombers+c.enemyFighters+c.enemyBombers;
 document.querySelectorAll('#bTypeSeg [data-bt]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bt===type)));
 const shown={enemyBombers:type==='intercept',friendlyBombers:type==='escort',enemyFighters:true,friendlyFighters:true,targets:type==='strike'};
 for(const k of ['enemyBombers','friendlyBombers','enemyFighters','friendlyFighters','targets']){
  const row=$('bRow_'+k);if(!row)continue;row.hidden=!shown[k];
  const [mn,mx]=customRange(type,k),v=c[k];
  const val=row.querySelector('.bVal');if(val)val.textContent=String(v);
  const minus=row.querySelector('.bMinus'),plus=row.querySelector('.bPlus');
  if(minus)minus.disabled=v<=mn;
  if(plus)plus.disabled=v>=mx||(k!=='targets'&&total>=cap);
 }
 let you=`you${c.friendlyFighters?` + ${plural(c.friendlyFighters,'wingman','wingmen')}`:''}`;
 if(type==='escort')you+=` + ${plural(c.friendlyBombers,'bomber')}`;
 const vs=type==='intercept'?plural(c.enemyBombers,'bomber')+(c.enemyFighters?` + ${plural(c.enemyFighters,'fighter')}`:'')
  :type==='escort'||type==='strike'?plural(c.enemyFighters,'fighter'):plural(c.enemyFighters,'bandit');
 const tpart=type==='strike'?` · ${plural(c.targets,'target')}`:'';
 $('bTotal').textContent=`AIRCRAFT ${total} / ${cap} · ${you} vs ${vs}${tpart}`;
}
function openBuilder(){renderBuilder();$('builder').hidden=false}
function closeBuilder(){$('builder').hidden=true}
function finishMission(){
 setState('end');const win=outcome==='win',draw=outcome==='draw',legacy=!!(mission&&mission.legacyDuel);
 if(legacy){
   if(win){streak++;totalKills++;store.set('kills',totalKills);if(streak>bestStreak){bestStreak=streak;store.set('best',bestStreak)}sfx.win()}else if(!draw){streak=0;setDuel(0)}else setDuel(duel-1);
 }else if(win)sfx.win();
 $('rEyebrow').textContent=win?'Debrief · victory':draw?'Debrief · no kill':'Debrief · lost';
 const crashed=PL.crashed&&!Object.keys(PL.dm.log).length;
 const harbourLost=!legacy&&!win&&!draw&&outcomeWhy==='harbour';
 const bombersLost=!legacy&&!win&&!draw&&outcomeWhy==='bombers';
 $('rTitle').textContent=legacy?(win?(EN.dm.engDead&&!EN.dead?'Engine killed':'Splash one!'):draw?drawKind==='dis'?'You disengaged':'Bandit escaped':(crashed?'You crashed':'Shot down')):(win?'Mission complete':harbourLost?'Harbour destroyed':bombersLost?'Bombers lost':crashed?'You crashed':'Shot down');
 const fmt=log=>Object.entries(log).filter(([k])=>k).map(([k,n])=>`${k.toLowerCase()} ×${n}`).join(', ')||'none';
 const used=g=>g.ammo-g.left,c20=PL.guns.filter(g=>g.pw>=10).reduce((a,g)=>a+used(g),0),c303=PL.guns.filter(g=>g.pw<10).reduce((a,g)=>a+used(g),0);
 if(legacy){
   $('rSub').textContent=(win?`${EN.dm.why}. `:draw?'':`${PL.dm.why}. `)+`Your hits on him: ${fmt(EN.dm.log)}. His hits on you: ${fmt(PL.dm.log)}. Rounds fired: ${c20} × 20mm, ${c303} × .303.`;
 }else{
   const st=missionObjective();
   const enemyP=EN||(AC.find(e=>e.team!==PL.team)||{}).p;
   const objLine=st?`Objectives: ${st.text} — ${st.done&&!harbourLost?'done':'failed'}. `:'';
   if(harbourLost){
     $('rSub').textContent=objLine+`The harbour was destroyed. `+`Your hits on him: ${fmt(enemyP?enemyP.dm.log:{})}. His hits on you: ${fmt(PL.dm.log)}. Rounds fired: ${c20} × 20mm, ${c303} × .303.`;
   }else if(bombersLost){
     $('rSub').textContent=objLine+`The bombers were shot down. `+`Your hits on him: ${fmt(enemyP?enemyP.dm.log:{})}. His hits on you: ${fmt(PL.dm.log)}. Rounds fired: ${c20} × 20mm, ${c303} × .303.`;
   }else{
     const zoneMission=!!(mission&&(mission.harbour||mission.strike));
     const why=win&&enemyP?(zoneMission?(enemyP.dm.why?`${enemyP.dm.why}. `:''):`${enemyP.dm.why}. `):(!win&&!crashed?`${PL.dm.why}. `:'');
     $('rSub').textContent=objLine+why+`Your hits on him: ${fmt(enemyP?enemyP.dm.log:{})}. His hits on you: ${fmt(PL.dm.log)}. Rounds fired: ${c20} × 20mm, ${c303} × .303.`;
   }
 }
 $('rTime').textContent=`${Math.floor(fightT/60)}:${String(Math.floor(fightT%60)).padStart(2,'0')}`;
 $('rAcc').textContent=PL.shots?Math.round(PL.hits/PL.shots*100)+'%':'—';$('rHull').textContent=String(PL.taken);$('rStreak').textContent=streak;
 $('next').textContent=legacy?(win?'Next bandit':draw?'Fight again':'Fight again'):'Fight again';show('result');$('hudbtns').hidden=true;
}
function pause(){if(state!=='fight'||paused)return;setPaused(true);show('pause')}
function resume(){setPaused(false);last=0;show(null);clearInput()}
function toMenu(){clearRadio();setState('menu');setDuel(0);show('menu');$('hudbtns').hidden=true;
 for(const e of AC)if(!e.isPlayer)e.p.model.g.visible=false;if(EN)EN.model.g.visible=false;enModel.forEach(m=>m.g.visible=false);
 clearWorldBits();resetGround();resetAir(PL,300);
 for(const b of BUL){b.life=0;b.m.visible=false}place(PL,PL.pos.x,1500,PL.pos.z,0);PL.model.g.visible=true;
 AC.length=0;PL.ac=null;PL.team=null;setEN(null);setAI(null);setMission(null);renderMenu()}
function initUI(){
 $('rankSeg').addEventListener('click',e=>{const r=e.target.dataset.r;if(r==null)return;setRankSel(+r);store.set('rank',rankSel);renderMenu()});
 $('invSeg').addEventListener('click',e=>{const i=e.target.dataset.i;if(i==null)return;setInvert(i==='1');store.set('invert',invert?'1':'0');renderMenu()});
 $('gSeg').addEventListener('click',e=>{const g=e.target.dataset.g;if(g==null)return;setGTolSel(+g);store.set('gtol',String(gTolSel));PL.gTol=GTOLS[gTolSel].tol;renderMenu()});
 $('missionSeg').addEventListener('click',e=>{const m=e.target.dataset.m;if(m==null||!MISSIONS[m])return;setMissionSel(m);store.set('mission',m);renderMenu()});
 $('fight').addEventListener('click',()=>{if(missionSel==='duel'){setDuel(0);streak=0}startMission(missionSel)});
 $('customBtn').addEventListener('click',()=>{if(state==='menu')openBuilder()});
 $('bBack').addEventListener('click',closeBuilder);
 $('bTypeSeg').addEventListener('click',e=>{const t=e.target.dataset.bt;if(!t||!CUSTOM_DEFAULTS[t]||customCfg.type===t)return;saveCustom(clampCustom(CUSTOM_DEFAULTS[t],customCap()));renderBuilder()});
 $('builder').addEventListener('click',e=>{const btn=e.target.closest('button.bMinus,button.bPlus');if(!btn||btn.disabled)return;const row=btn.closest('[id^="bRow_"]');if(!row)return;const k=row.id.slice(5),[mn,mx]=customRange(customCfg.type,k);const nv=Math.max(mn,Math.min(mx,customCfg[k]+(btn.classList.contains('bPlus')?1:-1)));saveCustom(clampCustom({...customCfg,[k]:nv},customCap()));renderBuilder()});
 $('bFly').addEventListener('click',()=>{saveCustom(clampCustom(customCfg,customCap()));closeBuilder();startMission('custom')});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&state==='menu'&&!$('builder').hidden)closeBuilder()});
 $('next').addEventListener('click',()=>startMission((mission&&mission.id)||missionSel));
 $('toMenu').addEventListener('click',()=>{toMenu()});
 $('pauseBtn').addEventListener('click',pause);$('resume').addEventListener('click',resume);
 $('quit').addEventListener('click',()=>{setPaused(false);if(mission&&mission.legacyDuel)streak=0;toMenu()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
}

// ---------- render loop, post-processing, adaptive resolution ----------
let pipeline=null,bloomNode=null;
function applySize(){renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality.maxPixelRatio)*pixelScale);renderer.setSize(W,H,false)}
function applyQuality(){
 setQuality(PRESETS[qName]);
 applySize();
 sunL.shadow.mapSize.set(quality.shadowMap,quality.shadowMap);
 getWaterMat();
}
function resize(){setW(innerWidth);setH(innerHeight);applySize();cam.aspect=W/H;cam.updateProjectionMatrix();
 const dpr=Math.min(devicePixelRatio||1,2);setDPRH(dpr);hud.width=Math.round(W*dpr);hud.height=Math.round(H*dpr);
 const r=probe.getBoundingClientRect();setIns({t:r.top,l:r.left,r:W-r.right,b:H-r.bottom});renderMenuHint()}
addEventListener('resize',resize);
const portrait=()=>coarse&&innerHeight>innerWidth;
// adaptive resolution: 1.5 s windows; two slow windows -> pixelScale *= .85 (floor .62), then step the preset down
let adaptFrames=0,adaptSpent=0,adaptBad=0,adaptFirst=true;
function adapt(rawDt){
 if(rawDt>.25){adaptFrames=0;adaptSpent=0;return}
 adaptFrames++;adaptSpent+=rawDt;
 if(adaptSpent<1.5)return;
 const avg=adaptSpent/adaptFrames;adaptFrames=0;adaptSpent=0;
 if(adaptFirst){adaptFirst=false;return}                 // first window includes shader compile
 if(avg>(coarse?1/27:1/42)){
   if(++adaptBad>=2){adaptBad=0;
     if(pixelScale>.625){setPixelScale(Math.max(.62,pixelScale*.85));applySize()}
     else{const i=PRESET_ORDER.indexOf(qName);if(i>0){setQName(PRESET_ORDER[i-1]);setQuality(PRESETS[qName]);setPixelScale(1);adaptFirst=true;applyQuality()}}
   }
 }else adaptBad=0;
}
// high-altitude contrails (visual only)
let trailT=0;const _tr=new T.Vector3();
function contrails(dt){trailT-=dt;if(trailT>0)return;trailT=.09;
 for(const e of AC){const p=e.p;if(!p||p.gone||p.dead)continue;
   if(p.pos.y>=4400){for(const sx of[-4.8,4.8]){_tr.set(sx,.0,.6).applyQuaternion(p.q).add(p.pos);
     part(_tr,p.vel,rnd(1.2,1.8),rnd(3,5),rnd(2.2,3.2),'#eef3f8',false,.32)}}
   else if(p.pos.y<110){_tr.set(p.pos.x,rnd(.6,1.6),p.pos.z);             // low-level white wake over the sea
     part(_tr,rnd(-1,1),rnd(3,4.5),rnd(5,8),rnd(1.4,2.2),'#eef3f5',false,.3)}}}
function ensurePipeline(){
 if(pipeline)return pipeline;
 pipeline=new T.RenderPipeline(renderer);
 const color=TSL.pass(scene,cam).getTextureNode('output');
 bloomNode=bloom(color,.27,.38,1.22);pipeline.outputNode=color.add(bloomNode);   // only hot pixels (sun glitter, tracers, fire, muzzle flash)
 return pipeline;
}
function renderFrame(){if(quality.bloom)ensurePipeline().render();else renderer.render(scene,cam)}
function frame(now){
 const rawDt=last?(now-last)/1000:1/60;
 const dt=Math.min(.033,rawDt);last=now;
 if(state==='fight'||state==='end'){if(!paused&&!portrait()){const n=2;for(let i=0;i<n;i++)simulate(dt/n);if(banner){banner.t+=dt;if(banner.t>3)setBanner(null)}}
   for(const e of AC){const p=e.p;p.model.g.position.copy(p.pos);p.model.g.quaternion.copy(p.q);p.model.prop.rotation.z+=dt*(p.dm.engDead||p.fuel<=0?p.speed*.06:20+p.power*40);updatePlaneVisual(p,dt)}
   updCam(dt,false);loops(!paused&&!portrait());if(!paused)contrails(dt)}
 else{PL.in.pitch=PL.in.roll=PL.in.yaw=0;PL.thr=.8;PL.fuel=300;fly(PL,dt);if(PL.pos.y<1200||PL.pos.y>1700){PL.pos.y=1500}
   PL.model.g.position.copy(PL.pos);PL.model.g.quaternion.copy(PL.q);PL.model.prop.rotation.z+=dt*45;updatePlaneVisual(PL,dt);updCam(dt,true);cloudInteract(dt,[PL]);stepParts(dt);loops(false)}
 updWorld();adapt(rawDt);renderFrame();drawHUD();requestAnimationFrame(frame);
}

// ---------- boot ----------
async function boot(){
  try{
    let AC=null;
    try{AC=await loadAircraftModels()}
    catch(err){
      console.warn('aircraft model load failed',err);
      window.__ltyFail("Couldn't load the 3D aircraft models. Check your internet connection and reload.");
      window.__ltyBooted=true;clearTimeout(window.__ltyBootTimer);
      return;
    }
    setPL(mkAir(buildSpitfire(AC.spit),SPEC.spit));resetAir(PL,SPEC.spit.fuel);PL.gTol=GTOLS[gTolSel].tol;
    setRank(RANKS[0]);
    for(let i=0;i<4;i++){const m=buildBf109(AC.bf);m.g.visible=false;enModel.push(m)}
    initInput();initUI();
    if(!MISSIONS[missionSel])setMissionSel(DEFAULT_MISSION);
    resize();place(PL,0,1500,0,0);window.__ltyRestoreSub();renderMenu();show('menu');
window.__ltyBooted=true;clearTimeout(window.__ltyBootTimer);
requestAnimationFrame(frame);
  }catch(err){console.error(err);window.__ltyFail("This game needs WebGPU or WebGL 2. Check your browser or add ?webgl and try again.")}
}
boot();

export {show, finishMission, addBanditDown, pause, resume, camOff, frame};
