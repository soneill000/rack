// Audio track: plays a loaded or recorded clip. Pattern { s:[16] 0 nothing | 1 start | 2 stop }.
// A start only restarts a clip that is still playing when Retrigger is on, so a take that is
// several bars long plays through and loops when it ends.
export default { type:'audio-clip', create(D, P, io){
  const { sr } = D;
  let buf = null, pos = 0, on = false, rate = 1, fade = 0, fdir = 0, from = 0, aud = 0;
  const start = () => { if (!buf) return; pos = from; on = true; fade = 0; fdir = 1; };
  const stopSoft = () => { if (on) fdir = -1; };
  return {
    sync(){ rate = Math.pow(2, (P('pitch', .5) - .5)*24/12); from = buf ? Math.min(buf.length - 1, P('start', 0)*buf.length) : 0; },
    step(q, st){ const x = q.s[st]; if (x === 1 && (!on || fdir < 0 || P('retrig', 0))) start(); else if (x === 2) stopSoft(); },
    tick(){
      if (!on) return 0;
      if (aud > 0 && --aud <= 0 && !io.playing()) stopSoft();
      fade += fdir/(0.004*sr); if (fade >= 1){ fade = 1; fdir = 0; } if (fade <= 0 && fdir < 0){ on = false; return 0; }
      const i = pos | 0; if (i >= buf.length - 1){ on = false; return 0; }
      const y = buf[i] + (buf[i + 1] - buf[i])*(pos - i); pos += rate;
      return y*fade*P('gain', .8)*1.25;
    },
    msg(m){ if (m.t === 'buf'){ buf = m.data; on = false; } else if (m.t === 'audition'){ start(); aud = sr*4; } else if (m.t === 'halt') stopSoft(); },
    stop(){ stopSoft(); }, clear(){ stopSoft(); }
  };
}};
