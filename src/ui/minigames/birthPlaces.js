// 📍 Les places autour de la maman (la naissance, birth3d.js) : où chaque petit arrive, sous sa couverture ; où il tète,
// le nez contre son ventre ; et les points que la caméra garde dans l'image.

import { Vector3 } from 'three';

/** Il arrive près de sa tête (x, en longueurs de la maman, depuis son milieu), tourné vers nous. */
const ARRIVE = { x: 0.19, room: 0.66, heading: 0.62 };
const RABBIT_ROOM = 0.95; // (plus loin de la lapine : ses oreilles tombent devant elle)
/** À la tétée : du premier au dernier petit (le nez, x en longueurs de la maman), en éventail. */
const NURSE = { from: 0, to: -0.3, only: -0.12, gap: 0.12, fan: 0.08, reach: 0.9 };
const TURN = { sheep: 0.4, goat: 0.4 }; // (l'agneau, le chevreau : de trois quarts, on voit sa petite tête)
/** Le poulain et le veau arrivent au milieu ; debout, le trayon (udder, side : parts de la longueur de leur mère). */
const BIG_ARRIVE = { x: -0.04, room: 0.62, heading: 0.95 };
const BIG_NURSE = { udder: 0.2, side: 0.12, turn: 0.42 };

/** Où il naît. */
export function arrival(mum, len, isBig) {
  const p = isBig ? BIG_ARRIVE : ARRIVE;
  const x = mum.x + p.x * mum.shape.len;
  const room = mum.a.species === 'rabbit' ? RABBIT_ROOM : p.room;
  return { x, z: mum.flank(x) + len * room, heading: p.heading };
}

/** Les places de tétée de toute la portée (n petits de longueur len), le nez contre son ventre. */
export function nursePlaces(mum, n, len, nose) {
  const L = mum.shape.len;
  const gap = Math.min(NURSE.gap * L, ((NURSE.from - NURSE.to) * L) / Math.max(1, n - 1));
  const start = (n === 1 ? NURSE.only : NURSE.from) * L;
  const reach = nose * NURSE.reach;
  return Array.from({ length: n }, (_, i) => {
    const x = mum.x + start - i * gap;
    const turn = (i - (n - 1) / 2) * NURSE.fan - (TURN[mum.a.species] ?? 0);
    return { x: x + Math.sin(turn) * reach, z: mum.flank(x) + Math.cos(turn) * reach, heading: Math.PI + turn };
  });
}

/** Le poulain, le veau, debout sous le flanc de sa mère debout : tourné vers sa croupe, le nez au trayon. */
export function standingNurse(mum, foal) {
  const { len } = mum.shape;
  const heading = -Math.PI / 2 - BIG_NURSE.turn;
  const nose = foal.shape.nose;
  const at = { x: mum.x - BIG_NURSE.udder * len, z: mum.z + BIG_NURSE.side * len };
  return { x: at.x - Math.sin(heading) * nose, z: at.z - Math.cos(heading) * nose, heading };
}

/** Une boîte autour d'un petit (ou de plusieurs) : ses coins. */
export function around(list, { side = 0.6, top = 0.75 } = {}) {
  return list.flatMap(({ x, z, len, y = 0 }) => {
    const r = len * side;
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([i, j]) => [new Vector3(x + i * r, y, z + j * r), new Vector3(x + i * r, y + len * top, z + j * r)]);
  });
}
