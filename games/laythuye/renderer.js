import {T,params,coarse,glc} from './state.js';

// ---------- renderer, quality presets & WebGPU/WebGL backend ----------
// quality presets: pixel ratio cap, shadow map, planar reflection scale (0 = off), bloom, particle budget, island tessellation
export const PRESETS={
 low:    {maxPixelRatio:1.5, shadowMap:1024,reflection:0,   bloom:false,particles:.5,seg:[40,16]},
 medium: {maxPixelRatio:1.75,shadowMap:2048,reflection:.35, bloom:true, particles:.8,seg:[56,24]},
 high:   {maxPixelRatio:2,   shadowMap:4096,reflection:.6,  bloom:true, particles:1, seg:[72,32]}
};
export const PRESET_ORDER=['low','medium','high'];
const forceGL=params.has('webgl');
export let renderer=null;
try{
  renderer=new T.WebGPURenderer({canvas:glc,antialias:true,alpha:false,forceWebGL:forceGL,powerPreference:'high-performance'});
  await renderer.init();
}catch(err){
  console.error(err);
  window.__ltyFail("This game needs WebGPU or WebGL 2. Check your browser or add ?webgl and try again.");
  throw err;
}
export const isWebGPU=!!(renderer.backend&&renderer.backend.isWebGPUBackend);
const reqQ=params.get('q');
export let qName=PRESETS[reqQ]?reqQ:(coarse?'low':isWebGPU?'high':'medium');
export let quality=PRESETS[qName];
export let pixelScale=1;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=.5;
renderer.shadowMap.enabled=true;

export function setQName(v){qName=v}
export function setQuality(v){quality=v}
export function setPixelScale(v){pixelScale=v}
