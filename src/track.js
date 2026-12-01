// Strecken: Daten, Kurvenberechnung, Abstandssuche
export const PRESETS = [
  { id: 'p1', name: 'Hafen-Ring', w: 18, pts: [[0,0],[140,0],[200,25],[215,85],[175,130],[115,120],[80,160],[20,190],[-60,170],[-95,110],[-60,60],[-80,15]] },
  { id: 'p2', name: 'Oval', w: 20, pts: [[0,0],[160,0],[215,35],[215,105],[160,140],[0,140],[-55,105],[-55,35]] },
  { id: 'p3', name: 'Haken-Kurs', w: 16, pts: [[0,0],[120,0],[155,30],[125,62],[65,62],[45,95],[75,132],[150,140],[185,190],[100,232],[-40,222],[-92,160],[-60,100],[-92,40],[-62,6]] },
  { id: 'p4', name: 'Berg-Schlange', w: 15, pts: [[0,0],[90,-10],[130,30],[110,80],[150,120],[220,110],[250,170],[200,230],[120,210],[60,250],[-20,230],[-10,170],[-70,140],[-110,80],[-60,40]] }
];

// Catmull-Rom durch die Kontrollpunkte, Abtastung ~2,5 m
export function catmull(pts) {
  const o = [], L = pts.length;
  for (let i = 0; i < L; i++) {
    const p0 = pts[(i - 1 + L) % L], p1 = pts[i], p2 = pts[(i + 1) % L], p3 = pts[(i + 2) % L];
    const n = Math.max(4, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2.5));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return o;
}

export class Track {
  constructor(def) {
    this.def = def;
    this.T = catmull(def.pts);
    this.N = this.T.length;
    this.TW = def.w;
    this.WALL = def.w / 2 + 7;
    const T = this.T, N = this.N;
    this.NRM = T.map((p, i) => {
      const a = T[(i - 1 + N) % N], b = T[(i + 1) % N];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    });
    let len = 0;
    for (let i = 0; i < N; i++) { const a = T[i], b = T[(i + 1) % N]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    this.length = len;
    const bb = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of T) { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }
    this.bb = bb;
  }
  _seg(i, x, y, out) {
    const T = this.T, a = T[i], b = T[(i + 1) % this.N];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a[0] + dx * t, py = a[1] + dy * t, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < out.d2) { out.d2 = d; out.px = px; out.py = py; out.i = i; }
  }
  // Nächster Punkt auf der Mittellinie. Mit Hinweis-Index wird nur lokal gesucht.
  nearest(x, y, hint = -1) {
    const o = { d2: Infinity, px: 0, py: 0, i: 0 };
    if (hint >= 0) {
      for (let k = -30; k <= 30; k++) this._seg((hint + k + this.N) % this.N, x, y, o);
      if (o.d2 < (this.WALL + 6) ** 2) { o.d = Math.sqrt(o.d2); return o; }
    }
    for (let i = 0; i < this.N; i++) this._seg(i, x, y, o);
    o.d = Math.sqrt(o.d2);
    return o;
  }
}

const LS = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const SS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
export const store = {
  get: (k, d) => { const v = LS('drift3d.' + k); if (v == null) return d; try { return JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => SS('drift3d.' + k, JSON.stringify(v))
};
