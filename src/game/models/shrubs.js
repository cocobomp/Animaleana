// Les arbustes et les grandes plantes, du même atlas que les arbres : buissons à plusieurs tiges (feuillus, houx, ajonc,
// laurier-rose…), nus l'hiver ; coussins de bruyère ; agaves ; herbes de la pampa ; touffes d'herbe haute au pied des
// clôtures et des arbres. Mesures en mètres à l'échelle 1.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { TreeCards } from './treeCards.js';

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp } = THREE.MathUtils;

// Buisson : grappes de feuilles et leur taille, rameaux nus, tiges en volume, par détail.
const BUSH = {
  near: { clumps: 34, size: 0.74, twigs: 15, stems: 5 },
  mid: { clumps: 11, size: 1.2, twigs: 7, stems: 0 },
};
const LOBES = 4;
const TWIG_SIZE = 1.35;
const HEATHER = { near: { sprigs: 14, size: 0.5 }, mid: { sprigs: 5, size: 0.8 } };
const AGAVE = { near: 19, mid: 9 };
const PAMPAS = { near: { blades: 12, plumes: 9 }, mid: { blades: 5, plumes: 5 } };
// Touffe d'herbe haute, serrée ; fleurs des champs, éparses : cartes, leur taille et leur écart (m).
const GRASS = { near: 5, mid: 2, size: 0.72, spread: 0.35 };
const FLOWERS = { near: 7, mid: 4, size: 0.5, spread: 1.15 };

const cache = new Map();
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

/** Un vecteur au hasard, de composantes entre -0,5 et 0,5. */
const wobble = (rng, y = 1) => v3(rng() - 0.5, (rng() - 0.5) * y, rng() - 0.5);

/** Tiges qui partent du pied et s'ouvrent dans la masse du buisson. */
function addStems(cards, rng, count) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + rng();
    const top = v3(Math.cos(a) * (0.35 + rng() * 0.3), 0.75 + rng() * 0.35, Math.sin(a) * (0.35 + rng() * 0.3));
    const bend = v3(top.x * 0.35, top.y * 0.55, top.z * 0.35);
    cards.tube('bark', [v3(Math.cos(a) * 0.08, -0.08, Math.sin(a) * 0.08), bend, top], [0.032, 0.024, 0.01], 3, { shade: 0.5, snow: 0.2 });
  }
}

/** Un buisson en feuilles : des masses rondes de tailles différentes, plus sombres au cœur et au pied. */
function addClumps(cards, rng, { leaves, clumps, size }) {
  const lobes = Array.from({ length: LOBES }, (_, i) => {
    const a = i * 2.1 + rng() * 1.2;
    const out = i ? 0.34 + rng() * 0.2 : 0.05;
    return { at: v3(Math.cos(a) * out, i ? 0.42 + rng() * 0.3 : 0.86, Math.sin(a) * out), r: 0.38 + rng() * 0.2 };
  });
  for (let i = 0; i < clumps; i++) {
    const lobe = lobes[i % LOBES];
    const dir = wobble(rng).add(v3(0, 0.18, 0)).normalize();
    const p = lobe.at.clone().addScaledVector(dir, lobe.r * (0.62 + rng() * 0.36));
    const s = size * (0.75 + rng() * 0.5);
    p.y = Math.max(p.y, s * 0.36);
    const face = dir.clone().add(wobble(rng).multiplyScalar(1.5)).normalize();
    const u = wobble(rng).cross(face).normalize();
    const v = v3().crossVectors(face, u);
    const tilt = wobble(rng).multiplyScalar(0.8);
    cards.card(leaves, p, u.multiplyScalar(s), v.multiplyScalar(s), {
      normalOf: (q) => q.clone().sub(v3(0, 0.25, 0)).normalize().addScaledVector(UP, 0.35).add(tilt).normalize(),
      look: (q) => {
        const lit = clamp(0.3 + 0.52 * q.y + 0.22 * Math.hypot(q.x, q.z), 0.28, 1.08);
        return [lit, clamp(lit * 1.9 - 0.7, 0, 1.3), 1];
      },
    });
  }
}

/** Un buisson nu : un éventail de rameaux depuis le pied. */
function addTwigs(cards, rng, count) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + rng() * 0.8;
    const out = v3(Math.cos(a), 0, Math.sin(a));
    const v = out.clone().multiplyScalar(0.25 + rng() * 0.75).add(UP).normalize();
    const u = wobble(rng, 0.4).cross(v).normalize();
    const s = TWIG_SIZE * (0.65 + rng() * 0.45);
    const lit = 0.75 + rng() * 0.45;
    cards.card('twigs', v.clone().multiplyScalar(s * 0.47).addScaledVector(out, 0.1), u.multiplyScalar(s * 0.95), v.clone().multiplyScalar(s), {
      normalOf: () => out.clone().addScaledVector(UP, 0.9).normalize(), look: (p) => [lit, clamp(p.y * 0.8, 0, 0.9), 0],
    });
  }
}

/** Un buisson de 1,5 m environ ; leaves : case de feuilles de l'atlas (null : nu). */
export function bushGeometry(shape, detail, leaves) {
  return cached(`bush-${shape}-${detail}-${leaves}`, () => {
    const d = BUSH[detail];
    const rng = mulberry32(401 + shape * 37);
    const cards = new TreeCards();
    if (d.stems) addStems(cards, mulberry32(77 + shape), d.stems);
    if (leaves) addClumps(cards, rng, { leaves, clumps: d.clumps, size: d.size });
    else addTwigs(cards, rng, d.twigs);
    return cards.build();
  });
}

/** Un coussin bas de brins dressés (case heather) : bruyère, romarin, mousse d'Islande selon sa teinte. */
export function heatherGeometry(shape, detail) {
  return cached(`heather-${shape}-${detail}`, () => {
    const { sprigs, size } = HEATHER[detail];
    const rng = mulberry32(211 + shape * 13);
    const cards = new TreeCards();
    for (let i = 0; i < sprigs; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / sprigs) * 0.62;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const v = UP.clone().addScaledVector(out, r * 1.1).add(wobble(rng, 0).multiplyScalar(0.4)).normalize();
      const s = size * (0.8 + rng() * 0.45) * (1.1 - r * 0.5);
      const u = wobble(rng, 0.3).cross(v).normalize();
      const lit = 0.8 + rng() * 0.3;
      cards.card('heather', out.clone().multiplyScalar(r).addScaledVector(v, s * 0.4), u.multiplyScalar(s * 1.15), v.multiplyScalar(s), {
        normalOf: () => out.clone().multiplyScalar(0.5).add(UP).normalize(), look: (p) => [p.y < 0.12 ? lit * 0.45 : lit, clamp(p.y * 1.6, 0, 0.8), 1],
      });
    }
    return cards.build();
  });
}

/** Un agave : une rosette de feuilles épaisses et pointues, dressées au cœur, étalées au bord. */
export function agaveGeometry(shape, detail) {
  return cached(`agave-${shape}-${detail}`, () => {
    const count = AGAVE[detail];
    const rng = mulberry32(307 + shape * 17);
    const cards = new TreeCards();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1); // (0 : le cœur, 1 : le bord)
      const a = i * 2.4;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const side = v3(-out.z, 0, out.x);
      const rise = 1.35 - t * 1.25;
      const long = (0.62 + rng() * 0.16) * (1 + 0.25 * t);
      const at = (k) => out.clone().multiplyScalar(0.06 + long * k * (0.35 + 0.65 * t)).add(v3(0, 0.05 + long * k * rise - 0.22 * t * k * k, 0));
      const normal = UP.clone().addScaledVector(out, -rise * 0.6).normalize();
      const wide = [0.055, 0.082, 0.004];
      cards.strip('paleBark', [0, 0.42, 1].map((k, j) => ({
        at: at(k), side: side.clone().multiplyScalar(wide[j] * (detail === 'mid' ? 1.5 : 1)), t: k, normal, look: [[0.35 + 0.4 * k, 0.5 * k, 0.8], [0.5 + 0.55 * k, 0.5 * k, 0.8]],
      })));
    }
    return cards.build();
  });
}

/** Une touffe d'herbe de la pampa : de longs brins qui retombent, des plumeaux clairs au-dessus. */
export function pampasGeometry(shape, detail) {
  return cached(`pampas-${shape}-${detail}`, () => {
    const { blades, plumes } = PAMPAS[detail];
    const rng = mulberry32(509 + shape * 23);
    const cards = new TreeCards();
    for (let i = 0; i < blades; i++) {
      const a = i * 2.4;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const v = UP.clone().addScaledVector(out, 0.35 + rng() * 0.6).normalize();
      const s = 1.15 * (0.8 + rng() * 0.4);
      cards.card('grass', out.clone().multiplyScalar(0.16).addScaledVector(v, s * 0.46), v3(-out.z, 0, out.x).multiplyScalar(s * 1.1), v.multiplyScalar(s), {
        normalOf: () => out.clone().add(UP).normalize(), look: (p) => [p.y < 0.2 ? 0.45 : 0.95, clamp(p.y * 0.5, 0, 0.6), 0.7],
      });
    }
    for (let i = 0; i < plumes; i++) {
      const a = i * 2.4 + 1;
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const top = v3(out.x * (0.2 + rng() * 0.45), 1.55 + rng() * 0.7, out.z * (0.2 + rng() * 0.45));
      const side = v3(-out.z, 0, out.x);
      cards.strip('cane', [0, 1].map((k) => ({ at: top.clone().multiplyScalar(k), side: side.clone().multiplyScalar(0.012), t: k, normal: out, look: [0.8, 0, 0] })));
      cards.card('plume', top.clone().addScaledVector(UP, 0.22), side.clone().multiplyScalar(0.52), UP.clone().multiplyScalar(0.85), {
        normalOf: () => out.clone().addScaledVector(UP, 0.7).normalize(), look: () => [1.02, 0.6, 0],
      });
    }
    return cards.build();
  });
}

/** Une touffe d'herbe haute ou de fleurs des champs (0,7 m) ; cell : la case de l'atlas. */
export function tuftGeometry(shape, detail, cell) {
  return cached(`tuft-${shape}-${detail}-${cell}`, () => {
    const { [detail]: count, size, spread } = cell === 'grass' ? GRASS : FLOWERS;
    const rng = mulberry32(601 + shape * 29);
    const cards = new TreeCards();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI + rng() * 0.5;
      const u = v3(Math.cos(a), 0, Math.sin(a));
      const s = size * (0.8 + rng() * 0.45);
      const at = wobble(rng, 0).multiplyScalar(spread).add(v3(0, s * 0.45, 0));
      cards.card(cell, at, u.multiplyScalar(s * 1.15), UP.clone().multiplyScalar(s), {
        normalOf: () => UP.clone().add(wobble(rng, 0).multiplyScalar(0.6)).normalize(), look: (p) => [p.y < 0.15 ? 0.5 : 1, clamp(p.y, 0, 0.6), 1],
      });
    }
    return cards.build();
  });
}
