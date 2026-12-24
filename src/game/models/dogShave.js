// Poil ras des chiens réalistes : le double poil du shiba (collerette du cou et du poitrail, brosse de la queue) raccourci
// pour les races au poil court — labrador, beagle, boxer, lévriers… Longueurs en parts de B.fur (négatif).
import { smoothOnMesh, weldedEdges } from './meshSmooth.js';

/** Longueur ôtée au tronc, à l'épaule et à la cuisse, au bas des membres. */
const TRUNK = 0.75;
const LEG = 0.3;
/** En plus au bas du poitrail, puis aux encolures sans collerette (neckSlim). */
const CHEST = 0.3;
const CHEST_SLIM = 0.35;
/** Encolure, et en plus sans collerette. */
const NECK = 1.1;
const NECK_SLIM = 0.7;
/** Passes de lissage : le rasage passe en dégradé de l'encolure à l'épaule (d'un sommet à l'autre, il y creusait un pli). */
const SOFT = 14;
const SOFT_WAY = 4;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Longueur ôtée à l'encolure d'une race (le collier s'y pose, voir measureDog). */
export const neckShave = (B) => NECK + NECK_SLIM * B.neckSlim;

/** Longueur ôtée à un sommet du corps (ni tête, ni queue), avant lissage. */
function bodyShave(B, L, { trunk, neck, legSum }, y, z) {
  const h = (y - L.bellyY) / Math.max(0.05, L.topY - L.bellyY);
  const front = smooth(L.shZ - 0.08, L.shZ + 0.04, z);
  const chest = front * (CHEST * (1 - smooth(0.25, 0.85, h)) + CHEST_SLIM * B.neckSlim * (1 - smooth(0.3, 0.95, h)));
  const leg = LEG * smooth(L.elbowY * 0.6, L.elbowY * 1.3, y) + (TRUNK - LEG) * smooth(L.elbowY * 0.95, L.elbowY * 1.5, y);
  return trunk * (TRUNK + chest) + neck * neckShave(B) + legSum * leg;
}

/** Joues et gorge du shiba (têtes sans forme de race). */
function cheekShave(B, L, head, x, y, z) {
  const muzzle = (z - L.head.z) / Math.max(0.05, L.noseZ - L.head.z);
  const cheek = 0.8 * (1 - smooth(L.eyeY - 0.06, L.eyeY - 0.01, y)) * smooth(L.eyeX * 0.8, L.eyeX * 1.6, Math.abs(x)) * (1 - smooth(0.45, 0.65, muzzle));
  const throat = 0.5 * B.neckSlim * (1 - smooth(L.eyeY - 0.07, L.eyeY - 0.02, y)) * (1 - smooth(0.3, 0.5, muzzle));
  return head * (cheek + throat);
}

/**
 * Rase la peau P d'une race au poil court, le long de ses normales nr. hidden : oreilles cachées ; tailR : rayon de la
 * queue ; ownCheek : part de la tête du shiba gardée. Jamais les pieds ni le museau.
 */
export function shaveCoat(base, B, { P, nr, hidden, tailR, ownCheek }) {
  const { land: L, W } = base;
  const { pos, index, weld, count } = base.prims.coat;
  const body = new Float32Array(count);
  const part = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const legSum = Math.min(1, W.leg[i * 4] + W.leg[i * 4 + 1] + W.leg[i * 4 + 2] + W.leg[i * 4 + 3]);
    const ear = Math.min(1, W.ear[i * 2] + W.ear[i * 2 + 1]);
    const head = W.head[i] * (1 - ear);
    const trunk = (1 - legSum) * (1 - head) * (1 - W.tail[i]) * (1 - ear);
    body[i] = bodyShave(B, L, { trunk, neck: W.neck[i] * (1 - W.head[i]), legSum }, pos[i * 3 + 1], pos[i * 3 + 2]);
    part[i * 2] = (1 - W.head[i]) * (1 - W.tail[i]);
    part[i * 2 + 1] = ownCheek * cheekShave(B, L, head, pos[i * 3] - L.midX, pos[i * 3 + 1], pos[i * 3 + 2]);
  }
  coatNet(base);
  const soft = smoothOnMesh(body, 1, { weld, net: base.net, passes: SOFT });
  const dir = smoothOnMesh(nr, 3, { weld, net: base.net, passes: SOFT_WAY });
  for (let i = 0; i < count; i++) {
    // (queue : au plus 30 % de son rayon — amincie, la brosse du shiba rasée de 2 cm passait à travers elle-même et
    // devenait une lame plate ; celle du labrador est toute refaite, voir dogTail.js)
    const tail = B.tail === 'otter' ? 0 : Math.min(-B.fur * 1.4, 0.3 * (tailR?.[i] || 0.05)) * W.tail[i];
    const away = (B.fur * (soft[i] * part[i * 2] + part[i * 2 + 1]) - tail) * (1 - hidden[i]);
    const own = W.head[i] > 0.5 ? nr : dir;
    const len = Math.hypot(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]) || 1;
    for (let c = 0; c < 3; c++) P[i * 3 + c] += (own[i * 3 + c] / len) * away;
  }
}

function coatNet(base) {
  base.net ??= weldedEdges(base.prims.coat.index, base.prims.coat.weld);
}
