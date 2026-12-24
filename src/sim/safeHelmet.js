// Ce que la cavalière a sur la tête : son chapeau de cow-boy à pied et en balade, un vrai casque dès qu'elle travaille
// à cheval (saut, parcours, concours…), le casque western d'abord. Sans 3D ; le jeu : src/game/Headgear.js.

import { GEAR, owned, riderHelmet } from './gear.js';

/** Les vrais casques, le western d'abord : il va avec le chapeau. */
const HELMETS = ['helmetWestern', ...Object.keys(GEAR).filter((id) => GEAR[id].type === 'helmet' && !GEAR[id].hat && id !== 'helmetWestern')];

export const isHat = (h) => !!h && !!GEAR[h.item]?.hat;

/** Le casque d'une activité : le sien, ou à la place d'un chapeau un casque qu'elle possède, dans une teinte proche. */
export function safeHelmet(profile) {
  const worn = riderHelmet(profile);
  if (!isHat(worn)) return worn;
  const item = HELMETS.find((id) => owned(profile, id) > 0);
  if (!item) return { item: 'helmet', color: GEAR.helmet.colors[0] }; // (le club en prête toujours un)
  const { colors } = GEAR[item];
  const liked = [profile.tackColors?.[item], worn.color].find((c) => colors.includes(c));
  return { item, color: liked ?? colors[0] };
}

/** Sur sa tête maintenant ({ item, color } ou null). mounted : à cheval ; working : pendant une activité. */
export function headgearNow(profile, { mounted, working }) {
  if (mounted) return working ? safeHelmet(profile) : riderHelmet(profile);
  const worn = riderHelmet(profile);
  return isHat(worn) ? worn : null;
}
