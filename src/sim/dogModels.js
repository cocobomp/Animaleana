// Les deux modèles 3D des chiens (src/game/models/dogReal.js) : le jack russell pour les petits, le shiba pour les
// autres, et ce que chacun a de naissance quand la fiche d'une race n'en dit rien (dogLook.js).

/** En dessous de cette taille de race (look.scale : 1 = labrador), le chien prend le modèle du jack russell. */
export const SMALL_DOG = 0.65;

export const dogModelFor = (scale = 1) => (scale <= SMALL_DOG + 1e-6 ? 'jack' : 'shiba');

export const NATIVE = {
  shiba: { ears: 'pointed', tail: 'curl' },
  jack: { ears: 'button', tail: 'carrot' },
};
