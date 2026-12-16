// Ombre de contact sous un personnage (le joueur, les visiteurs, les aides, le voisin) : la même tache douce que sous
// les animaux (petReal.js, contactShadow), posée au sol dans le groupe qui porte le personnage, à côté de a.root (le
// rebond de la marche ne la soulève pas). Sans elle, en qualité basse (pas d'ombres portées), le personnage flotte.
// Elle suit le personnage à chaque image (updateAvatarLife, avatarRig.js) : plus petite et plus claire en haut d'un
// rebond ou d'un saut (elle « respire » avec la foulée), cachée à cheval (le cheval a la sienne).
import { contactShadow } from './petReal.js';

// Demi-largeur et longueur de la tache sous les deux pieds (m, personnage à l'échelle 1) ; aussi marquée que sous un
// animal (petReal.js : plus foncée en qualité basse, sans ombres portées).
const SHADOW_HALF_WIDTH = 0.16;
const SHADOW_LENGTH = 0.32;
// À cette hauteur au-dessus du sol (m), la tache est au plus petit et au plus clair.
const LIFT_FULL = 0.35;
const LIFT_SHRINK = 0.3;
const LIFT_FADE = 0.55;

/** Pose l'ombre d'un personnage a (buildAvatar) dans parent, le groupe au sol qui contient a.root. */
export function addAvatarShadow(a, parent) {
  const m = contactShadow(SHADOW_HALF_WIDTH, SHADOW_LENGTH);
  m.userData.baseOpacity = m.material.opacity;
  m.userData.baseScale = m.scale.clone();
  parent.add(m);
  a.shadow = m;
  updateAvatarShadow(a, false);
  return m;
}

/** L'ombre suit le personnage (riding : à cheval, cachée). */
export function updateAvatarShadow(a, riding) {
  const m = a.shadow;
  if (!m) return;
  m.visible = !riding && a.root.visible !== false;
  if (!m.visible) return;
  const p = a.root.position;
  const s = a.root.scale.x;
  const lift = Math.min(1, Math.max(0, p.y / LIFT_FULL));
  const k = s * (1 - LIFT_SHRINK * lift);
  m.position.x = p.x;
  m.position.z = p.z;
  m.scale.set(m.userData.baseScale.x * k, 1, m.userData.baseScale.z * k);
  m.rotation.y = a.root.rotation.y;
  m.material.opacity = m.userData.baseOpacity * (1 - LIFT_FADE * lift);
}

/** Retire et libère l'ombre (sa texture est partagée : gardée). */
export function removeAvatarShadow(a) {
  const m = a.shadow;
  if (!m) return;
  m.removeFromParent();
  m.geometry.dispose();
  m.material.dispose();
  a.shadow = null;
}
