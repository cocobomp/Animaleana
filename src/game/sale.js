// 🤝 La vente dans la partie (src/sim/sale.js) : l'acheteur gentil arrive à côté de l'animal, ils partent ensemble
// par le portail (comme le propriétaire d'un animal confié, src/game/Clients.js), les pièces volent jusqu'au compteur.

import { t } from '../i18n.js';
import { sellAnimal } from '../sim/sale.js';
import { isSandbox } from '../sim/profile.js';
import { OWNER_NAMES } from '../sim/clients.js';
import { pick } from '../sim/rng.js';
import { VisitorEntity, VISITOR_PATH } from './Clients.js';
import { audio } from './audio.js';

const BUYER_SEEDS = 97;
const BUYER_OFFSET = 1.4; // l'acheteur apparaît à côté de l'animal (m)
const HEART_SECONDS = 3;
const DONE_TOAST_MS = 6000;

/** Un acheteur sympa : un prénom (comme les clients) et son allure. */
export function pickBuyer(rng = Math.random) {
  const sex = rng() < 0.5 ? 'f' : 'm';
  return { name: pick(OWNER_NAMES[sex], rng), sex, seed: Math.floor(rng() * BUYER_SEEDS) };
}

/** L'animal quitte la ferme avec son acheteur : il le suit jusqu'au portail, puis ils disparaissent. */
function leaveWithBuyer(g, a, e, buyer) {
  if (e.inside) e.leaveHouse();
  Object.assign(a, { housed: false, following: false, leashed: false, stalled: false });
  delete e.home;
  const npc = new VisitorEntity(g, buyer);
  npc.place(e.position.x + BUYER_OFFSET, e.position.z);
  const at = npc.position;
  Object.defineProperty(e, 'home', { configurable: true, get: () => ({ x: at.x, z: at.z, r: 1.6 }) });
  e.emit('❤️', HEART_SECONDS);
  g.clients.leaving.push({ npc, e });
  npc.walk([VISITOR_PATH.WAY, VISITOR_PATH.GATE], () => g.clients.removeLeaving(npc));
}

/** Vend l'animal pour de bon (après la confirmation). Renvoie le résultat de sellAnimal. */
export function sellWithGame(g, a, buyer = pickBuyer()) {
  const e = g.entities.get(a.id);
  const res = sellAnimal(g.profile, a, { day: g.day, buyer: buyer.name });
  if (!res.ok) {
    g.ui.toast(t(`sell_why_${res.reason}`, { name: a.name, g: a.sex }), 4000);
    return res;
  }
  if (e && g.player.mount === e) g.player.dismount();
  g.ui.closePanelFor(a.id);
  g.entities.delete(a.id);
  if (e && g.clients) leaveWithBuyer(g, a, e, buyer);
  else e?.dispose();
  g.ui.toast(t('sell_done', { name: a.name, buyer: buyer.name }), DONE_TOAST_MS);
  if (!isSandbox(g.profile)) {
    audio.ui('coin');
    g.ui.celebrate({ word: t('sell_gain', { n: res.price }), big: true });
  }
  g.ui.refresh();
  g.save();
  g.emit('animalSold', { a, ...res });
  return res;
}
