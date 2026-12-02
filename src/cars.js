// Low-Poly-Autos aus Boxen, mit Cel-Shading und Konturen
import * as THREE from 'three';
import { toon, OUT_MAT, outlines } from './gfx.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { makeCarMaterials, dressCar, lightAnchors } from './cardress.js';
import { addWheelHardware, loadWheelModel, addLightModels } from './carparts.js';

// Gedeckte Mattlacke, passend zur Umgebung
export const COLORS = [['#5e6369', 'Frozen Grey'], ['#d6d7d2', 'Matt Weiß'], ['#232529', 'Matt Schwarz'], ['#3d5875', 'Frozen Blau'], ['#4f5a45', 'Oliv'], ['#b39f7c', 'Sand'], ['#8c302a', 'Matt Rot'], ['#d8661f', 'Acid Orange'], ['#7f6448', 'Bronze']];

// st: pow = Leistung, grip = Reifen, mass = Gewicht (Faktoren)
// Erstmal nur ein Auto. Optik: Modell aus assets/models/m4gts (Sketchfab, CC-BY, Thcyrax), sonst Platzhalter aus Boxen.
export const CARS = [
  { name: 'M4 GTS', price: 0, sub: 'Reihensechser-Biturbo, 500 PS, 7-Gang-DKG, Hinterradantrieb', col: '#5b6168', two: '#ff6a13', len: 4.67, wid: 1.87, cab: [-0.4, 1.95, 0.5], hatch: 0, pop: 0, wing: 2, flare: 0.6, wr: 0.36,
    st: { pow: 1.4, grip: 1.08, mass: 1.2, hp: 500, red: 7600, tt: true },
    model: ['assets/models/m4gts/m4gts.fbx'], modelTex: 'assets/models/m4gts/black.png', modelYaw: Math.PI / 2, dress: true, paint: '#5e6369',
    credit: 'Modell „VEHICLE - BMW M4 GTS (2015)“ von Thcyrax, CC BY 4.0' }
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

// glTF-Modell laden und das Platzhalter-Auto ersetzen. Gibt false zurück, wenn keine Datei da ist.
const WHEEL = /wheel|tire|tyre|rim|reifen|felge|rad(?![a-z])|^[FR][LR]W$/i;
const PAINT = /body|paint|carpaint|lack|karosserie|main/i;
export async function loadCarModel(M, sp) {
  if (!sp.model) return false;
  // Texturpfade aus der Datei auf die mitgelieferte Textur umbiegen
  const mgr = new THREE.LoadingManager();
  if (sp.modelTex) mgr.setURLModifier(u => /\.(png|jpe?g|tga)$/i.test(u) && !u.endsWith(sp.modelTex) ? sp.modelTex : u);
  let obj = null;
  for (const url of sp.model) {
    try {
      const r = await fetch(url, { method: 'HEAD' }); if (!r.ok) continue;
      obj = /\.fbx$/i.test(url) ? await new FBXLoader(mgr).loadAsync(url) : (await new GLTFLoader(mgr).loadAsync(url)).scene;
      break;
    } catch (e) { console.warn('Modell konnte nicht geladen werden:', url, e); }
  }
  if (!obj) return false;
  // leere Hilfsobjekte entfernen
  const empty = []; obj.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position.count < 3) empty.push(o); }); empty.forEach(o => o.parent.remove(o));
  // Palettenmodell in echte Teile mit eigenen Materialien zerlegen
  let mats = null; if (sp.dress) { mats = makeCarMaterials(sp.paint || '#ffffff'); dressCar(obj, mats); }
  const inner = new THREE.Group(); inner.add(obj);
  inner.rotation.y = sp.modelYaw || 0;
  inner.updateMatrixWorld(true);
  let bb = new THREE.Box3().setFromObject(inner); const sz = bb.getSize(new THREE.Vector3());
  if (sz.z > sz.x) { inner.rotation.y += Math.PI / 2; inner.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(inner); bb.getSize(sz); }
  inner.scale.setScalar(sp.len / Math.max(sz.x, 0.001)); inner.updateMatrixWorld(true);
  bb = new THREE.Box3().setFromObject(inner); const ctr = bb.getCenter(new THREE.Vector3());
  inner.position.set(-ctr.x, -bb.min.y, -ctr.z);
  const holder = new THREE.Group(), bodyG = new THREE.Group(); bodyG.add(inner); holder.add(bodyG); holder.updateMatrixWorld(true);
  // Materialien: Schatten an, Lack-Material suchen (größte Fläche mit passendem Namen)
  let paint = null, paintN = 0; const found = [];
  inner.traverse(o => {
    if (o.userData.part) return; // schon zerlegte Teile
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; const n = o.geometry.attributes.position.count; for (const m of [].concat(o.material)) if (m && PAINT.test(m.name || '') && n > paintN && !m.map) { paint = m; paintN = n; } }
    if ((o.isMesh || o.isGroup) && o !== obj && WHEEL.test(o.name) && !(o.parent && WHEEL.test(o.parent.name || ''))) found.push(o);
  });
  // Räder als drehbare Gruppen
  const wheels = [];
  for (const o of found) {
    const wb = new THREE.Box3().setFromObject(o), ws = wb.getSize(new THREE.Vector3());
    if (Math.max(ws.x, ws.z) > 1.4 || ws.y < 0.2) continue;
    const cc = wb.getCenter(new THREE.Vector3()); holder.worldToLocal(cc);
    const piv = new THREE.Group(); piv.position.copy(cc); const spin = new THREE.Group(); piv.add(spin); holder.add(piv); holder.updateMatrixWorld(true); spin.attach(o);
    wheels.push({ piv, spin, front: cc.x > 0, r: Math.max(0.2, ws.y / 2) });
  }
  // Platzhalter ersetzen
  const vis = M.root.visible; M.root.clear(); M.root.add(holder); M.root.visible = vis;
  M.body = bodyG; M.wheels = wheels; M.wing = null; M.isModel = true;
  if (mats) { paint = mats.paint; M.mats = mats; M.lights = lightAnchors(holder); addWheelHardware(wheels, await loadWheelModel()); addLightModels(bodyG, M.lights); }
  M.bodyMat = paint; if (paint && paint.color) M.defCol = '#' + paint.color.getHexString();
  return true;
}
