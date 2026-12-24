// 🛍️ La visite de la grande animalerie : on s'approche d'un rayon (« Regarder ») ou on touche un article ; la caméra
// s'en approche, l'article tourne sur son plateau, la fiche (src/ui/petMarketSheet.js) dit son nom, son prix, ses
// couleurs. On l'essaie, on l'achète d'un geste : il file dans un sac en papier. Règles : src/sim/petMarket.js.

import * as THREE from 'three';

import { t, ta } from '../../i18n.js';
import { SHELVES, SHELF_IDS, canTry, fitsPet, isLoved, isShared, shownColor } from '../../sim/petMarket.js';
import { PET_TOYS, toyPlayed } from '../../sim/petToys.js';
import { MarketSheet } from '../../ui/petMarketSheet.js';
import { audio } from '../audio.js';
import { buyShown, tellAtHome } from './petMarketBuy.js';
import { HandBag } from './petMarketMoments.js';
import { SHELF_PLAN } from './petMarketPlan.js';
import { MarketShow } from './petMarketShow.js';
import { MarketSwipe, MarketTouch, nearShelf } from './petMarketTouch.js';
import { ToyTrial } from './petMarketToyTrial.js';
import { BedTrial } from './petMarketTry.js';

const ID = 'petmarket';
const SHOT_RATE = 4; // (la caméra arrive sur l'article en une demi-seconde)

const _v = new THREE.Vector3();

export class PetMarket {
  constructor(game) {
    this.game = game;
    this.shelf = null;
    this.index = 0;
    this.pet = null;
    this.color = null;
    this.moment = null; // (essai, sac, collier qu'on montre)
    this.note = '';
    this.brought = null; // (ce qu'on rapporte à la maison)
    this.swipe = new MarketSwipe((by) => this.step(by));
    this.tried = new Set();
    this.bag = new HandBag(game);
    this.sheet = new MarketSheet(this);
    this.spots = Object.fromEntries(SHELF_IDS.map((id) => [id, {
      kind: 'spot', id: `mkt-${id}`, icon: SHELVES[id].emoji, label: () => t(`pm_shelf_${id}`), run: () => this.open(id),
    }]));
  }

  get building() {
    return this.game.world.interiors?.[ID] ?? null;
  }

  get isInside() {
    return !!this.building && this.game.interiors.inside === ID;
  }

  get active() {
    return !!this.shelf;
  }

  /** Quelque chose se joue ? (un panier essayé garde son animal couché dedans : là, c'est fini) */
  get isBusy() {
    return !!this.moment && !this.moment.isOver;
  }

  get item() {
    return SHELVES[this.shelf].items[this.index];
  }

  get items() {
    return SHELVES[this.shelf].items;
  }

  /** Il est venu avec toi ? (son entité, sinon null) */
  entityOf(a) {
    const e = a ? this.game.entities.get(a.id) : null;
    return e && !e.inside && !e.ridden && !e.bagged ? e : null; // (bagged : encore dans le sac à dos)
  }

  /** À qui l'article va-t-il ? Ceux qui sont là d'abord. */
  get pets() {
    const fits = this.game.profile.animals.filter((a) => fitsPet(this.item, a) && !a.client && !a.guest);
    return [...fits.filter((a) => this.entityOf(a)), ...fits.filter((a) => !this.entityOf(a))];
  }

  // ------------------------------------------------------------------ s'approcher

  /** Le rayon à portée de main (Game.updateFocus). */
  focusNear(pp) {
    if (!this.isInside || this.active) return null;
    const id = nearShelf(this.building.model.group.worldToLocal(_v.set(pp.x, 0, pp.z)));
    return id && this.spots[id];
  }

  /** Un toucher dans la scène. Vrai s'il est pour nous. */
  onTap(raycaster) {
    if (!this.isInside) return false;
    this.touch ??= new MarketTouch(this.building.model.group);
    const hit = this.touch.hit(raycaster);
    if (this.active && !this.isBusy && hit?.shelf === this.shelf && this.shelf === 'beds') this.select(hit.index);
    if (this.active) return true;
    if (!hit || this.isPetInFront(raycaster, hit.distance)) return false;
    this.open(hit.shelf, hit.index);
    return true;
  }

  isPetInFront(raycaster, distance) {
    const roots = [...this.game.entities.values()].filter((e) => !e.inside).map((e) => e.root);
    const first = raycaster.intersectObjects(roots, true)[0];
    return !!first && first.distance < distance;
  }

  open(shelf, index = 0) {
    const { game } = this;
    if (this.active || !this.building) return;
    this.shelf = shelf;
    this.show = new MarketShow(this.building);
    this.mode = game.rig.mode;
    game.rig.mode = 'third';
    const { stand } = SHELF_PLAN[shelf];
    const p = this.building.model.group.localToWorld(new THREE.Vector3(stand[0], 0, stand[1]));
    game.walkTo(p.setY(0), 0.3);
    game.tapRing.visible = false;
    audio.ui('tap');
    this.sheet.open();
    this.select(index);
  }

  close() {
    if (!this.active) return;
    this.endMoment();
    this.show.dispose();
    this.show = null;
    this.shelf = null;
    this.game.rig.mode = this.mode;
    this.sheet.close();
    this.game.focusKey = null; // (le bouton « Regarder » revient tout de suite)
    this.game.ui.flushModals?.(); // (une fenêtre du jeu attendait)
    audio.ui('cancel');
  }

  // ------------------------------------------------------------------ choisir

  /** Montre l'article index du rayon. */
  select(index) {
    this.endMoment();
    this.index = index;
    this.note = '';
    const { pets } = this;
    if (!pets.includes(this.pet)) this.pet = pets[0] ?? null;
    this.color = shownColor(this.game.profile, this.item, this.pet);
    this.place();
  }

  place(keepTurn = false) {
    this.show.set(this.shelf, this.item, { color: this.color, a: isShared(this.item) ? null : this.pet, keepTurn });
    this.sheet.render();
  }

  step(by) {
    const n = this.items.length;
    if (n < 2 || this.isBusy) return;
    audio.ui('tap');
    this.select((this.index + by + n) % n);
    this.sheet.slide(by);
  }

  setColor(color) {
    if (color === this.color) return;
    if (this.isBusy) this.endMoment(); // (déjà couché dedans : il y reste, et le panier change de couleur)
    this.color = color;
    audio.ui('tap');
    this.place(true);
  }

  setPet(a) {
    this.endMoment();
    this.pet = a;
    this.note = '';
    this.color = shownColor(this.game.profile, this.item, a) ?? this.color;
    audio.ui('tap');
    this.place(true);
  }

  // ------------------------------------------------------------------ essayer

  get canTry() {
    return canTry(this.item) && !!this.entityOf(this.pet);
  }

  tryIt() {
    const entity = this.entityOf(this.pet);
    if (!entity || !canTry(this.item)) return;
    this.endMoment();
    audio.ui('tap');
    const { game, item, show, shelf, color, pet } = this;
    const loved = isLoved(item, pet);
    const done = () => this.tryDone(loved);
    if (item.kind === 'bed') this.moment = new BedTrial({ game, entity, show, isLoved: loved, onDone: done });
    else {
      show.root.visible = false;
      this.moment = new ToyTrial({ game, entity, shelf, id: item.id, play: PET_TOYS[item.id].play, color, onDone: done });
    }
    this.note = '';
    this.sheet.render();
  }

  tryDone(loved) {
    const { pet, item, game } = this;
    const key = `${pet.id}-${item.id}`;
    if (item.kind === 'toy' && !this.tried.has(key)) toyPlayed(pet, loved);
    this.tried.add(key);
    game.save();
    const text = item.kind === 'toy' ? 'pm_likesToy' : 'pm_likes';
    this.note = ta(loved ? 'pm_loves' : text, pet);
    if (item.kind === 'toy') this.endMoment();
    else this.moment.isOver = true;
    this.sheet.render({ bump: loved });
  }

  endMoment() {
    const { moment } = this;
    this.moment = null;
    moment?.stop();
    if (this.show) {
      this.show.root.visible = true;
      this.show.isTurning = true;
    }
  }

  buy() {
    buyShown(this);
  }

  // ------------------------------------------------------------------ à chaque image

  /** Un rayon ouvert : on ne marche pas, et glisser le doigt passe à l'article suivant (Game.frame). */
  control(ctrl) {
    if (!this.active) return ctrl;
    this.swipe.move(ctrl.look.dx);
    return { ...ctrl, move: { x: 0, y: 0 }, run: false, look: { dx: 0, dy: 0 }, zoom: 0, keyLook: { x: 0, y: 0 } };
  }

  onKey(code) {
    if (!this.active) return false;
    const run = { Escape: () => this.close(), ArrowRight: () => this.step(1), ArrowLeft: () => this.step(-1), Enter: () => this.buy(), KeyE: () => this.buy() }[code];
    run?.();
    return true;
  }

  update(dt) {
    const isInside = this.isInside;
    if (isInside !== this.wasInside) {
      this.wasInside = isInside;
      document.body.classList.toggle('mkt-inside', isInside);
      if (isInside) this.welcome();
    }
    if (!this.building) this.leave();
    this.bag.update(dt);
    if (isInside) this.building.model.host.update(dt);
    if (!this.active) return;
    if (!isInside) {
      this.close();
      return;
    }
    this.moment?.update(dt);
    this.show?.update(dt);
    if (this.show) this.aim(dt);
  }

  aim(dt) {
    const { rig } = this.game;
    rig.focus = { shot: this.shot() };
    const k = rig.shotK ?? 0;
    rig.shotK = k + (1 - k) * Math.min(1, dt * SHOT_RATE);
  }

  shot() {
    const { moment, show, game } = this;
    if (moment?.shot) return moment.shot();
    return show.shot(game.camera, moment?.frame);
  }

  /** On entre : elle dit bonjour, à toi et à ton animal. */
  welcome() {
    if (this.hasGreeted) return;
    this.hasGreeted = true;
    this.building.model.host.greet();
    const pet = this.game.profile.animals.find((a) => this.entityOf(a) && a.following);
    this.game.ui.toast(pet ? ta('pm_helloPet', pet) : t('pm_hello'), 4200);
  }

  /** On a quitté la ville : le sac est rangé, les boîtes de toucher aussi. */
  leave() {
    if (!this.touch && !this.bag.mesh && !this.hasGreeted) return;
    this.close();
    this.touch?.dispose();
    this.touch = null;
    this.bag.drop();
    this.hasGreeted = false;
    this.tried.clear();
    tellAtHome(this);
  }
}
