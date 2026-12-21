// Builds one self-contained HTML file per rack (dist/<rack>.html) and one with every rack (dist/studio.html).
//   node tools/build.mjs            build all
//   node tools/build.mjs body       build one rack page (plus the studio)
//   node tools/build.mjs --watch    rebuild on change
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scopeCss } from './scope-css.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), watch = args.includes('--watch');
const only = args.filter(a => !a.startsWith('--'));
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const RACKS = fs.readdirSync(path.join(root, 'src/racks')).filter(n => fs.existsSync(path.join(root, 'src/racks', n, 'rack.js'))).sort((a, b) => a === 'body' ? -1 : b === 'body' ? 1 : a.localeCompare(b));

async function bundle(entry, contents){
  const worklet = await esbuild.build({ entryPoints:[path.join(root, 'src/engine/worklet.js')], bundle:true, write:false, format:'iife', minify:true, target:'es2020' });
  const app = await esbuild.build({ stdin:{ contents, resolveDir:root, sourcefile:entry }, bundle:true, write:false, format:'iife', minify:true, target:'es2020',
    define:{ __WORKLET__:JSON.stringify(worklet.outputFiles[0].text) } });
  return app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
}
const links = name => (rd(`src/racks/${name}/head.html`).match(/<link[^>]+>/g) || []);
function page({ title, search, racks, script }){
  const css = racks.map(n => scopeCss(rd(`src/racks/${n}/style.css`), n)).join('\n') + scopeCss(rd('src/ui/base.css'), null);
  return `<!DOCTYPE html>\n<html lang="en" data-rack="${racks[0]}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${title}</title>\n`
    + `<meta name="claude:search" content="${search}">\n` + [...new Set(racks.flatMap(links))].join('\n') + '\n'
    + `<style>\n${css}</style>\n</head>\n<body>\n<div class="rack" id="rack"></div>\n<script>\n${script}</script>\n</body>\n</html>\n`;
}
const meta = name => { const h = rd(`src/racks/${name}/head.html`); return { title:(h.match(/<title>([^<]*)/) || [])[1] || name, search:(h.match(/name="claude:search" content="([^"]*)"/) || [])[1] || '' }; };
function write(name, html){ fs.mkdirSync(path.join(root, 'dist'), { recursive:true }); const out = path.join(root, 'dist', name + '.html'); fs.writeFileSync(out, html); console.log(path.relative(root, out), (html.length/1024).toFixed(1) + ' KB'); }

async function all(){
  try {
    for (const n of RACKS.filter(n => !only.length || only.includes(n))){
      const script = await bundle(n + '.js', `import { startApp } from './src/ui/app.js'; import r from './src/racks/${n}/rack.js'; startApp([r], __WORKLET__, { page:'${n}' });`);
      write(n, page({ ...meta(n), racks:[n], script }));
    }
    const imports = RACKS.map((n, i) => `import r${i} from './src/racks/${n}/rack.js';`).join('\n');
    const script = await bundle('studio.js', `import { startApp } from './src/ui/app.js';\n${imports}\nstartApp([${RACKS.map((n, i) => 'r' + i).join(', ')}], __WORKLET__, { page:'studio' });`);
    write('studio', page({ title:'Rack Studio', search:'A modular browser groovebox and DAW: pick a genre rack (EBM, witch house and more) or build your own from a shared library of synths, drum machines, samplers and effects; sequence patterns, a song chain or a playlist with automation; export WAV, stems and MIDI.', racks:RACKS, script }));
  } catch (e) { console.error(e.message); if (!watch) process.exitCode = 1; }
}
await all();
if (watch){ let t = 0; fs.watch(path.join(root, 'src'), { recursive:true }, () => { clearTimeout(t); t = setTimeout(all, 150); }); console.log('watching src/ …'); }
