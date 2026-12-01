// Strecken-Editor: Kontrollpunkte ziehen, einfügen, löschen
import { catmull } from './track.js';

const HINT = 'Punkte ziehen · freie Stelle antippen = neuer Punkt · Doppelklick löscht · Punkt 1 ist der Start';
const $ = id => document.getElementById(id);

export function createEditor({ onSave, onCancel }) {
  const el = $('editor'), ecv = $('ecv'), ex = ecv.getContext('2d');
  const ed = { pts: [], w: 18, drag: -1, del: false, id: null, cx: 0, cy: 0, s: 1, W: 0, H: 0 };
  $('eHint').textContent = HINT;

  function fit() {
    const r = ecv.getBoundingClientRect(); if (!(r.width > 50 && r.height > 150)) return;
    const dp = Math.min(2, devicePixelRatio || 1); ecv.width = r.width * dp; ecv.height = r.height * dp; ex.setTransform(dp, 0, 0, dp, 0, 0);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of ed.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    ed.cx = (x0 + x1) / 2; ed.cy = (y0 + y1) / 2;
    ed.s = Math.max(0.2, Math.min(r.width / (x1 - x0 + 160), (r.height - 140) / (y1 - y0 + 160))); ed.W = r.width; ed.H = r.height; draw();
  }
  const toS = p => [(p[0] - ed.cx) * ed.s + ed.W / 2, (p[1] - ed.cy) * ed.s + (ed.H - 70) / 2];
  const toW = (x, y) => [(x - ed.W / 2) / ed.s + ed.cx, (y - (ed.H - 70) / 2) / ed.s + ed.cy];
  function draw() {
    if (!ed.W) return; const W = ed.W, H = ed.H;
    ex.fillStyle = '#2b4a2f'; ex.fillRect(0, 0, W, H);
    const step = 20 * ed.s, o = toS([0, 0]); ex.strokeStyle = '#ffffff14'; ex.lineWidth = 1; ex.beginPath();
    if (step > 3) { for (let x = ((o[0] % step) + step) % step; x < W; x += step) { ex.moveTo(x, 0); ex.lineTo(x, H); } for (let y = ((o[1] % step) + step) % step; y < H; y += step) { ex.moveTo(0, y); ex.lineTo(W, y); } }
    ex.stroke();
    if (ed.pts.length >= 3) {
      const t = catmull(ed.pts).map(toS); ex.lineJoin = ex.lineCap = 'round';
      const path = () => { ex.beginPath(); t.forEach((p, i) => i ? ex.lineTo(p[0], p[1]) : ex.moveTo(p[0], p[1])); ex.closePath(); };
      path(); ex.strokeStyle = '#c9b98f'; ex.lineWidth = (ed.w + 14) * ed.s; ex.stroke();
      path(); ex.strokeStyle = '#f4f2ec'; ex.lineWidth = (ed.w + 2.8) * ed.s; ex.stroke(); ex.setLineDash([3 * ed.s, 3 * ed.s]); ex.strokeStyle = '#e0322b'; ex.stroke(); ex.setLineDash([]);
      path(); ex.strokeStyle = '#4a4c52'; ex.lineWidth = ed.w * ed.s; ex.stroke();
      path(); ex.setLineDash([6, 8]); ex.strokeStyle = '#ffffff55'; ex.lineWidth = 1.5; ex.stroke(); ex.setLineDash([]);
      const a = t[0], b = t[3] || t[1], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ex.save(); ex.translate(a[0], a[1]); ex.rotate(an); ex.fillStyle = '#ffd400'; ex.beginPath(); ex.moveTo(18, 0); ex.lineTo(4, -8); ex.lineTo(4, 8); ex.closePath(); ex.fill(); ex.restore();
    }
    ed.pts.forEach((p, i) => {
      const q = toS(p); ex.beginPath(); ex.arc(q[0], q[1], i ? 11 : 14, 0, 7); ex.fillStyle = ed.del ? '#e0322b' : (i ? '#ffffff' : '#ffd400'); ex.fill(); ex.lineWidth = 2; ex.strokeStyle = '#111'; ex.stroke();
      ex.fillStyle = '#111'; ex.font = '700 12px sans-serif'; ex.textAlign = 'center'; ex.textBaseline = 'middle'; ex.fillText(i + 1, q[0], q[1] + 0.5);
    });
  }
  function hitPt(x, y) { let best = -1, bd = 22; ed.pts.forEach((p, i) => { const q = toS(p), d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = i; } }); return best; }
  function segIns(w) {
    let bi = 0, bd = 1e18; const n = ed.pts.length;
    for (let i = 0; i < n; i++) {
      const a = ed.pts[i], b = ed.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1];
      let t = ((w[0] - a[0]) * dx + (w[1] - a[1]) * dy) / (dx * dx + dy * dy || 1); t = Math.max(0, Math.min(1, t));
      const d = (a[0] + dx * t - w[0]) ** 2 + (a[1] + dy * t - w[1]) ** 2; if (d < bd) { bd = d; bi = i; }
    }
    return bi + 1;
  }
  function hint(t) { $('eHint').textContent = t; clearTimeout(hint.t); hint.t = setTimeout(() => $('eHint').textContent = HINT, 2500); }
  ecv.addEventListener('pointerdown', e => {
    const r = ecv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, i = hitPt(x, y);
    if (ed.del) { if (i >= 0) { if (ed.pts.length > 4) ed.pts.splice(i, 1); else hint('Mindestens 4 Punkte nötig.'); } draw(); return; }
    if (i >= 0) ed.drag = i; else { const w = toW(x, y), k = segIns(w); ed.pts.splice(k, 0, w); ed.drag = k; }
    ecv.setPointerCapture(e.pointerId); draw();
  });
  ecv.addEventListener('pointermove', e => { if (ed.drag < 0) return; const r = ecv.getBoundingClientRect(); ed.pts[ed.drag] = toW(e.clientX - r.left, e.clientY - r.top).map(v => Math.round(v)); draw(); });
  const endDrag = () => { ed.drag = -1; }; ecv.addEventListener('pointerup', endDrag); ecv.addEventListener('pointercancel', endDrag);
  ecv.addEventListener('dblclick', e => { const r = ecv.getBoundingClientRect(); const i = hitPt(e.clientX - r.left, e.clientY - r.top); if (i >= 0 && ed.pts.length > 4) { ed.pts.splice(i, 1); draw(); } });
  new ResizeObserver(() => { if (!el.hidden) fit(); }).observe(el);
  $('eW').oninput = e => { ed.w = +e.target.value; $('vW').textContent = ed.w + ' m'; draw(); };
  $('eDel').onclick = () => { ed.del = !ed.del; $('eDel').setAttribute('aria-pressed', ed.del); draw(); };
  $('eTpl').onclick = () => { ed.pts = [[0, 0], [120, 0], [150, 60], [120, 120], [0, 120], [-30, 60]]; fit(); };
  $('eCancel').onclick = () => { el.hidden = true; onCancel(); };
  $('eSave').onclick = () => {
    const name = ($('eName').value || 'Meine Strecke').trim().slice(0, 30);
    const tr = { id: ed.id || ('c' + Date.now()), name, w: ed.w, pts: ed.pts.map(p => [Math.round(p[0]), Math.round(p[1])]) };
    el.hidden = true; onSave(tr);
  };
  return {
    get isOpen() { return !el.hidden; },
    open(tr) {
      ed.pts = tr.pts.map(p => [p[0], p[1]]); ed.w = tr.w; ed.id = tr.id[0] === 'c' ? tr.id : null; ed.del = false;
      $('eDel').setAttribute('aria-pressed', 'false');
      $('eName').value = ed.id ? tr.name : 'Meine Strecke'; $('eW').value = ed.w; $('vW').textContent = ed.w + ' m';
      el.hidden = false; requestAnimationFrame(fit);
    }
  };
}
