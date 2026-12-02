// Antriebsstrang: 7-Gang-Doppelkupplung wie beim M4 GTS (S55, Begrenzer 7600 U/min).
// Liefert Drehzahl, Gang und den Antriebsfaktor (Drehmomentkurve × Übersetzung) an die Physik.
// Drift-Logik nach realer Technik: im Drift wird nicht hochgeschaltet (kostet Leistung), höchstens runter,
// um den Drift zu halten. Manuell: Q/E. Kupplungskick: Kupplung treten, hochdrehen, loslassen = Heck bricht aus.
export const M4_GEARBOX = { ratios: [4.806, 2.593, 1.701, 1.277, 1.0, 0.844, 0.671], final: 3.462, reverse: 4.2, wheelR: 0.345 };
const TAU = Math.PI * 2;

// Drehmomentverlauf S55 (Biturbo): unten schwach, breites Plateau, oben leicht abfallend
function torqueCurve(rpm) {
  if (rpm < 1500) return 0.55;
  if (rpm < 2400) return 0.55 + 0.45 * (rpm - 1500) / 900;
  if (rpm < 5600) return 1;
  return 1 - 0.15 * Math.min(1, (rpm - 5600) / 2000);
}

export class Drivetrain {
  constructor(box = M4_GEARBOX) { this.box = box; this.idle = 850; this.red = 7600; this.manual = false; this.reset(); }
  // Werte aus Teilen und Setup übernehmen
  configure(ts, setup) {
    const base = M4_GEARBOX.ratios, r3 = base[2], sp = ts.unlocks.has('gearbox') ? setup.spread : 1;
    this.box = { ...M4_GEARBOX, ratios: base.map(r => r3 * Math.pow(r / r3, sp)), final: ts.unlocks.has('gearbox') ? setup.final : M4_GEARBOX.final };
    this.red = ts.unlocks.has('ecuFree') ? setup.limiter : ts.redline; this.cutLen = ts.unlocks.has('ecuFree') ? setup.limCut : 0.06;
    this.shiftTime = ts.shift; this.kickMult = ts.kick; this.revRate = ts.rev;
  }
  reset() { this.gear = 1; this.rpm = this.idle; this.shiftT = 0; this.events = []; this.rev = false; this.limT = 0; this.cut = 0; this.kickT = 0; this.clutchWas = false; this.factor = 1; this.overrideT = 0; }
  rpmAt(v, g) { const r = g < 0 ? this.box.reverse : this.box.ratios[g - 1]; return Math.abs(v) / this.box.wheelR * r * this.box.final * 60 / TAU; }
  // manuelles Schalten (von außen aufgerufen)
  shift(d) {
    if (this.rev) return; const n = this.box.ratios.length, g = Math.max(1, Math.min(n, this.gear + d));
    if (g !== this.gear) { this.gear = g; this.shiftT = Math.min(0.15, this.shiftTime || 0.15); this.events.push(d > 0 ? 'up' : 'down'); }

  }
  update(dt, car, K) {
    const c = car.s, n = this.box.ratios.length;
    this.rev = c.u < -0.4 || (car.speed < 0.6 && K.brake > 0.3 && !K.gas);
    const gas = this.rev ? K.brake : K.gas; this.throttle = gas;
    // Radgeschwindigkeit hinten: beim Durchdrehen/Driften schneller als das Auto
    let wv = Math.max(0, c.u);
    if (c.spin || c.wSlip > 0.4) wv = wv + (c.wSlip || 0) * 1.1 + (c.spin ? 2 : 0); else if (c.drift) wv *= 1 + 0.08 + 0.25 * gas;
    if (this.rev) { this.gear = -1; wv = Math.abs(c.u); }
    else if (this.gear < 1) this.gear = 1;
    this.shiftT = Math.max(0, this.shiftT - dt);
    const atLimit = this.rpmAt(wv, this.gear) > this.red - 220;
    this.limT = atLimit && gas > 0.3 ? this.limT + dt : 0;
    // Automatik
    this.overrideT = Math.max(0, this.overrideT - dt);
    if (!this.manual && this.overrideT <= 0 && !this.rev && this.shiftT <= 0) {
      // nur bei echtem Driftwinkel Gang halten; Radschlupf auf der Geraden schaltet normal hoch
      const drifting = c.drift && Math.abs(Math.atan2(c.v, Math.max(c.u, 0.1))) > 0.2;
      if (drifting) {
        // im Drift: Gang halten; nur hoch, wenn man lange im Begrenzer hängt; runter, wenn die Drehzahl wegbricht
        if (this.gear < n && this.limT > 0.6) { this.gear++; this.shiftT = (this.shiftTime || 0.18) + 0.07; this.events.push('up'); this.limT = 0; }
        else if (this.gear > 1 && this.rpmAt(wv, this.gear) < 3000 && this.rpmAt(wv, this.gear - 1) < this.red - 800) { this.gear--; this.shiftT = 0.25; this.events.push('down'); }
      } else {
        if (this.gear < n && atLimit && gas > 0.3) { this.gear++; this.shiftT = this.shiftTime || 0.18; this.events.push('up'); }
        else if (this.gear > 1 && this.rpmAt(wv, this.gear) < (gas > 0.3 ? 3800 : 2600) && this.rpmAt(wv, this.gear - 1) < this.red - 1200) { this.gear--; this.shiftT = 0.22; this.events.push('down'); }
      }
    }
    let target = Math.max(this.idle, this.rpmAt(wv, this.rev ? -1 : this.gear));
    if (car.speed < 7 && gas > 0.05) target = Math.max(target, 1800 + 3400 * gas * (1 - car.speed / 7)); // Anfahren, Kupplung schleift
    if (!gas && car.speed < 1) target = this.idle;
    const freeRev = K.clutch || (K.hb && car.speed > 2);
    if (freeRev) target = this.idle + gas * (this.red - this.idle) * 0.98; // Kupplung getreten: Motor dreht frei
    // Kupplungskick: beim Loslassen mit hoher Drehzahl kurzer Drehmomentstoß
    if (this.clutchWas && !K.clutch && this.rpm > 4500 && !this.rev) { this.kickT = 0.35; c.kick = Math.max(c.kick, 0.35); this.events.push('kick'); }
    this.clutchWas = !!K.clutch;
    this.kickT = Math.max(0, this.kickT - dt);
    const up = target > this.rpm, rate = (up ? (gas ? 9500 : 6000) : (gas ? 6000 : 3800)) * (this.revRate || 1); // leichtes Schwungrad = dreht schneller
    this.rpm += Math.max(-rate * dt, Math.min(rate * dt, target - this.rpm));
    // Begrenzer: Zündung kurz unterbrechen
    this.cut = Math.max(0, this.cut - dt);
    if (this.rpm >= this.red) { this.rpm = this.red - 260; this.cut = this.cutLen || 0.06; if (gas) this.events.push('limit'); }
    // Antriebsfaktor für die Physik: Drehmoment × Übersetzung (3. Gang = 1)
    const ratio = this.rev ? this.box.reverse : this.box.ratios[this.gear - 1];
    let f = torqueCurve(this.rpm) * Math.sqrt(ratio / this.box.ratios[2]);
    if (freeRev || this.cut > 0 || this.shiftT > 0.1) f = 0;
    if (this.kickT > 0) f *= 1.8 * (this.kickMult || 1);
    if (this.rpm > 7600) f *= 1 - (this.rpm - 7600) / 3000; // über Serien-Drehzahl fällt das Drehmoment ab
    this.factor = f;
    return this.rpm;
  }
  get label() { return this.rev ? 'R' : (this.manual || this.overrideT > 0 ? 'M' : '') + this.gear; }
}
