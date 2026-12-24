// L'essayage de la sellerie : une photo de TON animal qui porte l'objet choisi, dans la bonne couleur. Un double neuf de
// l'animal (thumbScenes.photoDouble) pose dans le studio des vignettes ; l'animal vivant ne bouge pas. C'est un genre de
// vignette comme les autres ('tryOn') : gardée en mémoire, refaite sous un voile quand on change de couleur.

import * as THREE from 'three';

import { GEAR, WITH_SADDLE, saddleToShow, sizeFor } from '../sim/gear.js';
import { aboveGround, samplePoints } from './thumbs.js';
import { lookSig, photoDouble, thumb, thumbsFor } from './thumbScenes.js';

/**
 * D'où l'on regarde l'objet essayé, et la taille minimale du cadre (m, à l'échelle de l'animal). whole : l'animal
 * entier, tête et sabots compris (selle, tapis, couverture, guêtres : on voit l'objet sur SON cheval, de trois
 * quarts côté montoir, à hauteur d'épaule).
 */
const SIDE = [1, 0.32, 0.5];
const TRY_VIEW = {
  saddle: { dir: SIDE, whole: true, grow: 1.02 },
  surcingle: { dir: SIDE, whole: true, grow: 1.02 },
  pad: { dir: SIDE, whole: true, grow: 1.02 },
  girth: { dir: SIDE, whole: true, grow: 1.02 },
  stirrups: { dir: SIDE, whole: true, grow: 1.02 },
  chest: { dir: [0.95, 0.24, 0.85], whole: true, grow: 1.02 },
  blanket: { dir: [1, 0.3, 0.58], whole: true, grow: 1.02 },
  bridle: { dir: [1, 0.2, 0.62], grow: 1.55, min: 0.6 },
  halter: { dir: [1, 0.2, 0.62], grow: 1.55, min: 0.6 },
  neckRope: { dir: [1, 0.2, 0.9], grow: 1.5, min: 0.8 },
  head: { dir: [1, 0.22, 0.62], grow: 1.5, min: 0.6 },
  legs: { dir: [1, 0.25, 0.7], whole: true, grow: 1.02 },
  bells: { dir: [1, 0.25, 0.7], grow: 1.15, min: 0.7 },
  neck: { dir: [0.8, 0.26, 1], whole: true, grow: 1.02 },
};
/** Marge autour de l'animal entier (il remplit la photo). */
const WHOLE_PAD = 1.05;
const ANIMAL_VIEW = { dir: [1, 0.32, 0.62], whole: true, grow: 1.02 };

/** Ce qui va par-dessus et cacherait l'objet essayé, ou qui ne se porte pas avec lui. */
const TAKE_OFF = {
  saddle: ['blanket', 'surcingle'],
  surcingle: ['blanket', 'saddle'],
  pad: ['blanket'],
  girth: ['blanket', 'surcingle'],
  stirrups: ['blanket', 'surcingle'],
  chest: ['blanket'],
  blanket: ['saddle', 'surcingle', 'pad', 'girth', 'stirrups', 'chest'],
  bridle: ['head', 'halter'],
  halter: ['head', 'bridle'],
};

/** L'équipement de la photo : ce que l'animal porte déjà, avec l'objet essayé à la place du sien. */
export function tryGear(a, id, color) {
  const { slot } = GEAR[id];
  const gear = { ...(a.gear ?? {}), [slot]: { item: id, color, size: sizeFor(id, a) } };
  for (const other of TAKE_OFF[slot] ?? []) delete gear[other];
  // (un collier, une sangle ou des étriers se voient sur une selle : la sienne, sinon une selle de présentation)
  if (WITH_SADDLE.includes(slot) && !gear.saddle) gear.saddle = { ...saddleToShow(id), size: sizeFor('saddle', a) };
  return gear;
}

/** Boîte de cadrage : tout l'animal, ou l'objet seul un peu agrandi (jamais sous le sol). */
export function frame(meshes, view, k) {
  const box = new THREE.Box3();
  for (const m of meshes) {
    m.traverse((o) => {
      if (o.isMesh && !o.isSprite && o.material?.depthWrite !== false) box.expandByObject(o);
    });
  }
  const c = box.getCenter(new THREE.Vector3());
  const s = box.getSize(new THREE.Vector3()).multiplyScalar(view.grow ?? 1.05);
  const min = (view.min ?? 0) * k;
  s.set(Math.max(s.x, min), Math.max(s.y, min), Math.max(s.z, min));
  const b = new THREE.Box3().setFromCenterAndSize(c, s);
  const up = aboveGround(b.min.toArray(), b.max.toArray(), 0);
  return new THREE.Box3(new THREE.Vector3(...up.min), new THREE.Vector3(...up.max));
}

/** Fabrique de la vignette : { who, id, color } → l'animal vivant qui correspond, en double, équipé. */
function buildTryOn(game, spec) {
  const e = game.entities.get(spec.who);
  if (!e || !GEAR[spec.id]) return null;
  const { slot } = GEAR[spec.id];
  const view = TRY_VIEW[slot] ?? ANIMAL_VIEW;
  const gear = tryGear(e.data, spec.id, spec.color);
  const d = photoDouble(e);
  let focus = null;
  if (!view.whole) {
    d.wear({ [slot]: gear[slot] });
    d.holder.updateMatrixWorld(true);
    focus = frame(d.worn(), view, e.scale ?? 1);
  }
  const all = d.wear(gear);
  d.holder.updateMatrixWorld(true);
  // (animal entier : cadré au plus près de ses sommets, pas de sa boîte — il remplit la photo)
  const points = focus ? null : samplePoints(d.holder);
  return {
    object: d.holder, box: focus ?? frame([d.model.root, ...all], view, e.scale ?? 1), points, pad: focus ? undefined : WHOLE_PAD,
    dir: view.dir, ground: 0, dispose: d.dispose,
  };
}

/** Ce qui change la photo : sa robe, sa crinière, son âge (à la journée près) et ce qu'il porte déjà. */
export function lookOf(a) {
  const worn = Object.entries(a.gear ?? {}).map(([slot, g]) => `${slot}:${g.item}:${g.color}`).sort().join(',');
  return `${lookSig(a.look)}|${Math.floor(a.ageDays ?? 0)}|${worn}`;
}

/** L'animal est-il là pour poser (et le studio marche-t-il) ? */
export const canTryOn = (g, a) => !!a && !!thumbsFor(g)?.enabled && g.entities.has(a.id);

/** La photo : l'élément à poser dans l'écran (l'emoji de l'objet en attendant). opts : { w, h, cls, hold, urgent }. */
export function tryOnThumb(g, a, { id, color, ...opts }) {
  const th = thumbsFor(g);
  if (!th.kinds.has('tryOn')) th.register('tryOn', (spec) => buildTryOn(g, spec), { horse: true });
  return thumb(g, { kind: 'tryOn', who: a.id, look: lookOf(a), id, color }, { emoji: GEAR[id].emoji, ...opts });
}
