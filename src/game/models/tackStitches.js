// Surpiqûres de la sellerie : une ligne de petits points de fil (des prismes fins, en tirets) à quelques millimètres
// du bord d'une pièce de cuir. Une seule géométrie par ligne (pas un objet par point) : quelques centaines de
// triangles. Les points sont posés sur le chemin donné (déjà décollé de la surface).

import * as THREE from 'three';

/** Pas des points (m), part du pas couverte par le fil, rayon du fil (m), écart au bord (m). */
export const STITCH = { pitch: 0.0085, fill: 0.62, r: 0.0008, inset: 0.011 };

/** Points régulièrement espacés de pitch le long d'une ligne brisée (repère de ses points). */
export function resampleLine(pts, pitch) {
  const out = [];
  if (pts.length < 2) return out;
  const v = (p) => (p.isVector3 ? p : new THREE.Vector3(...p));
  let prev = v(pts[0]).clone();
  out.push(prev.clone());
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const next = v(pts[i]);
    const seg = next.distanceTo(prev);
    let at = pitch - carry;
    while (at <= seg) {
      out.push(prev.clone().lerp(next, at / seg));
      at += pitch;
    }
    carry = seg - (at - pitch);
    prev = next.clone();
  }
  return out;
}

/**
 * Géométrie d'une surpiqûre le long de pts : un tiret de fil (prisme à trois pans) par pas. o.pitch, o.fill, o.r :
 * voir STITCH.
 */
export function stitchGeometry(pts, { pitch = STITCH.pitch, fill = STITCH.fill, r = STITCH.r } = {}) {
  const P = resampleLine(pts, pitch);
  const pos = [];
  const idx = [];
  const dir = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (let i = 0; i + 1 < P.length; i++) {
    dir.subVectors(P[i + 1], P[i]);
    const len = dir.length();
    if (len < 1e-6) continue;
    dir.divideScalar(len);
    a.crossVectors(dir, Math.abs(dir.y) < 0.9 ? up.set(0, 1, 0) : up.set(1, 0, 0)).normalize();
    b.crossVectors(dir, a);
    const base = pos.length / 3;
    const end = P[i].clone().addScaledVector(dir, len * fill);
    for (const c of [P[i], end]) {
      for (let k = 0; k < 3; k++) {
        const t = (k / 3) * Math.PI * 2;
        pos.push(c.x + (a.x * Math.cos(t) + b.x * Math.sin(t)) * r, c.y + (a.y * Math.cos(t) + b.y * Math.sin(t)) * r, c.z + (a.z * Math.cos(t) + b.z * Math.sin(t)) * r);
      }
    }
    for (let k = 0; k < 3; k++) {
      const k1 = (k + 1) % 3;
      idx.push(base + k, base + k1, base + 3 + k, base + k1, base + 3 + k1, base + 3 + k);
    }
    // (bouts fermés)
    idx.push(base, base + 2, base + 1, base + 3, base + 4, base + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Chemin d'une surpiqûre sur une plaque de cuir (quartier, jupe) : son contour décalé de inset vers l'intérieur,
 * dans les coordonnées de la plaque (outline(v) → [sGauche, sDroite], t = v × len, map(s, t) → [x, y, z], comme
 * plate de tackModels.js). n : points par côté. Le haut (sous le siège) n'est pas cousu : un U ouvert.
 */
export function plateStitchPath(outline, len, map, inset = STITCH.inset, n = 14) {
  const v0 = Math.min(0.2, inset / len);
  const v1 = 1 - v0;
  const side = (v, k) => {
    const [l, r] = outline(v);
    return k ? r - inset : l + inset;
  };
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const v = v1 - (v1 - v0) * (i / n);
    pts.unshift(map(side(v, 0), v * len));
  }
  for (let i = 1; i <= n; i++) {
    const s = side(v1, 0) + (side(v1, 1) - side(v1, 0)) * (i / n);
    pts.push(map(s, v1 * len));
  }
  for (let i = 1; i <= n; i++) {
    const v = v1 - (v1 - v0) * (i / n);
    pts.push(map(side(v, 1), v * len));
  }
  return pts;
}
