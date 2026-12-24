// Vue d'ensemble de la ferme, vue d'en haut : la caméra monte au-dessus de la ferme,
// on glisse pour se déplacer, on pince (ou molette, ou boutons ±) pour zoomer,
// et on touche un bâtiment, un enclos ou un animal pour lui donner un ordre sans marcher.
// Le joueur ne bouge pas pendant ce temps. La vue construction (🏗️ : grille, poignées pour agrandir)
// est dans ConstructionView.js, la pose d'une construction (fantôme vert/rouge) dans BuildMode.js.

import * as THREE from 'three';
import { h } from '../ui/dom.js';
import { nbsp } from '../ui/minigames/frame.js'; // (typographie française, comme à l'affichage : sinon le texte est récrit à chaque image)
import { t } from '../i18n.js';
import { SPECIES, coreShown } from '../sim/species.js';
import { STRUCTURES, RESIZABLE_CORE, footprintOf, capacityOf } from '../sim/construction.js';
import { PEN } from './AnimalEntity.js';
import { BuildMode } from './BuildMode.js';
import { ConstructionView, fmt } from './ConstructionView.js';
import { renderBar, openStructure, openEquipment, structureName } from '../ui/construction.js';
import { enclosure } from './nav.js';
import { EQUIPMENT } from '../sim/farm.js';

const BLD_ICON = { stable: '🐴', pen: '🐑', house: '🏠', lodge: '🛏️', refuge: '🐾', vet: '🩺', jobs: '📋', paddock: '🐎', kennel: '🐶', hutch: '🐰' };
const MIN_H = 16;
const MAX_H = 150;
const smoothstep = (x) => x * x * (3 - 2 * x);
// Champ de vision de la vue d'en haut (°), plus serré que celui du jeu : la caméra recule d'autant (FOV_K), on voit la
// même part de la ferme, mais la perspective écarte moins ce qui est haut. Avec 60°, les arbres de 8 m au bord de
// l'image filaient en diagonale vers l'extérieur, tronc compris : vus d'en haut, ils semblaient couchés dans l'herbe.
const OVERVIEW_FOV = 36;
const GAME_FOV = 60;
const FOV_K = Math.tan(THREE.MathUtils.degToRad(GAME_FOV / 2)) / Math.tan(THREE.MathUtils.degToRad(OVERVIEW_FOV / 2));

/** Ce que l'interface pose sur la vue d'ensemble : pas d'étiquette dessous (labelBounds). */
const LABEL_OBSTACLES = '#toasts > .toast:not(.out), #status-bar, #quest-tracker:not([hidden]), #task-list:not([hidden]), #cam-btn';

/** Écart minimum entre deux étiquettes (px) : à 4 px, « Mimi » et « Niche » semblaient collées. */
const LABEL_GAP = 6;
/** Décalages essayés de côté (en largeurs d'étiquette) quand la place voulue est prise, et en hauteur (demi-étiquettes). */
const SPOT_DX = [0, -0.6, 0.6, -1.15, 1.15];
const SPOT_DY = 8;
/** Un pas de côté coûte un peu plus qu'un pas en hauteur : l'étiquette reste au-dessus de ce qu'elle nomme. */
const SIDE_COST = 1.3;
/** Au-delà de cet écart (px) avec ce qu'elle nomme, une étiquette est cachée : on la croirait sur le bâtiment voisin. */
const MAX_SHIFT = 92;
/** À partir de cet écart (px) avec son bord, un fil la relie à ce qu'elle nomme. */
const STEM_FROM = 16;

/**
 * L'étiquette déjà posée (parmi les n premières) que celle-ci (centre x, haut top ; largeur w, hauteur hh)
 * chevaucherait, ou null. Avec la vraie hauteur des étiquettes (44 px, cibles au doigt) : avant, on comptait
 * 30 px et on décalait de 32, et « Petits boulots » mordait encore sur « Maison » sur téléphone.
 */
export function overlapAt(placed, n, x, top, w, hh) {
  for (let i = 0; i < n; i++) {
    const q = placed[i];
    if (Math.abs(q.x - x) < (q.w + w) / 2 + LABEL_GAP && top < q.top + q.h + LABEL_GAP && q.top < top + hh + LABEL_GAP) return q;
  }
  return null;
}

/**
 * Hauteur (haut de l'étiquette, px) où poser une étiquette sans chevaucher les n déjà posées : on monte
 * au-dessus de celle qui gêne, et si l'on passe sous la barre du haut (minTop), on repart vers le bas.
 */
export function freeTop(placed, n, x, top, w, hh, minTop) {
  let y = top;
  for (let k = 0; k < 10; k++) {
    const hit = overlapAt(placed, n, x, y, w, hh);
    if (!hit) break;
    y = hit.top - hh - LABEL_GAP;
  }
  if (y < minTop) {
    y = minTop;
    for (let k = 0; k < 10; k++) {
      const hit = overlapAt(placed, n, x, y, w, hh);
      if (!hit) break;
      y = hit.top + hit.h + LABEL_GAP;
    }
  }
  return y;
}

/**
 * La place libre la plus proche de (x, top) pour une étiquette w × hh, entre minTop et bottom (haut et bas permis), dans
 * un écran de largeur W : au-dessus ou en dessous de ce qui gêne, ou un peu de côté. Écrit spot.x, spot.y ; renvoie
 * false s'il n'y en a pas.
 */
export function freeSpot(placed, n, { x, top, w, hh, minTop, bottom, W }, spot) {
  const step = (hh + LABEL_GAP) / 2;
  let best = Infinity;
  for (const kx of SPOT_DX) {
    const cx = Math.min(Math.max(x + kx * w, w / 2 + 4), Math.max(w / 2 + 4, W - w / 2 - 4));
    const side = Math.abs(cx - x) * SIDE_COST;
    if (side >= best) continue;
    for (let k = 0; k <= SPOT_DY * 2; k++) {
      const y = top + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * step;
      const cost = side + Math.abs(y - top);
      if (cost >= best || y < minTop || y + hh > bottom) continue;
      if (overlapAt(placed, n, cx, y, w, hh)) continue;
      best = cost;
      spot.x = cx;
      spot.y = y;
    }
  }
  return best < Infinity;
}

const _spot = { x: 0, y: 0 };
const _ask = { x: 0, top: 0, w: 0, hh: 0, minTop: 0, bottom: 0, W: 0 };

/**
 * Pose les m premières étiquettes de cand ({ x, top, w, h } : centre x et haut voulus, en px) dans un écran de
 * W × H, sous la barre du haut (minTop), sans chevauchement. Écrit c.x, c.y (place posée) ou c.hidden. Le centre de
 * l'écran d'abord : ce que la caméra regarde (le paddock que montre le tutoriel) garde sa place, ce qui est au
 * bord se pousse (posées dans l'ordre de la liste, les dernières descendaient en cascade : en paysage sur
 * téléphone, « Paddock » sortait de l'écran et « Niche » prenait sa place sous la flèche du tutoriel). Une étiquette
 * prise se décale au plus près, en hauteur ou de côté (freeSpot) ; sans place dans l'écran, elle est cachée plutôt
 * que poussée dehors, ou loin de ce qu'elle nomme (MAX_SHIFT). c.rank : les bâtiments (0) se posent avant les animaux
 * (1), qui se poussent. opts.obstacles : ce que l'interface pose sur la vue ({ x, top, w, h } : la bulle d'aide, les
 * panneaux) — aucune étiquette dessous ; opts.bottom : le bas permis (le haut de la barre du bas, où « Caramel »
 * était coupé). placed : cases réutilisées (renvoie leur nombre). Trie cand sur place.
 */
export function layoutLabels(cand, m, W, H, minTop, placed = [], { obstacles = [], bottom = H - 2 } = {}) {
  for (let i = 0; i < m; i++) cand[i].d = Math.hypot(cand[i].x - W / 2, cand[i].top + cand[i].h / 2 - H / 2);
  // (tri par insertion : une trentaine d'étiquettes au plus, et pas de nouvel objet à chaque image)
  for (let i = 1; i < m; i++) {
    const c = cand[i];
    let j = i - 1;
    while (j >= 0 && ((cand[j].rank ?? 0) - (c.rank ?? 0) || cand[j].d - c.d) > 0) {
      cand[j + 1] = cand[j];
      j--;
    }
    cand[j + 1] = c;
  }
  let n = 0;
  const put = (x, top, w, h) => {
    const slot = placed[n] ?? (placed[n] = { x: 0, top: 0, w: 0, h: 0 });
    slot.x = x;
    slot.top = top;
    slot.w = w;
    slot.h = h;
    n++;
  };
  for (const o of obstacles) put(o.x, o.top, o.w, o.h);
  const low = Math.min(bottom, H - 2);
  for (let i = 0; i < m; i++) {
    const c = cand[i];
    _ask.x = c.x;
    _ask.top = Math.min(c.top, low - c.h);
    _ask.w = c.w;
    _ask.hh = c.h;
    _ask.minTop = minTop;
    _ask.bottom = low;
    _ask.W = W;
    c.hidden = !freeSpot(placed, n, _ask, _spot) || Math.hypot(_spot.x - c.x, _spot.y - c.top) > MAX_SHIFT;
    if (c.hidden) continue;
    c.x = _spot.x;
    c.y = _spot.y;
    put(c.x, c.y, c.w, c.h);
  }
  return n;
}

export class ManagementView {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.leaving = false;
    this.focus = new THREE.Vector3();
    this.height = 55;
    this.trans = null;
    this.lockPan = false;
    this.dummy = new THREE.PerspectiveCamera();
    this.raycaster = new THREE.Raycaster();
    this.labelEls = new Map();
    this.labelAcc = 0;
    this.items = [];
    this.glide = null; // { x, z, h } : la caméra y va doucement (choix dans la vue construction)
    this.build = new BuildMode(game, this);
    this.construct = new ConstructionView(game, this);
  }

  get ui() {
    return this.game.ui;
  }

  toggle() {
    if (this.active && !this.leaving) this.exit();
    else if (!this.active) this.enter();
  }

  /** Bouton 🏗️ Construire : la vue construction (depuis le jeu ou depuis la vue d'ensemble). */
  openBuild() {
    if (this.leaving) {
      // On quitte la vue d'ensemble (⬅️ Retour) et on touche 🏗️ tout de suite après : demi-tour vers la vue
      // construction (avant, le tap était perdu : on retombait dans le jeu normal).
      const cam = this.game.camera;
      this.leaving = false;
      this.trans = { t: 0, dur: 0.6, from: cam.position.clone(), fromQ: cam.quaternion.clone(), out: false };
      this.construct.open('hud');
      this.refreshBar();
      this.refreshLabels();
      return;
    }
    if (!this.active) this.enter('build');
    else if (!this.construct.active) {
      if (this.build.active) this.build.cancel();
      this.construct.open('view');
    }
  }

  /** La caméra glisse vers (x, z) à la hauteur h ; glisser ou zoomer soi-même l'arrête. */
  glideTo(x, z, height) {
    this.glide = { x, z, h: THREE.MathUtils.clamp(height, MIN_H, MAX_H) };
  }

  enter(mode = 'overview') {
    const g = this.game;
    if (!g.running || this.active || g.town?.refuses()) return; // (🏘️ on construit à la ferme)
    g.player.cancelGoTo();
    g.player.speed = 0;
    g.tapRing.visible = false;
    const cam = g.camera;
    this.saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
    this.focus.set(g.player.position.x, 0, g.player.position.z + 6);
    this.height = window.innerWidth < 640 ? 70 : 55; // sur téléphone, on voit un peu plus large
    this.trans = { t: 0, dur: 0.9, from: cam.position.clone(), fromQ: cam.quaternion.clone(), out: false };
    this.active = true;
    this.leaving = false;
    document.body.classList.add('mgmt');
    this.ui.closePanel();
    this.layer = h('div', { id: 'mgmt-labels' });
    this.bar = h('div', { id: 'mgmt-bar' });
    this.ui.root.append(this.layer, this.bar);
    this.barKey = '';
    this.glide = null;
    if (mode === 'build') this.construct.open('hud');
    this.refreshBar();
    this.refreshLabels();
    if (mode !== 'build') this.ui.toast(t('mgmt_hint'), 6000, { group: 'mgmt' });
  }

  exit() {
    if (!this.active || this.leaving) return;
    if (this.build.active) this.build.cancel();
    this.construct.close();
    this.ui.closePanel();
    this.leaving = true;
    this.glide = null;
    this.trans = { t: 0, dur: 0.7, from: this.game.camera.position.clone(), fromQ: this.game.camera.quaternion.clone(), out: true };
  }

  /** Fin de la vue : le joueur reprend la main, la caméra est revenue à sa place. */
  finish() {
    this.construct.close();
    // (le champ de vision du jeu revient, aussi quand la vue est quittée d'un coup : stop)
    if (this.saved) this.setFov(this.saved.fov ?? GAME_FOV);
    this.active = false;
    this.leaving = false;
    this.trans = null;
    document.body.classList.remove('mgmt');
    this.layer?.remove();
    this.bar?.remove();
    this.labelEls.clear();
    this.ui.renderStatus?.();
  }

  /** Arrêt immédiat (fin de partie, voyage). */
  stop() {
    if (!this.active) return;
    if (this.build.active) this.build.cancel();
    this.construct.close();
    if (this.saved) {
      this.game.camera.position.copy(this.saved.pos);
      this.game.camera.quaternion.copy(this.saved.quat);
    }
    this.finish();
  }

  /** Champ de vision de la caméra du jeu (°), seulement s'il change. */
  setFov(fov) {
    const cam = this.game.camera;
    if (Math.abs(cam.fov - fov) < 1e-3) return;
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }

  zoomBy(f) {
    this.glide = null;
    this.height = THREE.MathUtils.clamp(this.height * f, MIN_H, MAX_H);
  }

  recenter() {
    const p = this.game.player.position;
    this.glide = null;
    this.focus.set(p.x, 0, p.z + 6);
  }

  /**
   * Où la caméra veut être pour la vue d'en haut. Vue construction : presque d'aplomb
   * (la grille et les poignées se lisent mieux), sinon un peu de biais.
   */
  desired() {
    const w = this.game.world;
    const y = w.heightAt(this.focus.x, this.focus.z);
    const back = this.construct.active ? 0.16 : 0.5;
    this.lookAt = this.lookAt ?? new THREE.Vector3();
    this.lookAt.set(this.focus.x, y, this.focus.z);
    const d = this.height * FOV_K;
    this.dummy.position.set(this.focus.x, y + d, this.focus.z + d * back);
    this.dummy.lookAt(this.lookAt);
    this.wanted = this.wanted ?? { pos: this.dummy.position, quat: this.dummy.quaternion };
    return this.wanted;
  }

  update(dt, ctrl) {
    const cam = this.game.camera;
    if (!this.leaving) {
      const k = (this.height / window.innerHeight) * 1.25;
      if (!this.lockPan) {
        this.focus.x -= ctrl.look.dx * k;
        this.focus.z -= ctrl.look.dy * k;
      }
      const speed = this.height * 0.9;
      this.focus.x += ctrl.move.x * speed * dt;
      this.focus.z -= ctrl.move.y * speed * dt;
      if (ctrl.zoom) this.zoomBy(1 + ctrl.zoom * 0.08);
      // Glisser ou se déplacer soi-même arrête le trajet automatique de la caméra.
      if (this.glide && (ctrl.look.dx || ctrl.look.dy || ctrl.move.x || ctrl.move.y) && !this.lockPan) this.glide = null;
      const gl = this.glide;
      if (gl) {
        const a = Math.min(1, dt * 4);
        this.focus.x += (gl.x - this.focus.x) * a;
        this.focus.z += (gl.z - this.focus.z) * a;
        this.height += (gl.h - this.height) * a;
        if (Math.abs(gl.x - this.focus.x) + Math.abs(gl.z - this.focus.z) + Math.abs(gl.h - this.height) < 0.05) this.glide = null;
      }
      this.focus.x = THREE.MathUtils.clamp(this.focus.x, -110, 110);
      this.focus.z = THREE.MathUtils.clamp(this.focus.z, -110, 110);
    }
    const tr = this.trans;
    if (tr) {
      tr.t += dt / tr.dur;
      const e = smoothstep(Math.min(1, tr.t));
      const to = tr.out ? { pos: this.saved.pos, quat: this.saved.quat } : this.desired();
      cam.position.lerpVectors(tr.from, to.pos, e);
      cam.quaternion.slerpQuaternions(tr.fromQ, to.quat, e);
      const fov0 = this.saved.fov ?? GAME_FOV;
      this.setFov(tr.out ? OVERVIEW_FOV + (fov0 - OVERVIEW_FOV) * e : fov0 + (OVERVIEW_FOV - fov0) * e);
      if (tr.t >= 1) {
        this.trans = null;
        if (tr.out) {
          this.finish();
          return;
        }
      }
    } else {
      const d = this.desired();
      this.setFov(OVERVIEW_FOV);
      cam.position.lerp(d.pos, Math.min(1, dt * 10));
      cam.quaternion.slerp(d.quat, Math.min(1, dt * 10));
    }
    this.build.update(dt);
    this.construct.update(dt);
    this.labelAcc += dt;
    if (this.labelAcc > 0.5) {
      this.labelAcc = 0;
      this.refreshLabels();
      this.refreshBar();
    }
    this.placeLabels();
  }

  /** Vue de haut : on recule le brouillard d'autant que la caméra est montée. */
  liftFog() {
    const fog = this.game.scene.fog;
    const cam = this.game.camera.position;
    const up = Math.max(0, cam.y - this.game.world.heightAt(cam.x, cam.z));
    fog.near += up * 1.2;
    fog.far += up * 2;
  }

  /** Point du sol sous l'écran (sx, sy) : rayon contre le relief, sans tester toute la scène. */
  groundAt(sx, sy) {
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.game.camera);
    const { origin, direction } = this.raycaster.ray;
    if (direction.y > -0.01) return null;
    const w = this.game.world;
    let y = w.heightAt(this.focus.x, this.focus.z);
    const p = new THREE.Vector3();
    for (let i = 0; i < 5; i++) {
      const d = (y - origin.y) / direction.y;
      p.copy(origin).addScaledVector(direction, d);
      y = w.heightAt(p.x, p.z);
    }
    p.y = y;
    return p;
  }

  /** Toucher en vue d'ensemble : on ouvre directement la feuille d'actions, sans marcher. */
  onTap(sx, sy) {
    if (this.leaving) return;
    if (this.build.active) {
      this.build.onTap(sx, sy);
      return;
    }
    // Vue construction : toucher choisit un enclos, un bâtiment ou un équipement à modifier.
    if (this.construct.active) {
      this.construct.onTap(sx, sy);
      return;
    }
    const g = this.game;
    const ground = this.groundAt(sx, sy);
    const rc = this.raycaster;
    const roots = [...g.entities.values()].filter((e) => !e.ridden).map((e) => e.root);
    const hitA = rc.intersectObjects(roots, true).find((x) => !x.object.isSprite);
    if (hitA) {
      let o = hitA.object;
      while (o && !o.userData.entity) o = o.parent;
      if (o) {
        this.ui.openAnimalActions(o.userData.entity.data);
        return;
      }
    }
    // Un animal tout près du point touché (ils sont petits vus d'en haut).
    if (ground) {
      let best = null;
      let bestD = Math.max(1.2, this.height / 40);
      for (const e of g.entities.values()) {
        const d = Math.hypot(e.position.x - ground.x, e.position.z - ground.z) - e.radius;
        if (d < bestD && !e.ridden) {
          bestD = d;
          best = e;
        }
      }
      if (best) {
        this.ui.openAnimalActions(best.data);
        return;
      }
    }
    const eqHit = rc.intersectObjects(g.equipment.map((q) => q.mesh), true)[0];
    if (eqHit) {
      const q = g.equipment.find((x) => { let o = eqHit.object; while (o && o !== x.mesh) o = o.parent; return !!o; });
      if (q) {
        openEquipment(this.ui, q);
        return;
      }
    }
    const s = g.structures.pick(rc, ground);
    if (s) {
      openStructure(this.ui, s);
      return;
    }
    if (!ground) return;
    const kind = g.world.kindAt(ground.x, ground.z);
    if (kind && g.world.interactables.some((i) => i.kind === kind)) this.ui.openBuilding(kind);
  }

  refreshBar() {
    renderBar(this.ui, this);
  }

  // ---------------------------------------------------------------- étiquettes

  /** Liste des étiquettes : bâtiments de la ferme, constructions et animaux, avec leur état. */
  refreshLabels() {
    const g = this.game;
    const w = g.world;
    const st = g.structures;
    const care = (a) => st.needsCare(a);
    const here = g.animalsHere();
    const free = here.filter((a) => !st.homeOf(a));
    const items = [];
    const far = this.height > 85; // de très haut : étiquettes courtes (emoji + nombre)
    const status = (list, emoji) => (list.length ? ` · ${emoji} ${list.length}${list.some(care) ? ' ⚠️' : ''}` : '');
    // Vue construction : les noms (et la taille des enclos) ; toucher une étiquette choisit l'élément.
    const cv = this.construct.active ? this.construct : null;
    const size = (r) => ` · ${t('con_size', { w: fmt(r.hw * 2), d: fmt(r.hd * 2) })}`;
    for (const it of w.interactables) {
      if (it.kind === 'spot') continue;
      if (it.structure) continue; // porte d'une construction du joueur (salon de toilettage) : son étiquette vient plus bas
      // Clapier ou bergerie qui ne sert pas encore (ni lapin ni troupeau possible : src/sim/species.js) : décor, sans étiquette.
      if (!coreShown(g.profile, it.kind)) continue;
      const col = w.colliders.find((c) => c.kind === it.kind);
      let pos = col ? { x: col.x, z: col.z } : { x: it.x, z: it.z };
      if (it.kind === 'pen') pos = { x: PEN.x, z: PEN.z - 3 };
      if (it.kind === 'paddock') pos = { x: enclosure('paddock').x, z: enclosure('paddock').z };
      const name = it.kind === 'refuge' && !g.isHome ? t('bld_breeder') : t(`bld_${it.kind}`);
      if (cv) {
        const e = enclosure(it.kind);
        items.push({
          key: `b-${it.kind}`, x: pos.x, z: pos.z, y: 3, cls: 'mgmt-label building',
          text: `${BLD_ICON[it.kind] ?? '🏠'} ${name}${e && RESIZABLE_CORE.includes(it.kind) && !far ? size(e) : ''}`,
          tap: () => cv.tapLabel(it.kind),
        });
        continue;
      }
      let extra = '';
      if (it.kind === 'stable') extra = status(free.filter((a) => a.species === 'horse'), '🐴');
      if (it.kind === 'pen') extra = status(free.filter((a) => SPECIES[a.species].livestock), '🐑');
      if (it.kind === 'house' || it.kind === 'lodge') extra = status(free.filter((a) => a.species === 'cat'), '🐱');
      if (it.kind === 'kennel') extra = status(free.filter((a) => a.species === 'dog'), '🐶');
      if (it.kind === 'hutch') extra = status(free.filter((a) => a.species === 'rabbit'), '🐰');
      if (it.kind === 'vet') {
        const sick = here.filter((a) => a.sick);
        extra = sick.length ? ` · 🤒 ${sick.length} ⚠️` : '';
      }
      items.push({
        key: `b-${it.kind}`, x: pos.x, z: pos.z, y: 3, cls: 'mgmt-label building',
        text: far ? `${BLD_ICON[it.kind] ?? '🏠'}${extra.replace(' · ', ' ')}` : `${BLD_ICON[it.kind] ?? '🏠'} ${name}${extra}`,
        tap: () => this.ui.openBuilding(it.kind),
      });
    }
    for (const s of st.here()) {
      const def = STRUCTURES[s.type];
      if (def.cat === 'decor') continue;
      const res = st.residents(s);
      const warn = res.some(care) || st.droppings(s) > 3;
      const f = footprintOf(s);
      const cap = capacityOf(s);
      items.push({
        key: `s-${s.id}`, x: s.x, z: s.z - f.hd * 0.3, y: def.cat === 'home' ? 2.2 : 4, cls: 'mgmt-label structure',
        text: cv
          ? `${def.emoji} ${structureName(s.type)}${['enclosure', 'ranch'].includes(def.cat) && !far ? size(f) : ''}`
          : far
            ? `${def.emoji}${cap ? ` ${res.length}/${cap}` : ''}${warn ? ' ⚠️' : ''}`
            : `${def.emoji} ${structureName(s.type)}${cap ? ` · 👥 ${res.length}/${cap}` : ''}${warn ? ' ⚠️' : ''}`,
        tap: () => (cv ? cv.pick({ kind: 'structure', id: s.id }) : openStructure(this.ui, s)),
      });
    }
    // Équipements : on peut les toucher pour les déplacer (comme dans un jeu de construction).
    if (!far) {
      for (const q of g.equipment) {
        const low = q.def.stock !== null && !g.equipmentStock(q.eq);
        items.push({
          key: `e-${q.eq.id}`, x: q.pos.x, z: q.pos.z, y: 1.4, cls: `mgmt-label equip${low ? ' warn' : ''}`,
          text: `${EQUIPMENT[q.eq.type].emoji}${low ? ' ⚠️' : ''}`,
          tap: () => (cv ? cv.pick({ kind: 'equipment', id: q.eq.id }) : openEquipment(this.ui, q)),
        });
      }
    }
    if (!far && !cv) {
      for (const e of g.entities.values()) {
        if (e.ridden) continue;
        const a = e.data;
        const mark = a.sick ? ' 🤒' : care(a) ? ' ⚠️' : e.sleeping ? ' 💤' : '';
        items.push({
          key: `a-${a.id}`, entity: e, y: e.label.position.y, cls: `mgmt-label animal${mark.includes('⚠️') || a.sick ? ' warn' : ''}`,
          text: `${SPECIES[a.species].emoji} ${a.name}${mark}`,
          tap: () => this.ui.openAnimalActions(a),
        });
      }
    }
    this.items = items;
    const seen = new Set();
    for (const it of items) {
      seen.add(it.key);
      let el = this.labelEls.get(it.key);
      if (!el) {
        el = h('button', { class: it.cls, onClick: (ev) => { ev.stopPropagation(); if (!this.build.active) el.tapFn?.(); } });
        this.layer.append(el);
        this.labelEls.set(it.key, el);
      }
      el.tapFn = it.tap;
      if (el.textContent !== nbsp(it.text)) el.textContent = nbsp(it.text);
      if (el.className !== it.cls) el.className = it.cls;
      if (el.offsetWidth) el.labelW = el.offsetWidth;
      if (el.offsetHeight) el.labelH = el.offsetHeight;
    }
    for (const [k, el] of this.labelEls) {
      if (!seen.has(k)) {
        el.remove();
        this.labelEls.delete(k);
      }
    }
  }

  /**
   * Ce que l'interface pose sur la vue, où ne pas mettre d'étiquette : la bulle d'aide et les messages, le panneau du
   * joueur, la carte de la quête, le bouton de la caméra ; et le haut de la barre du bas. Relu deux fois par seconde
   * (une bulle arrive, part) : pas de mesure de la page à chaque image.
   */
  labelBounds(H) {
    const now = performance.now();
    const B = this.bounds ?? (this.bounds = { at: -1e9, obstacles: [], bottom: H - 2 });
    if (now - B.at < 500) return B;
    B.at = now;
    B.obstacles.length = 0;
    B.bottom = H - 2;
    const bar = this.bar?.getBoundingClientRect();
    if (bar && bar.height > 0) B.bottom = Math.min(B.bottom, bar.top - 4);
    for (const el of document.querySelectorAll(LABEL_OBSTACLES)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) B.obstacles.push({ x: (r.left + r.right) / 2, top: r.top, w: r.width, h: r.height });
    }
    return B;
  }

  /** Place les étiquettes à l'écran (chaque image). */
  placeLabels() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const cam = this.game.camera;
    const v = this.labelV ?? (this.labelV = new THREE.Vector3());
    const w = this.game.world;
    // (cases réutilisées d'une image à l'autre : pas de nouvel objet à chaque image)
    const placed = this.placedPool ?? (this.placedPool = []);
    const cand = this.labelCand ?? (this.labelCand = []);
    let m = 0;
    const dim = this.build.active || !!this.construct.sel;
    // Pas sous la barre du haut (boutons Animaux…Plus, --hud-bottom posé par UI.syncHudVars) : sur téléphone,
    // « Sellerie » et « Maison » étaient coupées par les boutons dans la vue construction.
    const minTop = (parseFloat(document.documentElement.style.getPropertyValue('--hud-bottom')) || 0) + 4;
    for (const it of this.items) {
      const el = this.labelEls.get(it.key);
      if (!el) continue;
      if (it.entity) v.copy(it.entity.position).setY(it.entity.position.y + it.y);
      else v.set(it.x, w.heightAt(it.x, it.z) + it.y, it.z);
      v.project(cam);
      if (v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      const wpx = el.labelW || 120;
      const hpx = el.labelH || 44;
      // (dans l'écran : « Maison », en haut à droite, dépassait du bord)
      const x = THREE.MathUtils.clamp(((v.x + 1) / 2) * W, wpx / 2 + 4, Math.max(wpx / 2 + 4, W - wpx / 2 - 4));
      const c = cand[m] ?? (cand[m] = { el: null, ax: 0, ay: 0, rank: 0, x: 0, top: 0, w: 0, h: 0, y: 0, d: 0, hidden: false });
      c.el = el;
      c.x = x;
      c.top = ((1 - v.y) / 2) * H - hpx / 2;
      c.ax = ((v.x + 1) / 2) * W;
      c.ay = ((1 - v.y) / 2) * H;
      c.rank = it.entity ? 1 : 0;
      c.w = wpx;
      c.h = hpx;
      m++;
    }
    // Une étiquette déjà posée là : on monte juste au-dessus d'elle (sous la barre du haut : on descend à la place),
    // le centre de l'écran d'abord (layoutLabels).
    layoutLabels(cand, m, W, H, minTop, placed, this.labelBounds(H));
    const op = dim ? '0.45' : '1';
    for (let i = 0; i < m; i++) {
      const { el, x, y, w, hidden } = cand[i];
      if (hidden) {
        if (el.style.display !== 'none') el.style.display = 'none';
        continue;
      }
      if (el.style.display) el.style.display = '';
      el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y)}px)`;
      if (el.style.opacity !== op) el.style.opacity = op;
      this.placeStem(cand[i]);
    }
  }

  /** Le fil entre une étiquette écartée et ce qu'elle nomme (CSS .mgmt-label::after). */
  placeStem({ el, x, y, w, h: high, ax, ay }) {
    const dx = ax - x;
    const dy = ay - (y + high / 2);
    const far = Math.hypot(dx, dy);
    // (le fil part du bord de l'étiquette, pas de son texte)
    const edge = far > 0 ? Math.min((w / 2) / (Math.abs(dx) / far || 1e-6), (high / 2) / (Math.abs(dy) / far || 1e-6)) : 0;
    const stem = far - edge > STEM_FROM ? `${Math.round(far - edge)}px` : '0px';
    if (el.stem === stem && stem === '0px') return;
    el.stem = stem;
    el.style.setProperty('--stem-o', `${Math.round(edge)}px`);
    el.style.setProperty('--stem', stem);
    el.style.setProperty('--stem-a', `${Math.round(THREE.MathUtils.radToDeg(Math.atan2(dy, dx)))}deg`);
  }
}
