// The engine messages that rebuild a project from nothing. Used on boot, on load, and by tests.
export function projectMessages(p, patOf){
  const out = [];
  for (const [k, v] of Object.entries(p.g)) out.push({t:'p', id:'g', k, v});
  out.push({t:'bpm', v:p.bpm});
  for (const t of p.tracks){
    out.push({t:'add', kind:'track', id:t.id, type:t.type, params:{ ...t.params }});
    if (t.ext && t.ext.patch) out.push({t:'msg', id:t.id, m:{t:'patch', v:t.ext.patch.map(c => c.slice())}});
    for (const f of t.ins || []) out.push({t:'add', kind:'insert', track:t.id, id:f.id, type:f.type, params:{ ...f.params }});
  }
  for (const m of p.mods || []) out.push({t:'add', kind:'mod', id:m.id, type:m.type, params:{ ...m.params }});
  if ((p.cables || []).length) out.push({t:'cables', v:p.cables.map(c => ({ ...c }))});
  for (const f of p.fx) out.push({t:'add', kind:'fx', id:f.id, type:f.type, params:{ ...f.params }});
  for (const f of p.master || []) out.push({t:'add', kind:'master', id:f.id, type:f.type, params:{ ...f.params }});
  for (const t of p.tracks) out.push({t:'pat', id:t.id, data:patOf(t), now:true});
  return out;
}
// which pattern a track plays: its current one, or the song section's
export const sectionPat = (p, e) => t => { const ix = e ? (e.p[t.id] ?? -1) : t.cur; return ix < 0 ? null : t.pats[ix]; };
