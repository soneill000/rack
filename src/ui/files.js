// The file panel: save and open projects, export the mix, stems and MIDI.
import { $, btn } from './controls.js';
import { renderOffline } from '../core/render.js';
import { wav, zip, midiFile } from '../core/encode.js';
import { timeline } from '../core/conductor.js';
import { MODULES } from '../modules/meta.js';
import { saveFile } from './download.js';
import { packClip, unpackClip } from './audiostore.js';

export function filePanel(api){
  const el = $('section', 'panel mod mfile'), h = $('div', 'head'), pl = $('div', 'plate');
  pl.append($('span', 'no', '▤'), $('h2', '', 'File'), $('i', '', 'projects · export'));
  const status = $('span', 'lab file-status', '');
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); };
  const base = () => (api.S.title || api.rack.id).replace(/[^\w-]+/g, '_').toLowerCase() + '-' + stamp();
  const what = () => ({ pattern:'4 bars of the current patterns', song:'one pass of the song chain', arrange:'the playlist' + (api.S.arr && api.S.arr.loop ? ' loop' : '') })[api.S.mode];
  let busy = false;
  const run = async (label, fn) => { if (busy) return; busy = true; status.textContent = label + '…'; try { await fn(); } catch (e) { status.textContent = 'That did not work: ' + (e.message || e); console.warn(e); } busy = false; };
  const render = (solo, label) => renderOffline(api.S, { tapes:api.tapes, solo, onProgress: f => { status.textContent = label + ' ' + Math.round(f*100) + '%'; } });

  const saveP = btn('btn', 'Save project', () => run('Saving', async () => {
    const audio = {}; for (const [id, c] of api.tapes) if (api.S.tracks.some(t => t.id === id)) audio[id] = { name:c.name, pcm16:packClip(c.data) };
    await saveFile(base() + '.rack.json', JSON.stringify({ ...api.S, audio }), 'application/json');
    status.textContent = 'Project saved' + (Object.keys(audio).length ? ' with ' + Object.keys(audio).length + ' audio clip' + (Object.keys(audio).length > 1 ? 's' : '') : '') + '.'; }));
  const openL = $('label', 'btn fileb'), inp = $('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.id = 'open-project'; openL.append('Open project', inp);
  inp.addEventListener('change', () => run('Opening', async () => {
    const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
    const raw = JSON.parse(await f.text()), audio = raw.audio || {}; delete raw.audio;
    const p = api.migrate(raw); if (!p) throw new Error('not a rack project');
    const clips = Object.entries(audio).map(([id, a]) => [id, { name:a.name, data:unpackClip(a.pcm16) }]);
    await api.setProject(p, clips); status.textContent = 'Opened ' + f.name + '.'; }));
  const wavB = btn('btn', 'Export WAV', () => run('Rendering', async () => {
    const r = await render(null, 'Rendering'); await saveFile(base() + '.wav', wav(r), 'audio/wav'); status.textContent = 'Exported ' + what() + ' as WAV.'; }));
  const stemB = btn('btn', 'Export stems', () => run('Rendering stems', async () => {
    const files = [];
    for (const t of api.S.tracks){ const r = await render(t.id, 'Stem ' + (files.length + 1) + '/' + api.S.tracks.length); files.push({ name:String(files.length + 1).padStart(2, '0') + '-' + t.name.replace(/[^\w-]+/g, '_') + '.wav', data:wav(r) }); }
    await saveFile(base() + '-stems.zip', zip(files), 'application/zip'); status.textContent = 'Exported ' + files.length + ' stems (each track with its effects send) of ' + what() + '.'; }));
  const midiB = btn('btn', 'Export MIDI', () => run('Writing MIDI', async () => {
    const p = api.S, bars = timeline(p), ppq = 96, step = ppq/4;
    let ch = 0; const nextCh = () => { if (ch === 9) ch++; return ch++ % 16; };
    const tracks = p.tracks.map(t => { const m = MODULES[t.type]; const channel = m.drums ? 9 : nextCh(); const notes = [];
      bars.forEach((of, b) => { const q = of(t); if (!q || !m.toMidi) return; for (const [s, l, n, v] of m.toMidi(q, t.params)) notes.push([Math.round((b*16 + s)*step), Math.round(l*step), n, v]); });
      return { name:t.name, channel, notes }; });
    await saveFile(base() + '.mid', midiFile(tracks, p.bpm, ppq), 'audio/midi'); status.textContent = 'Exported ' + what() + ' as MIDI (' + tracks.length + ' tracks).'; }));
  [saveP, wavB, stemB, midiB].forEach((b, i) => { b.id = ['save-project', 'export-wav', 'export-stems', 'export-midi'][i]; });
  h.append(pl, saveP, openL, wavB, stemB, midiB);
  el.append(h, api.midi.controls(), status);
  return el;
}
