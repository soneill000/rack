// Keeps audio clips (recorded takes, loaded files, voice tapes) in the browser's IndexedDB, per project,
// and packs them into project files as base64 16-bit PCM. If IndexedDB is unavailable, clips live only in memory.
const DB = 'rack-audio', ST = 'clips';
let dbp = null;
function db(){
  if (!dbp) dbp = new Promise(res => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
  return dbp;
}
const tx = async (mode, fn) => { const d = await db(); if (!d) return null; return new Promise(res => { try { const t = d.transaction(ST, mode), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => res(null); } catch (e) { res(null); } }); };
export const putClip = (uid, id, clip) => tx('readwrite', s => s.put({ name:clip.name, data:clip.data, sr:clip.sr, generated:!!clip.generated }, uid + '/' + id));
export const delClip = (uid, id) => tx('readwrite', s => s.delete(uid + '/' + id));
export async function allClips(uid){
  const d = await db(); if (!d) return [];
  return new Promise(res => { const out = []; try { const r = d.transaction(ST).objectStore(ST).openCursor(IDBKeyRange.bound(uid + '/', uid + '/\uffff'));
    r.onsuccess = () => { const c = r.result; if (!c) return res(out); out.push([String(c.key).slice(uid.length + 1), c.value]); c.continue(); }; r.onerror = () => res(out); } catch (e) { res(out); } });
}
// Float32 <-> base64 16-bit PCM (half the size of float, plenty for clips)
export function packClip(data){
  const n = data.length, b = new Uint8Array(n*2), v = new DataView(b.buffer);
  for (let i=0; i<n; i++) v.setInt16(i*2, Math.max(-1, Math.min(1, data[i]))*32767, true);
  let s = ''; for (let i=0; i<b.length; i+=0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unpackClip(b64){
  const s = atob(b64), n = s.length >> 1, out = new Float32Array(n);
  for (let i=0; i<n; i++){ let x = s.charCodeAt(2*i) | (s.charCodeAt(2*i + 1) << 8); if (x & 0x8000) x -= 0x10000; out[i] = x/32767; }
  return out;
}
