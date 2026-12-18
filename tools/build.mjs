// Builds each rack into one self-contained HTML file: dist/<rack>.html
//   node tools/build.mjs            build every rack in src/racks
//   node tools/build.mjs body       build one
//   node tools/build.mjs --watch    rebuild on change
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2), watch = args.includes('--watch');
const racks = args.filter(a => !a.startsWith('--'));
const names = racks.length ? racks : fs.readdirSync(path.join(root, 'src/racks')).filter(n => fs.existsSync(path.join(root, 'src/racks', n, 'main.js')));

async function buildOne(name){
  const dir = path.join(root, 'src/racks', name);
  const worklet = await esbuild.build({ entryPoints:[path.join(root, 'src/engine/worklet.js')], bundle:true, write:false, format:'iife', minify:true, target:'es2020' });
  const app = await esbuild.build({ entryPoints:[path.join(dir, 'main.js')], bundle:true, write:false, format:'iife', minify:true, target:'es2020',
    define:{ __WORKLET__:JSON.stringify(worklet.outputFiles[0].text) } });
  const html = fs.readFileSync(path.join(dir, 'head.html'), 'utf8')
    + '<style>\n' + fs.readFileSync(path.join(dir, 'style.css'), 'utf8') + fs.readFileSync(path.join(root, 'src/ui/base.css'), 'utf8') + '</style>\n</head>\n<body>\n<div class="rack" id="rack"></div>\n'
    + '<script>\n' + app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>\n</body>\n</html>\n';
  fs.mkdirSync(path.join(root, 'dist'), { recursive:true });
  const out = path.join(root, 'dist', name + '.html');
  fs.writeFileSync(out, html);
  console.log(path.relative(root, out), (html.length/1024).toFixed(1) + ' KB');
}
async function all(){ for (const n of names){ try { await buildOne(n); } catch (e) { console.error(n, e.message); if (!watch) process.exitCode = 1; } } }
await all();
if (watch){
  let t = 0;
  fs.watch(path.join(root, 'src'), { recursive:true }, () => { clearTimeout(t); t = setTimeout(all, 120); });
  console.log('watching src/ …');
}
