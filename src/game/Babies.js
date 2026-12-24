// 🍼 Les petits dans la ferme : présenter deux animaux, la maman qui attend (son ventre), puis qui va se coucher dans son
// nid et ATTEND la joueuse (message avec un son, bouton « J'y vais », pastille qui reste), et l'arrivée des petits.
// Les règles : src/sim/babies.js. Les scènes en 3D : src/ui/babiesMeet.js et src/ui/babiesBirth.js. Le nid : nest.js.

import {
  bellyOf, drawLitter, expectBabies, isCuddling, meetBlock, realMinutes, settleWait, waitView, welcomeLitter,
} from '../sim/babies.js';
import { isFoster } from '../sim/openDay.js';
import { SPECIES } from '../sim/species.js';
import { WISH } from '../sim/horseWish.js';
import { addStat } from '../sim/profile.js';
import { BabiesCall } from '../ui/babiesCall.js';
import { runBirth } from '../ui/babiesBirth.js';
import { runMeeting } from '../ui/babiesMeet.js';
import { t } from '../i18n.js';
import { audio } from './audio.js';
import { layNest } from './nest.js';
import { liesWithBabies, snuggleUp, wakeUp } from './snuggle.js';

/** La bulle 🍼 au-dessus d'une maman prête (comme « il te demande », src/sim/horseWish.js) : la toucher, ou le gros bouton, y va. */
const BIRTH_WISH = Object.freeze({ id: 'birth', icon: '🍼', task: 'birth' });
const HEARTS = 4;
const BESIDE = 1.5; // (m, au-delà de son corps : à portée de main, le gros bouton remplace la pastille ; Game.js, updateFocus)
const NEAR_MUM = 0.5; // (m : les nouveau-nés arrivent contre leur mère)

export class Babies {
  constructor(game) {
    this.game = game;
    this.nests = new Map(); // id de la maman → son nid dans la ferme
    this.call = null;
  }

  get clock() {
    return this.game.profile.clock;
  }

  /** Les partenaires possibles ici, chacun avec ce qu'il manque (ou null : on peut les présenter). */
  partners(a) {
    const { profile } = this.game;
    if (a.client || a.guest || isFoster(a)) return [];
    return this.game.animalsHere()
      .filter((b) => b.id !== a.id && !b.client && !b.guest && !isFoster(b) && b.species === a.species && b.sex !== a.sex)
      .map((b) => ({ b, block: meetBlock(a, b, { profile, clock: this.clock }) }));
  }

  /** De vraies minutes, au rythme choisi dans les réglages. */
  minutes(gameMinutes) {
    return realMinutes(gameMinutes, this.game.profile.settings?.timeSpeed);
  }

  /** Combien de petits au plus d'habitude (quand il y a la place). */
  usualMost(species) {
    return SPECIES[species].litter[1];
  }

  /** L'attente d'une maman, pour l'écran : { k, left, ready, nesting, minutes }, ou null. */
  wait(a) {
    const w = waitView(a, this.clock);
    return w && { ...w, minutes: this.minutes(w.left) };
  }

  /** « Présenter » : la rencontre, puis elle attend des petits. Fermée avec ✕ : rien ne change. */
  async meet(a, b) {
    const g = this.game;
    if (meetBlock(a, b, { profile: g.profile, clock: this.clock })) return null;
    g.ui.closePanel();
    const done = await runMeeting(g.ui, a, b);
    if (!done || meetBlock(a, b, { profile: g.profile, clock: this.clock })) return null;
    const mother = expectBabies(a, b, this.clock);
    for (const x of [a, b]) g.entities.get(x.id)?.emit('💕', HEARTS);
    g.save();
    g.emit('expecting', mother);
    return mother;
  }

  /** Les mamans qui attendent la joueuse ici. */
  waiting() {
    return this.game.animalsHere().filter((a) => a.pregnant && waitView(a, this.clock)?.ready);
  }

  /** Deux fois par seconde : le ventre, le nid des mamans prêtes, le message et la pastille. */
  tick() {
    const g = this.game;
    for (const a of g.profile.animals) if (a.pregnant) settleWait(a, this.clock);
    for (const e of g.entities.values()) this.roundUp(e);
    if (g.town?.active) return; // (🏘️ pas de nid sur les pavés : on les retrouve à la ferme)
    const ready = this.waiting();
    const cuddling = g.animalsHere().filter((a) => liesWithBabies(a.species) && !a.following && isCuddling(a, this.clock));
    for (const a of [...ready, ...cuddling]) this.toNest(a);
    for (const id of [...this.nests.keys()]) if (![...ready, ...cuddling].some((a) => a.id === id)) this.leaveNest(id);
    for (const a of cuddling) this.cuddle(a);
    const calling = this.isFree() ? ready : [];
    for (const [id, { entity: e }] of this.nests) e.wish = calling.some((a) => a.id === id) && this.isNear(e) ? BIRTH_WISH : null;
    this.call ??= new BabiesCall(g.ui, { go: (a) => this.go(a) });
    const first = g.entities.get(calling[0]?.id);
    this.call.update(calling, { isBeside: this.isNear(first, (first?.radius ?? 0) + BESIDE) });
  }

  /** Le joueur est-il près d'elle ? (sa bulle, comme celle d'un cheval qui demande quelque chose) */
  isNear(e, within = WISH.near) {
    const p = this.game.player?.position;
    return !!p && !!e && Math.hypot(p.x - e.position.x, p.z - e.position.z) < within;
  }

  /** Le ventre d'une maman dans la ferme ; couchée dans son nid, il s'étale. */
  roundUp(e) {
    e.belly = e.data?.pregnant ? bellyOf(e.data, this.clock) : 0;
    e.model?.setBelly?.(e.belly, !!e.nest?.there);
  }

  /** Ni soin, ni fenêtre, ni activité, ni voyage : on peut l'appeler. */
  isFree() {
    const g = this.game;
    return !g.ui.isBlocking?.() && !g.ui.minigameOpen && !g.activities?.active && !g.tripFlow?.active;
  }

  /** Elle va se coucher dans son nid, et n'en bouge plus. */
  toNest(a) {
    const e = this.game.entities.get(a.id);
    if (!e) return;
    if (this.nests.get(a.id)?.entity === e) return this.stay(a);
    this.leaveNest(a.id);
    a.following = false;
    this.nests.set(a.id, layNest(this.game, e));
  }

  /** « Suis-moi », la laisse : pas maintenant, elle reste couchée. */
  stay(a) {
    if (!a.following) return;
    a.following = false;
    a.leashed = false;
    this.game.ui.toast(t('bb_waitsText'), 5000);
  }

  /** Ses petits de la portée dorment contre elle. */
  cuddle(mother) {
    const { entities } = this.game;
    const babies = [...entities.values()].filter((e) => e.stage === 'baby' && e.data.parents?.includes(mother.id));
    snuggleUp(entities.get(mother.id), babies);
  }

  leaveNest(id) {
    wakeUp(this.game.entities.values(), id);
    const nest = this.nests.get(id);
    if (!nest) return;
    nest.entity.wish = null;
    nest.dispose();
    this.nests.delete(id);
  }

  /** « J'y vais » : on assiste à la naissance. On peut quitter au milieu : la portée est gardée dans la partie. */
  async go(mother) {
    const g = this.game;
    if (!mother.pregnant || !waitView(mother, this.clock)?.ready || g.ui.minigameOpen) return null;
    g.ui.closePanel();
    drawLitter(g.profile, mother, { day: g.day });
    g.save();
    const done = await runBirth(g.ui, mother, { onBaby: () => g.save() });
    // (fermée une fois le dernier petit né : ils sont tous là)
    if (!done && mother.pregnant.born < mother.pregnant.litter.length) {
      g.save();
      return null;
    }
    return this.born(mother);
  }

  /** Tous les petits sont nés, séchés et nommés : ils rejoignent la ferme, contre leur mère. */
  born(mother) {
    const g = this.game;
    const babies = welcomeLitter(g.profile, mother, this.clock);
    const at = g.entities.get(mother.id)?.position;
    for (const baby of babies) {
      if (mother.location !== g.profile.place) continue;
      const e = g.spawnEntity(baby, at);
      if (at) e.position.set(at.x + (Math.random() - 0.5) * NEAR_MUM, 0, at.z + (Math.random() - 0.5) * NEAR_MUM);
      e.snap();
      e.emit('💛', 2);
      g.remember(baby, 'born');
    }
    addStat(g.profile, 'births', babies.length);
    g.xp('birth');
    audio.animal(mother.species, 'happy', mother.id);
    g.save();
    g.emit('born', { mother, babies });
    g.ui.refresh();
    return babies;
  }

  /** Changement de lieu, ou partie fermée : les nids partent avec le décor. */
  clear() {
    for (const id of [...this.nests.keys()]) this.leaveNest(id);
    this.call?.hide();
  }
}
