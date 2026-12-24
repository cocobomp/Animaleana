// Boutons du menu d'un cheval pour ce chantier : le mener au licol (ou lâcher la longe), le seller en amazone avant
// de monter, et le petit mot gentil d'un poney miniature qu'on ne monte pas. Branchés dans src/ui/actions.js.
import { t, ta } from '../i18n.js';
import { isTooSmall } from '../sim/crossBreed.js';
import { freeStock, sizeFor, fitReason } from '../sim/gear.js';
import { isLedInHand, leadHold } from '../sim/leading.js';
import { SIDE_SADDLE_ITEM, seatStyle } from '../sim/sideSaddle.js';

/** Poney miniature (Falabella, Mini-Shetland) : on ne le monte pas. */
export const isMiniPony = (a) => isTooSmall(a) && !a.legacyRide; // (legacyRide : encore monté)

/** Le petit mot sous le nom d'un poney miniature, ou ''. */
export const miniNote = (a) => (isMiniPony(a) ? ` · ${ta('mini_note', a)}` : '');

/** « 🐴 Mener au licol » (ou à la cordelette) / « ✋ Lâcher la longe » (le cheval suit sans longe en liberté : texte habituel). */
export function leadItem(ui, a) {
  const g = ui.game;
  const led = isLedInHand(a);
  const free = a.following && !led; // (en liberté, sans licol)
  let label = t(leadHold(a) === 'neckRope' ? 'lead_takeRope' : 'lead_take');
  if (led) label = t('lead_drop');
  else if (free) label = t('act_stay');
  return {
    act: 'lead',
    on: !!a.following,
    icon: a.following ? '✋' : '🐴',
    label,
    effect: a.following ? '' : ta('lead_takeHint', a),
    primary: !a.following && isMiniPony(a), // (un mini : le mener, c'est son « monter »)
    run: () => { g.toggleFollow(a); ui.closePanel(); },
  };
}

/** Une selle d'amazone libre à la sellerie, à sa taille ? */
const sideSaddleFree = (g, a) => !fitReason(SIDE_SADDLE_ITEM, a) && freeStock(g.profile, SIDE_SADDLE_ITEM, sizeFor(SIDE_SADDLE_ITEM, a)) > 0;

/**
 * Avant de monter : « 👒 Seller en amazone et monter » (s'il n'a pas de selle et qu'une selle d'amazone est libre).
 * La sellerie se souvient de la dernière selle (a.lastSaddle) : saddleWithGame prend celle-là.
 */
export function sideSaddleItem(ui, a, { canSaddle, rideOk }) {
  const g = ui.game;
  if (!canSaddle || !sideSaddleFree(g, a) || a.lastSaddle?.item === SIDE_SADDLE_ITEM) return null;
  return {
    act: 'rideSide',
    icon: '👒',
    label: `${t('act_saddleRide')} · ${t('ride_side')}`,
    enabled: rideOk.ok,
    why: ta(`r_${rideOk.reason}`, a),
    run: () => {
      a.lastSaddle = { item: SIDE_SADDLE_ITEM, color: a.lastSaddle?.color ?? 'brown' };
      ui.closePanel();
      ui.saddleWithGame(a, true);
    },
  };
}

/** Le texte du bouton « Monter » : « Monter en amazone » sur la selle d'amazone. */
export const rideLabel = (a, base) => (seatStyle(a) === 'side' || (base === 'act_saddleRide' && a.lastSaddle?.item === SIDE_SADDLE_ITEM)
  ? t('ride_side') : t(base));
