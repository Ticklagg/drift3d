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

  // Arbeitsplatz direkt auf dem Boden: aufgemalte Markierung statt Bühne (das Auto steht auf dem Hallenboden)
  const hz = hazardTex();
  for (const [w, d, x, z] of [[7.4, 0.22, 0, 1.9], [7.4, 0.22, 0, -1.9], [0.22, 4.02, 3.7, 0], [0.22, 4.02, -3.7, 0]]) {
    const t = hz.clone(); t.needsUpdate = true; t.repeat.set(Math.max(w, d) / 1.2, 1); if (d > w) t.rotation = Math.PI / 2;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2 })); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.012, z); G.add(s);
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

  // ---------- Tuning-Werkstatt: Hebebühne, Motor am Montageständer, Reifenregal, Teileregal, Fässer, Kompressor, Neon ----------
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0x8d949c, metalness: 0.7, roughness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24262b, metalness: 0.4, roughness: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc23a2c, metalness: 0.3, roughness: 0.5 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xff6a13, metalness: 0.2, roughness: 0.5 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2a5fa8, metalness: 0.3, roughness: 0.5 });
    const box = (w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; G.add(o); return o; };
    const cyl = (r1, r2, h, m, x, y, z, rx = 0, rz = 0, seg = 16) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; G.add(o); return o; };
    // Zweite Bühne: 2-Säulen-Hebebühne mit Armen und Bodenmarkierung
    const lx = -8.2, lz = 3.6;
    for (const s of [-1, 1]) { box(0.35, 4.2, 0.35, blue, lx + s * 1.6, 2.1, lz); box(0.6, 0.1, 0.6, dark, lx + s * 1.6, 0.05, lz); box(0.9, 0.08, 0.12, metal, lx + s * 1.25, 0.9, lz + 0.5, 0.4 * s); box(0.9, 0.08, 0.12, metal, lx + s * 1.25, 0.9, lz - 0.5, -0.4 * s); }
    box(3.6, 0.18, 0.25, blue, lx, 4.1, lz);
    box(4.4, 0.02, 2.6, new THREE.MeshBasicMaterial({ color: 0xffd400 }), lx, 0.015, lz).scale.set(1, 1, 1);
    box(4.2, 0.025, 2.4, new THREE.MeshLambertMaterial({ color: 0x2c2f35 }), lx, 0.02, lz);
    // Motor auf Montageständer (Reihensechser-Block, Ventildeckel, Krümmer, Turbo)
    const ex = -8.6, ez = -3.4;
    box(0.12, 0.9, 0.12, red, ex, 0.45, ez); box(0.9, 0.08, 0.6, red, ex, 0.04, ez); cyl(0.06, 0.06, 0.5, metal, ex + 0.25, 0.85, ez, 0, Math.PI / 2, 8);
    box(1.2, 0.55, 0.5, dark, ex + 0.95, 0.95, ez); box(1.15, 0.12, 0.38, metal, ex + 0.95, 1.29, ez);
    for (let k = 0; k < 6; k++) cyl(0.03, 0.03, 0.35, metal, ex + 0.5 + k * 0.18, 0.85, ez - 0.32, Math.PI / 2.4, 0, 6);
    const turbo = cyl(0.16, 0.16, 0.18, metal, ex + 1.45, 0.85, ez - 0.5, Math.PI / 2, 0, 18); turbo.scale.set(1, 1, 1);
    // Reifenregal an der rechten Wand
    const rx = 12.2;
    for (const y of [0.6, 1.5, 2.4]) box(0.7, 0.05, 6, metal, rx, y, 0);
    for (const z of [-3, 3]) box(0.06, 2.6, 0.06, metal, rx - 0.33, 1.3, z), box(0.06, 2.6, 0.06, metal, rx + 0.33, 1.3, z);
    const tireG = new THREE.TorusGeometry(0.32, 0.13, 10, 22), tireM = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.9 });
    for (const y of [0.97, 1.87, 2.77]) for (let z = -2.5; z <= 2.5; z += 0.62) { const t = new THREE.Mesh(tireG, tireM); t.position.set(rx, y, z); t.rotation.y = Math.PI / 2; t.castShadow = true; G.add(t); }
    // Teileregal hinten rechts: Kartons, Turbos, Auspuffrohre
    const sx = 8;
    for (const y of [0.4, 1.3, 2.2]) box(4, 0.05, 0.8, metal, sx, y, -8.4);
    for (const x of [-2, 2]) box(0.06, 2.6, 0.8, metal, sx + x, 1.3, -8.4);
    const cardboard = new THREE.MeshLambertMaterial({ color: 0xb48a58 });
    for (let k = 0; k < 6; k++) box(0.55 + (k % 2) * 0.2, 0.4, 0.5, cardboard, sx - 1.5 + k * 0.6, 0.65 + (k > 2 ? 0.9 : 0), -8.4);
    for (let k = 0; k < 3; k++) cyl(0.15, 0.15, 0.2, metal, sx - 1 + k * 0.7, 2.37, -8.4, Math.PI / 2, 0, 18);
    for (let k = 0; k < 3; k++) cyl(0.05, 0.05, 1.8, metal, sx + 0.2, 1.42 + k * 0.08, -8.2 + k * 0.1, 0, Math.PI / 2, 10);
    // Ölfässer und Kompressor
    for (const [x, z, m] of [[10.5, 6.8, red], [11.3, 6.4, blue], [10.9, 7.4, red]]) { cyl(0.32, 0.32, 0.9, m, x, 0.45, z, 0, 0, 18); cyl(0.33, 0.33, 0.04, metal, x, 0.3, z, 0, 0, 18); cyl(0.33, 0.33, 0.04, metal, x, 0.62, z, 0, 0, 18); }
    cyl(0.32, 0.32, 1.2, red, 11.2, 0.55, -6.6, 0, Math.PI / 2, 18); box(0.5, 0.35, 0.35, dark, 11.2, 1.25, -6.6);
    // Werkzeugwagen (rollbar) und Schraubstock an der Werkbank
    const cart = new THREE.Group(); cart.position.set(-3.4, 0, -6.8); G.add(cart);
    for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.55), orange); d.position.y = 0.3 + i * 0.2; cart.add(d); const h = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.03), metal); h.position.set(0, 0.3 + i * 0.2, 0.29); cart.add(h); }
    box(0.25, 0.18, 0.15, dark, -4.6, 1.15, -8.2);
    // Leuchtschrift "TUNING" (glüht im Bloom)
    const neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a13).multiplyScalar(3) });
    const sign = canvasTex(512, 128, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 128); c.font = 'italic 900 96px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#ffb27a'; c.lineWidth = 6; c.strokeText('TUNING', 256, 66); c.fillStyle = '#ff6a13'; c.fillText('TUNING', 256, 66); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: sign, color: new THREE.Color(2.5, 2.5, 2.5), transparent: true, blending: THREE.AdditiveBlending })); sg.position.set(12.95, 4.4, 0); sg.rotation.y = -Math.PI / 2; G.add(sg);
    const nl = new THREE.PointLight(0xff6a13, 8, 9, 2); nl.position.set(12, 4.2, 0); G.add(nl);
    // Hängelampen über den Bühnen
    for (const [x, z] of [[0, 0], [lx, lz]]) { box(0.04, 1.2, 0.04, dark, x, 5.9, z); const shade = cyl(0.05, 0.45, 0.35, dark, x, 5.2, z, 0, 0, 16); const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1dc).multiplyScalar(2) })); bulb.rotation.x = Math.PI / 2; bulb.position.set(x, 5.02, z); G.add(bulb); }
  }
  return {
    group: G,
    // Rollen unter die Hinterachse schieben
    fitCar() {},
    update(dt, wheelSpeed) {
      blades.rotation.x += dt * Math.min(30, wheelSpeed * 0.6 + 0.5);
      monTex.needsUpdate = true;
      glow.intensity = 8 + Math.min(20, wheelSpeed * 0.4);
    }
  };
}
