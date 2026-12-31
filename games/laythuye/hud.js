import {T,PI,TAU,G,clamp,coarse,W,H,ins,hx,PL,EN,state,AI,rank,callsign,duel,AC,mission,_v,_v2,_v3} from './state.js';
import {WING_HP,TAIL_HP,FUS_HP,ENG_HP} from './data/planes.js';
import {hitFlash,hitMark,hitLog,msgs,oilScreen,banner,fightT,tofFor,gunFor,harbourHP} from './sim.js';
import {cam,SUND,groundH,camWhite} from './world.js';
import {sfx} from './audio.js';
import {stick,firePtrs,lockCam,btnFire,btnLock,thrZone} from './input.js';
import {drawRadio} from './radio.js';
import {GT} from './ground.js';

let toneT=0;
export let DPRH=1;
export function setDPRH(v){DPRH=v}

// ---------- HUD ----------
const HUDC='#a6f5a0',WARN='#ff5a4f',AMB='#ffc35a';
const mono=s=>`${s}px "Share Tech Mono",ui-monospace,Menlo,monospace`,disp=s=>`${s}px "Saira Stencil One",Impact,sans-serif`;
const _p=new T.Vector3(),_gv=new T.Vector3();
function proj(v){_p.copy(v).project(cam);const behind=_p.z>1;return{x:(_p.x*.5+.5)*W,y:(-_p.y*.5+.5)*H,behind}}
function txt(t,x,y,size,col,align='left',f=mono){hx.font=f(size);hx.textAlign=align;hx.fillStyle=col;hx.fillText(t,x,y)}
function drawHUD(){
 hx.setTransform(DPRH,0,0,DPRH,0,0);hx.clearRect(0,0,W,H);
 if(state==='menu'||!AC.length)return;
 if(camWhite>.02){hx.fillStyle=`rgba(240,244,248,${Math.min(.82,camWhite*.85)})`;hx.fillRect(0,0,W,H);
   hx.strokeStyle=`rgba(255,255,255,${camWhite*.35})`;hx.lineWidth=1;const t=performance.now()/1000;
   for(let i=0;i<26;i++){const y=(i*97.3+t*(220+i*13))%H,x=(i*211.7)%W;hx.beginPath();hx.moveTo(x,y);hx.lineTo(x+(x-W/2)*.08,y+(y-H/2)*.08+20);hx.stroke()}}
 {_v.copy(SUND).multiplyScalar(15000).add(cam.position);const sp=proj(_v);_v2.set(0,0,-1).applyQuaternion(cam.quaternion);const dd=_v2.dot(SUND);
   if(!sp.behind&&dd>.55){const a=clamp((dd-.75)*3,0,1)*(1-camWhite);
     if(a>0){const gl=hx.createRadialGradient(sp.x,sp.y,0,sp.x,sp.y,Math.min(W,H)*.5);gl.addColorStop(0,`rgba(255,250,225,${.55*a})`);gl.addColorStop(1,'rgba(255,250,225,0)');hx.fillStyle=gl;hx.fillRect(0,0,W,H);
       const cx=W/2,cy=H/2;[[.35,26,'255,220,160'],[.6,14,'180,230,255'],[.85,40,'255,200,150'],[1.25,20,'200,255,210'],[1.6,60,'255,230,190']].forEach(([t,r,c])=>{
         const fx=sp.x+(cx-sp.x)*t*2,fy=sp.y+(cy-sp.y)*t*2;hx.fillStyle=`rgba(${c},${.13*a})`;hx.beginPath();hx.arc(fx,fy,r,0,TAU);hx.fill()});
       if(dd>.985){hx.fillStyle=`rgba(255,252,235,${(dd-.985)*28*a})`;hx.fillRect(0,0,W,H)}}}}
 if(oilScreen>.01){hx.fillStyle=`rgba(52,40,22,${oilScreen*.55})`;for(const o of OILSPOTS){hx.beginPath();hx.ellipse(o.x*W,o.y*H,o.r*Math.min(W,H)*(.4+oilScreen),o.r*Math.min(W,H)*.6*(.4+oilScreen),o.a,0,TAU);hx.fill()}}
 if(PL.dm&&PL.dm.pilot===1&&!PL.dead){const a=.18+.12*Math.sin(performance.now()/300);const g=hx.createRadialGradient(W/2,H/2,Math.min(W,H)*.35,W/2,H/2,Math.max(W,H)*.7);g.addColorStop(0,'rgba(120,0,0,0)');g.addColorStop(1,`rgba(120,0,0,${a})`);hx.fillStyle=g;hx.fillRect(0,0,W,H)}
 if(PL.bl>.25&&!PL.dead){const k=clamp((PL.bl-.25)/.75,0,1);const g=hx.createRadialGradient(W/2,H/2,Math.min(W,H)*(.55-.5*k),W/2,H/2,Math.max(W,H)*.65);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${.6+.4*k})`);hx.fillStyle=g;hx.fillRect(0,0,W,H);
   if(PL.out){hx.fillStyle='rgba(0,0,0,.88)';hx.fillRect(0,0,W,H)}}
 if(hitFlash>0){const g=hx.createRadialGradient(W/2,H/2,Math.min(W,H)*.3,W/2,H/2,Math.max(W,H)*.7);g.addColorStop(0,'rgba(255,40,30,0)');g.addColorStop(1,`rgba(255,40,30,${hitFlash*.6})`);hx.fillStyle=g;hx.fillRect(0,0,W,H)}
 hx.lineWidth=1.5;hx.shadowColor='rgba(0,0,0,.6)';hx.shadowBlur=3;
 const p=PL,alive=!p.dead,legacy=!!(mission&&mission.legacyDuel);
 if(alive){
   const dist=EN?p.pos.distanceTo(EN.pos):0,rd=(!EN||EN.dead)?400:clamp(dist,150,900);
   const ret=proj(_v.copy(p.fwd).multiplyScalar(rd).add(p.pos));
   let solution=false;
   if(EN&&!EN.dead&&dist<1100){const tof=tofFor(gunFor(p),dist);const aimPt=_v2.copy(EN.pos).addScaledVector(_v3.subVectors(EN.vel,p.vel),tof);aimPt.y+=.5*G*tof*tof;
     const ang=p.fwd.angleTo(_v3.subVectors(aimPt,p.pos));solution=ang<.022&&dist<800;
     const ld=proj(aimPt);if(!ld.behind){hx.strokeStyle=solution?WARN:AMB;hx.lineWidth=2;hx.beginPath();hx.moveTo(ld.x,ld.y-9);hx.lineTo(ld.x+9,ld.y);hx.lineTo(ld.x,ld.y+9);hx.lineTo(ld.x-9,ld.y);hx.closePath();hx.stroke();
       hx.beginPath();hx.arc(ld.x,ld.y,2,0,TAU);hx.fillStyle=solution?WARN:AMB;hx.fill()}
     toneT-=1/60;if(solution&&toneT<=0){toneT=.25;sfx.tone()}}
   if(!ret.behind){hx.strokeStyle=solution?WARN:HUDC;hx.lineWidth=1.6;hx.beginPath();hx.arc(ret.x,ret.y,22,0,TAU);hx.stroke();
     for(const a of[0,PI/2,PI,PI*1.5]){hx.beginPath();hx.moveTo(ret.x+Math.cos(a)*22,ret.y+Math.sin(a)*22);hx.lineTo(ret.x+Math.cos(a)*30,ret.y+Math.sin(a)*30);hx.stroke()}
     hx.beginPath();hx.arc(ret.x,ret.y,1.8,0,TAU);hx.fillStyle=solution?WARN:HUDC;hx.fill();
     if(p.heat>.01){hx.strokeStyle=p.jam?WARN:p.heat>.7?AMB:'rgba(166,245,160,.8)';hx.lineWidth=3;hx.beginPath();hx.arc(ret.x,ret.y,36,PI*.75,PI*.75+PI*1.5*p.heat);hx.stroke()}
     if(hitMark>0){hx.strokeStyle=`rgba(255,255,255,${hitMark*4})`;hx.lineWidth=2;for(const [a,b] of[[-1,-1],[1,-1],[1,1],[-1,1]]){hx.beginPath();hx.moveTo(ret.x+a*9,ret.y+b*9);hx.lineTo(ret.x+a*16,ret.y+b*16);hx.stroke()}}
     if(p.jam)txt('BARRELS OVERHEATED',ret.x,ret.y+52,14,WARN,'center');else if(solution)txt('SHOOT',ret.x,ret.y+52,13,WARN,'center');
     hitLog.forEach((l,i)=>txt(l.t+(l.n>1?` ×${l.n}`:''),ret.x+44,ret.y-14+i*15,12,`rgba(255,255,255,${Math.min(1,l.life*1.5)})`))}
 }
 // enemy marker(s)
 const labelRects=[];
 const label=(t,x,y,size,col)=>{const w=t.length*size*.56,r={x0:x-w/2,x1:x+w/2,y0:y-size*.75,y1:y+size*.15};for(const q of labelRects)if(r.x0<q.x1+2&&r.x1+2>q.x0&&r.y0<q.y1+2&&r.y1+2>q.y0)return false;labelRects.push(r);txt(t,x,y,size,col,'center');return true};
 const targetCol=t=>t.dead?'#999':t.inCloud?'rgba(255,90,79,.45)':WARN;
 const targetCues=t=>{const cues=[],ed=t.dm;if(ed.fire>0&&!t.bailed)cues.push('BURNING');if(t.bailed)cues.push('PILOT BAILED');else if(ed.pilot===2)cues.push('NO CONTROL');
   if(ed.engDead)cues.push('ENGINE DEAD');else if(ed.cool>0&&ed.coolVol>0)cues.push('GLYCOL');if(t.leak>.05&&!ed.fire)cues.push('FUEL LEAK');if(!ed.engDead&&ed.eng<ENG_HP*.5)cues.push('SMOKING');return cues};
 const rangeTxt=(t,dist)=>(t.inCloud&&!t.dead?'IN CLOUD · ':'')+(dist<1000?`${Math.round(dist)} m`:`${(dist/1000).toFixed(1)} km`);
 const drawTargetMarker=(t,e,dist)=>{const col=targetCol(t),s=clamp(1800/dist*6,10,34);hx.strokeStyle=col;hx.lineWidth=1.6;
   for(const [sx,sy] of[[-1,-1],[1,-1],[1,1],[-1,1]]){hx.beginPath();hx.moveTo(e.x+sx*s,e.y+sy*s*.5);hx.lineTo(e.x+sx*s,e.y+sy*s);hx.lineTo(e.x+sx*s*.5,e.y+sy*s);hx.stroke()}
   label(rangeTxt(t,dist),e.x,e.y+s+16,13,col);
   let ty=e.y+s+30;if(t.ac&&t.ac.kind==='bomber'){if(label('BOMBER',e.x,ty,11,AMB))ty+=15}
   const cues=targetCues(t);if(cues.length)label(cues.slice(0,2).join(' · '),e.x,ty,11,AMB)};
 const markTarget=t=>{if(!t||t.gone)return;const e=proj(t.pos),dist=(p.gone?cam.position:p.pos).distanceTo(t.pos),inView=!e.behind&&e.x>20&&e.x<W-20&&e.y>20&&e.y<H-20;
   if(inView)drawTargetMarker(t,e,dist);
   else if(!t.dead){let dx=e.x-W/2,dy=e.y-H/2;if(e.behind){dx=-dx;dy=-dy;if(Math.abs(dx)+Math.abs(dy)<1)dy=1}
     const a=Math.atan2(dy,dx),R=Math.min(W,H)*.36,ax=W/2+Math.cos(a)*R,ay=H/2+Math.sin(a)*R*.85;
     hx.save();hx.translate(ax,ay);hx.rotate(a);hx.fillStyle=WARN;hx.beginPath();hx.moveTo(14,0);hx.lineTo(-8,-10);hx.lineTo(-3,0);hx.lineTo(-8,10);hx.closePath();hx.fill();hx.restore();
     const clock=((Math.round(Math.atan2(_v.subVectors(t.pos,p.pos).dot(p.right),_v.subVectors(t.pos,p.pos).dot(p.fwd))/(PI/6))+12)%12)||12;
     label(`${clock} o'clock · ${dist<1000?Math.round(dist)+' m':(dist/1000).toFixed(1)+' km'}`,ax-Math.cos(a)*30,ay-Math.sin(a)*30+4,12,WARN)}};
 if(legacy)markTarget(EN);
 else{
   const seen=[];
   AC.forEach((ent,oi)=>{if(ent.team===p.team)return;const t=ent.p;if(!t||t.dead||t.gone)return;
     const e=proj(t.pos),dist=(p.gone?cam.position:p.pos).distanceTo(t.pos),s=clamp(1800/dist*6,10,34);
     if(!e.behind&&e.x>20&&e.x<W-20&&e.y>20&&e.y<H-20)seen.push({t,e,dist,s,o:oi});else markTarget(t)});
   seen.sort((a,b)=>a.dist-b.dist||a.o-b.o);
   const clusters=[];
   for(const h of seen){const x0=h.e.x-h.s,x1=h.e.x+h.s,y0=h.e.y-h.s*.5,y1=h.e.y+h.s*.5;let c=null;
     for(const q of clusters)if(x0<q.x1+6&&x1>q.x0-6&&y0<q.y1+6&&y1>q.y0-6){c=q;break}
     if(c){c.m.push(h);c.x0=Math.min(c.x0,x0);c.x1=Math.max(c.x1,x1);c.y0=Math.min(c.y0,y0);c.y1=Math.max(c.y1,y1);if(h.o<c.o)c.o=h.o}
     else clusters.push({x0,x1,y0,y1,o:h.o,m:[h]})}
   clusters.sort((a,b)=>a.o-b.o);
   for(const q of clusters){
     if(q.m.length===1){const m=q.m[0];drawTargetMarker(m.t,m.e,m.dist);continue}
     const m=q.m;let cx=0,cy=0;for(const a of m){cx+=a.e.x;cy+=a.e.y}cx/=m.length;cy/=m.length;
     let w=0,hh=0;for(const a of m){w=Math.max(w,Math.abs(a.e.x-cx)+a.s);hh=Math.max(hh,Math.abs(a.e.y-cy)+a.s*.5)}
     const col=m.every(a=>a.t.dead)?'#999':WARN;hx.strokeStyle=col;hx.lineWidth=1.6;
     for(const [sx,sy] of[[-1,-1],[1,-1],[1,1],[-1,1]]){hx.beginPath();hx.moveTo(cx+sx*w,cy+sy*hh*.5);hx.lineTo(cx+sx*w,cy+sy*hh);hx.lineTo(cx+sx*w*.5,cy+sy*hh);hx.stroke()}
     const isB=a=>!!(a.t.ac&&a.t.ac.kind==='bomber'),allB=m.every(isB),allF=m.every(a=>!isB(a));
     const cls=allB?`BOMBER ×${m.length}`:allF?`BANDIT ×${m.length}`:`CONTACTS ×${m.length}`;
     const n=m[0],ty=cy+hh+16;
     label(cls,cx,ty,11,allB?AMB:WARN);
     label(rangeTxt(n.t,n.dist),cx,ty+14,13,targetCol(n.t));
     const cues=targetCues(n.t);if(cues.length)label(cues.slice(0,2).join(' · '),cx,ty+29,11,AMB);
   }
 }
 // friendly aircraft markers (wingmen / bombers)
 for(const e of AC){
   if(e.team!==p.team||e.isPlayer)continue;
   const t=e.p;if(!t||t.dead||t.gone)continue;
   const e2=proj(t.pos),dist=(p.gone?cam.position:p.pos).distanceTo(t.pos);
   const dTxt=dist<1000?`${Math.round(dist)} m`:`${(dist/1000).toFixed(1)} km`;
   const name=e.kind==='bomber'?'BOMBER':(e.callsign?e.callsign.toUpperCase():'WINGMAN');
   if(e2.behind||e2.x<20||e2.x>W-20||e2.y<20||e2.y>H-20){
     let dx=e2.x-W/2,dy=e2.y-H/2;if(e2.behind){dx=-dx;dy=-dy;if(Math.abs(dx)+Math.abs(dy)<1)dy=1}
     const a=Math.atan2(dy,dx),R=Math.min(W,H)*.36,ax=W/2+Math.cos(a)*R,ay=H/2+Math.sin(a)*R*.85;
     hx.save();hx.translate(ax,ay);hx.rotate(a);hx.fillStyle=HUDC;hx.beginPath();hx.moveTo(14,0);hx.lineTo(-8,-10);hx.lineTo(-3,0);hx.lineTo(-8,10);hx.closePath();hx.fill();hx.restore();
     label(`${name} ${dTxt}`,ax-Math.cos(a)*30,ay-Math.sin(a)*30+4,11,HUDC);
   }else{
     const r=5;hx.strokeStyle=HUDC;hx.lineWidth=1.4;
     hx.beginPath();hx.moveTo(e2.x,e2.y-r);hx.lineTo(e2.x+r,e2.y);hx.lineTo(e2.x,e2.y+r);hx.lineTo(e2.x-r,e2.y);hx.closePath();hx.stroke();
     label(dTxt,e2.x,e2.y+r+15,11,HUDC);
   }
 }
 // harbour target marker (Intercept)
 if(state==='fight'&&mission&&mission.harbour){
   const hb=mission.harbour,hy=groundH(hb.x,hb.z)+180,e=proj(_v.set(hb.x,hy,hb.z));
   const dist=Math.hypot(PL.pos.x-hb.x,PL.pos.z-hb.z),dTxt=dist<1000?`${Math.round(dist)} m`:`${(dist/1000).toFixed(1)} km`;
   const inView=!e.behind&&e.x>24&&e.x<W-24&&e.y>24&&e.y<H-24;
   if(inView){
     const r=6;hx.strokeStyle=HUDC;hx.lineWidth=1.5;
     hx.beginPath();hx.moveTo(e.x,e.y-r);hx.lineTo(e.x+r,e.y);hx.lineTo(e.x,e.y+r);hx.lineTo(e.x-r,e.y);hx.closePath();hx.stroke();
     hx.beginPath();hx.arc(e.x,e.y,r+4,0,TAU);hx.stroke();
     hx.beginPath();hx.arc(e.x,e.y,1.4,0,TAU);hx.fillStyle=HUDC;hx.fill();
     const ly=e.y+r+15;label('HARBOUR',e.x,ly,11,HUDC);label(dTxt,e.x,ly+13,11,HUDC);
   }else{
     let dx=e.x-W/2,dy=e.y-H/2;if(e.behind){dx=-dx;dy=-dy;if(Math.abs(dx)+Math.abs(dy)<1)dy=1}
     const a=Math.atan2(dy,dx),R=Math.min(W,H)*.44,ax=W/2+Math.cos(a)*R,ay=H/2+Math.sin(a)*R*.82;
     hx.save();hx.translate(ax,ay);hx.rotate(a);hx.fillStyle=HUDC;hx.beginPath();hx.moveTo(14,0);hx.lineTo(-8,-9);hx.lineTo(-3,0);hx.lineTo(-8,9);hx.closePath();hx.fill();hx.restore();
     const tx=ax-Math.cos(a)*34,ty=ay-Math.sin(a)*34+4;label('HARBOUR',tx,ty,11,HUDC);label(dTxt,tx,ty+14,11,HUDC);
   }
 }
 // ground target markers (Strike)
 if(!legacy&&GT.length){
   let live=0,near=null,nearD=1e9,anyView=false;
   for(const gt of GT){
     if(gt.dead)continue;
     live++;
     const dist=(p.gone?cam.position:p.pos).distanceTo(gt.pos);
     if(dist<nearD){nearD=dist;near=gt}
   }
   if(live){
     for(const gt of GT){
       if(gt.dead)continue;
       const e=proj(_gv.set(gt.pos.x,gt.pos.y+1.6,gt.pos.z));
       if(e.behind||e.x<=20||e.x>=W-20||e.y<=20||e.y>=H-20)continue;
       anyView=true;
       const dist=(p.gone?cam.position:p.pos).distanceTo(gt.pos);
       const r=6;
       hx.strokeStyle=WARN;hx.lineWidth=1.5;
       hx.beginPath();hx.moveTo(e.x,e.y-r);hx.lineTo(e.x+r,e.y);hx.lineTo(e.x,e.y+r);hx.lineTo(e.x-r,e.y);hx.closePath();hx.stroke();
       hx.beginPath();hx.arc(e.x,e.y,1.4,0,TAU);hx.fillStyle=WARN;hx.fill();
       label(gt.kind.toUpperCase(),e.x,e.y+r+15,11,AMB);
       label(dist<1000?`${Math.round(dist)} m`:`${(dist/1000).toFixed(1)} km`,e.x,e.y+r+28,12,WARN);
     }
     if(!anyView&&near){
       const e=proj(_gv.set(near.pos.x,near.pos.y+1.6,near.pos.z));
       let dx=e.x-W/2,dy=e.y-H/2;if(e.behind){dx=-dx;dy=-dy;if(Math.abs(dx)+Math.abs(dy)<1)dy=1}
       const a=Math.atan2(dy,dx),R=Math.min(W,H)*.36,ax=W/2+Math.cos(a)*R,ay=H/2+Math.sin(a)*R*.85;
       hx.save();hx.translate(ax,ay);hx.rotate(a);hx.fillStyle=WARN;hx.beginPath();hx.moveTo(14,0);hx.lineTo(-8,-10);hx.lineTo(-3,0);hx.lineTo(-8,10);hx.closePath();hx.fill();hx.restore();
       const dTxt=nearD<1000?`${Math.round(nearD)} m`:`${(nearD/1000).toFixed(1)} km`;
       label(`TARGETS ${live} · ${dTxt}`,ax-Math.cos(a)*30,ay-Math.sin(a)*30+4,12,WARN);
     }
   }
 }
 if(alive){
   const L=ins.l+18,top=ins.t+18;
   // left: speed + G, right column: altitude
   txt('SPD',L,H*.42,12,HUDC);txt(`${Math.round(p.speed*3.6)}`,L,H*.42+26,26,p.stall?WARN:HUDC);txt('km/h',L+62,H*.42+26,12,HUDC);
   txt(`G ${p.g.toFixed(1)}`,L,H*.42+50,15,p.g>6?AMB:HUDC);
   const alt=Math.round(p.pos.y),vs=Math.round(p.vel.y);
   const RX=W-ins.r-(coarse?104:24);
   txt('ALT',RX,H*.42,12,HUDC,'right');txt(`${alt}`,RX,H*.42+26,26,alt<300?WARN:HUDC,'right');txt(`${vs>0?'+':''}${vs} m/s`,RX,H*.42+50,13,HUDC,'right');
   // top: hull bars + ammo
   drawStatus(p,L,top);
   // horizon roll indicator (small)
   const cx=W/2,cy=H-ins.b-26,bank=Math.atan2(p.right.y,p.up.y);
   hx.strokeStyle=HUDC;hx.lineWidth=1.4;hx.beginPath();hx.arc(cx,cy,16,PI,TAU);hx.stroke();
   hx.save();hx.translate(cx,cy);hx.rotate(-bank);hx.beginPath();hx.moveTo(-26,0);hx.lineTo(-8,0);hx.moveTo(8,0);hx.lineTo(26,0);hx.moveTo(0,0);hx.lineTo(0,-6);hx.stroke();hx.restore();
   txt(`PITCH ${Math.round(Math.asin(clamp(p.fwd.y,-1,1))*180/PI)}°`,cx,cy+18,11,HUDC,'center');
   // warnings
   let wy=H*.68;const blink=Math.floor(performance.now()/250)%2===0;
   const warn=t=>{if(blink)txt(t,W/2,wy,22,WARN,'center',disp);wy+=28};
   const galt=p.pos.y-groundH(p.pos.x,p.pos.z);
   if(galt<220&&p.vel.y<-25)warn('PULL UP');if(p.dm.fire>0)warn('FIRE · DIVE!');if(p.bl>.6&&!p.out)warn('BLACKING OUT');
   if(AI&&!AI.seen&&EN&&!EN.dead)txt(AI.why==='sun'?'HIDDEN IN THE SUN · HE LOST YOU':'HIDDEN IN CLOUD · HE LOST YOU',W/2,ins.t+120,14,HUDC,'center');if(p.stall)warn('STALL');if(!p.guns.some(g=>g.left>0))warn('OUT OF AMMO');
 }
 // top centre: mission status
 if(legacy)txt(`DUEL ${duel} · ${rank.n.toUpperCase()} "${callsign.toUpperCase()}"`,W/2,ins.t+22,13,HUDC,'center');
 else{
   const o=mission&&mission.objectives&&mission.objectives[0];
   const strikeObj=!!(o&&o.type==='strike');
   const kindObj=o&&o.type==='destroy'&&o.kind?o.kind:null;
   const label=strikeObj?'TARGETS':kindObj?(kindObj==='bomber'?'BOMBERS':kindObj.toUpperCase()+'S'):'BANDITS';
   const n=strikeObj?GT.filter(g=>!g.dead).length:kindObj?AC.filter(e=>e.team===o.team&&e.kind===kindObj&&!e.p.dead&&!e.p.gone).length:AC.filter(e=>e.team!==PL.team&&!e.p.dead&&!e.p.gone).length;
   txt(`${(mission&&(mission.hudTitle||mission.title)||'SKIRMISH').toUpperCase()} · ${label} ${n}`,W/2,ins.t+22,13,HUDC,'center');
   if(o){const dead=strikeObj?GT.filter(g=>g.dead).length:AC.filter(e=>e.team===o.team&&(e.p.dead||e.p.gone)&&(!o.kind||e.kind===o.kind)&&(!o.role||e.role===o.role)).length;
     let line=`OBJECTIVE · ${(o.hudText||o.text).toUpperCase()} ${Math.min(dead,o.count)}/${o.count}`;
     if(mission.harbour){const hb=mission.harbour,pct=Math.round(harbourHP/hb.hp*100),d=Math.hypot(PL.pos.x-hb.x,PL.pos.z-hb.z)/1000;line+=` · HARBOUR ${pct}% · ${d.toFixed(1)} KM`}
     if(mission.protect){const pr=mission.protect;let tot=0,live=0;for(const e of AC)if(e.team===pr.team&&e.kind===pr.kind){tot++;if(!e.p.dead&&!e.p.gone)live++}line+=` · BOMBERS ${live}/${tot}`}
     txt(line,W/2,ins.t+58,11,HUDC,'center')}}
 txt(`${Math.floor(fightT/60)}:${String(Math.floor(fightT%60)).padStart(2,'0')}`,W/2,ins.t+40,13,HUDC,'center');
 if(fightT<9&&!PL.dead){hx.globalAlpha=Math.min(1,9-fightT);txt(coarse?'Left thumb flies · right side: throttle, FIRE, LOCK':'S/W pitch · A/D roll · Shift/Ctrl throttle · Space fire · C lock view',W/2,H-ins.b-(coarse?64:70),12,'#eef3ea','center');
   txt('Put the ◇ in your gunsight · fire short bursts',W/2,H-ins.b-(coarse?48:52),12,'#eef3ea','center');hx.globalAlpha=1}
 if(banner){const k=banner.t,a=k<.3?k/.3:k>2.4?Math.max(0,1-(k-2.4)/.5):1;hx.globalAlpha=a;
   txt(banner.big,W/2,H*.27,clamp(W/16,28,54),banner.big==='SPLASH ONE!'||banner.big==="FIGHT'S ON"?HUDC:banner.big.startsWith('BANDIT')?AMB:WARN,'center',disp);
   txt(banner.small.toUpperCase(),W/2,H*.27+28,14,'#eef3ea','center');hx.globalAlpha=1}
 hx.shadowBlur=0;
 if(!legacy){
   let orderLabel=null;
   if(!coarse){
     const w=AC.find(e=>!e.isPlayer&&e.team===PL.team&&e.kind==='fighter');
     if(w)orderLabel='WING: '+String((w.squad&&w.squad.order)||'auto').toUpperCase();
   }
   drawRadio(orderLabel);
 }
 if(coarse&&state==='fight')drawTouch();
}
const OILSPOTS=Array.from({length:34},()=>({x:Math.random(),y:Math.random()*.8,r:.01+Math.random()*.035,a:Math.random()*PI}));
const sCol=f=>f>.7?HUDC:f>.35?AMB:WARN;
function drawStatus(p,L,top){
 const dm=p.dm,cn=p.guns.filter(g=>g.pw>=10),mg=p.guns.filter(g=>g.pw<10);
 hx.font=mono(13);hx.textAlign='left';
 txt('20mm',L,top+10,12,HUDC);let x=L+40;for(const g of cn){const t=g.jam?'JAM':String(g.left);txt(t,x,top+10,13,g.jam?WARN:g.left<15?AMB:HUDC);x+=36}
 const mgl=mg.reduce((a,g)=>a+g.left,0);txt('.303',L,top+27,12,HUDC);txt(String(mgl),L+40,top+27,13,mgl<300?AMB:HUDC);
 const burn=(2+8*Math.pow(p.thr,1.6))+p.leak*60,mins=burn>0?p.fuel/burn:99;
 txt(`FUEL ${Math.round(p.fuel)} L · ${mins>60?'60+':Math.floor(mins)} min`,L,top+44,13,p.fuel<30?WARN:p.fuel<70?AMB:HUDC);
 txt(dm.engDead?'ENGINE DEAD':`ENG ${Math.round(dm.temp)}°C · THR ${Math.round(p.thr*100)}%`,L,top+61,13,dm.engDead||dm.temp>125?WARN:dm.temp>112?AMB:HUDC);
 // damage diagram (top view, nose up)
 const cx=L+178,cy=top+28;hx.lineCap='round';
 const ln=(x1,y1,x2,y2,c,w)=>{hx.strokeStyle=c;hx.lineWidth=w;hx.beginPath();hx.moveTo(x1,y1);hx.lineTo(x2,y2);hx.stroke()};
 for(const i of[0,1]){const sx=i?1:-1;if(dm.wingOff[i]){hx.setLineDash([3,3]);ln(cx+sx*3,cy-2,cx+sx*24,cy-2,WARN,2);hx.setLineDash([])}
   else{ln(cx+sx*3,cy-2,cx+sx*24,cy-2,sCol(dm.wing[i]/WING_HP),5);if(dm.ail[i]<.7)ln(cx+sx*17,cy+1,cx+sx*24,cy+1,sCol(dm.ail[i]),2)}}
 ln(cx,cy-8,cx,cy+17,sCol(dm.fus/FUS_HP),4);
 ln(cx,cy-20,cx,cy-9,dm.engDead?WARN:sCol(Math.min(dm.eng/ENG_HP,dm.temp>125?.3:dm.temp>112?.6:1,dm.coolVol+.2,dm.oilVol+.2)),5);
 hx.fillStyle=dm.fire>0?WARN:p.leak>.02?AMB:HUDC;hx.fillRect(cx-3,cy+(p===PL?-7:0),6,5);
 hx.fillStyle=dm.pilot>=2?WARN:dm.pilot===1?AMB:HUDC;hx.beginPath();hx.arc(cx,cy+2,2.5,0,TAU);hx.fill();
 if(dm.tailOff){hx.setLineDash([3,3]);ln(cx-9,cy+18,cx+9,cy+18,WARN,2);hx.setLineDash([])}else ln(cx-9,cy+18,cx+9,cy+18,sCol(Math.min(dm.tail/TAIL_HP,dm.elev)),4);
 // status lines
 const st=[];if(dm.fire>0)st.push(['FIRE',WARN]);if(dm.pilot===1)st.push(['PILOT WOUNDED',WARN]);if(!dm.engDead&&dm.temp>125)st.push(['ENGINE OVERHEATING',WARN]);
 if(dm.cool>0&&dm.coolVol>0&&!dm.engDead)st.push([`COOLANT LEAK ${Math.round(dm.coolVol*100)}%`,AMB]);if(dm.oil>0&&dm.oilVol>0&&!dm.engDead)st.push([`OIL LEAK ${Math.round(dm.oilVol*100)}%`,AMB]);
 if(p.leak>.02)st.push([`FUEL LEAK ${(p.leak*60).toFixed(0)} L/min`,AMB]);if(dm.elev<.6)st.push(['ELEVATOR DAMAGED',AMB]);if(Math.min(dm.ail[0],dm.ail[1])<.6)st.push(['AILERON DAMAGED',AMB]);
 st.slice(0,3).forEach(([t,c],i)=>txt(t,L,top+80+i*15,12,c));
 const msgY=mission&&mission.strike?ins.t+82:ins.t+62;
 msgs.forEach((m,i)=>txt(m.t,W/2,msgY+i*18,14,`rgba(255,195,90,${Math.min(1,m.life)})`,'center'));
 if(!coarse)txt(lockCam?'CAM: LOCK [C]':'CAM: CHASE [C]',L,top+80+Math.min(3,st.length)*15,11,'rgba(166,245,160,.7)');
}
function drawTouch(){
 const bx=stick.on?stick.ox:ins.l+110,by=stick.on?stick.oy:H-ins.b-100;
 hx.lineWidth=2;hx.strokeStyle='rgba(166,245,160,.45)';hx.fillStyle='rgba(0,0,0,.18)';hx.beginPath();hx.arc(bx,by,70,0,TAU);hx.fill();hx.stroke();
 let kx=bx,ky=by;if(stick.on){const dx=stick.x-stick.ox,dy=stick.y-stick.oy,d=Math.hypot(dx,dy),m=Math.min(d,70)/(d||1);kx=bx+dx*m;ky=by+dy*m}
 hx.fillStyle='rgba(166,245,160,.35)';hx.beginPath();hx.arc(kx,ky,26,0,TAU);hx.fill();
 if(!stick.on){txt('STICK',bx,by+5,13,'rgba(238,243,234,.8)','center')}
 const f=btnFire(),firing=firePtrs.size>0;hx.fillStyle=firing?'rgba(255,90,79,.55)':'rgba(255,90,79,.25)';hx.strokeStyle='rgba(255,170,160,.7)';
 hx.beginPath();hx.arc(f.x,f.y,f.r,0,TAU);hx.fill();hx.stroke();txt('FIRE',f.x,f.y+7,20,'#fff','center',disp);
 const l=btnLock();hx.fillStyle=lockCam?'rgba(255,195,90,.55)':'rgba(0,0,0,.3)';hx.strokeStyle='rgba(255,195,90,.8)';hx.beginPath();hx.arc(l.x,l.y,l.r,0,TAU);hx.fill();hx.stroke();
 txt(lockCam?'LOCKED':'LOCK',l.x,l.y+4,11,'#fff','center');
 const tz=thrZone();hx.fillStyle='rgba(0,0,0,.3)';hx.strokeStyle='rgba(166,245,160,.45)';hx.fillRect(tz.x,tz.y,tz.w,tz.h);hx.strokeRect(tz.x,tz.y,tz.w,tz.h);
 const ty=tz.y+tz.h*(1-PL.thr);hx.fillStyle='rgba(166,245,160,.25)';hx.fillRect(tz.x,ty,tz.w,tz.y+tz.h-ty);
 hx.fillStyle=HUDC;hx.fillRect(tz.x-4,ty-5,tz.w+8,10);txt('THR',tz.x+tz.w/2,tz.y-8,11,HUDC,'center');
}

export {drawHUD, drawStatus, drawTouch, OILSPOTS, proj, txt};
