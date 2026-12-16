// 🎪 Le jour J des portes ouvertes (src/game/OpenDay.js start) : les visiteurs (VisitorEntity de src/game/Clients.js)
// arrivent un à un par la route, regardent deux animaux (une bulle d'humeur selon la note : 😍 à 😟) et repartent ;
// une famille vient adopter un chien du refuge prêt (au revoir doux : il trotte à côté d'elle jusqu'à la route).
// À la fin : la carte des résultats (src/ui/openDay.js). La note est déjà donnée et gardée au départ.

import { t } from '../i18n.js';
import { emojiTexture } from './textures.js';
import { audio } from './audio.js';
import { VisitorEntity, VISITOR_PATH } from './Clients.js';
import { showOpenDayResult, askFamilyAdoption } from '../ui/openDay.js';
import { OPEN_DAY, adoptFoster, fosterDogs } from '../sim/openDay.js';
import { isSandbox } from '../sim/profile.js';
import { OWNER_NAMES } from '../sim/clients.js';
import { pick } from '../sim/rng.js';

const { GATE, WAY } = VISITOR_PATH;
const SPAWN_GAP = 2.6; // s depuis l'arrivée du visiteur précédent
const LOOK_TIME = 3.2; // s devant chaque animal
const STOPS = 2; // animaux regardés par visiteur
const MAX_SHOW = 150; // s : la fête se termine quoi qu'il arrive (sauf pendant l'au revoir)
const FAMILY_AT = 6; // s : la famille arrive après les premiers visiteurs
const LOOK_OFFSET = 1.4; // m : le visiteur s'arrête à côté de l'animal
const FAMILY_OFFSET = 1.6;
const FOLLOW_GAP = 2.4; // m : le chien adopté rattrape sa famille au-delà
const MOODS = { 5: '😍', 4: '😄', 3: '🙂', 2: '😕', 1: '😟' };

export class OpenDayShow {
  /** result : openDayScore ; prep : ce qui était prêt ; familyFor : id du chien à adopter (ou null) ; onEnd. */
  constructor(game, { result, prep, familyFor, onEnd }) {
    this.game = game;
    Object.assign(this, { result, prep, familyFor, onEnd });
    this.t = 0;
    this.visitors = [];
    this.spawned = 0;
    this.toSpawn = Math.min(result.visitors, OPEN_DAY.shownVisitors);
    this.mood = emojiTexture(MOODS[result.stars]);
    this.family = null;
    this.over = false;
  }

  update(dt) {
    const r = this;
    if (this.over) return;
    if (!this.game.isHome) return this.finish(); // (parti en voyage : la fête se termine, la note est déjà gardée)
    r.t += dt;
    if (r.spawned < r.toSpawn && r.t >= r.spawned * SPAWN_GAP) this.spawnVisitor(r.spawned++);
    if (!r.family && r.t >= FAMILY_AT) this.startFamily();
    for (const v of r.visitors) this.stepVisitor(v, dt);
    if (r.family) this.stepFamily(r.family, dt);
    r.visitors = r.visitors.filter((v) => !v.gone);
    const over = r.spawned >= r.toSpawn && !r.visitors.length && (!r.family || r.family.gone);
    if (over || (r.t > MAX_SHOW && !r.family?.meeting)) this.finish();
  }

  /** Les animaux qu'on peut aller voir (dehors, à la ferme). */
  stops() {
    return [...this.game.entities.values()].filter((e) => !e.inside && !e.data.client).map((e) => e.position);
  }

  spawnVisitor(i) {
    const g = this.game;
    const sex = i % 2 ? 'm' : 'f';
    const npc = new VisitorEntity(g, { name: pick(OWNER_NAMES[sex]), sex, seed: 11 + i * 7 + g.day });
    npc.place(GATE.x, GATE.z + (i % 3) - 1);
    npc.bubble.material.map = this.mood;
    const stops = this.stops().sort(() => Math.random() - 0.5).slice(0, STOPS);
    const v = { npc, legs: [...stops.map((pos) => ({ x: pos.x + LOOK_OFFSET, z: pos.z + LOOK_OFFSET, look: pos })), { x: GATE.x, z: GATE.z, out: true }], wait: 0, gone: false };
    this.visitors.push(v);
    this.nextLeg(v, true);
  }

  nextLeg(v, first = false) {
    const leg = v.legs.shift();
    if (!leg) return;
    const path = first ? [WAY, leg] : leg.out ? [WAY, leg] : [leg];
    v.npc.bubble.visible = false;
    v.npc.walk(path, () => {
      if (leg.out) return this.leave(v);
      v.wait = LOOK_TIME;
      v.npc.lookAt(leg.look.x, leg.look.z);
      v.npc.bubble.visible = true;
    });
  }

  stepVisitor(v, dt) {
    v.npc.update(dt);
    if (v.wait <= 0) return;
    v.wait -= dt;
    if (v.wait <= 0) this.nextLeg(v);
  }

  leave(v) {
    v.gone = true;
    v.npc.dispose();
  }

  // ---------------------------------------------------------------- la famille qui adopte

  startFamily() {
    const g = this.game;
    const r = this;
    const a = fosterDogs(g.profile).find((x) => x.id === r.familyFor);
    const e = a ? g.entities.get(a.id) : null;
    if (!e) {
      r.family = { gone: true };
      if (fosterDogs(g.profile).length) g.ui.toast(t('od_noAdopt'), 6000);
      return;
    }
    const name = pick(OWNER_NAMES.f);
    const npc = new VisitorEntity(g, { name, sex: 'f', seed: 5 + g.day });
    npc.place(GATE.x, GATE.z);
    r.family = { npc, a, e, name, gone: false, leaving: false };
    npc.walk([WAY, { x: e.position.x + FAMILY_OFFSET, z: e.position.z + FAMILY_OFFSET }], () => this.meetDog(r.family));
  }

  async meetDog(fam) {
    const g = this.game;
    fam.npc.lookAt(fam.e.position.x, fam.e.position.z);
    fam.npc.waving = true;
    fam.meeting = true;
    fam.e.emit('❤️', 3);
    await askFamilyAdoption(g.ui, fam.a, fam.name);
    fam.meeting = false;
    if (fam.gone) return;
    const res = adoptFoster(g.profile, fam.a.id, g.day);
    fam.npc.waving = false;
    if (!res) return this.familyLeaves(fam, false);
    g.ui.closePanelFor(fam.a.id);
    audio.ui('coin');
    const coins = isSandbox(g.profile) ? '' : ` +${res.coins} 🪙`;
    g.ui.toast(`${t('od_byeToast', { name: res.name, g: res.sex })}${coins}`, 8000);
    this.familyLeaves(fam, true);
    g.save();
  }

  /** La famille repart vers la route ; le chien adopté trotte à côté (comme l'animal d'un client qui repart). */
  familyLeaves(fam, withDog) {
    const g = this.game;
    fam.leaving = true;
    if (withDog) {
      const e = fam.e;
      g.entities.delete(fam.a.id);
      if (e.inside) e.leaveHouse();
      Object.assign(fam.a, { following: false, leashed: false, housed: false });
      delete e.home;
      const pos = fam.npc.position;
      Object.defineProperty(e, 'home', { configurable: true, get: () => ({ x: pos.x, z: pos.z, r: 1.6 }) });
      e.emit('💛', 4);
      fam.dog = e;
    }
    fam.npc.walk([WAY, GATE], () => {
      fam.gone = true;
      fam.npc.dispose();
      fam.dog?.dispose();
    });
  }

  stepFamily(fam, dt) {
    if (fam.gone || !fam.npc) return;
    fam.npc.update(dt);
    if (!fam.dog) return;
    const g = this.game;
    const d = Math.hypot(fam.dog.position.x - fam.npc.position.x, fam.dog.position.z - fam.npc.position.z);
    fam.dog.herdCtrl = d > FOLLOW_GAP ? { pusher: true, target: fam.npc.position } : null;
    fam.dog.update(dt, { playerPos: g.player.position, night: false, entities: [], game: g });
  }

  finish() {
    const g = this.game;
    const r = this;
    this.over = true;
    for (const v of r.visitors) if (!v.gone) this.leave(v);
    if (r.family && !r.family.gone && r.family.npc) {
      r.family.gone = true;
      r.family.npc.dispose();
      r.family.dog?.dispose();
    }
    showOpenDayResult(g.ui, r.result);
    g.save();
    this.onEnd?.();
  }
}
