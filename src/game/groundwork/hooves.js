// Les sabots du cheval travaillé à pied : leur bruit, et un peu d'herbe et de terre qui volent au trot et au galop (le
// sable, la terre et la neige : src/game/groundTracks.js le fait déjà). Lu juste après son animation (HorseSteps.landed).
import { inShowground } from '../../sim/activities.js';
import { reducedMotion } from '../../ui/dom.js';
import { audio } from '../audio.js';
import { enclosure, inside } from '../nav.js';

const HOOF_SIDE = 0.18;
const HOOF_FRONT = 0.55;
const SOUND_EVERY = 0.07; // (s) deux sabots en même temps au trot : un seul bruit
const PUFFS = { walk: 0, trot: 1, canter: 2 };
const FORCE = { walk: 0.5, trot: 0.6, canter: 0.85 };
const WET = new Set(['rain', 'storm', 'snow']);

/** Le sol sous lui. */
export function groundAt(game, x, z) {
  const w = game.world;
  if (w.snowy) return 'snow';
  const pad = game.isHome && enclosure('paddock');
  if (inShowground(x, z) || (pad && inside(pad, x, z))) return 'sand';
  return (w.dirtAt?.(x, z) ?? 0) > 0.5 ? 'dirt' : 'grass';
}

export class Hooves {
  constructor(game) {
    this.game = game;
    this.quiet = 0;
  }

  update(dt, e, gait) {
    this.quiet -= dt;
    const landed = e.model?.steps?.landed;
    if (!landed?.length || gait === 'halt') return;
    const surface = groundAt(this.game, e.position.x, e.position.z);
    if (this.quiet <= 0) {
      this.quiet = SOUND_EVERY;
      audio.hoof({ surface, gait: gait === 'canter' ? 'gallop' : gait, front: landed[0] < 2, scale: e.scale });
    }
    if (surface !== 'grass' || reducedMotion() || WET.has(this.game.weather)) return;
    for (const leg of landed) for (let i = 0; i < PUFFS[gait]; i++) this.puff(e, leg, FORCE[gait]);
  }

  /** Retombé d'un saut : les quatre sabots, et la poussière qui vole. */
  land(e) {
    const surface = groundAt(this.game, e.position.x, e.position.z);
    audio.hoof({ surface, gait: 'gallop', front: true, scale: e.scale });
    if (surface !== 'grass' || reducedMotion() || WET.has(this.game.weather)) return;
    for (let leg = 0; leg < 4; leg++) this.puff(e, leg, FORCE.canter);
  }

  puff(e, leg, force) {
    const s = e.scale ?? 1;
    const side = (leg % 2 === 0 ? 1 : -1) * HOOF_SIDE * s;
    const front = (leg < 2 ? 1 : -1) * HOOF_FRONT * s;
    const sin = Math.sin(e.heading);
    const cos = Math.cos(e.heading);
    const x = e.position.x + sin * front + cos * side;
    const z = e.position.z + cos * front - sin * side;
    this.game.rideFeel.dust.add({ x, y: this.game.world.heightAt(x, z), z, heading: e.heading, surface: 'grass', force: force * Math.max(0.6, s), speed: e.speed * 0.5 });
  }
}
