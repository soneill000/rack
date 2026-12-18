// DOM helpers and parameter controls. A control is bound to a target: { id, params, defaults },
// where id is the engine address ('g' for global, else a track or effect id).
export const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
export const btn = (cls, txt, fn) => { const b = $('button', cls, txt); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
const slug = s => String(s).replace(/[^a-zA-Z0-9_-]/g, '-');

export function makeControls(app){
  const sync = new Map();   // "id|key" -> redraw
  const knobs = [];         // every knob built, for automation lanes and MIDI learn: { t, key, label, el }
  const reg = (t, k, f) => { const key = t.id + '|' + k; const list = sync.get(key) || []; list.push(f); sync.set(key, list); };
  const set = (t, k, v) => { t.params[k] = v; app.send({t:'p', id:t.id, k, v}); app.save(); };

  function knob(t, key, label, hot){
    const w = $('div', 'knob' + (hot ? ' hot' : '')); w.id = 'k-' + slug(t.id) + '-' + slug(key); w.tabIndex = 0;
    w.setAttribute('role', 'slider'); w.setAttribute('aria-label', label); w.setAttribute('aria-valuemin', 0); w.setAttribute('aria-valuemax', 100);
    w.append($('div', 'cap'), $('span', '', label));
    const show = () => { const v = t.params[key] ?? 0; w.style.setProperty('--v', v); w.setAttribute('aria-valuenow', Math.round(v*100)); };
    const put = v => { set(t, key, Math.min(1, Math.max(0, v))); show(); };
    let y0 = 0, v0 = 0;
    w.addEventListener('pointerdown', e => { w.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = t.params[key] ?? 0; e.preventDefault(); w.focus(); });
    w.addEventListener('pointermove', e => { if (w.hasPointerCapture(e.pointerId)) put(v0 + (y0 - e.clientY)/(e.shiftKey ? 600 : 150)); });
    w.addEventListener('dblclick', () => { const d = t.defaults && t.defaults[key]; if (d !== undefined) put(d); });
    w.addEventListener('wheel', e => { e.preventDefault(); put((t.params[key] ?? 0) - e.deltaY*0.0008); }, {passive:false});
    w.addEventListener('keydown', e => { const d = {ArrowUp:.02, ArrowRight:.02, ArrowDown:-.02, ArrowLeft:-.02}[e.key]; if (d){ e.preventDefault(); put((t.params[key] ?? 0) + d); } });
    reg(t, key, show); show(); knobs.push({ t, key, label, el:w });
    return w;
  }
  function toggle(t, key, label, cls){
    const b = btn(cls || '', label, () => { set(t, key, t.params[key] ? 0 : 1); show(); });
    b.id = 't-' + slug(t.id) + '-' + slug(key);
    const show = () => b.setAttribute('aria-pressed', !!t.params[key]);
    reg(t, key, show); show(); return b;
  }
  function picker(t, key, label, opts, after, width){
    const f = $('label', 'readout'), sel = $('select'); sel.id = 's-' + slug(t.id) + '-' + slug(key); if (width) sel.style.width = width + 'px';
    opts.forEach(([v, txt]) => { const o = $('option', '', txt); o.value = v; sel.append(o); });
    sel.addEventListener('change', () => { set(t, key, +sel.value); if (after) after(+sel.value); });
    const show = () => { sel.value = t.params[key]; };
    reg(t, key, show); show();
    f.append(sel, $('span', '', label)); return f;
  }
  // set many params at once (presets, kits) and redraw their controls
  function apply(t, obj){ for (const [k, v] of Object.entries(obj)){ t.params[k] = v; app.send({t:'p', id:t.id, k, v}); (sync.get(t.id + '|' + k) || []).forEach(f => f()); } app.save(); }
  // set one param from outside (MIDI, automation display) and redraw its control
  function setFrom(t, k, v){ t.params[k] = v; app.send({t:'p', id:t.id, k, v}); (sync.get(t.id + '|' + k) || []).forEach(f => f()); app.save(); }
  return { knob, toggle, picker, apply, setFrom, knobs, reset: () => { sync.clear(); knobs.length = 0; } };
}
