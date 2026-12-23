// Tout l'animal, au plus grand dans l'image (brosser, laver, tondre, caresser) : cadré sur sa silhouette du moment
// (stage.js frameBody), de trois quarts sur un téléphone en portrait. La caméra reste immobile tant qu'il tient dans
// l'image, et jamais elle ne bouge sous le doigt ; s'il tourne la tête ou s'assied et en sort, elle le rattrape en
// douceur (d'un coup si l'on préfère moins d'animations).

import * as THREE from 'three';

import { reducedMotion } from '../dom.js';

const CHECK_EVERY = 0.25; // s
const EDGE = 0.96; // (1 : le bord de l'image)
const MEMORY = 4; // poses gardées : il ramène la tête, la caméra ne sautille pas
// (il prend sa pose — assis, la tête vers nous — avant la première image : la caméra part de la bonne place)
const SETTLE_STEPS = 30;
const SETTLE_DT = 0.06;
const _q = new THREE.Vector3();

/**
 * extra() : points à garder aussi (repère monde). o : comme frameBody. Renvoie { open(), frame(now),
 * update(dt, isHeld) } (isHeld : le doigt est posé, ou la partie est finie).
 */
export function bodyFollow(sc, extra = () => [], o = {}) {
  const recent = [];
  let wait = 0;
  let hasStarted = false;
  const live = () => sc.outline({ legs: o.legs !== false || sc.isTall });
  const isOut = (points) => points.some((p) => {
    _q.copy(p).project(sc.camera);
    return Math.abs(_q.x) > EDGE || Math.abs(_q.y) > EDGE;
  });
  const follow = {
    frame(now = false) {
      recent.push(live());
      while (recent.length > MEMORY) recent.shift();
      sc.frameBody([...extra(), ...recent.flat()], { half: 0.5, ...o, now });
    },
    /** Au départ : cadre, le laisse prendre sa pose (sc.mood), et cadre à nouveau. */
    open() {
      follow.frame(true);
      sc.updateCamera(0);
      for (let i = 0; i < SETTLE_STEPS; i++) sc.life(SETTLE_DT);
      recent.length = 0;
      follow.frame(true);
    },
    update(dt, isHeld = false) {
      if (!hasStarted) {
        hasStarted = true;
        follow.frame(true);
        return;
      }
      wait += dt;
      if (wait < CHECK_EVERY || isHeld || !sc.settled()) return;
      wait = 0;
      if (isOut(live())) follow.frame(reducedMotion());
    },
  };
  return follow;
}
