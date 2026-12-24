// 🎄 La couronne de Noël d'une porte : des brins de sapin serrés sur un anneau, des baies, un nœud rouge et ses deux pans.
// Dans un lot de pièces peintes (TownBatch) ; le milieu de l'anneau à l'origine, la porte derrière (vers -z).

import * as THREE from 'three';

const RING = { r: 0.25, tube: 0.05 };
const SPRIGS = { count: 54, long: 0.15, wide: 0.026, greens: [0x2f5a34, 0x3b6b3c, 0x274b2f] };
const BERRIES = { count: 9, r: 0.026, color: 0xc4262c };
const BOW = { y: -0.24, color: 0xb3242b, loop: [0.085, 0.05, 0.03], tail: [0.05, 0.24, 0.012] };
const TURN = Math.PI * 2;

/** Des brins couchés le long de l'anneau, tour à tour vers le dehors, le devant et le dedans. */
function sprigs(b) {
  for (let i = 0; i < SPRIGS.count; i++) {
    const a = (i / SPRIGS.count) * TURN;
    const lean = [0.75, 0.2, -0.6][i % 3];
    const out = RING.r + lean * RING.tube;
    const color = SPRIGS.greens[(i * 5) % SPRIGS.greens.length];
    const at = [Math.cos(a) * out, Math.sin(a) * out, 0.02 + (1 - Math.abs(lean)) * 0.035];
    b.put('paint', new THREE.ConeGeometry(SPRIGS.wide, SPRIGS.long, 5), color, at, [0, 0, a - lean * 0.9]);
  }
}

function berries(b) {
  for (let i = 0; i < BERRIES.count; i++) {
    const a = ((i + 0.3) / BERRIES.count) * TURN;
    const r = RING.r + (i % 2 ? 0.022 : -0.018);
    b.put('gloss', new THREE.SphereGeometry(BERRIES.r, 8, 6), BERRIES.color, [Math.cos(a) * r, Math.sin(a) * r, 0.085]);
  }
}

function bow(b) {
  const ball = () => new THREE.SphereGeometry(1, 10, 8);
  for (const side of [-1, 1]) {
    b.put('paint', ball(), BOW.color, [side * 0.075, BOW.y + 0.02, 0.09], [0, 0, side * 0.35], BOW.loop);
    b.box('paint', BOW.tail, BOW.color, [side * 0.045, BOW.y - 0.12, 0.075], [0, 0, side * 0.28]);
  }
  b.put('paint', ball(), BOW.color, [0, BOW.y + 0.01, 0.105], null, [0.032, 0.036, 0.03]);
}

export function doorWreath(b) {
  b.put('paint', new THREE.TorusGeometry(RING.r, RING.tube, 6, 28), SPRIGS.greens[2], [0, 0, 0.02]);
  sprigs(b);
  berries(b);
  bow(b);
}
