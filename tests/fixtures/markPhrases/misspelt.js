// Les mêmes demandes avec des fautes d'enfant, ou dictées sans ponctuation : [phrase, ordres, ce qui manque].
import { say } from './orders.js';

const { add, remove, resize, legs, paws, coat, shade, eyes, noPlace, noColour } = say;

export const MISSPELT = [
  // La phrase du propriétaire, puis des accents, des lettres et des accords faux
  ['tu as oublié une tâche noir sur l\'oreil', [add('ear', 'one', 'black')]],
  ['tu a oublier une tache noir sur l oreille goche', [add('ear', 'left', 'black')]],
  ['OREILE DROITE BLANCHE', [add('ear', 'right', 'white')]],
  ['une tach blanche sur le fron', [add('forehead', 'both', 'white')]],
  ['les pate blanche', legs('white')],
  ['la pate avan droite é blanche', [add('foreleg', 'right', 'white')]],
  ['pate arriere goche blanche', [add('hindleg', 'left', 'white')]],
  ['les patte avant son noir', [add('foreleg', 'both', 'black')]],
  ['la keu noir', [add('tail', 'both', 'black')]],
  ['la queu est noir', [add('tail', 'both', 'black')]],
  ['le bou de la keue blan', [add('tailTip', 'both', 'white')]],
  ['une tache blan sur le mussau', [add('muzzle', 'both', 'white')]],
  ['le musau gri', [add('muzzle', 'both', 'grey')]],
  ['le vantre blan', [add('belly', 'both', 'white')]],
  ['une grande tache blache sur le ventre', [add('belly', 'both', 'white', 'l')]],
  ['ya une tache maron sur le dos', [add('back', 'both', 'brown')]],
  ['les chossettes blanches', paws('white')],
  ['les chausset blanche', paws('white')],
  ['une tache blanche sur le poitraille', [add('chest', 'both', 'white')]],
  ['une tache crem sur le poitrai', [add('chest', 'both', 'cream')]],
  ['le manton blanc', [add('chin', 'both', 'white')]],
  ['la joue goche rousse', [add('cheek', 'left', 'red')]],
  ['une tache orange sur la jou', [add('cheek', 'one', 'red')]],
  ['la cuice gauche noir', [add('thigh', 'left', 'black')]],
  ['une tache nwar sur la tete', [add('head', 'both', 'black')]],
  ['une tache nior sur l\'oreille', [add('ear', 'one', 'black')]],
  ['une tahce noire sur l\'orielle droite', [add('ear', 'right', 'black')]],
  ['une grosse tache chocola sur lepaule gauche', [add('shoulder', 'left', 'chocolate', 'l')]],
  ['une tache noir sur loreille', [add('ear', 'one', 'black')]],
  ['les zoreilles noires', [add('ear', 'both', 'black')]],
  // Les yeux et la robe
  ['un euil bleu', [eyes('one', 'blue')]],
  ['les yeu bleu', [eyes('both', 'blue')]],
  ['il et tout noir', [coat('black')]],
  ['non elle es grise', [coat('grey')]],
  ['sont poil est roux', [coat('red')]],
  ['il est tro foncer', [shade(1)]],
  // Enlever, retailler
  ['enleve la tache du vantre', [remove('belly')]],
  ['enlever la tache sur loeil gauche', [remove('eye', 'left')]],
  ['il na pas de blan sur le ventre', [remove('belly', 'both', 'white')]],
  ['ya pas de tache sur le dos', [remove('back')]],
  ['la tache de loreille est plu petite', [resize('ear', 's')]],
  ['la tache et trop grande', [resize(null, 's')]],
  // La dictée, sans ponctuation
  ['une tache noire sur l\'oreille gauche une tache blanche sur le dos les pattes marron',
    [add('ear', 'left', 'black'), add('back', 'both', 'white'), ...legs('brown')]],
  ['oreilles noires ventre blanc queue grise', [add('ear', 'both', 'black'), add('belly', 'both', 'white'), add('tail', 'both', 'grey')]],
  ['il a le ventre blanc et le dos noir et la queue aussi', [add('belly', 'both', 'white'), add('back', 'both', 'black'), add('tail', 'both', 'black')]],
  ['tache noire oreille gauche et oeil droit', [add('ear', 'left', 'black'), add('eye', 'right', 'black')]],
  ['tache noire sur le front pattes blanches queue grise', [add('forehead', 'both', 'black'), ...legs('white'), add('tail', 'both', 'grey')]],
  ['c\'est un chat noir avec les pates blanche', [coat('black'), ...legs('white')]],
  ['il s\'appelle Caramel il a une tache noire sur le cou', [add('neck', 'both', 'black')]],
  // Émojis, majuscules, espaces
  ['😀🐴 oreille noire 🖤', [add('ear', 'one', 'black')]],
  ['   UNE   TACHE   NOIRE   SUR   LE   COU   !!!', [add('neck', 'both', 'black')]],
  // Ce qui manque
  ['il a une tach nwar', [], noPlace('black')],
  ['une tache sur la pate avant droite', [], noColour('foreleg', 'right')],
];
