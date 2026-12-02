// Drift-Zonen und Nähe-Wände: werden aus der Streckenform berechnet (enge Kurven).
// Drift-Zone: Bereich einer Kurve, in dem Drift-Punkte x1,5 zählen.
// Nähe-Wand: Außenwand dieser Kurve (gelb-schwarz). Je näher man beim Driften daran ist, desto höher der Bonus.
export function computeZones(tr) {
  const { T, N } = tr;
  const ang = i => { const a = T[(i - 3 + N) % N], b = T[(i + 3) % N]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const curv = new Float32Array(N);
  for (let i = 0; i < N; i++) { let d = ang((i + 6) % N) - ang((i - 6 + N) % N); curv[i] = Math.atan2(Math.sin(d), Math.cos(d)); }
  const zones = [];
  let i = 0;
  // Start bei einem Punkt außerhalb einer Kurve, damit keine Zone über den Index 0 zerschnitten wird
  let start = 0; while (start < N && Math.abs(curv[start]) > 0.3) start++;
  for (let k = 0; k < N; k++) {
    i = (start + k) % N;
    if (Math.abs(curv[i]) <= 0.3) continue;
    let j = k; const sign = Math.sign(curv[i]);
    while (j < N && Math.abs(curv[(start + j) % N]) > 0.3 && Math.sign(curv[(start + j) % N]) === sign) j++;
    const len = j - k;
    if (len >= 10) zones.push({ i0: (start + k - 4 + N) % N, i1: (start + j + 3) % N, side: sign > 0 ? -1 : 1 });
    k = j;
  }
  return zones;
}
export function inZone(i, z, N) { return z.i0 <= z.i1 ? i >= z.i0 && i <= z.i1 : i >= z.i0 || i <= z.i1; }
export function zoneIndices(z, N) { const out = []; for (let i = z.i0; ; i = (i + 1) % N) { out.push(i); if (i === z.i1) break; } return out; }
