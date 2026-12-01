// Antriebsstrang: 7-Gang-Doppelkupplung wie beim M4 GTS (S55, Begrenzer 7600 U/min).
// Liefert Drehzahl und Gang für Sound und HUD. Die Fahrphysik selbst bleibt arcade-artig.
export const M4_GEARBOX = { ratios: [4.806, 2.593, 1.701, 1.277, 1.0, 0.844, 0.671], final: 3.462, reverse: 4.2, wheelR: 0.345 };
const TAU = Math.PI * 2;

export class Drivetrain {
  constructor(box = M4_GEARBOX) { this.box = box; this.idle = 850; this.red = 7600; this.reset(); }
  reset() { this.gear = 1; this.rpm = this.idle; this.shiftT = 0; this.events = []; this.rev = false; }
  rpmAt(v, g) { const r = g < 0 ? this.box.reverse : this.box.ratios[g - 1]; return Math.abs(v) / this.box.wheelR * r * this.box.final * 60 / TAU; }
  update(dt, car, K) {
    const c = car.s, n = this.box.ratios.length;
    this.rev = c.u < -0.4 || (car.speed < 0.6 && K.brake > 0.3 && !K.gas);
    // Im Rückwärtsgang ist die Bremstaste das Gaspedal
    const gas = this.rev ? K.brake : K.gas; this.throttle = gas;
    // Radgeschwindigkeit hinten: beim Durchdrehen/Driften schneller als das Auto
    let wv = Math.max(0, c.u);
    if (c.spin) wv = wv * 1.35 + 4; else if (c.drift) wv *= 1 + 0.08 + 0.25 * gas;
    if (this.rev) { this.gear = -1; wv = Math.abs(c.u); }
    else if (this.gear < 1) this.gear = 1;
    // automatisch schalten
    this.shiftT = Math.max(0, this.shiftT - dt);
    if (!this.rev && this.shiftT <= 0) {
      if (this.gear < n && this.rpmAt(wv, this.gear) > this.red - 220 && gas > 0.3) { this.gear++; this.shiftT = 0.18; this.events.push('up'); }
      else if (this.gear > 1 && this.rpmAt(wv, this.gear) < (gas > 0.3 ? 3800 : 2600) && this.rpmAt(wv, this.gear - 1) < this.red - 1200) { this.gear--; this.shiftT = 0.22; this.events.push('down'); }
    }
    let target = Math.max(this.idle, this.rpmAt(wv, this.rev ? -1 : this.gear));
    // Anfahren: Kupplung schleift
    if (car.speed < 7 && gas > 0.05) target = Math.max(target, 1800 + 3400 * gas * (1 - car.speed / 7));
    if (!gas && car.speed < 1) target = this.idle;
    if (K.hb && car.speed > 2) target = this.idle + gas * (this.red - this.idle) * 0.95; // Hinterräder blockiert, Motor dreht frei
    // Zwischengas beim Runterschalten: kurz hochdrehen
    const up = target > this.rpm;
    const rate = up ? (gas ? 9500 : 6000) : (gas ? 6000 : 3800);
    this.rpm += Math.max(-rate * dt, Math.min(rate * dt, target - this.rpm));
    // Begrenzer: Zündung unterbrechen, Drehzahl prallt ab
    if (this.rpm >= this.red) { this.rpm = this.red - 260; if (gas) this.events.push('limit'); }
    return this.rpm;
  }
  get label() { return this.rev ? 'R' : this.gear; }
}
