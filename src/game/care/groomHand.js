// Notre main sur les outils du pansage et du bain (groomTools.js) : elle prend l'outil choisi, il suit le doigt contre la
// robe, et le bras vient de nous. Une seule main pour tous les outils d'un soin.

import * as THREE from 'three';

import { FAR_SLEEVE } from './handSleeve.js';
import { aimForearm, armDir } from './holding.js';
import { petHand } from './petHand.js';
import { HELD } from './realHand.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PALM_DOWN = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), Math.PI);
/** Où est la main sur chaque outil (repère de l'outil), et comment elle se ferme. */
const GRIPS = {
  curry: { at: [-0.006, 0.042, 0], pose: { curl: 0.26, thumb: 0.2 } },
  brush: { at: [-0.012, 0.0635, 0.004], pose: { curl: 0.5, thumb: 0.8 } },
  sponge: { at: [-0.008, 0.058, 0], pose: { curl: 0.42, thumb: 0.6, spread: 0.4 } },
  comb: { at: [-0.034, 0.062, 0], pose: { curl: 0.66, thumb: 1 } },
  pick: { pose: { curl: 0.82, thumb: 0.95 } },
};
const WRIST = 1.3; // (rad : le bras vient d'en bas à droite, la main est à plat sur la robe)
const ARM = 0.5; // (m : l'épaule, loin dans la direction du bras)
const FOLLOW = 25; // (vitesse : l'outil rattrape le doigt)
const GAP = { press: 0.004, hover: 0.04 }; // (m au-dessus du poil)
const IN_AIR = 0.8; // (hors de lui : part du chemin entre la caméra et lui)
/** Quand on frotte : de petits ronds (tours en rad/s, rayon en m, et la main tourne un peu, rad). */
const RUB = { speed: 9, reach: 0.009, twist: 0.1 };

/** Les doigts vers le haut de l'image, un peu à gauche et loin de nous : là où va un bras qui vient d'en bas à droite. */
function fingersAlong(camera, normal) {
  const dir = v3(-0.42, 1, -0.6).applyQuaternion(camera.quaternion);
  return dir.addScaledVector(normal, -dir.dot(normal)).normalize();
}

/** Le poing autour d'un manche, le pouce loin du crochet : on voit le dos de la main. */
function gripBar(hand, { at, axis }) {
  const [z, x] = [axis.clone().negate(), v3(0, 0, -1)];
  const y = v3().crossVectors(z, x);
  hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  hand.position.copy(at).addScaledVector(x, -HELD.x).addScaledVector(y, -HELD.y);
}

export class GroomHand {
  /** sc : la scène ; colors : la peau et la manche ; shoulder(at) : l'épaule (repère monde), pour une main posée en at. */
  constructor(keep, sc, { colors, forearm = 0, shoulder = (at) => at.clone().addScaledVector(armDir(sc), ARM) }) {
    this.hand = petHand(keep, { ...colors, forearm, fade: FAR_SLEEVE });
    this.sc = sc;
    this.shoulder = shoulder;
  }

  /** Prend cet outil (rien si on l'a déjà). */
  take(tool) {
    if (this.hand.parent === tool) return;
    const { at, pose } = GRIPS[tool.userData.kind];
    tool.add(this.hand);
    this.hand.userData.pose(pose);
    if (tool.userData.bar) return gripBar(this.hand, tool.userData.bar);
    this.hand.position.set(...at);
    this.hand.quaternion.copy(PALM_DOWN);
  }

  /** L'outil sous le doigt (x, y dans l'image) : contre sa robe, ou en l'air devant lui. rub : voir hold. */
  follow(tool, { x, y, down }, { rub = null, gap = GAP } = {}, dt = 0) {
    const { sc } = this;
    const hit = sc.pickAnimal(x, y);
    const point = hit?.point ?? sc.pointAtDepth(x, y, sc.camera.position.distanceTo(sc.camTarget) * IN_AIR);
    const normal = hit?.normal ?? sc.camera.position.clone().sub(point).normalize();
    this.hold(tool, { point, normal, gap: down ? gap.press : gap.hover, rub: down ? rub : null }, dt);
  }

  /**
   * L'outil posé là : point et normal d'une surface, gap (m) au-dessus. rub : le temps (s) pendant qu'on frotte en rond.
   * lean : il penche dans le sens du geste (rad).
   */
  hold(tool, { point, normal, gap = 0, rub = null, lean = 0 }, dt) {
    this.take(tool);
    const x = fingersAlong(this.sc.camera, normal);
    const z = v3().crossVectors(x, normal);
    const at = point.clone().addScaledVector(normal, gap);
    const phase = rub === null ? 0 : rub * RUB.speed;
    if (rub !== null) at.addScaledVector(x, Math.cos(phase) * RUB.reach).addScaledVector(z, Math.sin(phase) * RUB.reach);
    tool.position.lerp(at, tool.visible ? Math.min(1, dt * FOLLOW) : 1);
    tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, normal, z));
    tool.rotateY(lean + (rub === null ? 0 : Math.sin(phase) * RUB.twist));
    tool.visible = true;
    tool.updateMatrixWorld(true);
    aimForearm(this.hand, this.shoulder(tool.position), WRIST);
  }
}
