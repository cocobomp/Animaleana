// Le décor d'une balade guidée : le ruisseau à passer à gué, et ses plantes. Rangé avec la séance.

import { hashString } from '../../sim/rng.js';
import { Grove } from '../models/grove.js';
import { brook } from './brook.js';

export class TrailScenery {
  /** game : la partie ; group : le décor de la séance, qui le libère à la fin. */
  constructor(game, group) {
    const { world } = game;
    Object.assign(this, { game, world, group, brooks: [] });
    // (les mêmes essences et la même neige que les bois d'ici ; sans l'atlas des arbres, pas de plantes)
    this.woods = world.grove ? new Grove({ season: world.season, capped: world.grove.capped }) : null;
    this.heightAt = (x, z) => world.heightAt(x, z);
    world.brooks = this.brooks;
  }

  isFree(x, z, margin) {
    const { world } = this;
    return !world.isWater(x, z) && !world.colliders.some((c) => Math.abs(x - c.x) < c.hw + margin && Math.abs(z - c.z) < c.hd + margin);
  }

  /** Un ruisseau en travers de l'étape a → b ; rend son gué { x, z, dir }. */
  addBrook(a, b) {
    const { world, heightAt } = this;
    const stream = brook({ heightAt, isFree: (x, z, margin) => this.isFree(x, z, margin) }, a, b, hashString(`${world.placeId}:${a.x}:${b.z}`));
    this.brooks.push(stream);
    this.group.add(stream.group);
    const color = world.bladeColor && ((spot) => world.bladeColor(spot.x, spot.z));
    this.woods?.plant('hedge', stream.sedge.map((p) => ({ ...p, species: 'tallGrass' })), undefined, color?.(stream.ford));
    this.woods?.plant('hedge', stream.willows);
    return stream.ford;
  }

  /** Tout est posé : les plantes poussent. */
  grow() {
    if (!this.woods?.kinds.size) return;
    this.woods.grow();
    this.group.add(this.woods.group);
  }

  /** Avant chaque image : les plantes proches ont plus de détails. */
  frame() {
    this.woods?.frame(this.game.camera);
  }

  dispose() {
    if (this.world.brooks === this.brooks) this.world.brooks = [];
  }
}
