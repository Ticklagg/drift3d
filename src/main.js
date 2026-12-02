// Drift 3D – Einstiegspunkt: verbindet Welt, Physik, Eingabe, Sound, Garage und Menü
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PRESETS, Track, store } from './track.js';
import { Car, Score, DEF, WHEELBASE, SETUP_DEF, SETUP_INFO } from './physics.js';
import { createWorld, buildTrack } from './world.js';
import { CARS, COLORS, buildCar, tailMat, loadCarModel } from './cars.js';
import { outlines } from './gfx.js';
import { Input, ACTIONS, PAD_NAMES, keyName } from './input.js';
import { Sound } from './audio.js';
import { createEditor } from './editor.js';
import { ratedHp, dynoCurve, curvePeaks, drawDyno } from './tuning.js';
import { PARTS, GROUPS, computeStats, SETUP_NEEDS, NEED_NAMES } from './parts.js';
import { createGarage, GARAGE_POS } from './garage.js';
import { WIND } from './trees.js';
import { Drivetrain } from './drivetrain.js';
import { ledHeadMat, ledDrlMat, ledTailMat } from './carparts.js';
import { inZone } from './zones.js';
import { createRace, PEN } from './race.js';
import { retroTextures, RETRO } from './retro.js';

const $ = id => document.getElementById(id);
const game = $('game');
const native = window.driftNative || null; // von Electron (preload) gesetzt
const isTouch = matchMedia('(pointer:coarse)').matches;
if (isTouch) game.classList.add('touch');
const fmtN = n => Math.round(n).toLocaleString('de-DE');

// ---------- Renderer & Szene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Filmische Tonwerte: weichere Lichter, weniger knallige Farben
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.domElement.className = 'gl';
game.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1500);
const world = createWorld(scene);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6; }
// Nachbearbeitung: Bloom (Glühen heller Lichter) + leichte Entsättigung + Tonwerte
const composer = new EffectComposer(renderer);
// Szene zuerst in ein eigenes Ziel mit Tiefe rendern, daraus Konturlinien berechnen
const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
sceneRT.depthTexture = new THREE.DepthTexture(4, 4); sceneRT.depthTexture.type = THREE.UnsignedIntType;
const edgePass = new ShaderPass({
  uniforms: { tColor: { value: sceneRT.texture }, tDepth: { value: sceneRT.depthTexture }, res: { value: new THREE.Vector2(4, 4) }, near: { value: camera.near }, far: { value: camera.far }, strength: { value: 1 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: `uniform sampler2D tColor,tDepth;uniform vec2 res;uniform float near,far,strength;varying vec2 vUv;
  // 1/Tiefe ist auf Ebenen linear im Bild: der Laplace-Wert ist dort 0, an Kanten und Silhouetten groß
  float iz(vec2 uv){float d=texture2D(tDepth,uv).x;float z=d*2.0-1.0;float lin=2.0*near*far/(far+near-z*(far-near));return 1.0/lin;}
  void main(){vec4 col=texture2D(tColor,vUv);vec2 px=1.0/res;
    float c=iz(vUv);float l=iz(vUv-vec2(px.x,0.0)),r=iz(vUv+vec2(px.x,0.0)),u=iz(vUv+vec2(0.0,px.y)),d=iz(vUv-vec2(0.0,px.y));
    float lap=abs(l+r+u+d-4.0*c)/max(c,1e-6);
    float e=smoothstep(0.05,0.16,lap)*strength;
    float dist=1.0/max(c,1e-6); e*=1.0-smoothstep(70.0,260.0,dist); // weit weg: Kontur blendet aus
    vec3 ink=col.rgb*0.28+vec3(0.01,0.012,0.02); // Kontur = dunklere Eigenfarbe
    gl_FragColor=vec4(mix(col.rgb,ink,e),col.a);}`
});
edgePass.uniforms.tColor.value = sceneRT.texture; edgePass.uniforms.tDepth.value = sceneRT.depthTexture; // ShaderPass klont Uniforms, daher echte Ziele neu setzen
composer.addPass(edgePass);
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.35, 0.18, 2.6) // nur kleiner Lichthof um die Lampen;
composer.addPass(bloom);
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, sat: { value: 0.8 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'uniform sampler2D tDiffuse;uniform float sat;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));c.rgb=mix(vec3(l),c.rgb,sat);gl_FragColor=c;}'
});
composer.addPass(gradePass);
composer.addPass(new OutputPass());
const dynoCv = $('dyno');
const garage = createGarage(scene, dynoCv);

// ---------- Zustand ----------
let custom = store.get('tracks', []);
const allTracks = () => PRESETS.concat(custom);
const settings = Object.assign({ vol: 0.6, gfxHi: !isTouch, outlines: true, cam: 0, tod: 0 }, store.get('settings', {}));
let todCur = settings.tod;
if (settings.retro === undefined) settings.retro = true;
RETRO.on = false; // kein Pixel-Look mehr
const lapBest = store.get('laps', {});
// Testmodus: localhost:8123/?dev gibt unendlich Münzen nur für diese Sitzung (wird nicht gespeichert)
const DEV = new URLSearchParams(location.search).has('dev');
if (DEV) window.__dbg = { camera, scene: typeof scene !== 'undefined' ? scene : null };
let coins = DEV ? 999999999 : store.get('coins', 500);
const owned = new Set([...store.get('owned', []), ...CARS.filter(c => !c.price).map(c => c.name)]);
const drive = new Drivetrain();
const partsState = store.get('parts', {}); // { Auto: { inst: {teil: stufe}, own: {teil: [stufen]} } }
let track, TG;
const car = new Car();
{ const t = store.get('tuning', {}); if (t.assist != null) car.P.assist = t.assist; } // nur die Fahrhilfe ist frei einstellbar
const score = new Score(); score.best = store.get('best', 0);
const race = createRace({ scene, track: () => track, TG: () => TG, car, score, sound: { blip: k => sound.blip(k) }, toast: m => toast(m), big: (a, b) => big(a, b),
  onClip: (cl, cov, pts) => { score.combo += pts; toast('Clip ' + cl.kind + '  ' + Math.round(cov * 100) + '%  +' + pts); sound.blip('bank'); } });
if (DEV) { Object.assign(window.__dbg, { car, race, score }); Object.defineProperties(window.__dbg, { track: { get: () => track }, TG: { get: () => TG } }); }
const input = new Input(game, store.get('controls', null));
const saveControls = () => store.set('controls', input.cfg);
const sound = new Sound(); sound.setVolume(settings.vol);
function addCoins(n) { coins += n; if (DEV) coins = 999999999; else store.set('coins', coins); $('gCoins').textContent = $('mCoins').textContent = fmtN(coins); }

// ---------- Autos ----------
const carGroup = new THREE.Group(); scene.add(carGroup);
// Scheinwerfer (nachts an)
const headL = new THREE.SpotLight(0xfff1d6, 0, 70, 0.55, 0.55, 1.2); headL.position.set(2.0, 0.85, 0);
headL.target.position.set(22, 0, 0); carGroup.add(headL, headL.target);
const glowT = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv); })();
const glowSprite = (col, x, y, z, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); sp.position.set(x, y, z); sp.scale.setScalar(s); carGroup.add(sp); return sp; };
const L2 = CARS[0].len / 2;
const headGlow = [-0.66, 0.66].map(z => glowSprite(0xfff2d0, L2 + 0.02, 0.68, z, 0.9));
const tailGlow = [-0.7, 0.7].map(z => glowSprite(0xff2a1a, -L2 - 0.02, 0.82, z, 0.75));
const revGlow = [-0.45, 0.45].map(z => glowSprite(0xffffff, -L2 - 0.02, 0.55, z, 0.4));
const brakeL = new THREE.PointLight(0xff2010, 0, 3.5, 2); brakeL.position.set(-L2 - 1.2, 0.25, 0); // leuchtet nur den Boden hinter dem Auto an carGroup.add(brakeL);
const flames = [0, 1, 2, 3].map(i => { const sp = glowSprite(i % 2 ? 0xff7a1a : 0x6fa8ff, -L2 - 0.15, 0.36, i < 2 ? -0.24 : 0.24, 0.5); sp.userData.t = 0; return sp; });
function flame(big) { for (const f of flames) if (Math.random() < 0.8) { f.userData.t = 0.06 + Math.random() * (big ? 0.12 : 0.07); f.scale.setScalar((big ? 0.8 : 0.5) + Math.random() * 0.4); } }
sound.onPop = () => { if (!paused) flame(false); };
let lightsOn = false;
const susp = { p: 0, vp: 0, r: 0, vr: 0, y: 0, vy: 0 };
const paint = store.get('paint', {});
// Frontlippe: Orange (Werk), in Lackfarbe oder Carbon
const LIPS = [['orange', 'Orange'], ['paint', 'Lackfarbe'], ['carbon', 'Carbon']];
function applyLip(M) {
  if (!M.mats) return; const mode = (paint[M.name] && paint[M.name].lip) || 'orange', lip = M.mats.lip;
  if (mode === 'paint') { lip.color.copy(M.bodyMat.color); lip.map = null; }
  else if (mode === 'carbon') { lip.color.set(0xffffff); lip.map = M.mats.carbon.map; }
  else { lip.color.set(0xff6a13); lip.map = null; }
  lip.needsUpdate = true;
}
const applyPaint = M => { if (!paint[M.name]) return; if (M.bodyMat) M.bodyMat.color.set(paint[M.name].col); if (M.wing) M.wing.visible = paint[M.name].wing !== false; applyLip(M); };
const models = CARS.map(sp => { const M = buildCar(sp); M.loading = !!sp.model; carGroup.add(M.root); applyPaint(M); return M; });
// Echtes Modell nachladen, sobald die Dateien im Projekt liegen
// Glühen und Lichtkegel an die echten Lichter des Modells setzen; hängen an der Karosserie (federn mit)
function placeLights(M) {
  const Lt = M.lights; if (!Lt) return;
  const put = (sp, a, dx) => { if (!a) return; M.body.add(sp); sp.position.set(a.center.x + dx, a.center.y, a.center.z); };
  put(headGlow[0], Lt.headR, 0.04); put(headGlow[1], Lt.headL, 0.04);
  put(tailGlow[0], Lt.tailR, -0.04); put(tailGlow[1], Lt.tailL, -0.04);
  // Rückfahrlicht: innerer, unterer Teil der Rückleuchten
  if (Lt.tailR) { put(revGlow[0], Lt.tailR, -0.05); revGlow[0].position.z += Lt.tailR.size.z * 0.3; revGlow[0].position.y -= Lt.tailR.size.y * 0.25; }
  if (Lt.tailL) { put(revGlow[1], Lt.tailL, -0.05); revGlow[1].position.z -= Lt.tailL.size.z * 0.3; revGlow[1].position.y -= Lt.tailL.size.y * 0.25; }
  if (Lt.headL && Lt.headR) { const fx = Math.max(Lt.headL.center.x, Lt.headR.center.x); headL.position.set(fx + 0.1, (Lt.headL.center.y + Lt.headR.center.y) / 2, 0); }
  if (Lt.tailL) brakeL.position.set(Lt.tailL.center.x - 1.2, 0.25, 0);
}
CARS.forEach((sp, i) => loadCarModel(models[i], sp).then(ok => { models[i].loading = false; showModel(screen === 'garage' ? view : cur); if (!ok) return; const M = models[i]; placeLights(M); applyPaint(M); garage.fitCar(M); retroTextures(M.root); outlines.forEach(o => o.visible = settings.outlines); if (screen === 'garage') renderGarage(); }));
let cur = 0, view = 0; // cur = gefahrenes Auto, view = in der Garage angesehenes Auto
const pOf = M => partsState[M.name] || (partsState[M.name] = { inst: {}, own: {} });
const statsOf = M => computeStats(M.st, pOf(M).inst);
// Setup, das wirklich gilt: gesperrte Regler bleiben auf Werkswert (oder fester Teile-Wert)
function effSetup(M) { const ts = statsOf(M), raw = { ...SETUP_DEF, ...(setups[M.name] || {}) }, out = { ...raw }; for (const k in SETUP_NEEDS) if (!ts.unlocks.has(SETUP_NEEDS[k])) out[k] = SETUP_DEF[k]; Object.assign(out, ts.fixed); return out; }
function applyCarSetup() { const M = models[cur], ts = statsOf(M); car.setStats(ts); car.setup = effSetup(M); drive.configure(ts, car.setup); }

// ---------- Spuren & Rauch ----------
const MK = 40000, mkPos = new Float32Array(MK * 18); let mkI = 0, mkN = 0; // Platz für mehrere Minuten Reifenspuren
const mkGeo = new THREE.BufferGeometry(); mkGeo.setAttribute('position', new THREE.BufferAttribute(mkPos, 3)); mkGeo.setDrawRange(0, 0);
const mkMesh = new THREE.Mesh(mkGeo, new THREE.MeshBasicMaterial({ color: 0x101114, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
mkMesh.frustumCulled = false; scene.add(mkMesh);
let lastRW = null;
function addMark(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 0.05 || l > 3) return;
  const nx = -dz / l * 0.13, nz = dx / l * 0.13, y = 0.11;
  mkPos.set([a[0] + nx, y, a[1] + nz, b[0] + nx, y, b[1] + nz, a[0] - nx, y, a[1] - nz, a[0] - nx, y, a[1] - nz, b[0] + nx, y, b[1] + nz, b[0] - nx, y, b[1] - nz], mkI * 18);
  mkI = (mkI + 1) % MK; mkN = Math.min(MK, mkN + 1); mkGeo.setDrawRange(0, mkN * 6); mkGeo.attributes.position.needsUpdate = true;
}
// Rauch: wolkige Textur aus vielen weichen Kreisen
const puff = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  for (let i = 0; i < 40; i++) { const r = 12 + Math.random() * 26, a = Math.random() * 6.28, d = Math.random() * 34, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d;
    const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const m = x.getImageData(0, 0, 128, 128); for (let i = 0; i < m.data.length; i += 4) { const px = (i / 4) % 128, py = (i / 4) / 128 | 0, d = Math.hypot(px - 64, py - 64) / 64; m.data[i + 3] *= Math.max(0, 1 - d * d); } x.putImageData(m, 0, 0);
  return new THREE.CanvasTexture(cv); })();
const smoke = []; for (let i = 0; i < 260; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xe6e6e3, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); smoke.push({ s, l: 0, vx: 0, vz: 0, vr: 0, max: 1 }); }
let smI = 0;
function spawnSmoke(x, y, z, vx, vz, col = 0xe6e6e3, life = 1) { const o = smoke[smI]; smI = (smI + 1) % smoke.length; o.l = life; o.max = life; o.s.visible = true; o.s.position.set(x, y, z);
  // Rauch wird vom Auto etwas mitgerissen
  const cc = car.s, ch = Math.cos(cc.h), sh = Math.sin(cc.h); o.vx = vx + (cc.u * ch - cc.v * sh) * 0.25; o.vz = vz + (cc.u * sh + cc.v * ch) * 0.25; o.vr = (Math.random() - 0.5) * 1.2; o.s.material.rotation = Math.random() * 6.28; o.s.scale.setScalar(1.2); o.s.material.color.set(col); }
function rearWheels() { const c = car.s, ch = Math.cos(c.h), sh = Math.sin(c.h), B = WHEELBASE.B; return [-1, 1].map(s => [c.x - B * ch - s * 0.88 * sh, c.y - B * sh + s * 0.88 * ch]); }
function effects(dt) {
  const c = car.s, w = rearWheels();
  if (!paused && c.slide > 0 && lastRW) {
    addMark(lastRW[0], w[0]); addMark(lastRW[1], w[1]);
    if (Math.random() < 0.2 + c.slide * 0.45) for (const p of w) spawnSmoke(p[0], 0.4, p[1], (Math.random() - .5) * 2, (Math.random() - .5) * 2);
  }
  lastRW = !paused && c.slide > 0 ? w : null;
  // Staub nur auf Wiese/Kies selbst; dreckige Reifen rutschen nur (siehe Physik)
  if (!paused && car.speed > 4) {
    if ((c.surf === 'grass' || c.surf === 'gravel') && Math.random() < 0.6) for (const p of w) spawnSmoke(p[0], 0.3, p[1], (Math.random() - .5) * 1.5, (Math.random() - .5) * 1.5, c.surf === 'gravel' ? 0xcdb98e : 0x8f8a5c, 0.7);
  }
  for (const o of smoke) {
    if (o.l <= 0) continue; o.l -= dt * 0.32; const age = 1 - o.l / o.max;
    o.vx *= 1 - dt * 1.2; o.vz *= 1 - dt * 1.2; // bremst in der Luft ab
    o.s.position.x += (o.vx + 0.6) * dt; o.s.position.z += o.vz * dt; o.s.position.y += dt * (0.5 + age * 0.6); // steigt, leichter Wind
    o.s.material.rotation += o.vr * dt; o.s.scale.setScalar(0.9 + Math.pow(age, 0.7) * 5.5);
    o.s.material.opacity = Math.min(1, age * 5) * (1 - age) * (1 - age) * 0.28; // weich ein- und ausblenden, locker
    if (o.l <= 0) o.s.visible = false;
  }
}

// ---------- Kamera ----------
// Verfolger (Abstand, Höhe, Nachziehen) und feste Kameras am Auto (negativer Abstand = vor der Mitte)
const CAMS = [['Verfolger', 6.4, 2.1, 0.45], ['Verfolger weit', 10.5, 3.6, 0.35], ['Tief', 4.9, 1.15, 0.6], ['Motorhaube', -1.05, 1.22, 0], ['Stoßstange', -2.55, 0.5, 0]];
let camYaw = 0, camInit = false, shake = 0;
const camPos = new THREE.Vector3();
// Kamera mit rechter Maustaste drehen; beim Fahren gleitet sie zurück
const camOrbit = { yaw: 0, pitch: 0, drag: false, lx: 0, ly: 0 };
let revT = 0;
game.addEventListener('contextmenu', e => e.preventDefault());
game.addEventListener('pointerdown', e => { if (e.button === 2 && !paused) { camOrbit.drag = true; camOrbit.lx = e.clientX; camOrbit.ly = e.clientY; game.setPointerCapture(e.pointerId); } });
game.addEventListener('pointermove', e => { if (!camOrbit.drag) return; camOrbit.yaw -= (e.clientX - camOrbit.lx) * 0.006; camOrbit.pitch = Math.max(-0.35, Math.min(0.9, camOrbit.pitch + (e.clientY - camOrbit.ly) * 0.004)); camOrbit.lx = e.clientX; camOrbit.ly = e.clientY; });
// Zoom mit dem Mausrad (Fahren und Menü/Garage)
let camZoom = store.get('camZoom', 1), menuZoom = 1;
game.addEventListener('wheel', e => {
  if (e.target.closest('.mp, .dock, .gpanel, .panel, input, select')) return;
  e.preventDefault(); const f = Math.exp(e.deltaY * 0.0012);
  if (paused) menuZoom = Math.max(0.55, Math.min(1.8, menuZoom * f));
  else { camZoom = Math.max(0.5, Math.min(2.2, camZoom * f)); store.set('camZoom', camZoom); }
}, { passive: false });
const endOrbit = () => { camOrbit.drag = false; };
game.addEventListener('pointerup', e => { if (e.button === 2) endOrbit(); }); game.addEventListener('pointercancel', endOrbit);
function updateCam(dt) {
  const c = car.s, [, dist0, hgt0, lagV] = CAMS[settings.cam], spd = car.speed;
  const zf = dist0 > 0 ? camZoom : 1, dist = dist0 * zf, hgt = dist0 > 0 ? 0.55 + (hgt0 - 0.55) * zf : hgt0;
  const ch = Math.cos(c.h), sh = Math.sin(c.h), vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch;
  if (dist < 0) {
    camPos.set(c.x - ch * dist, hgt, c.y - sh * dist); camera.position.copy(camPos);
    camera.lookAt(c.x + ch * 25, hgt * 0.85, c.y + sh * 25); camYaw = c.h;
  } else {
    let tgtYaw = c.h; if (spd > 3 && c.u > 0) { let d = Math.atan2(vy, vx) - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); tgtYaw = c.h + d * lagV; }
    // Rückwärts: Kamera gleitet nach vorne und schaut in Fahrtrichtung
    revT = c.u < -1.5 ? Math.min(1, revT + dt * 1.2) : Math.max(0, revT - dt * 1.5);
    if (revT > 0.5) tgtYaw = c.h + Math.PI;
    let dy = tgtYaw - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camYaw += dy * Math.min(1, dt * (revT > 0 ? 2.2 : 4.5));
    // Maus-Orbit gleitet zurück, sobald losgelassen und das Auto fährt
    if (!camOrbit.drag && spd > 1.5) { const k = Math.min(1, dt * 2.2); camOrbit.yaw += Math.atan2(Math.sin(-camOrbit.yaw), Math.cos(-camOrbit.yaw)) * k; camOrbit.pitch -= camOrbit.pitch * k; }
    const yawV = camYaw + camOrbit.yaw, dd = dist * (1 + camOrbit.pitch * 0.3);
    const want = new THREE.Vector3(c.x - Math.cos(yawV) * dd * Math.cos(camOrbit.pitch * 0.8), hgt + spd * 0.02 + Math.sin(camOrbit.pitch) * dist, c.y - Math.sin(yawV) * dd * Math.cos(camOrbit.pitch * 0.8));
    if (!camInit) { camPos.copy(want); camInit = true; } else camPos.lerp(want, Math.min(1, dt * 7));
    camera.position.copy(camPos);
    const lk = camOrbit.drag || Math.abs(camOrbit.yaw) > 0.05 ? 0 : 3;
    camera.lookAt(c.x + Math.cos(camYaw) * lk, 0.9, c.y + Math.sin(camYaw) * lk);
  }
  if (shake > 0) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake = Math.max(0, shake - dt * 2); }
  const fov = 60 + Math.min(14, spd * 0.3); if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
  world.sun.position.set(c.x + 40, 70, c.y + 25); world.sun.target.position.set(c.x, 0, c.y);
  world.sky.position.copy(camera.position);
  $('vig').style.opacity = Math.min(0.75, Math.max(0, (spd - 14) / 26));
}
let orbit = 0;
// Im Menü/in der Garage mit der Maus ums Auto drehen (ziehen), danach dreht die Kamera langsam weiter
const mDrag = { on: false, x: 0, y: 0, pitch: 0, idle: 0 };
game.addEventListener('pointerdown', e => {
  if (!paused || editor.isOpen || e.target.closest('.mp, .dock, .mtop, .carname, button, input')) return;
  mDrag.on = true; mDrag.x = e.clientX; mDrag.y = e.clientY; game.setPointerCapture(e.pointerId);
});
game.addEventListener('pointermove', e => {
  if (!mDrag.on) return;
  orbit += (e.clientX - mDrag.x) * 0.008; mDrag.pitch = Math.max(-0.6, Math.min(1.6, mDrag.pitch - (e.clientY - mDrag.y) * 0.006));
  mDrag.x = e.clientX; mDrag.y = e.clientY; mDrag.idle = 3;
});
game.addEventListener('pointerup', () => { mDrag.on = false; });
const camLook = new THREE.Vector3(), camWant = new THREE.Vector3();
function menuCam(dt, cx, cz, inGarage) {
  const w = game.clientWidth, h = game.clientHeight, narrow = w < 700;
  if (inGarage && dyno.on) { // Seitenansicht beim Dyno-Lauf
    const k = Math.min(1, dyno.t / 6);
    camWant.set(cx - 2.5 + k * 3, 1.5 + Math.sin(dyno.t * 0.5) * 0.1, cz + 8.2 - k * 1.2);
    camLook.set(cx - 0.4, 0.7, cz);
  } else {
    mDrag.idle = Math.max(0, mDrag.idle - dt); if (!mDrag.on && mDrag.idle <= 0) orbit += dt * (inGarage ? 0.18 : 0.3);
    // in der Halle nicht durch die Wand zoomen
    const r = inGarage ? Math.min(8.2, 7.5 * menuZoom) : 7.5 * menuZoom; camWant.set(cx + Math.cos(orbit) * r, Math.max(0.6, (inGarage ? 2.0 : 2.4) + mDrag.pitch * 2), cz + Math.sin(orbit) * r);
    camLook.set(cx, 0.7, cz);
  }
  if (!camInit) { camera.position.copy(camWant); camInit = true; } else camera.position.lerp(camWant, Math.min(1, dt * 3));
  camera.lookAt(camLook);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  // Startseite: Auto mittig und etwas höher (Kacheln unten); Unterseiten: Auto nach links (Panel rechts)
  if (narrow) camera.clearViewOffset(); else if (screen === 'home') camera.setViewOffset(w, h, 0, h * 0.12, w, h); else camera.setViewOffset(w, h, Math.min(w * 0.2, 260), 0, w, h);
  world.sun.position.set(cx + 40, 70, cz + 25); world.sun.target.position.set(cx, 0, cz); world.sky.position.copy(camera.position);
}

// ---------- Minikarte ----------
const mm = $('minimap'), mx = mm.getContext('2d');
let mmT = null;
function prepMinimap() {
  const bb = track.bb, s = 140 / Math.max(bb[2] - bb[0], bb[3] - bb[1]);
  mmT = p => [80 + (p[0] - (bb[0] + bb[2]) / 2) * s, 80 + (p[1] - (bb[1] + bb[3]) / 2) * s];
  mmT.w = Math.max(3, track.TW * s);
}
function drawMinimap() {
  mx.clearRect(0, 0, 160, 160); mx.lineJoin = 'round';
  mx.beginPath(); track.T.forEach((p, i) => { const q = mmT(p); i ? mx.lineTo(q[0], q[1]) : mx.moveTo(q[0], q[1]); }); mx.closePath();
  mx.strokeStyle = '#ffffffaa'; mx.lineWidth = mmT.w; mx.stroke();
  const st = mmT(track.T[0]); mx.fillStyle = '#ffd400'; mx.fillRect(st[0] - 3, st[1] - 3, 6, 6);
  const q = mmT([car.s.x, car.s.y]); mx.beginPath(); mx.arc(q[0], q[1], 5, 0, 7); mx.fillStyle = '#e0322b'; mx.fill(); mx.lineWidth = 2; mx.strokeStyle = '#111'; mx.stroke();
}

// ---------- Strecke wählen / Reset ----------
function selectTrack(def) {
  race.stop(); track = new Track(def); TG = buildTrack(scene, track, TG, world); retroTextures(TG); prepMinimap();
  store.set('trackSel', def.id); doReset(); renderTracks(); updNow();
}
function doReset() {
  race.resetClips();
  car.reset(track); score.reset(); drive.reset(); mkN = 0; mkI = 0; mkGeo.setDrawRange(0, 0); lastRW = null; camInit = false; camYaw = car.s.h;
}

// ---------- Menü ----------
let paused = true, started = false, screen = 'home', gTab = 'cars';
function show(sc) {
  if (screen === 'garage' && sc !== 'garage') leaveGarage();
  const wasGarage = screen === 'garage'; screen = sc;
  document.querySelectorAll('.mp section').forEach(x => x.hidden = x.dataset.s !== sc); $('menu').dataset.s = sc;
  if (sc === 'tracks') renderTracks();
  if (sc === 'home') { $('bDrive').querySelector('.t').textContent = started ? 'Weiter' : 'Fahren'; $('bDrive').querySelector('.s').textContent = started ? 'Zurück auf die Strecke' : 'Freies Training'; $('bRestart').hidden = !started; $('bQuit').hidden = !native; }
  if (sc === 'garage' && !wasGarage) enterGarage();
  if (sc === 'controls') renderControls();
  camInit = false; updHints(); requestAnimationFrame(paintRanges);
  const first = document.querySelector(sc === 'home' ? '#dock .tile' : '.mp section:not([hidden]) button'); if (first && input.usingPad) first.focus();
}
function openMenu(sc = 'home') { paused = true; game.classList.add('paused'); $('menu').classList.add('open'); input.clear(); show(sc); }
function closeMenu() {
  if (screen === 'garage') { leaveGarage(); screen = 'home'; }
  sound.init(); $('menu').classList.remove('open'); game.classList.remove('paused'); paused = false; started = true; camInit = false; camYaw = car.s.h; camera.clearViewOffset(); game.focus();
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { sound.init(); sound.blip('ui'); const g = b.dataset.go; g === 'drive' ? closeMenu() : show(g); }));
$('gOpen').onclick = () => openMenu();
$('bRestart').onclick = () => { if (race.on) return startRace(); doReset(); closeMenu(); };
// ---------- Rennmodus ----------
let bigT = 0;
function big(txt, sub = '') { const b = $('rbig'); b.querySelector('b').textContent = txt; b.querySelector('small').textContent = sub; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(bigT); bigT = setTimeout(() => b.classList.remove('on'), 900); }
function startRace() { $('rres').hidden = true; doReset(); race.start(); closeMenu(); }
$('bRace').onclick = () => { sound.init(); sound.blip('ui'); startRace(); };
const raceBest = store.get('raceBest', {});
function showResult(r) {
  if (!r) return;
  const id = track.def.id, nb = !raceBest[id] || r.total > raceBest[id]; if (nb) { raceBest[id] = r.total; store.set('raceBest', raceBest); }
  const reward = Math.max(50, Math.round(r.total / 20)); addCoins(reward);
  const pl = Object.entries(r.pens).map(([k, n]) => `<li><span>${race.PEN_NAME[k]} × ${n}</span><b class="neg">−${fmtN(n * PEN[k])}</b></li>`).join('');
  $('rresBody').innerHTML = `<ul>
    <li><span>Rundenzeit</span><b>${fmtT(r.time)}</b></li>
    <li><span>Driftpunkte</span><b>${fmtN(r.drift)}</b></li>
    <li><span>Clips ${r.clipsHit}/${r.clipsTotal}</span><b>+${fmtN(r.clip)}</b></li>${pl}
    <li class="tot"><span>Gesamt</span><b>${fmtN(r.total)}</b></li></ul>
    <p>${nb ? 'Neuer Bestwert auf dieser Strecke!' : 'Bestwert: ' + fmtN(raceBest[id])} · +${fmtN(reward)} Münzen</p>`;
  $('rres').hidden = false; paused = true; game.classList.add('paused'); input.clear(); sound.blip('lap');
}
$('rAgain').onclick = () => startRace();
$('rMenu').onclick = () => { $('rres').hidden = true; doReset(); openMenu('home'); };
$('bQuit').onclick = () => native && native.quit();
function updNow() { if ($('scName')) { const M = models[cur], ts = statsOf(M); $('scName').textContent = M.name; $('scSpec').textContent = ratedHp(ts) + ' PS · ' + Math.round(1250 * ts.mass) + ' kg · 7-Gang-DKG · Heckantrieb'; } $('mNow').textContent = models[cur].name + '  /  ' + track.def.name + '  /  ' + ratedHp(statsOf(models[cur])) + ' PS'; $('mCoins').textContent = fmtN(coins); }
// Tasten-Hinweise unten im Menü, je nach Eingabegerät
let hintPad = null;
function updHints() {
  const pad = input.usingPad; hintPad = pad;
  const k = (key, txt, cls) => `<span><kbd class="${cls || ''}">${key}</kbd>${txt}</span>`;
  $('mHints').innerHTML = pad
    ? k('↕', 'Wählen') + k('A', 'OK', 'pad a') + k('B', 'Zurück', 'pad b') + (started ? k('☰', 'Weiter') : '')
    : k('↑↓', 'Wählen') + k('Enter', 'OK') + k('Esc', 'Zurück') + k('F', 'Vollbild');
}
// Schieberegler: gefüllten Teil einfärben
const paintRange = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
document.addEventListener('input', e => { if (e.target.type === 'range') paintRange(e.target); });
const paintRanges = () => document.querySelectorAll('input[type=range]').forEach(paintRange);
// Reiter (Garage und Steuerung)
document.querySelectorAll('.tabs').forEach(bar => bar.addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]'); if (!b) return;
  bar.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  const sec = bar.closest('section'); sec.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== b.dataset.tab);
  if (sec.dataset.s === 'garage') { gTab = b.dataset.tab; if (gTab !== 'dyno') stopDyno(); renderGarage(); }
  sound.blip('ui');
}));

// ---------- Garage ----------
const gMsg = t => { $('gMsg').textContent = t || ''; };
function enterGarage() { view = cur; showModel(view); renderGarage(); gMsg(''); }
function leaveGarage() { stopDyno(); if (!owned.has(models[view].name)) view = cur; showModel(cur); }
// Platzhalter erst zeigen, wenn kein Modell kommt
function showModel(i) { models.forEach((m, k) => m.root.visible = k === i && !m.loading); garage.fitCar(models[i]); syncPaintUI(); }
function setCar(i) {
  cur = Math.max(0, Math.min(models.length - 1, i)); view = cur; const M = models[cur];
  showModel(cur); applyCarSetup();
  store.set('car', M.name); renderCars(); updNow();
}
function syncPaintUI() {
  const M = models[view], h = M.bodyMat ? '#' + M.bodyMat.color.getHexString() : '';
  $('sw').querySelectorAll('button').forEach(x => { x.classList.toggle('on', x.dataset.c === h); x.disabled = !M.bodyMat; });
  $('mWing').disabled = !M.wing; $('mWing').textContent = M.wing ? 'Heckflügel: ' + (M.wing.visible ? 'an' : 'aus') : 'Kein Heckflügel';
  const lm = (paint[M.name] && paint[M.name].lip) || 'orange'; $('mLip').hidden = !M.mats; $('mLip').textContent = 'Frontlippe: ' + LIPS.find(l => l[0] === lm)[1];
}
const bar = (lab, v) => `<span>${lab}</span><span class="bar"><i style="width:${Math.round(Math.max(0.05, Math.min(1, v)) * 100)}%"></i></span>`;
function renderCars() {
  const el = $('clist'); el.innerHTML = '';
  models.forEach((m, k) => {
    const have = owned.has(m.name), ts = statsOf(m);
    const b = document.createElement('button'); b.className = 'crd' + (k === view ? ' on' : '') + (have ? '' : ' locked');
    const nm = document.createElement('span'); nm.textContent = m.name + (k === cur ? '  ·  im Einsatz' : '');
    const sb = document.createElement('small'); sb.textContent = m.sub + ' · ' + ratedHp(ts) + ' PS · ' + Math.round(1250 * ts.mass) + ' kg';
    const br = document.createElement('span'); br.className = 'bars'; br.innerHTML = bar('Leistung', ts.pow / 2.4) + bar('Grip', (ts.grip - 0.7) / 0.7) + bar('Gewicht', (ts.mass - 0.5) / 0.7);
    b.append(nm, sb, br);
    if (!have) { const p = document.createElement('span'); p.className = 'price'; p.textContent = (k === view ? 'Antippen zum Kaufen · ' : 'Gesperrt · ') + fmtN(m.price) + ' Münzen'; b.append(p); }
    b.onclick = () => {
      if (k === view && !have) {
        if (coins < m.price) { gMsg('Dir fehlen ' + fmtN(m.price - coins) + ' Münzen. Drifte, um mehr zu verdienen.'); sound.blip('fail'); return; }
        addCoins(-m.price); owned.add(m.name); store.set('owned', [...owned]); sound.blip('lap'); gMsg(m.name + ' gekauft!'); setCar(k); return;
      }
      view = k; showModel(k); if (have) setCar(k); else { renderCars(); gMsg(m.name + ' ansehen. Nochmal antippen zum Kaufen.'); }
    };
    el.appendChild(b);
  });
}
function specsHTML(ts, prev) {
  const pk = curvePeaks(dynoCurve(ts)), kmh = Math.round(ts.top * 3.3);
  const cell = (l, v, better) => `<div>${l}<b class="${better ? 'up' : ''}">${v}</b></div>`;
  return cell('Leistung', pk.hp + ' PS') + cell('Drehmoment', pk.nm + ' Nm') + cell('Gewicht', Math.round(1250 * ts.mass) + ' kg') +
    cell('Vmax ca.', kmh + ' km/h') + cell('Grip', Math.round(ts.grip * 100) + ' %') + cell('Lenkwinkel', '+' + ts.steerAdd + '°');
}
let partGroup = 'motor';
function renderTune() {
  const M = models[view], ps = pOf(M), ts = statsOf(M);
  $('tSpecs').innerHTML = specsHTML(ts);
  const el = $('plist'); el.innerHTML = '';
  if (!owned.has(M.name)) { el.innerHTML = '<p class="mnote">Kauf das Auto zuerst, dann kannst du es tunen.</p>'; return; }
  // Gruppen-Reiter
  const bar = document.createElement('div'); bar.className = 'pgroups';
  for (const [id, name] of GROUPS) { const b = document.createElement('button'); b.textContent = name; b.className = id === partGroup ? 'on' : ''; b.onclick = () => { partGroup = id; renderTune(); }; bar.appendChild(b); }
  el.appendChild(bar);
  for (const p of PARTS.filter(x => x.g === partGroup)) {
    const inst = ps.inst[p.id] || 0, own = new Set([0, ...(ps.own[p.id] || [])]);
    const card = document.createElement('div'); card.className = 'pcard';
    const t = p.tiers[inst];
    card.innerHTML = `<h5>${p.name}</h5><p>Eingebaut: <b>${t.name}</b>${t.desc ? ' · ' + t.desc : ''}</p>`;
    const row = document.createElement('div'); row.className = 'tiers';
    p.tiers.forEach((tier, i) => {
      const b = document.createElement('button'); b.className = 'tier' + (i === inst ? ' on' : '') + (own.has(i) ? ' own' : '');
      b.innerHTML = `<span>${tier.name}</span><small>${i === inst ? 'eingebaut' : own.has(i) ? 'einbauen' : fmtN(tier.price) + ' ¢'}</small>`;
      if (!own.has(i) && coins < tier.price) b.classList.add('poor');
      b.title = tier.desc || '';
      b.onclick = () => {
        if (i === inst) return;
        if (!own.has(i)) {
          if (coins < tier.price) { gMsg('Dir fehlen ' + fmtN(tier.price - coins) + ' Münzen.'); sound.blip('fail'); return; }
          addCoins(-tier.price); (ps.own[p.id] || (ps.own[p.id] = [])).push(i); sound.blip('bank');
        } else sound.blip('ui');
        ps.inst[p.id] = i; store.set('parts', partsState);
        gMsg(p.name + ': ' + tier.name + ' eingebaut.' + (tier.e.unlock ? ' Neue Einstellungen im Setup!' : ''));
        if (view === cur) applyCarSetup(); updNow(); renderTune();
      };
      row.appendChild(b);
    });
    card.appendChild(row); el.appendChild(card);
  }
}
// ---------- Fahrwerks-Setup ----------
const setups = store.get('setup', {});
function renderSetup() {
  const M = models[view], el = $('setupList'), cfg = { ...SETUP_DEF, ...(setups[M.name] || {}) }; el.innerHTML = '';
  // Hinweis, welche Teile Regler freischalten, mit Sprung in den Shop
  const miss = [...new Set(Object.values(SETUP_NEEDS))].filter(n => !statsOf(M).unlocks.has(n));
  if (miss.length) { const box = document.createElement('div'); box.className = 'unlockbox'; box.innerHTML = '<b>Gesperrte Regler</b><span>Freischalten mit: ' + miss.map(n => NEED_NAMES[n]).join(', ') + '</span>'; const go = document.createElement('button'); go.textContent = 'Zu den Teilen'; go.onclick = () => { partGroup = miss[0] === 'coilovers' || miss[0] === 'brakes' ? 'fahrwerk' : miss[0] === 'ecuFree' ? 'motor' : 'antrieb'; document.querySelector('[data-tab=tune]').click(); }; box.appendChild(go); el.appendChild(box); }
  for (const [key, label, min, max, step, fmt, hint] of SETUP_INFO) {
    const need = SETUP_NEEDS[key], locked = need && !statsOf(M).unlocks.has(need);
    const l = document.createElement('label'); if (locked) l.className = 'locked';
    l.innerHTML = `${label} <span>${locked ? 'gesperrt' : fmt(cfg[key])}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${cfg[key]}" ${locked ? 'disabled' : ''}><small class="hint">${locked ? 'Braucht: ' + NEED_NAMES[need] + ' (Garage → Teile)' : hint}</small>`;
    const inp = l.querySelector('input'), out = l.querySelector('span');
    inp.oninput = () => { const v = +inp.value; out.textContent = fmt(v); (setups[M.name] || (setups[M.name] = {}))[key] = v; store.set('setup', setups); if (view === cur) applyCarSetup(); };
    el.appendChild(l);
  }
  requestAnimationFrame(paintRanges);
}
$('setupReset').onclick = () => { const M = models[view]; delete setups[M.name]; store.set('setup', setups); if (view === cur) applyCarSetup(); renderSetup(); };
function renderGarage() {
  $('gCoins').textContent = fmtN(coins);
  if (gTab === 'cars') renderCars(); else if (gTab === 'tune') renderTune(); else if (gTab === 'paint') syncPaintUI(); else if (gTab === 'dyno') renderDyno(); else if (gTab === 'setup') renderSetup();
}
function savePaint() { const M = models[view]; if (!M.bodyMat) return; paint[M.name] = { ...(paint[M.name] || {}), col: '#' + M.bodyMat.color.getHexString(), wing: M.wing ? M.wing.visible : true }; store.set('paint', paint); applyLip(M); }
$('sw').innerHTML = COLORS.map(([h, n]) => `<button style="background:${h}" data-c="${h}" aria-label="${n}" title="${n}"></button>`).join('');
$('sw').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !models[view].bodyMat) return; models[view].bodyMat.color.set(b.dataset.c); syncPaintUI(); savePaint(); });
$('mLip').onclick = () => { const M = models[view]; savePaint(); const cur = paint[M.name].lip || 'orange', i = LIPS.findIndex(l => l[0] === cur); paint[M.name].lip = LIPS[(i + 1) % LIPS.length][0]; store.set('paint', paint); applyLip(M); syncPaintUI(); };
$('mWing').onclick = () => { const M = models[view]; if (!M.wing) return; M.wing.visible = !M.wing.visible; syncPaintUI(); savePaint(); };

// ---------- Dyno ----------
const dyno = { on: false, t: 0, rpm: 0, curve: null, red: 7000, wheel: 0, ghost: {}, popT: 0 };
function renderDyno() {
  const M = models[view], ts = statsOf(M), curve = dynoCurve(ts), g = dyno.ghost[M.name];
  if (!dyno.on) drawDyno(dynoCv, curve, g ? Infinity : 0, g);
  const pk = curvePeaks(curve);
  $('dRes').innerHTML = g ? specsHTML(ts) : `<div>Leistung<b>?</b></div><div>Drehmoment<b>?</b></div><div>Drehzahl<b>${ts.redline}</b></div>`;
  if (g) $('dRes').innerHTML = `<div>Spitze<b>${pk.hp} PS</b>bei ${pk.hpRpm} U/min</div><div>Drehmoment<b>${pk.nm} Nm</b>bei ${pk.nmRpm} U/min</div><div>Begrenzer<b>${ts.redline}</b>U/min</div>`;
  $('dRun').textContent = dyno.on ? 'Läuft …' : 'Dyno-Lauf starten';
}
$('dRun').onclick = () => {
  const M = models[view]; if (dyno.on) return;
  if (!owned.has(M.name)) { gMsg('Kauf das Auto zuerst.'); return; }
  sound.init(); const ts = statsOf(M);
  Object.assign(dyno, { on: true, t: 0, rpm: 900, curve: dynoCurve(ts), red: ts.redline, prevGhost: dyno.ghost[M.name] });
  $('dRun').textContent = 'Läuft …'; gMsg('');
};
function stopDyno() { if (!dyno.on) return; dyno.on = false; dyno.wheel = 0; }
function updateDyno(dt) {
  const M = models[view];
  if (dyno.on) {
    dyno.t += dt; const T = dyno.t;
    // 0-1 s Leerlauf, 1-6 s Volllast bis Begrenzer, dann Gas weg
    if (T < 1) dyno.rpm = 900 + Math.sin(T * 30) * 30;
    else if (T < 6) dyno.rpm = 1000 + (dyno.red - 1000) * Math.pow((T - 1) / 5, 1.1);
    else dyno.rpm = Math.max(900, dyno.rpm - dt * 5000);
    if (T >= 1 && T < 6) drawDyno(dynoCv, dyno.curve, dyno.rpm, dyno.prevGhost);
    if (T >= 5.6 && T < 6.6 && Math.random() < dt * 14) { const rw = M.wheels.find(w => !w.front), ex = (rw ? rw.piv.position.x : -1.5) - 0.6; spawnSmoke(GARAGE_POS.x + ex - 0.5, 0.45, GARAGE_POS.z + 0.4, -1.5, 0); sound.hit(3); }
    if (T > 7.5) {
      dyno.on = false; dyno.ghost[M.name] = dyno.curve; drawDyno(dynoCv, dyno.curve, Infinity, dyno.prevGhost);
      const pk = curvePeaks(dyno.curve); gMsg('Ergebnis: ' + pk.hp + ' PS bei ' + pk.hpRpm + ' U/min, ' + pk.nm + ' Nm.'); sound.blip('bank'); renderDyno();
    }
    dyno.wheel = dyno.rpm / dyno.red * (T < 1 ? 0.1 : 1) * 70;
  } else dyno.wheel = Math.max(0, dyno.wheel - dt * 40);
  garage.update(dt, dyno.wheel);
}

// ---------- Strecken ----------
const fmtT = t => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
function renderTracks() {
  const el = $('tlist'); el.innerHTML = '';
  allTracks().forEach(def => {
    const t = new Track(def), row = document.createElement('div'); row.className = 'trow';
    const b = document.createElement('button'); b.className = 'crd' + (track && def.id === track.def.id ? ' on' : '');
    const nm = document.createElement('span'); nm.textContent = def.name;
    const sb = document.createElement('small'); sb.textContent = (t.length / 1000).toFixed(2).replace('.', ',') + ' km · ' + def.w + ' m breit' + (lapBest[def.id] ? ' · Bestzeit ' + fmtT(lapBest[def.id]) : '') + (def.id[0] === 'c' ? ' · eigene' : '');
    b.append(nm, sb); b.onclick = () => selectTrack(def); row.appendChild(b);
    if (def.id[0] === 'c') {
      const d = document.createElement('button'); d.className = 'tdel'; d.textContent = '✕'; d.setAttribute('aria-label', def.name + ' löschen');
      d.onclick = () => { if (!d.classList.contains('sure')) { d.classList.add('sure'); d.textContent = 'Löschen?'; setTimeout(() => { d.classList.remove('sure'); d.textContent = '✕'; }, 2500); return; } custom = custom.filter(x => x.id !== def.id); store.set('tracks', custom); if (track.def.id === def.id) selectTrack(PRESETS[0]); else renderTracks(); };
      row.appendChild(d);
    }
    el.appendChild(row);
  });
}
const editor = createEditor({
  onSave: def => { const k = custom.findIndex(x => x.id === def.id); if (k >= 0) custom[k] = def; else custom.push(def); store.set('tracks', custom); selectTrack(def); closeMenu(); },
  onCancel: () => show('tracks')
});
$('tNew').onclick = () => editor.open({ id: 'n', name: 'Meine Strecke', w: 18, pts: [[0, 0], [120, 0], [150, 60], [120, 120], [0, 120], [-30, 60]] });
$('tEdit').onclick = () => editor.open(track.def);

// ---------- Einstellungen ----------
function saveSettings() { store.set('settings', settings); }
function applyGfx() {
  renderer.setPixelRatio(settings.gfxHi ? Math.min(2, devicePixelRatio || 1) : Math.min(1, devicePixelRatio || 1));
  world.sun.castShadow = settings.gfxHi; resize(); $('mGfx').textContent = 'Grafik: ' + (settings.gfxHi ? 'Hoch' : 'Leicht');
}
function applyOutlines() { outlines.forEach(o => o.visible = settings.outlines); edgePass.uniforms.strength.value = settings.outlines ? 1 : 0; $('mOut').textContent = 'Konturen: ' + (settings.outlines ? 'an' : 'aus'); }
function applyCam() { $('mCam').textContent = 'Kamera: ' + CAMS[settings.cam][0]; }
const TODS = [[0, 'Tag'], [0.5, 'Abend'], [1, 'Nacht']];
function applyGearbox() { $('mGearbox').textContent = 'Getriebe: ' + (settings.gearbox === 'manual' ? 'Manuell (Q/E)' : 'Automatik'); }
$('mGearbox').onclick = () => { settings.gearbox = settings.gearbox === 'manual' ? 'auto' : 'manual'; applyGearbox(); saveSettings(); };
function applyTod() { $('mTod').textContent = 'Tageszeit: ' + (TODS.find(t => t[0] === settings.tod) || TODS[0])[1]; }
$('mRetro').textContent = 'PS1-Texturen: ' + (settings.retro ? 'an' : 'aus');
$('mRetro').onclick = () => { settings.retro = !settings.retro; saveSettings(); location.reload(); };
$('mTod').onclick = () => { const i = TODS.findIndex(t => t[0] === settings.tod); settings.tod = TODS[(i + 1) % TODS.length][0]; applyTod(); saveSettings(); };
$('mGfx').onclick = () => { settings.gfxHi = !settings.gfxHi; applyGfx(); saveSettings(); };
$('mOut').onclick = () => { settings.outlines = !settings.outlines; applyOutlines(); saveSettings(); };
// Kurze Einblendung mitten im Bild (Kamera, Getriebe usw.)
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1300); }
function nextCam() { settings.cam = (settings.cam + 1) % CAMS.length; camInit = false; applyCam(); saveSettings(); toast('Kamera: ' + CAMS[settings.cam][0]); }
$('mCam').onclick = nextCam;
function toggleFull() { if (native) return native.toggleFullscreen(); if (document.fullscreenElement) document.exitFullscreen(); else (document.documentElement.requestFullscreen || (() => {})).call(document.documentElement); }
$('mFull').onclick = toggleFull;
$('sVol').value = settings.vol; $('vVol').textContent = Math.round(settings.vol * 100) + ' %';
$('sVol').oninput = e => { settings.vol = +e.target.value; sound.setVolume(settings.vol); $('vVol').textContent = Math.round(settings.vol * 100) + ' %'; saveSettings(); };
const sl = [['sAs', 'assist', 'vAs', v => Math.round(v * 100) + ' %']]; // Leistung/Grip/Fahrwerk gibt es nur noch in der Garage
function syncUI() { for (const [id, k, vid, f] of sl) { $(id).value = car.P[k]; $(vid).textContent = f(car.P[k]); } }
for (const [id, k, vid, f] of sl) $(id).addEventListener('input', e => { car.P[k] = +e.target.value; $(vid).textContent = f(car.P[k]); store.set('tuning', { assist: car.P.assist }); });
$('bDef').onclick = () => { car.P.assist = DEF.assist; syncUI(); store.set('tuning', { assist: car.P.assist }); };

// ---------- Steuerung / Belegung ----------
let capBtn = null, capTimer = 0;
function startCapture(btn, kind, cb) {
  if (capBtn) { capBtn.classList.remove('wait'); input.capture = null; }
  capBtn = btn; btn.classList.add('wait'); btn.textContent = kind === 'key' ? 'Taste …' : kind === 'axis' ? 'Stick bewegen …' : 'Taste am Pad …';
  clearTimeout(capTimer); capTimer = setTimeout(() => { input.capture = null; capBtn = null; renderControls(); }, 6000);
  input.capture = { kind, cb: v => { clearTimeout(capTimer); capBtn = null; if (v != null) { cb(v); saveControls(); sound.blip('ui'); } renderControls(); } };
}
function renderControls() {
  const cfg = input.cfg;
  const kb = $('bindKeys'); kb.innerHTML = '';
  for (const [a, label] of ACTIONS) {
    const l = document.createElement('span'); l.textContent = label; kb.appendChild(l);
    for (const slot of [0, 1]) {
      const b = document.createElement('button'); b.textContent = keyName(cfg.keys[a][slot]);
      b.onclick = () => startCapture(b, 'key', code => input.setKey(a, slot, code));
      kb.appendChild(b);
    }
  }
  const pd = $('bindPad'); pd.innerHTML = ''; pd.className = 'binds one';
  const row = (label, text, onClick) => { const l = document.createElement('span'); l.textContent = label; const b = document.createElement('button'); b.textContent = text; b.onclick = () => onClick(b); pd.append(l, b); };
  row('Lenkachse', 'Achse ' + cfg.axis, b => startCapture(b, 'axis', i => { cfg.axis = i; }));
  for (const [a, label] of ACTIONS) { const v = cfg.pad[a]; row(label, v < 0 ? '–' : (PAD_NAMES[v] || 'Taste ' + v), b => startCapture(b, 'pad', i => input.setPad(a, i))); }
  $('sDead').value = cfg.dead; $('vDead').textContent = Math.round(cfg.dead * 100) + ' %';
  $('sCurve').value = cfg.curve; $('vCurve').textContent = cfg.curve.toFixed(2) + (cfg.curve < 1.15 ? ' (linear)' : '');
  $('sRum').value = cfg.rumble ? cfg.rumbleStr : 0; $('vRum').textContent = cfg.rumble ? Math.round(cfg.rumbleStr * 100) + ' %' : 'aus';
  $('pInv').textContent = 'Lenkachse umkehren: ' + (cfg.invert ? 'an' : 'aus');
  $('tTilt').textContent = 'Neigungssteuerung: ' + (cfg.tilt ? 'an' : 'aus');
  $('sTiltS').value = cfg.tiltSens; $('vTiltS').textContent = Math.round(cfg.tiltSens * 100) + ' %';
  $('sTbs').value = cfg.touchSize; $('vTbs').textContent = Math.round(cfg.touchSize * 100) + ' %';
  updPadStat();
}
function updPadStat() { const el = $('padStat'), n = input.padName; el.classList.toggle('ok', !!n); el.textContent = n ? 'Verbunden: ' + n.replace(/\(.*?\)/g, '').trim().slice(0, 60) : 'Kein Controller erkannt. Drück eine Taste am Controller.'; }
addEventListener('gamepadconnected', () => setTimeout(updPadStat, 50)); addEventListener('gamepaddisconnected', () => setTimeout(updPadStat, 50));
const cfgSlider = (id, fn) => $(id).addEventListener('input', e => { fn(+e.target.value); saveControls(); renderControls(); });
cfgSlider('sDead', v => input.cfg.dead = v);
cfgSlider('sCurve', v => input.cfg.curve = v);
cfgSlider('sRum', v => { input.cfg.rumble = v > 0; if (v > 0) input.cfg.rumbleStr = v; });
cfgSlider('sTiltS', v => input.cfg.tiltSens = v);
cfgSlider('sTbs', v => { input.cfg.touchSize = v; input.rebuild(); });
$('pInv').onclick = () => { input.cfg.invert = !input.cfg.invert; saveControls(); renderControls(); };
$('pRumTest').onclick = () => { input.usingPad = true; input.rumble(0.8, 0.5, 400); };
$('tTilt').onclick = async () => { await input.enableTilt(!input.cfg.tilt); saveControls(); renderControls(); };
$('kbReset').onclick = () => { input.reset('keys'); saveControls(); renderControls(); };
$('padReset').onclick = () => { input.reset('pad'); saveControls(); renderControls(); };

// ---------- HUD ----------
function gearRpm() { return [drive.label, drive.rpm]; }
// ---------- Rundinstrument (Drehzahlmesser) ----------
const tc = $('tacho'), tx = tc.getContext('2d');
let shiftBlink = 0;
function drawTacho(rpm, red, dt) {
  const W = 520, c = W / 2, R = 236, MAX = 8000, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  const ang = v => a0 + (a1 - a0) * Math.max(0, Math.min(1, v / MAX));
  tx.clearRect(0, 0, W, W);
  // Gehäuse
  const g = tx.createRadialGradient(c, c * 0.8, 30, c, c, R); g.addColorStop(0, 'rgba(30,33,40,.92)'); g.addColorStop(1, 'rgba(7,8,11,.9)');
  tx.fillStyle = g; tx.beginPath(); tx.arc(c, c, R, 0, 7); tx.fill();
  tx.lineWidth = 4; tx.strokeStyle = 'rgba(255,255,255,.14)'; tx.stroke();
  // roter Bereich
  tx.lineCap = 'butt'; tx.lineWidth = 14; tx.strokeStyle = 'rgba(224,50,43,.9)'; tx.beginPath(); tx.arc(c, c, R - 26, ang(red - 600), ang(MAX)); tx.stroke();
  // Skala
  tx.textAlign = 'center'; tx.textBaseline = 'middle';
  for (let v = 0; v <= MAX; v += 250) {
    const a = ang(v), major = v % 1000 === 0, r1 = R - 14, r2 = r1 - (major ? 30 : 14);
    tx.strokeStyle = v >= red - 600 ? '#ff6a5e' : major ? '#eceef1' : 'rgba(255,255,255,.4)'; tx.lineWidth = major ? 5 : 2.5;
    tx.beginPath(); tx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); tx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2); tx.stroke();
    if (major) { tx.fillStyle = v >= red - 600 ? '#ff6a5e' : '#d5d8dd'; tx.font = '600 34px "Barlow Condensed", sans-serif'; tx.fillText(v / 1000, c + Math.cos(a) * (r2 - 28), c + Math.sin(a) * (r2 - 28)); }
  }
  // Drehzahlbogen mit Glühen
  const shift = rpm > red - 350; shiftBlink = shift ? shiftBlink + dt : 0;
  const col = shift ? (Math.floor(shiftBlink * 12) % 2 ? '#ffffff' : '#ff3b30') : '#ff6a13';
  tx.lineCap = 'round'; tx.lineWidth = 12; tx.strokeStyle = col; tx.shadowColor = col; tx.shadowBlur = 22;
  tx.beginPath(); tx.arc(c, c, R - 64, a0, Math.max(a0 + 0.001, ang(rpm))); tx.stroke(); tx.shadowBlur = 0;
  // Nadel
  const a = ang(rpm);
  tx.lineWidth = 7; tx.strokeStyle = '#ffffff'; tx.beginPath(); tx.moveTo(c + Math.cos(a) * (R - 150), c + Math.sin(a) * (R - 150)); tx.lineTo(c + Math.cos(a) * (R - 18), c + Math.sin(a) * (R - 18)); tx.stroke();
  tx.fillStyle = 'rgba(255,255,255,.35)'; tx.font = '500 17px "Plex Mono", monospace'; tx.fillText('x1000 U/MIN', c, c + R * 0.64);
}
let hudT = 0;
function hud(dt) {
  hudT -= dt; const c = car.s, spd = car.speed, beta = c.u > 1 ? Math.abs(Math.atan2(c.v, c.u)) * 57.3 : 0;
  const [gear] = gearRpm();
  $('hSpd').textContent = Math.round(spd * 3.6); $('hAng').textContent = Math.round(beta) + '°'; $('hGear').textContent = gear;
  drawTacho(drive.rpm, drive.red, dt);
  const rf = drive.rpm / drive.red; $('hRpm').style.width = (rf * 100).toFixed(1) + '%'; $('hRpm').classList.toggle('red', rf > 0.9); $('hRpmN').textContent = Math.round(drive.rpm / 100) * 100;
  if (hudT <= 0) {
    hudT = 0.1;
    $('rinfo').textContent = race.hud();
    $('hPts').textContent = fmtN(score.pts); $('hBest').textContent = fmtN(score.best); $('hCoins').textContent = fmtN(coins);
    $('hLap').textContent = fmtT(score.lapT); const lb = lapBest[track.def.id]; $('hBestLap').textContent = lb ? fmtT(lb) : '–';
  }
  const cb = $('combo');
  if (score.combo > 0) { cb.style.opacity = 1; $('cVal').textContent = fmtN(score.combo); $('cMul').textContent = 'x' + score.mult.toFixed(1) + (score.zoneOn ? '  ·  ZONE' : '') + (score.prox > 0.05 ? '  ·  NÄHE ' + Math.round(score.prox * 100) + '%' : ''); }
  else if (score.flashT > 0) { cb.style.opacity = 1; $('cVal').textContent = score.flash; $('cMul').textContent = score.flashSub || ''; }
  else cb.style.opacity = 0;
}

// ---------- Spielschleife ----------
function resize() { const w = game.clientWidth, h = game.clientHeight, pr = renderer.getPixelRatio(); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); sceneRT.setSize(w * pr, h * pr); edgePass.uniforms.res.value.set(w * pr, h * pr); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(game);
let wAng = 0;
function syncCar(dt, inGarage) {
  const c = car.s, M = models[inGarage ? view : cur];
  if (inGarage) {
    carGroup.position.copy(GARAGE_POS); carGroup.rotation.y = 0;
    M.body.rotation.x = 0; M.body.rotation.z = dyno.on && dyno.t > 1 && dyno.t < 6 ? 0.012 : 0; // Heck geht unter Last leicht runter
    { const S = effSetup(M); M.body.position.y = S.height * 0.01; // Fahrhöhe und Sturz sieht man sofort in der Garage
      for (const w of M.wheels) { if (!w.base) w.base = w.piv.position.clone(); w.piv.position.y = w.base.y; if (w.side) w.piv.rotation.x = w.side * (w.front ? S.camberF : S.camberR) * Math.PI / 180; } }
    wAng -= dyno.wheel * dt * 0.35;
    for (const w of M.wheels) { if (w.front) { w.piv.rotation.y = 0; w.spin.rotation.z = 0; } else w.spin.rotation.z = wAng / w.r; }
    tailMat.color.set(0x8a1612);
    return;
  }
  carGroup.position.set(c.x, 0, c.y); carGroup.rotation.y = -c.h;
  // Federung: jedes Rad tastet den Boden ab (Curb hoch, Gras holprig), die Karosserie folgt gedämpft.
  if (dt > 0) {
    const S = car.setup, kAvg = (S.springF + S.springR) / 2, h = Math.min(dt, 0.033);
    const k = 160 * kAvg, dmp = 2 * Math.sqrt(k) * (0.85 + 0.3 * (S.damp - 1)); // fast kritisch gedämpft: kein Nachschwingen
    const ch = Math.cos(c.h), sh = Math.sin(c.h), hw = track.TW / 2;
    // Bodenhöhe unter jedem Rad (relativ zum Asphalt)
    let fSum = 0, rSum = 0, lSum = 0, rgSum = 0;
    for (const w of M.wheels) {
      const lx = w.base ? w.base.x : w.piv.position.x, lz = w.base ? w.base.z : w.piv.position.z;
      if (!w.base) w.base = w.piv.position.clone();
      const wx = c.x + lx * ch - lz * sh, wz = c.y + lx * sh + lz * ch, nr = track.nearest(wx, wz, c.ti), off = nr.d;
      let g = 0;
      if (off > hw && off < hw + 1.5) g = (off - hw) / 1.5 * 0.11 + Math.max(0, Math.sin((wx + wz) * 5.2)) * 0.012; // Curb: Rampe + Rillen
      else if (off >= hw + 1.62) g = Math.sin(wx * 0.6) * Math.cos(wz * 0.7) * 0.012; // Wiese/Kies: sanfte Bodenwellen statt Wackeln
      w.g = (w.g || 0) + (g - (w.g || 0)) * Math.min(1, h * 30); // Reifen rollt über die Kante, kein Sprung
      w.piv.position.y = w.base.y + w.g; // Rad folgt dem Boden direkt
      if (w.front) fSum += w.g / 2; else rSum += w.g / 2;
      if (lz > 0) lSum += w.g / 2; else rgSum += w.g / 2;
    }
    const L = 2.78, Tw = 1.6;
    // Ziel: Gewichtsverlagerung aus der Physik + Bodenform unter den Rädern
    const tp = Math.max(-0.07, Math.min(0.07, c.lt * 0.16 / kAvg)) + (fSum - rSum) / L;
    const tr = Math.max(-0.07, Math.min(0.07, -c.latS * c.lat / (car.m * 9.81) * 0.18 / kAvg)) + (lSum - rgSum) / Tw;
    const ty = (fSum + rSum) / 2;
    susp.vp += ((tp - susp.p) * k - susp.vp * dmp) * h; susp.p += susp.vp * h;
    susp.vr += ((tr - susp.r) * k - susp.vr * dmp) * h; susp.r += susp.vr * h;
    susp.vy += ((ty - susp.y) * k * 1.3 - susp.vy * dmp * 1.1) * h; susp.y += susp.vy * h;
    if (c.wall) { susp.vr += (Math.random() - 0.5) * 0.8; }
  }
  // Bodenfreiheit sichern: tiefster Punkt der Karosserie (inkl. Nicken/Wanken) bleibt immer über dem Boden
  if (!M.clr) {
    M.body.rotation.set(0, 0, 0); M.body.position.y = 0; M.body.updateMatrixWorld(true);
    const inv = M.body.matrixWorld.clone().invert(), bb = new THREE.Box3(), tb = new THREE.Box3(), mm = new THREE.Matrix4();
    M.body.traverse(o => { if (o.isMesh && o.userData.part) { o.geometry.computeBoundingBox(); tb.copy(o.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)); bb.union(tb); } });
    M.clr = bb.isEmpty() ? { y: 0.1, x0: -2.3, x1: 2.3, hw: 0.95 } : { y: bb.min.y, x0: bb.min.x, x1: bb.max.x, hw: Math.max(-bb.min.z, bb.max.z) };
  }
  {
    const cl = M.clr, sp = Math.sin(susp.p), low = cl.y + Math.min(cl.x1 * sp, cl.x0 * sp) - Math.abs(Math.sin(susp.r)) * cl.hw * 0.6;
    let by = susp.y + car.setup.height * 0.01; const need = 0.025 - (low + by); if (need > 0) by += need;
    M.body.rotation.x = susp.r; M.body.rotation.z = susp.p; M.body.position.y = by;
  }
  wAng -= c.u * dt;
  // Sturz aus dem Setup (oben nach innen geneigt)
  for (const w of M.wheels) if (w.side) w.piv.rotation.x = w.side * (w.front ? car.setup.camberF : car.setup.camberR) * Math.PI / 180;
  for (const w of M.wheels) { if (w.front) w.piv.rotation.y = -c.st; w.spin.rotation.z = (w.front || !c.spin) ? wAng / w.r : (w.spin.rotation.z - dt * 40); }
  tailMat.color.set(input.K.brake > 0.05 || input.K.hb ? 0xff3b30 : (world.lampAmt > 0.3 ? 0xd0261e : 0x8a1612));
  const lit = lightsOn || world.lampAmt > 0.3, brk = (input.K.brake > 0.05 && c.u > -0.5) || !!input.K.hb; // Handbremse schaltet das Bremslicht mit ein
  const rev = c.u < -0.5;
  headGlow.forEach(g => { g.material.opacity = lit ? 0.35 : 0; g.scale.setScalar(0.35); }); // nur kleiner Lichtpunkt, das Leuchten kommt von den LEDs
  tailGlow.forEach(g => { g.material.opacity = brk ? 0.8 : lit ? 0.35 : 0; g.scale.setScalar(brk ? 0.6 : 0.45); });
  revGlow.forEach(g => g.material.opacity = rev ? 0.85 : 0);
  // 3D-Leuchtmittel: Tagfahrlicht immer an, Ringe bei Licht, Rücklicht bei Licht, Bremse heller
  ledDrlMat.emissiveIntensity = 3; ledHeadMat.emissiveIntensity = lit ? 5 : 0.4;
  ledTailMat.emissiveIntensity = brk ? 1.6 : lit ? 0.7 : 0.08; // nicht zu hell, sonst kippt Rot ins Orange
  brakeL.intensity = brk ? 1.5 : 0;
  headL.intensity = lit ? 900 : 0;
  for (const f of flames) { f.userData.t -= dt; f.material.opacity = f.userData.t > 0 ? 1 : 0; }
}
function focusMove(d) {
  const els = [...document.querySelectorAll(editor.isOpen ? '#editor button, #editor input' : screen === 'home' ? '#dock .tile' : '.mp section:not([hidden]) button:not([disabled]), .mp section:not([hidden]) input')].filter(e => e.offsetParent);
  if (!els.length) return; let i = els.indexOf(document.activeElement); i = i < 0 ? 0 : (i + d + els.length) % els.length; els[i].focus(); els[i].scrollIntoView({ block: 'nearest' });
}
function handleActions() {
  for (const a of input.actions.splice(0)) {
    if (a === 'full') { toggleFull(); continue; }
    if (editor.isOpen) { if (a === 'menu' || a === 'back') $('eCancel').click(); continue; }
    if (paused) {
      if (a === 'menu' || a === 'back') { const back = document.querySelector('.mp section:not([hidden]) .back'); if (back) back.click(); else if (started) closeMenu(); }
      else if (a === 'enter' && document.activeElement === game) closeMenu();
      else if (a === 'up') focusMove(-1); else if (a === 'down') focusMove(1);
      else if (a === 'leftNav' || a === 'rightNav') { const el = document.activeElement; if (el && el.type === 'range') { el.value = +el.value + (a === 'rightNav' ? 1 : -1) * +el.step; el.dispatchEvent(new Event('input')); } }
      else if (a === 'ok') { const el = document.activeElement; if (el && el.tagName === 'BUTTON' && el.closest('#menu')) el.click(); else if (screen === 'home') closeMenu(); }
      continue;
    }
    if (a === 'menu') openMenu(); else if (a === 'reset') doReset(); else if (a === 'cam') nextCam(); else if (a === 'lights') lightsOn = !lightsOn; else if (a === 'shiftUp' || a === 'shiftDown') { if (settings.gearbox !== 'manual') { settings.gearbox = 'manual'; drive.manual = true; applyGearbox(); saveSettings(); toast('Getriebe: Manuell'); } drive.shift(a === 'shiftUp' ? 1 : -1); } // Q/E = dauerhaft manuell
  }
}
let last = performance.now(), acc = 0, rumT = 0;
const H = 1 / 120;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  const K = input.poll(); handleActions();
  if (editor.isOpen) { sound.update(0, 0, 0, false); return; }
  const inGarage = paused && screen === 'garage';
  if (paused && hintPad !== input.usingPad) updHints();
  if (!paused) {
    car.drive = drive.factor; drive.manual = settings.gearbox === 'manual';
    if (race.frozen) { acc = 0; car.s.u = car.s.v = car.s.r = 0; } else { acc += dt; while (acc >= H) { car.step(H, K, track); acc -= H; } }
    // Drift-Zone und Nähe zur gelb-schwarzen Außenwand bestimmen den Bonus
    let zoneOn = false, prox = 0;
    for (const z of track.zones || []) if (inZone(car.s.ti, z, track.N)) {
      zoneOn = true; const n = track.NRM[car.s.ti], p = track.T[car.s.ti];
      const so = (car.s.x - p[0]) * n[0] + (car.s.y - p[1]) * n[1], dist = track.WALL - so * z.side - 1.0;
      prox = Math.max(prox, Math.min(1, Math.max(0, 1 - dist / 3.5)));
    }
    score.zoneOn = zoneOn; score.prox = prox;
    // Clip-Felder (Abdeckung), Hütchen, Strafen und Countdown im Rennmodus
    race.update(dt);
    score.update(dt, car, track, (zoneOn ? 1.5 : 1) * (1 + 1.5 * prox));
    drive.update(dt, car, K);
    for (const ev of drive.events.splice(0)) { if (ev === 'kick') { sound.shift(); flame(true); continue; } if (ev === 'limit') { sound.limit(); if (Math.random() < 0.5) flame(false); } else { sound.shift(); if (ev === 'up') flame(true); } }
    if (car.s.wall) { sound.hit(car.s.wall); shake = Math.min(0.6, car.s.wall * 0.05); input.rumble(Math.min(1, car.s.wall / 10), 0.6, 180); }
    rumT -= dt; if (car.s.slide > 0.2 && rumT <= 0) { input.rumble(0, car.s.slide * 0.35, 90); rumT = 0.08; }
    for (const ev of score.events.splice(0)) {
      sound.blip(ev); score.flashSub = '';
      if (ev === 'bank') { store.set('best', score.best); const g = Math.max(1, Math.round(score.lastGain / 10)); addCoins(g); score.flashSub = '+' + fmtN(g) + ' Münzen'; }
      if (ev === 'lap' && race.on) { showResult(race.finish()); continue; }
      if (ev === 'lap') {
        const id = track.def.id; let bonus = 100;
        if (!lapBest[id] || score.lastLap < lapBest[id]) { lapBest[id] = score.lastLap; store.set('laps', lapBest); score.flash = 'Neue Bestzeit ' + fmtT(score.lastLap); bonus += 250; } else score.flash = 'Runde ' + fmtT(score.lastLap);
        addCoins(bonus); score.flashSub = '+' + bonus + ' Münzen'; score.flashT = 2;
        if (score.lap % 3 === 0) { mkN = 0; mkI = 0; mkGeo.setDrawRange(0, 0); lastRW = null; } // Reifenspuren jede 3. Runde löschen
      }
    }
  }
  if (inGarage) {
    updateDyno(dt);
    sound.update(dyno.on ? dyno.rpm : 850, dyno.on && dyno.t > 1 && dyno.t < 6 ? 1 : 0, 0, dyno.on);
  } else sound.update(drive.rpm, paused ? 0 : (drive.throttle ?? K.gas), paused ? 0 : car.s.slide, !paused);
  // Tageszeit sanft überblenden
  if (todCur !== settings.tod) { todCur += Math.sign(settings.tod - todCur) * Math.min(Math.abs(settings.tod - todCur), dt * 0.6); }
  world.applyTime(todCur, TG);
  WIND.value = t / 1000;
  world.updateLamps(TG, car.s.x, car.s.y);
  effects(dt); syncCar(paused ? (inGarage ? dt : 0) : dt, inGarage);
  if (inGarage) menuCam(dt, GARAGE_POS.x, GARAGE_POS.z, true);
  else if (paused) menuCam(dt, car.s.x, car.s.y, false);
  else updateCam(dt);
  if (!paused) { hud(dt); drawMinimap(); }
  renderer.setRenderTarget(sceneRT); renderer.render(scene, camera); renderer.setRenderTarget(null);
  composer.render();
}

// ---------- Start ----------
{
  const sel = store.get('trackSel', 'p1');
  selectTrack(allTracks().find(t => t.id === sel) || PRESETS[0]);
  const n = store.get('car', null); let i = models.findIndex(x => x.name === n && owned.has(x.name)); setCar(i >= 0 ? i : 0);
  retroTextures(scene); syncUI(); applyGfx(); applyOutlines(); applyCam(); applyTod(); applyGearbox(); $('gCoins').textContent = fmtN(coins); updNow();
  game.classList.add('paused'); show('home');
  game.addEventListener('pointerdown', () => sound.init(), { once: true });
  $('msg').remove();
  requestAnimationFrame(loop);
}
