// Normales du pelage adoucies par endroits : autour de l'œil, les paupières ouvertes (openEyelids) laissent des triangles
// repliés dont les normales regardent vers l'arrière ou vers le bas ; de près, une plaque sombre à bords droits au coin de
// l'œil et un pli en étoile au sourcil. Positions inchangées : rien à revoir pour le harnais ni pour les poses.

const WELD = 2e4; // (sommets confondus à 0,05 mm près : les deux bords d'une couture d'UV)

/** Sommets confondus (coutures d'UV) réunis : { node (nœud de chaque sommet), size (nombre de nœuds) }. */
function weldPoints(pos) {
  const ids = new Map();
  const node = new Int32Array(pos.length / 3);
  for (let i = 0; i < node.length; i++) {
    const key = [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] * WELD)).join(',');
    if (!ids.has(key)) ids.set(key, ids.size);
    node[i] = ids.get(key);
  }
  return { node, size: ids.size };
}

/** Voisins de chaque nœud dont le poids n'est pas nul (Map nœud → Set). */
function neighborsOf(node, index, w) {
  const near = new Map();
  for (let t = 0; t < index.length; t++) {
    const a = node[index[t]];
    if (!(w[a] > 0)) continue;
    const first = t - (t % 3);
    if (!near.has(a)) near.set(a, new Set());
    for (let e = 0; e < 3; e++) if (node[index[first + e]] !== a) near.get(a).add(node[index[first + e]]);
  }
  return near;
}

/**
 * Détend la peau (sur place) là où weight(i) > 0 : chaque sommet glisse vers le milieu de ses voisins, passes fois. Les
 * plis d'une paupière ouverte s'effacent ; keep(p, start) (tableaux x, y, z) remet un point à sa place permise (hors du
 * globe), start étant sa place d'avant.
 * Renvoie le poids de chaque sommet.
 */
export function relaxSkin({ pos, index, weight, passes = 8, rate = 0.6, keep = null }) {
  const { node, size } = weldPoints(pos);
  const w = new Float32Array(size);
  const at = new Float32Array(size * 3);
  for (let i = 0; i < node.length; i++) {
    w[node[i]] = Math.max(w[node[i]], weight(i));
    at.set(pos.subarray(i * 3, i * 3 + 3), node[i] * 3);
  }
  const near = neighborsOf(node, index, w);
  const start = at.slice();
  for (let p = 0; p < passes; p++) {
    const next = at.slice();
    for (const [a, list] of near) {
      const q = [0, 1, 2].map((k) => {
        let sum = 0;
        for (const b of list) sum += at[b * 3 + k];
        return at[a * 3 + k] + (sum / list.size - at[a * 3 + k]) * rate * w[a];
      });
      keep?.(q, start.subarray(a * 3, a * 3 + 3));
      next.set(q, a * 3);
    }
    at.set(next);
  }
  const out = new Float32Array(node.length);
  for (let i = 0; i < node.length; i++) {
    out[i] = w[node[i]];
    if (out[i] > 0) pos.set(at.subarray(node[i] * 3, node[i] * 3 + 3), i * 3);
  }
  return out;
}

/** Normales de la surface (moyenne des triangles voisins, pondérée par leur aire), mêlées à nrm selon le poids w. */
export function surfaceNormals({ pos, nrm, index, w }) {
  const { node, size } = weldPoints(pos);
  const sum = new Float32Array(size * 3);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const [ux, uy, uz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
    const [vx, vy, vz] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) sum[node[index[t + e]] * 3 + k] += n[k];
  }
  normalizeAll(sum);
  for (let i = 0; i < node.length; i++) {
    if (!(w[i] > 0)) continue;
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] = nrm[i * 3 + k] * (1 - w[i]) + sum[node[i] * 3 + k] * w[i];
    const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] /= l;
  }
}

/**
 * Remplace nrm (sur place) par la moyenne des normales voisines, passes fois, là où weight(i) > 0 (0 : normale gardée,
 * 1 : moyenne seule). Les sommets confondus d'une couture restent égaux entre eux.
 */
export function softenNormals({ pos, nrm, index, weight, passes = 6 }) {
  const count = pos.length / 3;
  const { node, size } = weldPoints(pos);
  const w = new Float32Array(size);
  let cur = new Float32Array(size * 3);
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
