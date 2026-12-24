// Sellerie : ce que partagent ses écrans (src/ui/tackShop.js, tackItem.js, tackExtras.js, tackAnimal.js) — ce qu'on
// regardait, l'animal pour qui on choisit, les couleurs, les prix et les vignettes.

import { t } from '../i18n.js';
import {
  GEAR, COLORS, SECOND_COLORS, THIRD_COLORS, gearPrice, sizeOf, fitReason, defaultSize, isAway, tooYoungForTack,
} from '../sim/gear.js';
import { isSandbox } from '../sim/profile.js';
import { thumb } from '../game/thumbScenes.js'; // vignettes 3D (src/game/thumbs.js)
import { h } from './dom.js';
import './tackShop.css';

/** Ce qu'on regardait (on y revient quand on rouvre la sellerie). who : l'animal pour qui on choisit. */
export const shop = { page: 'home', shelf: null, section: null, id: null, color: {}, size: {}, who: null, details: false, star: null };

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const STRIPE_PX = 7;

/** Fond d'une pastille de couleur (deux ou trois couleurs : en rayures, comme un tissage). */
export function swatch(key) {
  const list = [COLORS[key] ?? 0x888888, SECOND_COLORS[key], THIRD_COLORS[key]].filter((c) => c !== undefined).map(css);
  if (list.length === 1) return list[0];
  const stops = list.map((c, i) => `${c} ${i * STRIPE_PX}px ${(i + 1) * STRIPE_PX}px`);
  return `repeating-linear-gradient(135deg, ${stops.join(', ')})`;
}

export const gearName = (id) => t(`gear_${id}`);

/**
 * Vignette d'un objet : sur son support (porte-selle, pied de bombe) ou porté par un cheval mannequin,
 * à la couleur et à la taille choisies (l'image change quand on change l'une ou l'autre).
 */
export function gearThumb(g, id, { color, size = null, ...opts }) {
  const def = GEAR[id];
  return thumb(g, { kind: 'gear', id, color, size: def.sizes ? size ?? defaultSize(id) : undefined }, { emoji: def.emoji, alt: gearName(id), ...opts });
}

/** Couleur choisie pour ce modèle (dans la fiche), sinon celle déjà choisie avant, sinon la première. */
export function colorOf(p, id) {
  const def = GEAR[id];
  const c = shop.color[id] ?? p.tackColors?.[id];
  return def.colors?.includes(c) ? c : def.colors?.[0];
}

/** Garde la couleur choisie (la vignette de la boutique, l'essayage et la sellerie la reprennent). */
export function chooseColor(p, id, color) {
  shop.color[id] = color;
  p.tackColors = { ...(p.tackColors ?? {}), [id]: color };
}

/** Animaux d'ici qui peuvent porter cet objet (espèce et taille ; pas de selle ni de filet pour un poulain). */
export const fitting = (g, id) => g.animalsHere().filter((a) => !fitReason(id, a) && !a.client && !tooYoungForTack(id, a));

/** L'animal qui essaie : celui qu'on a choisi, sinon ton cheval du moment, sinon le premier à qui ça va (ou null). */
export function modelFor(g, id) {
  const list = fitting(g, id);
  const main = g.mainHorse?.();
  return list.find((a) => a.id === shop.who) ?? list.find((a) => a === main) ?? list[0] ?? null;
}

/** Taille : celle choisie à la main, sinon celle de l'animal qui essaie, sinon la taille par défaut. */
export function sizeChoice(g, id) {
  const def = GEAR[id];
  if (!def.sizes) return null;
  if (def.sizes.includes(shop.size[id])) return shop.size[id];
  const own = sizeOf(modelFor(g, id));
  return own ?? defaultSize(id);
}

export function priceLabel(p, id, size = null) {
  if (GEAR[id].reward) return `${GEAR[id].emoji} ${t('tk_rewardBtn')}`;
  return isSandbox(p) ? t('tk_free') : `${gearPrice(id, size ?? defaultSize(id))} 🪙`;
}

/**
 * « Taille Cheval : 2 · 1 rangé au mur » (singulier / pluriel) ; en voyage, « · 1 dans le coffre »
 * (stockOf compte alors le coffre et ce que portent les animaux d'ici, src/sim/gear.js).
 */
export const stockText = (p, s) => t('tk_stockLine', { size: t(`tk_size_${s.size}`), n: s.owned })
  + (s.free > 0 ? t(isAway(p) ? 'tk_stockFreeAway' : 'tk_stockFree', { n: s.free }) : '');

/** « À toi : 2 » ; en voyage, « Avec toi ici : 1 » (le reste est à la maison). */
export const ownedText = (p, n) => t(isAway(p) ? 'tk_ownedAway' : 'tk_owned', { n });

/** Ouvre une page de la sellerie ; back : la flèche ← à gauche du titre (null : pas de retour, c'est l'accueil). */
export function openTackPanel(ui, { title, render, back = null }) {
  ui.openPanel({ title, kind: 'tack', render });
  if (!back) return;
  ui.panelEl?.querySelector?.('.panel-head')?.prepend(h('button', { class: 'ts-back', 'aria-label': t('tk_back'), onClick: back }, '←'));
}
