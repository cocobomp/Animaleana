// 📷 L'animal que l'enfant est en train de faire (« Mon vrai animal », src/ui/petMaker.js) : sa race, sa robe, ses taches, et
// tout ce qu'il a demandé. Changer de race ne perd rien, et chaque demande s'annule. Règles pures, sans 3D : chaque
// fonction renvoie un nouvel état.

import { stageAgeDays } from './adoption.js';
import { NEEDS, createAnimal } from './animal.js';
import { applyOrders } from './petOrders.js';
import { MARK_ZONES, addMark, cleanMarks, otherSide, removeMark, withoutMarks } from './ownMarks.js';
import { photoLook } from './photoPet.js';

const SEEDS = 1e6;
const MAX_PAST = 30;
const FULL = 100;

const newSeed = (rng) => Math.floor(rng() * SEEDS);

/** Les yeux vus sur la photo ({ left, right }), en ordres. */
const eyeOrders = (eyes) => ['left', 'right'].filter((side) => eyes?.[side]).map((side) => ({ do: 'eyes', side, color: eyes[side] }));

/** L'apparence : la robe, ce qu'il a changé au poil ou aux yeux, et ses taches par-dessus. */
function dressed(draft) {
  const { look } = applyOrders(draft.bare, draft.bodyOrders, { species: draft.species });
  return { ...draft, look: { ...look, marks: draft.marks, ...(draft.marks.length ? { isOwnCoat: true } : {}) } };
}

/** Une autre race, une autre robe : l'animal est refait, ses taches et ses yeux restent. */
function remade(draft, rng) {
  const bare = photoLook({ ...draft, fur: draft.isPhotoCoat ? draft.fur : null }, rng);
  return dressed({ ...draft, bare });
}

const remember = (draft) => [...draft.past, { bodyOrders: draft.bodyOrders, marks: draft.marks }].slice(-MAX_PAST);

/**
 * pet : ce que la photo a montré (readFinding, src/sim/photoPet.js) ; sans photo, { species, mix, isBreedKnown: false }.
 */
export function newDraft(pet, rng = Math.random) {
  return remade({
    sex: 'm', stage: 'adult', colorIndex: 0, fur: null, ...pet,
    photoColor: pet.colorIndex ?? 0, isPhotoCoat: !!pet.fur, hasSpots: !!pet.marks?.length, seed: newSeed(rng),
    marks: cleanMarks(pet.marks), bodyOrders: eyeOrders(pet.eyes), past: [],
  }, rng);
}

/** Le même, repris d'un animal de la ferme : on corrige ses taches et sa couleur, pas sa race. */
export function draftOf({ species, look, sex, stage }) {
  return dressed({ species, sex, stage, bare: withoutMarks(look), marks: cleanMarks(look.marks), bodyOrders: [], past: [], isFix: true });
}

/** mix : une race, ou deux pour un croisé. */
export const withBreed = (draft, mix, rng = Math.random) => remade({ ...draft, mix, colorIndex: 0, isBreedKnown: true }, rng);

/** Une robe du catalogue ({ colorIndex }) ou celle de la photo ({ isPhotoCoat: true }) : elle remplace la couleur qu'il avait demandée. */
export function withCoat(draft, { colorIndex = draft.photoColor, isPhotoCoat = false }, rng = Math.random) {
  const bodyOrders = draft.bodyOrders.filter((order) => order.do === 'eyes');
  return remade({ ...draft, colorIndex, isPhotoCoat, bodyOrders }, rng);
}

/** Un croisé, une autre allure. */
export const withNewDice = (draft, rng = Math.random) => remade({ ...draft, seed: newSeed(rng) }, rng);

/**
 * Suit des ordres (src/sim/petOrders.js : ses mots, son doigt, ses boutons). seenSide : le côté qu'on voit. Renvoie
 * { draft, done, missed } ; draft est le même objet si rien n'a changé.
 */
export function ordered(draft, orders, seenSide = 'left') {
  const { look, done, missed } = applyOrders(draft.look, orders, { species: draft.species, seenSide });
  if (!done.length) return { draft, done, missed };
  const bodyOrders = [...draft.bodyOrders, ...done.filter((order) => order.isBody)];
  return { draft: dressed({ ...draft, bodyOrders, marks: look.marks ?? [], past: remember(draft) }), done, missed };
}

const withMarkList = (draft, marks) => dressed({ ...draft, marks, past: remember(draft) });

export const canMirror = ({ zone, at }) => !!MARK_ZONES[zone].isPair || !!at?.[0];

/** La même tache de l'autre côté. (Posée du doigt au milieu du corps : elle passe de l'autre côté de l'échine.) */
function mirrored(mark) {
  if (MARK_ZONES[mark.zone].isPair) return { ...mark, side: otherSide(mark.side) };
  const [x, y, z] = mark.at;
  return { ...mark, at: [-x, y, z] };
}

/** Change une tache (sa taille, son côté…) ; elle passe par-dessus les autres. */
export function withMark(draft, index, change) {
  const mark = draft.marks[index];
  const others = draft.marks.filter((m) => m !== mark);
  return withMarkList(draft, addMark(others, { ...mark, ...change }, { isOver: true }));
}

export const withMarkMirrored = (draft, index) => withMark(draft, index, mirrored(draft.marks[index]));
/** side : elle ne s'enlève que de ce côté, si elle est sur les deux. */
export const withoutMark = (draft, index, side = 'both') => withMarkList(draft, removeMark(draft.marks, index, side));

export const canUndo = (draft) => draft.past.length > 0;

/** Annule sa dernière demande. */
export function undone(draft) {
  if (!canUndo(draft)) return draft;
  return dressed({ ...draft, ...draft.past.at(-1), past: draft.past.slice(0, -1) });
}

/** N'y a-t-il que des taches de différence ? (elles se repeignent sur place ; le reste demande de refaire l'animal) */
export function isSameBody(a, b) {
  const body = ({ species, sex, stage, look }) => JSON.stringify([species, sex, stage, { ...withoutMarks(look), isOwnCoat: null }]);
  return body(a) === body(b);
}

/** L'apparence à garder : sans liste vide de taches. */
export const finalLook = ({ look }) => (look.marks.length ? look : withoutMarks(look));

/** L'animal à montrer pendant qu'on le fait : tout propre, bien peigné. */
export function draftAnimal({ species, look, sex, stage = 'adult' }) {
  const animal = createAnimal({ species, cross: look, sex, ageDays: stageAgeDays(species, stage) });
  animal.needs = Object.fromEntries(NEEDS.map((need) => [need, FULL]));
  return animal;
}
