// Où chercher les marques d'un animal : une question fermée par endroit. Chaque réponse possible dit les parties du corps
// marquées (MARK_ZONES, src/sim/ownMarks.js) et la taille de la marque ; « ear.left » : l'oreille à gauche de l'image.

const NOTHING = ['none, or not visible', {}];
/** Une truffe a souvent ces couleurs : elle ne fait pas un museau noir. */
const NOSE_COLOURS = new Set(['black', 'dark brown', 'brown', 'dark grey', 'grey']);
const askFace = (c) => (NOSE_COLOURS.has(c) ? `Which part of its face has ${c} fur? Its nose does not count.` : `Which part of its face is ${c}?`);

const pair = (zone, size) => ({
  left: ['only the one on the left of the picture', { [`${zone}.left`]: size }],
  right: ['only the one on the right of the picture', { [`${zone}.right`]: size }],
  both: ['both', { [`${zone}.left`]: size, [`${zone}.right`]: size }],
  none: ['none', {}],
});

/** Une patte entière compte aussi pour son pied : les deux réponses s'ajoutent. */
const limbs = (leg, paw) => ({
  legs: ['the whole legs', { [leg]: 'm', [paw]: 'm' }],
  feet: ['only the feet', { [paw]: 'm' }],
  one: ['one foot but not the other', { [`${paw}.one`]: 'm' }],
  none: NOTHING,
});

/** Pour chaque couleur de marque. { ask(couleur), options : { réponse : [ses mots, { partie : taille }] } } */
export const TOPICS = {
  ears: { ask: (c) => `Which ears are ${c}?`, options: pair('ear', 'l') },
  eyes: { ask: (c) => `Which eyes are inside a ${c} patch?`, options: pair('eye', 'm') },
  face: {
    ask: askFace,
    options: {
      head: ['the whole head', { head: 'm' }],
      blaze: ['a stripe between the eyes', { blaze: 'm' }],
      muzzle: ['the muzzle', { muzzle: 'm' }],
      both: ['a stripe and the muzzle', { blaze: 'm', muzzle: 'm' }],
      forehead: ['the forehead', { forehead: 'm' }],
      sides: ['one side or both sides', {}],
      none: NOTHING,
    },
  },
  front: { ask: (c) => `What is ${c} on its front legs?`, options: limbs('foreleg', 'forepaw') },
  hind: { ask: (c) => `What is ${c} on its back legs?`, options: limbs('hindleg', 'hindpaw') },
  tail: {
    ask: (c) => `Is its tail ${c}?`,
    options: { most: ['most of it', { tail: 'm', tailTip: 'm' }], tip: ['only the tip', { tailTip: 'm' }], ring: ['a ring, not the tip', {}], none: NOTHING },
  },
  throat: {
    ask: (c) => `Is its neck, chest or shoulder ${c}?`,
    options: {
      neck: ['only the neck', { neck: 'm' }],
      chest: ['only the chest', { chest: 'm' }],
      spot: ['a small spot on the chest', { chest: 's' }],
      both: ['neck and chest', { neck: 'l', chest: 'l' }],
      shoulder: ['only the shoulder', { shoulder: 'm' }],
      none: NOTHING,
    },
  },
  top: {
    ask: (c) => `Is its back or its rump ${c}?`,
    options: {
      back: ['only the back', { back: 'm' }],
      spot: ['a small spot on the back', { back: 's' }],
      rump: ['only the rump', { rump: 'm' }],
      both: ['back and rump', { back: 'l', rump: 'm' }],
      none: NOTHING,
    },
  },
  flank: {
    ask: (c) => `Is there a ${c} area on its flank?`,
    options: { large: ['a large one', { side: 'l' }], small: ['a small spot', { side: 's' }], none: NOTHING },
  },
};

/** Un animal d'une seule couleur a parfois une petite tache : deux questions suffisent. « feet » : trop vague, on se tait. */
export const SPOTS = {
  ears: { ask: (c) => `Which ears have a ${c} spot?`, options: pair('ear', 's') },
  spot: {
    ask: (c) => `Does it have a ${c} spot in its fur?`,
    options: {
      head: ['on the top of its head', { forehead: 's' }],
      ear: ['on an ear', {}],
      chest: ['on its chest', { chest: 's' }],
      body: ['on its body', { side: 's' }],
      tail: ['on its tail', { tailTip: 'm' }],
      feet: ['on its feet', {}],
      none: ['no, it is all one colour', {}],
    },
  },
};

/** Les couleurs possibles de cette petite tache sur un animal clair : { couleur du jeu : ses mots }. */
export const SPOT_COLOURS = { black: 'black', brown: 'brown', red: 'orange', grey: 'grey' };
