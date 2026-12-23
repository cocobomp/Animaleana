// 👋 La vendeuse de la grande animalerie : à côté des paniers, elle te dit bonjour de la main quand tu entres, puis te
// suit des yeux. Elle respire ; rien d'autre : on n'a pas besoin d'elle pour acheter.

import { buildAvatar, poseAvatar } from '../models/avatarModel.js';
import { FLOOR, SELLER } from './petMarketPlan.js';

const HELLO = { up: 0.35, wave: 1.7, down: 0.5, pace: 9 }; // (s ; pace : va-et-vient de la main, rad/s)
const DONE = HELLO.up + HELLO.wave + HELLO.down; // (le salut est fini)
const LOOK = { yaw: 0.9, rate: 4 }; // (rad : elle ne se dévisse pas la tête ; vivacité)
const REST = { arm: -0.12, elbow: -0.35 };

const ease = (k) => k * k * (3 - 2 * k);

/** De combien le bras est levé, t s après le début du salut (0 à 1). */
function raised(t) {
  const { up, wave, down } = HELLO;
  if (t < up) return ease(Math.max(0, t / up));
  if (t < up + wave) return 1;
  return ease(Math.max(0, 1 - (t - up - wave) / down));
}

export function marketSeller() {
  const avatar = buildAvatar({ skin: 0xe3b08c, hair: 0x5a3520, hairStyle: 'long', top: 0x3f7a74, bottom: 0x3a4152, shoes: 0x4a372a, hat: false, body: 'woman' });
  poseAvatar(avatar, 'stand');
  avatar.root.position.set(SELLER.at[0], FLOOR, SELLER.at[1]);
  avatar.root.rotation.y = SELLER.turn;
  let [t, since, yaw] = [0, DONE, 0];

  function arms() {
    const k = raised(since);
    const wave = Math.sin(since * HELLO.pace) * k;
    avatar.arms[0].rotation.set(REST.arm, 0, 0.08);
    avatar.arms[1].rotation.set(REST.arm * (1 - k), 0, -0.08 - 2.25 * k);
    avatar.elbows[1]?.rotation.set(REST.elbow * (1 - k), 0, -0.45 * k + wave * 0.38);
    avatar.torso.rotation.z = -0.05 * k;
  }

  /** at : où est la joueuse ({ x, z }, repère du bâtiment). */
  function update(dt, at) {
    t += dt;
    since += dt;
    const want = Math.atan2(at.x - SELLER.at[0], at.z - SELLER.at[1]) - SELLER.turn;
    const turn = Math.atan2(Math.sin(want), Math.cos(want));
    const seen = Math.max(-LOOK.yaw, Math.min(LOOK.yaw, turn));
    yaw += (seen - yaw) * Math.min(1, dt * LOOK.rate);
    avatar.head.rotation.set(Math.sin(t * 0.9) * 0.02, yaw, raised(since) * 0.1);
    avatar.torso.rotation.x = Math.sin(t * 1.5) * 0.012;
    arms();
  }

  update(0, { x: 0, z: 5 });
  return { root: avatar.root, avatar, update, greet: () => { since = -0.25; } };
}
