// 🏮 La vallée dans le jeu (règles : src/sim/valley.js ; décor : src/game/valleyModels.js) : Odile et Maël, les pages,
// les lanternes, la grille, les courses. Seulement à la ferme. Mis à jour par Game.frame ; le bouton d'action vient de
// focusNear (Game.updateFocus), à pied comme en selle.

import * as THREE from 'three';

import { t } from '../i18n.js';
import { splitGap } from '../sim/crossCourse.js';
import { addStat, earn } from '../sim/profile.js';
import { hasHorses } from '../sim/species.js'; // (ferme sans chevaux : les courses se montent)
import {
  advance, currentStep, finishRace, gateOpen, GREAT_LANTERN, isFinished, isLit, LANTERN_ORDER, LANTERNS, lightLantern, odileSpot,
  PAGES, PEOPLE, RACES, raceById, raceOpen, raceTargets, raceTick, SPOTS, startRace, stepTarget, takePage, valleyState,
} from '../sim/valley.js';
import { CrossHud } from '../ui/crossHud.js';
import { reducedMotion } from '../ui/dom.js';
import { showTalk } from '../ui/valley.js';
import { VisitorEntity } from './Clients.js';
import { buildGates, buildPage, disposeProp } from './valleyProps.js';

const REACH = { foot: 3, mounted: 5 }; // m : à portée du bouton d'action
const SHOW_PEOPLE = 70; // m : on ne crée les personnages que de près
const HIDE_PEOPLE = 90;
const GATE_ANGLE = 1.9; // rad
const GATE_SPEED = 0.9; // rad/s
const SAIL_SPEED = 0.5; // rad/s
const RELAY_REACH = 24; // m : arrivé au relais
const LOOKS = {
  odile: { name: 'va_name_odile', sex: 'f', seed: 12, character: 'femme2' },
  mael: { name: 'va_name_mael', sex: 'm', seed: 4, character: 'ado_garcon1', body: 'child' },
};
const whoIs = (spot) => (spot === 'mael' ? 'mael' : 'odile');
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Valley {
  constructor(game) {
    this.game = game;
    this.people = new Map(); // place (PEOPLE) → personnage
    this.pages = new Map();
    this.run = null; // la course en cours
    this.gates = null;
    this.isGuiding = false;
    this.arrow = null; // ce que montre notre flèche
    this.time = 0;
    this.hud = game.ui?.root ? new CrossHud(game.ui.root) : null;
  }

  get isHere() {
    const g = this.game;
    return !!g.profile && g.isHome && !!g.world.valley && !g.tripFlow?.active;
  }

  update(dt) {
    const g = this.game;
    if (!this.isHere) return this.clear();
    this.time += dt;
    const key = `${g.profile.id}:${g.world.group.uuid}`;
    if (key !== this.key) {
      this.clear();
      this.key = key;
      this.gateAngle = gateOpen(g.profile) ? GATE_ANGLE : 0;
    }
    this.animateDecor(dt);
    this.updatePeople(dt);
    this.updatePages();
    this.updateRace(dt);
    this.updateArrow();
    const step = currentStep(g.profile);
    if (step?.kind === 'reach' && distance(g.player.position, SPOTS[step.spot]) < RELAY_REACH) this.next();
    this.sayHello();
  }

  /** On quitte la ferme ou la partie : tout ce qui est à nous s'en va. */
  clear() {
    if (!this.key) return;
    this.key = null;
    this.stopRace();
    this.isGuiding = false;
    this.updateArrow();
    for (const p of this.people.values()) p.dispose();
    this.people.clear();
    for (const p of this.pages.values()) disposeProp(p);
    this.pages.clear();
  }

  // ---------------------------------------------------------------- décor, personnages, pages

  animateDecor(dt) {
    const { sails, gate, lanterns } = this.game.world.valley;
    const { profile } = this.game;
    if (!reducedMotion()) sails.rotation.z -= dt * SAIL_SPEED;
    const isOpen = gateOpen(profile);
    if (isOpen && !gate.isOpen) {
      gate.isOpen = true;
      const { world } = this.game;
      world.colliders = world.colliders.filter((c) => !c.valleyGate);
    }
    if (isOpen) this.gateAngle = Math.min(GATE_ANGLE, this.gateAngle + dt * GATE_SPEED);
    for (const { leaf, side } of gate.leaves) leaf.rotation.y = -side * this.gateAngle;
    for (const [id, l] of Object.entries(lanterns)) {
      const isOn = id === 'relay' ? isFinished(profile) : this.isLanternLit(id);
      const flicker = isOn ? 1 + Math.sin(this.time * 7 + l.group.position.x) * 0.08 : 0;
      l.glass.emissiveIntensity = flicker * 2.2;
      l.halo.material.opacity = flicker * 0.75;
    }
  }

  /** Celle du lavoir brûle dès le début : c'est elle qui lance l'histoire, jusqu'à l'énigme. */
  isLanternLit(id) {
    const step = currentStep(this.game.profile);
    return isLit(this.game.profile, id) || (id === 'washhouse' && step !== null && step.chapter < 4);
  }

  updatePeople(dt) {
    const g = this.game;
    const here = g.player.position;
    for (const spot of [odileSpot(g.profile), 'mael']) {
      if (this.people.has(spot) || distance(here, PEOPLE[spot]) > SHOW_PEOPLE) continue;
      const { name, character, ...look } = LOOKS[whoIs(spot)];
      const person = new VisitorEntity(g, { ...look, name: t(name), character });
      person.place(PEOPLE[spot].x, PEOPLE[spot].z);
      person.heading = PEOPLE[spot].turn;
      this.people.set(spot, person);
    }
    for (const [spot, person] of this.people) {
      const d = distance(here, PEOPLE[spot]);
      const isGone = whoIs(spot) === 'odile' && spot !== odileSpot(g.profile) && d > REACH.mounted * 3;
      if (d > HIDE_PEOPLE || isGone) {
        person.dispose();
        this.people.delete(spot);
        continue;
      }
      const step = currentStep(g.profile);
      person.bubble.visible = step?.kind === 'talk' && step.who === spot;
      if (d < SHOW_PEOPLE / 5) person.lookAt(here.x, here.z);
      person.waving = person.bubble.visible && d < 16 && d > 6;
      person.update(dt);
    }
  }

  updatePages() {
    const g = this.game;
    const isLooking = currentStep(g.profile)?.kind === 'pages';
    const { pages } = valleyState(g.profile);
    for (const [id, at] of Object.entries(PAGES)) {
      const isNeeded = isLooking && !pages.includes(id);
      if (isNeeded && !this.pages.has(id)) {
        const page = buildPage();
        page.position.set(at.x, g.world.heightAt(at.x, at.z), at.z);
        g.scene.add(page);
        this.pages.set(id, page);
      } else if (!isNeeded && this.pages.has(id)) {
        disposeProp(this.pages.get(id));
        this.pages.delete(id);
      }
    }
    for (const page of this.pages.values()) {
      page.userData.sheet.position.y = 1 + (reducedMotion() ? 0 : Math.sin(this.time * 2) * 0.08);
      page.userData.sheet.rotation.y = this.time * 0.8;
    }
  }

  // ---------------------------------------------------------------- le bouton d'action

  /** Ce qu'on peut faire ici ({ kind: 'spot', … } comme les coins des bâtiments), ou null. */
  focusNear(pos) {
    if (!this.isHere || !this.key || this.run) return null;
    const reach = this.game.player.mount ? REACH.mounted : REACH.foot;
    const near = this.thingsToDo().filter((x) => distance(pos, x.at) < reach);
    // (le plus proche, mais d'abord celui que l'histoire attend)
    near.sort((a, b) => (b.isAwaited ?? false) - (a.isAwaited ?? false) || distance(pos, a.at) - distance(pos, b.at));
    const [best] = near;
    return best ? { kind: 'spot', id: `valley-${best.id}`, icon: best.icon, label: () => best.label, run: best.run } : null;
  }

  thingsToDo() {
    const { profile, player, ui } = this.game;
    const step = currentStep(profile);
    const things = [];
    for (const id of this.people.keys()) {
      things.push({ id, at: PEOPLE[id], icon: '💬', label: t('va_talk', { name: t(LOOKS[whoIs(id)].name) }), isAwaited: step?.who === id, run: () => this.talk(id) });
    }
    for (const id of this.pages.keys()) things.push({ id: `page-${id}`, at: PAGES[id], icon: '📄', label: t('va_page'), run: () => this.pickPage(id) });
    if (step?.kind === 'lanterns') {
      for (const [id, at] of Object.entries(LANTERNS)) {
        if (!isLit(profile, id)) things.push({ id: `light-${id}`, at, icon: '🏮', label: t('va_light'), isAwaited: true, run: () => this.light(id) });
      }
    }
    if (step?.kind === 'light') things.push({ id: 'light-relay', at: GREAT_LANTERN, icon: '🏮', label: t('va_light'), isAwaited: true, run: () => this.lightRelay() });
    if (!gateOpen(profile)) things.push({ id: 'gate', at: SPOTS.gate, icon: '🔒', label: t('va_gateLook'), run: () => ui.toast(t('va_gateClosed'), 5000) });
    for (const { id, points } of RACES) {
      if (!raceOpen(profile, id) || !hasHorses(profile)) continue; // (les courses se montent)
      things.push({ id: `race-${id}-${!!player.mount}`, at: points[0], icon: '🏁', label: t('va_raceStart', { name: t(`va_race_${id}`) }), run: () => this.startRace(id) });
    }
    return things;
  }

  talk(spot) {
    const g = this.game;
    const { step } = valleyState(g.profile);
    const now = currentStep(g.profile);
    g.setRideGait?.('halt');
    const isMine = now?.kind === 'talk' && now.who === spot;
    showTalk(g.ui, { name: t(LOOKS[whoIs(spot)].name), step: isMine ? step : null, idle: this.idleLine(spot), onDone: isMine ? () => this.next() : null });
  }

  idleLine(spot) {
    const { step } = valleyState(this.game.profile);
    if (spot === 'odileRelay') return t('va_idle_odileRelay');
    if (spot === 'odile') return t(step >= 3 ? 'va_idle_odile2' : 'va_idle_odile');
    if (step < 3) return t('va_idle_mael');
    return t(step === 4 ? 'va_idle_mael2' : 'va_idle_mael3');
  }

  pickPage(id) {
    const g = this.game;
    const r = takePage(g.profile, id);
    if (!r) return;
    g.audio.ui('ok');
    g.ui.toast(t(r.left ? 'va_pageGot' : 'va_pageLast', { n: r.left }), 5000);
    if (r.left) g.save();
    else this.next();
  }

  light(id) {
    const g = this.game;
    const r = lightLantern(g.profile, id);
    if (!r) return;
    g.audio.ui(r === 'wrong' ? 'cancel' : 'ok');
    if (r === 'done') {
      this.next();
      g.ui.toast(t('va_gateOpens'), 7000);
      return;
    }
    g.ui.toast(t(r === 'wrong' ? 'va_wrong' : 'va_lit', { n: valleyState(g.profile).lit.length, total: LANTERN_ORDER.length }), 5000);
    g.save();
  }

  lightRelay() {
    const { step } = valleyState(this.game.profile);
    this.next();
    showTalk(this.game.ui, { name: t('va_name_odile'), step, onDone: null });
  }

  /** L'étape est finie : la suivante, et la fête à la fin d'un chapitre. */
  next() {
    const g = this.game;
    const r = advance(g.profile);
    if (r.chapter) {
      earn(g.profile, r.coins);
      addStat(g.profile, 'valleyChapters');
      g.xp('quest');
      g.audio.ui('coin');
      const coins = g.profile.mode === 'manage' ? ` ${t('reward', { n: r.coins })}` : '';
      g.ui.toast(`${t('va_chapterDone', { n: r.chapter })}.${coins}`, 6000);
      g.ui.celebrate?.({ word: t('va_chapterDone', { n: r.chapter }) });
    }
    g.ui.refreshPanel?.();
    g.save();
  }

  /** Une fois, en selle : l'histoire attend au lavoir. */
  sayHello() {
    const g = this.game;
    const s = g.profile.stats;
    if (s.valleyHello || !g.player.mount || g.profile.tutorial?.done === false || g.ui.isBlocking()) return;
    if (valleyState(g.profile).step > 0 || Math.hypot(g.player.position.x, g.player.position.z) < 45) return;
    addStat(g.profile, 'valleyHello');
    g.ui.toast(t('va_s0'), 7000);
  }

  // ---------------------------------------------------------------- les courses

  startRace(id) {
    const g = this.game;
    if (!g.player.mount) return void g.ui.toast(t('va_raceMount'), 4000);
    g.freeJumps.cancel();
    this.run = startRace(id);
    this.gates = buildGates(raceById(id), g.world);
    g.scene.add(this.gates);
    this.hud?.start(raceTargets(raceById(id), g.player.mount.scale));
    this.hud?.say(t('va_raceGo'), { ms: 4000 });
    g.audio.ui('ok');
  }

  stopRace() {
    if (!this.run) return;
    this.run = null;
    this.hud?.stop();
    disposeProp(this.gates);
    this.gates = null;
  }

  updateRace(dt) {
    const g = this.game;
    if (!this.run) return;
    if (!g.player.mount || g.activities.active || g.mgmt.active) return this.stopRace();
    const result = raceTick(this.run, dt, g.player.position);
    const total = raceById(this.run.id).points.length - 1;
    this.hud?.tick(this.run.t, this.run.next - 1, total, 'va_raceStep');
    if (result === 'timeout') {
      g.ui.toast(t('va_raceTimeout'), 5000);
      this.stopRace();
    } else if (result === 'gate') {
      g.audio.ui('tap');
      this.hud?.split(splitGap(valleyState(g.profile).races[this.run.id], this.run.next - 1, this.run.t));
    } else if (result === 'done') this.raceFinished();
  }

  raceFinished() {
    const g = this.game;
    const { run } = this;
    const { data, scale } = g.player.mount;
    const { medal, record, gap } = finishRace(g.profile, run, { id: data.id, scale });
    addStat(g.profile, 'valleyRaces');
    this.stopRace();
    this.hud?.finish({ time: run.t, medal, gap, record, clean: false, missing: null, finishedKey: 'va_raceDone' });
    g.audio.ui('ok');
    const step = currentStep(g.profile);
    if (step?.kind === 'race' && step.race === run.id) this.next();
    else g.save();
  }

  // ---------------------------------------------------------------- la flèche

  setGuiding(isOn) {
    this.isGuiding = isOn;
    this.updateArrow();
  }

  updateArrow() {
    const g = this.game;
    const { marker } = g;
    // (une quête ou le cross a pris la flèche depuis : la dernière demande gagne ; une course garde la sienne)
    if (this.arrow && marker.target !== this.arrow && !this.run) {
      this.isGuiding = false;
      this.arrow = null;
      return;
    }
    const race = this.run ? raceById(this.run.id).points[this.run.next] : null;
    const want = race ?? (this.isGuiding && this.key ? stepTarget(g.profile, g.player.position) : null);
    if (want === this.arrow && (!want || marker.target === want)) return;
    if (want) marker.show(want, { height: race ? 4.2 : 3.4 });
    else {
      marker.hide();
      if (g.ui.tutorial) g.ui.tutorial.markerKey = null; // (la flèche de la quête reprend sa place)
    }
    this.arrow = want;
  }
}
