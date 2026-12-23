// Les modèles posés (boutique, sellerie de la ferme) du western et des nouveautés classiques : tapis tissés pliés,
// brides et colliers pendus à leur crochet, guêtres debout, bandes en rouleaux, bonnet, sangle, étriers. Mêmes repères
// que tackModels.js : pendu sous le crochet (−Y, face vers +Z), ou posé sur l'étagère (y = 0).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { COLORS } from '../../sim/gear.js';
import { colorStirrup, fleeceCloth, gemGeometry, gemMat, glitterCloth } from './classicWorn.js';
import { poloWrap, westernBell, westernBoot } from './legWear.js';
import { harnessModel } from './petHarness.js';
import { TACK_PARTS as P, bridleModel, halterModel, isLite, padModel } from './tackModels.js';
import { conchoGeometry, silverMat } from './westernLeather.js';
import { wovenMat } from './wovenPattern.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FLEECE = 0xf3ece0;

function put(g, geo, material, pos = null, rot = null, scale = 1) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.scale.setScalar(scale);
  m.castShadow = true;
  g.add(m);
  return m;
}

/** Courbe lissée par quelques points. */
const curve = (pts, n = isLite() ? 12 : 22) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal').getPoints(n).map((p) => p.toArray());
const strapOf = (key, pts, half, thick) => P.shared(`more:${key}`, () => P.flatStrap(curve(pts), half, thick));
const concho = () => P.shared('concho2', () => conchoGeometry(isLite()));
/** Rosace face à nous. */
const rosette = (g, x, y, z, r) => put(g, concho(), silverMat(), [x, y, z], [Math.PI / 2, 0, 0], r);

/** Tapis western plié : la laine tissée dessus, le feutre dessous, un gros cordon au bord. */
function wovenPad(key) {
  const g = new THREE.Group();
  put(g, P.shared('wovenFold', () => new RoundedBoxGeometry(0.37, 0.046, 0.54, isLite() ? 1 : 3, 0.018)), P.fleeceMat(0xe9dfca), [0, 0.023, 0]);
  const top = P.shared('wovenTop', () => {
    const t = new THREE.PlaneGeometry(0.352, 0.522, 1, 1);
    return t.rotateX(-Math.PI / 2);
  });
  put(g, top, wovenMat(key, [1, 1]), [0, 0.0472, 0]);
  put(g, P.shared('wovenSide', () => new THREE.PlaneGeometry(0.33, 0.026)), wovenMat(key, [1, 1]), [0, 0.022, 0.2712]);
  return g;
}

/** Tapis classiques : le modèle du catalogue, deux galons ou des paillettes. */
function trimmedPad(color, glitter) {
  const g = padModel('saddlePad', color);
  if (glitter) {
    put(g, P.shared('glitterTop', () => new RoundedBoxGeometry(0.33, 0.02, 0.49, isLite() ? 1 : 2, 0.009)), glitterCloth(COLORS[color]), [0, 0.031, 0]);
    return g;
  }
  put(g, P.shared('padBraid', () => {
    const [x, z] = [0.142, 0.222];
    return P.tube([[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]].flatMap((p, i, all) => curve([p, all[(i + 1) % 4]], 6).slice(0, -1)), 0.0034, true, 5);
  }), P.clothMat(0xd9b25a), [0, 0.0375, 0]);
  return g;
}

/** Bride western pendue : pas de muserolle, des rosaces, un mors à branches, deux rênes séparées qui pendent. */
function westernBridle(color, oneEar) {
  const g = new THREE.Group();
  const leather = P.leatherMat(color);
  const W = 0.068;
  const D = 0.4;
  put(g, strapOf('wCrown', [[-W, -0.05, 0], [-W * 0.8, 0.01, 0], [0, 0.035, 0], [W * 0.8, 0.01, 0], [W, -0.05, 0]], 0.0125), leather);
  if (oneEar) put(g, strapOf('wEar', [[W * 0.95, -0.035, 0.004], [W * 0.75, -0.085, 0.03], [W * 0.2, -0.07, 0.036], [W * 0.12, 0.028, 0.006]], 0.0095), leather);
  else {
    put(g, strapOf('wBrow', [[-W, -0.055, 0.004], [0, -0.075, 0.042], [W, -0.055, 0.004]], 0.0125), leather);
    for (const x of [-0.034, 0, 0.034]) rosette(g, x, -0.071, 0.045 - Math.abs(x) * 0.22, 0.008);
    put(g, strapOf('wThroat', [[-W, -0.03, -0.004], [-0.03, -0.21, -0.01], [0.03, -0.21, -0.01], [W, -0.03, -0.004]], 0.007), leather);
  }
  for (const s of [1, -1]) {
    put(g, strapOf('wCheek', [[0, -0.05, 0], [0, -D * 0.5, 0.004], [0, -D + 0.03, 0.002]], 0.0105), leather, [s * W, 0, 0]);
    rosette(g, s * W, -0.06, 0.006, 0.017);
    put(g, P.shared('more:wShank', () => P.tube(curve([[0, 0.045, 0], [0, 0, 0.004], [0.006, -0.05, 0.012], [0, -0.11, 0.002]], 12), 0.0052, false, 7)), silverMat(), [s * W, -D, 0.004]);
    rosette(g, s * W, -D, 0.012, 0.015);
    put(g, P.shared('more:wRing', () => new THREE.TorusGeometry(0.011, 0.003, 6, 14)), P.steelMat(), [s * W, -D - 0.12, 0.006]);
    // Rêne séparée : elle remonte sur le crochet et retombe, son bout libre plus bas que le mors.
    put(g, strapOf(`wRein${s}`, [[s * W, -D - 0.13, 0.01], [s * (W + 0.05), -D * 0.5, 0.05], [s * 0.025, 0.012, 0.035], [-s * 0.03, -0.12, 0.055], [-s * 0.02, -D * 1.5, 0.05]], 0.0075), leather);
  }
  put(g, P.shared('more:wMouth', () => P.tube(curve([[-W + 0.01, 0, 0.004], [0, 0.012, 0.024], [W - 0.01, 0, 0.004]], 10), 0.005, false, 6)), P.steelMat(), [0, -D, 0]);
  put(g, strapOf('wCurb', [[-W, -D + 0.03, 0], [0, -D + 0.012, -0.035], [W, -D + 0.03, 0]], 0.006), leather);
  return g;
}

/** Filet à cristaux : le filet du catalogue et son frontal en V qui brille. */
function shineBridle(color) {
  const g = bridleModel('bridle', color);
  const line = curve([[-0.065, -0.05, 0.006], [-0.03, -0.062, 0.036], [0, -0.092, 0.047], [0.03, -0.062, 0.036], [0.065, -0.05, 0.006]], 18);
  put(g, strapOf('shineBrow', [[-0.065, -0.05, 0.006], [-0.03, -0.062, 0.036], [0, -0.092, 0.047], [0.03, -0.062, 0.036], [0.065, -0.05, 0.006]], 0.0095), P.leatherMat(color));
  line.slice(1, -1).forEach(([x, y, z], i, all) => put(g, gemGeometry(), gemMat(i % 2 ? 0xffffff : 0xbfe3ff), [x, y, z + 0.007], null, i === (all.length - 1) / 2 ? 1.7 : 1));
  return g;
}

/** Licols : le modèle en toile, une doublure de mouton ou des cristaux. */
function fancyHalter(id, color) {
  const g = halterModel('halter', color);
  if (id === 'halterPlush') {
    put(g, P.shared('plushNose', () => new THREE.TorusGeometry(0.079, 0.0155, isLite() ? 5 : 8, isLite() ? 14 : 26, Math.PI)), P.fleeceMat(FLEECE), [0, -0.3, 0.036], [Math.PI / 2 - 0.25, 0, 0]);
    put(g, strapOf('plushCrown', [[-0.06, -0.012, 0], [-0.045, 0.014, 0], [0, 0.03, 0], [0.045, 0.014, 0], [0.06, -0.012, 0]], 0.02, 0.009), P.fleeceMat(FLEECE));
    return g;
  }
  for (let i = 0; i < 11; i++) {
    const a = 0.25 + (i / 10) * (Math.PI - 0.5);
    put(g, gemGeometry(), gemMat(), [Math.cos(a) * 0.088, -0.3 - Math.sin(a) * 0.016, 0.035 + Math.sin(a) * 0.064], [0, Math.PI / 2 - a, 0]);
  }
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) put(g, gemGeometry(), gemMat(), [s * 0.07, -0.1 - i * 0.034, 0.009]);
  return g;
}

/** Collier de poitrail pendu : ses deux bras sur le crochet, sa pièce du milieu en bas, la sangle qui pend. */
function hungBreastplate(id, color) {
  const g = new THREE.Group();
  const leather = P.leatherMat(color);
  const wide = { breastWestern: 0.021, breastHunt: 0.0115, breastFleece: 0.013 }[id];
  for (const s of [1, -1]) put(g, strapOf(`bust:${id}:${s}`, [[s * 0.006, 0.02, 0.004], [s * 0.075, -0.06, 0.012], [s * 0.095, -0.24, 0.016], [s * 0.045, -0.4, 0.02], [0, -0.45, 0.022]], wide), leather);
  put(g, strapOf(`bustDrop:${id}`, [[0, -0.45, 0.018], [0.004, -0.56, 0.014], [-0.004, -0.68, 0.012]], 0.0125), leather);
  if (id === 'breastFleece') {
    for (const s of [1, -1]) put(g, strapOf(`bustSoft:${s}`, [[s * 0.082, -0.09, 0.004], [s * 0.095, -0.24, 0.006], [s * 0.045, -0.4, 0.01], [0, -0.45, 0.012]], 0.03, 0.011), P.fleeceMat(FLEECE));
    return g;
  }
  if (id === 'breastHunt') {
    put(g, strapOf('bustPad', [[-0.05, -0.395, 0.012], [0, -0.445, 0.014], [0.05, -0.395, 0.012]], 0.025, 0.008), P.fleeceMat(FLEECE));
    put(g, P.shared('more:huntRing', () => new THREE.TorusGeometry(0.02, 0.004, 6, 18)), P.brassMat(), [0, -0.45, 0.034]);
    return g;
  }
  put(g, P.shared('bustDisc', () => new THREE.CylinderGeometry(0.041, 0.044, 0.008, 22)), leather, [0, -0.45, 0.03], [Math.PI / 2, 0, 0]);
  rosette(g, 0, -0.45, 0.036, 0.03);
  for (const s of [1, -1]) for (const [x, y] of [[0.0875, -0.12], [0.0915, -0.29]]) rosette(g, s * x, y, 0.021, 0.013);
  return g;
}

/** Une paire de pièces de jambes posées côte à côte (make rend la pièce, h sa hauteur). */
function pair(make, h, gap) {
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    const m = make();
    m.position.set(s * gap, h / 2 + 0.004, s * 0.012);
    m.rotation.y = s * 0.35;
    g.add(m);
  }
  return g;
}

/** Bandes de polo roulées : deux debout, une couchée devant. */
function rolledWraps(color) {
  const g = new THREE.Group();
  const cloth = P.fleeceMat(COLORS[color]);
  const roll = P.shared('poloRoll', () => {
    const pts = [[0, 0.055], [0.036, 0.055], [0.046, 0.049], [0.0475, 0], [0.046, -0.049], [0.036, -0.055], [0, -0.055]].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts.reverse(), isLite() ? 14 : 26);
  });
  const spiral = P.shared('poloSpiral', () => P.tube(Array.from({ length: 60 }, (_, i) => {
    const a = i * 0.42;
    const r = 0.006 + 0.034 * (i / 59);
    return [Math.cos(a) * r, 0, Math.sin(a) * r];
  }), 0.0011, false, 4));
  const dark = P.clothMat(new THREE.Color(COLORS[color]).multiplyScalar(0.62).getHex());
  for (const [x, y, z, rot] of [[-0.052, 0.055, -0.02, null], [0.052, 0.055, -0.02, null], [0.004, 0.048, 0.075, [0, 0.5, Math.PI / 2]]]) {
    const one = new THREE.Group();
    put(one, roll, cloth);
    put(one, spiral, dark, [0, 0.0555, 0]);
    put(one, P.shared('poloTape', () => new THREE.CylinderGeometry(0.0482, 0.0482, 0.034, 10, 1, true, 0.2, 1.3)), P.nylonMat(0xf4f1ea));
    one.position.set(x, y, z);
    if (rot) one.rotation.set(...rot);
    g.add(one);
  }
  return g;
}

/** Le devant du bonnet : du haut des oreilles à la pointe du front, bombé, en rangées de mailles. */
function earNetFront() {
  const [rows, cols] = [10, 12];
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows; // (0 en haut, 1 à la pointe)
    const half = 0.093 * (1 - t) ** 0.72 + 0.001;
    for (let i = 0; i <= cols; i++) {
      const x = half * ((i / cols) * 2 - 1);
      pos.push(x, 0.186 * (1 - t), 0.022 - (x / 0.093) ** 2 * 0.052);
      uv.push(x * 6, t * 1.3);
      if (j && i) {
        const q = j * (cols + 1) + i;
        idx.push(q - cols - 2, q - 1, q - cols - 1, q - cols - 1, q - 1, q);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Bonnet posé sur une forme : deux oreilles pointues, le front en pointe, un galon tout autour. */
function earNetModel(color) {
  const g = new THREE.Group();
  const knit = P.quiltMat(color);
  const trim = P.clothMat(color === 'white' || color === 'cream' ? 0xb58b3a : 0xf3ead8);
  const front = P.shared('earNetFront', earNetFront);
  const lean = [-0.22, 0, 0];
  const holder = new THREE.Group();
  holder.rotation.set(...lean);
  holder.position.set(0, 0.014, 0.02);
  g.add(holder);
  put(holder, front, knit);
  put(holder, P.shared('earNetTrim', () => P.tube(Array.from({ length: 21 }, (_, i) => {
    const u = i / 10 - 1;
    const x = 0.094 * Math.abs(u) ** 0.72 * Math.sign(u);
    return [x, 0.186 * Math.abs(u), 0.023 - (x / 0.093) ** 2 * 0.052];
  }), 0.0045, false, 6)), trim);
  for (const s of [1, -1]) {
    const ear = put(holder, P.shared('earNetEar', () => new THREE.LatheGeometry([[0.001, 0.125], [0.012, 0.108], [0.024, 0.07], [0.029, 0.03], [0.026, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), isLite() ? 10 : 18)), knit, [s * 0.05, 0.168, -0.006], [0.12, 0, -s * 0.16]);
    ear.scale.set(1, 1, 0.72);
  }
  // Un pompon au bout de la pointe.
  put(holder, P.shared('earNetTassel', () => new THREE.SphereGeometry(0.011, 10, 8)), trim, [0, -0.004, 0.026]);
  return g;
}

/** Sangle en mouton pliée sur son crochet : les boucles en bas. */
function hungGirth(color) {
  const g = new THREE.Group();
  const leather = P.leatherMat(color);
  for (const s of [1, -1]) {
    put(g, strapOf(`girthSoft:${s}`, [[0, 0.02, 0.004], [s * 0.034, -0.02, 0.008], [s * 0.044, -0.22, 0.012], [s * 0.044, -0.42, 0.012]], 0.038, 0.012), P.fleeceMat(FLEECE));
    put(g, strapOf(`girthTop:${s}`, [[s * 0.044, -0.4, 0.016], [s * 0.044, -0.47, 0.014], [s * 0.044, -0.53, 0.012]], 0.027), leather);
    for (const dx of [-0.013, 0.013]) put(g, P.shared('more:girthBuckle', () => new THREE.TorusGeometry(0.011, 0.0026, 5, 4).rotateZ(Math.PI / 4)), P.steelMat(), [s * 0.044 + dx, -0.53, 0.017]);
  }
  return g;
}

/** Étriers de couleur pendus à leurs étrivières. */
function hungStirrups(color) {
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    put(g, strapOf(`stirrupStrap:${s}`, [[0, 0.018, 0.004], [s * 0.03, -0.03, 0.008], [s * 0.066, -0.2, 0.012], [s * 0.07, -0.32, 0.012]], 0.0115), P.leatherMat('brown'));
    const iron = colorStirrup(1.15, COLORS[color]);
    iron.position.set(s * 0.07, -0.405, 0.012);
    iron.rotation.y = Math.PI / 2 + s * 0.28;
    g.add(iron);
  }
  return g;
}

/** Couverture polaire pliée… posée sur sa barre : le drapé du catalogue, en polaire, un galon doré. */
export const fleeceDrape = (color) => fleeceCloth(COLORS[color]);

const MODELS = {
  padWestern: wovenPad,
  padShaped: (c) => trimmedPad(c, false),
  padGlitter: (c) => trimmedPad(c, true),
  bridleWestern: (c) => westernBridle(c, false),
  bridleOneEar: (c) => westernBridle(c, true),
  bridleShine: shineBridle,
  halterPlush: (c) => fancyHalter('halterPlush', c),
  halterGlitter: (c) => fancyHalter('halterGlitter', c),
  breastWestern: (c) => hungBreastplate('breastWestern', c),
  breastHunt: (c) => hungBreastplate('breastHunt', c),
  breastFleece: (c) => hungBreastplate('breastFleece', c),
  bootsWestern: (c) => pair(() => westernBoot(c, 0.042, 0.2), 0.2, 0.066),
  bellsWestern: (c) => pair(() => westernBell(c, 0.042, 0.075), 0.075, 0.084),
  poloWraps: rolledWraps,
  earNet: earNetModel,
  girthSheep: hungGirth,
  stirrupsColor: hungStirrups,
  harness: harnessModel,
};

/** Le modèle posé de cet objet, ou null s'il est fait par tackModels.js. */
export const moreTack = (id, color) => MODELS[id]?.(color) ?? null;
/** Ce qui pend à un crochet, parmi ces objets. */
export const HUNG = new Set(['breastplate', 'girth', 'stirrups']);
