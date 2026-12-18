export const SYLN = ['HA','HEY','HO','GO','DA','JA','OI','KA'];
export default {
  type:'bark-voice', label:'Bark voice', kind:'track', name:'Voice', short:'Voc',
  defaults: () => ({ src:0, pitch:.45, len:.22, form:.5, rasp:.35, mega:.55, drive:.45, crush:0 }),
  emptyPattern: () => ({ v:new Array(16).fill(0) }),
  shiftKeys:['v']
};
