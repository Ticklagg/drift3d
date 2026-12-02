// PS1-Texturen: kleine Texturen ohne Glättung (Nearest-Filter, keine Mipmaps), wie auf der PlayStation 1.
import * as THREE from 'three';

export const RETRO = { on: false }; // Pixel-Filter abgeschaltet

// Texturen verkleinern und ohne Glättung darstellen
const done = new WeakSet();
export function retroTextures(root) {
  if (!RETRO.on) return;
  root.traverse(o => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      for (const key of ['map', 'emissiveMap']) {
        const t = m[key]; if (!t || done.has(t) || t.userData.smooth) continue; done.add(t);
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
        t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; // nah pixelig, fern ohne Flimmern
      }
    }
  });
}

