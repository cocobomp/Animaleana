// Ce qu'on voit sur l'animal malade, dans l'examen en 3D (src/game/care/vetScene.js) : les puces qui sautent, la
// goutte au nez, la larme, l'oreille rouge ; et ce qu'il montre en vivant : il éternue, secoue la tête, a l'air fatigué.

import * as THREE from 'three';
import { fleas, droplet, redGlow, attachAt } from './vetProps.js';
import { t } from '../../i18n.js';

const SNEEZE_EVERY = 5.5;
const HEADSHAKE_EVERY = 4.2;
const TEAR_DRIP = 0.6;

/** Les signes du cas (sc.cs), posés sur l'animal : ils le suivent (la tête, le corps). Renvoie { fleas, drip, tear, ear }. */
export function buildSigns(sc) {
  const { cs, spots } = sc;
  const stage = sc.sc;
  const head = stage.model.head ?? stage.holder;
  const signs = {};
  if (cs.coat === 'fleas') {
    const f = fleas(sc.kit, [spots.back, spots.gut, spots.lungs], sc.bh);
    attachAt(stage.holder, f.group, new THREE.Vector3());
    signs.fleas = f;
  }
  // (la goutte sous la narine, la larme sous l'œil : un peu devant la peau, de notre côté)
  const below = (s, down, out) => new THREE.Vector3(s.x, s.y - s.r * down, s.z + s.r * out);
  if (cs.nose === 'runny') signs.drip = attachAt(head, droplet(sc.kit, spots.nose.r * 0.22), below(spots.nose, 0.4, 0.5));
  if (cs.eyes === 'watery') signs.tear = attachAt(head, droplet(sc.kit, spots.eye.r * 0.2), below(spots.eye, 0.5, 0.4));
  if (cs.ears === 'red') signs.ear = attachAt(head, redGlow(sc.kit, spots.ear.r * 0.55), below(spots.ear, 0, 0));
  for (const o of [signs.drip, signs.tear]) {
    if (!o) continue;
    // (sa place, le bas du monde dans le repère de l'os, et l'échelle qui annule celle de l'animal)
    const w0 = o.parent.localToWorld(o.position.clone());
    o.userData = { base: o.position.clone(), down: o.parent.worldToLocal(w0.add(new THREE.Vector3(0, -1, 0))).sub(o.position), inv: o.scale.x };
  }
  return signs;
}

/** Une goutte qui grossit, glisse vers le bas, et recommence. */
function drip(sc, o, speed) {
  if (!o) return;
  const k = (sc.time * speed) % 1;
  const u = o.userData;
  o.position.copy(u.base).addScaledVector(u.down, k * sc.anchors.nose.r * 0.5);
  o.scale.setScalar(u.inv * (0.6 + k * 0.6));
}

/** Une image de la vie de l'animal malade (sc.cs.look : ce qu'il montre en arrivant). */
export function lifeSigns(sc, dt) {
  const cs = sc.cs;
  const m = sc.sc.mood;
  const tired = cs.look === 'tired' || cs.look === 'noEat';
  m.sad = tired;
  m.tired = tired;
  sc.sc.st.sad = tired;
  const busy = sc.mode === 'walk';
  const tick = (every) => !busy && Math.floor(sc.time / every) !== Math.floor((sc.time - dt) / every);
  if (cs.look === 'sneezes' && tick(SNEEZE_EVERY)) {
    m.nod = 1;
    sc.addFx(sc.spot('nose'), { text: t('vx_sneeze'), color: '#2f6fb0', size: 18, vy: -30, life: 1.2 });
  }
  if (cs.look === 'shakesHead' && tick(HEADSHAKE_EVERY)) m.annoyed = 0.7;
  sc.signs.fleas?.update(sc.time);
  drip(sc, sc.signs.drip, TEAR_DRIP);
  drip(sc, sc.signs.tear, TEAR_DRIP * 0.5);
}
