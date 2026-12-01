// Drift 3D – Einstiegspunkt: verbindet Welt, Physik, Eingabe, Sound und Menü
import * as THREE from 'three';
import { PRESETS, Track, store } from './track.js';
import { Car, Score, DEF, WHEELBASE } from './physics.js';
import { createWorld, buildTrack } from './world.js';
import { CARS, COLORS, buildCar, tailMat } from './cars.js';
import { outlines } from './gfx.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { createEditor } from './editor.js';

const $ = id => document.getElementById(id);
const game = $('game');
const native = window.driftNative || null; // von Electron (preload) gesetzt
const isTouch = matchMedia('(pointer:coarse)').matches;
if (isTouch) game.classList.add('touch');

// ---------- Renderer & Szene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.className = 'gl';
game.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1500);
const world = createWorld(scene);

// ---------- Zustand ----------
let custom = store.get('tracks', []);
const allTracks = () => PRESETS.concat(custom);
const settings = Object.assign({ vol: 0.6, gfxHi: !isTouch, outlines: true, cam: 0 }, store.get('settings', {}));
const lapBest = store.get('laps', {});
let track, TG;
const car = new Car();
Object.assign(car.P, store.get('tuning', {}));
const score = new Score(); score.best = store.get('best', 0);
const input = new Input(game);
const sound = new Sound(); sound.setVolume(settings.vol);

// ---------- Autos ----------
const carGroup = new THREE.Group(); scene.add(carGroup);
const paint = store.get('paint', {});
const models = CARS.map(sp => { const M = buildCar(sp); carGroup.add(M.root); if (paint[M.name]) { M.bodyMat.color.set(paint[M.name].col); if (M.wing) M.wing.visible = paint[M.name].wing !== false; } return M; });
let cur = 0;

// ---------- Spuren & Rauch ----------
const MK = 3000, mkPos = new Float32Array(MK * 18); let mkI = 0, mkN = 0;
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
const puff = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
const smoke = []; for (let i = 0; i < 160; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xeeeeee, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); smoke.push({ s, l: 0, vx: 0, vz: 0 }); }
let smI = 0;
function rearWheels() { const c = car.s, ch = Math.cos(c.h), sh = Math.sin(c.h), B = WHEELBASE.B; return [-1, 1].map(s => [c.x - B * ch - s * 0.88 * sh, c.y - B * sh + s * 0.88 * ch]); }
function effects(dt) {
  const c = car.s, w = rearWheels();
  if (c.slide > 0 && lastRW) {
    addMark(lastRW[0], w[0]); addMark(lastRW[1], w[1]);
    if (Math.random() < 0.35 + c.slide * 0.6) for (const p of w) { const o = smoke[smI]; smI = (smI + 1) % smoke.length; o.l = 1; o.s.visible = true; o.s.position.set(p[0], 0.4, p[1]); o.vx = (Math.random() - .5) * 2; o.vz = (Math.random() - .5) * 2; o.s.scale.setScalar(1); }
  }
  lastRW = c.slide > 0 ? w : null;
  for (const o of smoke) { if (o.l <= 0) continue; o.l -= dt * 0.55; o.s.position.x += o.vx * dt; o.s.position.z += o.vz * dt; o.s.position.y += dt * 0.9; o.s.scale.setScalar(1 + (1 - o.l) * 5); o.s.material.opacity = Math.max(0, o.l) * 0.42; if (o.l <= 0) o.s.visible = false; }
}

// ---------- Kamera ----------
const CAMS = [['Folgen', 7.2, 2.6, 0.45], ['Weit', 12, 5, 0.35], ['Tief', 5.2, 1.4, 0.6], ['Haube', -0.6, 1.25, 0]];
let camYaw = 0, camInit = false, shake = 0;
const camPos = new THREE.Vector3();
function updateCam(dt) {
  const c = car.s, [, dist, hgt, lagV] = CAMS[settings.cam], spd = car.speed;
  const ch = Math.cos(c.h), sh = Math.sin(c.h), vx = c.u * ch - c.v * sh, vy = c.u * sh + c.v * ch;
  if (dist < 0) { // Cockpit
    camPos.set(c.x - ch * dist, hgt, c.y - sh * dist); camera.position.copy(camPos);
    camera.lookAt(c.x + ch * 20, 1.0, c.y + sh * 20); camYaw = c.h;
  } else {
    let tgtYaw = c.h; if (spd > 3 && c.u > 0) { let d = Math.atan2(vy, vx) - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); tgtYaw = c.h + d * lagV; }
    let dy = tgtYaw - camYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); camYaw += dy * Math.min(1, dt * 4.5);
    const want = new THREE.Vector3(c.x - Math.cos(camYaw) * dist, hgt + spd * 0.02, c.y - Math.sin(camYaw) * dist);
    if (!camInit) { camPos.copy(want); camInit = true; } else camPos.lerp(want, Math.min(1, dt * 7));
    camera.position.copy(camPos);
    camera.lookAt(c.x + Math.cos(camYaw) * 3, 0.9, c.y + Math.sin(camYaw) * 3);
  }
  if (shake > 0) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake = Math.max(0, shake - dt * 2); }
  const fov = 60 + Math.min(14, spd * 0.3); if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * 0.1; camera.updateProjectionMatrix(); }
  world.sun.position.set(c.x + 40, 70, c.y + 25); world.sun.target.position.set(c.x, 0, c.y);
  world.sky.position.copy(camera.position);
  $('vig').style.opacity = Math.min(0.75, Math.max(0, (spd - 14) / 26));
}
let orbit = 0;
function menuCam(dt) {
  const c = car.s; orbit += dt * 0.3; const w = game.clientWidth, h = game.clientHeight, narrow = w < 700;
  camera.position.set(c.x + Math.cos(orbit) * 7.5, 2.4, c.y + Math.sin(orbit) * 7.5); camera.lookAt(c.x, 0.7, c.y);
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  if (narrow) camera.clearViewOffset(); else camera.setViewOffset(w, h, -Math.min(w * 0.22, 280), 0, w, h);
  world.sun.position.set(c.x + 40, 70, c.y + 25); world.sun.target.position.set(c.x, 0, c.y); world.sky.position.copy(camera.position);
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
  track = new Track(def); TG = buildTrack(scene, track, TG, world); prepMinimap();
  store.set('trackSel', def.id); doReset(); renderTracks(); updNow();
}
function doReset() {
  car.reset(track); score.reset(); mkN = 0; mkI = 0; mkGeo.setDrawRange(0, 0); lastRW = null; camInit = false; camYaw = car.s.h;
}

// ---------- Menü ----------
let paused = true, started = false;
function show(sc) {
  document.querySelectorAll('.mp section').forEach(x => x.hidden = x.dataset.s !== sc);
  if (sc === 'tracks') renderTracks();
  if (sc === 'home') { $('bDrive').textContent = started ? 'Weiter' : 'Fahren'; $('bRestart').hidden = !started; $('bQuit').hidden = !native; }
  const first = document.querySelector('.mp section:not([hidden]) button'); if (first && input.usingPad) first.focus();
}
function openMenu(sc = 'home') { paused = true; game.classList.add('paused'); $('menu').classList.add('open'); input.clear(); show(sc); }
function closeMenu() { sound.init(); $('menu').classList.remove('open'); game.classList.remove('paused'); paused = false; started = true; camInit = false; camYaw = car.s.h; camera.clearViewOffset(); game.focus(); }
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { sound.init(); sound.blip('ui'); const g = b.dataset.go; g === 'drive' ? closeMenu() : show(g); }));
$('gOpen').onclick = () => openMenu();
$('bRestart').onclick = () => { doReset(); closeMenu(); };
$('bQuit').onclick = () => native && native.quit();
function updNow() { $('mNow').textContent = 'Auto: ' + models[cur].name + ' · Strecke: ' + track.def.name; }

function setCar(i) {
  cur = Math.max(0, Math.min(models.length - 1, i)); const M = models[cur];
  models.forEach((m, k) => m.root.visible = k === cur);
  car.setStats(M.st);
  const h = '#' + M.bodyMat.color.getHexString();
  $('sw').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.c === h));
  $('mWing').disabled = !M.wing; $('mWing').textContent = M.wing ? 'Heckflügel: ' + (M.wing.visible ? 'an' : 'aus') : 'Kein Heckflügel';
  store.set('car', M.name); renderCars(); updNow();
}
const bar = (lab, v) => `<span>${lab}</span><span class="bar"><i style="width:${Math.round(Math.max(0.05, Math.min(1, v)) * 100)}%"></i></span>`;
function renderCars() {
  const el = $('clist'); el.innerHTML = '';
  models.forEach((m, k) => {
    const b = document.createElement('button'); b.className = 'crd' + (k === cur ? ' on' : '');
    const nm = document.createElement('span'); nm.textContent = m.name; const sb = document.createElement('small'); sb.textContent = m.sub;
    const br = document.createElement('span'); br.className = 'bars'; br.innerHTML = bar('Leistung', m.st.pow / 1.6) + bar('Grip', (m.st.grip - 0.7) / 0.5) + bar('Gewicht', (m.st.mass - 0.5) / 0.7);
    b.append(nm, sb, br); b.onclick = () => setCar(k); el.appendChild(b);
  });
}
function savePaint() { const M = models[cur]; paint[M.name] = { col: '#' + M.bodyMat.color.getHexString(), wing: M.wing ? M.wing.visible : true }; store.set('paint', paint); }
$('sw').innerHTML = COLORS.map(([h, n]) => `<button style="background:${h}" data-c="${h}" aria-label="${n}" title="${n}"></button>`).join('');
$('sw').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; models[cur].bodyMat.color.set(b.dataset.c); $('sw').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); savePaint(); });
$('mWing').onclick = () => { const M = models[cur]; if (!M.wing) return; M.wing.visible = !M.wing.visible; $('mWing').textContent = 'Heckflügel: ' + (M.wing.visible ? 'an' : 'aus'); savePaint(); };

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
      d.onclick = () => { if (!confirm('Strecke „' + def.name + '“ löschen?')) return; custom = custom.filter(x => x.id !== def.id); store.set('tracks', custom); if (track.def.id === def.id) selectTrack(PRESETS[0]); else renderTracks(); };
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
function applyOutlines() { outlines.forEach(o => o.visible = settings.outlines); $('mOut').textContent = 'Konturen: ' + (settings.outlines ? 'an' : 'aus'); }
function applyCam() { $('mCam').textContent = 'Kamera: ' + CAMS[settings.cam][0]; }
$('mGfx').onclick = () => { settings.gfxHi = !settings.gfxHi; applyGfx(); saveSettings(); };
$('mOut').onclick = () => { settings.outlines = !settings.outlines; applyOutlines(); saveSettings(); };
function nextCam() { settings.cam = (settings.cam + 1) % CAMS.length; camInit = false; applyCam(); saveSettings(); }
$('mCam').onclick = nextCam;
function toggleFull() { if (native) return native.toggleFullscreen(); if (document.fullscreenElement) document.exitFullscreen(); else (document.documentElement.requestFullscreen || (() => {})).call(document.documentElement); }
$('mFull').onclick = toggleFull;
$('sVol').value = settings.vol; $('vVol').textContent = Math.round(settings.vol * 100) + ' %';
$('sVol').oninput = e => { settings.vol = +e.target.value; sound.setVolume(settings.vol); $('vVol').textContent = Math.round(settings.vol * 100) + ' %'; saveSettings(); };
const sl = [['sGrip', 'grip', 'vGrip', v => v.toFixed(2) + '×'], ['sPow', 'pow', 'vPow', v => Math.round(v * 100) + ' %'], ['sSteer', 'steer', 'vSteer', v => v + '°'], ['sRear', 'rear', 'vRear', v => Math.round(v * 100) + ' %'], ['sAs', 'assist', 'vAs', v => Math.round(v * 100) + ' %']];
function syncUI() { for (const [id, k, vid, f] of sl) { $(id).value = car.P[k]; $(vid).textContent = f(car.P[k]); } }
for (const [id, k, vid, f] of sl) $(id).addEventListener('input', e => { car.P[k] = +e.target.value; $(vid).textContent = f(car.P[k]); store.set('tuning', car.P); });
$('bDef').onclick = () => { Object.assign(car.P, DEF); syncUI(); store.set('tuning', car.P); };

// ---------- HUD ----------
const GEARS = [11, 19, 27, 35, 44, 62];
function gearRpm() {
  const spd = car.speed, c = car.s; let g = 0; while (g < GEARS.length - 1 && spd > GEARS[g]) g++;
  const lo = g ? GEARS[g - 1] : 0; let rpm = 0.15 + 0.85 * Math.min(1, (spd - lo) / (GEARS[g] - lo));
  if (c.spin || c.drift) rpm = Math.max(rpm, input.K.gas ? 0.9 : rpm); if (spd < 0.5) rpm = input.K.gas ? 0.6 : 0.12;
  return [c.u < -0.5 ? 'R' : g + 1, rpm];
}
let hudT = 0;
function hud(dt) {
  hudT -= dt; const c = car.s, spd = car.speed, beta = c.u > 1 ? Math.abs(Math.atan2(c.v, c.u)) * 57.3 : 0;
  const [gear] = gearRpm();
  $('hSpd').textContent = Math.round(spd * 3.6); $('hAng').textContent = Math.round(beta) + '°'; $('hGear').textContent = gear;
  if (hudT <= 0) {
    hudT = 0.1;
    $('hPts').textContent = score.pts.toLocaleString('de-DE'); $('hBest').textContent = score.best.toLocaleString('de-DE');
    $('hLap').textContent = fmtT(score.lapT); const lb = lapBest[track.def.id]; $('hBestLap').textContent = lb ? fmtT(lb) : '–';
  }
  const cb = $('combo');
  if (score.combo > 0) { cb.style.opacity = 1; $('cVal').textContent = Math.round(score.combo).toLocaleString('de-DE'); $('cMul').textContent = 'x' + score.mult.toFixed(1); }
  else if (score.flashT > 0) { cb.style.opacity = 1; $('cVal').textContent = score.flash; $('cMul').textContent = ''; }
  else cb.style.opacity = 0;
}

// ---------- Spielschleife ----------
function resize() { const w = game.clientWidth, h = game.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(game);
let wAng = 0;
function syncCar(dt) {
  const c = car.s, M = models[cur];
  carGroup.position.set(c.x, 0, c.y); carGroup.rotation.y = -c.h;
  M.body.rotation.x = Math.max(-0.07, Math.min(0.07, -c.ay * 0.006));
  M.body.rotation.z = Math.max(-0.04, Math.min(0.04, c.ax * 0.004));
  wAng -= c.u * dt;
  for (const w of M.wheels) { if (w.front) w.piv.rotation.y = -c.st; w.spin.rotation.z = (w.front || !c.spin) ? wAng / w.r : (w.spin.rotation.z - dt * 40); }
  tailMat.color.set(input.K.brake > 0.05 ? 0xff3b30 : 0x8a1612);
}
function focusMove(d) {
  const els = [...document.querySelectorAll(editor.isOpen ? '#editor button, #editor input' : '.mp section:not([hidden]) button:not([disabled]), .mp section:not([hidden]) input')];
  if (!els.length) return; let i = els.indexOf(document.activeElement); i = i < 0 ? 0 : (i + d + els.length) % els.length; els[i].focus();
}
function handleActions() {
  for (const a of input.actions.splice(0)) {
    if (a === 'full') { toggleFull(); continue; }
    if (editor.isOpen) { if (a === 'menu' || a === 'back') $('eCancel').click(); continue; }
    if (paused) {
      if (a === 'menu' || a === 'back') { const back = document.querySelector('.mp section:not([hidden]) .back'); if (back) back.click(); else if (started) closeMenu(); }
      else if (a === 'enter' && document.activeElement === game) closeMenu();
      else if (a === 'up') focusMove(-1); else if (a === 'down') focusMove(1);
      else if (a === 'ok') { const el = document.activeElement; if (el && el.tagName === 'BUTTON' && el.closest('#menu')) el.click(); else closeMenu(); }
      continue;
    }
    if (a === 'menu') openMenu(); else if (a === 'reset') doReset(); else if (a === 'cam') nextCam();
  }
}
let last = performance.now(), acc = 0;
const H = 1 / 120;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  const K = input.poll(); handleActions();
  if (editor.isOpen) { sound.update(0, 0, 0, false); return; }
  if (!paused) {
    acc += dt; while (acc >= H) { car.step(H, K, track); acc -= H; }
    score.update(dt, car, track);
    if (car.s.wall) { sound.hit(car.s.wall); shake = Math.min(0.6, car.s.wall * 0.05); }
    for (const ev of score.events.splice(0)) {
      sound.blip(ev);
      if (ev === 'bank') store.set('best', score.best);
      if (ev === 'lap') { const id = track.def.id; if (!lapBest[id] || score.lastLap < lapBest[id]) { lapBest[id] = score.lastLap; store.set('laps', lapBest); score.flash = 'Neue Bestzeit ' + fmtT(score.lastLap); } else score.flash = 'Runde ' + fmtT(score.lastLap); score.flashT = 2; }
    }
  }
  const [, rpm] = gearRpm();
  sound.update(rpm, paused ? 0 : K.gas, paused ? 0 : car.s.slide, !paused);
  effects(dt); syncCar(paused ? 0 : dt);
  if (paused) menuCam(dt); else updateCam(dt);
  if (!paused) { hud(dt); drawMinimap(); }
  renderer.render(scene, camera);
}

// ---------- Start ----------
{
  const sel = store.get('trackSel', 'p1');
  selectTrack(allTracks().find(t => t.id === sel) || PRESETS[0]);
  const n = store.get('car', null); const i = models.findIndex(x => x.name === n); setCar(i >= 0 ? i : 0);
  syncUI(); applyGfx(); applyOutlines(); applyCam();
  game.classList.add('paused'); show('home');
  game.addEventListener('pointerdown', () => sound.init(), { once: true });
  $('msg').remove();
  requestAnimationFrame(loop);
}
