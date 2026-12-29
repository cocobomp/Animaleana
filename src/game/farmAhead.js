// 🌅 La ferme se bâtit pendant l'accueil : pendant qu'on lit le menu ou qu'on écrit son prénom, la partie la plus probable
// se construit par petits morceaux (World.buildSteps), et ses programmes de dessin se préparent un par un en même temps. Quand on
// touche « Jouer », il ne reste que la fin. Le doigt et le clavier passent toujours avant : on ne travaille que quand
// personne ne touche l'écran.
// Si c'est une autre partie qui s'ouvre, avec une autre ferme (groundKey), ce qui était prêt est jeté et Game.loadPlace
// construit la sienne, comme avant.

import { farmDecor } from '../sim/farmDecor.js';
import { ensureFacilities, stableExt } from '../sim/facilities.js';
import { hourOf, dayOf, seasonOf } from '../sim/time.js';
import { PLACES, placeSeason } from '../sim/places.js';
import { sunOfPlace } from '../sim/daylight.js';
import { arrivalTurn } from '../sim/starterHorses.js';
import { getLang } from '../i18n.js';
import { AnimalEntity } from './AnimalEntity.js';
import { canWarm, warmScene } from './farmWarmup.js';
import { ProgramQueue } from './programSteps.js';
import { Player } from './Player.js';

const CALM_MS = 600; // (personne n'a touché l'écran ni le clavier depuis ce temps)
const SLICE_MS = 12; // (de travail d'affilée : au-delà, on rend la main à la page)
const GATHER_MS = 400; // (chercher les nouvelles matières parcourt toute la scène : pas à chaque morceau)
const START = { x: 0, z: -6 }; // (l'arrivée : Game.loadPlace)

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

/** La saison à la ferme de cette partie. */
const seasonAt = (placeId) => placeSeason(placeId, seasonOf(new Date()));

/** Tout ce qui change les murs, le sol et les plantes : deux parties de même clé ont la même ferme. */
export function groundKey(profile, placeId = profile.place) {
  return JSON.stringify([
    placeId, placeId === profile.home, seasonAt(placeId), getLang(), new Date().toDateString(),
    farmDecor(profile, placeId), profile.farmKinds ?? null, [...new Set(profile.animals.map((a) => a.species))].sort(),
    profile.coreLayout?.[placeId] ?? null, stableExt(ensureFacilities(profile)),
  ]);
}

export class FarmAhead {
  constructor(game) {
    this.game = game;
    this.plan = null; // { key, profile, steps, isBuilt, entities, programs }
    this.touchedAt = 0;
    const touched = () => { this.touchedAt = performance.now(); };
    for (const name of ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel']) addEventListener(name, touched, { passive: true, capture: true });
  }

  /** Une ferme attend-elle (même pas finie) ? Rien à dessiner derrière l'accueil. */
  get isWorking() {
    return !!this.plan;
  }

  /** Prépare la ferme de cette partie, sauf si une pareille est déjà en route. */
  prepare(profile) {
    const { game } = this;
    if (!profile || game.running || game.opening || !canWarm(game.renderer) || profile.place !== profile.home) return;
    const key = groundKey(profile);
    if (this.plan?.key === key) {
      if (this.plan.profile.id !== profile.id) this.changeParty(profile);
      return;
    }
    this.drop();
    this.plan = { key, profile, steps: null, isBuilt: false, entities: new Map(), programs: null };
    this.run(this.plan).catch((err) => console.warn('[farmAhead] préparation interrompue', err));
  }

  /** La même ferme, mais une autre partie : ses animaux à elle. */
  changeParty(profile) {
    this.clearAnimals();
    this.plan.profile = profile;
  }

  clearAnimals() {
    for (const e of this.plan?.entities.values() ?? []) e.dispose();
    this.plan?.entities.clear();
    this.game.starters.clear();
  }

  drop() {
    this.clearAnimals();
    this.plan = null;
  }

  /** La partie déjà lue, si rien ne l'a changée depuis : ses animaux sont prêts. */
  partyLike(profile) {
    const mine = this.plan?.profile;
    return mine && mine.id === profile.id && mine.updatedAt === profile.updatedAt ? mine : profile;
  }

  /**
   * La partie s'ouvre : finit la ferme commencée si c'est la même. Renvoie vrai si le lieu est prêt ; faux : à construire.
   */
  take(placeId, profile) {
    const { plan } = this;
    if (!plan) return false;
    const isSame = !!plan.steps && plan.key === groundKey(profile, placeId);
    if (isSame) this.finish(plan);
    if (!isSame || plan.profile !== profile) this.clearAnimals();
    this.ready = isSame ? plan.entities : null;
    this.plan = null;
    return isSame;
  }

  /** On n'attend plus : la ferme finit de se bâtir, et la carte graphique travaille pendant ce temps. */
  finish({ steps, programs }) {
    programs.flush();
    for (const _ of steps) this.askNew(programs, () => programs.flush());
    programs.gather();
    programs.flush();
  }

  /** De temps en temps : les matières nouvelles, puis ask(). */
  askNew(programs, ask) {
    if (performance.now() - this.gatheredAt > GATHER_MS) {
      this.game.interiors.hideFarRooms(START);
      programs.gather();
      this.gatheredAt = performance.now();
    }
    ask();
  }

  /** L'animal a, déjà modelé pendant l'accueil ; sinon undefined. */
  takeAnimal(a) {
    const e = this.ready?.get(a.id);
    if (!e || e.data !== a) return undefined;
    this.ready.delete(a.id);
    return e;
  }

  isStale(plan) {
    return this.plan !== plan;
  }

  /** Rend la main à la page, et attend que plus personne ne touche l'écran. */
  async breathe() {
    do {
      await nextFrame();
      await wait(0);
      this.plan?.programs?.pump();
    } while (performance.now() - this.touchedAt < CALM_MS);
    this.sliceAt = performance.now();
  }

  /** Après chaque petit travail : une pause seulement s'il est temps. */
  async pace() {
    if (performance.now() - this.sliceAt > SLICE_MS) await this.breathe();
  }

  async run(plan) {
    const { game } = this;
    await game.modelsReady;
    await this.breathe();
    if (this.isStale(plan)) return;
    game.layGround(plan.profile, plan.profile.place);
    plan.steps = game.world.buildSteps(...game.groundArgs(plan.profile, plan.profile.place, seasonAt(plan.profile.place)));
    plan.steps.next(); // (le lieu est choisi : sa lumière et son personnage d'abord, les matières se compilent avec eux)
    this.lightUp(plan.profile);
    game.player ??= new Player(game.scene, game.world, plan.profile.avatar);
    this.gatheredAt = 0;
    plan.programs = this.programsOf(plan);
    while (!plan.steps.next().done) {
      this.askNew(plan.programs, () => plan.programs.pump());
      await this.pace();
      if (this.isStale(plan)) return;
    }
    plan.isBuilt = true;
    // (les animaux d'abord : à eux seuls, les deux tiers de ce qui reste à faire quand on touche « Jouer »)
    if (await this.addAnimals(plan)) await this.warm(plan);
  }

  /** Le ciel et la vue de l'arrivée : les matières se compilent avec eux. */
  lightUp({ clock, place }) {
    const { world } = this.game;
    world.clouds.startDay(dayOf(clock));
    world.updateSky(hourOf(clock), 'clear', { x: START.x, y: 0, z: START.z }, sunOfPlace(PLACES[place]));
  }

  /** Les animaux de la partie, quand tous les vrais modèles sont là. Renvoie faux si la préparation est abandonnée. */
  async addAnimals(plan) {
    const { game } = this;
    await Promise.all([game.realHorseReady, game.realCatsReady, game.realRabbitsReady, game.realCowReady]);
    await wait(CALM_MS); // (leurs données de repos sont tirées juste après : Game.onRealDogs…)
    await this.breathe();
    if (this.isStale(plan)) return false;
    const { profile } = plan;
    game.starters.build(profile);
    for (const a of profile.animals) {
      if (a.location !== profile.place) continue;
      plan.entities.set(a.id, new AnimalEntity(a, game.world, game.scene, { pickedColors: () => profile.tackColors }));
      this.askNew(plan.programs, () => plan.programs.pump());
      await this.breathe();
      if (this.isStale(plan)) return false;
    }
    return !this.isStale(plan);
  }

  programsOf({ profile }) {
    const { renderer, scene, camera, quality } = this.game;
    const opening = quality === 'low' ? { view: { eye: START, yaw: arrivalTurn(profile) } } : null;
    return new ProgramQueue({ renderer, scene, camera, opening });
  }

  /** Programmes un par un, puis textures et maillages par petits lots (farmWarmup.js). */
  async warm(plan) {
    const { renderer, scene, camera } = this.game;
    const isStopped = () => this.isStale(plan);
    plan.programs.gather();
    while (!plan.programs.isEmpty) {
      await this.breathe();
      if (isStopped()) return;
    }
    await warmScene(renderer, scene, camera, { isCancelled: isStopped, rest: () => this.breathe() });
  }
}
