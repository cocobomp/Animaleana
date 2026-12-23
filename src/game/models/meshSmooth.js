// Lissage d'un champ (valeur ou vecteur par sommet) sur la surface d'un maillage : chaque passe mêle un sommet à la
// moyenne de ses voisins. Les sommets confondus (coutures de texture) ne font qu'un : aucune fente.

/** Voisinage soudé d'un maillage : arêtes uniques entre groupes de sommets confondus (weld : groupe de chaque sommet). */
export function weldedEdges(index, weld) {
  let groups = 0;
  for (const g of weld) groups = Math.max(groups, g + 1);
  const seen = new Set();
  const edges = [];
  for (let t = 0; t < index.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = weld[index[t + e]];
      const b = weld[index[t + ((e + 1) % 3)]];
      if (a === b) continue;
      const key = Math.min(a, b) * groups + Math.max(a, b);
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(a, b);
    }
  }
  return { groups, edges: Uint32Array.from(edges) };
}

/** field (size valeurs par sommet) lissé en passes ; les sommets d'un même groupe partagent la même valeur. */
export function smoothOnMesh(field, size, { weld, net, passes }) {
  const { groups, edges } = net;
  let cur = new Float32Array(groups * size);
  const count = new Float32Array(groups);
  for (let i = 0; i < weld.length; i++) {
    count[weld[i]]++;
    for (let k = 0; k < size; k++) cur[weld[i] * size + k] += field[i * size + k];
  }
  for (let g = 0; g < groups; g++) for (let k = 0; k < size; k++) cur[g * size + k] /= count[g] || 1;
  const degree = new Float32Array(groups);
  for (const g of edges) degree[g]++;
  for (let pass = 0; pass < passes; pass++) {
    const sum = new Float32Array(groups * size);
    for (let e = 0; e < edges.length; e += 2) {
      for (let k = 0; k < size; k++) {
        sum[edges[e] * size + k] += cur[edges[e + 1] * size + k];
        sum[edges[e + 1] * size + k] += cur[edges[e] * size + k];
      }
    }
    for (let g = 0; g < groups; g++) {
      if (degree[g]) for (let k = 0; k < size; k++) sum[g * size + k] = (cur[g * size + k] + sum[g * size + k] / degree[g]) / 2;
      else for (let k = 0; k < size; k++) sum[g * size + k] = cur[g * size + k];
    }
    cur = sum;
  }
  const out = new Float32Array(field.length);
  for (let i = 0; i < weld.length; i++) for (let k = 0; k < size; k++) out[i * size + k] = cur[weld[i] * size + k];
  return out;
}
