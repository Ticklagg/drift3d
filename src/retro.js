// PS1-Look: niedrige Renderauflösung, 15-Bit-Farben mit Bayer-Dithering, wackelnde Eckpunkte (Vertex-Snapping),
// kleine Texturen ohne Filterung. Wird vor dem Erstellen der Materialien aktiviert.
import * as THREE from 'three';

export const RETRO = { on: true, height: 240 };

// Muss vor dem ersten Kompilieren der Shader aufgerufen werden
export function installSnap(on) {
  RETRO.on = on;
  if (!on) return;
  // Eckpunkte auf ein grobes Bildschirmraster runden (wie die Festkomma-Geometrie der PS1)
  THREE.ShaderChunk.project_vertex += `
  { vec2 snapRes = vec2(${(RETRO.height * 0.5 * 16 / 9).toFixed(1)}, ${(RETRO.height * 0.5).toFixed(1)});
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * snapRes + 0.5) / snapRes * gl_Position.w; }`;
}

// Texturen verkleinern und ohne Glättung darstellen
const done = new WeakSet();
export function retroTextures(root) {
  if (!RETRO.on) return;
  root.traverse(o => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      for (const key of ['map', 'emissiveMap']) {
        const t = m[key]; if (!t || done.has(t)) continue; done.add(t);
        const img = t.image;
        if (img && img.width && (img instanceof HTMLCanvasElement || img instanceof HTMLImageElement || (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap))) {
          const ratio = Math.max(img.width, img.height) / Math.min(img.width, img.height);
          const max = ratio >= 4 ? 256 : 128; // Schriftbanner etwas größer lassen
          const s = Math.min(1, max / Math.max(img.width, img.height));
          if (s < 1) {
            const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); t.image = c;
          }
        }
        t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.anisotropy = 1; t.needsUpdate = true;
      }
    }
  });
}

// Nachbearbeitung: niedrig aufgelöstes Bild mit Farbreduktion auf den Bildschirm
export function createRetroPass(renderer) {
  const rt = new THREE.WebGLRenderTarget(320, 240, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2(320, 240) } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res;varying vec2 vUv;
    float bayer(vec2 p){ int x=int(mod(p.x,4.0)), y=int(mod(p.y,4.0)); int i=x+y*4;
      int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[i])/16.0-0.5; }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      c=pow(max(c,0.0),vec3(1.0/2.2));            // linear -> sRGB
      vec2 px=floor(vUv*res);
      c+=bayer(px)/32.0;                           // Dithering
      c=floor(c*31.0+0.5)/31.0;                    // 5 Bit pro Kanal
      gl_FragColor=vec4(c,1.0);
    }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    resize(w, h) { const H = RETRO.height, W = Math.round(H * w / Math.max(1, h)); rt.setSize(W, H); mat.uniforms.res.value.set(W, H); },
    render(sceneMain, camera) { renderer.setRenderTarget(rt); renderer.render(sceneMain, camera); renderer.setRenderTarget(null); renderer.render(scene, cam); }
  };
}
