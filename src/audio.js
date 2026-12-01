// Synthetischer Sound: Motor, Reifenquietschen, Aufprall, Jingles. Keine Audiodateien nötig.
export class Sound {
  constructor() { this.ctx = null; this.vol = 0.6; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(ctx.destination);
    // Motor: zwei Oszillatoren durch Tiefpass
    this.eGain = ctx.createGain(); this.eGain.gain.value = 0;
    this.eFilt = ctx.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 900; this.eFilt.Q.value = 4;
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = 'square';
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    this.o1.connect(this.eFilt); this.o2.connect(g2); g2.connect(this.eFilt);
    this.eFilt.connect(this.eGain); this.eGain.connect(this.master);
    this.o1.start(); this.o2.start();
    // Rauschen für Reifen
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
    this.sFilt = ctx.createBiquadFilter(); this.sFilt.type = 'bandpass'; this.sFilt.frequency.value = 1700; this.sFilt.Q.value = 3;
    this.sGain = ctx.createGain(); this.sGain.gain.value = 0;
    n.connect(this.sFilt); this.sFilt.connect(this.sGain); this.sGain.connect(this.master); n.start();
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  // rpm 0..1, throttle 0..1, slide 0..1
  update(rpm, throttle, slide, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = 38 + rpm * 150;
    this.o1.frequency.setTargetAtTime(f, t, 0.03);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    this.eFilt.frequency.setTargetAtTime(500 + throttle * 1400 + rpm * 900, t, 0.05);
    this.eGain.gain.setTargetAtTime(active ? 0.07 + throttle * 0.08 : 0, t, 0.08);
    this.sGain.gain.setTargetAtTime(active ? slide * 0.22 : 0, t, 0.05);
    this.sFilt.frequency.setTargetAtTime(1400 + slide * 700, t, 0.05);
  }
  hit(strength) {
    if (!this.ctx) return;
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    const g = ctx.createGain(), t = ctx.currentTime, v = Math.min(1, strength / 12) * 0.9;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.4);
  }
  blip(kind) {
    if (!this.ctx) return;
    const notes = { bank: [660, 880], lap: [523, 659, 784, 1047], fail: [220, 165], ui: [880] }[kind] || [440];
    const t0 = this.ctx.currentTime;
    notes.forEach((fr, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = kind === 'fail' ? 'sawtooth' : 'triangle';
      o.frequency.value = fr; const t = t0 + i * 0.08;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.2);
    });
  }
}
