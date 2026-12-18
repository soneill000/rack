// Panel for an audio track: load a file or record one in time with the rack, then trigger it from the grid.
import { $, btn } from '../../ui/controls.js';
import { slotEditor } from '../../ui/editors.js';

export default {
  type:'audio-clip',
  panel(ctx){
    const t = ctx.track, app = ctx.app;
    const lab = $('span', 'lab', '');
    const show = () => { const tp = ctx.tape(); lab.textContent = tp ? tp.name + ' · ' + (tp.data.length/app.ctx().sampleRate).toFixed(1) + ' s' : 'No audio yet: load a file or record. (Audio is kept while the page is open; it is not saved inside the project yet.)'; };
    const knobs = $('div', 'knobs');
    knobs.append(ctx.knob('gain', 'Gain', true), ctx.knob('pitch', 'Pitch'), ctx.knob('start', 'Start'), ctx.toggle('retrig', 'Retrigger', 'btn'));
    const fl = $('label', 'btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = 'audio/*'; inp.id = 'audio-' + t.id; fl.append('Load audio', inp);
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      try { await ctx.loadTape(f); placeTake(); show(); } catch (e) { lab.textContent = 'That file could not be read as audio.'; } });

    // ----- recording -----
    let rec = null;
    const recB = btn('btn rec', 'Record', () => rec ? stopRec() : startRec()); recB.id = 'rec-' + t.id; recB.setAttribute('aria-pressed', false);
    async function startRec(){
      await ctx.boot(); const ac = app.ctx();
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } }); }
      catch (e) { lab.textContent = 'The microphone is blocked here. Recording works when the rack is opened as its own page; you can still load a file.'; return; }
      const src = ac.createMediaStreamSource(stream), proc = ac.createScriptProcessor(4096, 1, 1), mute = ac.createGain(); mute.gain.value = 0;
      const chunks = [];
      proc.onaudioprocess = e => { if (rec) chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      src.connect(proc); proc.connect(mute); mute.connect(ac.destination);
      const inLat = (stream.getAudioTracks()[0].getSettings().latency) || 0;
      rec = { stream, src, proc, mute, chunks, lat:(ac.baseLatency || 0) + (ac.outputLatency || 0) + inLat, bar:app.S.mode === 'arrange' ? (app.song.bar || 0) : 0 };
      if (!app.playing()) await app.togglePlay();
      recB.setAttribute('aria-pressed', true); recB.textContent = 'Stop recording'; lab.textContent = 'Recording… the take is trimmed to whole bars when you stop.';
    }
    async function stopRec(){
      const r = rec; rec = null; recB.setAttribute('aria-pressed', false); recB.textContent = 'Record';
      r.proc.disconnect(); r.src.disconnect(); r.mute.disconnect(); r.stream.getTracks().forEach(x => x.stop());
      if (app.playing()) await app.togglePlay();
      const sr = app.ctx().sampleRate, n = r.chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n); let o = 0; for (const c of r.chunks){ all.set(c, o); o += c.length; }
      // compensate the round trip, then trim to whole bars so the take loops in time
      const skip = Math.min(n, Math.round(r.lat*sr)), bar = sr*60/app.S.bpm*4, bars = Math.max(1, Math.round((n - skip)/bar));
      const take = new Float32Array(Math.round(bars*bar)); take.set(all.subarray(skip, skip + take.length));
      app.loadTapeData(t.id, take, 'Take ' + new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }));
      placeTake(r.bar, bars); show();
    }
    // pattern 1 starts the clip on the downbeat; in the playlist it is painted where the take began
    function placeTake(fromBar = 0, bars = 1){
      const q = t.pats[0]; q.s.fill(0); q.s[0] = 1; t.cur = 0; ctx.commit();
      const S = app.S;
      if (S.mode === 'arrange' && S.arr){ const row = S.arr.cells[t.id] = S.arr.cells[t.id] || []; row[fromBar] = 0; for (let k=1; k<bars; k++) row[fromBar + k] = -1;
        if (app.hooks.arrDraw) app.hooks.arrDraw(); }
      ctx.redraw();
    }
    const ed = slotEditor(ctx, { key:'s', names:['▶ Start', '■ Stop'], label:'Brush', row:'Trigger', extras:[fl, recB, lab],
      preview: async i => { await ctx.boot(); ctx.send(i === 0 ? { t:'audition' } : { t:'halt' }); } });
    show();
    return { main:[knobs, ...ed.els, $('span', 'lab', 'Start plays the clip from the Start point; a clip that is still playing carries on unless Retrigger is on, so a four-bar take loops every four bars.')], draw:ed.draw };
  }
};
