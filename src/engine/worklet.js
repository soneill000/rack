import { makeHost } from './host.js';
import { registry } from './registry.js';
class RackProcessor extends AudioWorkletProcessor {
  constructor(){ super(); this.h = makeHost(sampleRate, m => this.port.postMessage(m), registry); this.port.onmessage = e => this.h.handle(e.data); }
  process(i, o){ const c = o[0]; this.h.render(c[0], c[1], c[0].length); return true; }
}
registerProcessor('rack', RackProcessor);
