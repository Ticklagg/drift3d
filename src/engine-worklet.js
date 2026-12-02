// Motorsound-Synthese im Audio-Thread (AudioWorklet).
// Physikalisch inspiriert (vgl. Baldan et al. 2015, "Physically informed car engine sound synthesis"):
//  - 6 Zylinder, Viertakt, Zündfolge 1-5-3-6-2-4 (BMW S55): pro Zündung ein Druckimpuls ins Abgas
//  - Abgaskrümmer und Endrohr als Wellenleiter (Verzögerung mit negativer Reflexion am offenen Ende)
//  - Schalldämpfer als Tiefpass, Ansauggeräusch als gefiltertes Rauschen
//  - Turbo: Pfeifen + Rauschen abhängig vom Ladedruck, Abblasen beim Gaswegnehmen
//  - Schiebebetrieb: Nachverbrennungen (Knallen/Knistern), Zündunterbrechung beim Schalten und am Begrenzer

class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; }
  set(type, f, q, sr) {
    const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
    let b0, b1, b2; const a0 = 1 + al;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; } // Bandpass
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cs / a0; this.a2 = (1 - al) / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
class Wave { // Wellenleiter: Rohr mit Reflexion und Dämpfung
  constructor(n) { this.b = new Float32Array(n); this.i = 0; this.n = n; this.lp = 0; }
  run(x, len, refl, damp) {
    const r = (this.i - len + this.n) % this.n, back = this.b[r];
    this.lp += (back - this.lp) * damp;
    const y = x + refl * this.lp; this.b[this.i] = y; this.i = (this.i + 1) % this.n; return y;
  }
}

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 850, minValue: 0, maxValue: 12000, automationRate: 'k-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
    ];
  }
  constructor() {
    super();
    const sr = this.sr = sampleRate;
    this.rpm = 850; this.thr = 0; this.gain = 0; this.phase = 0; this.lastIdx = 0;
    this.cylVar = [1, 0.94, 1.06, 0.97, 1.03, 0.95]; // kleine Unterschiede pro Zylinder = Charakter
    this.pulses = [];
    this.header = new Wave(4096); this.tail = new Wave(4096); this.tail2 = new Wave(4096);
    this.muff = new Biquad(); this.muff2 = new Biquad(); this.boom = new Biquad();
    this.intake = new Biquad(); this.mech = new Biquad(); this.spool = new Biquad(); this.bovF = new Biquad(); this.popF = new Biquad();
    this.intake.set('bp', 320, 0.8, sr); this.mech.set('bp', 3200, 1.0, sr); this.spool.set('hp', 3500, 0.7, sr);
    this.bovF.set('bp', 2200, 1.4, sr); this.popF.set('lp', 900, 0.8, sr);
    this.env = 0; this.boost = 0; this.bov = 0; this.bovPh = 0; this.whPh = 0;
    this.cut = 0; this.lift = 0; this.pop = 0; this.popN = 0; this.dcx = 0; this.dcy = 0; this.k = 0;
    this.port.onmessage = e => {
      const m = e.data;
      if (m === 'shift') { this.cut = Math.round(0.075 * sr); this.pop = Math.max(this.pop, 0.8); }
      else if (m === 'limit') this.cut = Math.round(0.035 * sr);
    };
  }
  noise() { return Math.random() * 2 - 1; }
  fire(idx) {
    const thr = this.thr, rpm = this.rpm;
    if (this.cut > 0) return;
    // im Schiebebetrieb gelegentlich Nachverbrennung
    const overrun = thr < 0.08 && rpm > 2600;
    let amp = (0.32 + 0.68 * thr) * this.cylVar[idx] * (0.94 + Math.random() * 0.12);
    if (overrun) { amp *= 0.55; if (this.lift > 0 && Math.random() < 0.09 + 0.12 * this.lift) { this.pop = 0.6 + Math.random() * 0.6; this.port.postMessage('pop'); } }
    this.pulses.push({ t: 0, a: amp, n: 0.06 + 0.1 * thr }); // wenig Rauschanteil: satt statt kratzig
    if (this.pulses.length > 8) this.pulses.shift();
  }
  process(inputs, outputs, P) {
    const out = outputs[0][0], sr = this.sr, N = out.length;
    const rpmT = P.rpm[0], thrT = P.throttle[0], onT = P.on[0];
    // Filter alle 128 Samples an die Drehzahl anpassen
    // Turbos und Schalldämpfer schlucken die Höhen: tiefer, voller Klang (Reihensechser, kein Kreischen)
    this.muff.set('lp', 420 + this.rpm * 0.09 + this.thr * 260, 0.8, sr);
    this.muff2.set('lp', 1300 + this.thr * 500, 0.6, sr);
    this.boom.set('bp', 55 + this.rpm / 120 * 0.9, 1.6, sr);
    const tau = Math.max(0.0006, 5.2 / Math.max(this.rpm, 500)) * sr; // Impulsdauer skaliert mit der Drehzahl
    const lenH = Math.round(0.0046 * sr), lenT = Math.round(0.0128 * sr), lenT2 = Math.round(0.0141 * sr);
    // Ladedruck: baut sich mit Drehzahl und Gas auf, fällt beim Gaswegnehmen schnell
    const bT = thrT * Math.min(1, Math.max(0, (this.rpm - 1700) / 2600));
    const prevThr = this.thr;
    for (let i = 0; i < N; i++) {
      this.rpm += (rpmT - this.rpm) * 0.0025;
      this.thr += (thrT - this.thr) * 0.002;
      this.gain += (onT - this.gain) * 0.0005;
      this.boost += (bT - this.boost) * (bT > this.boost ? 0.00004 : 0.0004);
      if (this.cut > 0) this.cut--;
      // Kurbelwelle: ein Arbeitsspiel = 2 Umdrehungen, 6 Zündungen pro Spiel
      this.phase += this.rpm / 120 / sr; if (this.phase >= 1) this.phase -= 1;
      const idx = Math.floor(this.phase * 6);
      if (idx !== this.lastIdx) { this.lastIdx = idx; this.fire([0, 4, 2, 5, 1, 3][idx]); }
      // Impulse
      let x = 0;
      for (let k = this.pulses.length - 1; k >= 0; k--) {
        const p = this.pulses[k], u = p.t / tau;
        x += p.a * (u * Math.exp(1 - u) + p.n * this.noise() * Math.exp(-u * 0.7));
        p.t++; if (u > 9) this.pulses.splice(k, 1);
      }
      this.env += (Math.abs(x) - this.env) * 0.01;
      // Abgasanlage: Krümmer -> zwei Endrohre (Doppelrohr, leicht unterschiedlich lang)
      const h = this.header.run(x, lenH, -0.42, 0.55);
      const t1 = this.tail.run(h, lenT, -0.5, 0.35), t2 = this.tail2.run(h, lenT2, -0.48, 0.32);
      let ex = this.muff2.run(this.muff.run((t1 + t2) * 0.5));
      ex += this.boom.run(ex) * 1.6; // Bass-Wummern der Abgasanlage
      // Ansaugen und Mechanik
      const n = this.noise();
      const ink = this.intake.run(n) * this.env * (0.15 + 0.9 * this.thr) * 0.9;
      const mech = this.mech.run(n) * (0.002 + this.rpm / 7600 * 0.006);
      // Turbo: Pfeifen + Rauschen
      this.whPh += (2600 + this.boost * 5200) / sr; if (this.whPh > 1) this.whPh -= 1;
      const turbo = (Math.sin(this.whPh * 6.2832) * 0.035 + this.spool.run(n) * 0.06) * this.boost * this.boost;
      // Abblasen beim Gaswegnehmen mit hohem Ladedruck
      let bovS = 0;
      if (this.bov > 0) { this.bovPh += 19 / sr; bovS = this.bovF.run(n) * this.bov * (0.55 + 0.45 * Math.sin(this.bovPh * 6.2832)) * 0.5; this.bov *= 0.99985; if (this.bov < 0.01) this.bov = 0; }
      // Knall bei Nachverbrennung
      let popS = 0;
      if (this.pop > 0) { popS = (this.popF.run(n) * 1.6 + n * 0.5) * this.pop; this.pop *= 0.9975; if (this.pop < 0.01) this.pop = 0; }
      let s = ex * 1.35 + ink * 0.7 + mech + turbo + bovS + popS * 0.9;
      s = Math.tanh(s * 1.15) * 0.5 * this.gain;
      // DC-Blocker
      const y = s - this.dcx + 0.995 * this.dcy; this.dcx = s; this.dcy = y;
      out[i] = y;
    }
    // Gas weg: Abblasen und Nachverbrennungs-Fenster öffnen
    if (prevThr - thrT > 0.4 || (thrT < 0.05 && prevThr > 0.3)) { if (this.boost > 0.35) this.bov = Math.min(1, this.boost * 1.2); this.lift = 1; }
    this.lift = Math.max(0, this.lift - N / sr / 2.2);
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    return true;
  }
}
registerProcessor('engine-s55', EngineProcessor);
