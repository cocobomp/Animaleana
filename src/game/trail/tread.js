// Le sol foulé d'un chemin de balade : l'herbe y est plus courte et la neige tassée. Il se dessine dans la carte des
// pistes que lisent déjà le terrain et l'herbe (groundSnow.js), et s'efface à la fin.

import { MAP_SPAN, snowMap } from '../groundSnow.js';

const TRAIL_CHANNEL = 1;
const FULL = 255;

/** Foule le sol sous points [{ x, z }], sur half m de part et d'autre ; rend la fonction qui le remet comme avant. */
export function tread(points, half) {
  const map = snowMap();
  const { data, width } = map.image;
  const before = new Map();
  const pixel = (v) => (v / MAP_SPAN + 0.5) * width - 0.5;
  const reach = (half / MAP_SPAN) * width;
  for (const p of points) {
    const [ci, cj] = [pixel(p.x), pixel(p.z)];
    for (let j = Math.max(0, Math.ceil(cj - reach)); j <= Math.min(width - 1, cj + reach); j++) {
      for (let i = Math.max(0, Math.ceil(ci - reach)); i <= Math.min(width - 1, ci + reach); i++) {
        const at = (j * width + i) * 4 + TRAIL_CHANNEL;
        if (!before.has(at)) before.set(at, data[at]);
        data[at] = FULL;
      }
    }
  }
  map.needsUpdate = true;
  return () => {
    for (const [at, value] of before) data[at] = value;
    map.needsUpdate = true;
  };
}
