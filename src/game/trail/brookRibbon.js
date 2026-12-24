// La nappe d'un ruisseau, d'une berge à l'autre : l'eau posée à plat au milieu, les galets qui remontent sur les bords et
// se perdent dans l'herbe. Une seule forme : la carte graphique peint l'eau ou les galets selon la profondeur.

import * as THREE from 'three';

import { LIFT } from './brookLevel.js';

const DEEP = 0.16; // (m : la profondeur que l'œil lui donne au milieu ; le terrain, lui, n'est pas creusé)
const BANK = { wet: 0.32, dry: 0.95 }; // (m hors de l'eau : les galets mouillés, puis les derniers dans l'herbe)
const RIM = 0.015; // (m au-dessus du sol dessiné)
const SPILL = 0.2; // (m : du côté bas, l'eau ne s'étale pas plus loin que ça hors de son lit)
const HOLD = 0.6; // (la rive du bas monte d'autant vers l'eau, puis redescend dans l'herbe)
const FADE = 5; // (m : il s'efface à ses deux bouts)
const FORD = 3.2; // (m de part et d'autre du chemin : le gué, remué par les sabots)
/** Les colonnes de la nappe : k fois la demi-largeur, puis out m de plus. */
const COLUMNS = [[-1, -BANK.dry], [-1, -BANK.wet], [-1, 0], [-0.55, 0], [0, 0], [0.55, 0], [1, 0], [1, BANK.wet], [1, BANK.dry]];
export const TRIANGLES_PER_ROW = (COLUMNS.length - 1) * 2;

/** Un sommet : sa place, et ce que l'eau y est { wet (m, négatif au sec) }. */
function vertexOf(row, [k, out], ground) {
  const across = k * row.half + out;
  const x = row.x + row.nx * across;
  const z = row.z + row.nz * across;
  const floor = ground(x, z);
  const water = row.level + row.lean * across;
  const bed = DEEP * (1 - (across / row.half) ** 2);
  const reach = DEEP * (1 - Math.abs(across) / (row.half + SPILL));
  const wet = Math.min(bed + water - LIFT - floor, reach * 2);
  if (Math.abs(out) === BANK.dry) return { x, y: floor + RIM, z, wet, across };
  if (out) return { x, y: floor + RIM + Math.max(0, water - floor) * HOLD, z, wet: Math.min(wet, 0), across };
  return { x, y: Math.max(floor + RIM, water), z, wet, across };
}

/**
 * La nappe des rangs rows (brookLevel.js). aRun : (en travers, au fil de l'eau) en m ; aLook : (m d'eau, négatif au sec ;
 * présence, 0 à 1 ; gué, 0 à 1). ground(x, z) : la hauteur du sol dessiné (drawnGround.js).
 */
export function brookRibbon(rows, ground) {
  const total = rows[rows.length - 1].s;
  const [position, run, look, index] = [[], [], [], []];
  rows.forEach((row, i) => {
    const shown = Math.min(1, Math.min(row.s, total - row.s) / FADE);
    const ford = THREE.MathUtils.smoothstep(-Math.abs(row.away), -FORD, -FORD / 2);
    COLUMNS.forEach((column, j) => {
      const { x, y, z, wet, across } = vertexOf(row, column, ground);
      position.push(x, y, z);
      run.push(across, row.s);
      look.push(wet, shown, ford);
      if (i === rows.length - 1 || j === COLUMNS.length - 1) return;
      const a = i * COLUMNS.length + j;
      const b = a + COLUMNS.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  geometry.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
