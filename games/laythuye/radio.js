import {hx, coarse, W, H, ins} from './state.js';

// ---------- radio line queue + HUD draw (non-Duel missions only) ----------
const MAX_Q = 8, LINE_T = 3.5, FADE = 0.5, GAP = 1.2, DEDUPE = 2.0;
const mono = s => `${s}px "Share Tech Mono",ui-monospace,Menlo,monospace`;
const AMB = '#ffc35a', BODY = '#a6f5a0', ORD = 'rgba(255,195,90,.85)';

let entries = [];            // {speaker,text,key,delay,age,vis}
const recent = new Map();    // key -> ttl for dedupe
let gap = 0;

export function radio(speaker, text, delay = 0) {
  const sp = String(speaker || '').toUpperCase(), tx = String(text || '');
  if (!sp || !tx) return false;
  const key = sp + '|' + tx;
  if ((recent.get(key) || 0) > 0) return false;
  entries.push({speaker: sp, text: tx, key, delay: Math.max(0, delay), age: 0, vis: false});
  recent.set(key, DEDUPE);
  while (entries.length > MAX_Q) {
    const i = entries.findIndex(e => !e.vis);
    if (i >= 0) entries.splice(i, 1); else entries.shift();
  }
  return true;
}

export function tickRadio(dt) {
  for (const [k, v] of recent) {
    const n = v - dt;
    if (n <= 0) recent.delete(k); else recent.set(k, n);
  }
  if (gap > 0) gap = Math.max(0, gap - dt);
  for (const e of entries) if (!e.vis && e.delay > 0) e.delay = Math.max(0, e.delay - dt);
  const maxVis = coarse ? 1 : 3;
  let visCount = entries.filter(e => e.vis).length;
  for (const e of entries) {
    if (visCount >= maxVis) break;
    if (!e.vis && e.delay <= 0 && gap <= 0) {
      e.vis = true; e.age = 0; visCount++; gap = GAP;
      break;
    }
  }
  for (const e of entries) if (e.vis) e.age += dt;
  entries = entries.filter(e => !(e.vis && e.age >= LINE_T));
}

export function clearRadio() {
  entries = [];
  recent.clear();
  gap = 0;
}

// debug/test view of the live queue (does not mutate)
export function radioState() {
  return entries.map(e => ({speaker: e.speaker, text: e.text, delay: e.delay, age: e.age, vis: e.vis}));
}

// draw active radio lines bottom-left above control hints; `orderLabel` is the desktop WING: tag
export function drawRadio(orderLabel) {
  const yBase = H - ins.b - 96;
  const vis = entries.filter(e => e.vis);
  hx.save();
  hx.shadowColor = 'rgba(0,0,0,.75)'; hx.shadowBlur = 3;
  if (!coarse && orderLabel) {
    hx.globalAlpha = 1; hx.font = mono(12); hx.textAlign = 'left'; hx.fillStyle = ORD;
    hx.fillText(orderLabel, ins.l + 18, yBase - 52);
  }
  hx.textAlign = 'left'; hx.font = mono(14);
  for (let i = 0; i < vis.length; i++) {
    const e = vis[i];
    const a = e.age > LINE_T - FADE ? Math.max(0, (LINE_T - e.age) / FADE) : 1;
    if (a <= 0) continue;
    hx.globalAlpha = a;
    const y = yBase - (vis.length - 1 - i) * 17;
    const sw = hx.measureText(e.speaker).width, tw = hx.measureText(e.text).width;
    let x = ins.l + 18;
    if (coarse) x = W / 2 - (sw + 10 + tw) / 2;
    hx.fillStyle = AMB; hx.fillText(e.speaker, x, y);
    hx.fillStyle = BODY; hx.fillText(e.text, x + sw + 10, y);
  }
  hx.restore();
}
