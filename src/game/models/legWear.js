// Ce que le cheval porte aux jambes, en plus des guêtres et des cloches unies (gearModels.js) : guêtres et cloches
// western, tissées comme le tapis (wovenPattern.js), et bandes de polo enroulées. Chaque pièce suit le canon : large sous
// le genou, fine au milieu, large au boulet. Repère : le milieu du canon, y vers le haut.

import * as THREE from 'three';

import { TACK_PARTS as P, isLite } from './tackModels.js';
import { wovenColors, wovenMat } from './wovenPattern.js';
import { COLORS } from '../../sim/gear.js';

/** Part du dessin tissé vue de haut en bas d'une guêtre, et tout autour. */
const WOVEN_UV = [0.55, 0.5];
/** Largeur du canon de haut en bas (0 en haut), en rayons de jambe. */
const SHAPE = [[0, 1.16], [0.12, 1.1], [0.45, 1.04], [0.75, 1.08], [0.92, 1.2], [1, 1.22]];

/** Rayon (× r) à la hauteur v (0 en haut, 1 en bas). */
function widthAt(v) {
  let i = 1;
  while (i < SHAPE.length - 1 && SHAPE[i][0] < v) i++;
  const [[v0, a], [v1, b]] = [SHAPE[i - 1], SHAPE[i]];
  const f = Math.min(1, Math.max(0, (v - v0) / (v1 - v0)));
  return a + (b - a) * f * f * (3 - 2 * f);
}

/** Manchon autour du canon : radius(v, tour) en m ; uv(v, tour) : où lire l'image. */
function sleeve({ len, nu, nv, radius, uv }) {
  const geo = new THREE.CylinderGeometry(1, 1, len, nu, nv, true);
  const { position, uv: tex } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const turn = tex.getX(i);
    const v = 1 - tex.getY(i);
    const r = radius(v, turn);
    const a = turn * Math.PI * 2;
    position.setXYZ(i, Math.sin(a) * r, len / 2 - v * len, Math.cos(a) * r);
    tex.setXY(i, ...uv(v, turn));
  }
  geo.computeVertexNormals();
  return geo;
}

const key = (name, r, len) => `${name}:${r.toFixed(4)}:${len.toFixed(4)}`;
/** Le dessin fait le tour de la jambe et revient sur lui-même (image et reflet) : pas de raccord. */
const wovenUv = (v, turn) => [WOVEN_UV[0] * (1 - v), WOVEN_UV[1] * Math.abs(1 - 2 * turn)];

/** Une guêtre western (groupe) : manchon tissé, bords en mouton, trois larges attaches. */
export function westernBoot(color, r, len) {
  const g = new THREE.Group();
  const put = (geo, material, y = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
  };
  const nu = isLite() ? 12 : 20;
  const woven = !!wovenColors(color)[1];
  put(P.shared(key('wBoot', r, len), () => sleeve({ len, nu, nv: 8, radius: (v) => widthAt(v) * r, uv: wovenUv })), woven ? wovenMat(color, [1, 1]) : P.suedeMat(color));
  const trim = P.fleeceMat(woven ? 0xe9dfca : 0x3a3532);
  for (const v of [0, 1]) put(P.shared(key(`wBootRim${v}`, r, len), () => new THREE.TorusGeometry(widthAt(v) * r, r * 0.13, 6, nu).rotateX(Math.PI / 2)), trim, len / 2 - v * len);
  const strap = P.suedeMat(woven ? wovenColors(color)[2] : 0x3a3532);
  for (const v of [0.24, 0.5, 0.77]) {
    put(P.shared(key(`wBootStrap${v}`, r, len), () => new THREE.CylinderGeometry(widthAt(v - 0.05) * r * 1.07, widthAt(v + 0.05) * r * 1.07, len * 0.105, nu, 1, true)), strap, len / 2 - v * len);
  }
  return g;
}

/** Une cloche western : l'évasement tissé, un col de mouton en haut, un bord roulé en bas. h : sa hauteur. */
export function westernBell(color, r, h) {
  const g = new THREE.Group();
  const nu = isLite() ? 14 : 22;
  const woven = !!wovenColors(color)[1];
  const cone = new THREE.Mesh(P.shared(key('wBell', r, h), () => sleeve({
    len: h, nu, nv: 4, radius: (v) => r * (1.34 + 0.46 * v ** 1.2), uv: (v, turn) => [0.36 * (1 - v), WOVEN_UV[1] * Math.abs(1 - 2 * turn)],
  })), woven ? wovenMat(color, [1, 1]) : P.rubberMat(color));
  const collar = new THREE.Mesh(P.shared(key('wBellTop', r, h), () => new THREE.TorusGeometry(r * 1.36, r * 0.17, 7, nu).rotateX(Math.PI / 2)), P.fleeceMat(woven ? 0xe9dfca : 0x3a3532));
  collar.position.y = h / 2;
  const rim = new THREE.Mesh(P.shared(key('wBellRim', r, h), () => new THREE.TorusGeometry(r * 1.8, r * 0.09, 6, nu).rotateX(Math.PI / 2)), P.suedeMat(woven ? wovenColors(color)[2] : 0x3a3532));
  rim.position.y = -h / 2;
  g.add(cone, collar, rim);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

/** Tours d'une bande de polo sur la jambe. */
const TURNS = 6;

/** Une bande de polo : la polaire s'enroule en biais, chaque tour passe sur le précédent ; une patte la ferme en haut. */
export function poloWrap(color, r, len) {
  const g = new THREE.Group();
  const nu = isLite() ? 14 : 22;
  const spiral = (v, turn) => {
    const f = (((v * TURNS - turn) % 1) + 1) % 1;
    const ends = Math.min(1, v / 0.05, (1 - v) / 0.05);
    return r * (widthAt(v) + 0.02 + 0.13 * (1 - f) ** 1.4 * ends);
  };
  const cloth = P.fleeceMat(COLORS[color] ?? 0xffffff);
  const wrap = new THREE.Mesh(P.shared(key('polo', r, len), () => sleeve({ len, nu, nv: isLite() ? 26 : 44, radius: spiral, uv: (v, turn) => [turn * 3, v * 3] })), cloth);
  const tab = new THREE.Mesh(P.shared(key('poloTab', r, len), () => new THREE.CylinderGeometry(widthAt(0.09) * r * 1.17, widthAt(0.13) * r * 1.17, len * 0.09, 8, 1, true, 0.6, 1.5)), P.nylonMat(0xf4f1ea));
  tab.position.y = len / 2 - len * 0.1;
  g.add(wrap, tab);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}
