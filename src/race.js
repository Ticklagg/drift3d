// Clip-Wertung nach Abdeckung (in jedem Modus) und Rennmodus: eine gewertete Runde mit Pflicht-Clips,
// Hütchen an den Clip-Kanten und Strafen für Hütchen, verpasste Clips, Mauer, Ausritt und Dreher.
import * as THREE from 'three';
import { inZone } from './zones.js';
import { WHEELBASE } from './physics.js';

const ORANGE = [1, 0.48, 0.16], GREEN = [0.24, 0.86, 0.52], RED = [0.9, 0.18, 0.14];
// Mit diesen Punkten am Heck wird gemessen, welche Abschnitte des Clip-Feldes überfahren wurden
const SAMPLES = [[-WHEELBASE.B, 0], [-2.3, 0.85], [-2.3, -0.85], [-1.7, 0]];
export const PEN = { cone: 250, miss: 500, wall: 300, off: 200, spin: 300 };
const PEN_NAME = { cone: 'Hütchen', miss: 'Clip verpasst', wall: 'Mauer', off: 'Ausritt', spin: 'Dreher' };

// Leitkegel: orange mit weißem Reflexband und schwarzem Fuß
const coneGeo = new THREE.ConeGeometry(0.19, 0.56, 12); coneGeo.translate(0, 0.3, 0);
const bandGeo = new THREE.CylinderGeometry(0.1, 0.135, 0.1, 12); bandGeo.translate(0, 0.32, 0);
const footGeo = new THREE.BoxGeometry(0.42, 0.04, 0.42); footGeo.translate(0, 0.02, 0);
const coneMat = new THREE.MeshLambertMaterial({ color: 0xff5a10 });
const bandMat = new THREE.MeshLambertMaterial({ color: 0xf2f0ea });
const footMat = new THREE.MeshLambertMaterial({ color: 0x1b1c20 });
function makeCone() {
  const g = new THREE.Group();
  for (const [geo, m] of [[coneGeo, coneMat], [bandGeo, bandMat], [footGeo, footMat]]) { const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o); }
  return g;
}

function paintClip(cl, cells, col) {
  const c = cl.mesh.geometry.attributes.color; if (!c) return;
  for (let k = 0; k < cl.n; k++) { const v = cells && cells.has(k) ? col : ORANGE; for (let j = 0; j < 6; j++) c.setXYZ(k * 6 + j, v[0], v[1], v[2]); }
  c.needsUpdate = true;
}

export function createRace(env) {
  // env: scene, track(), TG(), car, score, toast(msg), big(msg, sub), sound, onClip(cl, cov, pts), onFinish(result)
  const R = { on: false, phase: '', t: 0, clipPts: 0, pen: 0, pens: {}, clipsHit: 0, clipsTotal: 0, cones: [], cool: {}, G: null, lastBig: '' };
  const st = new Map();
  const S = cl => { let s = st.get(cl); if (!s) st.set(cl, s = { cells: new Set(), angSum: 0, angN: 0, seen: false, done: -1, painted: 0 }); return s; };

  function resetClips() {
    st.clear();
    const TG = env.TG(); for (const cl of (TG && TG.userData.clips) || []) paintClip(cl, null);
  }

  function judge(cl, s) {
    const cov = Math.min(1, s.cells.size / cl.n), ang = s.angN ? s.angSum / s.angN * 57.3 : 0;
    const pts = cov < 0.15 ? 0 : Math.round((200 + ang * 10) * cov * (cov >= 0.9 ? 1.25 : 1));
    s.done = env.score.lap; s.seen = false;
    const cells = new Set(s.cells); s.cells.clear(); s.angSum = 0; s.angN = 0;
    paintClip(cl, cov < 0.15 ? new Set([...Array(cl.n).keys()]) : cells, cov < 0.15 ? RED : GREEN);
    setTimeout(() => paintClip(cl, null), 2600);
    if (R.on && R.phase === 'run') {
      if (cov < 0.15) penalty('miss');
      else { R.clipPts += pts; R.clipsHit++; env.toast('Clip ' + cl.kind + '  ' + Math.round(cov * 100) + '%  +' + pts); env.sound.blip('bank'); }
    } else if (pts > 0) env.onClip(cl, cov, pts);
  }

  // Jedes Bild: welche Abschnitte der Clip-Felder hat das Heck im Drift überfahren?
  function updateClips() {
    const TG = env.TG(), clips = TG && TG.userData.clips; if (!clips) return;
    const tr = env.track(), N = tr.N, c = env.car.s, spd = env.car.speed;
    const beta = Math.abs(Math.atan2(c.v, Math.max(c.u, 0.1))), drifting = spd > 6 && beta > 0.15 && c.u > 0;
    const ch = Math.cos(c.h), sh = Math.sin(c.h);
    const pts = drifting ? SAMPLES.map(([lx, lz]) => {
      const x = c.x + lx * ch - lz * sh, y = c.y + lx * sh + lz * ch, nr = tr.nearest(x, y, c.ti), n = tr.NRM[nr.i], p = tr.T[nr.i];
      return { i: nr.i, so: (x - p[0]) * n[0] + (y - p[1]) * n[1] };
    }) : [];
    for (const cl of clips) {
      const s = S(cl); if (s.done === env.score.lap) continue;
      if (inZone(c.ti, cl, N)) s.seen = true;
      let added = false;
      for (const p of pts) {
        if (!inZone(p.i, cl, N)) continue;
        const lat = p.so * cl.side; if (lat < cl.o0 - 0.25 || lat > cl.o1 + 0.25) continue;
        const k = (p.i - cl.i0 + N) % N; if (k < cl.n && !s.cells.has(k)) { s.cells.add(k); added = true; }
      }
      if (pts.length && s.seen) { s.angSum += beta; s.angN++; }
      if (added) paintClip(cl, s.cells, GREEN);
      const ahead = (c.ti - cl.i1 + N) % N;
      if (s.seen && !inZone(c.ti, cl, N) && ahead >= 1 && ahead <= 30) judge(cl, s);
    }
  }

  function penalty(kind) {
    R.pen += PEN[kind]; R.pens[kind] = (R.pens[kind] || 0) + 1;
    env.toast(PEN_NAME[kind] + '  −' + PEN[kind]); env.sound.blip('fail');
  }

  function buildCones() {
    if (R.G) { env.scene.remove(R.G); R.G = null; }
    R.cones = [];
    const TG = env.TG(), tr = env.track(), N = tr.N; if (!TG || !TG.userData.clips) return;
    R.G = new THREE.Group(); env.scene.add(R.G);
    for (const cl of TG.userData.clips) {
      // Hütchen-Reihe direkt hinter der Clip-Kante (Richtung Streckenrand): nah ran, aber nicht umfahren
      const lat = cl.o1 + 1.0;
      for (let k = 0; k <= cl.n; k += 2) {
        const i = (cl.i0 + k) % N, p = tr.T[i], n = tr.NRM[i];
        const m = makeCone(); const x = p[0] + n[0] * cl.side * lat, z = p[1] + n[1] * cl.side * lat;
        m.position.set(x, 0.0, z); m.rotation.y = Math.random() * 6; R.G.add(m);
        R.cones.push({ m, x, z, hit: false, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0 });
      }
    }
  }

  function updateCones(dt) {
    const c = env.car.s, ch = Math.cos(c.h), sh = Math.sin(c.h);
    const vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch;
    for (const k of R.cones) {
      if (!k.hit) {
        const dx = k.x - c.x, dz = k.z - c.y; if (dx * dx + dz * dz > 16) continue;
        const lx = dx * ch + dz * sh, lz = -dx * sh + dz * ch;
        if (Math.abs(lx) < 2.45 && Math.abs(lz) < 1.1) {
          k.hit = true; const sp = Math.hypot(vx, vy);
          k.vx = vx * 0.9 + (Math.random() - 0.5) * 2; k.vz = vy * 0.9 + (Math.random() - 0.5) * 2; k.vy = 2 + sp * 0.15;
          k.wx = (Math.random() - 0.5) * 14; k.wz = (Math.random() - 0.5) * 14;
          if (R.on && R.phase === 'run') penalty('cone');
        }
        continue;
      }
      // umgefahrene Hütchen fliegen, prallen auf und rollen aus
      const m = k.m.position; k.vy -= 9.81 * dt;
      m.x += k.vx * dt; m.y += k.vy * dt; m.z += k.vz * dt; k.m.rotation.x += k.wx * dt; k.m.rotation.z += k.wz * dt;
      if (m.y < 0) { m.y = 0; k.vy = Math.abs(k.vy) > 1 ? -k.vy * 0.3 : 0; k.vx *= 0.7; k.vz *= 0.7; k.wx *= 0.6; k.wz *= 0.6; if (!k.vy) { k.m.rotation.x = Math.PI / 2 * Math.sign(k.m.rotation.x || 1); } }
    }
  }

  return {
    get on() { return R.on; }, get phase() { return R.phase; },
    resetClips,
    start() {
      R.on = true; R.phase = 'count'; R.t = 3; R.clipPts = 0; R.pen = 0; R.pens = {}; R.clipsHit = 0; R.cool = {}; R.lastBig = '';
      R.clipsTotal = ((env.TG() && env.TG().userData.clips) || []).length;
      resetClips(); buildCones();
    },
    stop() { R.on = false; R.phase = ''; if (R.G) { env.scene.remove(R.G); R.G = null; } R.cones = []; },
    // true: Auto steht (Countdown)
    get frozen() { return R.on && R.phase === 'count'; },
    update(dt) {
      if (R.on && R.phase === 'count') {
        R.t -= dt; const n = Math.ceil(R.t);
        const txt = n > 0 ? String(n) : 'LOS!'; if (txt !== R.lastBig) { R.lastBig = txt; env.big(txt, n > 0 ? 'Rennen · ' + R.clipsTotal + ' Pflicht-Clips' : ''); env.sound.blip(n > 0 ? 'ui' : 'lap'); }
        if (R.t <= 0) { R.phase = 'run'; env.score.lapT = 0; env.score.pts = 0; env.score.combo = 0; }
        return;
      }
      updateClips();
      if (R.cones.length) updateCones(dt);
      if (!(R.on && R.phase === 'run')) return;
      const c = env.car.s, spd = env.car.speed, beta = Math.abs(Math.atan2(c.v, Math.max(c.u, 0.01)));
      for (const k in R.cool) R.cool[k] -= dt;
      if (c.wall && !(R.cool.wall > 0)) { penalty('wall'); R.cool.wall = 1.2; }
      if (!c.on && !(R.cool.off > 0)) { penalty('off'); R.cool.off = 2; }
      if (spd > 4 && beta > 1.9 && !(R.cool.spin > 0)) { penalty('spin'); R.cool.spin = 2.5; }
    },
    hud() { return R.on ? 'Rennen  ·  Clips ' + R.clipsHit + '/' + R.clipsTotal + '  ·  Strafen −' + R.pen : ''; },
    finish() {
      if (!(R.on && R.phase === 'run')) return null;
      const sc = env.score, drift = sc.pts + Math.round(sc.combo * sc.mult);
      // Clips, die nie angefahren wurden, zählen als verpasst
      const TG = env.TG(), clips = (TG && TG.userData.clips) || []; let missed = 0;
      for (const cl of clips) { const s = S(cl); if (s.seen && s.done !== sc.lap && s.done !== sc.lap - 1) judge(cl, s); } // angefangene Clips noch werten
      for (const cl of clips) { const s = S(cl); if (s.done !== sc.lap && s.done !== sc.lap - 1) missed++; }
      const missPen = missed * PEN.miss; R.pen += missPen; if (missed) R.pens.miss = (R.pens.miss || 0) + missed;
      const res = { drift, clip: R.clipPts, pen: R.pen, pens: { ...R.pens }, clipsHit: R.clipsHit, clipsTotal: R.clipsTotal, time: sc.lastLap, total: Math.max(0, drift + R.clipPts - R.pen) };
      R.phase = 'done'; R.on = false;
      return res;
    },
    PEN_NAME
  };
}
