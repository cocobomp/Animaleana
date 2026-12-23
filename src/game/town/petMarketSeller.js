// 👋 La vendeuse de la grande animalerie : à côté des paniers, elle te dit bonjour de la main quand tu entres. Elle
// respire et te suit des yeux comme celles des autres boutiques (Interiors.sellerLooks). On n'a pas besoin d'elle pour acheter.

import { buildAvatar, poseAvatar } from '../models/avatarModel.js';
import { FLOOR, SELLER } from './petMarketPlan.js';

const HELLO = { wait: 0.25, up: 0.35, wave: 1.7, down: 0.5, pace: 9 }; // (s ; pace : va-et-vient de la main, rad/s)
const DONE = HELLO.up + HELLO.wave + HELLO.down; // (le salut est fini)
const REST = { arm: -0.12, elbow: -0.35 };

const ease = (k) => k * k * (3 - 2 * k);

/** De combien le bras est levé, t s après le début du salut (0 à 1). */
function raised(t) {
  const { up, wave, down } = HELLO;
  if (t < up) return ease(Math.max(0, t / up));
  if (t < up + wave) return 1;
  return ease(Math.max(0, 1 - (t - up - wave) / down));
}

/** { avatar, update(dt), greet() }. */
export function marketSeller() {
  const avatar = buildAvatar({ skin: 0xe3b08c, hair: 0x5a3520, hairStyle: 'long', top: 0x3f7a74, bottom: 0x3a4152, shoes: 0x4a372a, hat: false, body: 'woman' });
  poseAvatar(avatar, 'stand');
  avatar.root.position.set(SELLER.at[0], FLOOR, SELLER.at[1]);
  avatar.root.rotation.y = SELLER.turn;
  let since = DONE;

  function update(dt) {
    since = Math.min(DONE, since + dt);
    const k = raised(since);
    const wave = Math.sin(since * HELLO.pace) * k;
    avatar.arms[0].rotation.set(REST.arm, 0, 0.08);
    avatar.arms[1].rotation.set(REST.arm * (1 - k), 0, -0.08 - 2.25 * k);
    avatar.elbows[1].rotation.set(REST.elbow * (1 - k), 0, -0.45 * k + wave * 0.38);
    avatar.torso.rotation.z = -0.05 * k;
    avatar.head.rotation.z = 0.1 * k;
  }

  update(0);
  return { avatar, update, greet: () => { since = -HELLO.wait; } };
}
