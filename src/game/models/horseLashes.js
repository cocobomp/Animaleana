// Cils du cheval réaliste : une frange de cartes (des cils peints dans une petite toile, bords transparents) posée
// sur le bord de la paupière supérieure de chaque œil. Ce bord est retrouvé sur le pelage de la race : pour chaque
// tranche le long de la fente de l'œil, le sommet du pelage au-dessus du globe le plus proche de son centre (la
// marge de la paupière). Chaque colonne de la frange prend le squelette (os et poids) de ce sommet : les cils
// suivent la tête et la paupière. Les cils partent vers l'avant et un peu vers le haut, puis retombent : le regard
// se lit de loin, comme celui d'un vrai cheval.

import * as THREE from 'three';

/** Colonnes de la frange, longueur des cils (× rayon de l'œil), étendue le long de la fente (× rayon). */
export const LASH = { cols: 12, len: 0.6, span: 0.85, lift: 0.003 };

let lashTex = null;
// Cils peints sur la toile : peu nombreux et fins (une frange légère, pas une brosse sombre).
const LASH_STRANDS = 26;

/** Cils peints : quelques traits très fins, de longueurs inégales, partant du bas (v = 0) ; fond transparent. */
export function lashTexture() {
  if (lashTex) return lashTex;
  const W = 128;
  const H = 64;
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = c?.getContext?.('2d');
  if (!ctx) return null;
  c.width = W;
  c.height = H;
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  for (let i = 0; i < LASH_STRANDS; i++) {
    const x = (i + rnd() * 0.8) * (W / LASH_STRANDS);
    const len = H * (0.45 + 0.55 * rnd());
    const bend = (rnd() - 0.3) * 10;
    ctx.strokeStyle = `rgba(255,255,255,${0.6 + 0.4 * rnd()})`;
    ctx.lineWidth = 0.55 + rnd() * 0.45;
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.quadraticCurveTo(x + bend * 0.4, H - len * 0.55, x + bend, H - len);
    ctx.stroke();
  }
  lashTex = new THREE.CanvasTexture(c);
  lashTex.colorSpace = THREE.SRGBColorSpace;
  lashTex.userData.shared = true;
  return lashTex;
}

const lashMats = new Map();

/** Matière des cils (brun, tiré vers la couleur des crins) : une par couleur, partagée par les chevaux. */
export function lashMaterial(maneHex = 0x1b1410, msaa = false) {
  const key = `${maneHex}:${msaa}`;
  if (!lashMats.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(maneHex).lerp(new THREE.Color(0x3a2a1e), 0.5), map: lashTexture(), alphaTest: 0.5,
      alphaToCoverage: msaa, side: THREE.DoubleSide, roughness: 0.7,
    });
    m.userData.shared = true;
    lashMats.set(key, m);
  }
  return lashMats.get(key);
}

const _d = new THREE.Vector3();

/** Les deux yeux : centre, rayon, axe du regard (moyennes des sommets du globe de chaque côté). */
function eyesOf(eyeGeo) {
  const pos = eyeGeo.attributes.position;
  const axis = eyeGeo.attributes.eyeAxis;
  const out = [];
  for (const side of [1, -1]) {
    const c = new THREE.Vector3();
    const g = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.sign(pos.getX(i)) !== side) continue;
      c.x += pos.getX(i);
      c.y += pos.getY(i);
      c.z += pos.getZ(i);
      if (axis) g.add(_d.fromBufferAttribute(axis, i));
      n++;
    }
    if (!n) continue;
    c.multiplyScalar(1 / n);
    let r = 0;
    for (let i = 0; i < pos.count; i++) if (Math.sign(pos.getX(i)) === side) r = Math.max(r, _d.fromBufferAttribute(pos, i).distanceTo(c));
    if (g.lengthSq() < 1e-8) g.set(side, 0, 0.6);
    out.push({ side, c, r, g: g.normalize() });
  }
  return out;
}

/**
 * Géométrie des cils (repère du modèle au repos, liée au squelette) : position, normale, uv, skinIndex, skinWeight.
 * coatGeo : pelage de la race (position, skinIndex, skinWeight) ; eyeGeo : globes (position, eyeAxis). null si les
 * yeux ou la paupière ne sont pas trouvés.
 */
export function lashGeometry(coatGeo, eyeGeo) {
  const cp = coatGeo.attributes.position;
  const ci = coatGeo.attributes.skinIndex;
  const cw = coatGeo.attributes.skinWeight;
  if (!cp || !ci || !cw || !eyeGeo?.attributes.position) return null;
  const pos = [];
  const uv = [];
  const si = [];
  const sw = [];
  const idx = [];
  const p = new THREE.Vector3();
  for (const { c, r, g } of eyesOf(eyeGeo)) {
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(g, -g.y).normalize();
    const along = new THREE.Vector3().crossVectors(up, g).normalize();
    // (marge de la paupière : dans chaque tranche, le sommet du pelage au-dessus du globe le plus proche du centre)
    const best = new Array(LASH.cols + 1).fill(null);
    for (let i = 0; i < cp.count; i++) {
      p.fromBufferAttribute(cp, i);
      _d.subVectors(p, c);
      const dist = _d.length();
      if (dist < r * 0.9 || dist > r * 1.6) continue;
      if (_d.dot(up) < r * 0.2 || _d.dot(g) < r * 0.05) continue;
      const t = _d.dot(along) / (r * LASH.span);
      if (Math.abs(t) > 1) continue;
      const k = Math.round(((t + 1) / 2) * LASH.cols);
      if (!best[k] || dist < best[k].dist) best[k] = { i, dist };
    }
    const cols = best.filter(Boolean);
    if (cols.length < 4) continue;
    const base = pos.length / 3;
    const len = r * LASH.len;
    cols.forEach(({ i }, k) => {
      const root = new THREE.Vector3().fromBufferAttribute(cp, i);
      const outw = _d.subVectors(root, c).normalize().clone();
      root.addScaledVector(outw, LASH.lift);
      // (plus longs au milieu de la paupière, courts aux coins)
      const f = k / (cols.length - 1);
      const l = len * (0.55 + 0.45 * Math.sin(Math.PI * f));
      const dir = new THREE.Vector3().copy(g).multiplyScalar(0.6).addScaledVector(outw, 0.62).normalize();
      const mid = root.clone().addScaledVector(dir, l * 0.5).addScaledVector(up, l * 0.04);
      const tip = root.clone().addScaledVector(dir, l).addScaledVector(up, -l * 0.22);
      [root, mid, tip].forEach((q, row) => {
        pos.push(q.x, q.y, q.z);
        uv.push(f * 2.5, row / 2);
        si.push(ci.getX(i), ci.getY(i), ci.getZ(i), ci.getW(i));
        sw.push(cw.getX(i), cw.getY(i), cw.getZ(i), cw.getW(i));
      });
    });
    for (let k = 0; k + 1 < cols.length; k++) {
      for (let row = 0; row < 2; row++) {
        const a = base + k * 3 + row;
        const b = base + (k + 1) * 3 + row;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  if (!idx.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.userData.shared = true; // (gardée avec la race : jamais libérée avec un cheval)
  return geo;
}
