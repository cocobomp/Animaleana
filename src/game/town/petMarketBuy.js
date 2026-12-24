// 🪙 Acheter l'article montré, d'un geste : la pièce, puis ce qui se voit. Un panier, un jouet, une gamelle saute dans
// son sac en papier ; un collier va au cou de son animal ; une friandise se croque sur place.

import { t, ta } from '../../i18n.js';
import { isShared, marketAction, marketBuy } from '../../sim/petMarket.js';
import { audio } from '../audio.js';
import { BagDrop, PetMoment } from './petMarketMoments.js';

const FOR_HOME = ['bed', 'toy', 'bowl']; // (ce qui s'installe à la maison)
const HOME_NOTE = 5200; // (ms)

/** Le bouton de la fiche (market : PetMarket). */
export function buyShown(market) {
  const { game, item, pet, color } = market;
  if (market.moment?.kind === 'bag' || (!isShared(item) && !pet)) return;
  const action = marketAction(game.profile, item, { a: pet, color });
  if (action.kind === 'using' && market.sheet.isThanking) market.close(); // (Entrée, au clavier)
  if (action.kind === 'using' || action.kind === 'full') return;
  if (action.kind === 'short') {
    audio.ui('cancel');
    market.sheet.shake();
    return;
  }
  const sleeper = market.moment?.isOver ? market.moment : null; // (il dort dans le panier qu'on lui achète)
  if (!sleeper) market.endMoment();
  if (!marketBuy(game.profile, item, { a: pet, color }).ok) return;
  audio.ui(action.kind === 'buy' ? 'coin' : 'ok');
  market.entityOf(pet)?.applyGear?.();
  game.save();
  if (FOR_HOME.includes(item.kind)) market.brought = { profile: game.profile, sleeper: item.kind === 'bed' ? pet : market.brought?.sleeper };
  celebrate(market, { isNew: action.kind === 'buy', sleeper });
}

/** De retour à la ferme : son panier à voir tout de suite (firstSleep.js), ou une ligne dit où sont ses achats. */
export function tellAtHome(market) {
  const { game, brought } = market;
  market.brought = null;
  if (brought?.profile !== game.profile || !game.world.interiors?.pethouse) return;
  if (brought.sleeper && market.home.offer(brought.sleeper)) return;
  game.ui.toast(brought.sleeper ? ta('pm_homeBed', brought.sleeper) : t('pm_homeReady'), HOME_NOTE);
}

/** L'achat se voit. isNew : il vient d'être payé (sinon : une autre couleur, un panier qu'il avait déjà). */
function celebrate(market, { isNew, sleeper }) {
  const { item, pet } = market;
  if (item.kind === 'treat' || item.kind === 'gear') showOnPet(market);
  else if (isNew) intoBag(market, sleeper);
  else market.sheet.thank(isShared(item) ? t('pm_usingToy') : ta('pm_bought', pet));
  market.sheet.render({ bump: true });
}

function backToShelf(market, note) {
  market.endMoment();
  market.sheet.thank(note);
  market.place();
}

/** Son animal vient le montrer, ou la croquer. */
function showOnPet(market) {
  const { game, item, pet, shelf } = market;
  const entity = market.entityOf(pet);
  const isTreat = item.kind === 'treat';
  market.note = isTreat ? t('pm_yum') : ta('pm_worn', pet);
  if (!entity) return;
  const { note } = market;
  market.moment = new PetMoment({ game, entity, shelf, treat: isTreat ? item.id : null, onDone: () => backToShelf(market, note) });
  market.show.root.visible = false;
}

/** Dans son sac en papier ; celui qui dort dedans saute d'abord du panier. */
function intoBag(market, sleeper) {
  const { item, pet } = market;
  const note = isShared(item) ? t('pm_boughtToy') : ta('pm_bought', pet);
  market.note = '';
  const drop = () => {
    market.endMoment();
    market.moment = new BagDrop(market.show, () => {
      market.bag.give();
      backToShelf(market, note);
    });
    market.moment.kind = 'bag';
  };
  if (!sleeper) {
    drop();
    return;
  }
  sleeper.kind = 'bag';
  sleeper.hopOff(drop);
}
