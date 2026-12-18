// Saving a file: inside a Claude artifact through the page's downloads capability, elsewhere with a plain link.
let cap;
function capability(){
  if (cap === undefined) cap = (window.claude && window.claude.use) ? Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 4000))]).catch(() => null) : Promise.resolve(null);
  return cap;
}
capability();
export async function saveFile(filename, bytes, type = 'application/octet-stream'){
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type });
  const d = await capability();
  if (d){ try { await d.save({ filename, data:blob }); return true; } catch (e) { if (e && /declin|cancel|abort/i.test(String(e.message || e))) return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
