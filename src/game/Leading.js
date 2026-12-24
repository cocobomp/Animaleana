// Chevaux menés en main, au licol (src/sim/leading.js) : à pied, un cheval marche à droite de l'enfant ; à cheval,
// un ou deux chevaux marchent à côté du cheval monté. La longe en 3D va de la main à l'anneau du licol. Arrivé au
// pré (le paddock), un gros bouton propose de lâcher le cheval ; dans l'écurie, de le mettre au box.
import * as THREE from 'three';

import { t } from '../i18n.js';
import { COLORS } from '../sim/gear.js';
import { canLeadInHand, isLedInHand, leadHold, leadSlot } from '../sim/leading.js';
import { armIK } from './models/avatarRig.js';
import { createLeadRope } from './models/leadRope.js';
import { ropePoint } from './models/neckRope.js';
import { horseSize } from './leadStep.js';
import { enclosure, inside } from './nav.js';
import { LeadButton } from '../ui/leadButton.js';

const BUTTON_EVERY = 0.25; // (s) le bouton du pré ou du box est revu quatre fois par seconde
const PASTURE_MARGIN = 0.8; // (m) bien entré dans le paddock
const PLAY_RADIUS = 14; // (m) un copain au pré, à cette distance au plus, vient jouer
const PLAY_TIME = 6; // (s) le petit galop de joie avec un copain
const DEFAULT_ROPE = 0xc0392b;
// Main droite de l'enfant qui tient la longe à pied (repère du torse : -x à sa droite, +z devant).
const HOLD = new THREE.Vector3(-0.19, 0.22, 0.3);
const HOLD_POLE = new THREE.Vector3(-0.7, -1, -0.3);
const RIGHT_HAND = 1;
const LEFT_HAND = 0;

const _hand = new THREE.Vector3();
const _ring = new THREE.Vector3();

/**
 * L'anneau du licol (ou du filet) sous la tête ; le nœud de la cordelette ; sinon un point sous le menton. Mis en cache
 * par harnachement.
 */
export function ringOf(e) {
  const md = e.model;
  const neckRope = e.gearGroup?.userData?.neckRope;
  if (neckRope && leadHold(e.data) === 'neckRope') return ropePoint(neckRope.mesh, neckRope.knot, _ring);
  if (e.leadRingGear !== e.gearGroup) {
    e.leadRingGear = e.gearGroup;
    e.leadRing = null;
    const under = (o) => {
      for (let p = o; p; p = p.parent) if (p === md.head) return true;
      return false;
    };
    for (const m of e.gearGroup?.userData?.meshes ?? []) {
      if (m.geometry?.type === 'TorusGeometry' && under(m)) e.leadRing = m;
    }
  }
  if (e.leadRing) return e.leadRing.getWorldPosition(_ring);
  const snout = md.dims?.snoutZ ?? 0.5;
  if (md.head) return md.head.localToWorld(_ring.set(0, -0.16 * snout, 0.72 * snout));
  return _ring.copy(e.position).setY(e.position.y + 1.2 * (e.scale ?? 1));
}

/** Couleur de la longe : celle du licol, ou de la cordelette. */
function ropeColor(a) {
  const c = (a.gear?.halter ?? a.gear?.neckRope)?.color;
  return (c && COLORS[c]) ?? DEFAULT_ROPE;
}

export class Leading {
  constructor(game) {
    this.game = game;
    this.ropes = new Map();
    this.button = new LeadButton();
    this.buttonT = 0;
  }

  /** Les chevaux menés en main ici, dans l'ordre du profil (le premier à droite). */
  led() {
    const g = this.game;
    const out = [];
    for (const a of g.profile?.animals ?? []) {
      if (!isLedInHand(a) || a.location !== g.profile.place) continue;
      const e = g.entities.get(a.id);
      // (pas celui qu'on fait monter dans le van : Vehicle.js le mène lui-même, avec sa corde)
      if (e && !e.ridden && !e.inside && !e.scripted && g.player.mount !== e) out.push(e);
    }
    return out;
  }

  /** Pourquoi on ne peut pas prendre ce cheval en main maintenant (texte), ou null (un autre animal suit librement). */
  refusal(a) {
    if (a.species !== 'horse') return null;
    const mounted = !!this.game.player.mount;
    const r = canLeadInHand(a, { led: this.led().length, mounted });
    if (r.ok || r.reason === 'needHalter') return null; // (sans licol : Game.toggleFollow le dit, ou il suit en liberté)
    return t(`r_${r.reason}`, { name: a.name, g: a.sex });
  }

  /** Le petit mot quand on prend un cheval en main. */
  takenText(a) {
    const key = this.game.player.mount ? 'lead_onMounted' : 'lead_on';
    return t(key, { name: a.name, g: a.sex });
  }

  update(dt) {
    const g = this.game;
    const pl = g.player;
    const list = this.led();
    const mounted = !!pl.mount;
    // (à pied : la taille du plus petit cheval mené, pour marcher à son pas ; 0 sinon)
    pl.leading = !mounted && list.length ? Math.min(...list.map((e) => e.scale ?? 1)) : 0;
    const seen = new Set();
    list.forEach((e, i) => {
      e.leadSlot = leadSlot(i, { mounted });
      e.leadSize = horseSize(e);
      seen.add(e.data.id);
    });
    for (const e of g.entities.values()) if (!seen.has(e.data.id)) e.leadSlot = null;
    if (pl.leading) this.holdRope(pl);
    for (const e of list) this.drawRope(e, pl, mounted);
    this.dropRopes(seen);
    this.buttonT -= dt;
    if (this.buttonT <= 0) {
      this.buttonT = BUTTON_EVERY;
      this.refreshButton(list, mounted);
    }
  }

  /** La main droite de l'enfant tient la longe, un peu devant lui (après l'animation de la marche). */
  holdRope(pl) {
    const a = pl.avatar;
    if (!a?.arms) return;
    armIK(a, RIGHT_HAND, HOLD, HOLD_POLE, 1);
    if (a.life) a.life.ropeAt = a.life.t; // (les doigts se referment sur la longe : avatarRig.js)
  }

  drawRope(e, pl, mounted) {
    let rope = this.ropes.get(e.data.id);
    if (!rope) {
      rope = createLeadRope(ropeColor(e.data));
      rope.userData.handheld = true; // (dans un bâtiment aussi : src/game/insideView.js)
      this.game.scene.add(rope);
      this.ropes.set(e.data.id, rope);
    }
    const a = pl.avatar;
    const hand = mounted && e.leadSlot?.side < 0 ? LEFT_HAND : RIGHT_HAND;
    a.root.updateWorldMatrix(true, true);
    if (a.hands?.[hand]) a.hands[hand].getWorldPosition(_hand);
    else _hand.copy(pl.position).setY(pl.position.y + 1);
    e.root.updateWorldMatrix(true, true);
    rope.update(_hand, ringOf(e));
  }

  /** Retire tout de suite la longe de ce cheval (lâché au pré, mis au box) : elle ne reste pas une image de plus. */
  dropRope(id) {
    this.dropRopes(new Set([...this.ropes.keys()].filter((x) => x !== id)));
    const e = this.game.entities.get(id);
    if (e) e.leadSlot = null;
  }

  dropRopes(keep) {
    for (const [id, rope] of this.ropes) {
      if (keep.has(id)) continue;
      this.game.scene.remove(rope);
      rope.dispose();
      this.ropes.delete(id);
    }
  }

  /** Où est ce cheval mené : 'pasture' (dans le paddock), 'box' (dans l'écurie, il a un box), ou null. */
  placeOf(e) {
    const g = this.game;
    const p = e.position;
    const pad = enclosure('paddock');
    if (g.isHome && pad && inside(pad, p.x, p.z, PASTURE_MARGIN)) return 'pasture';
    const pp = g.player.position;
    if (g.isHome && g.interiors?.roomAt?.('stable', pp.x, pp.z)) return 'box';
    return null;
  }

  refreshButton(list, mounted) {
    const first = list.find((e) => this.placeOf(e));
    if (!first || this.game.activities?.active || this.game.tripFlow?.active) {
      this.button.hide();
      return;
    }
    const where = this.placeOf(first);
    const a = first.data;
    if (where === 'pasture') {
      const label = t('lead_toPasture', { name: mounted && list.length > 1 ? list.map((e) => e.data.name).join(', ') : a.name });
      this.button.show('🌿', label, () => (mounted ? list.forEach((e) => this.toPasture(e.data)) : this.toPasture(a)));
    } else this.button.show('🏠', t('lead_toBox', { name: a.name }), () => this.toBox(a));
  }

  /** Lâcher au pré : il part brouter, se rouler, et jouer avec un copain s'il y en a un. */
  toPasture(a) {
    const g = this.game;
    a.following = false;
    a.stalled = false;
    delete a.zone;
    this.dropRope(a.id); // (la longe reste dans la main de l'enfant, pas entre lui et le cheval)
    g.unbridle(a, 'paddock'); // (au pré, jamais de filet ; il garde son licol)
    const e = g.entities.get(a.id);
    if (e) {
      e.rollSoon = true;
      e.emit('💚', 2);
      this.playWithFriend(e);
    }
    this.button.hide();
    g.ui.toast(t('lead_free', { name: a.name, g: a.sex }), 5000);
    g.interiors?.refreshVisuals?.();
  }

  /** Un copain libre au pré vient galoper avec lui. */
  playWithFriend(e) {
    const g = this.game;
    const mate = [...g.entities.values()].find((o) => o !== e && o.data.species === 'horse' && !o.ridden && !o.sleeping
      && !o.data.following && !o.data.stalled && !o.herdCtrl && o.position.distanceTo(e.position) < PLAY_RADIUS);
    if (!mate) return;
    for (const [x, y] of [[e, mate], [mate, e]]) {
      x.state = 'play';
      x.partner = y;
      x.timer = PLAY_TIME;
    }
  }

  /** Dans l'écurie : il va dans son box. */
  toBox(a) {
    const g = this.game;
    this.button.hide();
    this.dropRope(a.id);
    if (g.interiors.stall(a, null, true)) g.ui.toast(t('lead_boxed', { name: a.name, g: a.sex }), 4000);
  }

  dispose() {
    this.dropRopes(new Set());
    this.button.hide();
  }
}
