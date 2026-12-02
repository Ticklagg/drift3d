// Hochauflösende Licht-Texturen und 3D-Radteile (Felge mit Speichen, Bremsscheibe, Sattel, Federbein)
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

// Rad-Modell "Car wheel with brake disc - Low poly" von MMC Works (CC BY 4.0): Reifen, Felge, Bremsscheibe, Sattel
const WDIR = 'assets/models/wheel/';
let wheelModel = null;
export async function loadWheelModel() {
  if (wheelModel) return wheelModel;
  try {
    const head = await fetch(WDIR + 'wheel.fbx', { method: 'HEAD' }); if (!head.ok) return null;
    const TL = new THREE.TextureLoader(), tex = (f, srgb) => { const t = TL.load(WDIR + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.smooth = true; return t; };
    const rimMat = new THREE.MeshStandardMaterial({ map: tex('wheel-brake-disc_Base_Color.jpg', true), metalnessMap: tex('wheel-brake-disc_Metallic.jpg'), roughnessMap: tex('wheel-brake-disc_roughness.jpg'),
      normalMap: tex('wheel-brake-disc_Normal_DirectX.jpg'), normalScale: new THREE.Vector2(1, -1), metalness: 1, roughness: 1 });
    const tireMat = new THREE.MeshStandardMaterial({ map: tex('tire-low-diffuse.jpg', true), normalMap: tex('tire-low-normal.jpg'), roughness: 0.92, metalness: 0 });
    const mgr = new THREE.LoadingManager(); mgr.setURLModifier(u => /\.(png|jpe?g|tga)$/i.test(u) ? WDIR + 'tire-low-diffuse.jpg' : u);
    const obj = await new FBXLoader(mgr).loadAsync(WDIR + 'wheel.fbx'); obj.updateMatrixWorld(true);
    const parts = {};
    obj.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts[o.name] = g; });
    const bb = new THREE.Box3().setFromBufferAttribute(parts['tire-low'].attributes.position);
    const center = bb.getCenter(new THREE.Vector3()), radius = bb.getSize(new THREE.Vector3()).y / 2;
    for (const g of Object.values(parts)) g.translate(-center.x, -center.y, -center.z);
    wheelModel = { parts, radius, mats: { tire: tireMat, rim: rimMat } };
    return wheelModel;
  } catch (e) { console.warn('Rad-Modell konnte nicht geladen werden', e); return null; }
}

function smoothTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.smooth = true; return t;
}

// Scheinwerfer wie beim M4 (F82): klares Glas, Chrom-Reflektor, zwei weiße LED-Ringe, LED-Leiste oben
export const headTexHD = glow => smoothTex(256, 128, (x, W, H) => {
  if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  else {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#e9eef3'); g.addColorStop(0.45, '#b9c3cd'); g.addColorStop(1, '#7d8893'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(30,34,40,0.55)'; x.fillRect(0, H - 22, W, 22); // dunkle Blende unten
  }
  for (const cx of [74, 182]) {
    if (!glow) { const rg = x.createRadialGradient(cx - 6, 54, 2, cx, 60, 40); rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, '#dfe6ee'); rg.addColorStop(0.8, '#8e99a5'); rg.addColorStop(1, '#5d6772'); x.fillStyle = rg; x.beginPath(); x.arc(cx, 60, 38, 0, 7); x.fill(); }
    // LED-Ring (leicht sechseckig wie beim F82)
    x.lineWidth = glow ? 9 : 6; x.strokeStyle = glow ? '#ffffff' : '#f4f8fc'; x.beginPath();
    for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI * 2 + Math.PI / 6, r = 30; k ? x.lineTo(cx + Math.cos(a) * r, 60 + Math.sin(a) * r * 0.92) : x.moveTo(cx + Math.cos(a) * r, 60 + Math.sin(a) * r * 0.92); }
    x.closePath(); x.stroke();
    x.fillStyle = glow ? '#3a3a3a' : '#fbfdff'; x.beginPath(); x.arc(cx, 60, 13, 0, 7); x.fill(); // Projektorlinse (leuchtet nur schwach)
    if (!glow) { x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(cx - 5, 55, 4, 0, 7); x.fill(); }
  }
  // LED-Augenbraue oben
  x.lineCap = 'round'; x.lineWidth = glow ? 8 : 5; x.strokeStyle = glow ? '#ffffff' : '#ffffff'; x.beginPath(); x.moveTo(26, 16); x.quadraticCurveTo(128, 4, 232, 20); x.stroke();
});

// Rücklicht wie beim GTS: rauchrotes Glas, drei OLED-Paneele in L-Form aus einzelnen Segmenten, oranger Blinker
export const tailTexHD = glow => smoothTex(256, 128, (x, W, H) => {
  if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  else {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5a1210'); g.addColorStop(0.5, '#3a0907'); g.addColorStop(1, '#1e0404'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(20,0,0,0.45)'; x.fillRect(0, 0, W, 10); // dunkle Kante oben
    x.strokeStyle = 'rgba(255,120,110,0.25)'; x.lineWidth = 2; for (let y = 14; y < H; y += 9) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y + 4); x.stroke(); } // Prismenstruktur
  }
  // OLED-Paneele: jedes aus Segmenten, außen heller
  for (let k = 0; k < 3; k++) {
    const ox = 22 + k * 66;
    for (let seg = 0; seg < 7; seg++) { // senkrechter Schenkel
      const bright = glow ? 255 : 150, gg = glow ? 40 + seg * 6 : 30;
      x.fillStyle = 'rgb(' + bright + ',' + gg + ',' + (glow ? 30 : 24) + ')'; x.fillRect(ox, 22 + seg * 10, 10, 8);
    }
    for (let seg = 0; seg < 4; seg++) { x.fillStyle = glow ? 'rgb(255,' + (60 + seg * 10) + ',40)' : 'rgb(160,32,26)'; x.fillRect(ox + 12 + seg * 11, 84, 9, 10); } // waagerechter Schenkel
  }
  // Blinker (orange) und Rückfahrlicht-Fenster
  x.fillStyle = glow ? '#000' : '#b0661c'; x.fillRect(226, 26, 16, 52);
  x.fillStyle = glow ? '#000' : '#9aa0a8'; x.fillRect(226, 84, 16, 14);
  if (!glow) { const sh = x.createLinearGradient(0, 0, W, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, 30); }
});

const discTex = () => smoothTex(128, 128, (x) => {
  const c = 64; x.fillStyle = '#6d7076'; x.beginPath(); x.arc(c, c, 64, 0, 7); x.fill();
  x.strokeStyle = '#8c9097'; x.lineWidth = 2; for (let r = 30; r < 64; r += 5) { x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
  x.fillStyle = '#2a2b2e'; for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, r = 40 + (k % 3) * 7; x.beginPath(); x.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 2.6, 0, 7); x.fill(); }
  x.fillStyle = '#3a3c40'; x.beginPath(); x.arc(c, c, 26, 0, 7); x.fill();
});

const rimMetal = new THREE.MeshPhongMaterial({ color: 0x3c4047, shininess: 90, specular: 0x9aa3ad });
const rimLip = new THREE.MeshPhongMaterial({ color: 0x9aa1aa, shininess: 120, specular: 0xffffff });
const orange = new THREE.MeshPhongMaterial({ color: 0xff6a13, shininess: 60, specular: 0x553322 });
const discMat = new THREE.MeshPhongMaterial({ map: discTex(), shininess: 70, specular: 0x888888 });
const darkMetal = new THREE.MeshPhongMaterial({ color: 0x1e2024, shininess: 40, specular: 0x333333 });
const springMat = new THREE.MeshPhongMaterial({ color: 0xe0322b, shininess: 80, specular: 0x664444 });

// w: { piv, spin, r } – Radträger-Gruppe (lenkt) und Dreh-Gruppe (rotiert um z)
export function addWheelHardware(wheels, wm) {
  for (const w of wheels) {
    if (wm) { addModelWheel(w, wm); continue; }
    const side = Math.sign(w.piv.position.z) || 1, R = w.r, rR = R * 0.64, Wd = 0.24;
    w.spin.traverse(o => { if (o.userData.part === 'rim') o.visible = false; }); // flache Modell-Felge weg
    const spinG = new THREE.Group(), fixG = new THREE.Group(); w.spin.add(spinG); w.piv.add(fixG);
    const zOut = side * Wd * 0.42;
    // Felgenbett und Felgenhorn
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rR, rR, Wd * 0.85, 28, 1, true), rimMetal); barrel.rotation.x = Math.PI / 2; spinG.add(barrel);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rR * 0.97, 0.012, 6, 32), rimLip); lip.position.z = zOut; spinG.add(lip);
    // 5 Doppelspeichen, leicht konkav
    const spokeGeo = new THREE.BoxGeometry(rR * 0.82, 0.03, 0.028);
    for (let k = 0; k < 5; k++) for (const off of [-0.13, 0.13]) {
      const a = k / 5 * Math.PI * 2 + off, s = new THREE.Mesh(spokeGeo, rimMetal);
      s.position.set(Math.cos(a) * rR * 0.5, Math.sin(a) * rR * 0.5, zOut - side * 0.025); s.rotation.set(0, side * 0.12, a); spinG.add(s);
    }
    // Nabe und Zentralmutter
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.05, 14), rimMetal); hub.rotation.x = Math.PI / 2; hub.position.z = zOut - side * 0.04; spinG.add(hub);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 6), orange); nut.rotation.x = Math.PI / 2; nut.position.z = zOut - side * 0.012; spinG.add(nut);
    // Bremsscheibe (dreht mit)
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(rR * 0.86, rR * 0.86, 0.03, 32), [darkMetal, discMat, discMat]); disc.rotation.x = Math.PI / 2; disc.position.z = side * 0.02; spinG.add(disc);
    // Bremssattel (fest, oben hinten)
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.075), orange); cal.position.set(-rR * 0.45, rR * 0.62, side * 0.045); cal.rotation.z = -0.55; fixG.add(cal);
    // Radträger, Querlenker, Dämpfer mit Schraubenfeder
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.06), darkMetal); knuckle.position.set(0, 0, -side * 0.06); fixG.add(knuckle);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.42), darkMetal); arm.position.set(0, -0.08, -side * 0.27); fixG.add(arm);
    const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8), darkMetal); damper.position.set(0, 0.2, -side * 0.14); damper.rotation.x = side * 0.25; fixG.add(damper);
    const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 12; pts.push(new THREE.Vector3(Math.cos(a) * 0.05, -0.13 + t * 0.26, Math.sin(a) * 0.05)); }
    const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.009, 5), springMat); spring.position.copy(damper.position); spring.rotation.copy(damper.rotation); fixG.add(spring);
    for (const m of [barrel, disc, cal, spring]) m.castShadow = true;
  }
}

// Rad-Modell einsetzen: Reifen, Felge und Scheibe drehen sich, Sattel steht; Federbein bleibt
function addModelWheel(w, wm) {
  const side = Math.sign(w.piv.position.z) || 1; w.side = side;
  w.spin.traverse(o => { if (o.userData.part) o.visible = false; }); // Modell-Rad des Autos ausblenden
  const s = w.r / wm.radius;
  const make = (names, parent) => {
    const g = new THREE.Group(); g.scale.setScalar(s); g.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; // Felgenfront nach außen, Bremse nach innen
    g.position.z = -side * 0.045; // etwas nach innen, damit das Rad im Radhaus sitzt
    for (const n of names) { const geo = wm.parts[n]; if (!geo) continue; const m = new THREE.Mesh(geo, n === 'tire-low' ? wm.mats.tire : wm.mats.rim); m.castShadow = m.receiveShadow = true; g.add(m); }
    parent.add(g); return g;
  };
  make(['tire-low', 'wheel-full', 'brake-disc'], w.spin);
  make(['brake-caliper'], w.piv);
  // Federbein
  const fixG = new THREE.Group(); w.piv.add(fixG);
  const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.4, 8), darkMetal); damper.position.set(0, 0.22, -side * 0.15); damper.rotation.x = side * 0.25; fixG.add(damper);
  const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 12; pts.push(new THREE.Vector3(Math.cos(a) * 0.05, -0.13 + t * 0.26, Math.sin(a) * 0.05)); }
  const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.009, 5), springMat); spring.position.copy(damper.position); spring.rotation.copy(damper.rotation); fixG.add(spring);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.42), darkMetal); arm.position.set(0, -0.08, -side * 0.3); fixG.add(arm);
}

// ---------- Innenraum: Wanne, Armaturenbrett, Lenkrad, Schalensitze mit Gurten, Mittelkonsole, Käfig ----------
const intDark = new THREE.MeshLambertMaterial({ color: 0x141518 });
const intShell = new THREE.MeshLambertMaterial({ color: 0x0c0d0f, side: THREE.BackSide });
const intSeat = new THREE.MeshPhongMaterial({ color: 0x1c1d21, shininess: 20 });
const intAlc = new THREE.MeshLambertMaterial({ color: 0x2a2b30 });
const cageMat = new THREE.MeshPhongMaterial({ color: 0xff6a13, shininess: 70, specular: 0x553322 });
const beltMat = new THREE.MeshLambertMaterial({ color: 0xff6a13 });
const screenMat = new THREE.MeshBasicMaterial({ color: 0x23344a });

// Fahrgastzelle im Karosserie-Koordinatensystem (x nach vorn, y hoch, z quer); Werte für den M4
export const M4_CABIN = { front: 0.55, back: -0.95, floor: 0.36, belt: 0.93, roof: 1.27, hw: 0.64 };
export function addInterior(body, C = M4_CABIN) {
  const G = new THREE.Group(); G.name = 'interior'; body.add(G);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); G.add(m); return m; };
  const len = C.front - C.back, cxm = (C.front + C.back) / 2;
  // dunkle Innenschale: man sieht nicht mehr durchs ganze Auto
  // Seitenprofil wie die Dachlinie (Scheiben vorn/hinten schräg), quer extrudiert
  const prof = new THREE.Shape([new THREE.Vector2(C.back, C.floor), new THREE.Vector2(C.front, C.floor), new THREE.Vector2(C.front, C.belt - 0.02),
    new THREE.Vector2(C.front - 0.62, C.roof - 0.04), new THREE.Vector2(C.back + 0.55, C.roof - 0.04), new THREE.Vector2(C.back, C.belt - 0.02)]);
  const shellGeo = new THREE.ExtrudeGeometry(prof, { depth: C.hw * 1.9, bevelEnabled: false }); shellGeo.translate(0, 0, -C.hw * 0.95);
  add(shellGeo, intShell, 0, 0, 0);
  // Armaturenbrett mit Display
  add(new THREE.BoxGeometry(0.3, 0.16, C.hw * 1.9), intDark, C.front - 0.12, C.belt - 0.04, 0);
  add(new THREE.BoxGeometry(0.02, 0.08, 0.2), screenMat, C.front - 0.28, C.belt + 0.06, 0, 0, 0, -0.25);
  // Lenkrad (Linkslenker: Fahrer auf +z)
  const dz = C.hw * 0.5, wx = C.front - 0.42, wy = C.belt - 0.02;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), intAlc); wheel.position.set(wx, wy, dz); wheel.rotation.set(0, Math.PI / 2, 0); wheel.rotateX(-0.3); G.add(wheel);
  add(new THREE.BoxGeometry(0.03, 0.03, 0.3), intAlc, wx, wy, dz);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.3, 8), intDark, wx + 0.14, wy - 0.05, dz, 0, 0, Math.PI / 2 - 0.3);
  // Mittelkonsole
  add(new THREE.BoxGeometry(0.6, 0.16, 0.2), intDark, C.front - 0.5, C.floor + 0.1, 0);
  // Schalensitze mit orangen Gurten
  const sx = C.front - 0.95;
  for (const sz of [dz, -dz]) {
    add(new THREE.BoxGeometry(0.44, 0.1, 0.42), intSeat, sx, C.floor + 0.12, sz);
    add(new THREE.BoxGeometry(0.1, 0.6, 0.44), intSeat, sx - 0.24, C.floor + 0.44, sz, 0, 0, 0.16);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.4, 0.14, 0.05), intSeat, sx - 0.02, C.floor + 0.2, sz + s * 0.21);
    for (const s of [-0.09, 0.09]) add(new THREE.BoxGeometry(0.02, 0.48, 0.045), beltMat, sx - 0.17, C.floor + 0.42, sz + s, 0, 0, 0.16);
  }
  // Käfig direkt hinter den Sitzen (orange, wie beim GTS)
  const roofAt = x => { const x0 = C.back, x1 = C.back + 0.55, x2 = C.front - 0.62; if (x >= x1 && x <= x2) return C.roof - 0.04; if (x < x1) return C.belt + (C.roof - 0.04 - C.belt) * Math.max(0, (x - x0) / (x1 - x0)); return C.belt + (C.roof - 0.04 - C.belt) * Math.max(0, (C.front - x) / (C.front - x2)); };
  const hx = sx - 0.3, r = 0.024, top = roofAt(hx) - 0.06, low = C.floor + 0.02, wz = C.hw * 0.88;
  const hoop = [new THREE.Vector3(hx, low, -wz), new THREE.Vector3(hx, top - 0.06, -wz), new THREE.Vector3(hx, top, -wz * 0.6), new THREE.Vector3(hx, top, wz * 0.6), new THREE.Vector3(hx, top - 0.06, wz), new THREE.Vector3(hx, low, wz)];
  G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoop, false, 'catmullrom', 0.1), 40, r, 6), cageMat));
  G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(hx, top - 0.03, wz * 0.7), new THREE.Vector3(hx, low + 0.05, -wz * 0.8)]), 4, r * 0.9, 6), cageMat));
  for (const s of [-1, 1]) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(hx, top - 0.04, s * wz * 0.7), new THREE.Vector3(C.back + 0.15, C.belt - 0.1, s * wz * 0.7)]), 4, r * 0.9, 6), cageMat));
}
