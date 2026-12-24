// 🗺️ Par où l'on se promène en ville : les carrefours, les passages entre eux (jamais dans un étal ni un arbre), les
// endroits où l'on s'arrête regarder, et ceux où l'on s'assoit. Positions : townPlaces.js.

import { CAFE, STREET_BENCHES } from './townPlaces.js';

export const WAYS = {
  gate: { x: -3.3, z: -44, to: ['upper'] },
  upper: { x: -3.6, z: -30, to: ['gate', 'middle'] },
  middle: { x: -2.9, z: -15, to: ['upper', 'corner'] },
  corner: { x: -0.6, z: 5.2, to: ['middle', 'square', 'front'] },
  square: { x: -1.6, z: 12, to: ['corner', 'market', 'front'] },
  market: { x: -2.2, z: 22.6, to: ['square', 'entry'] },
  entry: { x: 3.4, z: 25.2, to: ['market', 'fountain'] },
  fountain: { x: 4.6, z: 20.7, to: ['entry', 'cafe'] },
  cafe: { x: 7.6, z: 19.4, to: ['fountain', 'front'] },
  front: { x: 7, z: 8.4, to: ['cafe', 'corner', 'square'] },
};

/** Où l'on s'arrête : près de quel carrefour, où l'on se tient, ce que l'on regarde ; isApart : on repasse par lui. */
export const STOPS = [
  { by: 'market', x: -3.7, z: 21.2, look: { x: -6, z: 21.4 } },
  { by: 'market', x: -3.7, z: 17.6, look: { x: -6, z: 17.4 } },
  { by: 'square', x: -3.7, z: 13.6, look: { x: -6, z: 13.4 } },
  { by: 'cafe', x: 6.1, z: 16.9, look: { x: 2.6, z: 16.5 }, isApart: true },
  { by: 'front', x: 5, z: 4.3, look: { x: 5, z: 1 } },
  { by: 'front', x: 11.6, z: 4.2, look: { x: 11.6, z: 1 }, isApart: true },
  { by: 'middle', x: -6.4, z: -12.2, look: { x: -9, z: -12.2 } },
  { by: 'upper', x: -0.4, z: -28.4, look: { x: 2, z: -28.4 } },
];

const CHAIR = { r: 0.72, y: 0.47 }; // (cafeTable, townProps.js)
const BENCH = { y: 0.47, side: 0.42 };

/** Une chaise du café : à cette table (0 à 2), de ce côté (0 ou 1). */
function chair(table, i) {
  const a = table * 1.3 + i * Math.PI;
  const { x, z } = CAFE[table];
  return { x: x + Math.cos(a) * CHAIR.r, z: z + Math.sin(a) * CHAIR.r, y: CHAIR.y, heading: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}

/** Une place sur un banc. */
function benchSeat(i, side) {
  const { x, z, rot } = STREET_BENCHES[i];
  return { x: x + Math.cos(rot) * side * BENCH.side, z: z - Math.sin(rot) * side * BENCH.side, y: BENCH.y, heading: rot };
}

export const SEATS = [benchSeat(2, 1), chair(1, 0), chair(1, 1)];
