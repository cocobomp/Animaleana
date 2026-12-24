// Décalage de profondeur des taches d'ombre posées sous une bête ou un personnage : le sable de la carrière est lui-même
// décalé vers l'œil (SAND_OFFSET, buildings.js) et passait devant elles, l'ombre s'arrêtait net sur une ligne.

export const CONTACT_OFFSET = { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -40 };
