// Resonant low- or high-pass on the bus. Fully open (cut = 1) bypasses it.
export default { type:'filter', create(D, P){
  const fl = D.SVF(), fr = D.SVF(); let on = false, hp = false;
  return {
    sync(){ const cut = P('cut', 1); hp = P('hp', 0) > 0.5; on = cut < 0.995;
      if (on){ const fc = 60*Math.pow(2, (hp ? 1 - cut : cut)*8.2), q = 0.6 + Math.pow(P('res', .3), 2)*12; fl.set(fc, q); fr.set(fc, q); } },
    process(s){ if (!on) return; fl.run(s.l); fr.run(s.r); s.l = hp ? fl.hp : fl.lp; s.r = hp ? fr.hp : fr.lp; }
  };
}};
