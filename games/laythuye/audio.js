import {clamp,store,$,muted,setMuted,PL,AC,coarse,T} from './state.js';
import {ENG_HP} from './data/planes.js';
import {cam} from './world.js';

// ---------- sound ----------
let ac=null,master=null,comp=null,analyser=null,anBuf=null,nb=null,eng=null;
const live=new Set(),pending=[];
const reg=n=>{if(n)live.add(n);return n};
const unreg=n=>{if(n)live.delete(n)};
const cur={engine:0,prop:false,intake:0,wind:0,windHi:0,buffet:0,ocean:0,cloud:0,gstress:0,other:0,otherFreq:0,otherPan:0};
const _dv=new T.Vector3(),_rv=new T.Vector3(),_rel=new T.Vector3();

function initAudio(){
 if(!ac){try{
  ac=new (window.AudioContext||window.webkitAudioContext)();
  master=reg(ac.createGain());master.gain.value=muted?0:.8;
  analyser=reg(ac.createAnalyser());analyser.fftSize=2048;analyser.smoothingTimeConstant=0;
  comp=reg(ac.createDynamicsCompressor());
  master.connect(analyser);analyser.connect(comp);comp.connect(ac.destination);
  nb=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const ch=nb.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1;
 }catch(e){ac=null;master=null;analyser=null;comp=null;nb=null}}
 if(ac&&ac.state==='suspended')ac.resume();
}
function tone(f,d,type,v,when=0,to=0,dest=null,onEnd=null){
 if(!ac||!master)return;
 const t=ac.currentTime+when,o=reg(ac.createOscillator()),g=reg(ac.createGain());
 o.type=type;o.frequency.setValueAtTime(f,t);
 if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);
 o.connect(g).connect(dest||master);o.start(t);o.stop(t+d+.03);
 o.onended=()=>{try{o.disconnect();g.disconnect()}catch(e){}unreg(o);unreg(g);if(onEnd)onEnd()};
 return o;
}
function noise(d,v,f,type='bandpass',when=0,to=0,dest=null,onEnd=null){
 if(!ac||!master||!nb)return;
 const t=ac.currentTime+when,s=reg(ac.createBufferSource()),fl=reg(ac.createBiquadFilter()),g=reg(ac.createGain());
 s.buffer=nb;s.loop=true;fl.type=type;fl.frequency.setValueAtTime(f,t);
 if(to)fl.frequency.exponentialRampToValueAtTime(to,t+d);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+d);
 s.connect(fl).connect(g).connect(dest||master);s.start(t,Math.random());s.stop(t+d+.03);
 s.onended=()=>{try{s.disconnect();fl.disconnect();g.disconnect()}catch(e){}unreg(s);unreg(fl);unreg(g);if(onEnd)onEnd()};
 return s;
}
function panFor(pos){
 _dv.subVectors(pos,cam.position);const d=_dv.length();
 _rv.set(1,0,0).applyQuaternion(cam.quaternion);
 return {d,pan:clamp(_dv.dot(_rv)/Math.max(d,1)*1.3,-1,1)};
}
function spatial(pos,range=2500,gainMul=1,panOnly=false){
 if(!ac||!master)return null;
 let pan=0,att=1;
 if(pos){const q=panFor(pos);if(!panOnly){att=clamp(1-q.d/range,0,1);if(att<.002)return null}pan=q.pan}
 const g=reg(ac.createGain());g.gain.value=att*gainMul;
 const p=reg(ac.createStereoPanner());p.pan.value=pan;
 g.connect(p).connect(master);
 return {dest:g,close(){try{g.disconnect();p.disconnect()}catch(e){}unreg(g);unreg(p)}};
}
function misfire(t){
 noise(.045,.09,900+Math.random()*500,'bandpass',0,0);
 if(Math.random()<.5)tone(70+Math.random()*30,.05,'square',.04,0,40);
}

let lastHit=0;
const sfx={
 gun(){this.cannon()},
 cannon(){if(!ac){if(Math.random()<.35)Math.random();return}noise(.18,.4,900,'lowpass',0,220);tone(64,.18,'sine',.42,0,34);noise(.05,.24,2400);tone(130,.05,'square',.07);if(Math.random()<.35)tone(3000+Math.random()*900,.06,'triangle',.018,.14)},
 mg(){if(!ac)return;noise(.05,.16,2400);tone(190,.03,'square',.05)},
 crackle(){if(!ac)return;noise(.12,.12,1800,'bandpass');noise(.08,.08,600,'lowpass',.05)},
 armour(){if(!ac)return;tone(1800,.12,'triangle',.08,0,900);noise(.05,.2,4000,'highpass')},
 jam(){if(!ac)return;noise(.8,.16,5000,'highpass',0,1500);tone(260,.18,'square',.06,0,120);tone(180,.18,'square',.05,.2,90)},
 ready(){if(!ac)return;tone(900,.05,'square',.04);tone(1200,.06,'square',.04,.07)},
 marker(){if(!ac)return;tone(2400,.035,'square',.035)},
 egun(d,big,p){
  if(!ac||!master)return;
  const v=clamp(1-d/1200,0,1)*(big?.2:.13);if(v<=.01)return;
  const sp=p&&p.pos?spatial(p.pos,1200,1,true):null,dest=sp?sp.dest:master;
  noise(big?.1:.05,v,big?900:1500,'bandpass',0,0,dest);
  tone(big?70:110,.05,'square',v*.4,0,0,dest);
  if(sp)pending.push({fn:sp.close,until:ac.currentTime+.15});
 },
 hitE(){const n=performance.now();if(n-lastHit<40)return;lastHit=n;if(!ac){Math.random();return}noise(.05,.16,700);tone(1500+Math.random()*500,.03,'square',.04)},
 hitMe(pos){
  if(!ac){Math.random();return}
  if(!master)return;
  const sp=pos?spatial(pos,2500):null;if(pos&&!sp)return;const dest=sp?sp.dest:master;
  tone(90,.3,'sine',.34,0,48,dest);
  noise(.13,.26,2100,'bandpass',0,550,dest);
  tone(28,.28,'sawtooth',.11,0,22,dest);
  tone(36,.12,'square',.04,.03,26,dest);
  if(sp)pending.push({fn:sp.close,until:ac.currentTime+.5});
 },
 boom(pos){
  if(!ac||!master)return;
  const sp=pos?spatial(pos,2500):null;if(pos&&!sp)return;const dest=sp?sp.dest:master;
  const t=ac.currentTime;
  tone(70,1.05,'sine',.38,0,28,dest);
  noise(1.55,.34,700,'lowpass',0,40,dest);
  noise(.09,.18,1700,'bandpass',0,600,dest);
  if(!coarse){
   const n=6+Math.floor(Math.random()*3);
   for(let i=0;i<n;i++){
    const at=.4+Math.random()*.5,f=900+Math.random()*1600,v=.022+Math.random()*.04;
    noise(.025+Math.random()*.03,v,f,'bandpass',at,0,dest);
   }
  }
  if(sp)pending.push({fn:sp.close,until:t+1.9});
 },
 splash(pos){
  if(!ac||!master)return;
  const sp=pos?spatial(pos,2500):null;if(pos&&!sp)return;const dest=sp?sp.dest:master;
  noise(1.35,.26,900,'lowpass',0,140,dest);
  noise(1.0,.14,1600,'bandpass',0,220,dest);
  if(sp)pending.push({fn:sp.close,until:ac.currentTime+1.5});
 },
 warn(){if(!ac)return;tone(880,.09,'square',.05);tone(880,.09,'square',.05,.15)},
 stall(){if(!ac)return;tone(420,.25,'sawtooth',.05)},
 tone(){if(!ac)return;tone(1300,.06,'sine',.05)},
 call(){if(!ac)return;tone(523,.12,'triangle',.08);tone(659,.12,'triangle',.08,.12)},
 win(){if(!ac)return;[0,4,7,12].forEach((s,i)=>tone(392*2**(s/12),.22,'triangle',.12,i*.12))}
};

function startLoops(){
 if(!ac||!master||eng)return;
 try{
  const g={};eng=g;
  g.nsrc=reg(ac.createBufferSource());g.nsrc.buffer=nb;g.nsrc.loop=true;
  // layered engine: exhaust stack + sub + blade-pass AM + cockpit resonance
  g.saw=reg(ac.createOscillator());g.sq=reg(ac.createOscillator());g.sub=reg(ac.createOscillator());
  g.saw.type='sawtooth';g.sq.type='square';g.sub.type='sine';
  g.lp=reg(ac.createBiquadFilter());g.lp.type='lowpass';g.lp.frequency.value=600;g.lp.Q.value=.7;
  g.am=reg(ac.createGain());g.am.gain.value=.66;
  g.blade=reg(ac.createOscillator());g.blade.type='sawtooth';g.blade.frequency.value=300;
  g.bladeD=reg(ac.createGain());g.bladeD.gain.value=.15;
  g.peak=reg(ac.createBiquadFilter());g.peak.type='peaking';g.peak.frequency.value=120;g.peak.Q.value=1.2;g.peak.gain.value=6;
  g.engG=reg(ac.createGain());g.engG.gain.value=0;
  g.saw.connect(g.lp);g.sq.connect(g.lp);g.sub.connect(g.lp);
  g.blade.connect(g.bladeD).connect(g.am.gain);
  g.lp.connect(g.am).connect(g.peak).connect(g.engG).connect(master);
  g.saw.start();g.sq.start();g.sub.start();g.blade.start();
  // intake roar (desktop only)
  if(!coarse){
   g.intakeF=reg(ac.createBiquadFilter());g.intakeF.type='bandpass';g.intakeF.frequency.value=400;g.intakeF.Q.value=.8;
   g.intakeG=reg(ac.createGain());g.intakeG.gain.value=0;
   g.nsrc.connect(g.intakeF).connect(g.intakeG).connect(master);
  }
  // wind rush + high-speed hiss
  g.windF=reg(ac.createBiquadFilter());g.windF.type='bandpass';g.windF.frequency.value=700;g.windF.Q.value=.6;
  g.windG=reg(ac.createGain());g.windG.gain.value=0;
  g.windHiF=reg(ac.createBiquadFilter());g.windHiF.type='highpass';g.windHiF.frequency.value=1800;g.windHiF.Q.value=.6;
  g.windHiG=reg(ac.createGain());g.windHiG.gain.value=0;
  g.nsrc.connect(g.windF).connect(g.windG).connect(master);
  g.nsrc.connect(g.windHiF).connect(g.windHiG).connect(master);
  // stall buffet ~10 Hz AM
  g.bufF=reg(ac.createBiquadFilter());g.bufF.type='bandpass';g.bufF.frequency.value=90;g.bufF.Q.value=1.3;
  g.bufAM=reg(ac.createGain());g.bufAM.gain.value=.55;
  g.bufG=reg(ac.createGain());g.bufG.gain.value=0;
  g.bufL=reg(ac.createOscillator());g.bufL.type='sine';g.bufL.frequency.value=10;
  g.bufD=reg(ac.createGain());g.bufD.gain.value=.45;
  g.nsrc.connect(g.bufF);g.bufF.connect(g.bufAM).connect(g.bufG).connect(master);
  g.bufL.connect(g.bufD).connect(g.bufAM.gain);g.bufL.start();
  // low-altitude sea/wind bed
  g.ocF=reg(ac.createBiquadFilter());g.ocF.type='lowpass';g.ocF.frequency.value=380;g.ocF.Q.value=.5;
  g.ocG=reg(ac.createGain());g.ocG.gain.value=0;
  g.nsrc.connect(g.ocF).connect(g.ocG).connect(master);
  // cloud whoosh (desktop only)
  if(!coarse){
   g.clF=reg(ac.createBiquadFilter());g.clF.type='bandpass';g.clF.frequency.value=520;g.clF.Q.value=.7;
   g.clG=reg(ac.createGain());g.clG.gain.value=0;
   g.nsrc.connect(g.clF).connect(g.clG).connect(master);
  }
  // G-strain breathing ~0.45 Hz AM
  g.gsF=reg(ac.createBiquadFilter());g.gsF.type='bandpass';g.gsF.frequency.value=420;g.gsF.Q.value=.9;
  g.gsAM=reg(ac.createGain());g.gsAM.gain.value=.5;
  g.gsG=reg(ac.createGain());g.gsG.gain.value=0;
  g.gsL=reg(ac.createOscillator());g.gsL.type='sine';g.gsL.frequency.value=.45;
  g.gsD=reg(ac.createGain());g.gsD.gain.value=.45;
  g.nsrc.connect(g.gsF);g.gsF.connect(g.gsAM).connect(g.gsG).connect(master);
  g.gsL.connect(g.gsD).connect(g.gsAM.gain);g.gsL.start();
  // other-aircraft Doppler voices: 2 desktop, 1 coarse
  g.voices=[];
  const nv=coarse?1:2;
  for(let i=0;i<nv;i++){
   const saw=reg(ac.createOscillator()),sawM=reg(ac.createGain()),noiM=reg(ac.createGain()),fl=reg(ac.createBiquadFilter()),vg=reg(ac.createGain()),pn=reg(ac.createStereoPanner());
   saw.type='sawtooth';saw.frequency.value=100;sawM.gain.value=.22;noiM.gain.value=.22;
   fl.type='bandpass';fl.frequency.value=320;fl.Q.value=1.1;vg.gain.value=0;pn.pan.value=0;
   saw.connect(sawM).connect(fl);g.nsrc.connect(noiM).connect(fl);
   fl.connect(vg).connect(pn).connect(master);saw.start();
   g.voices.push({saw,sawM,noiM,fl,vg,pn,freq:0,gain:0,pan:0});
  }
  g.nsrc.start();
  g.sputHold=0;g.last=performance.now();
 }catch(e){eng=null}
}
function loops(on){
 if(!ac)return;
 const t=ac.currentTime,perf=performance.now();
 for(let i=pending.length-1;i>=0;i--)if(t>=pending[i].until){pending[i].fn();pending.splice(i,1)}
 if(!eng||!PL)return;
 const p=PL,dt=clamp((perf-(eng.last||perf))/1000,.001,.05);eng.last=perf;
 const dm=p.dm||{},run=!!dm.eng&&!dm.engDead&&p.fuel>0,alive=on&&!p.dead;
 const vs=p.spec?p.spec.vs:34;
 // damage / fuel sputter
 let rough=0;
 if(dm){
  if(dm.eng<ENG_HP*.5)rough+=clamp(1-dm.eng/(ENG_HP*.5),0,1)*.62;
  if(dm.temp>120)rough+=clamp((dm.temp-120)/30,0,1)*.5;
  if(dm.fire>0)rough+=clamp(dm.fire/3,0,1)*.55;
 }
 rough=clamp(rough,0,1.5);
 if(alive&&!dm.engDead){
  if(run){
   if(rough>0&&Math.random()<rough*dt*1.8){
    eng.sputHold=Math.max(eng.sputHold,.08+Math.random()*.35*rough);
    misfire(t);
   }
  }else if(p.fuel<=0&&Math.random()<dt*2.2)misfire(t);
 }
 eng.sputHold=Math.max(0,eng.sputHold-dt);
 // engine stack
 const fRaw=(run?36+p.power*30:14)+p.speed*.08;
 const f=run?clamp(fRaw,40,90):18+p.speed*.04;
 const tt=perf/1000,wob=1+.012*(Math.sin(tt*.37)+.6*Math.sin(tt*.91));
 const det=4*Math.sin(tt*.53)+2*Math.sin(tt*1.7);
 eng.saw.frequency.setTargetAtTime(f*wob,t,.12);
 eng.sq.frequency.setTargetAtTime(f*wob*1.004,t,.12);
 eng.sub.frequency.setTargetAtTime(f*.5*wob,t,.12);
 eng.saw.detune.setTargetAtTime(det,t,.25);
 eng.sq.detune.setTargetAtTime(-det*.8,t,.25);
 eng.sub.detune.setTargetAtTime(det*.5,t,.25);
 eng.blade.frequency.setTargetAtTime(f*4,t,.12);
 eng.lp.frequency.setTargetAtTime(380+clamp(p.thr,0,1)*1300+(run?p.power*200:0),t,.15);
 eng.bladeD.gain.setTargetAtTime(.08+clamp(p.thr,0,1)*.28,t,.15);
 let eg=0;
 if(alive&&run&&eng.sputHold<=0)eg=(.03+p.power*.035)*(.85+clamp(p.thr,0,1)*.25);
 eng.engG.gain.setTargetAtTime(eg,t,eng.sputHold>0?.015:.08);
 cur.engine=eg;cur.prop=alive&&run;
 // intake roar
 let ig=0;
 if(eng.intakeG){
  if(alive){ig=clamp(p.thr,0,1)*clamp(p.speed/260,.15,1.2)*.045}
  eng.intakeG.gain.setTargetAtTime(ig,t,.12);
  eng.intakeF.frequency.setTargetAtTime(200+clamp(p.thr,0,1)*400,t,.15);
 }
 cur.intake=ig;
 // wind rush + high-speed hiss
 const ws=clamp((p.speed-60)/200,0,1);
 const wg=alive?ws*.075+Math.max(0,p.g-3)*.008:0;
 const whg=alive?clamp((p.speed-170)/150,0,1)*.028:0;
 eng.windG.gain.setTargetAtTime(wg,t,.18);
 eng.windF.frequency.setTargetAtTime(400+p.speed*6,t,.2);
 eng.windHiG.gain.setTargetAtTime(whg,t,.18);
 eng.windHiF.frequency.setTargetAtTime(1200+p.speed*4,t,.2);
 cur.wind=wg;cur.windHi=whg;
 // stall buffet
 const near=p.stall?1:clamp((vs*1.18-p.speed)/(vs*.22),0,1);
 const bg=alive?near*.09:0;
 eng.bufG.gain.setTargetAtTime(bg,t,.12);cur.buffet=bg;
 // low-altitude sea/wind bed
 const og=alive?clamp(1-p.pos.y/300,0,1)*.05:0;
 eng.ocG.gain.setTargetAtTime(og,t,.25);cur.ocean=og;
 // cloud whoosh (desktop only)
 const cg=eng.clG?(alive&&p.inCloud?.055:0):0;
 if(eng.clG)eng.clG.gain.setTargetAtTime(cg,t,.12);
 cur.cloud=cg;
 // G-strain breathing
 const gg=alive?clamp((p.g-5)/2,0,1)*.045:0;
 eng.gsG.gain.setTargetAtTime(gg,t,.1);cur.gstress=gg;
 // other aircraft: Doppler flyby + stereo pan
 const arr=[];
 for(const e of AC){
  if(!e||e.isPlayer)continue;
  const q=e.p;if(!q||q.gone||q.dead)continue;
  _dv.subVectors(q.pos,cam.position);const d=_dv.length();
  if(d>1&&d<1800)arr.push({q,d,dx:_dv.x/d,dy:_dv.y/d,dz:_dv.z/d});
 }
 arr.sort((a,b)=>a.d-b.d);
 _rv.set(1,0,0).applyQuaternion(cam.quaternion);
 for(let i=0;i<eng.voices.length;i++){
  const v=eng.voices[i],o=arr[i];
  if(o&&alive){
   _rel.subVectors(o.q.vel,p.vel);
   const closing=-(_rel.x*o.dx+_rel.y*o.dy+_rel.z*o.dz);
   const dop=clamp(1+closing/340,.88,1.12);
   const base=clamp(62+o.q.speed*.22,70,180);
   const freq=base*dop;
   const pan=clamp((o.dx*_rv.x+o.dy*_rv.y+o.dz*_rv.z)*1.3,-1,1);
   const gain=.13*clamp(1-o.d/1800,0,1)/(1+o.d/600);
   v.freq=freq;v.gain=gain;v.pan=pan;
   v.saw.frequency.setTargetAtTime(freq,t,.05);
   v.fl.frequency.setTargetAtTime(Math.max(120,freq*3.1),t,.05);
   v.pn.pan.setTargetAtTime(pan,t,.05);
   v.vg.gain.setTargetAtTime(gain,t,.08);
  }else{
   v.freq=0;v.gain=0;v.pan=0;
   if(v.vg.gain.value>.0001)v.vg.gain.setTargetAtTime(0,t,.15);
   if(Math.abs(v.pn.pan.value)>.001)v.pn.pan.setTargetAtTime(0,t,.15);
  }
 }
 const pv=eng.voices[0];
 cur.other=pv?pv.gain:0;cur.otherFreq=pv?pv.freq:0;cur.otherPan=pv?pv.pan:0;
}

export function audioStats(){
 const gains={engine:0,intake:0,other:0,otherFreq:0,wind:0,buffet:0,ocean:0,cloud:0,gstress:0};
 if(!ac||!eng)return {state:ac?ac.state:null,layers:[],nodes:live.size,rms:0,peak:0,gains,otherPan:0};
 if(!anBuf||anBuf.length!==analyser.fftSize)anBuf=new Float32Array(analyser.fftSize);
 analyser.getFloatTimeDomainData(anBuf);
 let sum=0,peak=0;
 for(let i=0;i<anBuf.length;i++){const v=anBuf[i];sum+=v*v;const a=Math.abs(v);if(a>peak)peak=a}
 const rms=Math.sqrt(sum/anBuf.length);
 gains.engine=cur.engine;gains.intake=cur.intake;gains.other=cur.other;gains.otherFreq=cur.otherFreq;
 gains.wind=cur.wind;gains.buffet=cur.buffet;gains.ocean=cur.ocean;gains.cloud=cur.cloud;gains.gstress=cur.gstress;
 const layers=[];
 if(cur.engine>.0005)layers.push('engine');
 if(cur.engine>.0005&&cur.prop){layers.push('prop','resonance')}
 if(cur.intake>.0005)layers.push('intake');
 if(cur.other>.0005)layers.push('other');
 if(cur.wind>.0005)layers.push('wind');
 if(cur.windHi>.0005)layers.push('windHi');
 if(cur.buffet>.0005)layers.push('buffet');
 if(cur.ocean>.0005)layers.push('ocean');
 if(cur.cloud>.0005)layers.push('cloud');
 if(cur.gstress>.0005)layers.push('gstress');
 return {state:ac.state,layers,nodes:live.size,rms,peak,gains,otherPan:cur.otherPan};
}

const SVG_ON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SVG_OFF='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function drawSnd(){$('sndBtn').innerHTML=muted?SVG_OFF:SVG_ON;$('sndBtn').classList.toggle('off',muted);$('sndBtn').setAttribute('aria-label',muted?'Turn sound on':'Turn sound off')}
drawSnd();
$('sndBtn').addEventListener('click',()=>{initAudio();setMuted(!muted);store.set('muted',muted?'1':'0');if(master)master.gain.setTargetAtTime(muted?0:.8,ac.currentTime,.03);drawSnd()});

export {initAudio, tone, noise, sfx, startLoops, loops, drawSnd};
