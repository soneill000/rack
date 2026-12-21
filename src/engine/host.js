import { makeDSP } from './dsp.js';

// The host runs inside the AudioWorklet. It owns the transport, a dynamic list of track
// instances (each with a channel strip) and an ordered FX bus, all addressed by string id.
//
// Messages in:
//   {t:'add', id, kind:'track'|'fx'|'master', type, params?}   {t:'remove', id}   {t:'order', kind, ids}   {t:'reset'}
//   {t:'add', kind:'mod', id, type, params?}   a modulation source (lfo, step-mod, follower); {t:'cables', v:[{src, dst, k, amt}]} replaces all cables.
//     Once per block each cable adds amt * source (-1..1, follower 0..1) to the target's knob, clamped to 0..1; the knob's own value is kept underneath.
//   {t:'p', id, k, v}   (id 'g' = global: vol, swing, ret, drive, seed)
//   {t:'add', kind:'insert', track, id, type, params?, at?}   a pedal on one track, before its channel strip;
//   {t:'order', kind:'insert', track, ids}   (insert ids are addressed like any other: 'p', 'msg', 'remove')
// FX run on the send bus; master effects run on the whole mix. A 'pump' effect ducks every track whose
// mix.duck is on, each time a module calls io.kick() (kick drums, 808s).
//   {t:'pat', id, data, now}   {t:'msg', id, m}   {t:'bpm', v}   {t:'play'}   {t:'stop'}
// Messages out: {t:'s', s} step position (-1 when stopped).
export function makeHost(sr, post, registry){
  const D = makeDSP(sr);
  const { PI } = D;
  let bpm = 120, playing = false, step = 0, count = 0, cur = 0;
  const g = { vol:.75, swing:0, ret:.75, drive:.75 };
  let pumpEnv = 0, pump = 0;
  const io = { stepLen: () => sr*15/bpm, playing: () => playing, post, kick(){ pumpEnv = 1; }, cur: () => cur, level: id => { const n = byId.get(id); return n ? n.lvl : 0; } };
  const tracks = [], fx = [], master = [], mods = [], byId = new Map();
  let cables = [], moddedNow = new Set();
  const listOf = kind => kind === 'fx' ? fx : kind === 'master' ? master : kind === 'mod' ? mods : tracks;
  const OFF = {};

  function make(kind, id, type, params){
    const def = registry[type]; if (!def) return null;
    const prm = Object.assign({}, params || {});
    const P = (k, d) => { const v = prm[k]; return v === undefined ? d : v; };
    const inst = def.create(D, P, io);
    const node = { id, kind, type, prm, base:{ ...prm }, lvl:0, inst, pat:null, pend:null, gain:0, rf:D.SVF(), rf2:D.SVF(), tg:0, pl:1, pr:1, snd:0, fm:0, ins:[], parent:null };
    byId.set(id, node);
    return node;
  }
  function remove(id){
    const n = byId.get(id); if (!n) return; byId.delete(id);
    const list = n.kind === 'insert' ? (n.parent ? n.parent.ins : []) : listOf(n.kind), i = list.indexOf(n); if (i >= 0) list.splice(i, 1);
    for (const f of n.ins) byId.delete(f.id);
  }
  function setPat(n, data){ n.pat = data; if (n.inst.pattern) n.inst.pattern(data); if (!data && n.inst.clear) n.inst.clear(); }

  function tick(){
    cur = step;
    const len = io.stepLen(), sh = g.swing*0.34, st = step, sd = len*((st & 1) ? 1 - sh : 1 + sh);
    for (const n of tracks){
      if (st === 0 && n.pend){ setPat(n, n.pend === OFF ? null : n.pend); n.pend = null; }
      if (n.pat) n.inst.step(n.pat, st, sd);
    }
    post({t:'s', s:st});
    count += sd; step = (st + 1) & 15;
  }

  // per-block channel-strip settings
  function strips(){
    let anySolo = false; for (const n of tracks) if (n.prm['mix.solo']) anySolo = true;
    for (const n of tracks){
      const P = n.prm, lv = P['mix.lvl'] ?? .75, pan = P['mix.pan'] ?? .5, f = P['mix.flt'] ?? .5;
      n.tg = (P['mix.mute'] || (anySolo && !P['mix.solo'])) ? 0 : lv*lv*1.3;
      n.pl = Math.cos(pan*PI/2)*1.414; n.pr = Math.sin(pan*PI/2)*1.414; n.snd = P['mix.snd'] ?? 0;
      n.fm = 0;
      if (f < 0.47){ n.fm = 1; const fc = 20000*Math.pow(2, -(0.47 - f)/0.47*8); n.rf.set(fc, 1.1); n.rf2.set(fc, 1.1); }
      else if (f > 0.53){ n.fm = 2; const fc = 25*Math.pow(2, (f - 0.53)/0.47*8.3); n.rf.set(fc, 1.1); n.rf2.set(fc, 1.1); }
    }
  }

  // modulation: once per block, every cable adds its source to the target's knob; knobs no longer modulated snap back
  function applyMods(len){
    if (!cables.length && !moddedNow.size) return;
    const val = new Map(); for (const n of mods) val.set(n.id, n.inst.value(len));
    const sum = new Map();
    for (const c of cables){ const v = val.get(c.src); if (v === undefined || !byId.has(c.dst)) continue; const key = c.dst + '|' + c.k; sum.set(key, (sum.get(key) || 0) + v*c.amt); }
    for (const key of moddedNow) if (!sum.has(key)){ const [id, k] = key.split('|'); const n = byId.get(id); if (n) n.prm[k] = n.base[k]; }
    for (const [key, d] of sum){ const [id, k] = key.split('|'); const n = byId.get(id), b = n.base[k]; if (typeof b !== 'number') continue; n.prm[k] = Math.min(1, Math.max(0, b + d)); }
    moddedNow = new Set(sum.keys());
  }

  const bus = { l:0, r:0 }, out = { l:0, r:0 }, ib = { l:0, r:0 };
  return {
    D,
    handle(m){
      switch(m.t){
        case 'add': { if (byId.has(m.id)) remove(m.id);
          if (m.kind === 'insert'){ const par = byId.get(m.track); if (!par) break; const f = make('insert', m.id, m.type, m.params); if (!f) break;
            f.parent = par; par.ins.splice(m.at == null ? par.ins.length : m.at, 0, f); break; }
          const n = make(m.kind, m.id, m.type, m.params); if (!n) break;
          const list = listOf(m.kind); list.splice(m.at == null ? list.length : m.at, 0, n); break; }
        case 'remove': remove(m.id); break;
        case 'reset': tracks.length = 0; fx.length = 0; master.length = 0; mods.length = 0; cables = []; moddedNow = new Set(); byId.clear(); pump = pumpEnv = 0; break;
        case 'order': { const list = m.kind === 'insert' ? (byId.get(m.track) || { ins:[] }).ins : listOf(m.kind); const o = m.ids.map(id => byId.get(id)).filter(Boolean); list.length = 0; list.push(...o); break; }
        case 'p': if (m.id === 'g'){ g[m.k] = m.v; if (m.k === 'seed') D.reseed(m.v); } else { const n = byId.get(m.id); if (n){ n.prm[m.k] = m.v; n.base[m.k] = m.v; } } break;
        case 'cables': cables = (m.v || []).filter(c => c && c.src && c.dst); break;
        case 'bpm': bpm = m.v; break;
        case 'pat': { const n = byId.get(m.id); if (!n) break; if (m.now || !playing){ setPat(n, m.data); n.pend = null; } else n.pend = m.data === null ? OFF : m.data; break; }
        case 'msg': { const n = byId.get(m.id); if (n && n.inst.msg){ if (n.inst.sync) n.inst.sync(); n.inst.msg(m.m); } break; }
        case 'play': step = 0; count = 0; playing = true; for (const n of mods) if (n.inst.reset) n.inst.reset(); break;
        case 'stop': playing = false; for (const n of tracks) if (n.inst.stop) n.inst.stop(); post({t:'s', s:-1}); break;
      }
    },
    render(Lo, Ro, len){
      applyMods(len);
      for (const n of tracks){ if (n.inst.sync) n.inst.sync(); for (const f of n.ins) if (f.inst.sync) f.inst.sync(); }
      for (const n of fx) if (n.inst.sync) n.inst.sync();
      for (const n of master) if (n.inst.sync) n.inst.sync();
      const pn = fx.find(n => n.type === 'pump'), pumpD = pn ? pn.prm.depth ?? .35 : 0, pumpR = D.tc(0.08 + (pn ? pn.prm.release ?? .4 : .4)*0.45);
      strips();
      const vol = g.vol*g.vol*1.2, retG = g.ret*g.ret/0.5625, md = g.drive;
      const T = tracks.length, F = fx.length, M = master.length, nm = mods.length > 0;
      for (let i=0; i<len; i++){
        if (playing){ count -= 1; if (count <= 0) tick(); }
        pump += (pumpEnv - pump)*0.25; pumpEnv *= pumpR;
        const duck = 1 - pumpD*Math.min(1, pump);
        let cl = 0, cr = 0, bl = 0, br = 0;
        for (let t=0; t<T; t++){
          const n = tracks[t]; let s = n.inst.tick(); if (n.prm['mix.duck']) s *= duck;
          if (nm) n.lvl += (Math.abs(s) - n.lvl)*0.002;
          n.gain += (n.tg - n.gain)*0.003;
          let L, R; const x = n.snd;
          if (n.ins.length){
            // pedals: mono voice in, stereo out; then the strip's filter, level and pan
            ib.l = ib.r = s; for (const f of n.ins) f.inst.process(ib);
            let l = ib.l, r = ib.r;
            if (n.fm){ n.rf.run(l); l = n.fm === 1 ? n.rf.lp : n.rf.hp; n.rf2.run(r); r = n.fm === 1 ? n.rf2.lp : n.rf2.hp; }
            l *= n.gain; r *= n.gain; L = l*n.pl; R = r*n.pr;
          } else {
            if (n.fm){ n.rf.run(s); s = n.fm === 1 ? n.rf.lp : n.rf.hp; }
            s *= n.gain; L = s*n.pl; R = s*n.pr;
          }
          cl += L*(1 - x); cr += R*(1 - x); bl += L*x; br += R*x;
        }
        bus.l = bl; bus.r = br;
        for (let f=0; f<F; f++) fx[f].inst.process(bus);
        out.l = cl + bus.l*retG; out.r = cr + bus.r*retG;
        for (let f=0; f<M; f++) master[f].inst.process(out);
        Lo[i] = Math.tanh(out.l*vol*md);
        if (Ro) Ro[i] = Math.tanh(out.r*vol*md);
      }
    }
  };
}
