// 3D-Welt: Himmel, Boden, Berge und der Streckenaufbau
import * as THREE from 'three';
import { noiseTex, canvasTex } from './gfx.js';

export const SUN_DIR = new THREE.Vector3(40, 70, 25).normalize();

export function createWorld(scene) {
  scene.fog = new THREE.Fog(0xd6eaf5, 160, 700);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform vec3 sunDir;varying vec3 vD;
    void main(){float h=vD.y;vec3 top=vec3(0.18,0.47,0.84),mid=vec3(0.6,0.82,0.95),hor=vec3(0.86,0.93,0.97);
    vec3 c=mix(hor,mid,smoothstep(0.0,0.16,h));c=mix(c,top,smoothstep(0.16,0.75,h));
    float s=max(dot(vD,sunDir),0.0);c+=vec3(1.0,0.9,0.7)*(step(0.9993,s)*1.2+pow(s,14.0)*0.22);
    float cl=sin(vD.x*8.0+sin(vD.z*6.0)*1.7)*sin(vD.z*5.0+vD.x*2.6)*0.5+0.5;
    cl=smoothstep(0.62,0.8,cl)*smoothstep(0.04,0.2,h)*(1.0-smoothstep(0.3,0.55,h));
    c=mix(c,vec3(1.0),cl*0.85);gl_FragColor=vec4(c,1.0);}`
  }));
  sky.renderOrder = -1; scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xdff1ff, 0x4c7a3a, 2.3));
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
  return { sky, sun, mountains };
}

const asphalt = new THREE.MeshLambertMaterial({ map: noiseTex('#4a4c52', 0.22, 3500, 1), side: THREE.DoubleSide });
const vc = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const SHARED = new Set([asphalt, vc]);

function strip(tr, o1, o2, y, col, mat, grp) {
  const { T, N, NRM } = tr, pos = [], cols = [], uv = []; let len = 0; const C = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = T[i], b = T[j], na = NRM[i], nb = NRM[j], seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const p = [[a[0] + na[0] * o1, a[1] + na[1] * o1], [a[0] + na[0] * o2, a[1] + na[1] * o2], [b[0] + nb[0] * o1, b[1] + nb[1] * o1], [b[0] + nb[0] * o2, b[1] + nb[1] * o2]];
    const u0 = len / 10, u1 = (len + seg) / 10; len += seg;
    C.set(col(i));
    for (const [k, uu, vv] of [[0, u0, 0], [2, u1, 0], [1, u0, 1], [1, u0, 1], [2, u1, 0], [3, u1, 1]]) { pos.push(p[k][0], y, p[k][1]); uv.push(uu, vv); cols.push(C.r, C.g, C.b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const me = new THREE.Mesh(geo, mat); me.receiveShadow = true; grp.add(me); return me;
}

export function buildTrack(scene, tr, old, world) {
  if (old) { scene.remove(old); old.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !SHARED.has(o.material)) [].concat(o.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); }); }
  const TG = new THREE.Group(); scene.add(TG);
  const { T, N, NRM, TW, WALL, bb } = tr;
  strip(tr, TW / 2, -TW / 2, 0.06, () => 0xffffff, asphalt, TG);
  const curb = i => ((i >> 1) & 1) ? 0xe0322b : 0xf4f2ec;
  strip(tr, TW / 2, TW / 2 + 1.4, 0.08, curb, vc, TG);
  strip(tr, -TW / 2, -TW / 2 - 1.4, 0.08, curb, vc, TG);
  strip(tr, TW / 2 + 1.4, WALL, 0.04, () => 0xc9b98f, vc, TG);
  strip(tr, -TW / 2 - 1.4, -WALL, 0.04, () => 0xc9b98f, vc, TG);
  // Mittellinie
  {
    const pos = [];
    for (let i = 0; i < N; i += 6) { const a = T[i], b = T[(i + 2) % N], n = NRM[i]; for (const [s, t] of [[a, -1], [b, -1], [a, 1], [a, 1], [b, -1], [b, 1]]) pos.push(s[0] + n[0] * 0.18 * t, 0.1, s[1] + n[1] * 0.18 * t); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    TG.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf0ede4, side: THREE.DoubleSide })));
  }
  // Reifenmauern
  {
    const geo = new THREE.CylinderGeometry(0.55, 0.55, 1.05, 10), cnt = [];
    for (let i = 0; i < N; i++) for (const s of [1, -1]) cnt.push([T[i][0] + NRM[i][0] * WALL * s, T[i][1] + NRM[i][1] * WALL * s, i]);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), cnt.length), d = new THREE.Object3D(), C = new THREE.Color();
    cnt.forEach((p, k) => { d.position.set(p[0], 0.52, p[1]); d.updateMatrix(); im.setMatrixAt(k, d.matrix); im.setColorAt(k, C.set((p[2] % 8 < 4) ? 0x23252b : ((p[2] >> 2) % 4 === 1 ? 0xffd400 : 0xf2f0ea))); });
    im.castShadow = im.receiveShadow = true; TG.add(im);
  }
  // Bäume
  {
    const pos = []; let tries = 0;
    while (pos.length < 300 && tries++ < 7000) {
      const x = bb[0] - 100 + Math.random() * (bb[2] - bb[0] + 200), z = bb[1] - 100 + Math.random() * (bb[3] - bb[1] + 200);
      if (tr.nearest(x, z).d > WALL + 5) pos.push([x, z, 0.7 + Math.random() * 0.8]);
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
    const ban = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, TW + 4.8), [new THREE.MeshLambertMaterial({ map: tx }), new THREE.MeshLambertMaterial({ map: tx }), km, km, km, km]);
    ban.position.y = 7; ban.castShadow = true; grp.add(ban);
    const ct = canvasTex(16, 144, (x) => { for (let i = 0; i < 9; i++) { x.fillStyle = (i & 1) ? '#111' : '#fff'; x.fillRect(0, i * 16, 8, 16); x.fillStyle = (i & 1) ? '#fff' : '#111'; x.fillRect(8, i * 16, 8, 16); } }, { magFilter: THREE.NearestFilter });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2, TW), new THREE.MeshLambertMaterial({ map: ct })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.1; grp.add(fl);
    const tri = new THREE.Group(); tri.position.set(40, 0, -(WALL + 9)); grp.add(tri);
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(46, 1, 2.2), new THREE.MeshLambertMaterial({ color: k % 2 ? 0x9aa3ad : 0xb7bec6 })); s.position.set(0, 0.5 + k, -k * 2.2); s.castShadow = s.receiveShadow = true; tri.add(s); }
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.9, 0.4), new THREE.MeshLambertMaterial(), 180), d = new THREE.Object3D(), C = new THREE.Color();
    for (let k = 0; k < 180; k++) { const row = k % 5; d.position.set(-22 + Math.random() * 44, 1.45 + row, -row * 2.2 + 0.2); d.updateMatrix(); crowd.setMatrixAt(k, d.matrix); crowd.setColorAt(k, C.setHSL(Math.random(), 0.6, 0.55)); }
    tri.add(crowd); TG.userData.crowd = crowd;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(48, 0.4, 12), new THREE.MeshLambertMaterial({ color: 0xe0322b })); roof.position.set(0, 8.5, -4.5); roof.castShadow = true; tri.add(roof);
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
