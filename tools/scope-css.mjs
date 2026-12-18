// Scopes a rack's stylesheet to :root[data-rack="<id>"] so several racks can share one page.
// (id null = the generic :root[data-rack], for shared styles that should sit at the same specificity.)
const splitTop = (s, ch) => { const out = []; let d = 0, q = null, cur = ''; for (const c of s){ if (q){ if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ch && !d && !q){ out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
function scopeSel(sel, id){
  const R = id ? `:root[data-rack="${id}"]` : ':root[data-rack]';
  return splitTop(sel, ',').map(x => {
    const t = x.trim(); if (!t) return t;
    if (t.startsWith(':root')) return R + t.slice(5);
    if (/^html\b/.test(t)) return R + t.slice(4);
    if (/^body\b/.test(t)) return R + ' body' + t.slice(4);
    return R + ' ' + t;
  }).join(',');
}
export function scopeCss(css, id){
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '', i = 0;
  while (i < css.length){
    const open = css.indexOf('{', i); if (open < 0){ out += css.slice(i); break; }
    const head = css.slice(i, open).trim();
    // find the matching close brace
    let d = 1, j = open + 1; for (; j < css.length && d; j++){ if (css[j] === '{') d++; else if (css[j] === '}') d--; }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith('@media') || head.startsWith('@supports')) out += head + '{' + scopeCss(body, id) + '}\n';
    else if (head.startsWith('@')) out += head + '{' + body + '}\n';
    else out += scopeSel(head, id) + '{' + body + '}\n';
    i = j;
  }
  return out;
}
