// L'image des grandes cartes de la boutique (src/ui/tackShop.js) : pour chaque rayon, l'objet qui le dit au premier
// coup d'œil, photographié par le moteur des vignettes ; pour le western, TON cheval en tenue complète.

import { sizeFor } from '../sim/gear.js';
import { samplePoints } from './thumbs.js';
import { photoDouble, thumb, thumbsFor } from './thumbScenes.js';
import { canTryOn, lookOf } from './tryOnThumb.js';

const FACES = {
  western: { id: 'saddleWestern', color: 'tan' },
  classic: { id: 'saddleJump', color: 'havana' },
  halters: { id: 'halter', color: 'red' },
  groundwork: { id: 'lungeLine', color: 'turquoise' },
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
const WIDE = { w: 366, h: 158 };
/** Vu de trois quarts, côté montoir : de la tête à l'arrière de la selle, sans les jambes (parts de sa hauteur, de sa longueur). */
const HERO = { dir: [1, 0.12, 0.72], low: 0.53, back: 0.34, pad: 1.04 };

/** Les points de l'animal que la photo doit montrer ; le reste sort du cadre. */
function heroPoints(holder) {
  const points = samplePoints(holder);
  const along = points.map(([, , z]) => z);
  const rear = Math.min(...along);
  const low = Math.max(...points.map(([, y]) => y)) * HERO.low;
  const back = rear + (Math.max(...along) - rear) * HERO.back;
  return points.filter(([, y, z]) => y > low && z > back);
}

/** Fabrique de la vignette : { who } → le double de l'animal, en tenue western. */
function buildWestern(game, { who }) {
  const e = game.entities.get(who);
  if (!e) return null;
  const d = photoDouble(e);
  d.wear(Object.fromEntries(Object.entries(WESTERN_SET).map(([slot, [item, color]]) => [slot, { item, color, size: sizeFor(item, e.data) }])));
  return { object: d.holder, points: heroPoints(d.holder), pad: HERO.pad, dir: HERO.dir, ground: 0, dispose: d.dispose };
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
