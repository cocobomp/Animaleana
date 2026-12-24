// Gabarit des chiens réalistes (src/game/models/dogReal.js) : quel modèle 3D prend chaque race et ses proportions.
//
// Deux modèles d'artistes servent à toutes les races : le shiba inu (quander, CC-BY 4.0) pour les chiens moyens et
// grands, le jack russell (FainoDS, CC-BY 4.0) pour les petits. Chaque race est obtenue en déformant le modèle par
// ses os (longueur des membres, du dos, de l'encolure, du museau, taille de la tête, oreilles, queue, poil) ; les
// valeurs sont relatives au modèle d'origine (1 : comme lui). Rien ici ne dépend de three.js (tests en node).

import { isCross } from './crossBreed.js';
import { crossSheet } from './crossSheets.js';
import { NATIVE, SMALL_DOG, dogModelFor } from './dogModels.js';
import { getBreed } from './species.js';

export { SMALL_DOG };

/**
 * Oreilles : 'pointed' (droites), 'bat' (droites, grandes, écartées : chihuahua, bouledogue), 'semi' (droites, bout
 * replié : border collie), 'button' (repliées vers l'avant : jack russell), 'rose' (repliées vers l'arrière :
 * lévriers, carlin), 'floppy' (tombantes : labrador), 'long' (longues et tombantes : beagle, cocker, teckel).
 * Queue : 'curl' (enroulée sur le dos), 'sickle' (relevée en faucille), 'sabre' (pendante, bout relevé), 'otter'
 * (épaisse, portée bas : labrador), 'plume' (panache frangé, porté bas), 'brush' (panache frangé porté à hauteur du
 * dos, bout relevé : toller), 'whip' (fine et longue : lévriers), 'carrot' (dressée, courte : terriers), 'stub'
 * (écourtée).
 * fur : longueur du poil (m, chien de taille 1) ajoutée en épaississant la silhouette ; ruff : collerette (cou,
 * poitrail) ; feather : franges (arrière des membres, ventre, oreilles, queue) ; curly : poil frisé (caniche) ;
 * ringlets : bouclettes serrées (lagotto).
 */
// Proportions par race (absentes = 1). Petits chiens : relatives au jack russell ; les autres : au shiba.
export const DOG_BUILDS = {
  // ---- petits (jack russell)
  chihuahua: { legs: 0.92, back: 0.9, girth: 0.95, head: 1.3, snout: 0.92, neck: 0.85, ears: 'bat', earSize: 1.55, tail: 'sickle', tailLen: 0.9, forme: 'chihuahua:0.85', corps: 'levrier:0.3' },
  // (spitz : poil épais et collerette — dans le repère d'un chien de 57 cm, 5 cm de poil font les 2 cm du loulou —,
  // pattes courtes sous la fourrure, petites oreilles droites)
  spitz_nain: { legs: 0.75, back: 0.8, girth: 1.05, head: 1.05, snout: 0.72, ears: 'pointed', earSize: 0.7, tail: 'flat', fur: 0.052, ruff: 1.25, feather: 0.4, tailLen: 0.9, tailThick: 1.3, tailFur: 1.5, fluffy: 1, forme: 'chihuahua:0.2 berger:0.6' },
  // (yorkshire : coupe de compagnie — robe soyeuse mi-longue, qui tombe sur les flancs —, moustache et toupet, petite
  // queue ; la jupe d'exposition, en rubans, se lisait en lanières de papier)
  yorkshire: { legs: 0.85, back: 0.9, girth: 0.86, head: 1.05, snout: 0.75, muzzleW: 0.9, ears: 'pointed', earSize: 0.85, tail: 'carrot', tailLen: 0.6, tailThick: 0.5, tailFur: 0.1, fur: 0.03, feather: 1.2, silky: 1, beard: 0.3, topknot: 1, forme: 'berger:0.4 retriever:0.4', corps: 'sport:0.4' },
  carlin: { legs: 0.74, legW: 1.2, back: 0.74, girth: 1.45, head: 1.15, snout: 0.66, muzzleW: 0.9, eyeBig: 0.34, neck: 0.8, ears: 'drop', earLen: 0.78, earW: 0.95, tail: 'screw', tailLen: 0.85, tailThick: 1.2, wrinkle: 1, forme: 'bouledogue:1', corps: 'trapu:0.9' },
  jack_russell: { tail: 'carrot', tailLen: 0.85, corps: 'sport:0.5' },
  corgi: { legs: 0.55, legW: 1.15, back: 1.25, girth: 1.18, head: 1.08, snout: 0.95, ears: 'pointed', earSize: 1.35, tail: 'stub', fur: 0.007, forme: 'berger:0.9', corps: 'bas:0.9' },
  cavalier: { legs: 0.9, back: 0.95, girth: 1.05, head: 1.05, snout: 0.72, ears: 'long', earSize: 1.45, tail: 'plume', fur: 0.011, feather: 1, earW: 1.3, forme: 'retriever:0.8', corps: 'sport:0.6' },
  teckel: { legs: 0.5, legW: 1.12, back: 1.45, girth: 1.05, head: 1.0, snout: 1.3, ears: 'long', earSize: 1.3, tail: 'sabre', tailLen: 1.15, earW: 1.15, forme: 'courant:0.5 berger:0.4', corps: 'bas:1' },
  bouledogue: { legs: 0.68, legW: 1.35, back: 0.76, girth: 1.5, head: 1.15, snout: 0.9, neck: 0.8, ears: 'bat', earSize: 1.45, tail: 'stub', pear: 0.85, tailLen: 0.16, forme: 'bouledogue:1', corps: 'trapu:1' },
  cocker: { legs: 0.92, back: 0.92, girth: 1.08, head: 1.08, snout: 1.05, ears: 'long', earSize: 1.6, tail: 'level', fur: 0.014, feather: 1, tailLen: 0.42, earW: 1.3, forme: 'retriever:0.5 courant:0.5', corps: 'sport:0.8' },
  // ---- moyens et grands (shiba) ; fur < 0 : le double poil du shiba est raccourci (races à poil ras)
  // (forme : tête relevée sur de vrais modèles de chiens, mélangée — dogForme.js — ; snout, headW et muzzleW ne font plus que
  // l'ajuster à la race)
  // (labrador : un peu plus long que haut, poitrine plus large que la croupe, queue de loutre dans le prolongement du dos —
  // court, rond et la croupe large, il ressemblait à un cochon)
  labrador: { legs: 1.02, legW: 1.12, back: 1.12, girth: 1.08, pear: 0.5, headW: 1.02, head: 1.0, snout: 1.0, neck: 1.05, ears: 'floppy', earSize: 1.1, tail: 'otter', tailLen: 1.15, fur: -0.012, earLen: 1.0, neckSlim: 1, forme: 'retriever:0.6 courant:0.4', corps: 'sport:1' },
  // (berger : comparé au berger allemand de Rocketbox — un vrai chien de travail —, pattes et encolure plus longues)
  berger_allemand: { legs: 1.08, back: 1.12, girth: 1.0, headW: 1.0, head: 0.98, snout: 1.0, neck: 1.1, ears: 'pointed', earSize: 1.25, tail: 'sabre', tailLen: 1.15, fur: 0.004, slope: 1.5, forme: 'berger:1', corps: 'berger:1' },
  golden: { legs: 1.02, legW: 1.12, back: 1.07, girth: 1.08, head: 0.99, snout: 1.06, neck: 1.04, ears: 'floppy', earSize: 1.1, tail: 'plume', tailLen: 1.2, tailThick: 1.0, tailFur: 1.3, fur: 0.012, feather: 1, ruff: 0.4, earLen: 1.05, forme: 'retriever:0.75 courant:0.25', corps: 'sport:0.9' },
  beagle: { legs: 0.96, legW: 1.06, back: 1.0, girth: 1.08, head: 1.0, snout: 0.92, neck: 1.08, ears: 'long', earSize: 1.3, tail: 'sickle', tailLen: 0.9, tailThick: 0.55, fur: -0.012, earLen: 0.85, neckSlim: 1, forme: 'courant:0.85 retriever:0.15', corps: 'sport:0.9' },
  border_collie: { legs: 1.05, back: 1.06, girth: 0.94, head: 0.94, snout: 0.98, neck: 1.06, ears: 'semi', tail: 'sabre', tailLen: 1.1, fur: 0.01, feather: 0.8, ruff: 0.6, forme: 'berger:0.6 retriever:0.2', corps: 'berger:0.4' },
  dalmatien: { legs: 1.05, back: 1.05, girth: 0.98, head: 1.0, snout: 1.04, ears: 'floppy', tail: 'sabre', tailLen: 1.1, tailThick: 0.5, fur: -0.016, earLen: 0.9, earW: 0.9, neckSlim: 1, forme: 'courant:0.6 retriever:0.4', corps: 'sport:0.6 muscle:0.3' },
  bouvier_bernois: { legs: 1.02, legW: 1.14, back: 1.08, girth: 1.2, headW: 1.08, head: 1.06, snout: 1.0, muzzleW: 1.1, ears: 'floppy', tail: 'plume', tailLen: 1.2, fur: 0.016, feather: 1, ruff: 0.8, earLen: 0.9, earW: 1.1, tailThick: 1.0, tailFur: 1.2, forme: 'retriever:0.6 courant:0.4', corps: 'molosse:0.8' },
  saint_bernard: { legs: 0.98, legW: 1.18, back: 1.1, girth: 1.28, head: 1.2, snout: 0.82, muzzleW: 1.15, neck: 0.95, ears: 'floppy', earSize: 1.1, tail: 'plume', tailLen: 1.2, fur: 0.012, ruff: 0.5, earLen: 0.9, earW: 1.15, jowl: 0.5, tailThick: 0.9, tailFur: 1.3, headW: 1.12, forme: 'courant:1', corps: 'molosse:1' },
  epagneul_breton: { legs: 1.0, back: 0.95, girth: 1.0, head: 1.0, snout: 0.98, ears: 'floppy', earSize: 0.95, tail: 'stub', fur: 0.004, feather: 0.6, earLen: 0.8, forme: 'retriever:0.7 courant:0.3', corps: 'sport:0.8' },
  // (husky : crâne plus étroit, joues rentrées, museau plus long et bouche neutre — il avait la face ronde et le sourire
  // du shiba —, plus haut sur pattes : un chien de traîneau, pas un spitz)
  husky: { legs: 1.07, back: 1.04, girth: 0.98, head: 0.96, snout: 1.08, neck: 1.05, ears: 'pointed', earSize: 1.1, tail: 'sickle', tailThick: 1.05, fur: 0.008, ruff: 0.4, cheek: 0.3, mouth: 0.3, forme: 'berger:0.5', corps: 'berger:0.4 sport:0.3' },
  berger_islandais: { legs: 0.98, back: 0.98, girth: 1.02, head: 1.0, snout: 1.08, ears: 'pointed', tail: 'curl', fur: 0.022, ruff: 1.0, headW: 0.92, feather: 0.7, mouth: 0.6, stop: 0.3, eyeOpen: 0.35, earSize: 1.08 },
  shiba: { headW: 0.95, snout: 1.06, cheek: 0.35, mouth: 0.35 },
  // (akita : grosse tête large en triangle, petits yeux enfoncés, museau court, carré et large, bouche neutre — pas le
  // sourire de renard du shiba —, petites oreilles épaisses inclinées vers l'avant)
  akita: { legs: 1.0, legW: 1.18, back: 1.05, girth: 1.2, head: 1.14, snout: 0.92, muzzleW: 1.15, ears: 'pointed', earSize: 0.74, tail: 'curl', tailThick: 1.4, fur: 0.012, headW: 1.06, neck: 0.94, earTilt: 0.5, tailFur: 1.3, ruff: 0.7, cheek: 0.4, mouth: 1, square: 0.9, skullFlat: 0.7, stop: 0.35, eyeOpen: -0.7, corps: 'muscle:0.4 molosse:0.3' },
  galgo: { legs: 1.28, legW: 0.82, back: 1.08, girth: 0.78, headW: 0.72, head: 0.92, snout: 1.25, muzzleW: 0.75, neck: 1.2, ears: 'rose', earSize: 0.9, tail: 'whip', tailLen: 1.25, tailThick: 0.35, fur: -0.02, tuck: 1, chest: 1, earLen: 1.0, neckSlim: 0.5, forme: 'berger:0.6 courant:0.4', corps: 'levrier:1' },
  coonhound: { legs: 1.02, back: 1.05, girth: 1.04, head: 1.05, snout: 1.05, ears: 'long', earSize: 1.5, tail: 'sickle', tailThick: 0.55, fur: -0.014, earLen: 1.4, earW: 1.2, neckSlim: 1, forme: 'courant:1', corps: 'sport:0.8' },
  dogo: { legs: 1.0, legW: 1.25, back: 1.0, girth: 1.16, headW: 1.12, head: 1.1, snout: 0.92, muzzleW: 1.08, neck: 1.05, ears: 'floppy', earSize: 0.85, tail: 'sabre', tailThick: 0.5, fur: -0.016, earLen: 0.7, earSet: 0.01, neckSlim: 1, forme: 'courant:0.7 retriever:0.3', corps: 'muscle:1' },
  kelpie: { legs: 1.0, back: 1.0, girth: 0.98, head: 0.98, snout: 0.96, ears: 'pointed', earSize: 1.1, tail: 'sabre', tailThick: 0.85, fur: -0.006, neckSlim: 0.6, forme: 'berger:0.8', corps: 'berger:0.5 muscle:0.2' },
  berger_australien: { legs: 1.02, back: 1.0, girth: 1.02, head: 0.96, snout: 0.98, ears: 'semi', tail: 'stub', fur: 0.012, feather: 0.8, ruff: 0.6, forme: 'berger:0.5 retriever:0.4', corps: 'berger:0.4' },
  // (caniche : silhouette carrée — pattes longues, dos court, cou haut —, tête longue et fine, longues oreilles frisées,
  // queue portée haut et droite ; coupe « caniche » par défaut : pompons, toupet)
  caniche: { legs: 1.15, legW: 0.9, back: 0.86, girth: 0.92, headW: 0.84, head: 0.95, snout: 1.1, muzzleW: 0.85, neck: 1.25, ears: 'long', earSize: 1.1, tail: 'carrot', tailLen: 0.5, tailThick: 0.7, fur: 0.018, curly: 1, earLen: 1.1, pompons: 1, forme: 'courant:0.5 berger:0.4' },
  boxer: { legs: 1.06, legW: 1.25, back: 0.92, girth: 1.08, head: 1.1, snout: 0.48, muzzleW: 1.2, ears: 'drop', tail: 'stub', tailThick: 0.5, fur: -0.016, square: 0.8, underbite: 1, earLen: 1.05, earW: 0.95, neckSlim: 1, forme: 'courant:0.55 retriever:0.25', flews: 0.5, corps: 'muscle:1.1' },
  rottweiler: { legs: 0.98, legW: 1.28, back: 1.0, girth: 1.22, headW: 1.12, head: 1.1, snout: 0.9, muzzleW: 1.1, ears: 'floppy', earSize: 0.85, tail: 'sabre', tailThick: 0.55, fur: -0.012, earLen: 0.65, earSet: 0.012, neckSlim: 0.8, forme: 'retriever:0.5 courant:0.5', corps: 'muscle:0.9 molosse:0.4' },
  malinois: { legs: 1.02, back: 1.0, girth: 0.95, headW: 0.95, head: 0.98, snout: 0.96, ears: 'pointed', earSize: 1.15, tail: 'sabre', tailThick: 0.75, fur: -0.008, neckSlim: 0.6, forme: 'berger:1', corps: 'berger:0.7' },
  samoyede: { legs: 1.03, back: 1.0, girth: 1.05, head: 0.98, headW: 0.96, snout: 1.1, cheek: 0.3, mouth: 0.4, ears: 'pointed', earSize: 0.9, tail: 'curl', fur: 0.028, ruff: 1, feather: 0.6 },
  whippet: { legs: 1.22, legW: 0.82, back: 1.02, girth: 0.82, headW: 0.74, head: 0.92, snout: 1.15, muzzleW: 0.78, neck: 1.15, ears: 'rose', earSize: 0.9, tail: 'whip', tailLen: 1.15, tailThick: 0.35, fur: -0.02, tuck: 1, chest: 1, neckSlim: 0.5, forme: 'berger:0.6 courant:0.4', corps: 'levrier:0.9' },
  setter: { legs: 1.05, back: 1.05, girth: 0.95, headW: 0.92, head: 1.0, snout: 1.12, muzzleW: 0.95, neck: 1.08, ears: 'long', earSize: 1.15, tail: 'flag', tailLen: 1.1, tailThick: 0.45, fur: 0.012, feather: 1, earLen: 1.15, forme: 'courant:0.7 retriever:0.3', corps: 'sport:0.8' },
  // (terre-neuve : grosse tête mais museau entier et large — raccourci, il lui faisait une face de bouledogue)
  terre_neuve: { legs: 1.0, legW: 1.12, back: 1.08, girth: 1.2, pear: 0.7, head: 1.15, snout: 0.94, muzzleW: 1.15, neck: 0.95, ears: 'floppy', earSize: 0.95, tail: 'plume', tailLen: 1.15, fur: 0.025, ruff: 0.8, feather: 1, earLen: 0.8, tailThick: 1.25, tailFur: 1.3, headW: 1.12, forme: 'retriever:0.7 courant:0.3', corps: 'molosse:0.3' },
  labradoodle: { legs: 1.0, back: 1.0, girth: 1.04, head: 1.0, snout: 0.98, ears: 'long', earSize: 1.15, tail: 'plume', fur: 0.022, curly: 1, earLen: 1.0, beard: 0.5, forme: 'retriever:0.8 courant:0.2', corps: 'sport:0.4' },
  berger_blanc: { legs: 1.02, back: 1.1, girth: 1.0, head: 1.02, snout: 1.0, ears: 'pointed', earSize: 1.2, tail: 'sabre', tailLen: 1.1, fur: 0.008, forme: 'berger:0.9', corps: 'berger:0.9' },
  // (retriever de la Nouvelle-Écosse : plus petit et plus compact que le golden, poitrine profonde, tête en coin — crâne
  // large, museau qui s'affine —, oreilles triangulaires plus courtes attachées haut, poil mi-long aux franges légères,
  // panache frangé porté à hauteur du dos et relevé haut quand il est en action)
  toller: { legs: 0.95, legW: 1.04, back: 0.98, girth: 1.08, head: 1.0, snout: 1.0, muzzleW: 0.94, ears: 'floppy', earSize: 1.0, tail: 'brush', tailThick: 1.0, tailFur: 1.45, fur: 0.01, feather: 0.8, ruff: 0.45, earLen: 0.78, earW: 0.9, earSet: 0.014, tailAction: 1, forme: 'retriever:0.8 berger:0.2', corps: 'sport:0.7' },
  // (lagotto romagnolo : silhouette carrée et solide — dos court, membres d'aplomb —, tête large et ronde, museau un peu
  // plus court que le crâne, large ; tout en boucles serrées et laineuses jusque sur la tête, les oreilles et la queue,
  // avec sourcils, moustache et barbe frisés ; oreilles moyennes, triangulaires, bouclées ; queue en faucille)
  lagotto: { legs: 1.06, legW: 1.1, back: 0.85, girth: 1.08, head: 1.06, snout: 0.88, muzzleW: 1.1, neck: 0.92, ears: 'floppy', earSize: 1.0, tail: 'sickle', tailLen: 0.82, tailThick: 0.8, tailFur: 1.15, fur: 0.026, ruff: 0.7, curly: 1, ringlets: 1, earLen: 0.88, earW: 1.12, cheek: 0.2, mouth: 0.4, beard: 0.75, forme: 'retriever:0.7' },
  // ---- races de moreBreeds.js
  // (shih tzu : tête ronde au nez court, poil long partout, barbe, oreilles tombantes noyées dans le poil, panache relevé)
  shih_tzu: { legs: 0.7, legW: 1.2, back: 0.95, girth: 1.2, head: 1.18, snout: 0.62, neck: 0.8, ears: 'long', earSize: 1.3, earW: 1.3, tail: 'flat', tailLen: 0.9, tailThick: 1.1, tailFur: 1.6, fur: 0.026, feather: 1.2, beard: 0.7, forme: 'bouledogue:0.45 retriever:0.35', corps: 'trapu:0.4' },
  // (berger des Shetland : le colley en petit — tête en coin longue et fine, oreilles au bout replié, énorme collerette)
  sheltie: { legs: 0.98, legW: 0.95, back: 1.06, girth: 0.98, head: 0.92, headW: 0.86, snout: 1.14, muzzleW: 0.86, neck: 1.05, ears: 'semi', earSize: 0.9, tail: 'plume', tailLen: 1.05, tailThick: 0.95, tailFur: 1.5, fur: 0.026, ruff: 1.15, feather: 1, forme: 'berger:0.6 courant:0.3', corps: 'berger:0.3' },
  // (dobermann : carré et sec, encolure longue, poitrine profonde, ventre relevé, tête en coin allongée)
  dobermann: { legs: 1.1, legW: 1.02, back: 1.0, girth: 0.95, headW: 0.86, head: 0.95, snout: 1.16, muzzleW: 0.9, neck: 1.1, ears: 'floppy', earSize: 0.9, tail: 'sabre', tailLen: 1.05, tailThick: 0.42, fur: -0.018, tuck: 0.15, earLen: 0.78, earSet: 0.008, neckSlim: 1, forme: 'courant:0.6 berger:0.35', corps: 'sport:0.5 muscle:0.5' },
  // (dogue allemand : le géant élégant — très haut, encolure longue, tête longue et carrée aux babines nettes)
  dogue_allemand: { legs: 1.12, legW: 1.12, back: 1.02, girth: 1.02, headW: 0.9, head: 1.04, snout: 1.08, muzzleW: 1.12, neck: 1.12, ears: 'floppy', earSize: 0.9, tail: 'sabre', tailLen: 1.1, tailThick: 0.48, fur: -0.018, square: 0.5, flews: 0.5, earLen: 0.75, neckSlim: 1, forme: 'courant:0.85', corps: 'sport:0.5 muscle:0.5' },
  // (basset hound : très bas et long, os lourds, tête longue aux babines pendantes, oreilles qui touchent presque le sol)
  basset: { legs: 0.5, legW: 1.35, back: 1.28, girth: 1.2, head: 1.18, headW: 0.94, snout: 1.08, muzzleW: 1.02, neck: 1.05, ears: 'long', earSize: 1.6, tail: 'sickle', tailLen: 1.1, tailThick: 0.55, fur: -0.014, earLen: 1.6, earW: 1.25, jowl: 0.6, flews: 0.7, neckSlim: 0.8, forme: 'courant:1', corps: 'bas:0.8 molosse:0.3' },
  // (braque de Weimar : grand, sec et sportif, tête longue et noble, longues oreilles souples)
  braque_weimar: { legs: 1.09, legW: 1.0, back: 1.05, girth: 0.97, headW: 0.88, head: 0.97, snout: 1.12, muzzleW: 0.96, neck: 1.08, ears: 'long', earSize: 1.1, tail: 'sabre', tailLen: 0.95, tailThick: 0.42, fur: -0.018, earLen: 1.05, neckSlim: 1, forme: 'courant:0.75 retriever:0.2', corps: 'sport:0.9' },
  // (chow-chow : crinière de lion, tête énorme et large au museau court et carré, petits yeux, petites oreilles, pattes droites)
  chow_chow: { legs: 0.94, legW: 1.25, back: 0.88, girth: 1.24, head: 1.12, headW: 1.0, snout: 0.94, muzzleW: 1.12, neck: 0.85, ears: 'pointed', earSize: 0.66, tail: 'curl', tailThick: 1.2, tailFur: 1.3, fur: 0.034, ruff: 1.6, feather: 0.8, mane: 1, earTilt: 0.35, cheek: 0.1, mouth: 2, square: 1, skullFlat: 0.6, stop: 0.3, eyeOpen: -0.8, fluffy: 0.5, corps: 'molosse:0.5' },
};

const ONE = {
  legs: 1, legW: 1, back: 1, girth: 1, head: 1, snout: 1, muzzleW: 1, neck: 1,
  earSize: 1, headW: 1, tailLen: 1, tailThick: 1, tailFur: 1, fur: 0, ruff: 0, feather: 0, curly: 0, silky: 0, slope: 0, tuck: 0,
  // oreilles modelées (dogParts.js) : longueur, largeur, attache plus haute (m, tête de taille 1)
  earLen: 1, earW: 1, earSet: 0,
  // visage (modèle du shiba, dogParts.js faceShape) : joues amincies, bouche neutre, babines, bajoues, crâne plat,
  // stop, museau carré, paupières ouvertes (0 → 1)
  cheek: 0, mouth: 0, flews: 0, jowl: 0, skullFlat: 0, stop: 0, square: 0, eyeOpen: 0,
  // queue effilée vers la pointe (0 : rayon constant ; -1 : selon le port, voir TAPER) ; section arrondie (0 → 1 ; -1 :
  // selon le port, voir ROUND)
  tailTaper: -1, tailRound: -1,
  // pompons modelés (caniche : toupet, bracelets, bout de la queue ; montrés avec la coupe « caniche »)
  pompons: 0,
  // barbe et sourcils touffus (fur > 0)
  beard: 0,
  // tronc en poire (poitrine large, croupe légère), oreilles droites inclinées vers l'avant (rad), menton avancé,
  // relief de poil touffu (spitz), rides du front (carlin)
  pear: 0, earTilt: 0, underbite: 0, fluffy: 0, wrinkle: 0,
  // poitrine profonde (lévriers) ; pieds plus gros (chiots) ; encolure et poitrail lisses, sans collerette (poil ras)
  chest: 0, paws: 1, neckSlim: 0,
  // toupet (yorkshire : taille de la boule sur le crâne)
  topknot: 0,
  // bouclettes serrées (lagotto : petits anneaux de poil laineux, en relief et dans la silhouette ; avec curly)
  ringlets: 0,
  // queue relevée haut en action (au trot, au galop, au jeu : le panache du toller), 0 → 1
  tailAction: 0,
  // yeux gonflés (chiots : 0,2 → 20 % plus grands au centre)
  eyeBig: 0,
  // crinière de lion autour de la face (chow-chow), en mèches seulement (dogCardPlan.js), 0 → 1
  mane: 0,
  // tête d'un autre type de chien (dogForme.js) : mélange de formes, « retriever:0.7 courant:0.3 »
  forme: '',
  // corps d'un type de chien (dogCorps.js) : mélange de masses, « muscle:0.8 berger:0.2 »
  corps: '',
};

/** Yeux des chiots : gonflés de 32 % au centre (dogReal.js eyeBulge). */
const PUPPY_EYES = 0.32;

/** Paramètres du gabarit mis dans la clé seulement s'ils ne sont pas nuls (tout nouveau paramètre va ici : voir dogBuild). */
const KEY_IF_SET = new Set(['ringlets', 'tailAction', 'eyeBig', 'mane', 'forme', 'corps']);

/** Effilement de la queue selon son port (rayon perdu à la pointe) : le panache et la loutre s'affinent au bout. */
const TAPER = { plume: 0.55, otter: 0.6, sabre: 0.4, whip: 0.4, sickle: 0.3, carrot: 0.3, curl: 0, stub: 0.15, level: 0.5, flag: 0.6, flat: 0.3, screw: 0.2, brush: 0.5 };

/** Section de la queue arrondie selon son port (à aire égale : une queue ronde et épaisse, pas une lame). */
const ROUND = { plume: 0.6, otter: 0.8, sabre: 0.5, whip: 1, flag: 0.4, brush: 0.65 };

/** Modèle 3D d'un chien : 'jack' pour les petits, 'shiba' pour les autres (d'après la taille de sa race). */
export function dogModelOf(look) {
  // (croisé : sa propre taille, entre celles de ses deux races)
  const own = isCross(look) ? null : getBreed('dog', look?.breed)?.scale;
  return dogModelFor(own ?? look?.scale);
}

/** Les oreilles et la queue traduites des types du modèle procédural (species.js) pour une race sans gabarit. */
const EAR_OF = { pointed: 'pointed', floppy: 'floppy', semi: 'semi', bat: 'bat' };
const TAIL_OF = { dog: 'sabre', curl: 'curl', stub: 'stub' };

/**
 * Gabarit d'un chien. look : sa robe et ses proportions (species.js : scale, legs, snout, fluff, earType,
 * tailType, breed) ; puppy : chiot (tête plus grosse, pattes et museau courts, oreilles pas encore dressées).
 * Renvoie { model, legs, legW, back, girth, head, snout, muzzleW, neck, ears, earSize, tail, tailLen, tailThick, tailFur,
 * fur, ruff, feather, curly, silky, slope, tuck, puppy, key } (key : identifie la géométrie, partagée par race).
 */
export function dogBuild(look = {}, puppy = false) {
  const model = dogModelOf(look);
  const breed = look.breed && DOG_BUILDS[look.breed] ? look.breed : null;
  const sheet = crossSheet('dog', look, { table: DOG_BUILDS, one: ONE }) ?? DOG_BUILDS[breed];
  const B = { ...ONE, model, ears: NATIVE[model].ears, tail: NATIVE[model].tail, ...sheet };
  if (!sheet) {
    // Race sans gabarit (ancien croisé) : proportions du modèle procédural.
    B.legs = look.legs ?? 1;
    B.snout = look.snout ?? 1;
    B.fur = Math.max(0, ((look.fluff ?? 1) - 1) * 0.12);
    B.ears = EAR_OF[look.earType] ?? B.ears;
    B.tail = TAIL_OF[look.tailType] ?? B.tail;
  }
  // Queue écourtée : courte, sauf longueur donnée par la race.
  if (B.tail === 'stub' && !sheet?.tailLen) B.tailLen = 0.28;
  if (B.tailTaper < 0) B.tailTaper = TAPER[B.tail] ?? 0;
  if (B.tailRound < 0) B.tailRound = ROUND[B.tail] ?? 0;
  B.puppy = !!puppy;
  if (puppy) {
    // (bouille de chiot : grosse tête, museau court et rond, yeux ronds grands ouverts, bouche neutre, pattes courtes
    // aux gros pieds, ventre rond — pas un adulte en réduction aux yeux plissés)
    B.head *= 1.22;
    B.legs *= 0.83;
    B.snout *= 0.68;
    B.back *= 0.9;
    B.neck *= 0.85;
    B.girth *= 1.08;
    B.paws = 1.2;
    B.tuck *= 0.3;
    B.chest *= 0.3;
    B.eyeOpen = Math.max(B.eyeOpen, 0.9);
    // (grands yeux : ceux du shiba, peints dans la peau ; le globe à part du jack grossit déjà avec la tête)
    B.eyeBig = model === 'shiba' ? PUPPY_EYES : 0;
    // (front lisse, stop doux, ni babines ni bajoues, coins de la bouche à peine relevés : pas une tête de vieux chien)
    B.mouth = 0.45;
    B.cheek = Math.max(B.cheek, 0.4);
    B.flews *= 0.15;
    B.jowl = 0;
    B.stop *= 0.3;
    B.skullFlat *= 0.3;
    B.square *= 0.4;
    B.wrinkle *= 0.25;
    B.earSize *= 1.08;
    B.tailLen *= 0.8;
    B.fur *= 0.6;
    B.ruff *= 0.5;
    B.feather *= 0.3;
    B.slope = 0;
    // (oreilles droites : pas encore dressées chez le chiot)
    // (petits chiens : les coques des oreilles droites restent, plus petites ; le lambeau à demi déplié du jack
    // faisait deux ailes de chaque côté de la tête)
    if (B.ears === 'pointed' || B.ears === 'bat') {
      if (model === 'shiba') B.ears = 'semi';
      else B.earSize *= 0.8;
    }
  }
  const r = (x) => Math.round(x * 1000) / 1000;
  // (paramètres ajoutés après coup : dans la clé seulement s'ils servent, avec leur nom — la longueur de la clé donne la
  // phase des franges et des bosses frisées des oreilles tombantes, dogParts.js : ajoutés à toutes les races, ils
  // changeaient les oreilles du golden, du setter, du caniche…)
  const late = Object.keys(ONE).filter((k) => KEY_IF_SET.has(k) && B[k]).map((k) => k + (typeof B[k] === 'string' ? B[k] : r(B[k])));
  B.key = [model, ...Object.keys(ONE).filter((k) => !KEY_IF_SET.has(k)).map((k) => r(B[k])), B.ears, B.tail, B.puppy ? 1 : 0, ...late].join('|');
  return B;
}
