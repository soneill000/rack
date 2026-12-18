// Panel for the MS-style mono: preset picker, synth sections, patch bay, note grid with accents.
import { $, btn } from '../../ui/controls.js';
import { noteEditor } from '../../ui/editors.js';
import { PRESETS, SRCN, DSTN } from './data.js';
import { presetVals } from './meta.js';

const CABLE = ['#d0241b','#2563c9','#e2a400','#1f8a5b','#8b3fd1','#e06a1b','#6b6b6b','#0aa6b8'];
const sect = (title, ...kids) => { const b = $('div', 'sect'); b.append($('span', 'lab', title)); const r = $('div', 'grp'); r.append(...kids); b.append(r); return b; };

export default {
  type:'ms-mono',
  panel(ctx){
    const t = ctx.track, ext = t.ext, oct = ctx.view.oct ?? 3;
    const K = (k, l, h) => ctx.knob(k, l, h), PK = (k, l, o) => ctx.picker(k, l, o);
    const sendPatch = () => ctx.send({t:'patch', v:ext.patch.map(c => c.slice())});
    const audition = async midi => { await ctx.boot(); ctx.send({t:'note', midi}); };

    const sects = $('div', 'sects');
    sects.append(
      sect('VCO 1', PK('w1','Wave',[[0,'Saw'],[1,'Pulse'],[2,'Triangle'],[3,'Noise']]), K('pw','Width')),
      sect('VCO 2', PK('w2','Wave',[[0,'Saw'],[1,'Square'],[2,'Triangle'],[3,'Ring mod']]),
        PK('o2p','Interval',[[-24,'−2 oct'],[-12,'−1 oct'],[-7,'−5th'],[-5,'−4th'],[0,'Unison'],[3,'+min 3rd'],[5,'+4th'],[7,'+5th'],[12,'+1 oct'],[19,'+oct+5th'],[24,'+2 oct']]),
        K('det','Fine'), ctx.toggle('sync','Sync','btn')),
      sect('Mixer', K('l1','VCO 1'), K('l2','VCO 2'), K('sub','Sub'), K('nz','Noise')),
      sect('HP filter', K('hp','Cutoff'), K('hpq','Peak')),
      sect('LP filter', PK('ft','Model',[[0,'MS early'],[1,'MS late'],[2,'Ladder 24']]), K('cut','Cutoff',true), K('peak','Peak',true), K('env','EG 1 amt')),
      sect('EG 1 · filter', K('e1a','Attack'), K('e1d','Decay'), K('e1s','Sustain')),
      sect('EG 2 · amp', K('e2a','Attack'), K('e2d','Decay'), K('e2s','Sustain'), K('e2r','Release')),
      sect('MG · LFO', PK('lw','Wave',[[0,'Triangle'],[1,'Square'],[2,'Saw'],[3,'S & H']]), K('lr','Rate')),
      sect('Play', K('acc','Accent'), K('gate','Gate'), K('glide','Glide'), K('drive','Drive')));

    // patch bay: click an output, then an input
    const bay = $('div', 'bay'); bay.hidden = !ext.bay;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    let armed = null;
    const outs = $('div', 'jrow'), ins = $('div', 'jrow'), list = $('div', 'clist');
    outs.append($('span', 'lab', 'Outputs')); ins.append($('span', 'lab', 'Inputs'));
    const jack = (cls, n, fn) => { const b = btn('jack ' + cls, '', fn); b.append($('span', 'hole'), $('span', '', n)); b.setAttribute('aria-label', n + (cls === 'out' ? ' output' : ' input')); return b; };
    const jo = SRCN.map((n, i) => { const b = jack('out', n, () => click('o', i)); outs.append(b); return b; });
    const ji = DSTN.map((n, i) => { const b = jack('in', n, () => click('i', i)); ins.append(b); return b; });
    function click(kind, i){
      if (armed && armed.kind !== kind){ const s = kind === 'o' ? i : armed.i, d = kind === 'i' ? i : armed.i; armed = null; toggleCable(s, d); return; }
      armed = armed && armed.kind === kind && armed.i === i ? null : { kind, i }; drawBay();
    }
    function toggleCable(s, d){
      const k = ext.patch.findIndex(c => c[0] === s && c[1] === d);
      if (k >= 0) ext.patch.splice(k, 1); else if (ext.patch.length < 8) ext.patch.push([s, d, d === 0 ? 0.02 : 0.3]);
      sendPatch(); ctx.save(); drawBay();
    }
    function drawBay(){
      jo.forEach((b, i) => { b.setAttribute('aria-pressed', !!(armed && armed.kind === 'o' && armed.i === i)); b.classList.toggle('used', ext.patch.some(c => c[0] === i)); });
      ji.forEach((b, i) => { b.setAttribute('aria-pressed', !!(armed && armed.kind === 'i' && armed.i === i)); b.classList.toggle('used', ext.patch.some(c => c[1] === i)); });
      list.textContent = '';
      ext.patch.forEach((c, k) => {
        const row = $('div', 'cable'), sw = $('i'); sw.style.background = CABLE[k % CABLE.length];
        const r = $('input'); r.type = 'range'; r.min = -100; r.max = 100; r.step = 0.5; r.value = Math.round(c[2]*200)/2; r.setAttribute('aria-label', SRCN[c[0]] + ' to ' + DSTN[c[1]] + ' amount');
        const out = $('output', '', (c[2] >= 0 ? '+' : '') + Math.round(c[2]*100));
        r.addEventListener('input', () => { c[2] = +r.value/100; out.textContent = (c[2] >= 0 ? '+' : '') + Math.round(c[2]*100); sendPatch(); ctx.save(); });
        const x = btn('', '×', () => { ext.patch.splice(k, 1); sendPatch(); ctx.save(); drawBay(); }); x.setAttribute('aria-label', 'Remove cable');
        row.append(sw, $('span', '', SRCN[c[0]] + ' → ' + DSTN[c[1]]), r, out, x); list.append(row);
      });
      if (!ext.patch.length) list.append($('span', 'lab', 'Click an output, then an input, to patch a cable. Patch it again to pull it.'));
      drawCables();
    }
    function drawCables(){
      if (bay.hidden || !bay.isConnected) return;
      const R = bay.getBoundingClientRect(); svg.setAttribute('viewBox', '0 0 ' + R.width + ' ' + R.height);
      const ctr = b => { const h = b.querySelector('.hole').getBoundingClientRect(); return [h.left + h.width/2 - R.left, h.top + h.height/2 - R.top]; };
      svg.innerHTML = '';
      ext.patch.forEach((c, k) => {
        const [x1, y1] = ctr(jo[c[0]]), [x2, y2] = ctr(ji[c[1]]), sag = 28 + Math.abs(x2 - x1)*0.12, col = CABLE[k % CABLE.length];
        const pth = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pth.setAttribute('d', `M${x1} ${y1} C${x1} ${y1 + (y2 - y1)*0.6 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`);
        pth.setAttribute('fill', 'none'); pth.setAttribute('stroke', col); pth.setAttribute('stroke-width', '4.5'); pth.setAttribute('stroke-linecap', 'round'); pth.setAttribute('opacity', '.88');
        svg.append(pth);
        for (const [x, y] of [[x1, y1], [x2, y2]]){ const d = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); d.setAttribute('cx', x); d.setAttribute('cy', y); d.setAttribute('r', '6'); d.setAttribute('fill', col); svg.append(d); }
      });
    }
    bay.append(outs, ins, list, svg);
    if (window.ResizeObserver) new ResizeObserver(drawCables).observe(bay);

    // head: preset and patch-bay switch
    const pf = $('label', 'readout preset'), ps = $('select'); ps.id = 'preset-' + t.id;
    PRESETS.forEach((p, i) => { const o = $('option', '', p[0]); o.value = i; ps.append(o); }); ps.value = ext.pname;
    ps.addEventListener('change', async () => { const i = +ps.value; ctx.apply(presetVals(i)); ext.patch = PRESETS[i][2].map(c => c.slice()); ext.pname = i; sendPatch(); drawBay(); ctx.save();
      if (!ctx.playing()) await audition(12*(oct + 1) + 9); });
    pf.append(ps, $('span', '', 'Preset'));
    const bb = btn('btn', 'Patch bay', () => { ext.bay = !ext.bay; bb.setAttribute('aria-pressed', ext.bay); bay.hidden = !ext.bay; drawBay(); ctx.save(); });
    bb.id = 'bay-' + t.id; bb.setAttribute('aria-pressed', !!ext.bay);

    const ed = noteEditor(ctx, { acc:true, oct, audition });
    drawBay();
    return { headExtras:[pf, bb], main:[sects, bay, ...ed.els], draw:ed.draw, redrawBay:drawBay };
  }
};
