// The Dungeon Rack: dungeon synth, comfy synth, Keller and 8-bit.
import { normalize } from '../../core/project.js';
import { baseState, starter, STARTERS } from './legacy.js';
import { fromLegacy } from './convert.js';

// scenes drawn under the title, one per skin (the original art, unchanged)
function scene(){
  const W = 1200, H = 110; let s = '';
  let sd = 7; const r = () => { sd = (sd*16807) % 2147483647; return sd/2147483647; };
  // Dungeon: mountains, a torchlit castle, moon
  let castle = `<circle cx="1010" cy="30" r="16" fill="#e8dcbd" opacity=".55"/><polygon points="0,110 0,72 120,40 230,70 330,34 470,74 560,52 700,80 820,44 960,72 1080,46 1200,70 1200,110" fill="#2a2a22"/>`;
  castle += `<g fill="#0a0a08"><rect x="300" y="44" width="26" height="66"/><polygon points="296,44 313,18 330,44"/><rect x="520" y="70" width="380" height="40"/>`;
  for (let x=520; x<900; x+=14) castle += `<rect x="${x}" y="62" width="8" height="9"/>`;
  castle += `<rect x="640" y="26" width="96" height="84"/>`; for (let x=640; x<736; x+=14) castle += `<rect x="${x}" y="18" width="8" height="9"/>`;
  castle += `<rect x="598" y="14" width="34" height="96"/><polygon points="592,14 615,-14 638,14"/><rect x="746" y="34" width="30" height="76"/><polygon points="741,34 761,8 781,34"/><rect x="868" y="50" width="26" height="60"/><polygon points="864,50 881,28 898,50"/>`;
  castle += `<path d="M0 110 L0 98 Q200 86 420 100 T820 98 T1200 96 L1200 110Z"/></g>`;
  castle += `<g fill="#f0a64a"><rect x="610" y="34" width="5" height="9"/><rect x="684" y="46" width="6" height="10"/><rect x="756" y="52" width="5" height="8"/><rect x="310" y="60" width="4" height="7"/><rect x="879" y="64" width="4" height="7" opacity=".7"/></g>`;
  castle += `<path d="M676 110 v-22 a12 12 0 0 1 24 0 v22z" fill="#1d1408"/>`;
  // Kvlt: full moon, fog and a pine forest
  let forest = `<circle cx="930" cy="40" r="30" fill="#f4f4f4"/><circle cx="938" cy="34" r="30" fill="#060606" opacity=".08"/><rect x="0" y="40" width="${W}" height="70" fill="url(#fog)"/>`;
  sd = 11; forest += `<g fill="#000">`;
  for (let x=-10; x<W+20; x += 12 + r()*18){ const h = 40 + r()*62, w = 14 + r()*12, y = H - h; let pts = [];
    const tiers = 5; for (let t=0; t<tiers; t++){ const ty = y + h*t/tiers, tw = w*(0.35 + 0.65*(t+1)/tiers); pts.push(`${x - tw},${ty + h/tiers + 4} ${x},${ty} ${x + tw},${ty + h/tiers + 4}`); }
    forest += pts.map(pp => `<polygon points="${pp}"/>`).join('') + `<rect x="${x-1.5}" y="${H-10}" width="3" height="10"/>`; }
  forest += `</g>`;
  // Keller: a cellar arch, moss and fly agaric toadstools by candlelight
  let cellar = `<path d="M40 110 V60 a60 60 0 0 1 120 0 V110Z" fill="#120a06"/><path d="M40 110 V60 a60 60 0 0 1 120 0 V110" fill="none" stroke="#5a3424" stroke-width="10" stroke-dasharray="14 3"/>`;
  cellar += `<path d="M0 110 V94 Q140 80 300 92 T640 88 T980 92 T1200 86 V110Z" fill="#2e4a1f"/><path d="M0 110 V100 Q200 92 420 100 T860 98 T1200 96 V110Z" fill="#1d3214"/>`;
  sd = 5; const shroom = (x, sz) => { const cw = 20*sz, ch = 13*sz, sh = 22*sz, y = 100 - sh*0.2;
    let g = `<rect x="${x - 3.5*sz}" y="${y - sh}" width="${7*sz}" height="${sh}" rx="${3*sz}" fill="#f2e6cc"/><path d="M${x - cw} ${y - sh + 2} a${cw} ${ch} 0 0 1 ${2*cw} 0 z" fill="#d6392b"/>`;
    for (let k=0; k<5; k++) g += `<circle cx="${x - cw*0.7 + r()*cw*1.4}" cy="${y - sh - r()*ch*0.7}" r="${(1.2 + r()*1.6)*sz}" fill="#fff"/>`;
    return g; };
  [[260,1],[300,.65],[520,1.4],[575,.8],[810,1.1],[850,.6],[1060,1.3],[1110,.75],[700,.55]].forEach(([x,z]) => cellar += shroom(x, z));
  cellar += `<rect x="960" y="70" width="10" height="26" fill="#efe2c2"/><path d="M965 70 q-6 -9 0 -18 q6 9 0 18z" fill="#f6b552"/><circle cx="965" cy="62" r="20" fill="#f6b552" opacity=".12"/>`;
  // Quest: an 8-bit castle, trees and stars
  let quest = `<g shape-rendering="crispEdges">`;
  sd = 3; for (let i=0; i<40; i++) quest += `<rect x="${Math.floor(r()*W)}" y="${Math.floor(r()*60)}" width="3" height="3" fill="#fff" opacity="${0.4 + r()*0.6}"/>`;
  quest += `<rect x="0" y="92" width="${W}" height="18" fill="#2f9e2f"/><rect x="0" y="92" width="${W}" height="4" fill="#7bdc5a"/>`;
  for (let x=0; x<W; x+=16) quest += `<rect x="${x+4}" y="100" width="4" height="4" fill="#1d6e1d"/>`;
  quest += `<g fill="#9aa0b4"><rect x="560" y="44" width="120" height="48"/><rect x="540" y="28" width="28" height="64"/><rect x="672" y="28" width="28" height="64"/><rect x="600" y="16" width="40" height="76"/></g>`;
  for (const [x,y,w] of [[540,20,28],[672,20,28],[600,8,40],[560,36,120]]) for (let k=0; k<w; k+=8) quest += `<rect x="${x+k}" y="${y}" width="5" height="8" fill="#9aa0b4"/>`;
  quest += `<rect x="610" y="64" width="20" height="28" fill="#1b1b2e"/><rect x="548" y="40" width="8" height="10" fill="#ffd23a"/><rect x="684" y="40" width="8" height="10" fill="#ffd23a"/><rect x="614" y="30" width="12" height="12" fill="#ffd23a"/>`;
  for (const x of [160,220,900,980,1060]){ quest += `<rect x="${x+12}" y="72" width="8" height="20" fill="#7a4a1c"/><rect x="${x}" y="48" width="32" height="28" fill="#1f8a2e"/><rect x="${x+6}" y="40" width="20" height="10" fill="#1f8a2e"/><rect x="${x+4}" y="52" width="6" height="6" fill="#56c449"/>`; }
  quest += `<g transform="translate(380 70)"><rect x="4" y="0" width="12" height="6" fill="#d83a2a"/><rect x="2" y="6" width="16" height="8" fill="#f2c79a"/><rect x="0" y="14" width="20" height="10" fill="#2a4fd8"/><rect x="2" y="24" width="6" height="0" fill="#000"/><rect x="20" y="10" width="4" height="14" fill="#cfd3dc"/></g>`;
  quest += `</g>`;
  // Crypt: a pixel graveyard under a purple moon — skeletons and demons in grey and white
  const PAL = { W:'#ecebf2', L:'#c7c3d3', G:'#8f8a9e', D:'#55506a', P:'#b65cff', K:'#000' };
  const spr = (map, x, y, s) => map.map((row, j) => [...row].map((c, i) => c === '.' ? '' : `<rect x="${x + i*s}" y="${y + j*s}" width="${s}" height="${s}" fill="${PAL[c]}"/>`).join('')).join('');
  const SKEL = ['...WWWW...','..WWWWWW..','..WPWWPW..','..WWWWWW..','...WDWD...','....WW....','.WWWWWWWW.','W..WGGW..W','W..GWWG..W','...WGGW...','....WW....','...WWWW...','...W..W...','...W..W...','...L..L...','..WW..WW..'];
  const SKEL2 = ['...WWWW...','..WWWWWW..','..WPWWPW..','..WWWWWW..','...WDWD...','W...WW...W','WWWWWWWWWW','...WGGW...','...GWWG...','...WGGW...','....WW....','...WWWW...','..W....W..','..W....W..','.L......L.','WW......WW'];
  const DEMON = ['W..........W','WW........WW','.WG.GGGG.GW.','..GGGGGGGG..','..GPGGGGPG..','..GGGWWGGG..','...GWGGWG...','D..GGGGGG..D','DD.GLGGLG.DD','DDDGGGGGGDDD','DD.GGGGGG.DD','D...GGGG...D','....G..G....','...GG..GG...'];
  const BAT = ['G.......G','GG.GGG.GG','.GGPGPGG.','..G.G.G..'];
  const STONE = ['.LLLLLL.','LLLLLLLL','LLDDDDLL','LLLLLLLL','LLDDDDLL','LLLLLLLL','LLLLLLLL'];
  let graveyard = `<g shape-rendering="crispEdges">`;
  sd = 9; for (let i=0; i<46; i++) graveyard += `<rect x="${Math.floor(r()*W)}" y="${Math.floor(r()*64)}" width="3" height="3" fill="${r() > .5 ? '#cfa8ff' : '#7a44d6'}" opacity="${0.4 + r()*0.6}"/>`;
  for (let j=-6; j<=6; j++){ const w = Math.round(Math.sqrt(36 - j*j))*4; graveyard += `<rect x="${990 - w}" y="${30 + j*4}" width="${w*2}" height="4" fill="#b65cff"/>`; }
  graveyard += `<rect x="984" y="26" width="6" height="6" fill="#8a3fe0"/><rect x="996" y="36" width="9" height="6" fill="#8a3fe0"/><rect x="978" y="40" width="3" height="3" fill="#8a3fe0"/>`;
  graveyard += `<rect x="0" y="92" width="${W}" height="18" fill="#1f0b38"/><rect x="0" y="92" width="${W}" height="3" fill="#6a34c4"/>`;
  for (let x=0; x<W; x+=18) graveyard += `<rect x="${x+6}" y="100" width="3" height="3" fill="#3a1670"/>`;
  for (const x of [130,340,600,930,1150]) graveyard += spr(STONE, x, 64, 4);
  graveyard += spr(SKEL, 240, 28, 4) + spr(SKEL2, 710, 28, 4) + spr(SKEL, 1030, 28, 4);
  graveyard += spr(DEMON, 440, 36, 4) + spr(DEMON, 820, 36, 4);
  graveyard += spr(BAT, 170, 12, 3) + spr(BAT, 560, 6, 3) + spr(BAT, 650, 26, 3) + spr(BAT, 1110, 10, 3);
  graveyard += `</g>`;
  s = `<svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".28"/></linearGradient></defs>
    <g class="s-dungeon">${castle}</g><g class="s-kvlt">${forest}</g><g class="s-keller">${cellar}</g><g class="s-quest">${quest}</g><g class="s-crypt">${graveyard}</g></svg>`;
  return s;
}
// the ink-bleed filter the Kvlt skin runs its titles through
const BLEED = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="bleed" x="-5%" y="-10%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.55" numOctaves="2" seed="7" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="5"/></filter></svg>`;

export default {
  id:'dungeon', title:'Dungeon Rack', tagline:'for keeps, cellars and the forgotten cartridges',
  storageKey:'rack.dungeon.v3', legacyStorageKey:'dungeonrack.v1',
  tempo:[40, 200], defaultSkin:'dungeon',
  skins:[['dungeon','Dungeon'], ['kvlt','Kvlt'], ['keller','Keller'], ['quest','Quest (8-bit)'], ['crypt8','Crypt (8-bit)']],
  panels:{
    keys:  { sub:'the cheap keyboard on the bedroom desk', short:'Keys', oct:4, aria:'Keys' },
    pad:   { sub:'held chords · choir, strings, organ', short:'Pad', aria:'Pad' },
    chip:  { sub:'one console channel · pulse or triangle', short:'Chip', oct:5, aria:'Chip' },
    bass:  { sub:'drone, synth bass, pedal, triangle, sub', short:'Bass', oct:2, aria:'Bass' },
    drums: { sub:'war drums, cellar machine, noise channel', short:'Drum', aria:'Drums' },
    atmos: { sub:'caves, forests, storms · and your own tape', short:'Atm', aria:'Atmosphere' }
  },
  numbers:['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'],
  song:{ no:'❦', name:'The Chronicle', sub:'patterns set in order, verse by verse', cls:'' },
  fxPanel:{ no:'❦', name:'The Vault', sub:'cathedral, echo, chorus, and the cassette it was dubbed to', cls:'' },
  rail:{ cls:'', art:BLEED + scene() },
  starters:STARTERS,
  make(name){ return normalize(fromLegacy(name ? starter(name) : baseState()), this); },
  migrate(raw){
    if (!raw) return null;
    if (raw.v === 3 && raw.rack === 'dungeon' && Array.isArray(raw.tracks)) return normalize(raw, this);
    if (raw.v === 1 && raw.dev && raw.dev.length === 6 && raw.chain && raw.params && ('at.tex' in raw.params || 'dr.timp' in raw.params || 'ch.wave' in raw.params)) return normalize(fromLegacy(raw), this);
    return null;
  },
  hint:'Press <kbd>Space</kbd> to play or stop. The <b>Keys</b> play the melody on a cheap keyboard voice: flute, choir, harpsichord, organ, brass or a Keller-style saw lead. The <b>Pad</b> holds chords: choose a root and quality, click where the chord changes, and mark × where it should let go. The <b>Chip</b> is a single console channel with stepped volume and fast arpeggios. The <b>Bass</b> drones, pumps or plays a triangle line. The <b>Drums</b> switch between war drums, a cellar dance machine, an 8-bit noise channel and a home keyboard rhythm. The <b>Atmosphere</b> brings the cave, the forest or the storm, and plays slices of a tape you load. Everything sinks into the <b>Vault</b> and onto a worn cassette.'
};
