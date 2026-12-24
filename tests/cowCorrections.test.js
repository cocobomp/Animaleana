// Corrections des vaches réalistes après les contre-vérifications (beauté et jeu) : grain sans taches fantômes, ventre
// blanc net, chignon des vaches sans cornes et des veaux, poil long de la Highland, mangeoire, sabots des veaux, sol en se
// couchant, cornes de la Hérens, taureau dans le van. GLB chargés dans node sans textures ; tout est déterministe (pas de
// temps fixe, aucun tirage au hasard).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildRealCowModel, POLL_CAP, animateRealCow, FEED_Y } from '../src/game/models/cowReal.js';
import { COW_GRAIN, makeCowUniforms, setCowCoat, cowMaterial } from '../src/game/models/cowCoat.js';
import { cowBuild } from '../src/sim/cowLook.js';
import { resolveLook, createAnimal, growthScale } from '../src/sim/animal.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';

let G;
beforeAll(async () => {
  G = await loadRealCowGltf();
}, 120000);

const lookOf = (breed, o = {}) => ({
  ...resolveLook('cow', breed, o.color ?? 0), seed: 4242, sex: o.sex ?? 'f', ...(o.calf ? { calf: true } : {}), ...(o.young ? { young: true } : {}),
  ...(o.udderFill !== undefined ? { udderFill: o.udderFill } : {}),
});
const cow = (breed, o = {}) => buildRealCowModel(lookOf(breed, o), breed, G);
const _v = new THREE.Vector3();

describe('robe', () => {
  it('grain de même clarté dans les taches et hors taches : peint sans photo, aucun facteur à corriger', () => {
    expect(COW_GRAIN.cow).toEqual([1, 1]);
    expect(COW_GRAIN.bull).toEqual([1, 1]);
    for (const [kind, k] of [['cow', COW_GRAIN.cow], ['bull', COW_GRAIN.bull]]) {
      const u = makeCowUniforms();
      setCowCoat(u, cowBuild(lookOf('retinta'), { breed: 'retinta', sex: kind === 'bull' ? 'm' : 'f' }), kind);
      expect([u.cGrain.value.x, u.cGrain.value.y]).toEqual(k);
    }
    // (le shader applique le facteur au grain d'après le champ des taches du masque)
    const { mat } = cowMaterial(null, makeCowUniforms());
    const sh = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
    mat.onBeforeCompile(sh);
    expect(sh.fragmentShader).toMatch(/mix\(cGrain\.x, cGrain\.y, smoothstep\(0\.4, 0\.6, mk\.r\)\)/);
    // (ventre blanc par une ligne nette — plus de rampe grise de 28 % de la hauteur du tronc, tache effacée à 80 %)
    // (bord net de près, fondu sur quelques centimètres de loin : farCoat.js)
    expect(sh.fragmentShader).toContain('bellyEdge = mix(0.012, 0.045, fcFar);');
    expect(sh.fragmentShader).toContain('bellyW = smoothstep(-bellyEdge, bellyEdge, wb)');
    expect(sh.fragmentShader).not.toMatch(/belly \* 0\.8/);
  });
});

describe('sans cornes : un chignon, plus de pyramides', () => {
  /** Plus grande distance des sommets de la corne gauche (poids > 0,3) à la base de son os, en unités du modèle et de la tête (le veau a la tête 1,3 fois plus grosse). */
  const hornReach = (md) => {
    md.root.updateMatrixWorld(true);
    const P = md.anim.base.prim;
    const o = md.bone('hornL').getWorldPosition(new THREE.Vector3());
    const s = md.root.scale.x * md.headBone.scale.x;
    let far = 0;
    for (let i = 0; i < P.count; i++) {
      if (P.part[i * 4] < 0.3 || P.pos[i * 3] < 0) continue;
      md.mesh.getVertexPosition(i, _v).applyMatrix4(md.mesh.matrixWorld);
      far = Math.max(far, _v.distanceTo(o) / s);
    }
    return far;
  };
  /** Plus grand étirement des arêtes qui touchent la corne (longueur posée / longueur au repos du modèle). */
  const hornStretch = (md) => {
    md.root.updateMatrixWorld(true);
    const P = md.anim.base.prim;
    const idx = md.mesh.geometry.index.array;
    const s = md.root.scale.x;
    const w = (i) => md.mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(md.mesh.matrixWorld).divideScalar(s);
    let worst = 0;
    for (let t = 0; t < idx.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = idx[t + e];
        const b = idx[t + ((e + 1) % 3)];
        if (P.part[a * 4] < 0.1 && P.part[b * 4] < 0.1) continue;
        const rest = Math.hypot(P.pos[a * 3] - P.pos[b * 3], P.pos[a * 3 + 1] - P.pos[b * 3 + 1], P.pos[a * 3 + 2] - P.pos[b * 3 + 2]);
        if (rest < 1e-4) continue;
        worst = Math.max(worst, w(a).distanceTo(w(b)) / rest);
      }
    }
    return worst;
  };

  it('Angus, Charolaise et les veaux : corne écrasée en bosse (moins de 8,5 cm de la base, plus de 12 cm pour une corne), peinte de la robe, peau jamais étirée', () => {
    const horned = cow('holstein');
    horned.staticPose('stand');
    expect(hornReach(horned)).toBeGreaterThan(0.12);
    horned.dispose();
    for (const [b, o] of [['angus', {}], ['charolaise', {}], ['wagyu', { calf: true }], ['herens', { calf: true }], ['highland', { calf: true }], ['holstein', { calf: true }]]) {
      const md = cow(b, o);
      const tag = `${b} ${JSON.stringify(o)}`;
      md.staticPose('stand');
      expect(md.build.hornSize, tag).toBe(0);
      expect(hornReach(md), tag).toBeLessThan(0.085);
      expect(hornStretch(md), tag).toBeLessThan(2.6);
      // (aucun sommet peint couleur corne)
      const part = md.mesh.geometry.attributes.cowPart.array;
      let horn = 0;
      for (let i = 0; i < part.length; i += 4) horn = Math.max(horn, part[i]);
      expect(horn, tag).toBe(0);
      md.dispose();
    }
    // (le veau a de petits boutons de corne, l'adulte sans cornes un chignon à peine bombé)
    expect(POLL_CAP.calf).toBeGreaterThan(POLL_CAP.adult);
  });

  it('les races à cornes gardent leurs cornes couleur corne (Holstein, Normande, génisse Highland)', () => {
    for (const [b, o] of [['holstein', {}], ['normande', {}], ['highland', { young: true }]]) {
      const md = cow(b, o);
      const part = md.mesh.geometry.attributes.cowPart.array;
      let horn = 0;
      for (let i = 0; i < part.length; i += 4) horn = Math.max(horn, part[i]);
      expect(horn, b).toBeGreaterThan(0.9);
      md.dispose();
    }
  });
});

describe('poil long de la Highland', () => {
  it('mèches serrées, étroites ; frange dense ; veau poilu (70 % de la longueur, toute la densité)', () => {
    const f = cow('highland');
    const calf = cow('highland', { calf: true });
    const g = f.hair.geometry;
    // (plus de 2 000 mèches, une carte chacune, semées deux fois plus serré que les anciennes cartes croisées)
    expect(g.userData.cards).toBeGreaterThan(2000);
    // (cartes étroites : 4,8 cm au plus à leur plus large, au lieu de 7,2 cm — feuilles plates)
    const pos = g.attributes.position.array;
    const uv = g.attributes.uv.array;
    let widest = 0;
    for (let v = 0; v + 1 < pos.length / 3; v += 2) {
      if (Math.abs(uv[v * 2 + 1] - 1 / 3) > 1e-3) continue;
      widest = Math.max(widest, Math.hypot(pos[v * 3] - pos[v * 3 + 3], pos[v * 3 + 1] - pos[v * 3 + 4], pos[v * 3 + 2] - pos[v * 3 + 5]));
    }
    expect(widest).toBeLessThan(0.05);
    // (veau : poil à 75 % de celui de l'adulte, frange à 70 %, presque autant de mèches)
    expect(calf.build.hair).toBeGreaterThan(0.7 * f.build.hair);
    expect(calf.build.fringe).toBeGreaterThan(0.65 * f.build.fringe);
    expect(calf.hair.geometry.userData.cards).toBeGreaterThan(0.9 * g.userData.cards);
    if (process.env.COW_LOG) {
      const tri = (m) => (m.hair.geometry.index ? m.hair.geometry.index.count : m.hair.geometry.attributes.position.count) / 3;
      const bull = cow('highland', { sex: 'm' });
      console.log('MECHES', JSON.stringify({ vache: [g.userData.cards, tri(f)], veau: [calf.hair.geometry.userData.cards, tri(calf)], taureau: [bull.hair?.geometry.userData.cards, bull.hair ? tri(bull) : 0] }));
      bull.dispose();
    }
    f.dispose();
    calf.dispose();
  });
});

/** Le modèle dans un groupe à la taille de l'animal (look.scale), comme dans le jeu (AnimalEntity.scaleGroup). */
const inScene = (md, scale) => {
  const g = new THREE.Group();
  g.scale.setScalar(scale);
  g.add(md.root);
  g.updateMatrixWorld(true);
  return g;
};
const st = (o = {}) => ({ v: 0, moving: false, size: 1, posture: 'stand', action: null, ...o });
/** Sole la plus basse d'un pied (repère du monde). */
const soleLow = (md, k) => {
  md.root.updateMatrixWorld(true);
  let lo = Infinity;
  for (const p of md.anim.solePts[k]) lo = Math.min(lo, p.clone().applyMatrix4(md.legs[k].paw.matrixWorld).y);
  return lo;
};

describe('mangeoire de la bergerie', () => {
  it('toutes les races, petites comprises (Highland, Hérens, Bretonne), et les taureaux : la bouche au foin (62 cm), sabots au sol', () => {
    const out = {};
    for (const [b, o] of [['holstein', {}], ['normande', {}], ['highland', {}], ['herens', {}], ['bretonne_pie_noire', {}], ['charolaise', {}], ['angus', {}],
      ['highland', { sex: 'm' }], ['hereford', { sex: 'm' }], ['holstein', { young: true }]]) {
      const look = lookOf(b, o);
      const md = buildRealCowModel(look, b, G);
      const s = look.scale ?? 1;
      inScene(md, s);
      md.staticPose('stand');
      let front = -Infinity;
      for (let f = 0; f < 180; f++) {
        md.anim.update(1 / 30, st({ action: 'eat', reachY: 0.62, size: s }));
        md.root.parent.updateMatrixWorld(true);
        if (f > 120) front = Math.max(front, Math.min(soleLow(md, 0), soleLow(md, 1)));
      }
      out[`${b} ${JSON.stringify(o)}`] = { mouth: md.anim.mouthW?.y ?? -1, front };
      md.dispose();
    }
    if (process.env.COW_LOG) console.log('BOUCHES', JSON.stringify(out));
    for (const [tag, r] of Object.entries(out)) {
      expect(Math.abs(r.mouth - 0.62), tag).toBeLessThan(0.05);
      // (sabots avant posés : la Holstein relevait déjà ses antérieurs de 1,2 cm à l'auge)
      expect(r.front, `${tag} sabots avant`).toBeLessThan(0.015);
    }
  });
});

/** Entité minimale (comme AnimalEntity) autour d'un modèle, à la taille de l'animal. */
const entity = (md, a, scale) => {
  const root = new THREE.Group();
  const sg = new THREE.Group();
  sg.scale.setScalar(scale);
  sg.add(md.root);
  root.add(sg);
  const e = { model: md, root, scale, heading: 0, speed: 0, state: 'idle', time: 3, phase: 1.3, timer: 99, data: a, stage: 'adult', partner: null, target: new THREE.Vector3() };
  Object.defineProperty(e, 'position', { get: () => root.position });
  return e;
};

describe('mangeoire : le veau, trop petit, mange le foin tombé au pied', () => {
  it('à la mangeoire de la bergerie, la vache et la génisse mangent le foin à sa hauteur, le veau broute au pied', () => {
    for (const [days, want] of [[80, 'eat'], [14, 'eat'], [3, 'graze']]) {
      const a = createAnimal({ species: 'cow', breed: 'highland', sex: 'f', colorIndex: 0, ageDays: days, seed: 7, rng: () => 0.42 });
      const stage = days < 8 ? { calf: true } : days < 24 ? { young: true } : {};
      const md = buildRealCowModel({ ...a.look, sex: 'f', ...stage }, 'highland', G);
      const e = entity(md, a, a.look.scale * growthScale(a));
      e.state = 'eat';
      e.goal = { eq: { type: 'penFeeder' } };
      for (let f = 0; f < 30; f++) animateRealCow(e, 1 / 30, false);
      expect(e.cowSt.action, `${days} j`).toBe(want);
      expect(e.cowSt.reachY, `${days} j`).toBe(want === 'eat' ? FEED_Y.penFeeder : null);
      md.dispose();
    }
  });
});

/**
 * Allure ou gambade comme en jeu (mesure de la contre-vérification) : la vache dans son groupe à la taille de l'animal,
 * avancée à la vitesse du jeu (m/s), mixeur à 30 images/s ; après 3 s, glissement de l'onglon pendant chaque appui
 * (sole la plus basse à moins d'1 cm du sol, dans le monde) : liste des glissements (m).
 */
function gaitSlips(breed, o, speed, { secs = 10, action = null } = {}) {
  const look = lookOf(breed, o);
  const md = buildRealCowModel(look, breed, G);
  const s = (look.scale ?? 1) * (o.calf ? 0.5 : 1);
  const g = inScene(md, s);
  const a = md.anim;
  const scale = s * (md.size ?? 1);
  const dt = 1 / 30;
  const stt = st({ v: speed / scale, moving: speed > 0.06, size: scale, action });
  const prev = md.legs.map(() => null);
  const cur = md.legs.map(() => 0);
  const slips = [];
  let lowest = Infinity;
  for (let f = 0; f < Math.round((3 + secs) / dt); f++) {
    g.position.z += speed * dt;
    g.updateMatrixWorld(true);
    a.update(dt, stt);
    md.root.updateMatrixWorld(true);
    if (f < 3 / dt) continue;
    md.legs.forEach((leg, l) => {
      let lo = Infinity;
      for (const p of a.solePts[l]) lo = Math.min(lo, p.clone().applyMatrix4(leg.paw.matrixWorld).y);
      lowest = Math.min(lowest, lo);
      const toe = a.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld);
      toe.lo = lo;
      if (prev[l]) {
        const d = Math.hypot(toe.x - prev[l].x, toe.z - prev[l].z);
        if (lo < 0.01 && prev[l].lo < 0.01) cur[l] += d;
        else if (cur[l] > 0) {
          slips.push(cur[l]);
          cur[l] = 0;
        }
      }
      prev[l] = toe;
    });
  }
  md.dispose();
  return { slips, lowest, n: slips.length, over1: slips.filter((x) => x > 0.01).length, max: Math.max(0, ...slips) };
}

describe('sabots des veaux', () => {
  it.each([
    ['highland', 1.0], ['holstein', 1.0], ['bretonne_pie_noire', 4.2], ['hereford', 4.2], ['normande', 2.4],
  ])('veau %s à %s m/s : les sabots posés ne glissent pas (pas plus d\'1 cm par appui)', (b, v) => {
    const r = gaitSlips(b, { calf: true }, v);
    if (process.env.COW_LOG) console.log('GLISSE', b, v, r.n, r.over1, (r.max * 100).toFixed(1));
    expect(r.n).toBeGreaterThan(10);
    expect(r.over1, `${b} ${v} : ${r.over1} appuis sur ${r.n} glissent de plus d'1 cm (max ${(r.max * 100).toFixed(1)} cm)`).toBe(0);
  }, 120000);

  it.each(['holstein', 'highland'])('veau %s qui gambade sur place : les sabots qui retombent ne glissent pas', (b) => {
    const r = gaitSlips(b, { calf: true }, 0, { action: 'play', secs: 8 });
    if (process.env.COW_LOG) console.log('GAMBADE', b, r.n, r.over1, (r.max * 100).toFixed(1), (r.lowest * 100).toFixed(1));
    expect(r.n).toBeGreaterThan(8);
    expect(r.max, `${b} : glissement ${(r.max * 100).toFixed(1)} cm`).toBeLessThan(0.01);
    expect(r.lowest).toBeGreaterThan(-0.012);
  }, 120000);
});

/**
 * Se coucher et se relever comme en jeu (mixeur à 30 images/s, la vache dans son groupe à sa taille) : départ debout,
 * au pas puis arrêtée net, ou en broutant ; couchée 4 s puis relevée. Rend la peau la plus basse (tous les sommets, une
 * image sur deux) et la sole la plus basse pendant les transitions (m, monde), et couchée. sink : à la ferme, affaissée
 * sur son ventre (cowRest.js) ; sinon la pose du clip (le nid, la naissance).
 */
function lieDown(breed, o, from = 'stand', sink = false) {
  const look = lookOf(breed, o);
  const md = buildRealCowModel(look, breed, G);
  const s = look.scale ?? 1;
  const g = inScene(md, s);
  const a = md.anim;
  const dt = 1 / 30;
  md.staticPose('stand');
  const r = { transSkin: Infinity, transSole: Infinity, transKnee: Infinity, lieSkin: Infinity, lieSole: Infinity, lieFloat: -Infinity, s };
  const P = md.mesh.geometry.attributes.position.count;
  const mask = md.anim.base.prim.mask;
  const dom = md.anim.base.prim.domBone;
  const knee = md.anim.base.names.map((nm) => /^(radius|metacarpus)[LR]$/.test(nm));
  const measure = (f) => {
    md.root.updateMatrixWorld(true);
    // (peau hors des onglons — genoux et canons des antérieurs à part —, et onglons entiers, pince comprise)
    let skin = Infinity;
    let hoof = Infinity;
    let kn = Infinity;
    if (f % 2 === 0) {
      for (let i = 0; i < P; i++) {
        const y = md.mesh.getVertexPosition(i, _v).applyMatrix4(md.mesh.matrixWorld).y;
        if (mask[i * 4 + 3] > 0.2) hoof = Math.min(hoof, y);
        else {
          skin = Math.min(skin, y);
          if (knee[dom[i]]) kn = Math.min(kn, y);
        }
      }
    }
    let sole = hoof;
    for (let k = 0; k < 4; k++) sole = Math.min(sole, soleLow(md, k));
    return { skin, sole, kn };
  };
  const v = 1.0 / s;
  let f = 0;
  const run = (n, o2) => {
    for (let k = 0; k < n; k++, f++) {
      // (slow : la vache ralentit jusqu'à l'arrêt, comme l'entité, puis se couche aussitôt)
      const o3 = o2.slow ? { v: v * Math.max(0.03, 1 - k / n), moving: 1 - k / n > 0.06 / (v * s) } : o2;
      if (o3.moving) {
        g.position.z += o3.v * s * dt;
        g.updateMatrixWorld(true);
      }
      a.update(dt, st({ size: s, sink, ...o3 }));
      const m = measure(f);
      if (a.trans) {
        r.transSkin = Math.min(r.transSkin, m.skin);
        r.transSole = Math.min(r.transSole, m.sole);
        r.transKnee = Math.min(r.transKnee, m.kn);
      } else if (a.posture === 'lie') {
        r.lieSkin = Math.min(r.lieSkin, m.skin);
        r.lieSole = Math.min(r.lieSole, m.sole);
        // (point le plus bas de toute la peau, couchée depuis 2 s : posée, elle ne flotte pas)
        if (a.hold > 1 && f % 2 === 0) r.lieFloat = Math.max(r.lieFloat, Math.min(m.skin, m.sole));
      }
    }
  };
  if (from === 'walk') run(60, { v, moving: true });
  else if (from === 'slow') {
    run(45, { v, moving: true });
    run(30, { slow: true });
  }
  else if (from === 'graze') run(60, { action: 'graze' });
  else run(20, {});
  run(150, { posture: 'lie' });
  run(120, {});
  md.dispose();
  return r;
}

/** Rien ne s'enfonce ni ne flotte, pendant les transitions et couchée (r : lieDown). */
function expectOnGround(r, tag) {
  // (peau — genoux, canons, ventre — au ras du sol pendant les transitions ; onglons repliés, pince
  // comprise, dans la marge de 2,5 cm — 3,7 à 3,9 cm avant)
  // (genoux et canons des antérieurs, à genoux : 1 cm au plus sous le sol — 3,2 à 3,9 cm avant ; les canons des
  // postérieurs, repliés sur le côté à la fin de « se coucher », dans la marge de couchée)
  expect(r.transKnee, `${tag} genoux en transition`).toBeGreaterThan(-0.012);
  expect(r.transSkin, `${tag} peau en transition`).toBeGreaterThan(-0.025 * Math.max(1, r.s) - 0.0015);
  // (marge de 2,5 cm à la taille du modèle : × la taille de la race, la Charolaise est plus grande)
  expect(r.transSole, `${tag} sabots en transition`).toBeGreaterThan(-0.025 * Math.max(1, r.s) - 0.0015);
  expect(r.lieSkin, `${tag} peau couchée`).toBeGreaterThan(-0.012);
  expect(r.lieSole, `${tag} sabots couchée`).toBeGreaterThan(-0.025 * Math.max(1, r.s) - 0.0015);
  // (couchée, posée sur le sol : le taureau de Highland flottait d'1 cm, sabots repliés à 6-11 cm de l'herbe)
  expect(r.lieFloat, `${tag} flotte`).toBeLessThan(0.004);
}

describe('se coucher et se relever : genoux et sabots au ras du sol', () => {
  it.each([
    ['holstein', {}, 'stand'], ['charolaise', {}, 'stand'], ['hereford', {}, 'stand'], ['holstein', {}, 'walk'], ['holstein', {}, 'graze'],
    ['charolaise', {}, 'walk'], ['holstein', {}, 'slow'], ['hereford', {}, 'slow'], ['highland', { calf: true }, 'stand'],
    ['highland', { sex: 'm' }, 'stand'], ['holstein', { sex: 'm' }, 'stand'], ['herens', { sex: 'm' }, 'stand'], ['highland', {}, 'stand'],
  ])('%s %j depuis %s', (b, o, from) => {
    const r = lieDown(b, o, from);
    if (process.env.COW_LOG) console.log('COUCHER', b, JSON.stringify(o), from, JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, x]) => [k, +(x * 100).toFixed(2)]))));
    expectOnGround(r, `${b} ${from}`);
  }, 120000);

  it.each([
    ['holstein', {}, 'stand'], ['charolaise', {}, 'walk'], ['hereford', {}, 'slow'], ['highland', {}, 'graze'], ['highland', { calf: true }, 'stand'],
    ['holstein', { sex: 'm' }, 'stand'], ['herens', { sex: 'm' }, 'walk'], ['highland', { sex: 'm' }, 'stand'],
  ])('à la ferme, affaissée sur son ventre : %s %j depuis %s', (b, o, from) => {
    expectOnGround(lieDown(b, o, from, true), `${b} ${from} affaissée`);
  }, 120000);
});

describe('cornes de lutteuse de la Hérens', () => {
  /** Base (os de la corne gauche) et pointe (sommet de la corne le plus loin de la base), unités du modèle. */
  const horn = (md) => {
    md.staticPose('stand');
    md.root.updateMatrixWorld(true);
    const P = md.anim.base.prim;
    const o = md.bone('hornL').getWorldPosition(new THREE.Vector3());
    let tip = o.clone();
    let rBase = 0;
    for (let i = 0; i < P.count; i++) {
      if (P.part[i * 4] < 0.3 || P.pos[i * 3] < 0) continue;
      md.mesh.getVertexPosition(i, _v).applyMatrix4(md.mesh.matrixWorld);
      if (_v.distanceTo(o) > tip.distanceTo(o)) tip = _v.clone();
      if (P.aux[i * 4 + 2] < 0.25) rBase = Math.max(rBase, _v.distanceTo(o));
    }
    const s = md.root.scale.x * md.headBone.scale.x;
    return { fwd: (tip.z - o.z) / s, up: (tip.y - o.y) / s, len: tip.distanceTo(o) / s, rBase: rBase / s };
  };
  it('plus épaisses à la base, pointes nettement plus en avant que celles de la Wagyu (pas seulement plus grandes)', () => {
    const her = cow('herens');
    const wag = cow('wagyu');
    const h = horn(her);
    const w = horn(wag);
    if (process.env.COW_LOG) console.log('CORNES', JSON.stringify({ h, w }));
    expect(h.fwd).toBeGreaterThan(w.fwd + 0.05);
    expect(h.up).toBeGreaterThan(0.02);
    // (courtes : guère plus longues que celles de la Wagyu)
    expect(h.len).toBeLessThan(w.len * 1.8);
    her.dispose();
    wag.dispose();
  });
});
