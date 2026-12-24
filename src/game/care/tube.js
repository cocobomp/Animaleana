// Le tube lisse des mains et des manches : des sections en ellipse le long d'un chemin, fermées aux deux bouts.

import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * Un tube lisse le long d'un chemin (sections en ellipse arrondie : rw sur `side`, rh sur l'autre axe), fermé aux deux
 * bouts par des calottes rondes. path : points ; r : [rw, rh] par point. side : axe de largeur (constant).
 */
export function tube(path, r, side, { segs = 14, cap0 = true, cap1 = true, squircle = 2 } = {}) {
  const pos = [];
  const rings = [];
  const S = side.clone().normalize();
  const ring = (c, t, rw, rh, scale = 1) => {
    const sd = S.clone().addScaledVector(t, -S.dot(t)).normalize();
    const up = new THREE.Vector3().crossVectors(t, sd).normalize();
    const start = pos.length / 3;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // (ellipse un peu carrée : une main est plus plate qu'un tuyau)
      const e = 2 / squircle;
      const x = Math.sign(ca) * Math.abs(ca) ** e;
      const y = Math.sign(sa) * Math.abs(sa) ** e;
      const p = c.clone().addScaledVector(sd, x * rw * scale).addScaledVector(up, y * rh * scale);
      pos.push(p.x, p.y, p.z);
    }
    rings.push(start);
  };
  const tan = (i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    return b.clone().sub(a).normalize();
  };
  // calotte du début
  const CAP = 4;
  if (cap0) {
    const t = tan(0);
    for (let k = CAP; k >= 1; k--) {
      const ang = (k / (CAP + 1)) * (Math.PI / 2);
      const c = path[0].clone().addScaledVector(t, -Math.sin(ang) * Math.min(r[0][0], r[0][1]));
      ring(c, t, r[0][0], r[0][1], Math.cos(ang));
    }
  }
  for (let i = 0; i < path.length; i++) ring(path[i], tan(i), r[i][0], r[i][1]);
  if (cap1) {
    const n = path.length - 1;
    const t = tan(n);
    for (let k = 1; k <= CAP; k++) {
      const ang = (k / (CAP + 1)) * (Math.PI / 2);
      const c = path[n].clone().addScaledVector(t, Math.sin(ang) * Math.min(r[n][0], r[n][1]));
      ring(c, t, r[n][0], r[n][1], Math.cos(ang));
    }
  }
  const idx = [];
  for (let j = 0; j < rings.length - 1; j++) {
    const a = rings[j];
    const b = rings[j + 1];
    for (let k = 0; k < segs; k++) {
      const k1 = (k + 1) % segs;
      idx.push(a + k, b + k, a + k1, a + k1, b + k, b + k1);
    }
  }
  // les deux pointes
  const tipAt = (ri, c) => {
    const i0 = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let k = 0; k < segs; k++) idx.push(ri + k, i0, ri + ((k + 1) % segs));
    return i0;
  };
  if (cap0) {
    const t = tan(0);
    const c = path[0].clone().addScaledVector(t, -Math.min(r[0][0], r[0][1]));
    const i0 = pos.length / 3;
    pos.push(c.x, c.y, c.z);
    for (let k = 0; k < segs; k++) idx.push(rings[0] + k, rings[0] + ((k + 1) % segs), i0);
  }
  if (cap1) {
    const n = path.length - 1;
    tipAt(rings[rings.length - 1], path[n].clone().addScaledVector(tan(n), Math.min(r[n][0], r[n][1])));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (sens des faces : la normale d'un sommet du milieu doit sortir du tube ; sinon on retourne les triangles)
  const mid = rings[Math.floor(rings.length / 2)];
  const n0 = v3().fromBufferAttribute(g.attributes.normal, mid);
  const p0 = v3().fromBufferAttribute(g.attributes.position, mid);
  const c0 = path[Math.floor(path.length / 2)] ?? path[0];
  if (n0.dot(p0.sub(c0)) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}
