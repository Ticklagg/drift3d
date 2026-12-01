// Tuning-Teile, Preise, Münzen und die Leistungskurve für den Dyno
export const PARTS = [
  { id: 'engine', name: 'Motor', desc: 'Nockenwellen, Kolben: mehr Leistung überall', max: 5, base: 400 },
  { id: 'turbo', name: 'Turbo', desc: 'Viel Leistung oben raus, etwas Turboloch', max: 4, base: 700 },
  { id: 'ecu', name: 'ECU & Auspuff', desc: 'Höhere Drehzahl, mehr Spitze', max: 3, base: 500 },
  { id: 'gear', name: 'Getriebe', desc: 'Längere Übersetzung, mehr Endgeschwindigkeit', max: 4, base: 450 },
  { id: 'tires', name: 'Reifen', desc: 'Weichere Mischung, mehr Grip', max: 4, base: 350 },
  { id: 'susp', name: 'Fahrwerk', desc: 'Mehr Lenkeinschlag für mehr Winkel', max: 4, base: 400 },
  { id: 'light', name: 'Leichtbau', desc: 'Carbon-Teile, weniger Gewicht', max: 4, base: 600 },
  { id: 'diff', name: 'Sperrdifferenzial', desc: 'Heck bricht leichter und kontrollierter aus', max: 3, base: 300 }
];
export const partCost = (p, lvl) => Math.round(p.base * Math.pow(lvl + 1, 1.6) / 50) * 50;

// Basiswerte × Tuning = Werte für die Physik
export function tunedStats(st, up = {}) {
  const l = k => up[k] || 0;
  const pf = (1 + 0.1 * l('engine')) * (1 + 0.12 * l('turbo')) * (1 + 0.05 * l('ecu'));
  return {
    pow: st.pow * pf, hp: (st.hp || 150 * st.pow) * pf, tt: !!st.tt,
    grip: st.grip * (1 + 0.04 * l('tires')),
    mass: st.mass * (1 - 0.05 * l('light')),
    top: 62 + 4 * l('gear') + 2 * l('ecu'),
    steerAdd: 3 * l('susp'),
    rear: 1 - 0.025 * l('diff'),
    redline: (st.red || 7000) + 300 * l('ecu'),
    turbo: l('turbo')
  };
}
export const ratedHp = ts => Math.round(ts.hp);

// Kurve: [rpm, PS, Nm]
export function dynoCurve(ts) {
  const red = ts.redline, peak = red * 0.86, H = ratedHp(ts), out = [];
  if (ts.tt) { // Biturbo: Drehmoment-Plateau, Leistung steigt bis kurz vor den Begrenzer
    const spool = 1700 + 250 * ts.turbo, plat = 5600 + 150 * ts.turbo, T = r => r < spool ? 0.45 + 0.55 * Math.pow((r - 1000) / (spool - 1000), 1.5) : r < plat ? 1 : 1 - 0.32 * (r - plat) / (red - plat);
    let maxP = 0; for (let r = 1000; r <= red; r += 50) maxP = Math.max(maxP, T(r) * r);
    for (let r = 1000; r <= red; r += 50) { const p = H * T(r) * r / maxP; out.push([r, p, p * 7023 / r]); }
    return out;
  }
  for (let r = 1000; r <= red; r += 50) {
    const x = r / peak;
    let p = H * x * x * Math.exp(2 * (1 - x));
    p *= 1 - 0.45 * (ts.turbo / 4) * Math.exp(-(r - 1000) / 1500);
    out.push([r, p, p * 0.7355 * 9549 / r]);
  }
  return out;
}
export function curvePeaks(curve) {
  let hp = [0, 0], nm = [0, 0];
  for (const [r, p, t] of curve) { if (p > hp[0]) hp = [p, r]; if (t > nm[0]) nm = [t, r]; }
  return { hp: Math.round(hp[0]), hpRpm: hp[1], nm: Math.round(nm[0]), nmRpm: nm[1] };
}

// Dyno-Diagramm auf ein Canvas zeichnen (bis Drehzahl `upTo`)
export function drawDyno(cv, curve, upTo, ghost) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, pl = 64, pr = 64, pt = 36, pb = 48;
  x.fillStyle = '#0d0f14'; x.fillRect(0, 0, W, H);
  const red = curve[curve.length - 1][0];
  const maxP = Math.max(400, Math.ceil(Math.max(...curve.map(c => c[1]), ...(ghost || []).map(c => c[1])) / 100) * 100 + 50);
  const maxT = Math.max(500, Math.ceil(Math.max(...curve.map(c => c[2]), ...(ghost || []).map(c => c[2])) / 100) * 100 + 50);
  const X = r => pl + (r - 1000) / (Math.max(red, ghost ? ghost[ghost.length - 1][0] : 0) - 1000) * (W - pl - pr);
  const YP = p => H - pb - p / maxP * (H - pt - pb), YT = t => H - pb - t / maxT * (H - pt - pb);
  x.strokeStyle = '#ffffff14'; x.lineWidth = 1; x.font = '600 18px sans-serif'; x.fillStyle = '#8f939b';
  for (let r = 1000; r <= red; r += 1000) { x.beginPath(); x.moveTo(X(r), pt); x.lineTo(X(r), H - pb); x.stroke(); x.textAlign = 'center'; x.fillText(r / 1000 + 'k', X(r), H - pb + 26); }
  for (let i = 0; i <= 4; i++) {
    const y = pt + i * (H - pt - pb) / 4; x.beginPath(); x.moveTo(pl, y); x.lineTo(W - pr, y); x.stroke();
    x.textAlign = 'right'; x.fillStyle = '#ffd400'; x.fillText(Math.round(maxP * (1 - i / 4)), pl - 8, y + 6);
    x.textAlign = 'left'; x.fillStyle = '#7fc8ff'; x.fillText(Math.round(maxT * (1 - i / 4)), W - pr + 8, y + 6);
  }
  x.textAlign = 'left'; x.fillStyle = '#ffd400'; x.fillText('PS', 12, 24); x.textAlign = 'right'; x.fillStyle = '#7fc8ff'; x.fillText('Nm', W - 12, 24);
  x.textAlign = 'center'; x.fillStyle = '#8f939b'; x.fillText('U/min', W / 2, H - 6);
  // Redline
  x.fillStyle = '#e0322b33'; x.fillRect(X(red - 400), pt, X(red) - X(red - 400), H - pt - pb);
  const line = (data, idx, Y, col, w, dash) => {
    x.beginPath(); let first = true;
    for (const c of data) { if (c[0] > upTo) break; const px = X(c[0]), py = Y(c[idx]); first ? x.moveTo(px, py) : x.lineTo(px, py); first = false; }
    x.setLineDash(dash || []); x.strokeStyle = col; x.lineWidth = w; x.lineJoin = 'round'; x.stroke(); x.setLineDash([]);
  };
  if (ghost) { line(ghost, 1, YP, '#ffd40055', 2, [6, 6]); line(ghost, 2, YT, '#7fc8ff55', 2, [6, 6]); }
  line(curve, 2, YT, '#7fc8ff', 4); line(curve, 1, YP, '#ffd400', 5);
  if (upTo < red) { x.strokeStyle = '#ffffff66'; x.lineWidth = 2; x.beginPath(); x.moveTo(X(upTo), pt); x.lineTo(X(upTo), H - pb); x.stroke(); }
}
