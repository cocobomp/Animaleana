// Paupières des petits chiens (modèle du jack) : le modèle n'en a pas, son œil est un globe nu — endormi, il restait ouvert. Fermé,
// le globe laisse la place à une calotte de poil, de la teinte du sourcil, traversée d'une ligne sombre et courbe : même
// maille, même matière que le pelage, donc aucun appel de dessin en plus.
import * as THREE from 'three';

const DEG = Math.PI / 180;
/** Calotte (degrés, vus du centre du globe : du nez vers l'oreille, de bas en haut), un peu plus grande que lui, et son maillage. */
const CAP = { side: 82, up: 74, over: 1.05, across: 10 };
/** Ligne des cils (degrés) : au milieu, relevée aux coins ; demi-largeur ; rangs de la calotte autour d'elle. */
const LINE = { at: -16, rise: 20, half: 8 };
const ROWS = [-1, -0.45, -0.15, 0, 0.15, 0.55, 1];
/** Le regard de l'œil, un peu vers le dehors (rad). */
const GAZE = 0.2;
/** Le sourcil (m, au-dessus du centre de l'œil et en avant) : son poil donne sa teinte à la paupière, son grain rapporté à la calotte. */
const BROW = { up: 0.026, fore: 0.004, grain: 0.35 };

/** Centre et demi-axes du globe d'un côté (positions pos, m). */
function globeOf(pos, midX, side) {
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) if ((pos[i] - midX) * side > 0) box.expandByPoint(p.fromArray(pos, i));
  return { center: box.getCenter(new THREE.Vector3()), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5 * CAP.over) };
}

/** Le sommet du pelage le plus proche d'un point au repos. */
function nearest({ pos, count }, q) {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < count; i++) {
    const d = (pos[i * 3] - q.x) ** 2 + (pos[i * 3 + 1] - q.y) ** 2 + (pos[i * 3 + 2] - q.z) ** 2;
    if (d < least) [least, best] = [d, i];
  }
  return best;
}

/** Hauteur (degrés) du rang row de la calotte à l'écart a du milieu (-1 à 1) : les rangs du milieu suivent la ligne des cils. */
function heightAt(row, a) {
  const line = LINE.at + LINE.rise * a * a;
  if (Math.abs(row) <= 0.15) return line + (row / 0.15) * LINE.half;
  return row < 0 ? line - LINE.half + ((-row - 0.15) / 0.85) * (LINE.half - CAP.up - line) : line + LINE.half + ((row - 0.15) / 0.85) * (CAP.up - line - LINE.half);
}

/** Attributs du pelage remplis par une paupière, et leur taille. */
const SIZES = { position: 3, normal: 3, uv: 2, cmpRest: 3, cmpPart: 4, cmpLow: 2, skinIndex: 4, skinWeight: 4 };

/** Sommets de la calotte d'un côté, dans out : sur le globe, de la teinte du sourcil. */
function addCap(out, base, { side, globe: { center, half } }) {
  const { coat, eye } = base.prims;
  const [n, p] = [new THREE.Vector3(), new THREE.Vector3()];
  const brow = globeOf(eye.pos, base.land.midX, side).center.add(p.set(0, BROW.up, BROW.fore));
  const at = nearest(coat, brow);
  const head = base.index.get('head');
  for (const row of ROWS) {
    for (let k = 0; k <= CAP.across; k++) {
      const a = (2 * k) / CAP.across - 1;
      const [turn, up] = [side * (a * CAP.side * DEG + GAZE), heightAt(row, a) * DEG];
      n.set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
      out.position.push(...p.copy(n).multiply(half).add(center));
      out.normal.push(...n);
      out.cmpRest.push(...p.copy(n).multiply(half).multiplyScalar(BROW.grain).add(brow));
      out.uv.push(coat.uv[at * 2], coat.uv[at * 2 + 1]);
      out.cmpPart.push(0, 0, 1, 0);
      out.cmpLow.push(base.low[at], row === 0 ? 1 : 0);
      out.skinIndex.push(head, 0, 0, 0);
      out.skinWeight.push(1, 0, 0, 0);
    }
  }
}

/** Triangles d'une calotte dont le premier sommet est first, tournés vers le dehors. */
function capFaces(first, side) {
  const wide = CAP.across + 1;
  const faces = [];
  for (let r = 0; r < ROWS.length - 1; r++) {
    for (let k = 0; k < CAP.across; k++) {
      const [a, b, c, d] = [r * wide + k, r * wide + k + 1, (r + 1) * wide + k, (r + 1) * wide + k + 1].map((v) => first + v);
      faces.push(...(side > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
    }
  }
  return faces;
}

/** Paupières fermées de cette forme de chien (eyePos : son globe), liées à la tête, avec les attributs du pelage ; null : il a les siennes. */
export function closedLids(base, eyePos) {
  if (!base.prims.eye) return null;
  const out = Object.fromEntries(Object.keys(SIZES).map((name) => [name, []]));
  const faces = [];
  for (const side of [1, -1]) {
    faces.push(...capFaces(out.position.length / 3, side));
    addCap(out, base, { side, globe: globeOf(eyePos, base.land.midX, side) });
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, size] of Object.entries(SIZES)) {
    const Attribute = name === 'skinIndex' ? THREE.Uint16BufferAttribute : THREE.Float32BufferAttribute;
    geo.setAttribute(name, new Attribute(out[name], size));
  }
  geo.setIndex(faces);
  geo.computeBoundingSphere();
  geo.userData.shared = true;
  return geo;
}
