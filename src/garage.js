// 3D-Garage mit Dyno-Prüfstand. Liegt abseits der Strecke, das Auto wird beim Öffnen hineingestellt.
import * as THREE from 'three';
import { canvasTex, toon } from './gfx.js';

export const GARAGE_POS = new THREE.Vector3(0, 0, -1900);

function hazardTex() {
  const t = canvasTex(128, 32, (x) => { x.fillStyle = '#ffd400'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#16181d'; for (let i = -2; i < 8; i++) { x.beginPath(); x.moveTo(i * 24, 32); x.lineTo(i * 24 + 12, 32); x.lineTo(i * 24 + 44, 0); x.lineTo(i * 24 + 32, 0); x.fill(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function createGarage(scene, dynoCanvas) {
  const G = new THREE.Group(); G.position.copy(GARAGE_POS); scene.add(G);
  const W = 26, D = 18, Hh = 6.5;
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  // Boden: Epoxid mit Fliesenfugen
  const floorTex = canvasTex(256, 256, (x) => {
    x.fillStyle = '#3a3e46'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const v = Math.random() * 0.06; x.fillStyle = `rgba(255,255,255,${v})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
    x.strokeStyle = '#2a2d33'; x.lineWidth = 3; x.strokeRect(0, 0, 256, 256);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(W / 3, D / 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshPhongMaterial({ map: floorTex, shininess: 60, specular: 0x333333 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true; G.add(floor);
  // Wände + Decke (werfen keine Schatten, damit Licht hereinkommt)
  const wallTex = canvasTex(256, 128, (x) => {
    x.fillStyle = '#d9dde3'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#c9ced6'; for (let i = 0; i < 8; i++) x.fillRect(i * 32, 0, 2, 128);
    x.fillStyle = '#23262d'; x.fillRect(0, 96, 256, 32); x.fillStyle = '#ffd400'; x.fillRect(0, 92, 256, 4);
  });
  wallTex.wrapS = THREE.RepeatWrapping; wallTex.repeat.set(6, 1);
  const wallMat = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });
  const mkWall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, Hh), wallMat); m.position.set(x, Hh / 2, z); m.rotation.y = ry; m.receiveShadow = true; G.add(m); return m; };
  mkWall(W, 0, -D / 2, 0); mkWall(W, 0, D / 2, Math.PI); mkWall(D, -W / 2, 0, Math.PI / 2); mkWall(D, W / 2, 0, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), lam(0x2a2d33)); ceil.rotation.x = Math.PI / 2; ceil.position.y = Hh; G.add(ceil);
  // Rolltor an der Rückwand
  const door = canvasTex(256, 192, (x) => { x.fillStyle = '#8d949e'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#7a818b'; for (let i = 0; i < 192; i += 12) x.fillRect(0, i, 256, 3); });
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshLambertMaterial({ map: door })); dm.position.set(-4, 2.5, -D / 2 + 0.02); G.add(dm);
  // Leuchtstreifen an der Decke
  const neon = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const z of [-4, 0, 4]) { const n = new THREE.Mesh(new THREE.BoxGeometry(10, 0.08, 0.3), neon); n.position.set(0, Hh - 0.1, z); G.add(n); }
  const lights = [];
  for (const [x, z] of [[-5, -2], [5, -2], [0, 4]]) { const l = new THREE.PointLight(0xfff1dc, 40, 22, 1.6); l.position.set(x, Hh - 0.6, z); G.add(l); lights.push(l); }
  // Gelbe Akzentleuchte hinter dem Prüfstand
  const glow = new THREE.PointLight(0xffd400, 12, 10, 2); glow.position.set(0, 1.2, -D / 2 + 1); G.add(glow);

  // Dyno-Plattform
  const hz = hazardTex();
  const plat = new THREE.Group(); G.add(plat);
  const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 3.4), new THREE.MeshPhongMaterial({ color: 0x1b1d22, shininess: 30 })); base.position.y = 0.06; base.receiveShadow = true; plat.add(base);
  for (const [w, d, x, z] of [[7.4, 0.25, 0, 1.8], [7.4, 0.25, 0, -1.8], [0.25, 3.85, 3.7, 0], [0.25, 3.85, -3.7, 0]]) {
    const t = hz.clone(); t.needsUpdate = true; t.repeat.set(Math.max(w, d) / 1.2, 1);
    const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.13, d), new THREE.MeshLambertMaterial({ map: t })); s.position.set(x, 0.065, z); if (d > w) t.rotation = Math.PI / 2; plat.add(s);
  }
  // Rollen (werden pro Auto unter die Hinterräder geschoben)
  const rollMat = toon(0x9aa1ab, 0.4), rollers = new THREE.Group(); plat.add(rollers);
  const rollGeo = new THREE.CylinderGeometry(0.2, 0.2, 2.6, 20);
  const rollerMeshes = [];
  for (const dx of [-0.3, 0.3]) {
    const r = new THREE.Mesh(rollGeo, rollMat); r.rotation.x = Math.PI / 2; r.position.set(dx, 0.08, 0); rollers.add(r); rollerMeshes.push(r);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.08, 20), new THREE.MeshBasicMaterial({ color: 0xe0322b })); stripe.position.y = 0.6; r.add(stripe);
  }
  // Abgas-Absaugung hinten
  const hoseMat = lam(0x30333a);
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.6, 12), hoseMat); hose.position.set(-4.4, Hh - 2.3, -1.2); G.add(hose);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 0.5, 14, 1, true), new THREE.MeshLambertMaterial({ color: 0xe0322b, side: THREE.DoubleSide })); funnel.position.set(-4.4, Hh - 4.8, -1.2); G.add(funnel);
  // Lüfter vorne (dreht beim Lauf)
  const fan = new THREE.Group(); fan.position.set(4.8, 0.9, 0); G.add(fan);
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.35, 24, 1, true), new THREE.MeshLambertMaterial({ color: 0x23262d, side: THREE.DoubleSide })); housing.rotation.z = Math.PI / 2; fan.add(housing);
  const blades = new THREE.Group(); fan.add(blades);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.22), lam(0xc9ced6)); b.position.y = 0.36; const h = new THREE.Group(); h.rotation.x = i / 5 * Math.PI * 2; h.add(b); blades.add(h); }
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.6), lam(0x23262d)); stand.position.set(4.8, 0.3, 0); G.add(stand);

  // Monitor mit Live-Diagramm
  const monTex = new THREE.CanvasTexture(dynoCanvas); monTex.colorSpace = THREE.SRGBColorSpace;
  const mon = new THREE.Group(); mon.position.set(4.6, 0, -3.6); mon.rotation.y = -0.5; G.add(mon);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.12), lam(0x23262d)); pole.position.y = 0.9; mon.add(pole);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 0.1), lam(0x111214)); frame.position.y = 2.2; mon.add(frame);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.14), new THREE.MeshBasicMaterial({ map: monTex })); screen.position.set(0, 2.2, 0.06); mon.add(screen);

  // Werkbank, Werkzeugwagen, Reifenstapel, Poster
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 1.1), lam(0x8a5a32)); bench.position.set(-6, 1, -D / 2 + 0.8); bench.castShadow = true; G.add(bench);
  const bLegs = lam(0x23262d); for (const x of [-8.3, -3.7]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 1), bLegs); l.position.set(x, 0.5, -D / 2 + 0.8); G.add(l); }
  const board = canvasTex(256, 128, (x) => { x.fillStyle = '#5f646d'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#3d4148'; for (let i = 0; i < 60; i++) x.fillRect(8 + (i % 15) * 16, 8 + Math.floor(i / 15) * 30, 3, 3); x.fillStyle = '#c9ced6'; for (let i = 0; i < 9; i++) x.fillRect(16 + i * 26, 20, 6, 40 + (i % 3) * 14); x.fillStyle = '#e0322b'; x.fillRect(150, 80, 80, 30); });
  const pb = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.2), new THREE.MeshLambertMaterial({ map: board })); pb.position.set(-6, 2.6, -D / 2 + 0.03); G.add(pb);
  const cab = new THREE.Group(); cab.position.set(-9.5, 0, 3); cab.rotation.y = 0.6; G.add(cab);
  for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.26, 0.7), toon(0xe0322b, 0.3)); d.position.y = 0.35 + i * 0.28; d.castShadow = true; cab.add(d); const h = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.04), lam(0xc9ced6)); h.position.set(0, 0.35 + i * 0.28, 0.37); cab.add(h); }
  const tireGeo = new THREE.TorusGeometry(0.34, 0.15, 10, 20), tireMat = lam(0x15161a);
  for (const [x, z, n] of [[8.5, -6.5, 5], [9.6, -5.6, 3], [-10.5, -5.5, 4]]) for (let i = 0; i < n; i++) { const t = new THREE.Mesh(tireGeo, tireMat); t.rotation.x = Math.PI / 2; t.position.set(x, 0.15 + i * 0.3, z); t.castShadow = true; G.add(t); }
  const poster = (txt, sub, col, x, z, ry) => {
    const t = canvasTex(256, 360, (c) => { c.fillStyle = col; c.fillRect(0, 0, 256, 360); c.fillStyle = '#111'; c.font = 'italic 900 54px sans-serif'; c.textAlign = 'center'; c.fillText(txt, 128, 110); c.font = '700 26px sans-serif'; c.fillText(sub, 128, 160); c.fillRect(30, 200, 196, 8); c.fillRect(60, 230, 136, 8); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.25), new THREE.MeshLambertMaterial({ map: t })); m.position.set(x, 3, z); m.rotation.y = ry; G.add(m);
  };
  poster('DRIFT', 'TEAM 3D', '#ffd400', 3, -D / 2 + 0.03, 0); poster('TUNE', 'GARAGE', '#e0322b', 5.2, -D / 2 + 0.03, 0); poster('GRIP', 'IS A LIE', '#f2f0ea', -W / 2 + 0.03, -3, Math.PI / 2);
  const sign = canvasTex(1024, 128, (c) => { c.fillStyle = '#16181d'; c.fillRect(0, 0, 1024, 128); c.fillStyle = '#ffd400'; c.font = 'italic 900 84px sans-serif'; c.textAlign = 'center'; c.fillText('DRIFT 3D  ·  TUNING & DYNO', 512, 96); });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.25), new THREE.MeshBasicMaterial({ map: sign })); sg.position.set(0, Hh - 1.1, -D / 2 + 0.04); G.add(sg);

  let rollAng = 0;
  return {
    group: G,
    // Rollen unter die Hinterachse schieben
    fitCar(M) { const rw = M.wheels.find(w => !w.front); rollers.position.x = rw ? rw.piv.position.x : -1.5; },
    update(dt, wheelSpeed) {
      rollAng -= wheelSpeed * dt * 1.6; rollerMeshes.forEach(r => r.rotation.y = rollAng);
      blades.rotation.x += dt * Math.min(30, wheelSpeed * 0.6 + 0.5);
      monTex.needsUpdate = true;
      glow.intensity = 8 + Math.min(20, wheelSpeed * 0.4);
    }
  };
}
