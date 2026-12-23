// Version fine du pelage du cheval réaliste : la silhouette arrondie, de près.
//
// Le maillage du GLB (7 390 triangles) se lisait en facettes sur son contour : garrot, croupe, poitrail, ganaches,
// oreilles. On le divise au chargement, par race, là où il tourne : chaque arête dont les deux normales s'écartent reçoit
// un sommet en son milieu, poussé sur la courbe que ces normales dessinent (triangles PN de Vlachos, 2001). Les sommets
// d'origine ne bougent pas et restent les premiers : le harnais, les crins et les mesures, posés sur le maillage d'origine,
// restent ajustés. Rien de plus à télécharger.
//
// L'index rendu contient, à la suite, les triangles fins puis ceux d'origine : l'ombre portée se contente de ces derniers
// (drawRange changé juste avant le dessin, voir HorseMesh).

import * as THREE from 'three';

/** Arête divisée, passe par passe, si ses normales s'écartent de plus de angle (rad) et si elle dépasse minLen (m). */
export const FINE_PASSES = [{ angle: 0.17, minLen: 0.013 }, { angle: 0.215, minLen: 0.018 }];
/** Téléphone : une seule passe, sur les angles francs (contour arrondi, deux fois moins de triangles). */
export const FINE_PASSES_LOW = [{ angle: 0.24, minLen: 0.02 }];
/** Saillie la plus grande d'un milieu d'arête (part de la longueur de l'arête). */
// (au-delà, la peau perçait la crinière à la nuque)
const MAX_BULGE = 0.09;
/** Part gardée de la courbe dans les creux. */
const HOLLOW = 0.3;
const WELD = 2e4; // (sommets confondus à 0,05 mm près : les deux bords d'une couture d'UV)
const BONES = 4;

/** Normale commune aux sommets confondus (les deux bords d'une couture se divisent alors au même endroit). */
export function weldedNormals(pos, nrm, count) {
  const sums = new Map();
  const keys = new Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const key = `${Math.round(pos[o] * WELD)},${Math.round(pos[o + 1] * WELD)},${Math.round(pos[o + 2] * WELD)}`;
    keys[i] = key;
    const s = sums.get(key);
    if (s) {
      s[0] += nrm[o];
      s[1] += nrm[o + 1];
      s[2] += nrm[o + 2];
    } else sums.set(key, [nrm[o], nrm[o + 1], nrm[o + 2]]);
  }
  const out = new Array(count * 3);
  for (let i = 0; i < count; i++) {
    const s = sums.get(keys[i]);
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = s[k] / l;
  }
  return out;
}

/** Les quatre os qui pèsent le plus sur le milieu de l'arête (a, b). */
function blendSkin(si, sw, a, b) {
  const acc = new Map();
  for (const v of [a, b]) {
    for (let k = 0; k < BONES; k++) {
      const w = sw[v * BONES + k];
      if (w > 0) acc.set(si[v * BONES + k], (acc.get(si[v * BONES + k]) ?? 0) + w);
    }
  }
  const top = [...acc].sort((x, y) => y[1] - x[1]).slice(0, BONES);
  const sum = top.reduce((s, x) => s + x[1], 0) || 1;
  for (let k = 0; k < BONES; k++) {
    si.push(top[k]?.[0] ?? 0);
    sw.push((top[k]?.[1] ?? 0) / sum);
  }
}

/** Une passe : divise les arêtes courbes de index ; complète les tableaux de M. Renvoie le nouvel index. */
export function splitOnce(M, index, { angle, minLen }) {
  const minCos = Math.cos(angle);
  const { pos, smooth, attrs, part } = M;
  const mids = new Map();
  const d = [0, 0, 0];
  const curved = (a, b) => {
    let dot = 0;
    let l2 = 0;
    for (let k = 0; k < 3; k++) {
      dot += smooth[a * 3 + k] * smooth[b * 3 + k];
      l2 += (pos[a * 3 + k] - pos[b * 3 + k]) ** 2;
    }
    return dot < minCos && l2 > minLen * minLen;
  };
  // (la partie du corps — hPart — est lue sur le dernier sommet du triangle : un milieu par partie, sinon une fausse
  // balzane à la jonction de deux parties)
  const middle = (a, b, p) => {
    const key = (a < b ? a * 1e6 + b : b * 1e6 + a) * 16 + p;
    const known = mids.get(key);
    if (known !== undefined) return known;
    const id = part.length;
    mids.set(key, id);
    let w0 = 0;
    let w1 = 0;
    let len = 0;
    for (let k = 0; k < 3; k++) {
      d[k] = pos[b * 3 + k] - pos[a * 3 + k];
      w0 += d[k] * smooth[a * 3 + k];
      w1 -= d[k] * smooth[b * 3 + k];
      len += d[k] * d[k];
    }
    len = Math.sqrt(len);
    const off = [0, 1, 2].map((k) => -(w0 * smooth[a * 3 + k] + w1 * smooth[b * 3 + k]) / 8);
    // (creux : la courbe passerait sous le maillage d'origine, dont l'ombre ferait des plaques sur le pelage)
    const hollow = off.reduce((s, x, k) => s + x * (smooth[a * 3 + k] + smooth[b * 3 + k]), 0) < 0;
    if (hollow) for (let k = 0; k < 3; k++) off[k] *= HOLLOW;
    const l = Math.hypot(...off);
    const f = l > MAX_BULGE * len ? (MAX_BULGE * len) / l : 1;
    const n = [0, 1, 2].map((k) => smooth[a * 3 + k] + smooth[b * 3 + k]);
    const nl = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) {
      pos.push((pos[a * 3 + k] + pos[b * 3 + k]) / 2 + off[k] * f);
      smooth.push(n[k] / nl);
    }
    part.push(p);
    for (const A of attrs) for (let k = 0; k < A.size; k++) A.data.push((A.data[a * A.size + k] + A.data[b * A.size + k]) / 2);
    blendSkin(M.si, M.sw, a, b);
    return id;
  };
  const out = [];
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]];
    const p = part[v[2]];
    const m = [0, 1, 2].map((e) => (curved(v[e], v[(e + 1) % 3]) ? middle(v[e], v[(e + 1) % 3], p) : -1));
    const cut = m.filter((x) => x >= 0).length;
    if (!cut) out.push(...v);
    else if (cut === 3) out.push(v[0], m[0], m[2], m[2], m[0], m[1], v[1], m[1], m[0], m[2], m[1], v[2]);
    else if (cut === 1) {
      const e = m.findIndex((x) => x >= 0);
      const [a, b, c] = [v[e], v[(e + 1) % 3], v[(e + 2) % 3]];
      out.push(c, a, m[e], b, c, m[e]);
    } else {
      const e = m.findIndex((x) => x < 0); // (arête entière a-b ; c : le coin entre les deux arêtes divisées)
      const [a, b, c] = [v[e], v[(e + 1) % 3], v[(e + 2) % 3]];
      const mb = m[(e + 1) % 3];
      const ma = m[(e + 2) % 3];
      out.push(c, ma, mb, a, b, mb, a, mb, ma);
    }
  }
  return out;
}

/**
 * Pelage fin d'une race. coarse : sa géométrie (position, normal, uv, skinIndex, skinWeight, hPart et les attributs du
 * shader de la robe) ; count : ses sommets. Renvoie une géométrie partagée, avec userData.fineCount et coarseCount (les
 * deux moitiés de son index).
 */
export function fineCoat(coarse, passes = FINE_PASSES) {
  const A = coarse.attributes;
  const count = A.position.count;
  const pos = Array.from(A.position.array);
  const attrs = ['uv', 'hInfo', 'hAO', 'hHead', 'hLeg', 'hHL'].map((name) => ({ name, size: A[name].itemSize, data: Array.from(A[name].array) }));
  const M = {
    pos,
    smooth: weldedNormals(A.position.array, A.normal.array, count),
    part: Array.from(A.hPart.array),
    si: Array.from(A.skinIndex.array),
    sw: Array.from(A.skinWeight.array),
    attrs,
  };
  let index = Array.from(coarse.index.array);
  for (const pass of passes) index = splitOnce(M, index, pass);
  const g = new THREE.BufferGeometry();
  const nrm = Float32Array.from(M.smooth);
  nrm.set(A.normal.array); // (les normales d'origine, telles quelles)
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(M.pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(M.si), BONES));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(M.sw), BONES));
  g.setAttribute('hPart', new THREE.BufferAttribute(Float32Array.from(M.part), 1));
  for (const a of attrs) g.setAttribute(a.name, new THREE.BufferAttribute(Float32Array.from(a.data), a.size));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
  g.computeTangents();
  const both = new Uint32Array(index.length + coarse.index.count);
  both.set(index);
  both.set(coarse.index.array, index.length);
  g.setIndex(new THREE.BufferAttribute(both, 1));
  g.setDrawRange(0, index.length);
  g.boundingSphere = coarse.boundingSphere?.clone() ?? null;
  g.userData = { shared: true, fineCount: index.length, coarseCount: coarse.index.count };
  return g;
}
