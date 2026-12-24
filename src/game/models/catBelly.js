// Ventre du chat : le modèle lie le bas du ventre aux deux cuisses. Assis, elles se replient vers l'avant et
// l'emportaient : un triangle déchiré derrière les coudes, un pan froissé qui pendait entre les pattes. Loin de l'axe des
// pattes, cette peau revient au tronc, au bassin ou au dos selon sa place.
import * as THREE from 'three';
import { smooth } from './petReal.js';

const THIGHS = [['femur', 'tibia'], ['tibia', 'metatarsus']];
const TRUNK = ['pelvis', 'spine1', 'spine2', 'spine3'];
/** Part rendue au tronc (m) : nulle contre l'axe de la patte, entière plus loin ; entre les pattes seulement (écart au milieu) ; au-dessus de l'entrejambe (hauteur : l'intérieur des cuisses reste à elles). */
const FAR = [0.012, 0.024];
const INSIDE = [0.016, 0.036];
const CROTCH = [0.1, 0.117];
/** Devant les hanches seulement (place le long du corps, m) : derrière, il repose sur les cuisses quand le chat est assis. */
const FORE = [-0.03, 0];

/** Distance de p à l'axe de la patte arrière la plus proche. */
function legDistance(p, axes, q) {
  return Math.min(...axes.map((axis) => axis.closestPointToPoint(p, true, q).distanceTo(p)));
}

/** Les deux os du tronc à la hauteur z, avec leur part. */
function trunkAt(z, trunk) {
  const k = trunk.findIndex((b) => z < b.mid);
  if (k <= 0) return [[trunk.at(k).bone, 1]];
  const [a, b] = [trunk[k - 1], trunk[k]];
  const t = (z - a.mid) / (b.mid - a.mid);
  return [[a.bone, 1 - t], [b.bone, t]];
}

/** Rend au tronc le ventre de coat (positions, os et poids de repos, modifiés sur place). */
export function freeBelly(coat, { heads, index }) {
  const legs = new Set(['femur', 'tibia'].flatMap((b) => [index.get(`${b}L`), index.get(`${b}R`)]));
  const axes = ['L', 'R'].flatMap((s) => THIGHS.map(([a, b]) => new THREE.Line3(heads[index.get(a + s)], heads[index.get(b + s)])));
  const trunk = TRUNK.map((name, k) => {
    const next = index.get(TRUNK[k + 1] ?? 'chest');
    return { bone: index.get(name), mid: (heads[index.get(name)].z + heads[next].z) / 2 };
  });
  const midX = (heads[index.get('femurL')].x + heads[index.get('femurR')].x) / 2;
  const [p, q] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < coat.count; i++) {
    p.fromArray(coat.pos, i * 3);
    const between = smooth(FORE[0], FORE[1], p.z) * smooth(CROTCH[0], CROTCH[1], p.y) * (1 - smooth(INSIDE[0], INSIDE[1], Math.abs(p.x - midX)));
    const freed = between * smooth(FAR[0], FAR[1], legDistance(p, axes, q));
    if (freed > 0) giveBack(coat, i, { legs, freed, to: trunkAt(p.z, trunk) });
  }
}

/** Passe la part freed du poids des pattes du sommet i aux os to (quatre os au plus par sommet). */
function giveBack(coat, i, { legs, freed, to }) {
  const share = new Map();
  let moved = 0;
  for (let c = i * 4; c < i * 4 + 4; c++) {
    const w = coat.sw[c];
    const lost = legs.has(coat.si[c]) ? w * freed : 0;
    moved += lost;
    if (w > lost) share.set(coat.si[c], (share.get(coat.si[c]) ?? 0) + w - lost);
  }
  if (!moved) return;
  for (const [bone, part] of to) share.set(bone, (share.get(bone) ?? 0) + moved * part);
  const kept = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = kept.reduce((sum, [, w]) => sum + w, 0);
  for (let c = 0; c < 4; c++) {
    coat.si[i * 4 + c] = kept[c]?.[0] ?? 0;
    coat.sw[i * 4 + c] = (kept[c]?.[1] ?? 0) / total;
  }
}
