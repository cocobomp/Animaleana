// Le bouton de la sellerie : acheter, puis mettre l'objet à l'animal qui essaie (règles : src/sim/tackChoice.js).
// L'achat se voit et s'entend : la photo rebondit, des étoiles partent, et le bouton devient « Mettre à … ».

import { t } from '../i18n.js';
import { GEAR, WITH_SADDLE } from '../sim/gear.js';
import { isSandbox } from '../sim/profile.js';
import { tackAction } from '../sim/tackChoice.js';
import { h, reducedMotion } from './dom.js';
import { chooseColor, colorOf, gearName, modelFor, shop, sizeChoice } from './tackCommon.js';

const STARS = 9;
const STAR_LIFE_MS = 900;

/** L'action du moment pour cet objet : { kind, price, missing, a, color, size }. */
export function currentAction(ui, id) {
  const g = ui.game;
  const a = modelFor(g, id);
  const color = colorOf(g.profile, id);
  const size = sizeChoice(g, id);
  return { ...tackAction(g.profile, id, { a, color, size }), a, color, size };
}

const LABELS = {
  worn: ({ a }) => (a ? t('tk_onHim', { name: a.name }) : t('tk_onHead')),
  wear: ({ a }) => (a ? t('tk_putOn', { name: a.name }) : t('tk_putHead')),
  mine: () => t('tk_yours'),
  reward: () => t('tk_rewardBtn'),
  short: ({ missing }) => t('tk_missing', { n: missing }),
  buy: () => t('tk_buy'),
};
const ICONS = { worn: '✓', wear: '✨', mine: '✓', reward: '🎁', short: '🪙', buy: '🛒' };

function wear(ui, id, { a, color }) {
  const g = ui.game;
  if (GEAR[id].type === 'helmet') return g.equipHelmet(id, color);
  const r = g.equip(a, id, color, { exact: true }); // ce modèle-là, pas un autre du même type
  if (!r?.ok) return r;
  // (un collier de poitrail, des étriers : rien ne se voit tant qu'il n'a pas de selle)
  const isHidden = WITH_SADDLE.includes(GEAR[r.item].slot) && !a.gear?.saddle;
  ui.toast(t(isHidden ? 'tk_seenWithSaddle' : 'tk_equipped', { item: gearName(r.item), name: a.name }));
  return r;
}

function buy(ui, id, { color, size }) {
  const g = ui.game;
  const r = g.buyGear(id, size);
  if (r?.ok) chooseColor(g.profile, id, color);
  return r;
}

/**
 * Le bouton. onShort : que faire quand il manque des pièces (par défaut rien : la fiche montre l'objectif) ;
 * onBought : après un achat réussi (la fête).
 */
export function mainButton(ui, id, { onBought = null, onShort = null } = {}) {
  const act = currentAction(ui, id);
  const p = ui.game.profile;
  const tap = () => {
    if (act.kind === 'short') return onShort?.();
    const r = act.kind === 'buy' ? buy(ui, id, act) : wear(ui, id, act);
    if (!r?.ok) return null;
    ui.game.interiors?.refreshTack?.();
    ui.renderPanel();
    if (act.kind === 'buy') onBought?.();
    return r;
  };
  const price = act.kind === 'buy' || act.kind === 'short' ? h('span', { class: 'ts-price' }, isSandbox(p) ? t('tk_free') : `${act.price} 🪙`) : null;
  return h('button', {
    class: `ts-buy ts-${act.kind} ${['buy', 'wear'].includes(act.kind) ? 'primary' : ''}`,
    disabled: ['worn', 'mine', 'reward'].includes(act.kind),
    onClick: tap,
  }, h('span', { class: 'ts-buy-label' }, `${ICONS[act.kind]} ${LABELS[act.kind](GEAR[id].type === 'helmet' ? { ...act, a: null } : act)}`), price);
}

/** C'est à toi ! La photo rebondit et des étoiles s'envolent (rien ne bouge avec « moins d'animations »). */
export function buyNews(ui) {
  const pic = ui.panelBody?.querySelector?.('.ts-star, .ts-photo');
  if (!pic || reducedMotion()) return;
  pic.classList.add('ts-bought');
  const stars = h('span', { class: 'ts-stars', 'aria-hidden': 'true' }, Array.from({ length: STARS }, () => h('i', {}, '✦')));
  [...stars.children].forEach((s, i) => s.style.setProperty('--a', `${(i / STARS) * 360}deg`));
  pic.append(stars);
  setTimeout(() => {
    stars.remove();
    pic.classList.remove('ts-bought');
  }, STAR_LIFE_MS);
}

/** L'animal suivant qui peut le porter (le petit nom sur la photo). */
export function choosePet(ui, a) {
  shop.who = a.id;
  shop.size = {};
  ui.renderPanel();
}
