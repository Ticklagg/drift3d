// Low-Poly-Autos aus Boxen, mit Cel-Shading und Konturen
import * as THREE from 'three';
import { toon, OUT_MAT, outlines } from './gfx.js';

export const COLORS = [['#ffd400', 'Gelb'], ['#f4f2ec', 'Weiß'], ['#e0322b', 'Rot'], ['#1f6fe0', 'Blau'], ['#17181c', 'Schwarz'], ['#ff7ab8', 'Pink'], ['#2fbf71', 'Grün'], ['#ff8a1f', 'Orange'], ['#8a5cf6', 'Lila']];

// st: pow = Leistung, grip = Reifen, mass = Gewicht (Faktoren)
export const CARS = [
  { name: 'Kumo 86', price: 0, sub: 'Leichter Hatchback, verzeiht viel', col: '#f4f2ec', two: '#17181c', len: 4.15, wid: 1.66, cab: [-0.3, 2.05, 0.52], hatch: 1, pop: 1, wing: 0, flare: 0, wr: 0.33, st: { pow: 0.85, grip: 1.0, mass: 0.88 } },
  { name: 'Tora S', price: 0, sub: 'Ausgewogenes Coupé für Einsteiger', col: '#e0322b', len: 4.45, wid: 1.72, cab: [-0.35, 1.9, 0.5], hatch: 0, pop: 1, wing: 1, flare: 0.3, wr: 0.35, st: { pow: 1.05, grip: 1.0, mass: 1 } },
  { name: 'Kitsune RX', price: 3000, sub: 'Flach, leicht, dreht gern', col: '#1f6fe0', len: 4.3, wid: 1.76, cab: [-0.2, 1.7, 0.42], hatch: 1, pop: 1, wing: 1, flare: 0.5, wr: 0.35, st: { pow: 1.2, grip: 1.04, mass: 0.92 } },
  { name: 'Yama GT', price: 8000, sub: 'Breitbau mit viel Leistung', col: '#ffd400', len: 4.6, wid: 1.86, cab: [-0.45, 1.85, 0.48], hatch: 0, pop: 0, wing: 2, flare: 1, wr: 0.37, st: { pow: 1.5, grip: 1.12, mass: 1.12 } },
  { name: 'Kei Pickup', price: 1500, sub: 'Klein, langsam, sehr lustig quer', col: '#ff7ab8', len: 3.4, wid: 1.48, cab: [0.72, 1.3, 0.72], truck: 1, pop: 0, wing: 0, flare: 0, wr: 0.3, st: { pow: 0.65, grip: 0.9, mass: 0.72 } }
];

const darkMat = toon(0x16181d), glass = toon(0x22303f, 0.6), rimMat = toon(0xc9ced6), tireMat = toon(0x111214);
const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });
export const tailMat = new THREE.MeshBasicMaterial({ color: 0x8a1612 });

function box(w, h, d, mat, x, y, z, parent, rz = 0) {
  const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  me.position.set(x, y, z); me.rotation.z = rz; me.castShadow = true; parent.add(me);
  if (mat.isMeshToonMaterial) { const o = new THREE.Mesh(me.geometry, OUT_MAT); o.scale.set(1 + 0.06 / w, 1 + 0.06 / h, 1 + 0.06 / d); me.add(o); outlines.push(o); }
  return me;
}

export function buildCar(sp) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const bm = toon(new THREE.Color(sp.col)), L = sp.len, W = sp.wid, hw = W / 2, [cx, cl, ch] = sp.cab;
  box(L, 0.48, W, bm, 0, 0.62, 0, body);
  box(L + 0.02, 0.13, W + 0.04, sp.two ? toon(new THREE.Color(sp.two)) : darkMat, 0, 0.42, 0, body);
  if (sp.truck) {
    box(cl, 0.74, W - 0.06, bm, cx, 1.22, 0, body); box(0.06, 0.46, W - 0.22, glass, cx + cl / 2 + 0.01, 1.26, 0, body); box(cl - 0.3, 0.36, W - 0.02, glass, cx - 0.05, 1.3, 0, body);
    for (const z of [1, -1]) box(L * 0.5, 0.26, 0.08, bm, -L * 0.23, 1.0, z * (hw - 0.04), body);
    box(0.08, 0.26, W, bm, -L / 2 + 0.04, 1.0, 0, body); box(0.5, 0.1, W - 0.08, bm, L / 2 - 0.3, 0.91, 0, body);
  } else {
    box(L * 0.36, 0.1, W - 0.08, bm, L * 0.3, 0.91, 0, body);
    box(cl, ch, W - 0.24, glass, cx, 0.86 + ch / 2, 0, body);
    box(cl * 0.74, 0.09, W - 0.3, bm, cx - (sp.hatch ? 0.12 : 0), 0.88 + ch, 0, body);
    if (sp.hatch) box(L * 0.24, 0.08, W - 0.26, glass, cx - cl / 2 - L * 0.07, 0.86 + ch * 0.55, 0, body, 0.42);
    else box(L * 0.2, 0.1, W - 0.08, bm, -L * 0.39, 0.91, 0, body);
  }
  box(0.1, 0.28, W, darkMat, L / 2 + 0.02, 0.52, 0, body);
  for (const z of [1, -1]) {
    if (sp.pop) { box(0.34, 0.06, 0.42, bm, L * 0.4, 0.97, z * (hw - 0.42), body); box(0.05, 0.07, 0.34, lightMat, L / 2 + 0.01, 0.68, z * (hw - 0.3), body); }
    else box(0.06, 0.14, 0.44, lightMat, L / 2 + 0.01, 0.78, z * (hw - 0.32), body);
    box(0.06, 0.16, 0.5, tailMat, -L / 2 - 0.01, 0.8, z * (hw - 0.32), body);
    if (!sp.truck) box(0.16, 0.1, 0.08, darkMat, cx + cl / 2 - 0.15, 1.12, z * (hw + 0.02), body);
    if (sp.flare) for (const x of [L * 0.29, -L * 0.32]) box(1.05, 0.34, 0.1 + 0.14 * sp.flare, bm, x, 0.74, z * (hw + 0.03 * sp.flare), body);
  }
  const wingG = new THREE.Group(); body.add(wingG);
  if (sp.wing === 1) box(0.32, 0.07, W - 0.1, darkMat, -L / 2 + 0.18, 0.99, 0, wingG, -0.15);
  if (sp.wing === 2) {
    box(0.5, 0.06, W + 0.1, darkMat, -L / 2 + 0.25, 1.48, 0, wingG);
    for (const z of [1, -1]) { box(0.12, 0.5, 0.06, darkMat, -L / 2 + 0.3, 1.2, z * 0.6, wingG); box(0.55, 0.32, 0.05, darkMat, -L / 2 + 0.25, 1.48, z * (W / 2 + 0.07), wingG); }
  }
  const wheels = [], tz = hw - 0.1 + 0.06 * (sp.flare || 0);
  for (const [x, z, front] of [[L * 0.29, tz, 1], [L * 0.29, -tz, 1], [-L * 0.32, tz, 0], [-L * 0.32, -tz, 0]]) {
    const piv = new THREE.Group(); piv.position.set(x, sp.wr, z); root.add(piv);
    const spin = new THREE.Group(); piv.add(spin);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(sp.wr, sp.wr, 0.3, 16), tireMat); t.rotation.x = Math.PI / 2; t.castShadow = true; spin.add(t);
    const o = new THREE.Mesh(t.geometry, OUT_MAT); o.scale.set(1.12, 1.15, 1.12); t.add(o); outlines.push(o);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(sp.wr * 0.66, sp.wr * 0.66, 0.32, 6), rimMat); rim.rotation.x = Math.PI / 2; spin.add(rim);
    wheels.push({ piv, spin, front, r: sp.wr });
  }
  root.visible = false;
  return { name: sp.name, sub: sp.sub, root, body, wheels, bodyMat: bm, wing: sp.wing ? wingG : null, st: sp.st, defCol: sp.col, price: sp.price || 0, sp };
}
