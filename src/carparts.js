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

export const headTexHD = glow => smoothTex(256, 128, (x, W, H) => {
  if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
  else { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5a636e'); g.addColorStop(1, '#1e2228'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  // zwei Projektoren mit Leuchtringen
  for (const cx of [72, 180]) {
    if (!glow) { const rg = x.createRadialGradient(cx, 60, 4, cx, 60, 40); rg.addColorStop(0, '#f4f7fb'); rg.addColorStop(0.5, '#7c8794'); rg.addColorStop(1, '#2a2f36'); x.fillStyle = rg; x.beginPath(); x.arc(cx, 60, 38, 0, 7); x.fill(); }
    x.lineWidth = 7; x.strokeStyle = glow ? '#fff6e0' : '#d9e2ec'; x.beginPath(); x.arc(cx, 60, 30, 0, 7); x.stroke();
    x.fillStyle = glow ? '#ffffff' : '#eef3f8'; x.beginPath(); x.arc(cx, 60, 12, 0, 7); x.fill();
  }
  // LED-Tagfahrlicht
  x.lineWidth = 6; x.strokeStyle = glow ? '#dff0ff' : '#b8c7d6'; x.beginPath(); x.moveTo(20, 16); x.quadraticCurveTo(128, 2, 236, 22); x.stroke();
});

export const tailTexHD = glow => smoothTex(256, 128, (x, W, H) => {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, glow ? '#300000' : '#6a1410'); g.addColorStop(1, glow ? '#100000' : '#2a0606'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // Lichtstreifen in L-Form
  x.lineCap = 'round'; x.lineWidth = 10;
  for (let k = 0; k < 3; k++) {
    x.strokeStyle = glow ? 'rgb(255,' + (40 + k * 10) + ',' + (20 + k * 10) + ')' : '#b82a22';
    x.beginPath(); x.moveTo(30 + k * 70, 24); x.lineTo(30 + k * 70, 96); x.lineTo(80 + k * 70, 96); x.stroke();
  }
  if (!glow) { x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(0, 6, W, 8); }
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
  const side = Math.sign(w.piv.position.z) || 1;
  w.spin.traverse(o => { if (o.userData.part) o.visible = false; }); // Modell-Rad des Autos ausblenden
  const s = w.r / wm.radius;
  const make = (names, parent) => {
    const g = new THREE.Group(); g.scale.setScalar(s); g.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; // Felgenfront nach außen, Bremse nach innen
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
