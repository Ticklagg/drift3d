// Gemeinsame Grafik-Helfer: Cel-Shading, Randlicht, Konturen, Texturen
import * as THREE from 'three';

export const GRAD = (() => {
  const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();

// Fresnel-Randlicht
export function addRim(mat, str = 0.35) {
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <tonemapping_fragment>',
      'float rimF=pow(1.0-clamp(abs(dot(normalize(vViewPosition),normal)),0.0,1.0),3.0);\ngl_FragColor.rgb+=vec3(1.0,0.96,0.88)*rimF*' + str.toFixed(2) + ';\n#include <tonemapping_fragment>');
  };
  mat.customProgramCacheKey = () => 'rim' + str.toFixed(2);
  return mat;
}
export const toon = (col, rim) => addRim(new THREE.MeshToonMaterial({ color: col, gradientMap: GRAD }), rim);
export const OUT_MAT = new THREE.MeshBasicMaterial({ color: 0x0d0d12, side: THREE.BackSide });
export const outlines = [];

export function canvasTex(w, h, draw, opts = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; Object.assign(t, opts); return t;
}
export function noiseTex(base, spread, n, rep) {
  const t = canvasTex(128, 128, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < n; i++) { const v = (Math.random() - .5) * spread; x.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return t;
}
