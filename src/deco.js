// Deko an der Strecke: Kurvenpfeile, Werbetafeln, Strohballen, Pylonen, Zelte, Fahnen, Streckenposten, Bauernhöfe
import * as THREE from 'three';
import { pix, chevronTex, signTex, hayTex, woodTex, roofTex, metalTex } from './ps1tex.js';

const lam = o => new THREE.MeshLambertMaterial(o);
const chevMat = lam({ map: chevronTex() });
const chevMatR = lam({ map: (() => { const t = chevronTex(); t.repeat.x = -1; t.offset.x = 1; return t; })() });
const postMat = lam({ map: metalTex() });
const hayMat = lam({ map: hayTex() });
const woodMat = lam({ map: woodTex() });
const barnRoof = lam({ map: roofTex() });
const coneMat = lam({ map: pix(8, 16, (x, W, H) => { x.fillStyle = '#ff6a13'; x.fillRect(0, 0, W, H); x.fillStyle = '#f2f0ea'; x.fillRect(0, 5, W, 2); x.fillRect(0, 10, W, 2); }, [1, 1], 1, 0) });
const tentMat = lam({ map: pix(16, 16, (x, W, H) => { for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#f2f0ea' : '#1f6fe0'; x.fillRect(i * 4, 0, 4, H); } }), side: THREE.DoubleSide });
const hutMat = lam({ map: pix(16, 16, (x, W, H) => { x.fillStyle = '#e8e6de'; x.fillRect(0, 0, W, H); x.fillStyle = '#2a2b30'; x.fillRect(4, 4, 8, 5); x.fillStyle = '#e0322b'; x.fillRect(0, 13, W, 3); }, [1, 1], 1, 0, [1, 1], 1, 0) });
const SPONSORS = [['TURBO OIL', '#16181d', '#ffd400'], ['DRIFT KING', '#e0322b', '#f2f0ea'], ['NITRO', '#1f6fe0', '#f2f0ea'], ['SPEED SHOP', '#f2f0ea', '#16181d'], ['GRIP TYRES', '#2fbf71', '#16181d'], ['JDM GARAGE', '#ff6a13', '#16181d']];
const signMats = SPONSORS.map(([t, bg, fg]) => lam({ map: signTex(t, bg, fg, 64, 16) }));
export const DECO_SHARED = new Set([chevMat, chevMatR, postMat, hayMat, woodMat, barnRoof, coneMat, tentMat, hutMat, ...signMats]);

function add(grp, geo, mat, x, y, z, ry = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; }

export function addDeco(TG, tr, hAt) {
  const { T, N, NRM, WALL, TW } = tr, G = new THREE.Group(); TG.add(G);
  const tang = i => { const a = T[(i - 3 + N) % N], b = T[(i + 3) % N]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const free = (x, z, min) => tr.nearest(x, z).d > min;
  // Kurvenpfeile an der Außenseite enger Kurven
  const board = new THREE.BoxGeometry(0.12, 1.1, 2.2), post = new THREE.BoxGeometry(0.12, 1.2, 0.12);
  let last = -99;
  for (let i = 0; i < N; i++) {
    let d = tang((i + 6) % N) - tang((i - 6 + N) % N); d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < 0.42 || i - last < 5) continue; last = i;
    const side = d > 0 ? -1 : 1, n = NRM[i], x = T[i][0] + n[0] * side * (WALL + 1.2), z = T[i][1] + n[1] * side * (WALL + 1.2);
    if (!free(x, z, WALL + 0.5)) continue;
    const ry = -Math.atan2(n[1], n[0]);
    const mats = [chevMat, chevMat, postMat, postMat, postMat, postMat];
    const flip = (d > 0) !== (side > 0); mats[0] = mats[1] = flip ? chevMatR : chevMat;
    add(G, board, mats, x, 1.65, z, ry);
    for (const o of [-0.8, 0.8]) { const tx = -n[1] * o, tz = n[0] * o; add(G, post, postMat, x + tx, 0.6, z + tz, ry); }
  }
  // Werbetafeln auf Geraden
  const bb = new THREE.BoxGeometry(0.25, 3, 9), leg = new THREE.BoxGeometry(0.25, 2.6, 0.25);
  let k = 0, acc = 0;
  for (let i = 0; i < N; i += 2) {
    let d = tang((i + 8) % N) - tang((i - 8 + N) % N); d = Math.atan2(Math.sin(d), Math.cos(d));
    acc += 5; if (Math.abs(d) > 0.15 || acc < 90) continue; acc = 0;
    const side = k % 2 ? 1 : -1, n = NRM[i], x = T[i][0] + n[0] * side * (WALL + 7), z = T[i][1] + n[1] * side * (WALL + 7);
    if (!free(x, z, WALL + 5)) continue;
    const ry = -Math.atan2(n[1], n[0]), m = signMats[k++ % signMats.length];
    add(G, bb, [m, m, postMat, postMat, postMat, postMat], x, 4.1, z, ry);
    for (const o of [-3.5, 3.5]) add(G, leg, postMat, x - n[1] * o, 1.3, z + n[0] * o, ry);
  }
  // Strohballen-Stapel und Streckenposten
  const hay = new THREE.BoxGeometry(1.3, 0.8, 0.8), hut = new THREE.BoxGeometry(2.2, 2.2, 2.2), hutRoof = new THREE.BoxGeometry(2.8, 0.15, 2.8);
  for (let i = 9; i < N; i += 37) {
    const side = (i / 37 | 0) % 2 ? 1 : -1, n = NRM[i], x = T[i][0] + n[0] * side * (WALL + 3.5), z = T[i][1] + n[1] * side * (WALL + 3.5);
    if (!free(x, z, WALL + 2)) continue;
    const ry = -Math.atan2(n[1], n[0]);
    if ((i / 37 | 0) % 3 === 0) { add(G, hut, hutMat, x, 1.1, z, ry); add(G, hutRoof, woodMat, x, 2.3, z, ry); }
    else for (let a = 0; a < 3; a++) add(G, hay, hayMat, x - n[1] * (a - 1) * 1.35, 0.4 + (a === 1 ? 0.8 : 0) * 0, z + n[0] * (a - 1) * 1.35, ry), a === 1 && add(G, hay, hayMat, x, 1.2, z, ry);
  }
  // Pylonen an der Start-Geraden
  const cone = new THREE.ConeGeometry(0.22, 0.6, 6);
  for (let i = 2; i < 30; i += 3) for (const s of [1, -1]) { const n = NRM[i]; add(G, cone, coneMat, T[i][0] + n[0] * s * (TW / 2 + 2.6), 0.33, T[i][1] + n[1] * s * (TW / 2 + 2.6), 0, false); }
  // Fahnen am Start
  const flagPole = new THREE.CylinderGeometry(0.05, 0.05, 6, 5), flagGeo = new THREE.PlaneGeometry(1.6, 1);
  const flagCols = ['#ffd400', '#e0322b', '#1f6fe0', '#f2f0ea'];
  for (let f = 0; f < 6; f++) {
    const i = (N - 8 + f * 3) % N, n = NRM[i], s = f % 2 ? 1 : -1, x = T[i][0] + n[0] * s * (WALL + 2), z = T[i][1] + n[1] * s * (WALL + 2);
    if (!free(x, z, WALL + 1)) continue;
    add(G, flagPole, postMat, x, 3, z, 0, false);
    const fm = add(G, flagGeo, lam({ color: flagCols[f % 4], side: THREE.DoubleSide }), x + 0.8, 5.4, z, tang(i), false);
    fm.userData.flag = true;
  }
  // Boxenzelte hinter dem Start (gegenüber der Tribüne)
  {
    const a = T[0], n = NRM[0], tA = tang(2);
    for (let t = 0; t < 3; t++) {
      const along = 12 + t * 8, x = a[0] + Math.cos(tA) * along + n[0] * (WALL + 8), z = a[1] + Math.sin(tA) * along + n[1] * (WALL + 8);
      if (!free(x, z, WALL + 5)) continue;
      add(G, new THREE.ConeGeometry(4, 2, 4, 1, true), tentMat, x, 3.6, z, Math.PI / 4 - tA);
      for (const [ox, oz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) add(G, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 4), postMat, x + ox * Math.cos(tA) - oz * Math.sin(tA), 1.3, z + ox * Math.sin(tA) + oz * Math.cos(tA), 0, false);
    }
  }
  // Bauernhöfe auf den Hügeln
  const barn = new THREE.BoxGeometry(10, 5, 7), barnTop = new THREE.ConeGeometry(6.4, 3.4, 4, 1);
  const cx = (tr.bb[0] + tr.bb[2]) / 2, cz = (tr.bb[1] + tr.bb[3]) / 2, R = Math.max(tr.bb[2] - tr.bb[0], tr.bb[3] - tr.bb[1]) / 2 + 200;
  for (let b = 0; b < 7; b++) {
    const ang = b / 7 * Math.PI * 2 + 0.4, x = cx + Math.cos(ang) * (R + (b % 3) * 60), z = cz + Math.sin(ang) * (R + (b % 3) * 60);
    if (!free(x, z, WALL + 60)) continue;
    const y = hAt(x, z), ry = ang * 2;
    add(G, barn, woodMat, x, y + 2.3, z, ry);
    const top = add(G, barnTop, barnRoof, x, y + 6.4, z, ry + Math.PI / 4); top.scale.set(1.15, 1, 0.8);
  }
  TG.userData.flags = G.children.filter(o => o.userData.flag);
}
