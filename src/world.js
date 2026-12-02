// 3D-Welt: Himmel, Tageszeit, Boden, Berge, Strecke mit Laternen
import * as THREE from 'three';
import { noiseTex, canvasTex } from './gfx.js';
import { addForest, folMat, trunkMat } from './trees.js';
import { grassTex, asphaltPix, curbTex, gravelTex, tireTex, metalTex, concreteTex, rockTex, roofTex } from './ps1tex.js';
import { addDeco } from './deco.js';
import { computeZones, inZone } from './zones.js';
import { pix } from './ps1tex.js';

// ---------- Tageszeit: 0 = Tag, 0.5 = Abend, 1 = Nacht ----------
const KEYS = [
  { top: [0.18, 0.47, 0.84], mid: [0.6, 0.82, 0.95], hor: [0.86, 0.93, 0.97], fog: [0.84, 0.92, 0.96], fogN: 160, fogF: 700,
    hemi: 2.3, hSky: [0.87, 0.95, 1], hGnd: [0.3, 0.48, 0.23], sun: 3.2, sCol: [1, 0.95, 0.86], dir: [40, 70, 25], disc: [1, 0.9, 0.7], stars: 0, lamps: 0, clouds: 0.85 },
  { top: [0.14, 0.17, 0.42], mid: [0.72, 0.42, 0.44], hor: [1.0, 0.6, 0.32], fog: [0.78, 0.52, 0.42], fogN: 120, fogF: 600,
    hemi: 1.2, hSky: [0.95, 0.7, 0.6], hGnd: [0.25, 0.3, 0.25], sun: 2.0, sCol: [1, 0.62, 0.36], dir: [70, 12, 40], disc: [1, 0.55, 0.25], stars: 0.15, lamps: 0.75, clouds: 0.6 },
  { top: [0.008, 0.015, 0.05], mid: [0.025, 0.04, 0.1], hor: [0.07, 0.09, 0.17], fog: [0.04, 0.05, 0.09], fogN: 70, fogF: 480,
    hemi: 0.38, hSky: [0.45, 0.55, 0.9], hGnd: [0.06, 0.08, 0.1], sun: 0.55, sCol: [0.62, 0.7, 1], dir: [-40, 55, -30], disc: [0.85, 0.9, 1], stars: 1, lamps: 1, clouds: 0.12 }
];
const lerp = (a, b, t) => a + (b - a) * t;
const lerpA = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
function envAt(t) {
  const k = t <= 0.5 ? 0 : 1, f = (t - k * 0.5) * 2, A = KEYS[k], B = KEYS[k + 1], o = {};
  for (const key in A) o[key] = Array.isArray(A[key]) ? lerpA(A[key], B[key], f) : lerp(A[key], B[key], f);
  return o;
}

export function createWorld(scene) {
  scene.fog = new THREE.Fog(0xd6eaf5, 160, 700);
  const U = { sunDir: { value: new THREE.Vector3(40, 70, 25).normalize() }, top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() },
    disc: { value: new THREE.Color() }, stars: { value: 0 }, clouds: { value: 0.85 }, night: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform vec3 sunDir,top,mid,hor,disc;uniform float stars,clouds,night;varying vec3 vD;
    float hash(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    void main(){float h=vD.y;
    vec3 c=mix(hor,mid,smoothstep(0.0,0.16,h));c=mix(c,top,smoothstep(0.16,0.75,h));
    float s=max(dot(vD,sunDir),0.0);
    float size=mix(0.9993,0.9996,night);
    c+=disc*(smoothstep(size-0.0002,size,s)*1.3+pow(s,mix(14.0,60.0,night))*mix(0.25,0.15,night));
    // Sterne
    vec3 g=floor(vD*260.0);float st=step(0.9965,hash(g))*smoothstep(0.02,0.25,h);
    c+=vec3(st)*stars*(0.6+0.4*hash(g+3.0));
    float cl=sin(vD.x*8.0+sin(vD.z*6.0)*1.7)*sin(vD.z*5.0+vD.x*2.6)*0.5+0.5;
    cl=smoothstep(0.62,0.8,cl)*smoothstep(0.04,0.2,h)*(1.0-smoothstep(0.3,0.55,h));
    c=mix(c,mix(vec3(1.0),hor*1.2,night),cl*clouds);gl_FragColor=vec4(c,1.0);}`
  }));
  sky.renderOrder = -1; scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xdff1ff, 0x4c7a3a, 2.3); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2dc, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);

  const mountains = new THREE.Group(); scene.add(mountains);
  // Echte Lichter für die Laternen in Autonähe (feste Anzahl, damit keine Shader neu gebaut werden)
  const lampLights = [];
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffc887, 0, 34, 1.4); l.position.set(0, -50, 0); scene.add(l); lampLights.push(l); }

  const world = { sky, sun, hemi, mountains, lampLights, env: envAt(0), lampAmt: 0 };
  world.applyTime = (t, TG) => {
    const e = envAt(t); world.env = e; world.lampAmt = e.lamps;
    U.top.value.setRGB(...e.top); U.mid.value.setRGB(...e.mid); U.hor.value.setRGB(...e.hor); U.disc.value.setRGB(...e.disc);
    U.stars.value = e.stars; U.clouds.value = e.clouds; U.night.value = Math.max(0, t * 2 - 1);
    U.sunDir.value.set(...e.dir).normalize();
    scene.fog.color.setRGB(...e.fog); scene.fog.near = e.fogN; scene.fog.far = e.fogF;
    hemi.intensity = e.hemi; hemi.color.setRGB(...e.hSky); hemi.groundColor.setRGB(...e.hGnd);
    sun.intensity = e.sun; sun.color.setRGB(...e.sCol);
    const gk = lerp(1, 0.75, U.night.value); terrainMat.color.setScalar(gk); vergeMat.color.setScalar(gk);
    if (TG && TG.userData.lampMat) {
      const a = e.lamps, L = TG.userData;
      L.lampMat.color.setRGB(lerp(0.55, 6, a), lerp(0.55, 5, a), lerp(0.55, 3.4, a)); // über 1 = glüht im Bloom
      L.halo.material.opacity = a * 0.9; L.halo.visible = a > 0.01;
      L.pools.material.opacity = a * 0.85; L.pools.visible = a > 0.01;
    }
  };
  // Die nächsten Laternen zum Punkt (x,z) bekommen echte Lichter
  world.updateLamps = (TG, x, z) => {
    const heads = TG && TG.userData.heads; if (!heads) return;
    const order = heads.map((h, i) => [(h.x - x) ** 2 + (h.z - z) ** 2, i]).sort((a, b) => a[0] - b[0]);
    lampLights.forEach((l, k) => {
      const o = order[k]; if (!o) { l.intensity = 0; return; }
      const h = heads[o[1]]; l.position.set(h.x, h.y - 0.6, h.z); l.intensity = world.lampAmt * 220;
    });
  };
  return world;
}

// ---------- Materialien ----------
const vc = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const gravelMat = new THREE.MeshLambertMaterial({ map: gravelTex(), side: THREE.DoubleSide }); gravelMat.map.repeat.set(1, 2);
const curbMat = new THREE.MeshLambertMaterial({ map: curbTex(), side: THREE.DoubleSide });
const terrainTex = grassTex(); terrainTex.repeat.set(700, 700);
const terrainMat = new THREE.MeshLambertMaterial({ map: terrainTex, vertexColors: true });
const vergeMat = new THREE.MeshLambertMaterial({ map: grassTex(), vertexColors: true, side: THREE.DoubleSide });
const tireMat = new THREE.MeshLambertMaterial({ map: tireTex() });
const metalMat = new THREE.MeshLambertMaterial({ map: metalTex() });
const concMat = new THREE.MeshLambertMaterial({ map: concreteTex() });
const rockMat = new THREE.MeshLambertMaterial({ map: rockTex(), flatShading: true, vertexColors: true });
const roofMat = new THREE.MeshLambertMaterial({ map: roofTex() });
// Betonwand: grau mit rot-weißer Kante oben; Nähe-Wand: gelb-schwarze Schrägstreifen
const wallMat = new THREE.MeshLambertMaterial({ map: pix(32, 16, (x, W, H, R) => {
  x.fillStyle = '#b4b8bd'; x.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { x.fillStyle = ['#a6aab0', '#c1c5ca', '#9a9ea4'][i % 3]; x.fillRect(R() * W | 0, R() * H | 0, 1, 1); }
  x.fillStyle = '#d9302a'; x.fillRect(0, 0, 8, 3); x.fillRect(16, 0, 8, 3); x.fillStyle = '#f2f0ea'; x.fillRect(8, 0, 8, 3); x.fillRect(24, 0, 8, 3);
  x.fillStyle = '#7d8187'; x.fillRect(15, 3, 1, H);
}, [1, 1], 5, 0.4) });
wallMat.side = THREE.DoubleSide;
const clipMat = new THREE.MeshLambertMaterial({ map: pix(32, 16, (x, W, H) => {
  x.fillStyle = '#16181d'; x.fillRect(0, 0, W, H); x.fillStyle = '#ffd400';
  for (let k = -2; k < 6; k++) { x.beginPath(); x.moveTo(k * 8, H); x.lineTo(k * 8 + 4, H); x.lineTo(k * 8 + 4 + H, 0); x.lineTo(k * 8 + H, 0); x.fill(); }
}, [1, 1], 6, 0) });
clipMat.side = THREE.DoubleSide;
// Clip-Feld: Schraffur mit Rahmen (wird beim Treffen grün eingefärbt)
const clipFieldTex = pix(32, 16, (x, W, H) => {
  x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ffffff'; for (let k = -2; k < 6; k++) { x.beginPath(); x.moveTo(k * 8, H); x.lineTo(k * 8 + 3, H); x.lineTo(k * 8 + 3 + H, 0); x.lineTo(k * 8 + H, 0); x.fill(); }
  x.fillRect(0, 0, W, 1.5); x.fillRect(0, H - 1.5, W, 1.5);
}, [1, 1], 7, 0); clipFieldTex.wrapT = THREE.ClampToEdgeWrapping;
const zoneLineMat = new THREE.MeshBasicMaterial({ color: 0x29d3d8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 });
const SHARED = new Set([vc, gravelMat, curbMat, terrainMat, vergeMat, tireMat, metalMat, concMat, rockMat, roofMat, folMat, trunkMat, wallMat, clipMat, zoneLineMat]);

// Geländehöhe: flach an der Strecke, außen Hügel und Senken
function makeHeight(tr) {
  const { WALL } = tr, smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const n = (x, z) => Math.sin(x * 0.0091 + 1.3) * Math.cos(z * 0.0083 - 0.7) * 0.55 + Math.sin(x * 0.023 + z * 0.017) * 0.28 + Math.sin(-x * 0.051 + z * 0.044 + 2.1) * 0.12 + Math.sin(x * 0.11 - z * 0.09) * 0.05;
  return (x, z, d) => { if (d === undefined) d = tr.nearest(x, z).d; const s = smooth(WALL + 25, WALL + 160, d); return s * (n(x, z) * 46 + 12) + smooth(WALL + 8, WALL + 40, d) * Math.sin(x * 0.07) * Math.cos(z * 0.06) * 0.8; };
}
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,180,0.6)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const poolTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,150,0.9)'); g.addColorStop(0.5, 'rgba(255,190,110,0.35)'); g.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });

// Streifen entlang der Strecke von Versatz o1 bis o2, Höhe y1 (innen) bis y2 (außen)
function strip(tr, o1, o2, y1, y2, col, mat, grp, uLen = 10) {
  const { T, N, NRM } = tr, pos = [], cols = [], uv = []; let len = 0; const C = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = T[i], b = T[j], na = NRM[i], nb = NRM[j], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const p = [[a[0] + na[0] * o1, y1, a[1] + na[1] * o1], [a[0] + na[0] * o2, y2, a[1] + na[1] * o2], [b[0] + nb[0] * o1, y1, b[1] + nb[1] * o1], [b[0] + nb[0] * o2, y2, b[1] + nb[1] * o2]];
    const u0 = len / uLen, u1 = (len + seg) / uLen; len += seg;
    C.set(col(i));
    for (const [k, uu, vv] of [[0, u0, 0], [2, u1, 0], [1, u0, 1], [1, u0, 1], [2, u1, 0], [3, u1, 1]]) { pos.push(...p[k]); uv.push(uu, vv); cols.push(C.r, C.g, C.b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; grp.add(me); return me;
}

export function buildTrack(scene, tr, old, world) {
  if (old) { scene.remove(old); old.traverse(o => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); if (o.material && !SHARED.has(o.material)) [].concat(o.material).forEach(m => { if (m.map && m.map !== glowTex && m.map !== poolTex) m.map.dispose(); m.dispose(); }); }); }
  const TG = new THREE.Group(); scene.add(TG);
  const { T, N, NRM, TW, WALL, bb } = tr, hw = TW / 2;
  // Fahrbahn
  strip(tr, hw, -hw, 0.06, 0.06, () => 0xffffff, new THREE.MeshLambertMaterial({ map: asphaltPix(TW), side: THREE.DoubleSide }), TG);
  // Erhöhte Curbs (rot/weiß), außen leicht ansteigend, plus dunkle Kante
  for (const s of [1, -1]) {
    strip(tr, s * hw, s * (hw + 1.5), 0.06, 0.17, () => 0xffffff, curbMat, TG, 5);
    strip(tr, s * (hw + 1.5), s * (hw + 1.62), 0.17, 0.05, () => 0x2a2b30, vc, TG);
    // Grasnarbe zwischen Curb und Kiesbett
    strip(tr, s * (hw + 1.62), s * (hw + 3.2), 0.05, 0.05, i => (i % 6 < 3) ? 0xffffff : 0xe6f0e0, vergeMat, TG, 2);
    strip(tr, s * (hw + 3.2), s * WALL, 0.045, 0.045, () => 0xffffff, gravelMat, TG, 3);
  }
  // Startaufstellung: weiße Startkästen
  {
    const pos = [], a0 = T[0];
    for (let k = 1; k <= 4; k++) {
      const i = Math.min(N - 1, N - k * 4), p = T[i], n = NRM[i], d = [p[0] - a0[0], p[1] - a0[1]];
      for (const s of [-0.25, 0.25]) {
        const cx = p[0] + n[0] * s * TW, cy = p[1] + n[1] * s * TW, tx = -n[1], ty = n[0];
        const q = [[cx - n[0] * 1.4 + tx * 0.1, cy - n[1] * 1.4 + ty * 0.1], [cx + n[0] * 1.4 + tx * 0.1, cy + n[1] * 1.4 + ty * 0.1], [cx - n[0] * 1.4 - tx * 0.1, cy - n[1] * 1.4 - ty * 0.1], [cx + n[0] * 1.4 - tx * 0.1, cy + n[1] * 1.4 - ty * 0.1]];
        for (const k2 of [0, 1, 2, 2, 1, 3]) pos.push(q[k2][0], 0.075, q[k2][1]);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    TG.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe8e6de, side: THREE.DoubleSide })));
  }
  // Betonwände als Streckenbegrenzung (statt Reifenstapel); in Kurven gelb-schwarze Nähe-Wände
  const zones = computeZones(tr); tr.zones = zones;
  {
    const clipAt = (i, side) => zones.some(z => z.side === side && inZone(i, z, N));
    const build = (side, wantClip, mat) => {
      const pos = [], uv = []; let len = 0;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N, a = T[i], b = T[j], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u0 = len / 4, u1 = (len + seg) / 4; len += seg;
        if (clipAt(i, side) !== wantClip) continue;
        const na = NRM[i], nb = NRM[j], o = side * WALL, ob = side * (WALL + 0.45);
        const A = [a[0] + na[0] * o, a[1] + na[1] * o], Bp = [b[0] + nb[0] * o, b[1] + nb[1] * o];
        const A2 = [a[0] + na[0] * ob, a[1] + na[1] * ob], B2 = [b[0] + nb[0] * ob, b[1] + nb[1] * ob];
        const H = 1.05;
        // Vorderseite (zur Strecke), Oberkante, Rückseite
        const quads = [[A, Bp, 0, H, 0, 1], [A2, B2, 0, H, 0, 1]];
        for (const [P0, P1, y0, y1, v0, v1] of quads) {
          const q = [[P0[0], y0, P0[1], u0, v0], [P1[0], y0, P1[1], u1, v0], [P0[0], y1, P0[1], u0, v1], [P0[0], y1, P0[1], u0, v1], [P1[0], y0, P1[1], u1, v0], [P1[0], y1, P1[1], u1, v1]];
          for (const t of q) { pos.push(t[0], t[1], t[2]); uv.push(t[3], t[4]); }
        }
        const top = [[A[0], H, A[1], u0, 0.95], [Bp[0], H, Bp[1], u1, 0.95], [A2[0], H, A2[1], u0, 1], [A2[0], H, A2[1], u0, 1], [Bp[0], H, Bp[1], u1, 0.95], [B2[0], H, B2[1], u1, 1]];
        for (const t of top) { pos.push(t[0], t[1], t[2]); uv.push(t[3], t[4]); }
      }
      if (!pos.length) return;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; TG.add(m);
    };
    for (const side of [1, -1]) { build(side, false, wallMat); build(side, true, clipMat); }
    // Drift-Zonen: türkise Randmarkierung auf dem Asphalt
    const zp = [];
    for (const z of zones) for (let i = z.i0; i !== z.i1; i = (i + 1) % N) {
      const j = (i + 1) % N; if (i % 2) continue;
      for (const s2 of [1, -1]) {
        const o1 = s2 * (TW / 2 - 0.55), o2 = s2 * (TW / 2 - 0.25), a = T[i], b = T[j], na = NRM[i], nb = NRM[j];
        const q = [[a[0] + na[0] * o1, a[1] + na[1] * o1], [a[0] + na[0] * o2, a[1] + na[1] * o2], [b[0] + nb[0] * o1, b[1] + nb[1] * o1], [b[0] + nb[0] * o2, b[1] + nb[1] * o2]];
        for (const k of [0, 2, 1, 1, 2, 3]) zp.push(q[k][0], 0.075, q[k][1]);
      }
    }
    if (zp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(zp, 3)); TG.add(new THREE.Mesh(g, zoneLineMat)); }
    // Clip-Felder: aufgemalte Felder am Scheitelpunkt (innen) und außen. Mit dem Heck im Drift treffen = Bonus.
    const clips = [];
    for (const z of zones) {
      const idx = []; for (let i = z.i0; ; i = (i + 1) % N) { idx.push(i); if (i === z.i1) break; }
      const mid = idx[idx.length >> 1];
      for (const [kind, side, o0, o1] of [['innen', -z.side, TW / 2 - 4.2, TW / 2 - 0.6], ['außen', z.side, TW / 2 - 4.2, TW / 2 - 0.6]]) {
        const span = kind === 'innen' ? 4 : 6, a0 = (mid - span + N) % N, a1 = (mid + span) % N;
        const pos = [], uv = [], col = []; let u = 0, n = 0;
        for (let i = a0; i !== a1; i = (i + 1) % N) {
          const j = (i + 1) % N, A = T[i], Bp = T[j], na = NRM[i], nb = NRM[j], seg = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]);
          const q = [[A[0] + na[0] * side * o0, A[1] + na[1] * side * o0, u, 0], [A[0] + na[0] * side * o1, A[1] + na[1] * side * o1, u, 1], [Bp[0] + nb[0] * side * o0, Bp[1] + nb[1] * side * o0, u + seg / 3, 0], [Bp[0] + nb[0] * side * o1, Bp[1] + nb[1] * side * o1, u + seg / 3, 1]];
          for (const k of [0, 2, 1, 1, 2, 3]) { pos.push(q[k][0], 0.08, q[k][1]); uv.push(q[k][2], q[k][3]); col.push(1, 0.48, 0.16); }
          u += seg / 3; n++;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        // Farbe pro Abschnitt: überfahrene Teile leuchten grün (race.js)
        const mat = new THREE.MeshBasicMaterial({ map: clipFieldTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
        const mesh = new THREE.Mesh(g, mat); TG.add(mesh);
        clips.push({ i0: a0, i1: (a1 - 1 + N) % N, n, side, o0, o1, kind, mesh });
      }
    }
    TG.userData.clips = clips;
  }
  // Laternen alle ~42 m, Seiten abwechselnd, Kopf ragt über die Strecke
  {
    const heads = [], posts = []; let acc = 21, side = 1;
    for (let i = 0; i < N; i++) {
      const a = T[i], b = T[(i + 1) % N]; acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc < 42) continue; acc = 0; side = -side;
      const n = NRM[i], bx = a[0] + n[0] * side * (WALL + 2.2), bz = a[1] + n[1] * side * (WALL + 2.2);
      if (tr.nearest(bx, bz).d < WALL + 1.5) continue; // nicht in eine andere Kurve stellen
      const hx = a[0] + n[0] * side * (WALL - 2.2), hz = a[1] + n[1] * side * (WALL - 2.2);
      posts.push({ bx, bz, hx, hz, ang: Math.atan2(hz - bz, hx - bx) }); heads.push({ x: hx, y: 7.6, z: hz });
    }
    const n = posts.length, d = new THREE.Object3D();
    const metal = metalMat;
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.2, 8, 8), metal, n);
    const base = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.45, 0.6, 8), new THREE.MeshLambertMaterial({ color: 0x8d939c }), n);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.12), metal, n);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x8c8c8c });
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.22, 0.5), metal, n);
    const bulb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.06, 0.38), lampMat, n);
    posts.forEach((p, k) => {
      d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
      d.position.set(p.bx, 4, p.bz); d.updateMatrix(); pole.setMatrixAt(k, d.matrix);
      d.position.set(p.bx, 0.3, p.bz); d.updateMatrix(); base.setMatrixAt(k, d.matrix);
      const len = Math.hypot(p.hx - p.bx, p.hz - p.bz);
      d.rotation.y = -p.ang; d.scale.set(len, 1, 1); d.position.set((p.bx + p.hx) / 2, 7.85, (p.bz + p.hz) / 2); d.updateMatrix(); arm.setMatrixAt(k, d.matrix);
      d.scale.set(1, 1, 1); d.position.set(p.hx, 7.75, p.hz); d.updateMatrix(); head.setMatrixAt(k, d.matrix);
      d.position.y = 7.62; d.updateMatrix(); bulb.setMatrixAt(k, d.matrix);
    });
    pole.castShadow = head.castShadow = arm.castShadow = true;
    TG.add(pole, base, arm, head, bulb);
    // Lichthof um die Lampe und Lichtkegel auf dem Boden
    const hp = new Float32Array(n * 3); heads.forEach((h, k) => hp.set([h.x, h.y - 0.15, h.z], k * 3));
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    const halo = new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex, size: 5.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    halo.visible = false; TG.add(halo);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 }), n);
    d.rotation.set(-Math.PI / 2, 0, 0); d.scale.set(1, 1, 1);
    heads.forEach((h, k) => { d.position.set(h.x, 0.19, h.z); d.updateMatrix(); pools.setMatrixAt(k, d.matrix); });
    pools.visible = false; pools.renderOrder = 2; TG.add(pools);
    Object.assign(TG.userData, { heads, lampMat, halo, pools });
  }
  // Gelände: 2,4 km Fläche mit Hügeln, Farbe nach Höhe
  const hAt = makeHeight(tr);
  const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2;
  {
    const geo = new THREE.PlaneGeometry(2400, 2400, 140, 140); geo.rotateX(-Math.PI / 2); geo.translate(cx, 0, cz);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), C = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = hAt(x, z); p.setY(i, h);
      const k = Math.random() * 0.06;
      if (h > 34) C.setRGB(0.78 + k, 0.76 + k, 0.62 + k); else if (h > 18) C.setRGB(0.95 + k, 0.92 + k, 0.62); else if (h < -6) C.setRGB(0.72, 0.85 + k, 0.7); else C.setRGB(0.92 + k, 1, 0.9 + k);
      col.set([C.r, C.g, C.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, terrainMat); ground.receiveShadow = true; TG.add(ground);
  }
  // Bäume im Low-Poly-Stil (siehe trees.js), stehen auf dem Gelände
  {
    const spots = []; let tries = 0;
    while (spots.length < 420 && tries++ < 9000) {
      const x = bb[0] - 180 + Math.random() * (bb[2] - bb[0] + 360), z = bb[1] - 180 + Math.random() * (bb[3] - bb[1] + 360);
      const d = tr.nearest(x, z).d;
      if (d > WALL + 6) spots.push([x, z, hAt(x, z, d) - 0.2]);
    }
    addForest(TG, spots, Math.round(tr.length));
  }
  addDeco(TG, tr, hAt);
  // Start-Portal, Zielflagge, Tribüne
  {
    const a = T[0], ang = Math.atan2(T[1][1] - a[1], T[1][0] - a[0]);
    const grp = new THREE.Group(); grp.position.set(a[0], 0, a[1]); grp.rotation.y = -ang; TG.add(grp);
    const wm = new THREE.MeshLambertMaterial({ color: 0xf2f0ea }), km = new THREE.MeshLambertMaterial({ color: 0x1d1f25 });
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), wm); p.position.set(0, 3.5, s * (TW / 2 + 2)); p.castShadow = true; grp.add(p); }
    const tx = canvasTex(512, 64, (x) => { x.fillStyle = '#16181d'; x.fillRect(0, 0, 512, 64); x.fillStyle = '#ffd400'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.fillText('DRIFT  ·  START  ·  DRIFT', 256, 46); });
    const banMat = new THREE.MeshBasicMaterial({ map: tx });
    const ban = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, TW + 4.8), [banMat, banMat, km, km, km, km]);
    ban.position.y = 7; ban.castShadow = true; grp.add(ban);
    const ct = canvasTex(16, 144, (x) => { for (let i = 0; i < 9; i++) { x.fillStyle = (i & 1) ? '#111' : '#fff'; x.fillRect(0, i * 16, 8, 16); x.fillStyle = (i & 1) ? '#fff' : '#111'; x.fillRect(8, i * 16, 8, 16); } }, { magFilter: THREE.NearestFilter });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2, TW), new THREE.MeshLambertMaterial({ map: ct })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.08; grp.add(fl);
    const tri = new THREE.Group(); tri.position.set(40, 0, -(WALL + 9)); grp.add(tri);
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(46, 1, 2.2), concMat); s.position.set(0, 0.5 + k, -k * 2.2); s.castShadow = s.receiveShadow = true; tri.add(s); }
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), new THREE.MeshLambertMaterial(), 180), d = new THREE.Object3D(), C = new THREE.Color();
    for (let k = 0; k < 180; k++) { const row = k % 5; d.position.set(-22 + Math.random() * 44, 1.45 + row, -row * 2.2 + 0.2); d.updateMatrix(); crowd.setMatrixAt(k, d.matrix); crowd.setColorAt(k, C.setHSL(Math.random(), 0.6, 0.55)); }
    tri.add(crowd); TG.userData.crowd = crowd;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(48, 0.4, 12), roofMat); roof.position.set(0, 8.5, -4.5); roof.castShadow = true; tri.add(roof);
    // Flutlicht unter dem Tribünendach
    const fm = new THREE.MeshBasicMaterial({ color: 0xfff4dc });
    for (const xx of [-16, -5, 5, 16]) { const f = new THREE.Mesh(new THREE.BoxGeometry(2, 0.15, 0.6), fm); f.position.set(xx, 8.22, 1); tri.add(f); }
    for (const xx of [-23, 0, 23]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.5, 0.5), wm); p.position.set(xx, 4.25, -10); tri.add(p); }
  }
  // Berge rund um die Strecke
  if (world) {
    const mg = world.mountains; mg.traverse(o => { if (o.geometry) o.geometry.dispose(); }); mg.clear();
    const R = Math.max(bb[2] - bb[0], bb[3] - bb[1]) / 2 + 520;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, r = R + Math.random() * 120, h = 90 + Math.random() * 120;
      const g = new THREE.ConeGeometry(h * 1.3, h, 7, 3); const gp = g.attributes.position, gc = new Float32Array(gp.count * 3);
      for (let k = 0; k < gp.count; k++) { const yy = (gp.getY(k) + h / 2) / h; if (yy > 0.02 && yy < 0.98) { gp.setX(k, gp.getX(k) * (0.85 + Math.random() * 0.3)); gp.setZ(k, gp.getZ(k) * (0.85 + Math.random() * 0.3)); } gc.set(yy > 0.8 ? [1.6, 1.6, 1.6] : [0.9 + yy * 0.3, 0.95 + yy * 0.2, 0.9], k * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(gc, 3)); g.computeVertexNormals();
      const mt = new THREE.Mesh(g, rockMat);
      const mx = cx + Math.cos(a) * r, mz = cz + Math.sin(a) * r;
      mt.position.set(mx, h / 2 + hAt(mx, mz) - 4, mz); mt.rotation.y = Math.random(); mg.add(mt);
    }
  }
  return TG;
}
