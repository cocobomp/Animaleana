// Les rênes tenues à une main longent l'encolure : le côté de l'encolure et de l'épaule est lu à chaque image sur
// quelques points du pelage, et la rêne passe au ras du poil, tendue comme une ficelle autour d'une bouteille.

import * as THREE from 'three';

/** Un point du pelage par carré de cette taille, le plus écarté (m du cheval). */
const CELL = 0.05;
/** Jusqu'où un point du pelage compte, et ce qu'il perd en s'éloignant : l'encolure est bombée. */
const REACH = 0.11;
const ROUND = 5;
/** Les joues, par rapport au bout du nez : devant elles, la rêne est au mors. */
const CHEEKS = 0.86;
/** La rêne passe au ras du poil ; un bout qui pend, un peu plus loin : l'épaule est bombée (m). */
const OFF_COAT = 0.013;
const OFF_TAIL = 0.021;

const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/** Le point v du pelage, là où il est à cette image (repère du corps, _inv à jour). */
const coatPoint = (coat, v) => coat.getVertexPosition(v, _v).applyMatrix4(coat.matrixWorld).applyMatrix4(_inv);

/**
 * Les points du pelage à suivre, de chaque côté, de l'épaule aux joues : choisis sur le cheval au repos, bien droit
 * (en ce moment, il tourne peut-être l'encolure).
 */
function pickPoints({ geometry }, { back, low }) {
  const best = new Map();
  const { position } = geometry.attributes;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const front = geometry.boundingBox.max.z * CHEEKS;
  for (let v = 0; v < position.count; v++) {
    const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
    if (z < back || z > front || y < low) continue;
    const side = x > 0 ? 1 : -1;
    const key = `${side}|${Math.round(y / CELL)}|${Math.round(z / CELL)}`;
    if (!(best.get(key)?.out > side * x)) best.set(key, { v, out: side * x, side });
  }
  const side = (sd) => {
    const ids = [...best.values()].filter((b) => b.side === sd).map((b) => b.v);
    return { ids, at: new Float32Array(ids.length * 3) };
  };
  return { 1: side(1), [-1]: side(-1) };
}

/** Pour cette monture : read() relit le pelage (une fois par image), room(side, q) dit jusqu'où il va en q. */
export function neckSide(model, zone) {
  if (!model.coatMesh?.isSkinnedMesh) return null;
  let picked = { geometry: null, sides: null };
  return {
    read() {
      const { coatMesh: coat, body } = model;
      // (vu de plus loin, le pelage fin laisse la place à un autre, qui a moins de sommets)
      if (picked.geometry !== coat.geometry) picked = { geometry: coat.geometry, sides: pickPoints(coat, zone) };
      _inv.copy(body.matrixWorld).invert();
      for (const { ids, at } of Object.values(picked.sides)) ids.forEach((v, i) => coatPoint(coat, v).toArray(at, i * 3));
    },
    room(side, q) {
      const { at } = picked.sides[side];
      let out = -Infinity;
      for (let i = 0; i < at.length; i += 3) {
        const far = (at[i + 1] - q.y) ** 2 + (at[i + 2] - q.z) ** 2;
        if (far < REACH * REACH) out = Math.max(out, side * at[i] - ROUND * far);
      }
      return out;
    },
  };
}

/** La plus petite courbe bombée qui passe au-dessus de tous les besoins : une ficelle tendue. */
function taut(needs) {
  return needs.map((own, i) => {
    let up = own;
    for (let a = 0; a < i; a++) {
      for (let b = i + 1; b < needs.length; b++) up = Math.max(up, needs[a] + ((needs[b] - needs[a]) * (i - a)) / (b - a));
    }
    return up;
  });
}

/** Écarte de l'encolure, de ce côté, les points d'une rêne (repère du monde) ; free : son bout pend librement. */
export function hugNeck(neck, body, { side, points, free = false }) {
  _inv.copy(body.matrixWorld).invert();
  _x.setFromMatrixColumn(body.matrixWorld, 0);
  const off = (free ? OFF_TAIL : OFF_COAT) / _x.length();
  const needs = points.map((p, i) => {
    if (i === 0 || (!free && i === points.length - 1)) return 0;
    _v.copy(p).applyMatrix4(_inv);
    return Math.max(0, neck.room(side, _v) + off - side * _v.x);
  });
  taut(needs).forEach((out, i) => points[i].addScaledVector(_x, side * out));
}
