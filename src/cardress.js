// Teilt ein Low-Poly-Auto mit Farbpaletten-Textur in echte Einzelteile auf:
// Lack, Carbon, Grill, Scheiben, Scheinwerfer (L/R), Rücklichter (L/R), Frontlippe, Reifen (Flanke/Lauffläche), Felgen.
// Jedes Teil bekommt eine eigene Pixel-Textur mit passenden UVs.
import * as THREE from 'three';
import { paintTex, carbonTex, grilleTex, glassTex, tireSideTex, treadTex, rimTex } from './ps1tex.js';
import { headTexHD, tailTexHD } from './carparts.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const WHEEL_NAME = /^[FR][LR]W$/i;

export function makeCarMaterials(color) {
  // Auto-Texturen glatt filtern, damit Lack, Glas und Lichter zusammenpassen
  const lin = t => { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.userData.smooth = true; return t; };
  const mirror = m => { for (const k of ['map', 'emissiveMap']) { const t = m[k]; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; } return m; };
  // Leuchtengläser: klar bzw. rauchrot, ohne Textur; die Leuchtmittel sind eigene 3D-Teile (carparts.js)
  // Glanzpunkt der Sonne begrenzen (specularIntensity, etwas rauer), sonst erzeugt der Bloom einen weißen Glutfleck
  const head = () => new THREE.MeshPhysicalMaterial({ color: 0x3b424b, metalness: 0.55, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.16, specularIntensity: 0.4, envMapIntensity: 0.6 });
  const tail = () => new THREE.MeshPhysicalMaterial({ color: 0x5a0d0a, metalness: 0.05, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.18, specularIntensity: 0.35, envMapIntensity: 0.5 });
  return {
    // Autolack: Metallic-Basis mit Klarlack darüber, spiegelt die Umgebung (Farbe frei wählbar)
    paint: new THREE.MeshPhysicalMaterial({ color, metalness: 0.12, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.45, envMapIntensity: 0.7 }), // seidenmatt
    carbon: new THREE.MeshPhongMaterial({ map: carbonTex(), shininess: 50, specular: 0x333333 }),
    grille: new THREE.MeshLambertMaterial({ map: grilleTex() }),
    // Scheiben: dunkel getönt, undurchsichtig, glatt spiegelnd
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0d12, metalness: 0, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.35 }),
    headL: head(), headR: head(), tailL: tail(), tailR: tail(),
    lip: new THREE.MeshPhysicalMaterial({ color: 0xff6a13, metalness: 0.2, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    tireSide: new THREE.MeshLambertMaterial({ map: lin(tireSideTex()) }),
    tread: new THREE.MeshLambertMaterial({ map: lin(treadTex()) }),
    rim: new THREE.MeshPhongMaterial({ map: rimTex(), shininess: 60, specular: 0x777777 })
  };
}

// Palettenfeld eines Dreiecks: 'body' oder 0..7 (unterste Reihe der Textur)
const swatch = (u, v) => v >= 0.125 ? 'body' : Math.min(7, Math.floor(u * 8));

function splitMesh(mesh, classify, uvGen, mats) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const P = g.attributes.position, U = g.attributes.uv;
  const W = g.clone(); W.applyMatrix4(mesh.matrixWorld); const PW = W.attributes.position;
  const groups = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let f = 0; f < P.count; f += 3) {
    let u = 0, v = 0; for (let k = 0; k < 3; k++) { u += U.getX(f + k) / 3; v += U.getY(f + k) / 3; }
    a.fromBufferAttribute(PW, f); b.fromBufferAttribute(PW, f + 1); c.fromBufferAttribute(PW, f + 2);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    const cen = a.clone().add(b).add(c).multiplyScalar(1 / 3);
    const key = classify(swatch(u, v), cen, n);
    if (!key) continue;
    (groups[key] || (groups[key] = [])).push(f);
  }
  const out = new THREE.Group(); out.name = mesh.name;
  out.position.copy(mesh.position); out.quaternion.copy(mesh.quaternion); out.scale.copy(mesh.scale);
  const local = new THREE.Vector3(), nl = new THREE.Vector3();
  for (const [key, faces] of Object.entries(groups)) {
    const pos = new Float32Array(faces.length * 9), uv = new Float32Array(faces.length * 6);
    faces.forEach((f, i) => { for (let k = 0; k < 3; k++) { local.fromBufferAttribute(P, f + k); pos.set([local.x, local.y, local.z], (i * 3 + k) * 3); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeBoundingBox();
    uvGen(key, geo, uv);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals();
    // Glatte Flächen (nur echte Kanten > 40° bleiben scharf), damit der Glanzlack keine Dreiecke zeigt
    const smoothG = /^(paint|lip|glass|carbon)$/.test(key) ? toCreasedNormals(geo, 40 * Math.PI / 180) : geo;
    if (key === 'lip') continue; // Frontlippe entfernt (passte nicht zum Auto)
    const m = new THREE.Mesh(smoothG, mats[key]); m.name = key; m.userData.part = key; m.castShadow = m.receiveShadow = true;
    out.add(m);
  }
  mesh.parent.add(out); mesh.parent.remove(mesh); mesh.geometry.dispose();
  return out;
}

// Planare Projektion entlang der dominanten Flächennormale
function planarUV(geo, uv, scale, fitBox) {
  const P = geo.attributes.position, bb = geo.boundingBox, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let f = 0; f < P.count; f += 3) {
    a.fromBufferAttribute(P, f); b.fromBufferAttribute(P, f + 1); c.fromBufferAttribute(P, f + 2);
    n.subVectors(b, a).cross(c.clone().sub(a)); const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k]; let s, t, s0, s1, t0, t1;
      if (fitBox) { s = p.x; t = p.y; s0 = bb.min.x; s1 = bb.max.x; t0 = bb.min.y; t1 = bb.max.y; } // Leuchten: immer von vorn/hinten projizieren
      else if (ax >= ay && ax >= az) { s = p.z; t = p.y; s0 = bb.min.z; s1 = bb.max.z; t0 = bb.min.y; t1 = bb.max.y; }
      else if (ay >= az) { s = p.x; t = p.z; s0 = bb.min.x; s1 = bb.max.x; t0 = bb.min.z; t1 = bb.max.z; }
      else { s = p.x; t = p.y; s0 = bb.min.x; s1 = bb.max.x; t0 = bb.min.y; t1 = bb.max.y; }
      if (fitBox && ax > 0.75 * Math.hypot(ax, ay, az)) uv.set([0.004, 0.004], (f + k) * 2); // Seitenflächen der Leuchte: dunkle Gehäusefarbe statt verzogener Textur
      else if (fitBox) uv.set([(s - s0) / Math.max(1e-3, s1 - s0), (t - t0) / Math.max(1e-3, t1 - t0)], (f + k) * 2);
      else uv.set([s / scale, t / scale], (f + k) * 2);
    }
  }
}

// Rad: Felge und Flanke planar zur Achse, Lauffläche zylindrisch
function wheelUV(key, geo, uv, info) {
  const P = geo.attributes.position, { ax, c1, c2, cen, rTire, rRim, amin, amax } = info;
  for (let i = 0; i < P.count; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], d1 = p[c1] - cen[c1], d2 = p[c2] - cen[c2];
    if (key === 'tread') uv.set([(Math.atan2(d2, d1) / (Math.PI * 2) + 0.5), (p[ax] - amin) / Math.max(1e-3, amax - amin)], i * 2);
    else { const R = key === 'rim' ? rRim : rTire; uv.set([0.5 + d1 / (2 * R), 0.5 + d2 / (2 * R)], i * 2); }
  }
}

export function dressCar(obj, mats) {
  obj.updateMatrixWorld(true);
  const bodies = [], wheels = [];
  obj.traverse(o => { if (o.isMesh && o.geometry.attributes.uv) (WHEEL_NAME.test(o.name) ? wheels : bodies).push(o); });
  // Karosserie
  for (const m of bodies) {
    splitMesh(m, (sw, p, n) => {
      if (sw === 'body' || sw === 4 || sw === 7) return 'paint';
      if (sw === 0) return 'grille';
      if (sw === 1 || sw === 2) return 'carbon';
      if (sw === 3) { if (p.z > 170 && p.y < 100) return p.x > 0 ? 'headL' : 'headR'; if (p.z < -175) return 'carbon'; return 'glass'; } // hinten oben = Flügel-Endplatten
      if (sw === 5) return 'lip';
      if (sw === 6) return p.x > 0 ? 'tailL' : 'tailR';
      return 'paint';
    }, (key, geo, uv) => planarUV(geo, uv, key === 'paint' ? 60 : key === 'carbon' || key === 'grille' ? 25 : 80, /^(head|tail)/.test(key)), mats);
  }
  // Räder
  for (const m of wheels) {
    const g = m.geometry; g.computeBoundingBox(); const bb = g.boundingBox, size = bb.getSize(new THREE.Vector3()).toArray();
    const ax = size.indexOf(Math.min(...size)), others = [0, 1, 2].filter(i => i !== ax), cen = bb.getCenter(new THREE.Vector3()).toArray();
    const rTire = Math.max(size[others[0]], size[others[1]]) / 2;
    const info = { ax, c1: others[0], c2: others[1], cen, rTire, rRim: rTire * 0.62, amin: bb.min.toArray()[ax], amax: bb.max.toArray()[ax] };
    const axVec = new THREE.Vector3().setComponent(ax, 1).transformDirection(m.matrixWorld);
    splitMesh(m, (sw, p, n) => {
      if (sw === 3) return 'rim';
      return Math.abs(n.dot(axVec)) > 0.6 ? 'tireSide' : 'tread';
    }, (key, geo, uv) => wheelUV(key, geo, uv, info), mats);
  }
}

// Mittelpunkte der Lichter im Koordinatensystem von `root` (für Glühen, Lichtkegel)
export function lightAnchors(root) {
  root.updateMatrixWorld(true);
  const res = {}, inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || !/^(head|tail)[LR]$/.test(o.name)) return;
    const bb = new THREE.Box3().setFromObject(o).applyMatrix4(inv);
    res[o.name] = { center: bb.getCenter(new THREE.Vector3()), size: bb.getSize(new THREE.Vector3()) };
  });
  return res;
}
