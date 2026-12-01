// Low-Poly-Wald: gestufte Tannen, kahle Kiefern, Baumstümpfe, umgefallene Stämme. Laub wiegt im Wind.
import * as THREE from 'three';
import { needleTex, barkTex } from './ps1tex.js';

export const WIND = { value: 0 };

// Deterministischer Zufall, damit Varianten bei jedem Laden gleich aussehen
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Mehrere Geometrien (mit Matrix) zu einer flach schattierten Geometrie zusammenfügen
function merge(parts) {
  const pos = [], uv = [];
  for (const [g, m] of parts) {
    const ng = g.index ? g.toNonIndexed() : g.clone(); ng.applyMatrix4(m); pos.push(...ng.attributes.position.array);
    if (ng.attributes.uv) uv.push(...ng.attributes.uv.array); else for (let i = 0; i < ng.attributes.position.count; i++) uv.push(0, 0);
    ng.dispose(); g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.computeVertexNormals();
  return out;
}
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// Kegel mit ausgefranstem Rand: Randpunkte zufällig nach außen/unten gezogen
function jaggedCone(r, h, seg, R) {
  const g = new THREE.ConeGeometry(r, h, seg, 1, false), p = g.attributes.position, j = {};
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > -h / 2 + 1e-3) continue;
    const ang = Math.round(Math.atan2(p.getZ(i), p.getX(i)) * 100), k = j[ang] || (j[ang] = [1 + (R() - 0.3) * 0.25, R() * 0.35]);
    if (Math.hypot(p.getX(i), p.getZ(i)) < 1e-4) continue; // Mittelpunkt des Bodens
    p.setXYZ(i, p.getX(i) * k[0], y - k[1] * h * 0.3, p.getZ(i) * k[0]);
  }
  return g;
}

function pineVariant(seed) {
  const R = rng(seed), tiers = 4 + Math.floor(R() * 2), H = 8 + R() * 3, base = 1.3, tierH = (H - base) / (tiers + 0.6), Rad = 2.4 + R() * 0.5;
  const fol = [];
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, r = Rad * (1 - t * 0.72), h = tierH * 1.55;
    fol.push([jaggedCone(r, h, 6 + Math.floor(R() * 2), R), M(0, base + i * tierH + h / 2, 0, 0, R() * 6)]);
  }
  fol.push([jaggedCone(Rad * 0.24, tierH * 1.6, 5, R), M(0, base + tiers * tierH + tierH * 0.5, 0, 0, R() * 6)]);
  const trunk = merge([[new THREE.CylinderGeometry(0.16, 0.32, H * 0.75, 5), M(0, H * 0.375, 0)]]);
  return { fol: merge(fol), trunk };
}

function deadPine(seed) {
  const R = rng(seed), H = 15 + R() * 6, fol = [], tr = [[new THREE.CylinderGeometry(0.1, 0.3, H, 5), M(0, H / 2, 0)]];
  const n = 4 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const y = H * (0.4 + 0.55 * R()), a = R() * Math.PI * 2, len = 1 + R() * 1.2;
    // Zweig: dünner Stab schräg nach außen, daran ein hängendes Nadelbüschel
    tr.push([new THREE.BoxGeometry(len, 0.07, 0.07), M(Math.cos(a) * len / 2, y, Math.sin(a) * len / 2, 0, -a, 0.35)]);
    fol.push([new THREE.ConeGeometry(0.45 + R() * 0.25, 1.4 + R() * 0.8, 4), M(Math.cos(a) * len * 0.85, y - 0.1, Math.sin(a) * len * 0.85, 0, -a, -1.2 - R() * 0.4)]);
  }
  fol.push([new THREE.ConeGeometry(0.35, 1.3, 4), M(0, H + 0.3, 0)]);
  return { fol: merge(fol), trunk: merge(tr) };
}

const stumpGeo = () => merge([[new THREE.CylinderGeometry(0.3, 0.42, 0.9, 6), M(0, 0.45, 0)], [new THREE.CylinderGeometry(0.08, 0.1, 0.5, 4), M(0.12, 1.0, 0, 0, 0, 0.25)]]);
const logGeo = () => merge([[new THREE.CylinderGeometry(0.26, 0.34, 7, 6), M(0, 0.32, 0, 0, 0, Math.PI / 2)], [new THREE.BoxGeometry(0.9, 0.06, 0.06), M(-1, 0.65, 0.2, 0, 0.6, 0.7)], [new THREE.BoxGeometry(0.7, 0.06, 0.06), M(1.6, 0.6, -0.2, 0, -0.8, 0.6)]]);

// Wind: Laub schwingt, je höher desto mehr
function windify(mat, amt) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = WIND;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
    float hh = max(0.0, transformed.y);
    transformed.x += sin(uTime * 1.3 + ph) * ${amt.toFixed(4)} * hh * hh;
    transformed.z += cos(uTime * 1.1 + ph * 1.3) * ${(amt * 0.6).toFixed(4)} * hh * hh;
    #endif`);
  };
  mat.customProgramCacheKey = () => 'wind' + amt;
  return mat;
}
export const folMat = windify(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, map: needleTex() }), 0.0012);
export const trunkMat = windify(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, map: barkTex() }), 0.0005);

// Geometrien einmal bauen und für alle Strecken wiederverwenden
let GEO = null;
function geos() {
  if (GEO) return GEO;
  GEO = { pines: [pineVariant(11), pineVariant(23), pineVariant(37)], dead: [deadPine(5), deadPine(9)], stump: stumpGeo(), log: logGeo() };
  return GEO;
}
export const TREE_SHARED = new Set();

const folCol = (C, R) => R() < 0.75 ? C.setHSL(0.09 + R() * 0.07, 0.55 + R() * 0.15, 0.3 + R() * 0.1) : C.setHSL(0.16 + R() * 0.05, 0.5, 0.36 + R() * 0.07);
const trunkCol = (C, R) => C.setHSL(0.025 + R() * 0.035, 0.68, 0.36 + R() * 0.08);

// spots: [[x, z], ...] freie Plätze neben der Strecke
export function addForest(TG, spots, seed = 1) {
  const G = geos(), R = rng(seed + spots.length), groups = {};
  const put = (key, geo, mat, item) => { (groups[key] || (groups[key] = { geo, mat, items: [] })).items.push(item); };
  for (const [x, z, y = 0] of spots) {
    const r = R(), rot = R() * Math.PI * 2;
    if (r < 0.7) { const v = Math.floor(R() * 3), s = 0.7 + R() * 0.6; put('pf' + v, G.pines[v].fol, folMat, { x, y, z, rot, s, col: 'f' }); put('pt' + v, G.pines[v].trunk, trunkMat, { x, y, z, rot, s, col: 't' }); }
    else if (r < 0.82) { const v = Math.floor(R() * 2), s = 0.85 + R() * 0.3; put('df' + v, G.dead[v].fol, folMat, { x, y, z, rot, s, col: 'f' }); put('dt' + v, G.dead[v].trunk, trunkMat, { x, y, z, rot, s, col: 't' }); }
    else if (r < 0.92) put('st', G.stump, trunkMat, { x, y, z, rot, s: 0.8 + R() * 0.5, col: 't' });
    else put('lg', G.log, trunkMat, { x, y, z, rot, s: 0.8 + R() * 0.4, col: 't' });
  }
  const d = new THREE.Object3D(), C = new THREE.Color();
  for (const g of Object.values(groups)) {
    const im = new THREE.InstancedMesh(g.geo, g.mat, g.items.length);
    // Farben paarweise gleich halten: gleicher Zufall pro Baum über Position
    g.items.forEach((it, k) => {
      d.position.set(it.x, it.y || 0, it.z); d.rotation.set(0, it.rot, 0); d.scale.setScalar(it.s); d.updateMatrix(); im.setMatrixAt(k, d.matrix);
      const RR = rng(Math.floor(it.x * 73 + it.z * 31) + (it.col === 'f' ? 7 : 3));
      im.setColorAt(k, it.col === 'f' ? folCol(C, RR) : trunkCol(C, RR));
    });
    im.castShadow = true; im.receiveShadow = true; im.userData.keepGeo = true; TG.add(im);
  }
}
