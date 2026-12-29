import {clamp,store,$,muted,setMuted,PL} from './state.js';
import {ENG_HP} from './data/planes.js';

// ---------- sound ----------
let ac=null,master=null,nb=null,eng=null,wind=null;
function initAudio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=muted?0:.8;
 const comp=ac.createDynamicsCompressor();master.connect(comp).connect(ac.destination);
 nb=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const ch=nb.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1}catch(e){}}
 if(ac&&ac.state==='suspended')ac.resume()}
function tone(f,d,type,v,when=0,to=0){if(!ac)return;const t=ac.currentTime+when,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);
 if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(master);o.start(t);o.stop(t+d+.03)}
function noise(d,v,f,type='bandpass',when=0,to=0){if(!ac)return;const t=ac.currentTime+when,s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;s.loop=true;
 fl.type=type;fl.frequency.setValueAtTime(f,t);if(to)fl.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+d);
 s.connect(fl).connect(g).connect(master);s.start(t,Math.random());s.stop(t+d+.03)}
let lastHit=0;
const sfx={
 gun(){this.cannon()},
 cannon(){noise(.18,.4,900,'lowpass',0,220);tone(64,.18,'sine',.42,0,34);noise(.05,.24,2400);tone(130,.05,'square',.07);if(Math.random()<.35)tone(3000+Math.random()*900,.06,'triangle',.018,.14)},
 mg(){noise(.05,.16,2400);tone(190,.03,'square',.05)},
 crackle(){noise(.12,.12,1800,'bandpass');noise(.08,.08,600,'lowpass',.05)},
 armour(){tone(1800,.12,'triangle',.08,0,900);noise(.05,.2,4000,'highpass')},
 jam(){noise(.8,.16,5000,'highpass',0,1500);tone(260,.18,'square',.06,0,120);tone(180,.18,'square',.05,.2,90)},
 ready(){tone(900,.05,'square',.04);tone(1200,.06,'square',.04,.07)},
 marker(){tone(2400,.035,'square',.035)},
 egun(d,big){const v=clamp(1-d/1200,0,1)*(big?.2:.13);if(v>.01){noise(big?.1:.05,v,big?900:1500);tone(big?70:110,.05,'square',v*.4)}},
 hitE(){const n=performance.now();if(n-lastHit<40)return;lastHit=n;noise(.05,.16,700);tone(1500+Math.random()*500,.03,'square',.04)},
 hitMe(){noise(.08,.35,2600,'bandpass');tone(300+Math.random()*200,.07,'square',.09,0,140)},
 boom(){noise(1.8,.7,700,'lowpass',0,40);tone(55,1.2,'sine',.6,0,25)},
 splash(){noise(.9,.3,1500,'bandpass',0,200)},
 warn(){tone(880,.09,'square',.05);tone(880,.09,'square',.05,.15)},
 stall(){tone(420,.25,'sawtooth',.05)},
 tone(){tone(1300,.06,'sine',.05)},
 call(){tone(523,.12,'triangle',.08);tone(659,.12,'triangle',.08,.12)},
 win(){[0,4,7,12].forEach((s,i)=>tone(392*2**(s/12),.22,'triangle',.12,i*.12))}
};
function startLoops(){if(!ac||eng)return;try{
 const o=ac.createOscillator(),o2=ac.createOscillator(),f=ac.createBiquadFilter(),g=ac.createGain(),lfo=ac.createOscillator(),lg=ac.createGain(),am=ac.createGain();
 o.type='sawtooth';o2.type='square';f.type='lowpass';f.frequency.value=600;g.gain.value=0;lfo.frequency.value=16;lg.gain.value=.3;am.gain.value=.7;
 lfo.connect(lg).connect(am.gain);o.connect(f);o2.connect(f);f.connect(am).connect(g).connect(master);o.start();o2.start();lfo.start();eng={o,o2,f,g,lfo};
 const s=ac.createBufferSource(),wf=ac.createBiquadFilter(),wg=ac.createGain();s.buffer=nb;s.loop=true;wf.type='bandpass';wf.frequency.value=700;wf.Q.value=.6;wg.gain.value=0;
 s.connect(wf).connect(wg).connect(master);s.start();wind={wf,wg}}catch(e){}}
function loops(on){if(!eng)return;const t=ac.currentTime,p=PL,run=p.dm&&!p.dm.engDead&&p.fuel>0,rough=p.dm?(1-p.dm.eng/ENG_HP)+(p.dm.temp>120?.5:0):0,
 sput=run&&rough>.35&&Math.random()<rough*.12?.25:1,f=(run?36+p.power*30:14)+p.speed*.08;
 eng.o.frequency.setTargetAtTime(f,t,.15);eng.o2.frequency.setTargetAtTime(f*.5,t,.15);eng.lfo.frequency.setTargetAtTime(f*.45,t,.15);
 eng.f.frequency.setTargetAtTime(400+p.thr*900,t,.15);eng.g.gain.setTargetAtTime(on&&!p.dead&&run?(.035+p.power*.045)*sput:0,t,.08);
 wind.wf.frequency.setTargetAtTime(400+p.speed*6,t,.2);wind.wg.gain.setTargetAtTime(on&&!p.dead?clamp((p.speed-60)/200,0,1)*.08+Math.max(0,p.g-3)*.01:0,t,.2)}
const SVG_ON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SVG_OFF='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function drawSnd(){$('sndBtn').innerHTML=muted?SVG_OFF:SVG_ON;$('sndBtn').classList.toggle('off',muted);$('sndBtn').setAttribute('aria-label',muted?'Turn sound on':'Turn sound off')}
drawSnd();
$('sndBtn').addEventListener('click',()=>{initAudio();setMuted(!muted);store.set('muted',muted?'1':'0');if(master)master.gain.setTargetAtTime(muted?0:.8,ac.currentTime,.03);drawSnd()});

export {initAudio, tone, noise, sfx, startLoops, loops, drawSnd};
