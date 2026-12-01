// Fahrphysik: Einspurmodell mit Heckantrieb, Drift-Assistent und Mauerkollision
export const DEF = { grip: 1, pow: 1.1, steer: 50, rear: 1, assist: 1 };
const A = 1.2, B = 1.4, L = A + B, g = 9.81, MU = 1.05, KB = 5, KR = 1.5;
const tire = al => -Math.sin(1.4 * Math.atan(10 * al));
export const WHEELBASE = { A, B };

export class Car {
  constructor() {
    this.P = { ...DEF };
    this.m = 1250; this.I = 2300; this.carPow = 1; this.carGrip = 1; this.top = 62; this.steerAdd = 0; this.rearF = 1;
  }
  setStats(st) { this.m = 1250 * st.mass; this.I = 2300 * st.mass; this.carPow = st.pow; this.carGrip = st.grip; this.top = st.top || 62; this.steerAdd = st.steerAdd || 0; this.rearF = st.rear || 1; }
  reset(track) {
    const a = track.T[0], b = track.T[3];
    this.s = { x: a[0], y: a[1], h: Math.atan2(b[1] - a[1], b[0] - a[0]), u: 0, v: 0, r: 0, st: 0, slide: 0, on: true, ax: 0, ay: 0,
      spin: false, wall: 0, sIn: 0, drift: false, bT: 0, bPrev: 0, kick: 0, noGas: 0, dSpd: 0, ti: 0 };
  }
  get speed() { return Math.hypot(this.s.u, this.s.v); }

  step(dt, K, track) {
    const c = this.s, P = this.P, m = this.m, I = this.I;
    const gas = K.gas > 0.05, brake = K.brake > 0.05;
    const spd = Math.hypot(c.u, c.v), raw = Math.max(-1, Math.min(1, K.steer));
    // Lenkung weich einblenden (analog vom Controller fast direkt)
    const rate = K.analog ? 14 : (raw && Math.sign(raw) === Math.sign(c.sIn || raw) ? 4 : 9);
    c.sIn += Math.sign(raw - c.sIn) * Math.min(Math.abs(raw - c.sIn), dt * rate);
    const steerIn = c.sIn, beta = c.u > 1 ? Math.atan2(c.v, c.u) : 0;
    // Drift auslösen: Handbremse oder Bremsen + Lenken
    if (K.hb && spd > 6) c.kick = 0.7;
    else if (brake && Math.abs(c.sIn) > 0.5 && spd > 12) c.kick = Math.max(c.kick, 0.5);
    c.kick = Math.max(0, c.kick - dt);
    c.noGas = gas ? 0 : c.noGas + dt;
    if (!c.drift && c.kick > 0 && Math.abs(beta) > 0.12 && spd > 8 && c.u > 0) { c.drift = true; c.dSpd = spd; }
    if (c.drift && (Math.abs(beta) < 0.07 || spd < 5 || c.u <= 0 || c.noGas > 0.7)) c.drift = false;
    const grip = !c.drift && c.kick <= 0;
    const lock = (P.steer + this.steerAdd) * Math.PI / 180, maxSt = lock / (1 + spd / (c.drift ? 60 : 22));
    const align = c.u > 2 ? Math.max(-lock, Math.min(lock, Math.atan2(c.v + A * c.r, c.u))) : 0;
    const intoTurn = -Math.sign(steerIn) === Math.sign(beta);
    const tgt = c.drift && P.assist > 0 ? align + (intoTurn ? steerIn * maxSt * 0.35 : 0) : steerIn * maxSt + align * P.assist * (1 - Math.abs(steerIn) * 0.5);
    c.st += (Math.max(-lock, Math.min(lock, tgt)) - c.st) * Math.min(1, dt * 8);
    const st = c.st, cs = Math.cos(st), sn = Math.sin(st);
    const nr = track.nearest(c.x, c.y, c.ti); c.ti = nr.i; c.on = nr.d < track.TW / 2 + 1.3; c.off = nr.d;
    const mu = (c.on ? MU : 0.55) * P.grip * this.carGrip, Nf = m * g * B / L, Nr = m * g * A / L;
    const us = Math.max(Math.abs(c.u), 3), dir = c.u < -0.5 ? -1 : 1;
    const af = Math.atan2(c.v + A * c.r, us) - st * dir, ar = Math.atan2(c.v - B * c.r, us);
    let FxR = 0, FxF = 0;
    if (gas) FxR = K.gas * P.pow * this.carPow * 9000 * Math.max(0.2, 1 - Math.max(0, c.u) / this.top);
    if (brake) {
      if (spd > 1.5 && c.u > -0.5) { const sg = Math.sign(c.u) || 1; FxF = -sg * mu * Nf * 0.75 * K.brake; FxR += -sg * mu * Nr * 0.55 * K.brake; }
      else FxR = c.u > -14 ? -6500 * K.brake : 0; // Rückwärtsgang, max ~50 km/h
    }
    let muR = mu * P.rear * this.rearF;
    if (K.hb) { FxR = -Math.sign(c.u) * muR * Nr * 0.5; muR *= 0.7; }
    else if (c.kick > 0 && !c.drift) muR *= 0.78;
    if (grip) muR *= 1.08;
    const maxR = muR * Nr;
    if (grip) FxR = Math.max(-maxR * 0.8, Math.min(maxR * 0.8, FxR)); // Traktionskontrolle
    c.spin = gas && Math.abs(FxR) > maxR;
    FxR = Math.max(-maxR, Math.min(maxR, FxR));
    const q = FxR / maxR, latR = grip ? maxR : maxR * Math.sqrt(Math.max(0.3, 1 - q * q * 0.7));
    const Fyf = tire(af) * mu * Nf, Fyr = tire(ar) * latR;
    const kd = c.on ? 14 : 160;
    const ax = (FxR + FxF * cs - Fyf * sn - 0.42 * c.u * Math.abs(c.u) - kd * c.u) / m + c.v * c.r;
    const ay = (Fyr + Fyf * cs + FxF * sn - kd * c.v) / m - c.u * c.r;
    let ra = (A * (Fyf * cs + FxF * sn) - B * Fyr) / I;
    if (c.u > 2) {
      const be = Math.atan2(c.v, c.u), dbe = (be - c.bPrev) / dt; c.bPrev = be;
      if (c.drift && P.assist > 0) {
        // Zielwinkel: in die Kurve lenken = mehr Winkel, dagegen = raus
        const side = Math.sign(be), into = -Math.sign(steerIn) === side ? Math.abs(steerIn) : 0, out = -Math.sign(steerIn) === -side ? Math.abs(steerIn) : 0;
        let mag = gas && !K.hb ? 0.5 + 0.25 * into - 0.48 * out : 0; if (K.hb) mag = Math.max(mag, 0.6); if (brake) mag = 0.05;
        c.bT += (side * mag - c.bT) * Math.min(1, dt * 3);
        ra = ra * (1 - 0.75 * P.assist) + P.assist * (9 * (be - c.bT) + 2.5 * dbe);
        if (gas && !K.hb && spd < c.dSpd) c.u += P.assist * 2.5 * P.pow * this.carPow * dt; // Handbremse: Hinterräder blockiert, kein Vortrieb
      } else { ra += P.assist * (KB * be - KR * c.r * Math.min(1, Math.abs(be) * 3)); c.bT = be; }
    } else c.bPrev = 0;
    c.u += ax * dt; c.v += ay * dt; c.r += ra * dt;
    c.ax += ((ax - c.v * c.r) - c.ax) * 0.05; c.ay += ((ay + c.u * c.r) - c.ay) * 0.05;
    if (spd < 1.2 && !gas && !brake) { c.u *= 0.9; c.v *= 0.9; c.r *= 0.85; }
    let ch = Math.cos(c.h), sh = Math.sin(c.h);
    let vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch;
    c.x += vx * dt; c.y += vy * dt; c.h += c.r * dt;
    // Reifenmauer
    c.wall = 0;
    const W = track.WALL - 1.1;
    if (nr.d > W) {
      const nx = (c.x - nr.px) / (nr.d || 1), ny = (c.y - nr.py) / (nr.d || 1);
      c.x = nr.px + nx * W; c.y = nr.py + ny * W;
      const vn = vx * nx + vy * ny;
      if (vn > 0) { vx -= 1.5 * vn * nx; vy -= 1.5 * vn * ny; vx *= 0.85; vy *= 0.85; c.r *= 0.6; c.wall = vn > 3 ? vn : 0; }
      ch = Math.cos(c.h); sh = Math.sin(c.h); c.u = vx * ch + vy * sh; c.v = -vx * sh + vy * ch;
    }
    c.slide = ((Math.abs(ar) > 0.14 || c.spin || K.hb) && spd > 4) ? Math.min(1, Math.abs(ar) * 3 + (c.spin ? 0.5 : 0)) : 0;
  }
}

// Punktewertung + Rundenzeit
export class Score {
  constructor() { this.best = 0; this.reset(); }
  reset() { this.pts = 0; this.combo = 0; this.dTime = 0; this.idle = 0; this.flash = ''; this.flashT = 0; this.lapT = 0; this.lap = 0; this.nextCp = 1; this.lastLap = 0; this.events = []; }
  get mult() { return Math.min(5, 1 + this.dTime / 3); }
  update(dt, car, track) {
    const c = car.s, spd = car.speed, beta = Math.abs(Math.atan2(c.v, Math.max(c.u, 0.01)));
    const drifting = c.on && spd > 7 && beta > 0.17 && c.u > 0;
    this.lapT += dt;
    if (this.combo > 0 && (!c.on || beta > 1.9 || c.wall)) {
      this.combo = 0; this.dTime = 0; this.flash = c.wall ? 'Mauer!' : c.on ? 'Dreher!' : 'Gras!'; this.flashT = 1.2; this.events.push('fail');
    }
    if (drifting) { this.dTime += dt; this.idle = 0; this.combo += beta * 57.3 * spd * dt * 0.12; }
    else if (this.combo > 0) {
      this.idle += dt;
      if (this.idle > 1.1) {
        const gain = Math.round(this.combo * this.mult);
        this.pts += gain; this.lastGain = gain; this.flash = '+' + gain.toLocaleString('de-DE'); this.flashT = 1.2; this.combo = 0; this.dTime = 0;
        this.events.push('bank');
        if (this.pts > this.best) this.best = this.pts;
      }
    }
    this.flashT -= dt;
    // Kontrollpunkte: 8 Abschnitte der Strecke in Reihenfolge
    const cp = Math.floor(c.ti / track.N * 8);
    if (cp === this.nextCp) {
      if (cp === 0) { this.lastLap = this.lapT; this.lap++; this.lapT = 0; this.events.push('lap'); }
      this.nextCp = (cp + 1) % 8;
    }
  }
}
