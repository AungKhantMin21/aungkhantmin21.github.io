import * as THREE from 'three/webgpu';
import {CUSTOM_CAP,CUSTOM_CAP_COARSE,clampCustom} from './data/missions.js';

// ---------- shared runtime state + tiny utils/consts ----------
export const $=id=>document.getElementById(id);
export const T=THREE,PI=Math.PI,TAU=PI*2,G=9.81;
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,rnd=(a,b)=>a+Math.random()*(b-a);
export const coarse=matchMedia('(pointer: coarse)').matches;
export const store={get(k,d){try{const v=localStorage.getItem('bandit_'+k);return v==null?d:v}catch(e){return d}},
 set(k,v){try{localStorage.setItem('bandit_'+k,v)}catch(e){}}};
const customCap=()=>coarse?CUSTOM_CAP_COARSE:CUSTOM_CAP;
function loadCustomCfg(){let raw=null;try{const s=store.get('custom','');if(s)raw=JSON.parse(s)}catch(e){raw=null}return clampCustom(raw,customCap())}
export let customCfg=loadCustomCfg();
export function setCustomCfg(v){customCfg=v}
export const GTOLS=[
 {n:'Arcade',tol:6.6,build:.11,rec:.55,recHi:.25},
 {n:'Standard',tol:6.0,build:.16,rec:.42,recHi:.18},
 {n:'Sim',tol:5.6,build:.22,rec:.35,recHi:.12}
];
export let rankSel=clamp(+store.get('rank',0)||0,0,2),gTolSel=clamp(+store.get('gtol',0)||0,0,2),invert=store.get('invert','0')==='1',muted=store.get('muted','0')==='1';

// shared mutable flags / render size / DOM handles / settings
export const params=new URLSearchParams(location.search);
export const glc=$('gl'),hud=$('hud'),hx=hud.getContext('2d');
export let W=1,H=1,ins={t:0,l:0,r:0,b:0};

// shared scratch vectors & axes
export const AX=new T.Vector3(1,0,0),AY=new T.Vector3(0,1,0),AZ=new T.Vector3(0,0,1),DOWN=new T.Vector3(0,-1,0);
export const _q=new T.Quaternion(),_v=new T.Vector3(),_v2=new T.Vector3(),_v3=new T.Vector3();
export const _z=new T.Vector3();

// shared duel / menu flow state (owned here; mutated through setters from other modules)
export let PL=null;
export let EN=null,rank=null,callsign='';
export const enModel=[];
export function newAI(){return{seen:true,why:'',t:0,cmd:{pitch:0,roll:0,yaw:0},mode:'attack',fireT:0,maneuver:null,manT:0,ghost:null}}
export const AC=[];
export let AI=newAI();
export const AUTO={t:0,cmd:{pitch:0,roll:0,yaw:0},mode:'attack',fireT:0,maneuver:null,manT:0};
export let state='menu',paused=false,duel=0,mission=null,missionSel=store.get('mission','duel');

// small setter helpers for cross-module assignments
export function setPL(v){PL=v}
export function setEN(v){EN=v}
export function setAI(v){AI=v}
export function setMission(v){mission=v}
export function setMissionSel(v){missionSel=v}
export function setRank(v){rank=v}
export function setCallsign(v){callsign=v}
export function setState(v){state=v}
export function setPaused(v){paused=v}
export function setDuel(v){duel=v}
export function setRankSel(v){rankSel=v}
export function setGTolSel(v){gTolSel=v}
export function setInvert(v){invert=v}
export function setMuted(v){muted=v}
export function setW(v){W=v}
export function setH(v){H=v}
export function setIns(v){ins=v}
