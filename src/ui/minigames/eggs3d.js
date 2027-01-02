// 🥚 « Ramasser les œufs » en 3D, dans le poulailler (src/game/care/coopInside.js) : les vraies poules couvent dans les
// pondoirs (createHen, src/game/models/henReal.js) ; le doigt gardé sur l'une la soulève doucement, elle descend du nid
// d'un petit saut et va picorer par terre ; la paille d'un nid sans poule se frotte pour trouver les œufs cachés ; un
// œuf pris suit le doigt et se pose dans le panier en osier : le bord du panier devient vert quand on va assez
// doucement, orange quand on va trop vite (il se casserait). La partie et la conduite sont celles du jeu dessiné
// (eggRound.js, eggControl dans eggs.js) : seule l'image change.
//
// Branché comme une corvée 3D (registerChore3d, src/ui/minigames/chores3d.js) ; sans poule chargée ou sans WebGL, le
// cadre garde le jeu dessiné.

import * as THREE from 'three';
import { CareStage } from '../../game/care/stage.js';
import { coopInsideSet, NESTS, NEST_ROW, BASKET, FLOOR_SPOTS } from '../../game/care/coopInside.js';
import { createHen, henApi, hasRealHen } from '../../game/models/henReal.js';
import { canvasTex, rng } from '../../game/care/textures.js';
import { registerChore3d } from './chores3d.js';
import { eggControl } from './eggControl.js';
import { STRAW_RUB, roundTotals, nextStep } from './eggRound.js';
import { BREAK_SPEED, EGG_COLORS } from '../../sim/hens.js';
import { clamp } from './draw.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const easeOut = (k) => 1 - (1 - k) ** 3;
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

/** Un œuf (un peu plus gros que nature : l'enfant le voit et le touche bien), sa hauteur. */
const EGG_H = 0.1;
/** Les œufs du nid sont posés sur la paille (au-dessus du rebord, on les voit). */
const EGG_ON_STRAW = 0.045;
/** La poule dans le nid : sa longueur, et la part de son corps cachée dans la paille. */
const HEN_LEN = 0.42;
const HEN_SINK = 0.22;
/** Soulevée : elle monte de LIFT_UP m ; descendue du nid : un saut de HOP_TIME s. */
const LIFT_UP = 0.13;
const HOP_TIME = 0.75;
const HOP_HIGH = 0.22;
/** Un œuf rendu, posé, cassé : durées (s). */
const SETTLE_TIME = 0.4;
const BROKEN_FADE = 1.4;
/** Le doigt : rayon de prise d'un œuf (unités du cadre), d'un nid, du panier (m). */
const HIT_EGG = 34;
const NEST_HIT_R = 0.3;
const BASKET_R = 0.2;
const BASKET_HIT = 1.35;
/** L'œuf tenu suit le doigt en douceur (demi-vie, s). */
const FOLLOW_HALF = 0.04;
/** La coquille de chaque couleur d'œuf (brun, blanc, bleu-vert, chocolat, crème : chaque race pond les siens). */
const SHELL = EGG_COLORS;

// ---------------------------------------------------------------- les objets

/** La forme d'un œuf (tour) : plus large en bas, pointu en haut ; origine au bas. */
function eggGeometry() {
  const pts = [];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    const y = (1 - Math.cos(a)) / 2;
    const r = Math.sin(a) * (y < 0.45 ? 0.5 : 0.5 - (y - 0.45) * 0.28) * 0.78;
    pts.push(new THREE.Vector2(Math.max(0.001, r) * EGG_H, y * EGG_H));
  }
  return new THREE.LatheGeometry(pts, 20);
}

/** Le panier en osier : tressage peint, fond, bord roulé, anse ; et l'anneau qui dit « doucement » (vert / orange). */
function basket(own) {
  const g = new THREE.Group();
  const weave = own(canvasTex(128, 64, (c, w, h) => {
    const r = rng(4);
    c.fillStyle = '#a9773f';
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) {
        c.fillStyle = `rgba(${200 + r() * 30},${150 + r() * 30},${80 + r() * 20},0.9)`;
        c.fillRect(x, y + 1, 14, 6);
      }
    }
  }, { key: 'eggBasket' }));
  weave.repeat.set(4, 1);
  const wicker = own(new THREE.MeshStandardMaterial({ map: weave, roughness: 0.9, side: THREE.DoubleSide }));
  const wall = new THREE.Mesh(own(new THREE.CylinderGeometry(BASKET_R, BASKET_R * 0.8, 0.14, 28, 1, true)), wicker);
  wall.position.y = 0.07;
  const bottom = new THREE.Mesh(own(new THREE.CircleGeometry(BASKET_R * 0.8, 28)), wicker);
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.004;
  const rimMat = own(new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.8 }));
  const rim = new THREE.Mesh(own(new THREE.TorusGeometry(BASKET_R, 0.014, 8, 32)), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.14;
  const handle = new THREE.Mesh(own(new THREE.TorusGeometry(BASKET_R * 0.95, 0.012, 8, 24, Math.PI)), rimMat);
  handle.position.y = 0.14;
  const glowMat = own(new THREE.MeshBasicMaterial({ color: 0x4fbf7a, transparent: true, opacity: 0.85, toneMapped: false }));
  const glow = new THREE.Mesh(own(new THREE.TorusGeometry(BASKET_R + 0.025, 0.018, 8, 40)), glowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.y = 0.15;
  glow.visible = false;
  // un torchon à carreaux au fond (les œufs posés dessus)
  const cloth = new THREE.Mesh(own(new THREE.CircleGeometry(BASKET_R * 0.75, 20)), own(new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.95 })));
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.y = 0.02;
  for (const m of [wall, bottom, rim, handle, cloth]) {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  g.add(glow);
  return { group: g, glow, glowMat };
}

/** Le tabouret sous le panier. */
function stool(own) {
  const g = new THREE.Group();
  const wood = own(new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }));
  const top = new THREE.Mesh(own(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 24)), wood);
  top.position.y = BASKET.y - 0.02;
  g.add(top);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(own(new THREE.CylinderGeometry(0.02, 0.025, BASKET.y - 0.04, 8)), wood);
    leg.position.set(Math.cos(a) * 0.15, (BASKET.y - 0.04) / 2, Math.sin(a) * 0.15);
    g.add(leg);
  }
  g.traverse((o) => { o.castShadow = o.receiveShadow = !!o.isMesh; });
  g.position.set(BASKET.x, 0, BASKET.z);
  return g;
}

/** La paille qui cache les œufs d'un nid sans poule : un petit tas, et des brins qui dépassent. */
function strawPile(own, mats, at, seed) {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(own(new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), mats.straw);
  mound.scale.set(1, 0.55, 0.85);
  mound.castShadow = true;
  g.add(mound);
  const r = rng(seed);
  const stalkMat = own(new THREE.MeshStandardMaterial({ color: 0xe6c66a, roughness: 0.9 }));
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(own(new THREE.CylinderGeometry(0.004, 0.004, 0.12 + r() * 0.08, 4)), stalkMat);
    const a = r() * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.12 * r(), 0.05 + r() * 0.04, Math.sin(a) * 0.1 * r());
    s.rotation.set((r() - 0.5) * 2.4, r() * 3, (r() - 0.5) * 2.4);
    g.add(s);
  }
  g.position.copy(at);
  return g;
}

/**
 * Ses tirages au nid : jamais de marche (calm 1) ni de becquée (la tête sortait du pondoir) — elle couve, tranquille
 * (le cerveau de createHen picore sous 0,65 et regarde autour d'elle sous 0,5 : ces tirages restent au-dessus).
 */
const BROODY_MIN = 0.7;
const broody = () => BROODY_MIN + Math.random() * (1 - BROODY_MIN - 0.01);

/** Une poule qui couve dans son nid, ou null (GLB pas chargé). */
function sittingHen(hen, at, keep) {
  const g = createHen({ coat: hen?.kind ?? 'rousse', calm: 1, rand: broody, keep });
  if (!g) return null;
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(v3());
  g.scale.setScalar(HEN_LEN / Math.max(0.05, size.x, size.z));
  const h = size.y * g.scale.x;
  const body = g.children[0];
  body.rotation.y = 0;
  const holder = new THREE.Group();
  holder.add(g);
  // (de trois quarts, la tête vers le panier)
  g.rotation.y = -Math.PI / 2 + 0.55;
  holder.position.copy(at).add(v3(0, -h * HEN_SINK, 0.02));
  holder.userData.rest = holder.position.clone();
  return holder;
}

// ---------------------------------------------------------------- la scène

/** Ouvre la scène du poulailler (sans animal) ; null : le jeu dessiné. */
function openEggScene(ui, chore, host, above) {
  if (!hasRealHen()) return null;
  let scene = null;
  try {
    scene = new CareStage({ game: ui.game ?? null, a: null, noAnimal: true, set: coopInsideSet });
  } catch (e) {
    console.warn('[care3d] poulailler 3D impossible, jeu dessiné', e?.message ?? e);
    try {
      scene?.dispose();
    } catch {
      /* rien */
    }
    return null;
  }
  host.insertBefore(scene.canvas, above);
  ui.vxCover = (ui.vxCover ?? 0) + 1;
  scene.release = () => {
    ui.vxCover = Math.max(0, (ui.vxCover ?? 1) - 1);
  };
  return scene;
}

/** Où est l'œuf k d'un nid de n œufs (dans le creux de paille). */
function nestSpot(i, k, n) {
  const at = NESTS[i];
  const spread = NEST_ROW.w * 0.42;
  const x = n > 1 ? (k / (n - 1) - 0.5) * spread : 0;
  return v3(at.x + x, at.y + EGG_ON_STRAW, at.z + 0.07 + (k % 2) * 0.04);
}

/** Où se pose le k-ième œuf du panier. */
function basketSpot(k) {
  const a = k * 2.4;
  const r = k === 0 ? 0 : 0.05 + 0.06 * ((k % 3) / 2);
  return v3(BASKET.x + Math.cos(a) * r, BASKET.y + 0.022 + Math.floor(k / 7) * 0.03, BASKET.z + Math.sin(a) * r * 0.8);
}

export function eggs3dGame(ctx) {
  const sc = ctx.scene;
  const own = [];
  const keep = (x) => {
    own.push(x);
    return x;
  };
  const root = new THREE.Group();
  sc.scene.add(root);
  const reduced = !!ctx.reducedMotion;
  const bk = basket(keep);
  bk.group.position.copy(BASKET);
  root.add(bk.group, stool(keep));
  const eggGeo = keep(eggGeometry());
  const shellMats = Object.fromEntries(Object.entries(SHELL).map(([k, c]) => [k, keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }))]));
  const yolkMat = keep(new THREE.MeshStandardMaterial({ color: 0xf2b21c, roughness: 0.3 }));

  // la conduite commune (eggs.js), avec les repères de cette scène
  const view = {
    hitEgg(p) {
      let best = null;
      let bd = HIT_EGG;
      for (const e of c.round.eggs) {
        if (e.state !== 'shown') continue;
        const q = sc.project(eggs[e.id].mesh.position.clone().add(v3(0, EGG_H / 2, 0)));
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) {
          bd = d;
          best = e.id;
        }
      }
      return best;
    },
    hitNest(p) {
      for (let i = 0; i < c.round.nests.length; i++) {
        const at = NESTS[i].clone().add(v3(0, 0.12, 0));
        const q = sc.project(at);
        if (Math.hypot(q.x - p.x, q.y - p.y) < sc.projectRadius(at, NEST_HIT_R)) return i;
      }
      return null;
    },
    overBasket(p) {
      const at = BASKET.clone().add(v3(0, 0.1, 0));
      const q = sc.project(at);
      return Math.hypot(q.x - p.x, q.y - p.y) < sc.projectRadius(at, BASKET_R * BASKET_HIT * 2);
    },
    at(kind, id) {
      if (kind === 'basket') return sc.project(BASKET.clone().add(v3(0, 0.2, 0)));
      if (kind === 'egg') return sc.project(eggs[id].mesh.position);
      return sc.project(NESTS[id] ?? NESTS[1]);
    },
    onEvent: (ev) => react(ev),
  };
  const c = eggControl(ctx, view);

  // les œufs, les poules qui couvent, la paille
  const eggs = c.round.eggs.map((e) => {
    const n = c.round.nests[e.nest];
    const mesh = new THREE.Mesh(eggGeo, shellMats[e.color] ?? shellMats.brun);
    mesh.castShadow = true;
    mesh.position.copy(nestSpot(e.nest, n.eggs.indexOf(e.id), n.eggs.length));
    mesh.rotation.z = (n.eggs.indexOf(e.id) - 1) * 0.4;
    mesh.visible = false;
    root.add(mesh);
    return { mesh, home: mesh.position.clone(), anim: null, shown: 0 };
  });
  const hens = c.round.nests.map((n) => {
    if (n.cover !== 'hen') return null;
    const h = sittingHen(n.hen, NESTS[n.i], keep);
    if (h) root.add(h);
    return h ? { holder: h, hop: null, shake: 0 } : null;
  });
  // (pas de poule chargée pour ce nid : il est caché sous la paille, la partie le traite pareil)
  c.round.nests.forEach((n, i) => {
    if (n.cover === 'hen' && !hens[i]) n.cover = 'straw';
  });
  const piles = c.round.nests.map((n) => {
    if (n.cover !== 'straw') return null;
    const pile = strawPile(keep, sc.decor.materials, NESTS[n.i], 7 + n.i);
    root.add(pile);
    return pile;
  });

  // la caméra : les trois pondoirs et le panier, un peu d'en haut
  sc.frame([
    NESTS[0].clone().add(v3(-0.3, NEST_ROW.h + 0.05, 0)), NESTS[2].clone().add(v3(0.3, NEST_ROW.h + 0.05, 0)),
    BASKET.clone().add(v3(-0.25, -0.05, 0.2)), BASKET.clone().add(v3(0.25, -0.05, 0.2)),
  ], { dir: [0, 0.55, 1], pad: 1.08, now: true });

  let placedCount = 0;
  /** Les événements de la partie, vus par la 3D (la conduite en fait les mots et les sons). */
  function react(ev) {
    if (ev.type === 'fuss' && hens[ev.nest]) hens[ev.nest].shake = reduced ? 0 : 0.5;
    if (ev.type === 'lifted' && hens[ev.nest]) hens[ev.nest].hop = 0;
    if (ev.type === 'placed' || ev.type === 'broken') {
      const e = eggs[ev.egg];
      e.anim = { kind: ev.type, from: e.mesh.position.clone(), to: basketSpot(placedCount++), t: 0 };
    }
    if (ev.type === 'back') {
      const e = eggs[ev.egg];
      e.anim = { kind: 'back', from: e.mesh.position.clone(), to: e.home.clone(), t: 0 };
    }
  }

  function updateHen(i, dt) {
    const h = hens[i];
    if (!h) return;
    const n = c.round.nests[i];
    const g = h.holder;
    g.children[0].userData.step?.(dt);
    if (h.hop === null) {
      const k = easeInOut(n.lift);
      g.position.copy(g.userData.rest).add(v3(0, k * LIFT_UP, 0.02 * k));
      g.rotation.z = Math.sin(ctx.time * 30) * h.shake * 0.08;
      h.shake = Math.max(0, h.shake - dt);
      return;
    }
    // descendue du nid : un petit saut en arc jusqu'au plancher, puis elle picore
    h.hop = Math.min(1, h.hop + dt / (reduced ? HOP_TIME / 3 : HOP_TIME));
    const k = easeInOut(h.hop);
    const from = g.userData.rest.clone().add(v3(0, LIFT_UP, 0.02));
    const to = FLOOR_SPOTS[i] ?? FLOOR_SPOTS[0];
    g.position.lerpVectors(from, to, k);
    g.position.y += Math.sin(k * Math.PI) * HOP_HIGH;
    g.rotation.z = 0;
    if (h.hop >= 1 && !h.landed) {
      h.landed = true;
      henApi(g.children[0])?.peck(4);
    }
  }

  function updateEgg(e, st, dt) {
    const m = e.mesh;
    m.visible = st !== 'hidden';
    if (st === 'shown' && e.shown < 1) {
      e.shown = Math.min(1, e.shown + dt * 4);
      m.scale.setScalar(reduced ? 1 : 0.6 + 0.4 * easeOut(e.shown) + Math.sin(e.shown * Math.PI) * 0.15);
    }
    if (st === 'held' && c.pointer) {
      const goal = sc.pointAtDepth(c.pointer.x, c.pointer.y, sc.camera.position.distanceTo(BASKET) * 0.92);
      const k = 1 - Math.pow(0.5, dt / FOLLOW_HALF);
      m.position.lerp(goal.sub(v3(0, EGG_H / 2, 0)), k);
      m.rotation.z *= 1 - k;
      return;
    }
    if (!e.anim) return;
    const a = e.anim;
    a.t += dt;
    const k = easeOut(clamp(a.t / SETTLE_TIME));
    m.position.lerpVectors(a.from, a.to, k);
    if (a.kind === 'placed') m.scale.set(1 + Math.sin(k * Math.PI) * 0.12, 1 - Math.sin(k * Math.PI) * 0.12, 1 + Math.sin(k * Math.PI) * 0.12);
    if (a.kind === 'broken' && a.t > SETTLE_TIME) breakEgg(e, a);
  }

  /** L'œuf cassé : la coquille s'ouvre, un peu de jaune, puis tout s'efface en douceur. */
  function breakEgg(e, a) {
    if (!a.yolk) {
      a.yolk = new THREE.Mesh(keep(new THREE.SphereGeometry(0.03, 14, 8)), yolkMat);
      a.yolk.scale.set(1, 0.35, 1);
      a.yolk.position.copy(a.to).add(v3(0, 0.006, 0));
      root.add(a.yolk);
      e.mesh.material = e.mesh.material.clone();
      keep(e.mesh.material);
      e.mesh.material.transparent = true;
    }
    const fade = clamp((a.t - SETTLE_TIME) / BROKEN_FADE);
    e.mesh.scale.set(1.2, 0.45, 1.2);
    e.mesh.material.opacity = 1 - fade;
    a.yolk.scale.setScalar(1 - fade * 0.9).multiply(v3(1, 0.35, 1));
    if (fade >= 1) {
      e.mesh.visible = false;
      a.yolk.visible = false;
    }
  }

  return {
    peek: () => ({
      ...roundTotals(c.round), step: nextStep(c.round), held: c.held, round: c.round,
      eggs: eggs.map((e) => sc.project(e.mesh.position.clone().add(v3(0, EGG_H / 2, 0)))),
      nests: NESTS.map((n) => sc.project(n.clone().add(v3(0, 0.12, 0)))), basket: sc.project(BASKET.clone().add(v3(0, 0.1, 0))),
    }),
    update(dt) {
      c.update(dt);
      c.round.nests.forEach((n, i) => {
        updateHen(i, dt);
        const pile = piles[i];
        if (pile) {
          const k = clamp(n.rub / STRAW_RUB);
          pile.scale.set(1 + k * 0.4, Math.max(0.02, 1 - k), 1 + k * 0.3);
          pile.visible = k < 1;
        }
      });
      c.round.eggs.forEach((e) => updateEgg(eggs[e.id], e.state, dt));
      const over = c.held !== null && c.pointer && view.overBasket(c.pointer);
      bk.glow.visible = !!over;
      if (over) bk.glowMat.color.setHex(c.speed() > BREAK_SPEED ? 0xf0a040 : 0x4fbf7a);
    },
    down: c.down,
    move: c.move,
    up: c.up,
    draw() {},
    destroy() {
      sc.scene.remove(root);
      for (const x of own) x.dispose?.();
    },
  };
}

registerChore3d('eggs', { open: openEggScene, game: eggs3dGame });
