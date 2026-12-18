// File encoders: 16-bit WAV, uncompressed ZIP, Standard MIDI File.
export function wav({ L, R, sr }){
  const n = L.length, buf = new ArrayBuffer(44 + n*4), v = new DataView(buf);
  const w = (o, s) => { for (let i=0; i<s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n*4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr*4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n*4, true);
  for (let i=0, o=44; i<n; i++, o+=4){ v.setInt16(o, Math.max(-1, Math.min(1, L[i]))*32767, true); v.setInt16(o + 2, Math.max(-1, Math.min(1, R[i]))*32767, true); }
  return new Uint8Array(buf);
}

const CRC = (() => { const t = new Uint32Array(256); for (let n=0; n<256; n++){ let c = n; for (let k=0; k<8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = d => { let c = 0xFFFFFFFF; for (let i=0; i<d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
// files: [{ name, data:Uint8Array }]
export function zip(files){
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files){
    const name = enc.encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + f.data.length;
  }
  const size = central.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return concat([...parts, ...central, new Uint8Array(e.buffer)]);
}
export function concat(arrs){ const n = arrs.reduce((a, x) => a + x.length, 0), out = new Uint8Array(n); let o = 0; for (const a of arrs){ out.set(a, o); o += a.length; } return out; }

// tracks: [{ name, channel, notes:[[startTick, lenTicks, note, vel]] }]; ppq = ticks per quarter
export function midiFile(tracks, bpm, ppq = 96){
  const vlq = n => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
  const str = s => [...new TextEncoder().encode(s)];
  const chunk = (id, data) => [...str(id), (data.length >>> 24) & 255, (data.length >>> 16) & 255, (data.length >>> 8) & 255, data.length & 255, ...data];
  const us = Math.round(60000000/bpm);
  const tempo = [0, 0xFF, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xFF, 0x58, 4, 4, 2, 24, 8, 0, 0xFF, 0x2F, 0];
  const out = [chunk('MThd', [0, 1, (tracks.length + 1) >> 8, (tracks.length + 1) & 255, ppq >> 8, ppq & 255]), chunk('MTrk', tempo)];
  for (const t of tracks){
    const ev = [];
    for (const [s, l, n, v] of t.notes){ ev.push([s, 1, 0x90 | t.channel, n, v]); ev.push([s + Math.max(1, l), 0, 0x80 | t.channel, n, 0]); }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const name = str(t.name), data = [0, 0xFF, 0x03, ...vlq(name.length), ...name]; let last = 0;
    for (const [tick, , st, n, v] of ev){ data.push(...vlq(tick - last), st, n, v); last = tick; }
    data.push(0, 0xFF, 0x2F, 0);
    out.push(chunk('MTrk', data));
  }
  return new Uint8Array(out.flat());
}
