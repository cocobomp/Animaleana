// Tache d'ombre posée sous une bête ou un personnage : au-dessus du sable de la carrière (à 4 mm du terrain et décalé vers
// l'œil, SAND_OFFSET dans buildings.js), qui passait devant elle et la coupait net sur une ligne. À peine plus décalée que
// lui : chaque point de décalage repeint une rangée de pixels au bas des pattes (à −5, des pattes grises à 5 m).

/** Hauteur de la tache au-dessus du sol (m). */
export const CONTACT_LIFT = 0.006;
export const CONTACT_OFFSET = { polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -4 };
