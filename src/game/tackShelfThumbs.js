// L'image des grandes cartes de la boutique (src/ui/tackShop.js) : pour chaque rayon, l'objet qui le dit au premier
// coup d'œil, photographié par le moteur des vignettes.

import { thumb } from './thumbScenes.js';

const FACES = {
  western: { id: 'saddleWestern', color: 'tan' },
  classic: { id: 'saddleJump', color: 'havana' },
  halters: { id: 'halter', color: 'red' },
  groundwork: { id: 'halterRope', color: 'turquoise' },
  protect: { id: 'blanket', color: 'navy' },
  rider: { id: 'helmet', color: 'black' },
  pets: { id: 'dogCoat', color: 'red' },
};
const SIZE = { w: 170, h: 116 };

/** La vignette d'un rayon (l'emoji en attendant). */
export function shelfThumb(game, shelf, { emoji, cls }) {
  return thumb(game, { kind: 'gear', ...FACES[shelf], size: 'horse' }, { ...SIZE, emoji, cls, alt: '' });
}
