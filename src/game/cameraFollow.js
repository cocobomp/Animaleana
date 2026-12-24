// 🎥 La vue qui revient derrière le personnage quand on marche sans y toucher (CameraRig, src/game/Player.js).

/**
 * Élan du retour (× sa vitesse) selon l'écart entre le cap du personnage et la vue (rad). Le cap suit le joystick, donc
 * la vue elle-même : avec un élan égal à l'écart, le joystick tiré vers soi la faisait tourner sans fin. Ici, plein
 * effet quand on marche de côté, aucun quand on revient vers soi. courseK : une séance à cheval (1) suit l'écart entier.
 */
export function followPull(gap, courseK = 0) {
  return Math.sin(gap) * (1 - courseK) + gap * courseK;
}
