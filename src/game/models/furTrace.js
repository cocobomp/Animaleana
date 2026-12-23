// Mèche de poil qui épouse la peau (furLay.js) : au creux du cou, au-dessus du poitrail ou de la cuisse, une mèche droite
// s'enfoncerait dans la bosse d'après, et resterait en l'air quand le corps se plie. Sans rendu : testé en node.
import * as THREE from 'three';

/** Au-dessus d'un creux, la mèche revient vers la peau de cette part de l'écart ; près d'elle (part de sa longueur), elle la suit. */
const HOLD = 0.5;
const NEAR = 0.35;
/** Une mèche s'attache à la peau qu'elle recouvre si celle-ci bouge avec elle (part des os en commun) : sinon elle s'étirerait. */
const SHARED = 0.62;

const ALL = [0, 1, 2, 3];

/** Os et attributs gardés d'un sommet de la peau (geo : le pelage), comme ceux d'une racine. */
function skinOf(geo, v, names) {
  const { skinIndex, skinWeight } = geo.attributes;
  const sum = ALL.reduce((t, c) => t + skinWeight.getComponent(v, c), 0) || 1;
  const weights = ALL.map((c) => Math.round((skinWeight.getComponent(v, c) / sum) * 255));
  weights[weights.indexOf(Math.max(...weights))] += 255 - weights.reduce((t, x) => t + x, 0);
  const kept = names.map((name) => ALL.slice(0, geo.attributes[name].itemSize).map((c) => geo.attributes[name].getComponent(v, c)));
  return { bones: ALL.map((c) => skinIndex.getComponent(v, c)), weights, kept };
}

/** Part des os que deux endroits de la peau ont en commun (0 à 1). */
const sharedBones = (a, b) => a.bones.reduce((t, bone, c) => t + Math.min(a.weights[c], b.weights[b.bones.indexOf(bone)] ?? 0), 0) / 255;

/**
 * Suit la peau (skin, FurSkin) sur la longueur d'une mèche : un point par rang, { p, n, t, held (les os et les attributs
 * qui le portent) }. La mèche garde sa hauteur au-dessus du corps, qu'il se creuse ou se bombe, et bouge avec la peau
 * qu'elle recouvre ; plus loin d'elle, elle pend. start : son premier rang ; rise(v) : sa hauteur le long d'elle ; names :
 * les attributs gardés.
 */
export function traceCard({ start, len, droop, rise, rows }, skin, names) {
  const flow = start.t.clone();
  const path = [start];
  for (let q = 1; q < rows; q++) {
    const [was, at] = [(q - 1) / (rows - 1), q / (rows - 1)];
    const before = path[q - 1];
    const next = { ...before, p: before.p.clone().addScaledVector(flow, len * (at - was)).addScaledVector(before.n, rise(at) - rise(was)) };
    next.p.y -= len * droop * (at * at - was * was);
    const v = skin.nearest(next.p, before.n);
    const under = v >= 0 && skinOf(skin.geo, v, names);
    if (under && sharedBones(before.held, under) > SHARED) {
      const gap = rise(at) - skin.height(v, next.p);
      const n = new THREE.Vector3().fromArray(skin.normal, v * 3);
      next.p.addScaledVector(n, gap > 0 ? gap : gap * HOLD);
      flow.addScaledVector(n, -flow.dot(n)).normalize();
      if (-gap < len * NEAR) Object.assign(next, { n, held: under });
    }
    next.t = next.p.clone().sub(before.p).normalize();
    path.push(next);
  }
  return path;
}
