// L'image des grandes cartes de la boutique (src/ui/tackShop.js) : pour chaque rayon, l'objet qui le dit au premier
// coup d'œil, photographié par le moteur des vignettes ; pour le western, TON cheval en tenue complète.

import { sizeFor } from '../sim/gear.js';
import { photoDouble, thumb, thumbsFor } from './thumbScenes.js';
import { canTryOn, frame, lookOf } from './tryOnThumb.js';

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

/** La tenue western de la grande carte : { slot: [objet, couleur] }. */
const WESTERN_SET = {
  saddle: ['saddleWestern', 'tan'],
  pad: ['padWestern', 'wovenSunset'],
  bridle: ['bridleWestern', 'brown'],
  chest: ['breastWestern', 'brown'],
};
/** Vu de trois quarts, côté montoir, au plus près de ce qu'il porte (de la têtière au troussequin). */
const WIDE = { w: 358, h: 150 };
const WIDE_VIEW = { dir: [1, 0.16, 0.72], grow: 0.98 };

/** Fabrique de la vignette : { who } → le double de l'animal, en tenue western. */
function buildWestern(game, { who }) {
  const e = game.entities.get(who);
  if (!e) return null;
  const d = photoDouble(e);
  const gear = Object.fromEntries(Object.entries(WESTERN_SET).map(([slot, [item, color]]) => [slot, { item, color, size: sizeFor(item, e.data) }]));
  const worn = d.wear(gear);
  return { object: d.holder, box: frame(worn, WIDE_VIEW, e.scale ?? 1), dir: WIDE_VIEW.dir, ground: 0, dispose: d.dispose };
}

/** La vignette d'un rayon (l'emoji en attendant). a : le cheval qui pose pour le western (ou null : la selle seule). */
export function shelfThumb(game, shelf, { a, emoji, cls }) {
  if (shelf === 'western' && canTryOn(game, a)) {
    const th = thumbsFor(game);
    if (!th.kinds.has('western')) th.register('western', (spec) => buildWestern(game, spec), { horse: true });
    return thumb(game, { kind: 'western', who: a.id, look: lookOf(a) }, { ...WIDE, emoji, cls, alt: '' });
  }
  return thumb(game, { kind: 'gear', ...FACES[shelf], size: 'horse' }, { ...SIZE, emoji, cls, alt: '' });
}
