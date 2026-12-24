// La place de la peau d'un chien dans l'image peinte de sa robe de loin (farBody.js). Ses pièces ajoutées — pompons,
// oreilles — prennent toutes leur poil dans un même petit carré de la photo, sur le dos : peintes à cet endroit, elles s'y
// mélangeraient. L'image a donc une bande de plus au-dessus de la photo, une case par pièce. Les autres espèces n'en ont pas
// besoin : leurs uv suffisent.

import * as THREE from 'three';

import { gfx } from '../gfx.js';

/** Hauteur de l'image pour une largeur de 1 : la photo, puis la bande des pièces. */
export const PLACES_TALL = 1.2;
/** Cases de la bande, et part d'une case laissée vide tout autour (les images réduites débordent un peu). */
const CELLS = 10;
const MARGIN = 0.12;
const FULL = 65535;

/** Bornes des uv de count sommets à partir de start : [u, v] du coin, puis [largeur, hauteur]. */
function boxOf(uv, { start, count }) {
  const box = new THREE.Box2();
  const at = new THREE.Vector2();
  for (let i = start; i < start + count; i++) box.expandByPoint(at.fromBufferAttribute(uv, i));
  return { min: box.min, size: box.getSize(new THREE.Vector2()) };
}

/** Une feuille est-elle surtout vue à l'envers dans les uv ? (triangles tournant à droite) */
function isMirrored(uv, index, { start, count }) {
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector2());
  let turn = 0;
  for (let t = 0; t < index.length; t += 3) {
    if ([0, 1, 2].some((k) => index[t + k] < start || index[t + k] >= start + count)) continue;
    [a, b, c].forEach((p, k) => p.fromBufferAttribute(uv, index[t + k]));
    turn += Math.sign(b.sub(a).cross(c.sub(a)));
  }
  return turn < 0;
}

/** Les pièces ajoutées après le sommet from, une case chacune : leurs sommets se suivent, aucun triangle n'en relie deux. */
export function sheetsAfter(index, from) {
  const spans = [];
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t], index[t + 1], index[t + 2]];
    if (Math.min(...corners) >= from) spans.push([Math.min(...corners), Math.max(...corners)]);
  }
  const sheets = [];
  for (const [first, last] of spans.sort((a, b) => a[0] - b[0])) {
    const open = sheets.at(-1);
    if (open && first <= open.last) open.last = Math.max(open.last, last);
    else sheets.push({ first, last });
  }
  return sheets.map(({ first, last }, cell) => ({ start: first, count: last - first + 1, cell }));
}

/**
 * Attribut farUv d'un pelage : la place de ses sommets dans l'image. uv, index : les siens ; sheets : ses pièces, { start,
 * count, cell } (sommets d'une feuille, sa case) ; tout le reste garde la place de la photo. Null sur ordinateur.
 */
export function farPlaces(uv, index = [], sheets = []) {
  if (gfx.quality !== 'low') return null;
  const out = new THREE.BufferAttribute(new Uint16Array(uv.count * 2), 2, true);
  const put = (i, x, y) => out.array.set([x, y / PLACES_TALL].map((v) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * FULL)), i * 2);
  for (let i = 0; i < uv.count; i++) put(i, uv.getX(i), uv.getY(i));
  for (const sheet of sheets) {
    const { min, size } = boxOf(uv, sheet);
    const mirrored = isMirrored(uv, index, sheet);
    const inCell = (x) => MARGIN + (1 - 2 * MARGIN) * x;
    for (let i = sheet.start; i < sheet.start + sheet.count; i++) {
      const x = (uv.getX(i) - min.x) / size.x;
      put(i, (sheet.cell + inCell(mirrored ? 1 - x : x)) / CELLS, 1 + (PLACES_TALL - 1) * inCell((uv.getY(i) - min.y) / size.y));
    }
  }
  return out;
}
