// Web MIDI: play the focused track from a keyboard, map knobs to controller CCs (Learn), send clock.
// Chrome and Edge have Web MIDI; Safari does not. Inside a Claude artifact it may be blocked.
import { $, btn } from './controls.js';
import { MODULES } from '../modules/meta.js';

export function makeMidi(api){
  let access = null, learning = false, pendingKnob = null, statusEl = null;
  const outs = () => access ? [...access.outputs.values()] : [];
  const cfg = () => { const S = api.S; if (!S.midi) S.midi = { cc:{}, clock:false }; return S.midi; };
  const say = t => { if (statusEl) statusEl.textContent = t; };

  function onMessage(e){
    const [st, a, b] = e.data, type = st & 0xF0, ch = st & 0x0F;
    if (type === 0x90 && b > 0){
      const S = api.S, id = api.focus() || (S.tracks[0] && S.tracks[0].id), t = S.tracks.find(x => x.id === id); if (!t) return;
      const m = MODULES[t.type]; if (m.play) api.send({t:'msg', id:t.id, m:m.play(a)});
    } else if (type === 0xB0){
      const key = ch + ':' + a, map = cfg().cc;
      if (learning && pendingKnob){ map[key] = [pendingKnob.t.id, pendingKnob.key]; say('CC ' + a + ' → ' + pendingKnob.label); pendingKnob.el.classList.remove('learn'); pendingKnob = null; api.save(); return; }
      const m = map[key]; if (!m) return;
      const k = api.C.knobs.find(x => x.t.id === m[0] && x.key === m[1]); if (k) api.C.setFrom(k.t, k.key, b/127);
    }
  }
  async function connect(){
    await api.boot();
    if (!navigator.requestMIDIAccess){ say('No Web MIDI in this browser (Chrome and Edge have it; Safari does not).'); return; }
    try { access = await navigator.requestMIDIAccess(); }
    catch (e) { say('MIDI was blocked here. It works when the rack is opened as its own page.'); return; }
    const hook = () => { for (const i of access.inputs.values()) i.onmidimessage = onMessage; const n = access.inputs.size, o = access.outputs.size;
      say(n || o ? n + ' input' + (n === 1 ? '' : 's') + ', ' + o + ' output' + (o === 1 ? '' : 's') + '. Tap a track to play it from your keyboard.' : 'MIDI is on, but no devices are connected.'); };
    access.onstatechange = hook; hook();
  }
  // learn: click a knob, then move a controller
  document.addEventListener('pointerdown', e => {
    if (!learning) return; const el = e.target.closest && e.target.closest('.knob'); if (!el) return;
    const k = api.C.knobs.find(x => x.el === el); if (!k) return;
    e.preventDefault(); e.stopPropagation();
    if (pendingKnob) pendingKnob.el.classList.remove('learn');
    pendingKnob = k; el.classList.add('learn'); say('Now move a control on your MIDI device for ' + k.label + '.');
  }, true);

  return {
    controls(){
      const w = $('div', 'midi-ctl');
      const c = btn('btn', 'Connect MIDI', connect); c.id = 'midi-connect';
      const l = btn('btn', 'Learn', () => { learning = !learning; l.setAttribute('aria-pressed', learning); if (!learning && pendingKnob){ pendingKnob.el.classList.remove('learn'); pendingKnob = null; } say(learning ? 'Learn: click a knob, then move a controller. Click Learn again when done.' : ''); });
      l.id = 'midi-learn'; l.setAttribute('aria-pressed', false);
      const k = btn('btn', 'Send clock', () => { cfg().clock = !cfg().clock; k.setAttribute('aria-pressed', cfg().clock); api.save(); }); k.id = 'midi-clock'; k.setAttribute('aria-pressed', !!cfg().clock);
      const forget = btn('btn', 'Clear mappings', () => { cfg().cc = {}; api.save(); say('Mappings cleared.'); });
      statusEl = $('span', 'lab', '');
      w.append($('span', 'lab', 'MIDI'), c, l, k, forget, statusEl);
      return w;
    },
    play(){ if (cfg().clock) for (const o of outs()) o.send([0xFA]); },
    stop(){ if (cfg().clock) for (const o of outs()) o.send([0xFC]); },
    // six clock ticks per sixteenth step, spread over the step
    step(s){ if (s < 0 || !cfg().clock || !access) return; const dt = 15000/api.S.bpm/6, now = performance.now();
      for (const o of outs()) for (let i=0; i<6; i++) o.send([0xF8], now + i*dt); }
  };
}
