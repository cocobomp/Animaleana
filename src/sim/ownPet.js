/**
 * Peut-on corriger ses taches et sa couleur ? Son vrai animal, ou un animal déjà repeint ; jamais celui d'un client, ni un
 * animal de passage.
 */
export const canFixCoat = (animal) => !animal.client && !animal.guest && (!!animal.isRealPet || !!animal.look?.isOwnCoat);
