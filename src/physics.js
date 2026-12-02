// Fahrphysik: Einspurmodell mit Heckantrieb, Drift-Assistent und Mauerkollision
export const DEF = { grip: 1, pow: 1.1, steer: 50, rear: 1, assist: 1 };
// Fahrwerks-Setup (in der Garage einstellbar)
export const SETUP_DEF = { springF: 1, springR: 1, damp: 1, height: 0, camberF: -2, camberR: -1.5, press: 2.1, diff: 0.5, brakeBal: 0.62, steer: 50, final: 3.462, spread: 1, limiter: 7600, limCut: 0.06 };
export const SETUP_INFO = [
  ['springF', 'Federhärte vorne', 0.5, 1.6, 0.05, v => Math.round(v * 100) + ' %', 'härter = mehr Untersteuern'],
  ['springR', 'Federhärte hinten', 0.5, 1.6, 0.05, v => Math.round(v * 100) + ' %', 'härter = Heck kommt leichter'],
  ['damp', 'Dämpfung', 0.5, 1.6, 0.05, v => Math.round(v * 100) + ' %', 'wie schnell sich das Gewicht verlagert'],
  ['height', 'Fahrhöhe', -4, 4, 0.5, v => (v > 0 ? '+' : '') + v + ' cm', 'tiefer = Schwerpunkt tiefer, mehr Grip'],
  ['camberF', 'Sturz vorne', -6, 0, 0.25, v => v.toFixed(2) + '°', 'bis ca. −3° mehr Kurvengrip'],
  ['camberR', 'Sturz hinten', -6, 0, 0.25, v => v.toFixed(2) + '°', 'weniger Sturz = Heck rutscht leichter'],
  ['press', 'Reifendruck', 1.6, 2.8, 0.05, v => v.toFixed(2) + ' bar', 'optimal ~2,1 bar, höher = direkter'],
  ['diff', 'Differenzialsperre', 0, 1, 0.05, v => Math.round(v * 100) + ' %', 'mehr Sperre = Driften leichter'],
  ['brakeBal', 'Bremsbalance vorne', 0.5, 0.75, 0.01, v => Math.round(v * 100) + ' %', 'weniger vorne = Heck dreht beim Bremsen ein'],
  ['steer', 'Lenkeinschlag', 35, 55, 1, v => v + '°', 'Grundeinschlag; das Lenkwinkel-Kit legt noch etwas drauf'],
  ['final', 'Achsübersetzung', 2.8, 4.4, 0.02, v => v.toFixed(2), 'kürzer (höher) = mehr Zug, weniger Endgeschwindigkeit'],
  ['spread', 'Gangspreizung', 0.8, 1.2, 0.01, v => Math.round(v * 100) + ' %', 'enger = Gänge näher zusammen, gut zum Driften'],
  ['limiter', 'Begrenzer-Drehzahl', 6800, 8400, 50, v => v + ' U/min', 'höher = länger ausdrehen, aber weniger Drehmoment oben'],
  ['limCut', 'Begrenzer-Härte', 0.03, 0.15, 0.01, v => Math.round(v * 1000) + ' ms', 'kurz = weicher Begrenzer, lang = hartes Abschalten mit Knallen']
];
const camberGrip = d => { const a = Math.abs(d); return 1 + 0.035 * Math.min(a, 3) - 0.03 * Math.max(0, a - 3); };
const A = 1.2, B = 1.4, L = A + B, g = 9.81, MU = 1.05, KB = 5, KR = 1.5;
const tire = (al, k = 10) => -Math.sin(1.4 * Math.atan(k * al));
export const WHEELBASE = { A, B };
const CORNERS = [[2.3, 0.92], [2.3, -0.92], [-2.3, 0.92], [-2.3, -0.92], [0, 0.95], [0, -0.95]]; // Karosserie-Ecken (+ Seitenmitte)

export class Car {
  constructor() {
    this.P = { ...DEF }; this.setup = { ...SETUP_DEF };
    this.drive = 1; // Antriebsfaktor aus dem Getriebe (Gang × Drehmoment)
    this.brakeF = 1; this.rollF = 1; // Bremsen- und Stabilisator-Teile
    this.m = 1250; this.I = 2300; this.carPow = 1; this.carGrip = 1; this.top = 62; this.steerAdd = 0; this.rearF = 1;
  }
  setStats(st) { this.m = 1250 * st.mass; this.I = 2300 * st.mass; this.carPow = st.pow; this.carGrip = st.grip; this.top = st.top || 62; this.steerAdd = st.steerAdd || 0; this.rearF = st.rear || 1; this.brakeF = st.brake || 1; this.rollF = st.roll || 1; }
  reset(track) {
    const a = track.T[0], b = track.T[3];
    this.s = { x: a[0], y: a[1], h: Math.atan2(b[1] - a[1], b[0] - a[0]), u: 0, v: 0, r: 0, st: 0, slide: 0, on: true, ax: 0, ay: 0,
      spin: false, wall: 0, sIn: 0, drift: false, bT: 0, bPrev: 0, kick: 0, noGas: 0, dSpd: 0, ti: 0, lt: 0, lat: 0, latS: 0, dirt: 0, surf: 'asphalt' };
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
    // Drift beginnt durch Handbremse/Bremsen ODER von selbst, wenn das Heck unter Gas ausbricht (Power-Oversteer)
    if (!c.drift && spd > 8 && c.u > 0 && Math.abs(beta) > 0.12 && (c.kick > 0 || (gas && (c.spin || Math.abs(beta) > 0.16)))) { c.drift = true; c.dSpd = spd; }
    // Drift endet nicht, solange man mit Gas und Lenkung zur anderen Seite pendelt (Drift-Wechsel)
    c.swing = Math.max(0, (c.swing || 0) - dt);
    if (c.drift && ((Math.abs(beta) < 0.07 && c.swing <= 0) || spd < 5 || c.u <= 0 || c.noGas > 0.7)) c.drift = false;
    const grip = !c.drift && c.kick <= 0;
    const S = this.setup, lock = (S.steer + this.steerAdd) * Math.PI / 180, maxSt = lock / (1 + spd / (c.drift ? 60 : 22));
    const align = c.u > 2 ? Math.max(-lock, Math.min(lock, Math.atan2(c.v + A * c.r, c.u))) : 0;
    const intoTurn = -Math.sign(steerIn) === Math.sign(beta);
    const bAbs = Math.abs(beta), alignK = 1 - Math.min(1, Math.max(0, (bAbs - 0.95) / 0.3)); // ab ~55° lenkt die Hilfe nicht mehr gegen
    const tgt = c.drift && P.assist > 0 ? align * alignK + (intoTurn ? steerIn * maxSt * 0.35 : steerIn * maxSt * (1 - alignK)) : steerIn * maxSt + align * P.assist * alignK * (1 - Math.abs(steerIn) * 0.5);
    c.st += (Math.max(-lock, Math.min(lock, tgt)) - c.st) * Math.min(1, dt * 8);
    const st = c.st, cs = Math.cos(st), sn = Math.sin(st);
    const nr = track.nearest(c.x, c.y, c.ti); c.ti = nr.i; c.on = nr.d < track.TW / 2 + 1.3; c.off = nr.d;
    // Untergrund: Asphalt, Curb, Wiese (wenig Grip, kaum Bremswirkung), Kiesbett (Reifen sinken ein, bremst stark)
    const hw = track.TW / 2, off = nr.d;
    const surf = off < hw ? 'asphalt' : off < hw + 1.5 ? 'curb' : off < hw + 3.2 ? 'grass' : 'gravel'; c.surf = surf;
    const SURF = { asphalt: [MU, 14], curb: [MU * 0.92, 16], grass: [0.5, 26], gravel: [0.6, 140] }[surf];
    // Dreckige Reifen: auf Wiese/Kies sammelt sich Dreck, auf Asphalt wird er über ~60 m abgefahren
    if (surf === 'grass' || surf === 'gravel') c.dirt = Math.min(1, c.dirt + dt * (surf === 'gravel' ? 2 : 1.2) * Math.min(1, spd / 5));
    else c.dirt = Math.max(0, c.dirt - dt * spd / 90); // nach ~90 m Asphalt wieder sauber
    const mu = SURF[0] * (1 - 0.42 * c.dirt) * P.grip * this.carGrip; // dreckige Reifen: deutlich weniger Grip
    // Gewichtsverlagerung: längs (Bremsen/Beschleunigen) und quer (Kurve), gedämpft
    const hCG = 0.52 + S.height * 0.012, damp = Math.min(1, dt * 4 * S.damp); // Last wandert gedämpft, nicht schlagartig
    c.lt += (Math.max(-0.3, Math.min(0.3, c.ax * hCG / L / g)) - c.lt) * damp;
    const Nf = m * g * (B / L - c.lt), Nr = m * g * (A / L + c.lt);
    c.lat += (m * Math.abs(c.ay) * hCG / 1.6 * this.rollF - c.lat) * damp; c.latS = Math.sign(c.ay);
    const shF = S.springF / (S.springF + S.springR);
    const lossF = 0.14 * Math.min(1, c.lat * shF / (Nf * 0.5)) ** 2, lossR = 0.14 * Math.min(1, c.lat * (1 - shF) / (Nr * 0.5)) ** 2; // Reifen-Lastempfindlichkeit, moderat
    const pr = 1 - 0.35 * (S.press - 2.1) ** 2, kTire = 10 * (0.85 + 0.15 * S.press / 2.1), lowF = 1 + Math.max(0, -S.height) * 0.006;
    const muF = mu * (1 - lossF) * camberGrip(S.camberF) * pr * lowF;
    const us = Math.max(Math.abs(c.u), 3), dir = c.u < -0.5 ? -1 : 1;
    const af = Math.atan2(c.v + A * c.r, us) - st * dir, ar = Math.atan2(c.v - B * c.r, us);
    let FxR = 0, FxF = 0;
    if (gas) FxR = K.gas * P.pow * this.carPow * 9000 * this.drive * Math.max(0.2, 1 - Math.max(0, c.u) / this.top);
    if (brake) {
      if (spd > 1.5 && c.u > -0.5) { const sg = Math.sign(c.u) || 1; FxF = -sg * muF * Nf * 0.75 * this.brakeF * (S.brakeBal / 0.62) * K.brake; FxR += -sg * mu * Nr * 0.55 * ((1 - S.brakeBal) / 0.38) * K.brake; }
      else FxR = c.u > -14 ? -6500 * K.brake : 0; // Rückwärtsgang, max ~50 km/h
    }
    let muR = mu * (1 - lossR) * camberGrip(S.camberR) * pr * lowF * P.rear * this.rearF;
    if (gas && !grip) muR *= 1 - 0.12 * (S.diff - 0.5); // Sperre: Heck bricht unter Last leichter aus
    if (K.hb) { FxR = -Math.sign(c.u) * muR * Nr * 0.5; muR *= 0.7; }
    else if (c.kick > 0 && !c.drift) muR *= 0.78;
    if (grip) muR *= 1.08;
    const maxR = muR * Nr;
    // keine Traktionskontrolle: zu viel Gas lässt die Hinterräder durchdrehen
    // Radschlupf: Überschuss an Antriebskraft beschleunigt die Hinterräder (Drehzahl schießt hoch),
    // ein durchdrehender Reifen überträgt nur Gleitreibung (weniger als Haftreibung)
    const over = gas && !K.hb ? Math.abs(FxR) / Math.max(1, maxR) : 0;
    const slipT = over > 1 ? Math.min(20, (over - 1) * 7 + 2.5) : 0;
    c.wSlip = (c.wSlip || 0) + (slipT - (c.wSlip || 0)) * Math.min(1, dt * (slipT > (c.wSlip || 0) ? 5 : 7));
    c.spin = gas && (over > 1 || c.wSlip > 1.2);
    const kin = c.wSlip > 0.4 ? 0.78 + 0.22 * Math.exp(-c.wSlip / 2.5) : 1;
    FxR = Math.max(-maxR * kin, Math.min(maxR * kin, FxR));
    // Reibungskreis: je mehr Antriebskraft die Hinterräder übertragen, desto weniger Seitenführung bleibt
    const q = FxR / maxR, latR = maxR * Math.sqrt(Math.max(0.2, 1 - q * q * (grip ? 0.85 : 0.7)));
    const Fyf = tire(af, kTire) * muF * Nf, Fyr = tire(ar, kTire) * latR;
    const kd = SURF[1];
    const ax = (FxR + FxF * cs - Fyf * sn - 0.42 * c.u * Math.abs(c.u) - kd * c.u) / m + c.v * c.r;
    const ay = (Fyr + Fyf * cs + FxF * sn - kd * c.v) / m - c.u * c.r;
    let ra = (A * (Fyf * cs + FxF * sn) - B * Fyr) / I;
    if (c.u > 2) {
      const be = Math.atan2(c.v, c.u), dbe = (be - c.bPrev) / dt; c.bPrev = be;
      if (c.drift && P.assist > 0) {
        // Zielwinkel: in die Kurve lenken = mehr Winkel, dagegen = raus
        const side = Math.sign(be), into = -Math.sign(steerIn) === side ? Math.abs(steerIn) : 0, out = -Math.sign(steerIn) === -side ? Math.abs(steerIn) : 0;
        // voll in die Kurve + Vollgas = sehr viel Winkel, bis über die Grenze
        let mag = gas && !K.hb ? 0.5 + 0.8 * into * K.gas - 0.48 * out : 0;
        // Kräftig gegenlenken mit Gas: Zielwinkel kippt zur anderen Seite, das Auto pendelt in die nächste Kurve
        if (gas && out > 0.55) { mag = -0.32 * out; c.swing = 0.6; }
        if (K.hb) mag = Math.max(mag, 0.6); if (brake) mag = 0.05;
        c.bT += (side * mag - c.bT) * Math.min(1, dt * 3);
        // Übertreibt man es (Winkel > ~60°), lässt die Hilfe los und das Auto dreht sich
        const fade = 1 - Math.min(1, Math.max(0, (Math.abs(be) - 0.95) / 0.3)), as = P.assist * fade;
        ra = ra * (1 - 0.75 * as) + as * (9 * (be - c.bT) + 2.5 * dbe);
        if (gas && !K.hb && spd < c.dSpd) c.u += P.assist * 2.5 * P.pow * this.carPow * dt; // Handbremse: Hinterräder blockiert, kein Vortrieb
      } else { const fade = (1 - Math.min(1, Math.max(0, (Math.abs(be) - 0.9) / 0.4))) * (1 - 0.6 * K.gas); ra += P.assist * fade * (KB * be - KR * c.r * Math.min(1, Math.abs(be) * 3)); c.bT = be; } // Stabilisierung lässt unter Vollgas nach
    } else c.bPrev = 0;
    c.u += ax * dt; c.v += ay * dt; c.r += ra * dt;
    c.ax += ((ax - c.v * c.r) - c.ax) * 0.05; c.ay += ((ay + c.u * c.r) - c.ay) * 0.05;
    if (spd < 1.2 && !gas && !brake) { c.u *= 0.9; c.v *= 0.9; c.r *= 0.85; }
    let ch = Math.cos(c.h), sh = Math.sin(c.h);
    let vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch;
    c.x += vx * dt; c.y += vy * dt; c.h += c.r * dt;
    // Wand-Kollision mit allen vier Ecken der Karosserie (4,7 m × 1,9 m), nicht nur dem Mittelpunkt
    c.wall = 0;
    const lim = track.WALL - 0.25;
    for (let pass = 0; pass < 2; pass++) {
      ch = Math.cos(c.h); sh = Math.sin(c.h);
      let pen = 0, nx = 0, ny = 0, lx = 0, ly = 0;
      for (const [ox, oz] of CORNERS) {
        const wx = c.x + ox * ch - oz * sh, wy = c.y + ox * sh + oz * ch, n = track.nearest(wx, wy, c.ti);
        if (n.d > lim && n.d - lim > pen) { pen = n.d - lim; nx = (wx - n.px) / (n.d || 1); ny = (wy - n.py) / (n.d || 1); lx = wx - c.x; ly = wy - c.y; }
      }
      if (pen <= 0) break;
      c.x -= nx * pen; c.y -= ny * pen;
      // Geschwindigkeit am Kontaktpunkt (inkl. Drehung) gegen die Wandnormale
      const pvx = vx - c.r * ly, pvy = vy + c.r * lx, vn = pvx * nx + pvy * ny;
      if (vn > 0) {
        const j = 1.4 * vn; // Stoß mit etwas Rückprall
        vx -= j * nx * 0.75; vy -= j * ny * 0.75;
        c.r -= (lx * ny - ly * nx) * j * 0.18; // außermittiger Einschlag dreht das Auto
        vx *= 0.9; vy *= 0.9; c.wall = Math.max(c.wall, vn > 3 ? vn : 0);
      }
      c.u = vx * ch + vy * sh; c.v = -vx * sh + vy * ch;
    }
    c.slide = ((Math.abs(ar) > 0.14 || c.spin || K.hb) && spd > 4) ? Math.min(1, Math.abs(ar) * 3 + (c.spin ? 0.5 : 0)) : 0;
  }
}

// Punktewertung + Rundenzeit
export class Score {
  constructor() { this.best = 0; this.reset(); }
  reset() { this.pts = 0; this.combo = 0; this.dTime = 0; this.idle = 0; this.flash = ''; this.flashT = 0; this.lapT = 0; this.lap = 0; this.nextCp = 1; this.lastLap = 0; this.events = []; }
  get mult() { return Math.min(5, 1 + this.dTime / 3); }
  update(dt, car, track, bonus = 1) {
    const c = car.s, spd = car.speed, beta = Math.abs(Math.atan2(c.v, Math.max(c.u, 0.01)));
    const drifting = c.on && spd > 7 && beta > 0.17 && c.u > 0;
    this.lapT += dt;
    if (this.combo > 0 && (!c.on || beta > 1.9 || c.wall)) {
      this.combo = 0; this.dTime = 0; this.flash = c.wall ? 'Mauer!' : c.on ? 'Dreher!' : 'Gras!'; this.flashT = 1.2; this.events.push('fail');
    }
    if (drifting) { this.dTime += dt; this.idle = 0; this.combo += beta * 57.3 * spd * dt * 0.12 * bonus; }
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
