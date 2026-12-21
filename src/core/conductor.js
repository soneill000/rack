// The conductor follows the engine's step clock and decides which pattern each track plays next.
// Three modes: 'pattern' (each track loops its current pattern), 'song' (the chain of sections),
// 'arrange' (the playlist: a pattern per track per bar, a loop region, automation lanes).
// The same code drives live playback and offline export, so they always agree.
import { sectionPat } from './messages.js';

// value of an automation lane at an absolute step (bar*16 + step); null = not automated there
export function autoValue(lane, at){
  const b = Math.floor(at/16), v = lane.v[b];
  if (v == null) return null;
  if (!lane.ramp) return v;
  const n = lane.v[b + 1]; if (n == null) return v;
  return v + (n - v)*(at % 16)/16;
}
// the pattern a track plays in arrangement bar b
export const barPat = (p, b) => t => { const row = p.arr && p.arr.cells[t.id]; const ix = row ? (row[b] ?? -1) : -1; return ix < 0 ? null : t.pats[ix]; };

export function makeConductor(getP, send, hooks = {}){
  const st = { ci:0, bars:0, started:false, queued:false, next:0, bar:0 };
  const sentAuto = new Map();   // "id|key" -> last value sent
  const P = () => getP();
  function sendAll(of, now){ const p = P(); for (const t of p.tracks) send({t:'pat', id:t.id, data:of(t), now}); }
  const loopOf = p => { const a = p.arr; if (!a) return [0, 0]; if (a.loop) return [Math.max(0, a.loop[0]), Math.min(a.bars - 1, a.loop[1])]; return [0, a.bars - 1]; };
  function nextBar(p, b){ const [lo, hi] = loopOf(p); return b + 1 > hi || b < lo ? lo : b + 1; }
  function automate(p, at){
    if (!p.arr) return;
    for (const lane of p.arr.auto){ const v = autoValue(lane, at); if (v == null) continue; const k = lane.id + '|' + lane.k;
      if (sentAuto.get(k) !== v){ sentAuto.set(k, v); send({t:'p', id:lane.id, k:lane.k, v}); } }
  }
  function restore(){
    const p = P();
    for (const k of sentAuto.keys()){ const [id, key] = k.split('|'); const x = id === 'g' ? { params:p.g } : [...p.tracks, ...p.tracks.flatMap(t => t.ins || []), ...p.fx, ...p.master].find(y => y.id === id); if (x) send({t:'p', id, k:key, v:x.params[key]}); }
    sentAuto.clear();
  }
  return {
    state:st,
    // patterns for the moment playback starts (or the mode changes while stopped)
    start(fromBar){
      const p = P(); Object.assign(st, { ci:0, bars:0, started:false, queued:false });
      if (p.mode === 'song' && p.chain.length){ sendAll(sectionPat(p, p.chain[0]), true); hooks.section && hooks.section(0); }
      else if (p.mode === 'arrange' && p.arr){ const [lo] = loopOf(p); st.bar = fromBar != null ? fromBar : lo; sendAll(barPat(p, st.bar), true); automate(p, st.bar*16); hooks.bar && hooks.bar(st.bar); }
      else sendAll(sectionPat(p, null), true);
    },
    step(s){
      const p = P();
      if (s < 0) return;
      if (p.mode === 'song' && p.chain.length){
        if (s === 0){ if (st.started){ st.bars++; if (st.queued){ st.ci = st.next; st.bars = 0; st.queued = false; hooks.section && hooks.section(st.ci); } } else st.started = true; }
        if (s === 8 && !st.queued){ const e = p.chain[st.ci]; if (e && st.bars + 1 >= e.bars){ st.next = (st.ci + 1) % p.chain.length; sendAll(sectionPat(p, p.chain[st.next]), false); st.queued = true; } }
      } else if (p.mode === 'arrange' && p.arr){
        if (s === 0){ if (st.started){ if (st.queued){ st.bar = st.next; st.queued = false; } hooks.bar && hooks.bar(st.bar); } else st.started = true; }
        if (s === 8 && !st.queued){ st.next = st.jump != null ? st.jump : nextBar(p, st.bar); st.jump = null; sendAll(barPat(p, st.next), false); st.queued = true; }
        automate(p, st.bar*16 + s);
      }
    },
    // jump to a bar at the next bar line
    jump(b){ st.jump = b; },
    stop: restore,
    // how many bars one pass lasts, for export
    length(){ const p = P(); if (p.mode === 'song' && p.chain.length) return p.chain.reduce((a, e) => a + e.bars, 0);
      if (p.mode === 'arrange' && p.arr){ const [lo, hi] = loopOf(p); return hi - lo + 1; } return 4; }
  };
}

// one pass of the project as a list of bars, each a function track -> pattern (for MIDI export)
export function timeline(p){
  if (p.mode === 'song' && p.chain.length){ const out = []; for (const e of p.chain) for (let k=0; k<e.bars; k++) out.push(sectionPat(p, e)); return out; }
  if (p.mode === 'arrange' && p.arr){ const a = p.arr, lo = a.loop ? a.loop[0] : 0, hi = a.loop ? a.loop[1] : a.bars - 1, out = []; for (let b=lo; b<=hi; b++) out.push(barPat(p, b)); return out; }
  return [0, 1, 2, 3].map(() => sectionPat(p, null));
}
