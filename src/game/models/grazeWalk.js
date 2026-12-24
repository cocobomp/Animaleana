// Marcher la tête dans l'herbe : l'allure mène les membres, le clip qui broute mène l'encolure et la tête. On joue
// ensemble l'allure entière et un clip réduit à ces os-là ; le mixeur fait la moyenne pondérée, os par os.

import * as THREE from 'three';

/** Part de la pose qui broute dans l'encolure, au plus (le reste vient du pas : la tête balance encore). */
const SHARE = 0.86;
/** Vitesse à laquelle la tête descend, puis se relève (par seconde). */
const DOWN = 1.6;
const UP = 2.2;

const smooth = (k) => k * k * (3 - 2 * k);

/** Clip réduit aux os dont le nom passe le filtre. */
export function partialClip(clip, filter) {
  return new THREE.AnimationClip(`${clip.name}_encolure`, clip.duration, clip.tracks.filter((t) => filter.test(t.name)));
}

export class GrazeNeck {
  /** clip : la bête qui broute ; filter : noms des os de l'encolure et de la tête. */
  constructor(mixer, clip, filter) {
    this.action = mixer.clipAction(partialClip(clip, filter));
    this.action.play();
    this.action.setEffectiveWeight(0);
    this.k = 0;
  }

  /** À appeler avant mixer.update. isOn : elle avance en broutant ; low : part de la pose qui broute sur place (0 à 1). */
  update(dt, isOn, low = 0) {
    // (elle broutait déjà : la tête reste en bas quand les membres partent)
    this.k = isOn ? Math.min(1, Math.max(this.k, low) + dt * DOWN) : Math.max(0, this.k - dt * UP);
    const share = SHARE * smooth(this.k);
    this.action.setEffectiveWeight(share / (1 - share));
  }
}
