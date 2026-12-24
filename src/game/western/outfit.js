// La tenue de l'épreuve : une selle western et un chapeau de cow-boy, prêtés si la cavalière ne porte pas déjà les siens.
// Rien n'est acheté ni enregistré : à la fin, elle retrouve sa selle et sa bombe.
//
// 🤠 Où brancher les nouvelles selles, brides et chapeaux de la boutique : tout objet de src/sim/gear.js dont la discipline
// est 'western' est reconnu ici comme « le sien » (isWestern) et reste porté, rien n'est prêté à sa place.
import { riderHelmet, sizeFor, GEAR } from '../../sim/gear.js';
import { cowboyHat } from './cowboyHat.js';
import { disposeTree } from './WesternArena.js';

const LENT_SADDLE = { item: 'saddleWestern', color: 'tan' };
const LENT_HAT = { item: 'helmet', color: 'brown' }; // (la place et la taille de la bombe ; le chapeau remplace sa coque)

export const isWestern = (worn) => GEAR[worn?.item]?.discipline === 'western';

export class WesternOutfit {
  constructor(game, entity) {
    this.game = game;
    this.entity = entity;
    const { data } = entity;
    if (!isWestern(data.gear?.saddle)) {
      entity.lentGear = { ...(data.gear ?? {}), saddle: { ...LENT_SADDLE, size: sizeFor(LENT_SADDLE.item, data) } };
      entity.applyGear();
      this.wasBareback = game.player.bareback;
      game.player.bareback = false;
      game.player.seat();
    }
    this.ownHat = isWestern(riderHelmet(game.profile));
    this.wearHat();
  }

  wearHat() {
    if (this.ownHat) return;
    const { player } = this.game;
    if (!this.hat) this.hat = cowboyHat();
    player.setHelmet(LENT_HAT);
    player.helmet.clear();
    player.helmet.userData.harness = [];
    player.helmet.add(this.hat);
    this.worn = player.helmet;
  }

  /** À chaque image : le chapeau reste (la bombe a pu être refaite), sans les sangles de la bombe. */
  update() {
    if (this.ownHat) return;
    const { player } = this.game;
    if (player.helmet !== this.worn) this.wearHat();
    if (player.helmetStraps) player.helmetStraps.visible = false;
  }

  remove() {
    const { player, profile } = this.game;
    if (this.entity.lentGear) {
      this.entity.lentGear = null;
      this.entity.applyGear();
      player.bareback = this.wasBareback;
      if (player.mount === this.entity) player.seat();
    }
    if (this.ownHat) return;
    this.hat?.removeFromParent();
    if (this.hat) disposeTree(this.hat);
    player.setHelmet(player.mount ? riderHelmet(profile) : null); // (à pied : pas de bombe)
  }
}
