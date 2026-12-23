// Les chapeaux du western : feutre (couronne pincée, bord relevé sur les côtés, ruban et boucle), paille tressée, et le
// casque western, une vraie coque sous la forme d'un chapeau. Repère : celui des bombes (tackModels.helmetModel), le
// milieu du crâne à l'origine, l'avant vers +Z ; ils se posent donc sur la tête comme elles (avatarHelmet.js).

import * as THREE from 'three';

import { COLORS } from '../../sim/gear.js';
import { TACK_PARTS as P, cachedMat, canvasTex, isLite } from './tackModels.js';

/** Demi-axes du bas de la couronne (m), comme la coque d'une bombe : de côté, d'avant en arrière. */
const BASE = { x: 0.117, z: 0.131 };
/**
 * Une forme : hauteur de la couronne, largeur en haut, creux du dessus, pincements de l'avant, bord (largeur,
 * remontée des côtés, avant qui plonge), hauteur du ruban.
 */
const SHAPES = {
  hatFelt: { high: 0.142, top: 0.83, crease: 0.024, pinch: 0.017, brim: 0.082, side: 0.056, dip: 0.016, band: 0.017 },
  hatStraw: { high: 0.134, top: 0.85, crease: 0.02, pinch: 0.013, brim: 0.092, side: 0.046, dip: 0.02, band: 0.013 },
  helmetWestern: { high: 0.152, top: 0.9, crease: 0.011, pinch: 0.006, brim: 0.07, side: 0.04, dip: 0.012, band: 0.02 },
};
/** Ruban et boucle de chaque couleur de chapeau. */
const BANDS = { sand: 0x5a3a22, brown: 0x2c1a10, black: 0x8a1f2d, white: 0x2f6f8f, burgundy: 0x2a1512, straw: 0x7a3b1e, tan: 0x3b2413 };
/** Couleur propre aux chapeaux (paille…), sinon celle du catalogue. */
const hatColor = (c) => COLORS[c] ?? 0xc9a46a;

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Un point de la couronne : tour a (0 devant), v de 0 (le ruban) à 1 (l'arête du haut), puis 2 (le milieu du dessus). */
function crownPoint(s, a, v) {
  const [sx, cz] = [Math.sin(a), Math.cos(a)];
  const wall = Math.min(1, v);
  const lid = Math.max(0, v - 1);
  // (les parois montent droit, puis s'arrondissent vers le dessus)
  let r = 1 - (1 - s.top) * wall ** 1.7;
  let y = s.high * (wall - 0.045 * smooth(0.75, 1, wall));
  if (lid > 0) {
    r = s.top * (1 - lid) ** 0.8;
    y = s.high * (0.955 + 0.045 * Math.sin((lid * Math.PI) / 2));
  }
  // (l'avant plus étroit que l'arrière, et deux pincements où on le prend entre les doigts)
  const front = smooth(-0.1, 1, cz) * smooth(0.35, 1, v);
  const pinch = Math.exp(-(((Math.abs(a) - 0.78) / 0.42) ** 2)) * smooth(0.45, 0.95, v) * (1 - lid);
  const x = sx * BASE.x * r * (1 - 0.17 * front) - Math.sign(sx) * pinch * s.pinch;
  const z = cz * BASE.z * r - pinch * s.pinch * 0.35;
  const dent = Math.exp(-((x / 0.026) ** 2)) * smooth(0.86, 1.12, v) * (0.75 + 0.25 * cz);
  return [x, y - s.crease * dent - 0.012 * smooth(0.2, 1, cz) * smooth(0.9, 1.1, v), z];
}

/** Un point du bord : tour a, f de 0 (la couronne) à 1 (le bout). */
function brimPoint(s, a, f) {
  const [sx, cz] = [Math.sin(a), Math.cos(a)];
  const curl = s.side * Math.abs(sx) ** 2.3 * f ** 1.9 - s.dip * cz * cz * f ** 1.3;
  const w = s.brim * f * (1 - 0.16 * Math.abs(sx) ** 2 * f);
  return [sx * (BASE.x + w), curl, cz * (BASE.z + w)];
}

/** Nappe fermée autour de la tête : point(tour, v) sur nv rangées. UV en longueurs (la tresse garde sa taille). */
function wrap(point, vs, nu) {
  const pos = [];
  const uv = [];
  const idx = [];
  vs.forEach((v, j) => {
    for (let i = 0; i <= nu; i++) {
      const a = Math.PI + (i / nu) * Math.PI * 2; // (la couture derrière)
      pos.push(...point(Math.atan2(Math.sin(a), Math.cos(a)), v));
      uv.push((i / nu) * 14, v * 3.2);
      if (j && i) {
        const q = j * (nu + 1) + i;
        idx.push(q - nu - 2, q - 1, q - nu - 1, q - nu - 1, q - 1, q);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let j = 0; j < vs.length; j++) {
    const [a, b] = [j * (nu + 1), j * (nu + 1) + nu];
    const m = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z);
    n.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
}

const steps = (n, from, to) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

/** Feutre : mat et doux. */
const feltMat = (c) => cachedMat(`felt:${c}`, () => new THREE.MeshPhysicalMaterial({
  color: hatColor(c), roughness: 0.94, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(hatColor(c)).lerp(new THREE.Color(0xffffff), 0.35), side: THREE.DoubleSide,
}));

/** Paille tressée : des brins clairs et foncés qui passent l'un sur l'autre. */
function strawMat(c) {
  return cachedMat(`straw:${c}`, () => {
    const map = canvasTex('straw', 64, (ctx, n) => {
      ctx.fillStyle = '#b9935a';
      ctx.fillRect(0, 0, n, n);
      const cell = n / 4;
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const across = (i + j) % 2 === 0;
          ctx.fillStyle = across ? '#f6e3b4' : '#e2c387';
          if (across) ctx.fillRect(i * cell, j * cell + 1.5, cell, cell - 3);
          else ctx.fillRect(i * cell + 1.5, j * cell, cell - 3, cell);
        }
      }
    });
    return new THREE.MeshStandardMaterial({ color: c === 'white' ? 0xffffff : 0xf0d9a4, map, bumpMap: map, bumpScale: 1.4, roughness: 0.88, side: THREE.DoubleSide });
  });
}

/** Un chapeau (ou le casque western) de cette couleur. userData.noStraps : il tient tout seul, sans jugulaire. */
export function hatModel(id, color) {
  const s = SHAPES[id];
  const g = new THREE.Group();
  const nu = isLite() ? 24 : 40;
  const material = id === 'hatStraw' ? strawMat(color) : feltMat(color);
  const put = (key, make, m) => {
    const x = new THREE.Mesh(P.shared(`${key}:${id}`, make), m);
    x.castShadow = true;
    g.add(x);
    return x;
  };
  put('hatCrown', () => wrap((a, v) => crownPoint(s, a, v), [...steps(isLite() ? 6 : 10, 0, 1), ...steps(isLite() ? 3 : 6, 1.08, 2)], nu), material);
  put('hatBrim', () => wrap((a, f) => brimPoint(s, a, f), steps(isLite() ? 3 : 6, 0, 1), nu), material);
  const rim = () => P.tube(steps(nu, 0, 2 * Math.PI).slice(0, -1).map((a) => brimPoint(s, a, 1)), 0.0026, true, 5);
  put('hatRim', rim, id === 'hatStraw' ? P.leatherMat('brown') : material);
  // Ruban autour de la couronne, sa petite boucle à gauche.
  const ribbon = cachedMat(`hatBand:${BANDS[color] ?? 0x3b2413}`, () => new THREE.MeshStandardMaterial({ color: BANDS[color] ?? 0x3b2413, roughness: 0.6, side: THREE.DoubleSide }));
  put('hatBand', () => wrap((a, v) => {
    const [x, , z] = crownPoint(s, a, v * s.band / s.high);
    return [x * 1.018, 0.002 + v * s.band, z * 1.018];
  }, [0, 0.5, 1], nu), ribbon);
  const buckle = put('hatBuckle', () => new THREE.TorusGeometry(0.0085, 0.0022, 5, 12), P.steelMat());
  buckle.position.set(BASE.x * 1.022, 0.002 + s.band / 2, 0.012);
  buckle.rotation.y = Math.PI / 2;
  if (id === 'helmetWestern') addShell(g, put);
  else g.userData.noStraps = true;
  return g;
}

/** Le casque caché dans le chapeau : la mousse noire dessous, et la jugulaire au repos. */
function addShell(g, put) {
  const dark = P.nylonMat(0x1a1a1a);
  const foam = put('hatShell', () => new THREE.SphereGeometry(0.113, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), cachedMat('hatFoam', () => new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.95, side: THREE.BackSide })));
  foam.scale.set(1, 0.95, 1.12);
  g.userData.harness = [1, -1].map((side) => {
    const m = put('harness', () => new THREE.TorusGeometry(0.06, 0.004, 4, 14, Math.PI * 0.8), dark);
    m.position.set(side * 0.1, -0.05, 0);
    m.rotation.set(0, Math.PI / 2, Math.PI * 1.1);
    return m;
  });
}
