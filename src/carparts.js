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

// Gemeinsamer Helfer: abgerundetes Rechteck
function rrect(x, cx, cy, w, h, r) { x.beginPath(); x.moveTo(cx - w / 2 + r, cy - h / 2); x.lineTo(cx + w / 2 - r, cy - h / 2); x.quadraticCurveTo(cx + w / 2, cy - h / 2, cx + w / 2, cy - h / 2 + r); x.lineTo(cx + w / 2, cy + h / 2 - r); x.quadraticCurveTo(cx + w / 2, cy + h / 2, cx + w / 2 - r, cy + h / 2); x.lineTo(cx - w / 2 + r, cy + h / 2); x.quadraticCurveTo(cx - w / 2, cy + h / 2, cx - w / 2, cy + h / 2 - r); x.lineTo(cx - w / 2, cy - h / 2 + r); x.quadraticCurveTo(cx - w / 2, cy - h / 2, cx - w / 2 + r, cy - h / 2); x.closePath(); }

// Scheinwerfer nach Foto (M4 F82, "Angry Eyes"): dunkles Gehäuse, zwei abgerundet-eckige LED-Ringe,
// durchgehende LED-Leiste oben, LED-Linsen in den Ringen, Lamellen außen, Blinkermodul innen.
// Links in der Textur = innen (zur Fahrzeugmitte), rechts = außen.
export const headTexHD = glow => smoothTex(512, 256, (x, W, H) => {
  const warm = '#fff1d6';
  if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  else {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a2e34'); g.addColorStop(0.5, '#15171b'); g.addColorStop(1, '#0d0e10'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // Chromleiste unten + Glanz auf dem Glas
    x.fillStyle = '#9aa3ad'; x.fillRect(0, H - 22, W, 3);
    const sh = x.createLinearGradient(0, 0, 0, 60); sh.addColorStop(0, 'rgba(255,255,255,0.18)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, 60);
    // Lamellen außen
    for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#3a3f46' : '#5b626b'; x.fillRect(430 + k * 12, 70, 8, 120); }
    // Blinkermodul innen mit waagerechten Streben
    x.fillStyle = '#20242a'; x.fillRect(14, 96, 70, 70);
    for (let k = 0; k < 4; k++) { x.fillStyle = '#7d858f'; x.fillRect(20, 104 + k * 16, 58, 4); }
  }
  // zwei LED-Ringe
  for (const cx of [190, 330]) {
    if (!glow) { // Innenleben: Reflektor + zwei waagerechte LED-Linsen
      x.fillStyle = '#1c1f24'; rrect(x, cx, 130, 112, 132, 40); x.fill();
      for (const yy of [110, 138]) { const lg = x.createLinearGradient(0, yy, 0, yy + 14); lg.addColorStop(0, '#d8dde3'); lg.addColorStop(1, '#5f666f'); x.fillStyle = lg; x.fillRect(cx - 38, yy, 76, 12); }
    } else { x.fillStyle = '#3b3a36'; for (const yy of [110, 138]) x.fillRect(cx - 38, yy, 76, 12); } // Abblendlicht schwach
    x.lineWidth = glow ? 15 : 10; x.strokeStyle = glow ? warm : '#e8ebef'; rrect(x, cx, 130, 112, 132, 40); x.stroke();
  }
  // LED-Leiste oben: läuft über beide Ringe und flacht sie oben ab
  x.lineCap = 'round'; x.lineWidth = glow ? 14 : 9; x.strokeStyle = glow ? warm : '#eef1f4';
  x.beginPath(); x.moveTo(126, 66); x.quadraticCurveTo(260, 52, 420, 58); x.stroke();
});

// Rücklicht nach Foto (M4 GTS): tiefes Rauchrot, oben klarer roter Streifen, glänzend; OLED-Segmente in L-Form.
// Links in der Textur = innen, rechts = außen.
export const tailTexHD = glow => smoothTex(512, 256, (x, W, H) => {
  if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  else {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c2392e'); g.addColorStop(0.28, '#9e2219'); g.addColorStop(0.32, '#5c0d0a'); g.addColorStop(1, '#260505'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // innere Struktur (schwach sichtbar)
    x.strokeStyle = 'rgba(255,90,80,0.18)'; x.lineWidth = 2; for (let yy = 90; yy < H; yy += 12) { x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy - 18); x.stroke(); }
    // Glanzkante oben
    const sh = x.createLinearGradient(0, 0, 0, 40); sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, 40);
  }
  // drei OLED-Paneele in L-Form, je aus feinen Segmenten (außen senkrecht, unten waagerecht nach innen)
  for (let k = 0; k < 3; k++) {
    const ox = 470 - k * 120, top = 70 + k * 6, bot = 210;
    for (let yy = top; yy < bot; yy += 9) { x.fillStyle = glow ? '#ff2a1c' : '#a8221a'; x.fillRect(ox - 14, yy, 14, 6); }
    for (let xx = ox - 26; xx > ox - 110; xx -= 9) { x.fillStyle = glow ? '#ff3a24' : '#9a1e16'; x.fillRect(xx, bot - 14, 6, 14); }
  }
  // Blinker (Euro, orange) innen, dezent
  x.fillStyle = glow ? '#000' : 'rgba(210,120,40,0.55)'; x.fillRect(16, 110, 40, 70);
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

// ---------- Lichter als echte 3D-Teile (statt Textur auf der gewölbten Leuchte) ----------
// Die Teile werden per Strahl auf die Oberfläche der Modell-Leuchte gesetzt und folgen ihrer Wölbung.
export const ledHeadMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xfff1d6, emissiveIntensity: 0.15, roughness: 0.3 });
export const ledDrlMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xfff6e8, emissiveIntensity: 0.15, roughness: 0.3 });
export const ledTailMat = new THREE.MeshStandardMaterial({ color: 0x5a0a08, emissive: 0xff0000, emissiveIntensity: 0.05, roughness: 0.35 });
export const ledBlinkMat = new THREE.MeshStandardMaterial({ color: 0xb8661c, emissive: 0xff8a1a, emissiveIntensity: 0, roughness: 0.35 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 1, roughness: 0.12 });
const reflMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ac, metalness: 0.9, roughness: 0.32 });
const projMat = new THREE.MeshPhysicalMaterial({ color: 0x20262e, metalness: 0.2, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 0.5 });
const roundRect = (w, h, r) => { const S = new THREE.Shape(), x = -w / 2, y = -h / 2; S.moveTo(x + r, y); S.lineTo(x + w - r, y); S.quadraticCurveTo(x + w, y, x + w, y + r); S.lineTo(x + w, y + h - r); S.quadraticCurveTo(x + w, y + h, x + w - r, y + h); S.lineTo(x + r, y + h); S.quadraticCurveTo(x, y + h, x, y + h - r); S.lineTo(x, y + r); S.quadraticCurveTo(x, y, x + r, y); return new THREE.ShapeGeometry(S, 6); };
const lensDark = new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.4, roughness: 0.25 });

function surfaceProbe(mesh) {
  const rc = new THREE.Raycaster();
  return (origin, dir) => { rc.set(origin, dir); const h = rc.intersectObject(mesh, false)[0]; if (!h) return null; const n = h.face.normal.clone().transformDirection(mesh.matrixWorld); if (n.dot(dir) > 0) n.negate(); return { p: h.point, n }; };
}
// Abgerundetes Rechteck als geschlossene Röhre (LED-Ring), in der Ebene u (quer) / v (hoch)
function ringTube(w, h, r, tube) {
  const pts = [], seg = 10;
  const corners = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of corners) for (let k = 0; k <= seg; k++) { const a = a0 + k / seg * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, tube, 6, true);
}
const place = (obj, hit, lift = 0.004) => { obj.position.copy(hit.p).addScaledVector(hit.n, lift); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.n); };

export function addLightModels(root, lights) {
  root.updateMatrixWorld(true);
  const meshes = {}; root.traverse(o => { if (o.isMesh && /^(head|tail)[LR]$/.test(o.name)) meshes[o.name] = o; });
  const G = new THREE.Group(); G.name = 'lights3d'; root.add(G);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const toLocal = h => { h.p.applyMatrix4(inv); h.n.transformDirection(inv); return h; };
  // Scheinwerfer: zwei LED-Ringe mit Projektorlinse, LED-Leiste darüber
  for (const key of ['headL', 'headR']) {
    const m = meshes[key], a = lights[key]; if (!m || !a) continue;
    const probe = surfaceProbe(m), c = a.center, sz = a.size, out = Math.sign(c.z) || 1;
    const hitAt = (z, y) => { const o = new THREE.Vector3(c.x + 2, y, z).applyMatrix4(root.matrixWorld); const h = probe(o, new THREE.Vector3(-1, 0, 0).transformDirection(root.matrixWorld)); return h && toLocal(h); };
    const ringW = sz.z * 0.3, ringH = Math.min(sz.y * 0.62, ringW * 0.85);
    for (const f of [-0.17, 0.17]) { // innen/außen
      const z = c.z + out * f * sz.z, y = c.y - sz.y * 0.05, h = hitAt(z, y); if (!h) continue;
      const ring = new THREE.Mesh(ringTube(ringW, ringH, ringH * 0.38, 0.007), ledHeadMat); place(ring, h, 0.006); G.add(ring);
      // Reflektor-Schale (gebürstetes Chrom) füllt den Ring, darin Projektor mit Glaslinse
      const bowl = new THREE.Mesh(roundRect(ringW * 0.96, ringH * 0.96, ringH * 0.36), reflMat); place(bowl, h, 0.003); G.add(bowl);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(ringH * 0.24, ringH * 0.3, 0.025, 20), chromeMat); place(lens, h, 0.004); lens.rotateX(Math.PI / 2); G.add(lens);
      const proj = new THREE.Mesh(new THREE.SphereGeometry(ringH * 0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), projMat); place(proj, h, 0.012); proj.rotateX(Math.PI / 2); proj.scale.set(1, 0.55, 1); G.add(proj);
    }
    // LED-Leiste: folgt der Oberfläche oberhalb der Ringe
    const pts = [];
    for (let k = 0; k <= 10; k++) { const t = k / 10, z = c.z + out * (-0.36 + 0.78 * t) * sz.z, y = c.y + sz.y * (0.3 - 0.08 * Math.abs(t - 0.45)); const h = hitAt(z, y); if (h) pts.push(h.p.clone().addScaledVector(h.n, 0.006)); }
    if (pts.length > 3) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.006, 6), ledDrlMat));
    // Blinker: schmaler Bernstein-Streifen unten außen
    const bp = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, z = c.z + out * (0.05 + 0.33 * t) * sz.z, y = c.y - sz.y * (0.34 - 0.05 * t); const h = hitAt(z, y); if (h) bp.push(h.p.clone().addScaledVector(h.n, 0.005)); }
    if (bp.length > 3) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bp), 20, 0.005, 6), ledBlinkMat));
  }
  // Rücklichter: drei OLED-Paneele in L-Form aus Segmenten + Blinker
  for (const key of ['tailL', 'tailR']) {
    const m = meshes[key], a = lights[key]; if (!m || !a) continue;
    const probe = surfaceProbe(m), c = a.center, sz = a.size, out = Math.sign(c.z) || 1;
    const hitAt = (z, y) => { const o = new THREE.Vector3(c.x - 2, y, z).applyMatrix4(root.matrixWorld); const h = probe(o, new THREE.Vector3(1, 0, 0).transformDirection(root.matrixWorld)); return h && toLocal(h); };
    // Nach hinten zeigende Glasfläche abtasten und darin die Segmente verteilen
    let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
      const z = c.z - sz.z / 2 + sz.z * i / 24, y = c.y - sz.y / 2 + sz.y * j / 24, h = hitAt(z, y);
      if (h && h.n.x < -0.12) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (z0 > z1) continue;
    const W = z1 - z0, Hh = y1 - y0, zIn = out > 0 ? z0 : z1, zOutE = out > 0 ? z1 : z0;
    // Zwei durchgehende Lichtbänder entlang der Glasfläche, außen senkrecht verbunden (L-Form)
    const band = yy => { const pts = []; for (let k = 0; k <= 14; k++) { const z = zIn + out * W * (0.12 + 0.84 * k / 14), h = hitAt(z, yy); if (h) pts.push(h.p.clone().addScaledVector(h.n, 0.005)); } return pts; };
    const up = band(y0 + Hh * 0.68), lo = band(y0 + Hh * 0.3);
    for (const pts of [up, lo]) if (pts.length > 3) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.007, 6), ledTailMat));
    if (up.length && lo.length) G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([lo[lo.length - 1], up[up.length - 1]]), 4, 0.007, 6), ledTailMat));
    const hb = hitAt(zIn + out * W * 0.08, y0 + Hh * 0.55);
    if (hb) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.006), ledBlinkMat); place(b, hb, 0.004); G.add(b); }
  }
  return G;
}
