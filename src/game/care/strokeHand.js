// 🤚 Notre main qui caresse un animal d'une scène (la rencontre, la naissance) : elle suit le doigt sur le poil, paume à
// plat, et dit combien de chemin elle a fait. Hors de l'animal, elle flotte juste devant, prête.

import * as THREE from 'three';

import { drawOver } from './drawOver.js';
import { keepFacing } from './facing.js';
import { petHand, shoulderFor } from './petHand.js';
import { aimHand, avatarHand } from './props.js';
import { own } from './petProps.js';

const V = () => new THREE.Vector3();
const FOLLOW = 16; // (elle rattrape le doigt vite, sans sauter)
const LIFT = { palm: 0.016, fur: 0.022 }; // (au-dessus de la peau : la paume, et le poil d'un animal d'un mètre)
const TILT = { min: 0.16, max: 0.42 }; // (le bras se relève au-dessus du poil : ni couché dedans, ni planté)
/** Le bras vient vers nous, jamais droit dans l'objectif (part vers la caméra au plus) : on verrait l'intérieur de la manche. */
const END_ON = 0.78;
const FINGERS = 0.05; // (ce sont les doigts qui caressent : la paume est un peu en arrière)
const HAND = { small: 0.45, grow: 1.05, big: 0.25, most: 1.35 };
/** La manche est retroussée (m d'avant-bras nu), puis s'efface au loin : un bras de trois mètres barrait l'image. */
const FOREARM = 0.15;
const FADE = { from: 0.3, to: 0.66 }; // (dès le poignet, on voyait l'intérieur de la manche)

/** Une main d'enfant de 12 cm ; plus petite sur un lapin (elle le cacherait tout entier), à peine plus grande sur un cheval. */
const handSize = (len) => (len < 1 ? Math.max(HAND.small, 1 - (1 - len) * HAND.grow) : Math.min(HAND.most, 1 + (len - 1) * HAND.big));

/** La manche se fond dans l'image, du coude vers nous. */
function fadeSleeve(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vArm;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArm = -position.x;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vArm;')
    .replace('#include <alphatest_fragment>', `diffuseColor.a *= 1.0 - smoothstep(${FADE.from.toFixed(2)}, ${FADE.to.toFixed(2)}, vArm);\n#include <alphatest_fragment>`);
}

/** Les matières de la main : dessinées par-dessus ce qu'elle tient (over), la manche en fondu. */
function dress(mat, over) {
  const isSkin = mat.isMeshPhysicalMaterial || mat.roughness < 0.5; // (la peau, les ongles)
  mat.transparent = !isSkin;
  mat.onBeforeCompile = (sh) => {
    drawOver(sh, over);
    if (!isSkin) fadeSleeve(sh);
  };
  mat.customProgramCacheKey = () => `stroke-hand-v2${isSkin ? '-skin' : '-sleeve'}`;
}

export class StrokeHand {
  constructor(stage, len = 1) {
    this.stage = stage;
    this.keep = own();
    this.size = handSize(len);
    this.lift = LIFT.palm * this.size + LIFT.fur * Math.min(1, len);
    this.hand = petHand(this.keep, { ...avatarHand(stage.game?.profile), size: this.size, forearm: FOREARM });
    this.hand.userData.pose({ curl: 0.1, thumb: 0.1, spread: 0.15 });
    this.over = { value: 0 }; // (m : la serviette qu'elle tient se dessine par-dessus le petit, et elle par-dessus)
    const mats = new Set();
    this.hand.traverse((m) => {
      if (!m.isMesh) return;
      mats.add(m.material);
      if (!m.material.isMeshPhysicalMaterial && m.material.roughness >= 0.5) m.castShadow = false;
    });
    for (const mat of mats) dress(mat, this.over);
    this.hand.visible = false;
    this.pos = V();
    this.normal = new THREE.Vector3(0, 1, 0);
    this.arm = V();
    this.path = 0;
    stage.scene.add(this.hand);
  }

  show(on) {
    this.hand.visible = on;
  }

  /** Posée en at (monde) sur une peau tournée vers normal. now : sans glisser. */
  put(at, normal = null, dt = 1, now = false) {
    const k = now || !this.hand.visible ? 1 : Math.min(1, dt * FOLLOW);
    this.pos.lerp(at.clone().addScaledVector(normal ?? this.normal, this.lift), k);
    if (normal) this.normal.lerp(normal, now ? 1 : Math.min(1, dt * 9)).normalize();
    this.hand.visible = true;
    this.reach(k);
    this.hand.position.copy(this.pos).addScaledVector(this.arm, FINGERS * this.size);
    aimHand(this.hand, this.hand.position, this.pos, false, this.normal);
  }

  /** Le bras, de la main vers notre épaule : à peine relevé au-dessus du poil, vu de côté. k : la part du chemin faite. */
  reach(k) {
    const n = this.normal;
    const toUs = this.stage.camera.position.clone().sub(this.pos).normalize();
    const arm = shoulderFor(this.stage, this.pos).sub(this.pos).normalize();
    const side = arm.clone().addScaledVector(toUs, -arm.dot(toUs)).normalize(); // (en bas à droite de l'image)
    const up = Math.max(TILT.min, Math.min(TILT.max, arm.dot(n)));
    arm.addScaledVector(n, -arm.dot(n)).normalize().multiplyScalar(Math.sqrt(1 - up * up)).addScaledVector(n, up);
    arm.addScaledVector(side, Math.max(0, (arm.dot(toUs) - END_ON) / (1 - END_ON))).normalize();
    this.arm.lerp(keepFacing(arm, toUs, { max: END_ON }), k).normalize();
  }

  dispose() {
    this.stage.scene.remove(this.hand);
    this.keep.dispose();
  }
}
