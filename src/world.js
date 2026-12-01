// 3D-Welt: Himmel, Tageszeit, Boden, Berge, Strecke mit Laternen
import * as THREE from 'three';
import { noiseTex, canvasTex } from './gfx.js';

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

  // Gras mit Mähstreifen
  const grassMat = new THREE.MeshLambertMaterial({ map: noiseTex('#5f9a45', 0.25, 2600, 220) });
  grassMat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float stp=step(0.5,fract((vWP.x+vWP.z)*0.0707));
    vec2 cel=floor(vWP.xz/14.0);float nz=fract(sin(dot(cel,vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=0.9+0.12*stp+0.1*(nz-0.5);`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), grassMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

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
    grassMat.color.setScalar(lerp(1, 0.75, U.night.value));
    if (TG && TG.userData.lampMat) {
      const a = e.lamps, L = TG.userData;
      L.lampMat.color.setRGB(lerp(0.55, 1, a), lerp(0.55, 0.88, a), lerp(0.55, 0.62, a));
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
const gravelMat = new THREE.MeshLambertMaterial({ map: noiseTex('#c4b38a', 0.5, 5000, 1), side: THREE.DoubleSide });
gravelMat.map.repeat.set(1, 1);
const SHARED = new Set([vc, gravelMat]);
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,180,0.6)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const poolTex = canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,150,0.9)'); g.addColorStop(0.5, 'rgba(255,190,110,0.35)'); g.addColorStop(1, 'rgba(255,170,80,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });

// Asphalt-Textur pro Strecke: u = 10 m entlang, v = quer über die Breite. Linien sind eingebacken.
function asphaltTex(TW) {
  const W = 512, H = 1024, pxm = H / TW;
  const t = canvasTex(W, H, (x) => {
    x.fillStyle = '#45474d'; x.fillRect(0, 0, W, H);
    // Gesteinskörnung
    for (let i = 0; i < 26000; i++) { const v = Math.random(); x.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.08 + Math.random() * 0.12})` : `rgba(255,255,255,${0.03 + Math.random() * 0.07})`; const s = Math.random() < 0.9 ? 1.5 : 3; x.fillRect(Math.random() * W, Math.random() * H, s, s); }
    // Ausbesserungen und Flecken
    for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(20,20,24,${0.08 + Math.random() * 0.1})`; const w = 40 + Math.random() * 140, h = 30 + Math.random() * 120; x.fillRect(Math.random() * (W - w), H * 0.15 + Math.random() * (H * 0.7 - h), w, h); }
    // Ideallinie mit Gummiabrieb
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.25, 'rgba(10,10,12,0.18)'); g.addColorStop(0.5, 'rgba(10,10,12,0.28)'); g.addColorStop(0.75, 'rgba(10,10,12,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // Längsrisse
    x.strokeStyle = 'rgba(15,15,18,0.5)'; x.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { let px = Math.random() * W, py = H * (0.1 + Math.random() * 0.8); x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += 10 + Math.random() * 20; py += (Math.random() - 0.5) * 14; x.lineTo(px, py); } x.stroke(); }
    // Randlinien (weiß, durchgezogen) und Mittellinie (gestrichelt, 3 m an / 7 m aus)
    const lineCol = 'rgba(240,238,230,0.92)';
    x.fillStyle = lineCol; x.fillRect(0, 0.35 * pxm, W, 0.22 * pxm); x.fillRect(0, H - 0.57 * pxm, W, 0.22 * pxm);
    x.fillRect(0, H / 2 - 0.08 * pxm, W * 0.3, 0.16 * pxm);
    // Linien leicht abgefahren
    for (let i = 0; i < 1800; i++) { x.fillStyle = 'rgba(69,71,77,0.6)'; const yy = Math.random() < 0.5 ? 0.35 * pxm + Math.random() * 0.22 * pxm : H - 0.57 * pxm + Math.random() * 0.22 * pxm; x.fillRect(Math.random() * W, yy, 2, 2); }
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  return t;
}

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
  if (old) { scene.remove(old); old.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !SHARED.has(o.material)) [].concat(o.material).forEach(m => { if (m.map && m.map !== glowTex && m.map !== poolTex) m.map.dispose(); m.dispose(); }); }); }
  const TG = new THREE.Group(); scene.add(TG);
  const { T, N, NRM, TW, WALL, bb } = tr, hw = TW / 2;
  // Fahrbahn
  strip(tr, hw, -hw, 0.06, 0.06, () => 0xffffff, new THREE.MeshLambertMaterial({ map: asphaltTex(TW), side: THREE.DoubleSide }), TG);
  // Erhöhte Curbs (rot/weiß), außen leicht ansteigend, plus dunkle Kante
  const curb = i => ((i >> 1) & 1) ? 0xd9302a : 0xf4f2ec;
  for (const s of [1, -1]) {
    strip(tr, s * hw, s * (hw + 1.5), 0.06, 0.17, curb, vc, TG);
    strip(tr, s * (hw + 1.5), s * (hw + 1.62), 0.17, 0.05, () => 0x2a2b30, vc, TG);
    // Grasnarbe zwischen Curb und Kiesbett
    strip(tr, s * (hw + 1.62), s * (hw + 3.2), 0.05, 0.05, i => (i % 6 < 3) ? 0x5c9a40 : 0x67a64a, vc, TG);
    strip(tr, s * (hw + 3.2), s * WALL, 0.045, 0.045, () => 0xffffff, gravelMat, TG, 6);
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
  // Reifenmauern
  {
    const geo = new THREE.CylinderGeometry(0.55, 0.55, 1.05, 10), cnt = [];
    for (let i = 0; i < N; i++) for (const s of [1, -1]) cnt.push([T[i][0] + NRM[i][0] * WALL * s, T[i][1] + NRM[i][1] * WALL * s, i]);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), cnt.length), d = new THREE.Object3D(), C = new THREE.Color();
    cnt.forEach((p, k) => { d.position.set(p[0], 0.52, p[1]); d.updateMatrix(); im.setMatrixAt(k, d.matrix); im.setColorAt(k, C.set((p[2] % 8 < 4) ? 0x23252b : ((p[2] >> 2) % 4 === 1 ? 0xffd400 : 0xf2f0ea))); });
    im.castShadow = im.receiveShadow = true; TG.add(im);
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
    const metal = new THREE.MeshLambertMaterial({ color: 0x3b3f47 });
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
  // Bäume
  {
    const pos = []; let tries = 0;
    while (pos.length < 300 && tries++ < 7000) {
      const x = bb[0] - 100 + Math.random() * (bb[2] - bb[0] + 200), z = bb[1] - 100 + Math.random() * (bb[3] - bb[1] + 200);
      if (tr.nearest(x, z).d > WALL + 6) pos.push([x, z, 0.7 + Math.random() * 0.8]);
    }
    const fol = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 7, 7), new THREE.MeshLambertMaterial({ color: 0xffffff }), pos.length);
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.45, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), pos.length);
    const d = new THREE.Object3D(), C = new THREE.Color();
    pos.forEach(([x, z, s], k) => {
      d.scale.set(s, s, s); d.rotation.y = Math.random() * 6; d.position.set(x, (2.4 + 3.5) * s, z); d.updateMatrix(); fol.setMatrixAt(k, d.matrix);
      fol.setColorAt(k, C.setHSL(0.3 + Math.random() * 0.06, 0.45, 0.22 + Math.random() * 0.1));
      d.position.y = 1.2 * s; d.updateMatrix(); trunk.setMatrixAt(k, d.matrix);
    });
    fol.castShadow = trunk.castShadow = true; TG.add(fol, trunk);
  }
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
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(46, 1, 2.2), new THREE.MeshLambertMaterial({ color: k % 2 ? 0x9aa3ad : 0xb7bec6 })); s.position.set(0, 0.5 + k, -k * 2.2); s.castShadow = s.receiveShadow = true; tri.add(s); }
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), new THREE.MeshLambertMaterial(), 180), d = new THREE.Object3D(), C = new THREE.Color();
    for (let k = 0; k < 180; k++) { const row = k % 5; d.position.set(-22 + Math.random() * 44, 1.45 + row, -row * 2.2 + 0.2); d.updateMatrix(); crowd.setMatrixAt(k, d.matrix); crowd.setColorAt(k, C.setHSL(Math.random(), 0.6, 0.55)); }
    tri.add(crowd); TG.userData.crowd = crowd;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(48, 0.4, 12), new THREE.MeshLambertMaterial({ color: 0xe0322b })); roof.position.set(0, 8.5, -4.5); roof.castShadow = true; tri.add(roof);
    // Flutlicht unter dem Tribünendach
    const fm = new THREE.MeshBasicMaterial({ color: 0xfff4dc });
    for (const xx of [-16, -5, 5, 16]) { const f = new THREE.Mesh(new THREE.BoxGeometry(2, 0.15, 0.6), fm); f.position.set(xx, 8.22, 1); tri.add(f); }
    for (const xx of [-23, 0, 23]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.5, 0.5), wm); p.position.set(xx, 4.25, -10); tri.add(p); }
  }
  // Berge rund um die Strecke
  if (world) {
    const mg = world.mountains; mg.traverse(o => { if (o.geometry) o.geometry.dispose(); }); mg.clear();
    const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2, R = Math.max(bb[2] - bb[0], bb[3] - bb[1]) / 2 + 420;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, r = R + Math.random() * 120, h = 90 + Math.random() * 120;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(h * 1.3, h, 6), new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(0.36, 0.2, 0.32 + Math.random() * 0.08), flatShading: true }));
      mt.position.set(cx + Math.cos(a) * r, h / 2 - 2, cz + Math.sin(a) * r); mt.rotation.y = Math.random(); mg.add(mt);
    }
  }
  return TG;
}
