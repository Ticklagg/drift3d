// Prozedurale Texturen: entworfen auf kleinem Raster, ausgegeben hochaufgelöst und weich (siehe pix).
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// Texturen werden in 6-facher Auflösung gezeichnet. soft > 0: weichgezeichnet und mit feinem Korn (natürliche Flächen),
// soft = 0: scharfe Grafik (Schilder, Streifen). Kein Pixel-Look mehr.
const HQ = 6;
export function pix(w, h, draw, rep = [1, 1], seed = 1, soft = 0.6) {
  const W = w * HQ, H = h * HQ;
  const src = document.createElement('canvas'); src.width = W; src.height = H;
  const x = src.getContext('2d'); x.scale(HQ, HQ); draw(x, w, h, rng(seed));
  let cv = src;
  if (soft > 0) {
    // kachelbar weichzeichnen: 3x3 gekachelt zeichnen, blurren, Mitte ausschneiden
    const big = document.createElement('canvas'); big.width = W * 3; big.height = H * 3;
    const b = big.getContext('2d'); b.filter = 'blur(' + (soft * HQ * 0.5).toFixed(1) + 'px)';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.drawImage(src, i * W, j * H);
    cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); c.drawImage(big, W, H, W, H, 0, 0, W, H);
    // feines Korn
    const id = c.getImageData(0, 0, W, H), d = id.data, R = rng(seed + 99);
    for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    c.putImageData(id, 0, 0);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16; t.userData.smooth = true;
  return t;
}
const P = (x, c, X, Y, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(X, Y, w, h); };
const pick = (R, a) => a[Math.floor(R() * a.length)];

// Gras: vier Grüntöne, Halme als 1x2-Pixel
export const grassTex = () => pix(64, 64, (x, W, H, R) => {
  P(x, '#5a7442', 0, 0, W, H);
  for (let i = 0; i < 900; i++) P(x, pick(R, ['#536b3d', '#627c49', '#4b6237', '#6b8450', '#706f45']), R() * W | 0, R() * H | 0);
  for (let i = 0; i < 140; i++) { const X = R() * W | 0, Y = R() * H | 0; P(x, '#3f5330', X, Y, 1, 2); P(x, '#7a8f58', X, Y - 1); }
  for (let i = 0; i < 6; i++) { const X = R() * W | 0, Y = R() * H | 0; P(x, pick(R, ['#e9e27a', '#f2f0ea', '#d86fa0']), X, Y); }
}, [1, 1], 7);

// Asphalt pro Streckenbreite: 64 px = 10 m entlang, 128 px quer, Linien eingebacken
export function asphaltPix(TW) {
  return pix(64, 128, (x, W, H, R) => {
    P(x, '#4a4c52', 0, 0, W, H);
    for (let i = 0; i < 1400; i++) P(x, pick(R, ['#43454b', '#525459', '#3d3f44', '#57595e']), R() * W | 0, R() * H | 0);
    // Gummiabrieb in der Mitte (gerastert)
    for (let y = 0; y < H; y++) { const d = Math.abs(y / H - 0.5); if (d < 0.28) for (let X = 0; X < W; X++) if (R() < 0.35 - d) P(x, '#3a3b40', X, y); }
    // Risse
    for (let i = 0; i < 4; i++) { let X = R() * W | 0, Y = 12 + R() * (H - 24) | 0; for (let k = 0; k < 10; k++) { P(x, '#2f3034', X, Y); X = (X + 1) % W; if (R() < 0.4) Y += R() < 0.5 ? 1 : -1; } }
    // Linien
    const pxm = H / TW, lw = Math.max(1, Math.round(0.22 * pxm)), off = Math.max(1, Math.round(0.35 * pxm));
    P(x, '#e8e6dc', 0, off, W, lw); P(x, '#e8e6dc', 0, H - off - lw, W, lw);
    P(x, '#e8e6dc', 0, (H >> 1) - 1, 19, 2);
    for (let i = 0; i < 40; i++) P(x, '#9fa0a0', R() * W | 0, R() < 0.5 ? off + (R() * lw | 0) : H - off - lw + (R() * lw | 0));
  }, [1, 1], 11, 0.25);
}

// Curbs: rot/weiße Blöcke, dunkle Fugen. 32 px = 5 m
export const curbTex = () => pix(32, 8, (x, W, H, R) => {
  P(x, '#cf2f28', 0, 0, 16, H); P(x, '#efede5', 16, 0, 16, H);
  for (let i = 0; i < 40; i++) { const X = R() * W | 0; P(x, X < 16 ? '#b52923' : '#d9d6cc', X, R() * H | 0); }
  P(x, '#2a2b30', 0, H - 1, W, 1); P(x, '#00000033', 15, 0, 1, H); P(x, '#00000033', 31, 0, 1, H);
}, [1, 1], 3, 0);

export const gravelTex = () => pix(32, 32, (x, W, H, R) => {
  P(x, '#bba982', 0, 0, W, H);
  for (let i = 0; i < 260; i++) { const c = pick(R, ['#a8966f', '#cdbd96', '#958564', '#ddd0ad']); const X = R() * W | 0, Y = R() * H | 0; P(x, c, X, Y, R() < 0.3 ? 2 : 1, 1); }
}, [1, 1], 5);

// Reifen: hellgrau, damit die Instanzfarbe (schwarz/gelb/weiß) durchkommt
export const tireTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#d8d8d8', 0, 0, W, H);
  for (let y = 0; y < H; y += 3) P(x, '#9a9a9a', 0, y, W, 1);
  for (let i = 0; i < 20; i++) P(x, '#bcbcbc', R() * W | 0, R() * H | 0);
  P(x, '#7a7a7a', 0, 0, W, 1); P(x, '#7a7a7a', 0, H - 1, W, 1);
}, [3, 1], 9);

export const metalTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#5d636c', 0, 0, W, H);
  for (let i = 0; i < 40; i++) P(x, pick(R, ['#545a62', '#69707a', '#4a5058']), R() * W | 0, R() * H | 0);
  P(x, '#7d8590', 0, 0, 1, H);
  for (let i = 0; i < 4; i++) P(x, '#8a5a3a', R() * W | 0, R() * H | 0); // Rostflecken
}, [1, 2], 13);

export const concreteTex = () => pix(32, 32, (x, W, H, R) => {
  P(x, '#a9adb3', 0, 0, W, H);
  for (let i = 0; i < 260; i++) P(x, pick(R, ['#9da1a8', '#b4b8bd', '#93979e']), R() * W | 0, R() * H | 0);
  P(x, '#85898f', 0, 15, W, 1); P(x, '#85898f', 15, 0, 1, 15); P(x, '#85898f', 7, 16, 1, 16);
}, [4, 1], 17);

export const rockTex = () => pix(32, 32, (x, W, H, R) => {
  P(x, '#6f7a66', 0, 0, W, H);
  for (let i = 0; i < 300; i++) P(x, pick(R, ['#66705e', '#7a856f', '#5c6555', '#88927a']), R() * W | 0, R() * H | 0);
  for (let i = 0; i < 5; i++) { let X = R() * W | 0, Y = R() * H | 0; for (let k = 0; k < 7; k++) { P(x, '#4d5547', X, Y); Y = (Y + 1) % H; X += R() < 0.5 ? 1 : 0; } }
}, [3, 3], 19);

// Nadeln/Laub: hell, Instanzfarbe färbt ein
export const needleTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#c8c8c8', 0, 0, W, H);
  for (let i = 0; i < 70; i++) P(x, pick(R, ['#a8a8a8', '#e2e2e2', '#949494']), R() * W | 0, R() * H | 0);
  for (let y = 2; y < H; y += 4) for (let X = 0; X < W; X += 2) P(x, '#9c9c9c', X + (y & 2 ? 1 : 0), y);
}, [2, 2], 23);
export const barkTex = () => pix(8, 16, (x, W, H, R) => {
  P(x, '#cfcfcf', 0, 0, W, H);
  for (let X = 0; X < W; X += 3) P(x, '#9a9a9a', X, 0, 1, H);
  for (let i = 0; i < 14; i++) P(x, '#b0b0b0', R() * W | 0, R() * H | 0);
}, [2, 3], 29);

export const roofTex = () => pix(16, 16, (x, W, H) => {
  P(x, '#d9342c', 0, 0, W, H);
  for (let X = 0; X < W; X += 4) { P(x, '#b42a23', X, 0, 1, H); P(x, '#ee5a50', X + 1, 0, 1, H); }
}, [12, 3], 31, 0);

// Werbetafel mit Pixelschrift
export function signTex(text, bg, fg, w = 64, h = 16) {
  return pix(w, h, (x) => {
    P(x, bg, 0, 0, w, h); P(x, fg, 0, 0, w, 1); P(x, fg, 0, h - 1, w, 1);
    x.fillStyle = fg; x.font = `bold ${h - 5}px monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 1);
  }, [1, 1], text.length, 0);
}
// Richtungspfeile für Kurven (gelb/schwarz)
export const chevronTex = () => pix(32, 16, (x, W, H) => {
  P(x, '#16181d', 0, 0, W, H);
  x.fillStyle = '#ffd400';
  for (let k = 0; k < 3; k++) { const o = 2 + k * 10; for (let y = 0; y < H; y++) { const dx = Math.abs(y - H / 2 + 0.5) | 0; x.fillRect(o + dx, y, 4, 1); } }
}, [1, 1], 37, 0);
export const hayTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#d8b860', 0, 0, W, H);
  for (let i = 0; i < 80; i++) P(x, pick(R, ['#c4a24c', '#e8cc78', '#b8963f']), R() * W | 0, R() * H | 0, 2, 1);
}, [2, 1], 41);
export const woodTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#8a5a32', 0, 0, W, H);
  for (let y = 0; y < H; y += 4) P(x, '#6b4325', 0, y, W, 1);
  for (let i = 0; i < 30; i++) P(x, '#9c6a3d', R() * W | 0, R() * H | 0, 2, 1);
}, [2, 2], 43);

// ---------- Auto-Texturen ----------
// Reifenflanke: Gummi mit Schriftzug-Punkten, Mitte transparent (Felge liegt davor)
export const tireSideTex = () => pix(64, 64, (x, W, H, R) => {
  P(x, '#1b1c1f', 0, 0, W, H);
  for (let i = 0; i < 300; i++) P(x, pick(R, ['#17181a', '#232428', '#1f2023']), R() * W | 0, R() * H | 0);
  // Schriftzug-Bogen
  for (let a = 0; a < 360; a += 3) { if ((a > 20 && a < 110) || (a > 200 && a < 290)) { const r = 27, X = 32 + Math.cos(a * Math.PI / 180) * r, Y = 32 + Math.sin(a * Math.PI / 180) * r; if (R() < 0.75) P(x, '#6b6d72', X | 0, Y | 0); } }
  // Felgenhorn-Kante
  for (let a = 0; a < 360; a += 2) { const r = 21, X = 32 + Math.cos(a * Math.PI / 180) * r, Y = 32 + Math.sin(a * Math.PI / 180) * r; P(x, '#2e3034', X | 0, Y | 0); }
}, [1, 1], 51);
// Lauffläche: Profilblöcke mit Längsrillen
export const treadTex = () => pix(32, 16, (x, W, H, R) => {
  P(x, '#202124', 0, 0, W, H);
  for (let X = 0; X < W; X += 4) for (let Y = 0; Y < H; Y++) if (Y % 8 !== 3 && Y % 8 !== 4) P(x, (X + (Y > 7 ? 2 : 0)) % 8 < 4 ? '#2a2b2f' : '#1a1b1d', X, Y, 3, 1);
  P(x, '#111214', 0, 3, W, 2); P(x, '#111214', 0, 11, W, 2);
  for (let i = 0; i < 30; i++) P(x, '#34363a', R() * W | 0, R() * H | 0);
}, [6, 1], 53);
// Felge: geschmiedete Doppelspeichen in Graphit, orange Bremssattel, Zentralmutter
export const rimTex = () => pix(64, 64, (x, W, H, R) => {
  const c = 32;
  P(x, '#0e0f11', 0, 0, W, H); // Tiefe hinter den Speichen
  // Bremsscheibe + Sattel
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const d = Math.hypot(X - c + 0.5, y - c + 0.5); if (d < 26 && d > 9) P(x, (Math.atan2(y - c, X - c) * 7 | 0) % 2 ? '#4a4c50' : '#55575c', X, y); }
  P(x, '#ff6a13', 38, 10, 9, 14); P(x, '#c94f0a', 38, 22, 9, 2); P(x, '#ffffff', 41, 14, 3, 2);
  // Felgenbett
  for (let a = 0; a < 360; a += 1) for (let r = 28; r < 32; r++) { const X = c + Math.cos(a * Math.PI / 180) * r, Y = c + Math.sin(a * Math.PI / 180) * r; P(x, r < 30 ? '#6d7178' : '#9aa0a8', X | 0, Y | 0); }
  // 10 Speichen (5 Paare)
  for (let k = 0; k < 5; k++) for (const off of [-0.11, 0.11]) {
    const a = k / 5 * Math.PI * 2 + off;
    for (let r = 6; r < 29; r += 0.5) for (let w = -1.2; w <= 1.2; w += 0.6) { const X = c + Math.cos(a) * r - Math.sin(a) * w, Y = c + Math.sin(a) * r + Math.cos(a) * w; P(x, w > 0.5 ? '#8b9098' : w < -0.5 ? '#3c3f45' : '#62666d', X | 0, Y | 0); }
  }
  // Nabe + Zentralmutter
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const d = Math.hypot(X - c + 0.5, y - c + 0.5); if (d < 7) P(x, d < 3 ? '#ff6a13' : d < 4 ? '#1a1b1d' : '#7a7f87', X, y); }
}, [1, 1], 57);
// Scheiben: dunkel getönt mit Spiegelstreifen
export const glassTex = () => pix(32, 32, (x, W, H) => {
  P(x, '#1d2633', 0, 0, W, H);
  for (let y = 0; y < H; y++) { P(x, '#2a3646', (y * 1.0 + 4) % W | 0, y, 5, 1); P(x, '#3a4a5e', (y * 1.0 + 6) % W | 0, y, 2, 1); P(x, '#253041', (y + 18) % W | 0, y, 3, 1); }
  P(x, '#5c6f86', 0, 0, W, 1);
}, [1, 1], 61);
// Scheinwerfer: Chromgehäuse, zwei Leuchtringe, LED-Leiste (gleich auch als Leuchttextur)
export const headTex = (glow) => pix(32, 16, (x, W, H) => {
  P(x, glow ? '#000000' : '#30353d', 0, 0, W, H);
  if (!glow) { for (let X = 0; X < W; X += 2) P(x, '#3b414a', X, 0, 1, H); P(x, '#8c949f', 0, 0, W, 1); }
  const ring = (cx, cy, r, col) => { for (let a = 0; a < 360; a += 6) P(x, col, (cx + Math.cos(a * Math.PI / 180) * r) | 0, (cy + Math.sin(a * Math.PI / 180) * r) | 0); };
  ring(9, 8, 4.5, glow ? '#fff4d6' : '#c9d2dc'); ring(22, 8, 4.5, glow ? '#fff4d6' : '#c9d2dc');
  P(x, glow ? '#fff8e8' : '#e8edf2', 8, 7, 3, 3); P(x, glow ? '#fff8e8' : '#e8edf2', 21, 7, 3, 3);
  P(x, glow ? '#d9ecff' : '#9fb3c8', 3, 13, 26, 1); // LED-Tagfahrlicht
}, [1, 1], 63);
// Rücklicht: OLED-L-Form wie beim GTS, roter Glaskörper
export const tailTex = (glow) => pix(32, 16, (x, W, H) => {
  P(x, glow ? '#1a0000' : '#3a0a0a', 0, 0, W, H);
  if (!glow) for (let X = 0; X < W; X += 3) P(x, '#4a1010', X, 0, 1, H);
  const L = glow ? '#ff2a1a' : '#8a1a14';
  for (let k = 0; k < 3; k++) { P(x, L, 3 + k * 9, 3, 2, 10); P(x, L, 3 + k * 9, 11, 7, 2); }
  P(x, glow ? '#ff6050' : '#a8302a', 0, 0, W, 1);
}, [1, 1], 67);
export const reverseTex = () => pix(8, 8, (x, W, H) => { P(x, '#d9dde2', 0, 0, W, H); P(x, '#ffffff', 1, 1, 6, 6); }, [1, 1], 69);
// Carbon für Flügel, Spiegel, Diffusor
export const carbonTex = () => pix(8, 8, (x, W, H) => {
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) P(x, ((X >> 1) + (y >> 1)) % 2 ? '#2b2d31' : '#1c1d20', X, y);
}, [6, 6], 71, 0);
// Niere/Grill: Waben
export const grilleTex = () => pix(16, 16, (x, W, H) => {
  P(x, '#0b0b0c', 0, 0, W, H);
  for (let y = 0; y < H; y += 4) for (let X = (y / 4 % 2) * 2; X < W; X += 4) P(x, '#2a2b2e', X, y, 2, 2);
}, [3, 3], 73, 0);
// Lack: leichte Pixel-Struktur, Farbe kommt vom Material
export const paintTex = () => pix(16, 16, (x, W, H, R) => {
  P(x, '#ffffff', 0, 0, W, H);
  for (let i = 0; i < 26; i++) P(x, pick(R, ['#f1f1f1', '#e9e9e9', '#fafafa']), R() * W | 0, R() * H | 0);
}, [4, 4], 79);
