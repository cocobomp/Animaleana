// 🐔 Le poulailler dans le monde 3D : les vraies poules et le coq (createHen, src/game/models/henReal.js) qui se
// promènent dans son petit enclos, picorent, regardent autour d'elles ; la nuit, elles sont rentrées dans la cabane.
// Le temps du poulailler passe ici (tickHens, src/sim/hens.js : besoins qui baissent, ponte du matin), elles
// caquettent quand on est près d'elles, et la porte de l'enclos ouvre la fiche du poulailler (src/ui/coop.js).
//
// Branché par Structures.spawn (attach, pour chaque poulailler du lieu) et Game.frame (update).

import * as THREE from 'three';
import { t } from '../i18n.js';
import { createHen } from './models/henReal.js';
import { RUN, litterY } from './models/coop.js';
import { cluck } from './henVoice.js';
import { tickHens, henMood, wellBeing, HEN_KINDS } from '../sim/hens.js';
import { doorOf } from '../sim/construction.js';
import { isNight } from '../sim/time.js';
import { seeded } from '../sim/rng.js';

/** Le temps du poulailler avance toutes les SIM_EVERY secondes (réelles). */
const SIM_EVERY = 2;
/** On les entend jusqu'à HEAR_DIST mètres ; un caquètement toutes les CLUCK_MIN à CLUCK_MIN + CLUCK_SPREAD s. */
const HEAR_DIST = 12;
const CLUCK_MIN = 5;
const CLUCK_SPREAD = 7;
/** Marge entre une poule et la clôture (m). */
const EDGE = 0.25;
/** Chaque poule a sa voix : un peu plus haut ou plus bas. */
const PITCH_SPREAD = 0.16;
/** Calmes (contentes) : elles picorent plus qu'elles ne marchent. */
const CALM = { happy: 0.6, ok: 0.5, sad: 0.35 };

export class HenHouse {
  constructor(game) {
    this.game = game;
    this.pens = new Map(); // id du poulailler → { s, group, pen, hens: Map(id de la poule → groupe), keep }
    this.simAcc = 0;
    this.cluckIn = CLUCK_MIN;
  }

  get profile() {
    return this.game.profile;
  }

  /** Le poulailler (la construction) de ce lieu, ou null. */
  coopHere() {
    const p = this.profile;
    return (p?.structures ?? []).find((s) => s.type === 'coop' && s.place === p.place) ?? null;
  }

  /** A-t-on construit un poulailler (n'importe où) ? */
  hasCoop() {
    return (this.profile?.structures ?? []).some((s) => s.type === 'coop');
  }

  /**
   * Un poulailler vient d'être posé dans le monde (Structures.spawn) : sa porte (le bouton d'action) et son enclos de
   * poules. Les poules vivent hors du groupe du bâtiment (il est jeté à chaque reconstruction, matières comprises),
   * dans un groupe à elles qui suit sa place et son orientation.
   */
  attach(s, group) {
    const w = this.game.world;
    this.drop(s.id);
    const pen = new THREE.Group();
    pen.position.copy(group.position);
    pen.rotation.y = group.rotation.y;
    w.group.add(pen);
    this.pens.set(s.id, { s, group, pen, hens: new Map(), keep: [] });
    w.interactables.push({ kind: 'coop', icon: '🐔', label: () => t('hen_coopDoor'), run: () => this.open(), ...doorOf(s), structure: s.id });
    this.syncFlock();
  }

  /** Enlève l'enclos de ce poulailler (démoli, déplacé, lieu quitté) et libère ses poules. */
  drop(id) {
    const it = this.pens.get(id);
    if (!it) return;
    it.pen.parent?.remove(it.pen);
    for (const g of it.hens.values()) g.userData.dispose?.();
    for (const m of it.keep) m.dispose?.();
    this.pens.delete(id);
  }

  /** Ouvre la fiche du poulailler. */
  open() {
    this.game.ui.openCoop?.();
  }

  /** Les poules de la partie dans chaque enclos : on ajoute celles qui manquent, on enlève les parties. */
  syncFlock() {
    const flock = this.profile?.hens?.flock ?? [];
    for (const it of this.pens.values()) {
      for (const [id, g] of it.hens) {
        if (flock.some((h) => h.id === id)) continue;
        it.pen.remove(g);
        it.hens.delete(id);
        releaseHen(it, g);
      }
      for (const [i, h] of flock.entries()) {
        if (!it.hens.has(h.id)) this.spawnHen(it, h, i);
      }
    }
  }

  /** Une poule de la partie dans l'enclos (rien si son modèle n'est pas encore chargé : on réessaiera). */
  spawnHen(it, hen, i) {
    const mood = henMood(wellBeing(this.profile.hens));
    const r = seeded(`hen|${hen.id}`); // (sa voix, sa place de départ, ses promenades)
    const g = createHen({
      rooster: !!HEN_KINDS[hen.kind]?.rooster,
      coat: hen.kind === 'blanche' ? 'blanche' : 'rousse',
      area: { x0: RUN.x0 + EDGE, x1: RUN.x1 - EDGE, z0: RUN.z0 + EDGE, z1: RUN.z1 - EDGE },
      rand: r,
      calm: CALM[mood],
      keep: (m) => it.keep.push(m),
    });
    if (!g) return;
    // (chacune part d'un coin différent de l'enclos : sinon elles sortaient toutes du même point)
    const body = g.children[0];
    body.position.set(RUN.x0 + EDGE + ((i * 0.37 + r()) % 1) * (RUN.x1 - RUN.x0 - 2 * EDGE), 0, RUN.z0 + EDGE + r() * (RUN.z1 - RUN.z0 - 2 * EDGE));
    g.userData.pitch = 1 + (r() - 0.5) * PITCH_SPREAD;
    g.userData.rooster = !!HEN_KINDS[hen.kind]?.rooster;
    it.pen.add(g);
    it.hens.set(hen.id, g);
  }

  /** Enlève les enclos dont le poulailler n'est plus dans ce monde (démoli, autre lieu, monde reconstruit). */
  prune() {
    const w = this.game.world;
    for (const [id, it] of this.pens) {
      const live = this.game.structures?.items?.get(id)?.group === it.group && it.pen.parent === w?.group;
      if (!live) this.drop(id);
    }
  }

  /** Une image : le temps du poulailler, les poules (cachées la nuit), leurs caquètements. */
  update(dt) {
    const p = this.profile;
    if (!p?.hens) return;
    this.simAcc += dt;
    if (this.simAcc >= SIM_EVERY) {
      this.simAcc = 0;
      this.tick();
    }
    this.prune();
    if (!this.pens.size) return;
    const night = isNight(p.clock ?? 0, this.game.sun);
    for (const it of this.pens.values()) {
      if (it.hens.size < p.hens.flock.length) this.syncFlock();
      it.pen.visible = !night;
      if (night) continue;
      for (const g of it.hens.values()) {
        g.userData.step?.(dt);
        const at = g.children[0].position;
        at.y = litterY(at.x, at.z);
      }
    }
    if (!night) this.chatter(dt);
  }

  /** Le temps du poulailler (même sans poulailler à ce lieu : les œufs se pondent pendant qu'on voyage). */
  tick() {
    const p = this.profile;
    const laid = tickHens(p.hens, p.clock ?? 0);
    if (laid > 0 && this.near()) cluck('proud', { gain: this.hearGain() });
    if (laid > 0) this.game.emit?.('eggsLaid', laid);
  }

  /** Distance du joueur au plus proche enclos (m), ou Infinity. */
  distance() {
    const pp = this.game.player?.position;
    if (!pp) return Infinity;
    let best = Infinity;
    for (const it of this.pens.values()) best = Math.min(best, Math.hypot(it.pen.position.x - pp.x, it.pen.position.z - pp.z));
    return best;
  }

  near() {
    return this.distance() < HEAR_DIST;
  }

  hearGain() {
    return Math.max(0, 1 - this.distance() / HEAR_DIST);
  }

  /** De temps en temps, une poule caquette (le coq chante le matin) quand on est à portée d'oreille. */
  chatter(dt) {
    this.cluckIn -= dt;
    if (this.cluckIn > 0) return;
    this.cluckIn = CLUCK_MIN + Math.random() * CLUCK_SPREAD;
    if (!this.near()) return;
    const all = [...this.pens.values()].flatMap((it) => [...it.hens.values()]);
    if (!all.length) return;
    const g = all[Math.floor(Math.random() * all.length)];
    const morning = (this.game.hour ?? 12) < 10;
    cluck(g.userData.rooster && morning ? 'crow' : 'calm', { gain: this.hearGain(), pitch: g.userData.pitch ?? 1 });
  }
}

/** Libère une poule retirée de son enclos : ses gestes, et ses matières (plus gardées par l'enclos). */
function releaseHen(it, g) {
  g.userData.dispose?.();
  const mats = new Set();
  g.traverse((o) => {
    if (o.isMesh) mats.add(o.material);
  });
  it.keep = it.keep.filter((m) => !mats.has(m));
  for (const m of mats) m.dispose?.();
}
