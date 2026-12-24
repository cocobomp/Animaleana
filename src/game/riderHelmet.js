// ⛑️ La bombe des autres cavaliers : l'élève d'un cours (src/game/TeachSession.js) et les visiteurs d'une balade
// (src/game/TrailGuide.js). Le club prête les siennes ; la joueuse porte celle de son armoire (src/game/Headgear.js).

import { helmetFit } from './models/avatarHair.js';
import { wearRealHelmet } from './models/avatarHelmet.js';
import { helmetModel } from './models/tackModels.js';

const CLUB_COLORS = ['black', 'navy', 'brown'];

/** À donner à buildAvatar : les mèches rentrées sous la bombe, et pas de chapeau. */
export const UNDER_HELMET = { helmet: true, hat: false };

/** Pose une bombe du club sur avatar (construit avec UNDER_HELMET). seed : sa couleur ; hairStyle : sa coiffure. */
export function lendHelmet(avatar, { seed = 0, hairStyle = 'short' } = {}) {
  const helmet = helmetModel('helmet', CLUB_COLORS[seed % CLUB_COLORS.length]);
  helmet.traverse((o) => { o.castShadow = false; }); // (la visière mettrait les yeux dans le noir à midi)
  const fit = helmetFit(hairStyle);
  helmet.position.set(0, fit.y, fit.z);
  helmet.rotation.x = fit.tilt;
  helmet.scale.setScalar(fit.scale);
  avatar.head.add(helmet);
  // (le vrai corps arrive parfois après coup : la bombe s'ajuste alors à son crâne)
  if (!wearRealHelmet(avatar, helmet)) avatar.onBody = () => wearRealHelmet(avatar, helmet);
  return helmet;
}
