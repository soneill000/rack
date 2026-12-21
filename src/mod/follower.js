// Envelope follower: the loudness of a track, 0..1 (scaled by Gain). Ducks, wobbles and pumps from any track.
export default { type:'follower', create(D, P, io){
  return { reset(){}, value(){ const id = P('track', ''); return id ? Math.min(1, io.level(id)*P('gain', .5)*8) : 0; } };
}};
