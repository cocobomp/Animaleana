// 👋 La vendeuse de la grande animalerie : à côté des paniers, elle te dit bonjour de la main quand tu entres. Elle
// respire et te suit des yeux comme celles des autres boutiques (avatarSeller.js, keepShop). On n'a pas besoin d'elle
// pour acheter.

import { HelloWave } from '../helloWave.js';
import { buildAvatar, poseAvatar } from '../models/avatarModel.js';
import { FLOOR, SELLER } from './petMarketPlan.js';

const WELCOME = { delay: 0.35, seconds: 2.3 };

/** { avatar, hello, greet() }. */
export function marketSeller() {
  const avatar = buildAvatar({ skin: 0xe3b08c, hair: 0x5a3520, hairStyle: 'long', top: 0x3f7a74, bottom: 0x3a4152, shoes: 0x4a372a, hat: false, body: 'woman', wear: 0x3f7a74 });
  poseAvatar(avatar, 'stand');
  avatar.root.position.set(SELLER.at[0], FLOOR, SELLER.at[1]);
  avatar.root.rotation.y = SELLER.turn;
  const hello = new HelloWave();
  return { avatar, hello, greet: () => hello.greet(WELCOME) };
}
