// Normales du pelage adoucies par endroits : autour de l'œil, les paupières ouvertes (openEyelids) laissent des triangles
// repliés dont les normales regardent vers l'arrière ou vers le bas ; de près, une plaque sombre à bords droits au coin de
// l'œil et un pli en étoile au sourcil. Positions inchangées : rien à revoir pour le harnais ni pour les poses.

const WELD = 2e4; // (sommets confondus à 0,05 mm près : les deux bords d'une couture d'UV)

/**
 * Remplace nrm (sur place) par la moyenne des normales voisines, passes fois, là où weight(i) > 0 (0 : normale gardée,
 * 1 : moyenne seule). Les sommets confondus d'une couture restent égaux entre eux.
 */
export function softenNormals({ pos, nrm, index, weight, passes = 6 }) {
  const count = pos.length / 3;
  const ids = new Map();
  const node = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const key = [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] * WELD)).join(',');
    if (!ids.has(key)) ids.set(key, ids.size);
    node[i] = ids.get(key);
  }
  const w = new Float32Array(ids.size);
  let cur = new Float32Array(ids.size * 3);
  for (let i = 0; i < count; i++) {
    w[node[i]] = Math.max(w[node[i]], weight(i));
    for (let k = 0; k < 3; k++) cur[node[i] * 3 + k] += nrm[i * 3 + k];
  }
  normalizeAll(cur);
  const start = cur.slice();
  for (let p = 0; p < passes; p++) {
    const sum = cur.slice();
    for (let t = 0; t < index.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = node[index[t + e]];
        const b = node[index[t + ((e + 1) % 3)]];
        for (let k = 0; k < 3; k++) {
          sum[a * 3 + k] += cur[b * 3 + k];
          sum[b * 3 + k] += cur[a * 3 + k];
        }
      }
    }
    normalizeAll(sum);
    // (hors de la zone, les normales ne bougent pas : elles servent d'appui à la moyenne)
    for (let n = 0; n < w.length; n++) for (let k = 0; k < 3; k++) sum[n * 3 + k] = start[n * 3 + k] * (1 - w[n]) + sum[n * 3 + k] * w[n];
    normalizeAll(sum);
    cur = sum;
  }
  for (let i = 0; i < count; i++) {
    if (w[node[i]] > 0) for (let k = 0; k < 3; k++) nrm[i * 3 + k] = cur[node[i] * 3 + k];
  }
}

function normalizeAll(v) {
  for (let i = 0; i < v.length; i += 3) {
    const l = Math.hypot(v[i], v[i + 1], v[i + 2]) || 1;
    for (let k = 0; k < 3; k++) v[i + k] /= l;
  }
}
