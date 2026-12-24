// 🚶 Les gens de la petite ville : quelques passants tous différents qui se promènent, s'arrêtent devant une vitrine ou un
// étal, s'assoient au café ; deux ont leur chien. Ils s'écartent pour te laisser passer, et parfois l'un te parle.

import { mulberry32 } from '../../sim/rng.js';
import { preloadModels } from '../assets.js';
import { isHigh } from '../gfx.js';
import { WEAR_COLORS } from '../models/avatarCast.js';
import { FolkDog } from './folkDog.js';
import { TownTalk } from './TownTalk.js';
import { SEATS, STOPS, WAYS } from './townWays.js';
import { Walker } from './walker.js';

// Qui : personnage, d'où il part, son chien, sa place assise ; isLight : en short ou jambes nues, pas là l'hiver. Les
// premiers sont là même sur un petit téléphone.
const FOLK = [
  { character: 'femme1', at: 'square', dog: { breed: 'cavalier', sex: 'f', colorIndex: 0, collar: 'green', lead: 0x3f6b52 } },
  { character: 'homme1', at: 'front', isLight: true },
  { character: 'femme2', at: 'middle', isLight: true },
  { character: 'homme3', seat: 1 },
  { character: 'homme2', at: 'upper', dog: { breed: 'labrador', sex: 'm', colorIndex: 1, collar: 'navy', lead: 0x35507a } },
  { character: 'femme3', seat: 0 },
  { character: 'garcon1', at: 'entry' },
  { character: 'fille1', at: 'gate' },
];
const COUNT = { low: 6, high: 8 };
const WEAR_STEP = 2; // (deux passants n'ont pas la même couleur : neuf couleurs, huit passants)
const STOP = { chance: 0.55, min: 4, more: 6 }; // part des carrefours où l'on s'arrête ; secondes
export const SPREAD = 0.55; // (m) : on ne marche pas tous sur la même ligne
const ROOM = 0.78; // (m) : ils s'écartent devant elle
const PET_ROOM = 0.62; // (m) : et devant ses chiens
const GREET_NEAR = 6; // (m) : assis, on lui fait coucou

/** Ceux qu'elle croise aujourd'hui (jamais son propre personnage). */
function folkOf(game) {
  const list = FOLK.filter((f) => f.character !== game.profile.avatar?.character && !(f.isLight && game.season === 'winter'));
  return list.slice(0, isHigh() ? COUNT.high : COUNT.low);
}

/** Pendant le trajet : leurs corps se chargent, ils sont prêts quand elle arrive. */
export const preloadFolk = (game) => preloadModels(folkOf(game).map((f) => `human_${f.character}`));

export class TownFolk {
  constructor(game) {
    this.game = game;
    this.rng = mulberry32((game.profile.clock | 0) + 7);
    this.people = folkOf(game).map((f, i) => this.add(f, i));
    this.talk = new TownTalk(game, this.people);
  }

  add({ character, at, seat, dog }, i) {
    const { game } = this;
    const wear = WEAR_COLORS[(i * WEAR_STEP + game.day) % WEAR_COLORS.length]; // (un autre haut chaque jour)
    const w = new Walker({ scene: game.scene, world: game.world, character, wear, seed: i + 1 });
    if (seat !== undefined) {
      w.sit({ ...SEATS[seat], floor: 0 });
      return w;
    }
    w.node = at;
    w.place(WAYS[at].x + this.off(), WAYS[at].z + this.off(), this.rng() * Math.PI * 2);
    w.rest = this.rng() * 3;
    if (dog) w.dog = new FolkDog(game, w, dog);
    return w;
  }

  off() {
    return (this.rng() - 0.5) * 2 * SPREAD;
  }

  /** Il repart : un arrêt près d'ici, ou le carrefour suivant (rarement celui d'où il vient). */
  next(w) {
    const here = WAYS[w.node];
    const stops = STOPS.filter((s) => s.by === w.node && s !== w.lastStop && !this.people.some((o) => o !== w && o.stopAt === s));
    if (stops.length && this.rng() < STOP.chance) {
      const stop = stops[Math.floor(this.rng() * stops.length)];
      w.lastStop = stop;
      w.stopAt = stop;
      w.walk([stop], () => { w.rest = STOP.min + this.rng() * STOP.more; });
      return;
    }
    const back = w.stopAt?.isApart ? [{ x: here.x, z: here.z }] : [];
    w.stopAt = null;
    const ways = here.to.filter((id) => id !== w.from);
    const id = (ways.length ? ways : here.to)[Math.floor(this.rng() * (ways.length || here.to.length))];
    w.from = w.node;
    w.node = id;
    w.walk([...back, { x: WAYS[id].x + this.off(), z: WAYS[id].z + this.off() }], () => { w.rest = this.rng() * 0.6; });
  }

  update(dt) {
    const g = this.game;
    this.ctx ??= { playerPos: g.player.position, night: false, entities: [], game: g };
    for (const w of this.people) {
      this.live(w, dt);
      w.update(dt);
      w.dog?.update(dt, this.ctx);
    }
    this.talk.update(dt);
  }

  live(w, dt) {
    if (w.seat) {
      this.hail(w, dt);
      return;
    }
    this.makeWay(w, this.game.player.position, { room: ROOM, dt });
    for (const e of this.game.entities.values()) if (!e.bagged) this.makeWay(w, e.position, { room: PET_ROOM, dt });
    if (w.isHeld || w.path.length) return;
    w.rest -= dt;
    if (w.stopAt) w.face(w.stopAt.look, dt);
    if (w.rest <= 0) this.next(w);
  }

  /** Assis : un petit coucou quand elle passe. */
  hail(w, dt) {
    w.hailIn = (w.hailIn ?? 3) - dt;
    if (w.hailIn > 0 || w.position.distanceTo(this.game.player.position) > GREET_NEAR) return;
    w.hailIn = 30;
    w.wave(2);
  }

  /** Quelqu'un passe en p : ils font un pas de côté (on ne traverse personne). */
  makeWay(w, p, { room, dt }) {
    const dx = w.position.x - p.x;
    const dz = w.position.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d >= room || d < 1e-3) return;
    const push = Math.min(room - d, dt * 2.4) / d;
    w.position.x += dx * push;
    w.position.z += dz * push;
    this.game.world.resolveCollisions(w.position, 0.3);
  }

  /** Tout le monde disparaît quand elle est dans une boutique (on ne les voit pas à travers les murs). */
  show(on) {
    for (const w of this.people) {
      w.root.visible = on;
      if (w.dog) w.dog.leash.mesh.visible = on;
      if (w.dog) w.dog.e.root.visible = on;
    }
  }

  onTap(raycaster) {
    return this.talk.onTap(raycaster);
  }

  dispose() {
    this.talk.dispose();
    for (const w of this.people) {
      w.dog?.dispose();
      w.dispose();
    }
    this.people = [];
  }
}
