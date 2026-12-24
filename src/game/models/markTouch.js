// Le doigt est posé sur l'animal : quelle partie de son corps, et quelle tache ? (src/game/petView/petView.js)
// point : la position de repos touchée ({ x, y, z }) ; vertex : un sommet voisin, qui dit la partie du corps.

import { GATES, farIn, holds, markShape, partOf, zonesOf } from './markZones.js';

/** Les zones où un doigt peut se poser, selon la partie du corps touchée. */
const TOUCHABLE = {
  ear: ['ear'], tail: ['tail', 'tailTip'], head: ['eye', 'cheek', 'forehead', 'blaze', 'muzzle', 'chin'],
  foreleg: ['foreleg', 'forepaw'], hindleg: ['hindleg', 'hindpaw'],
  trunk: ['neck', 'chest', 'back', 'belly', 'rump', 'shoulder', 'side', 'thigh'],
};

/** La plus petite zone qui contient le point (la patte avant le membre), sinon la plus proche. */
function closest(list) {
  const around = list.filter((z) => z.far <= 1);
  const key = around.length ? 'volume' : 'far';
  return (around.length ? around : list).reduce((best, z) => (z[key] < best[key] ? z : best));
}

/**
 * { zone, side, at } : la zone nommée la plus proche et l'écart à son milieu (en longueurs de tronc), ou null (corne, sabot…).
 */
export function touchedZone(skin, point, vertex) {
  const parts = skin.partAt(vertex);
  if (!parts) return null;
  const x = point.x - skin.midX;
  const zones = zonesOf(skin);
  const placeIn = (name) => {
    const { at, r } = zones[name];
    const isPair = at[0] > 0;
    const off = [(isPair ? Math.abs(x) : x) - at[0], point.y - at[1], point.z - at[2]];
    return {
      place: { zone: name, side: isPair ? (x < 0 ? 'right' : 'left') : 'both', at: off.map((v) => v / skin.length) },
      far: Math.hypot(...off.map((v, k) => v / r[k])), volume: r[0] * r[1] * r[2],
    };
  };
  const near = TOUCHABLE[partOf(parts, point.z, skin.midZ)].filter((name) => zones[name]).map(placeIn);
  return near.length ? closest(near).place : null;
}

/** Un membre peint, est-ce bien celui qu'on touche ? */
const isSameLimb = ({ at, gate, isMirrored }, [x, , z], midZ) => gate !== GATES.leg || ((isMirrored || x * at[0] >= 0) && (z - midZ) * (at[2] - midZ) >= 0);

/** Le rang, dans marks, de la tache touchée : celle du dessus ; -1 s'il n'y en a pas là. */
export function touchedMark(skin, marks, point, vertex) {
  const parts = skin.partAt(vertex);
  if (!parts) return -1;
  const part = partOf(parts, point.z, skin.midZ);
  const p = [point.x - skin.midX, point.y, point.z];
  return marks.findLastIndex((mark) => {
    const shape = markShape(skin, mark);
    return !!shape && holds(shape.gate, part) && isSameLimb(shape, p, skin.midZ) && farIn(shape, p) <= 1;
  });
}
