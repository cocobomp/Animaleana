// 🎪 Les portes ouvertes dans le monde 3D (src/sim/openDay.js) : avant le jour J, les planches abîmées des clôtures
// (touchées : le mini-geste de la planche) et les places des décorations (touchées : fanions et ballons) ; le jour J,
// des visiteurs (src/game/Clients.js VisitorEntity) se promènent d'un animal à l'autre, et une famille vient adopter
// un chien du refuge. Seulement à la ferme. Mis à jour par Game.frame (update) ; touché : Game.onTap (onTap).
// Pour tester dans la console : animaleana.game.openDay.plan(), puis .forceToday(), puis .start().

import * as THREE from 'three';
import { t } from '../i18n.js';
import { emojiTexture } from './textures.js';
import { audio } from './audio.js';
import { VISITOR_PATH } from './Clients.js';
import { reducedMotion } from '../ui/dom.js';
import { runChoreGame } from '../ui/minigames.js';
import { CHORE_GAMES } from '../ui/minigames/chores.js';
import { fenceBoardGame } from '../ui/minigames/fenceBoard.js';
import {
  OPEN_DAY, openDayState, planOpenDay, isOpenDayToday, boardIds, decorIds, fixBoard, placeDecor, taskStatus,
  showAnimals, animalsCondition, openDayScore, runOpenDay, welcomeFosters, adoptionPick,
} from '../sim/openDay.js';
import { ensureFacilities, boxCount } from '../sim/facilities.js';
import { droppingsAt } from '../sim/droppings.js';
import { namesInUse } from '../sim/animal.js';
import { isSandbox } from '../sim/profile.js';
import { buildDecor, buildBoard, paintBoard, isSharedMaterial } from './openDayModels.js';
import { OpenDayShow } from './openDayShow.js';

CHORE_GAMES.fenceBoard = fenceBoardGame; // 🪵 (le mini-geste, dans le cadre des corvées)

const { WAY } = VISITOR_PATH;
const BOARD_SPOTS = [-0.3, 0.28, -0.1, 0.35]; // place le long de chaque côté de clôture (fraction de sa longueur)
const MARK_Y = 1.7; // l'emoji qui flotte au-dessus d'une chose à faire
const MARK_SIZE = 1; // (assez grand pour se voir de loin)
const POP_TIME = 0.45; // (une planche ou une décoration posée : elle rebondit)

/** Une courbe de rebond (squash & stretch) : 0 → 1 avec un dépassement doux. */
function springPop(k) {
  const x = 1 - k;
  return 1 + Math.sin(x * Math.PI * 2.2) * 0.35 * k;
}

export class OpenDay {
  constructor(game) {
    this.game = game;
    this.key = null;
    this.items = []; // { kind: 'board' | 'decor', id, root, mark, done, pop }
    this.running = null;
    this.toldDay = null;
    this.calm = reducedMotion();
  }

  get profile() {
    return this.game.profile;
  }

  // ---------------------------------------------------------------- objets du monde

  /** Construit (ou retire) les planches et les décorations quand l'état change ou qu'on change de lieu. */
  sync() {
    const g = this.game;
    const s = this.profile ? openDayState(this.profile) : null;
    const on = !!s && g.isHome && (s.planned !== null || !!this.running);
    const key = on ? `${this.profile.id}:${this.profile.place}:${s.planned}:${g.world.group?.uuid}` : null;
    if (key === this.key) return;
    this.key = key;
    this.clearItems();
    if (!on) return;
    const prep = this.running?.prep ?? s.prep; // (pendant la fête : ce qui a été fait avant)
    this.place('board', boardSpots(g.world), boardIds(), prep.boards);
    this.place('decor', decorSpots(g.world), decorIds(), prep.decor);
  }

  /** Pose les objets ; s'il manque de la place pour l'un d'eux (ferme très encombrée), il compte comme fait. */
  place(kind, spots, ids, doneIds) {
    ids.forEach((id, i) => {
      if (spots[i]) this.addItem(kind, id, spots[i], doneIds);
      else if (!this.running) (kind === 'board' ? fixBoard : placeDecor)(this.profile, id);
    });
  }

  addItem(kind, id, spot, doneIds) {
    const g = this.game;
    const done = doneIds.includes(id);
    const root = kind === 'board' ? buildBoard(done, spot.alongX) : buildDecor(done);
    root.position.set(spot.x, g.world.heightAt(spot.x, spot.z), spot.z);
    root.userData.odItem = { kind, id };
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(kind === 'board' ? '🔨' : '🎈'), depthTest: false, transparent: true }));
    mark.position.y = MARK_Y;
    mark.scale.setScalar(MARK_SIZE);
    mark.renderOrder = 11;
    mark.visible = !done && !this.running;
    root.add(mark);
    g.scene.add(root);
    this.items.push({ kind, id, root, mark, done, pop: 0, x: spot.x, z: spot.z });
  }

  /** Retire les objets et libère ce qui n'est qu'à eux : formes, matières du toucher, emoji (pas les matières communes). */
  clearItems() {
    for (const it of this.items) {
      it.root.removeFromParent();
      disposeItem(it.root);
    }
    this.items = [];
  }

  // ---------------------------------------------------------------- chaque image

  update(dt) {
    const g = this.game;
    if (!g.profile) return;
    this.sync();
    this.time = (this.time ?? 0) + dt;
    this.animateItems(dt);
    this.announceToday();
    this.running?.update(dt);
  }

  animateItems(dt) {
    for (const it of this.items) {
      if (it.mark.visible && !this.calm) it.mark.position.y = MARK_Y + Math.sin(this.time * 3 + it.x) * 0.12;
      if (it.pop <= 0) continue;
      it.pop = Math.max(0, it.pop - dt / POP_TIME);
      const s = this.calm ? 1 : springPop(it.pop);
      it.root.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    }
  }

  /** Le jour J, une fois : « C'est le jour des portes ouvertes ! ». */
  announceToday() {
    const g = this.game;
    if (this.running || !g.isHome || !isOpenDayToday(g.profile, g.day) || this.toldDay === g.day) return;
    if (g.ui.isBlocking?.()) return;
    this.toldDay = g.day;
    g.ui.toast(t('od_todayToast'), 7000);
  }

  // ---------------------------------------------------------------- toucher

  onTap(raycaster) {
    if (this.running) return false;
    const todo = this.items.filter((it) => !it.done);
    if (!todo.length) return false;
    const hit = raycaster.intersectObjects(todo.map((it) => it.root), true)[0];
    if (!hit) return false;
    let o = hit.object;
    while (o && !o.userData.odItem) o = o.parent;
    const it = todo.find((x) => x.root === o);
    if (!it) return false;
    this.game.walkTo(new THREE.Vector3(it.x, 0, it.z), 1.6, () => this.doItem(it));
    return true;
  }

  async doItem(it) {
    const g = this.game;
    if (it.done) return;
    if (it.kind === 'board') {
      const q = await runChoreGame(g.ui, 'fenceBoard', null, { subtitle: t('od_task_fence') });
      if (q === null || !fixBoard(g.profile, it.id)) return;
      paintBoard(it.root, true);
    } else if (!placeDecor(g.profile, it.id)) return;
    else it.root.add(buildDecor(true));
    this.markDone(it);
  }

  markDone(it) {
    const g = this.game;
    it.done = true;
    it.mark.visible = false;
    it.pop = 1;
    audio.ui('ok');
    const s = openDayState(g.profile);
    const n = it.kind === 'board' ? s.prep.boards.length : s.prep.decor.length;
    const total = it.kind === 'board' ? OPEN_DAY.boards : OPEN_DAY.decor;
    if (n >= total) g.ui.toast(t(it.kind === 'board' ? 'od_allBoards' : 'od_allDecor'), 5000);
    else g.ui.toast(t(it.kind === 'board' ? 'od_boardFixed' : 'od_decorFixed', { n, total }), 3500);
    if (this.guiding === it.kind) this.guide(it.kind);
    g.ui.refreshPanel?.();
    g.save();
  }

  /** 👉 « Montre-moi » : la flèche jaune vers la plus proche planche (ou décoration) qui reste. which : 'fence' | 'decor'. */
  guide(which) {
    const kind = which === 'fence' ? 'board' : which; // (le travail « fence » : les planches)
    const g = this.game;
    const p = g.player.position;
    const left = this.items.filter((it) => it.kind === kind && !it.done)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    this.guiding = left.length ? kind : null;
    if (left.length) g.marker?.show(new THREE.Vector3(left[0].x, 0, left[0].z), { hideNear: 2 });
    else g.marker?.hide();
  }

  // ---------------------------------------------------------------- prévoir, préparer

  /** Prévoit les portes ouvertes (et le refuge confie ses chiens). */
  plan() {
    const g = this.game;
    const day = planOpenDay(g.profile, g.day);
    if (day === null) return null;
    const dogs = welcomeFosters(g.profile, g.day, { avoidNames: namesInUse(g.profile), place: g.profile.home });
    const door = g.world.interactables.find((i) => i.kind === 'refuge');
    for (const a of dogs) if (g.isHome && a.location === g.profile.place) g.spawnEntity(a, door).emit('🏡', 3);
    g.ui.toast(t('od_planned'), 6000);
    if (dogs.length) g.ui.toast(t('od_fosterArrive', { names: dogs.map((a) => a.name).join(', ') }), 8000);
    g.save();
    return day;
  }

  /** Les travaux (pour l'écran) : planches, nourris, brossés, propreté, décorations. */
  tasks() {
    const p = this.profile;
    const animals = showAnimals(p);
    const f = ensureFacilities(p);
    const horses = animals.some((a) => a.species === 'horse');
    const boxes = horses ? f.boxes.slice(0, boxCount(f)).map((b) => b.clean) : [];
    return taskStatus(p, { animals, boxes, droppings: droppingsAt(p, p.place).length });
  }

  /** (console) Le jour J tout de suite. */
  forceToday() {
    const s = openDayState(this.profile);
    if (s.planned === null) this.plan();
    s.planned = this.game.day;
  }

  // ---------------------------------------------------------------- le jour J

  /** Les portes s'ouvrent : la note est donnée tout de suite (et gardée), puis la fête se joue. */
  start() {
    const g = this.game;
    if (this.running || !g.isHome || !isOpenDayToday(g.profile, g.day)) return false;
    const p = g.profile;
    const result = openDayScore({ tasks: this.tasks(), condition: animalsCondition(showAnimals(p)), sandbox: isSandbox(p) });
    const prep = { ...openDayState(p).prep };
    runOpenDay(p, g.day, result);
    const familyFor = adoptionPick(p)?.id ?? null;
    this.running = new OpenDayShow(g, { result, prep, familyFor, onEnd: () => { this.running = null; } });
    this.key = null; // (les décorations restent posées pendant la fête)
    g.ui.toast(t('od_arrive'), 4000);
    g.save();
    return true;
  }
}

const CLEAR = 1; // m libres autour d'une planche ou d'une décoration (pas dans un mur, ni dans l'eau)
const BOARD_GAP = 6; // m au moins entre deux planches abîmées
const DECOR_GAP = 2.5;
const DRIVE = { from: 14, to: 27, step: 1.25, sides: [2.2, -2.2, 3.2, -3.2] }; // l'allée d'arrivée (x), ses bords (z)

/** Une place libre : pas dans un bâtiment ni un objet (les clôtures, si : la planche est dessus), pas dans l'eau. */
function freeSpot(world, x, z) {
  if (world.isWater?.(x, z)) return false;
  return !(world.colliders ?? []).some((c) => !c.fence && !c.wire && Math.abs(x - c.x) < c.hw + CLEAR && Math.abs(z - c.z) < c.hd + CLEAR);
}

/** Garde les places libres, assez loin les unes des autres, jusqu'à n. */
function pickSpots(world, candidates, n, gap) {
  const free = candidates.filter((c) => freeSpot(world, c.x, c.z));
  const out = [];
  for (const g of [gap, gap / 2, 0]) { // (pas assez de place : plus serrées)
    for (const c of free) {
      if (out.length >= n) return out;
      if (!out.includes(c) && !out.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < g)) out.push(c);
    }
  }
  return out;
}

/** Les planches abîmées : sur les clôtures en bois de la bergerie et du paddock (world.fences). */
function boardSpots(world) {
  const segs = (world.fences ?? []).filter((f) => f.fence && Math.max(f.hw, f.hd) > 2);
  const candidates = BOARD_SPOTS.flatMap((k) => segs.map((s) => {
    const alongX = s.hw > s.hd;
    return { x: s.x + (alongX ? k * s.hw * 2 : 0), z: s.z + (alongX ? 0 : k * s.hd * 2), alongX };
  }));
  return pickSpots(world, candidates, OPEN_DAY.boards, BOARD_GAP);
}

/** Les décorations : au bord de l'allée par où arrivent les visiteurs. */
function decorSpots(world) {
  const candidates = [];
  for (let x = DRIVE.from; x <= DRIVE.to; x += DRIVE.step) for (const dz of DRIVE.sides) candidates.push({ x, z: WAY.z + dz });
  return pickSpots(world, candidates, OPEN_DAY.decor, DECOR_GAP);
}

function disposeItem(root) {
  const geos = new Set();
  const own = new Set();
  root.traverse((o) => {
    if (o.geometry && !o.isSprite) geos.add(o.geometry); // (la forme des sprites est commune à three.js)
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) if (m && !isSharedMaterial(m)) own.add(m);
  });
  for (const geo of geos) geo.dispose();
  for (const m of own) m.dispose();
}
