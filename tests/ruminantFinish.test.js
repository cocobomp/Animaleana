// Finitions des ruminants réalistes (moutons, chèvres, vaches) après la critique : sabots des agneaux, des chevreaux et
// de l'Ouessant qui ne glissent plus (aux allures et en gambadant sur place), version réduite à la vraie distance de la
// caméra du téléphone, licol et masque visibles, chèvre qui ne traverse plus la barrière, robes (Hereford, taureaux pie).
// GLB chargés dans node sans textures ; tout est déterministe (pas de temps fixe, aucun tirage au hasard).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { buildRealSheepModel, animateRealSheep, SHEEP_LOD_DIST } from '../src/game/models/sheepReal.js';
import { buildRealGoatModel, animateRealGoat, GOAT_LOD_DIST, FENCE_RAIL } from '../src/game/models/goatReal.js';
import { buildRealCowModel, animateRealCow, COW_LOD_DIST } from '../src/game/models/cowReal.js';
import { horseView } from '../src/game/models/horseReal.js';
import { gfx } from '../src/game/gfx.js';
import { buildGear } from '../src/game/gearModels.js';
import { skinCount } from '../src/game/models/furLocks.js';
import { SELF_SHADOW_GAP } from '../src/game/models/ruminantShadow.js';
import { resolveLook, createAnimal, growthScale } from '../src/sim/animal.js';
import { loadRealSheepGltf } from './fixtures/realSheepGltf.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';

let GS;
let GG;
let GC;
beforeAll(async () => {
  GS = await loadRealSheepGltf();
  GG = await loadRealGoatGltf();
  GC = await loadRealCowGltf();
}, 120000);

const lookOf = (sp, breed, o = {}) => ({
  ...resolveLook(sp, breed, 0), seed: 4242, sex: o.sex ?? 'f',
  ...(o.baby ? (sp === 'sheep' ? { lamb: true } : { kid: true }) : {}),
});
const build = (sp, breed, o = {}) => (sp === 'sheep' ? buildRealSheepModel(lookOf(sp, breed, o), breed, GS) : buildRealGoatModel(lookOf(sp, breed, o), breed, GG));
const st = (o = {}) => ({ v: 0, moving: false, size: 1, posture: 'stand', action: null, ...o });

/**
 * Allure ou gambade comme en jeu (mesure de la critique, mes/rum_gaits.json) : le modèle dans un groupe à la taille de
 * l'animal (look.scale, la moitié pour un petit — growthScale à la naissance), avancé à la vitesse du jeu (m/s), mixeur
 * à 30 images/s ; après 3 s, glissement de l'onglon pendant chaque appui (sole la plus basse à moins d'1 cm du sol,
 * dans le monde) : liste des glissements (m) et sole la plus basse.
 */
function gaitSlips(sp, breed, o, speed, { secs = 10, action = null } = {}) {
  const look = lookOf(sp, breed, o);
  const md = build(sp, breed, o);
  const s = (look.scale ?? 1) * (o.baby ? 0.5 : 1);
  const g = new THREE.Group();
  g.scale.setScalar(s);
  g.add(md.root);
  g.updateMatrixWorld(true);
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
  md.dispose?.();
  return { slips, lowest, n: slips.length, over1: slips.filter((x) => x > 0.01).length, over2: slips.filter((x) => x > 0.02).length, max: Math.max(0, ...slips) };
}

describe('sabots des agneaux, des chevreaux et de l\'Ouessant', () => {
  // (critique : agneau suffolk trot 9/76 appuis > 2 cm, galop 5/89 ; agneau islandais 11/106 et 13/115 ; chevreau alpine
  // pas 11/66, trot 8/108 ; chevreau col noir 8-15 ; Ouessant pas 2/54, trot 3/68 — les adultes ≤ 0,1 cm)
  it.each([
    ['sheep', 'suffolk', { baby: true }, 2.3], ['sheep', 'suffolk', { baby: true }, 4.2], ['sheep', 'islandais_mouton', { baby: true }, 2.3],
    ['sheep', 'islandais_mouton', { baby: true }, 4.2], ['sheep', 'ouessant', {}, 0.9], ['sheep', 'ouessant', {}, 2.3],
    ['goat', 'alpine', { baby: true }, 0.9], ['goat', 'alpine', { baby: true }, 2.3], ['goat', 'col_noir', { baby: true }, 4.2],
  ])('%s %s %j à %s m/s : les sabots posés ne glissent pas (pas plus d\'1 cm par appui)', (sp, b, o, v) => {
    const r = gaitSlips(sp, b, o, v);
    if (process.env.RUM_LOG) console.log('GLISSE', sp, b, JSON.stringify(o), v, r.n, r.over1, r.over2, (r.max * 100).toFixed(1), (r.lowest * 100).toFixed(1));
    expect(r.n).toBeGreaterThan(10);
    expect(r.over1, `${b} ${v} : ${r.over1} appuis sur ${r.n} glissent de plus d'1 cm (max ${(r.max * 100).toFixed(1)} cm)`).toBe(0);
    expect(r.lowest).toBeGreaterThan(-0.012);
  }, 120000);

  // (critique : agneau qui gambade sur place 3,1 cm (suffolk) et 3,3 cm (islandais) par appui ; chevreau 0,4 cm)
  it.each([['sheep', 'suffolk'], ['sheep', 'islandais_mouton'], ['goat', 'alpine']])('%s %s : le petit qui gambade sur place garde ses sabots qui retombent', (sp, b) => {
    const r = gaitSlips(sp, b, { baby: true }, 0, { action: 'play', secs: 8 });
    if (process.env.RUM_LOG) console.log('GAMBADE', sp, b, r.n, r.over1, (r.max * 100).toFixed(1), (r.lowest * 100).toFixed(1));
    expect(r.n).toBeGreaterThan(4);
    expect(r.max, `${b} : glissement ${(r.max * 100).toFixed(1)} cm`).toBeLessThan(0.01);
    expect(r.lowest).toBeGreaterThan(-0.012);
  }, 120000);
});

/** Entité minimale (comme AnimalEntity) autour d'un modèle, à la taille de l'animal, posée à l'origine. */
// (restSeed : rythme de repos fixé — tiré de l'identifiant, donc de l'horloge, il couchait la bête certains jours)
const AWAKE = 5;
const entity = (md, a, scale) => {
  const root = new THREE.Group();
  const sg = new THREE.Group();
  sg.scale.setScalar(scale);
  sg.add(md.root);
  root.add(sg);
  root.updateMatrixWorld(true);
  const e = { model: md, root, scale, heading: 0, speed: 0, state: 'idle', time: 3, phase: 1.3, timer: 99, data: a, stage: 'adult', partner: null, target: new THREE.Vector3(), restSeed: AWAKE };
  Object.defineProperty(e, 'position', { get: () => root.position });
  return e;
};

describe('version réduite à la vraie distance de la caméra du téléphone', () => {
  // (critique : caméra normale du téléphone — rig.dist 7 derrière la joueuse — : moutons et chèvres à 9-11 m de l'œil,
  // vaches à 10-14 m, tous en version réduite (seuils 7 et 12 m, divisés par la taille : le veau et le chevreau
  // passaient en version réduite à 3,5-6 m) ; mèches de l'islandais, poil long des chèvres et de la Highland cachés,
  // animation une image sur deux)
  const lodAt = (sp, breed, days, dist, quality = 'low') => {
    const a = createAnimal({ species: sp, breed, sex: 'f', colorIndex: 0, ageDays: days, seed: 7, rng: () => 0.42 });
    const baby = days < 8;
    const stage = baby ? { calf: true, lamb: true, kid: true } : {};
    const build = { sheep: buildRealSheepModel, goat: buildRealGoatModel, cow: buildRealCowModel }[sp];
    const G = { sheep: GS, goat: GG, cow: GC }[sp];
    const md = build({ ...a.look, sex: 'f', ...stage }, breed, G);
    const e = entity(md, a, a.look.scale * growthScale(a));
    const anim = { sheep: animateRealSheep, goat: animateRealGoat, cow: animateRealCow }[sp];
    const q0 = gfx.quality;
    gfx.quality = quality;
    horseView.on = true;
    horseView.eye.set(0, 1.6, dist);
    try {
      for (let f = 0; f < 3; f++) {
        horseView.frame++;
        anim(e, 1 / 30, false);
      }
    } finally {
      horseView.on = false;
      gfx.quality = q0;
    }
    const r = { lod: md.lodLevel, hair: (md.hair ?? md.locks)?.visible ?? null };
    md.dispose?.();
    return r;
  };

  it('seuils en basse : 15 m pour le mouton et la chèvre, 16 m pour la vache (la haute inchangée)', () => {
    expect(SHEEP_LOD_DIST).toEqual({ low: 15, high: 18 });
    expect(GOAT_LOD_DIST).toEqual({ low: 15, high: 18 });
    expect(COW_LOD_DIST).toEqual({ low: 16, high: 26 });
  });

  it.each([
    ['sheep', 'islandais_mouton', 80, 12.5, 0], ['sheep', 'islandais_mouton', 80, 17, 1], ['sheep', 'merinos', 3, 10.5, 0],
    ['goat', 'poitevine', 80, 12.5, 0], ['goat', 'alpine', 3, 9.5, 0], ['goat', 'col_noir', 80, 17.5, 1],
    ['cow', 'highland', 80, 13.5, 0], ['cow', 'holstein', 3, 11, 0], ['cow', 'holstein', 80, 18.5, 1],
  ])('%s %s (%s j) à %s m de l\'œil : version %s', (sp, breed, days, dist, want) => {
    const r = lodAt(sp, breed, days, dist);
    expect(r.lod).toBe(want);
    // (mèches et poil long montrés de près, cachés au loin)
    if (r.hair !== null) expect(r.hair).toBe(want === 0);
  }, 60000);
});

describe('licol et masque anti-mouches sur la vraie tête (vache, taureau, veau, chèvre)', () => {
  // (critique : licol générique taillé pour la tête procédurale — rien ne se voyait sur la vache, le taureau ou le veau,
  // un V rouge sur le nez de la chèvre — ; masque anti-mouches (une demi-sphère) caché dans le crâne)
  const gearOn = (sp, breed, o, gear) => {
    const look = { ...resolveLook(sp, breed, 0), seed: 4242, sex: o.sex ?? 'f', ...(o.baby ? { calf: true, kid: true } : {}) };
    const md = sp === 'cow' ? buildRealCowModel(look, breed, GC) : buildRealGoatModel(look, breed, GG);
    const g = buildGear(md, look, gear);
    md.root.updateMatrixWorld(true);
    return { md, g, look };
  };
  const _d = new THREE.Vector3();
  /**
   * Sommets de la peau de la tête (repos, monde) et leurs normales — sans les oreilles (la têtière passe sous elles,
   * comme un vrai licol) ni la barbe de la chèvre (des poils qui pendent).
   */
  const headSkin = (md) => {
    const P = md.anim.base.prim;
    const names = md.anim.base.names;
    const geo = md.mesh.geometry;
    const nrm = geo.attributes.normal;
    const out = [];
    const at = new Map();
    const v = new THREE.Vector3();
    for (let i = 0; i < skinCount(geo); i++) {
      if (P.mask[i * 4 + 1] < 0.5 || /^ear/.test(names[P.domBone[i]]) || (md.realGoat && P.part[i * 4 + 2] > 0.3)) continue;
      md.mesh.getVertexPosition(i, v).applyMatrix4(md.mesh.matrixWorld);
      at.set(i, out.length);
      out.push([v.clone(), new THREE.Vector3().fromBufferAttribute(nrm, i).transformDirection(md.mesh.matrixWorld), /^horn/.test(names[P.domBone[i]])]);
    }
    // (et des points tous les centimètres dans les triangles : sur les grandes faces lisses — la joue —, le sommet le plus
    // proche est à plusieurs centimètres, et son plan tangent ne dit plus de quel côté de la peau on est)
    const ix = geo.index.array;
    for (let t = 0; t < ix.length; t += 3) {
      const c = [0, 1, 2].map((k) => out[at.get(ix[t + k])]);
      if (c.some((q) => !q)) continue;
      const n = Math.ceil(Math.max(c[0][0].distanceTo(c[1][0]), c[1][0].distanceTo(c[2][0]), c[2][0].distanceTo(c[0][0])) / 0.01);
      for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n - i; j++) {
          if (Math.max(i, j, n - i - j) === n) continue;
          const mix = (k) => new THREE.Vector3().addScaledVector(c[0][k], i / n).addScaledVector(c[1][k], j / n).addScaledVector(c[2][k], (n - i - j) / n);
          out.push([mix(0), mix(1).normalize(), c[0][2]]);
        }
      }
    }
    return out;
  };
  /**
   * Sommets d'une pièce sous la peau (du côté intérieur de la peau la plus proche) : leur part et la plus grande
   * profondeur (m, négative) de ceux qui sont à moins de 4 cm de la peau.
   */
  const inside = (mesh, skin) => {
    const pos = mesh.geometry.attributes.position;
    const v = new THREE.Vector3();
    let n = 0;
    let bad = 0;
    let worst = 0;
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      let best = Infinity;
      let side = 1;
      for (const [p, nn] of skin) {
        const d = p.distanceToSquared(v);
        if (d < best) {
          best = d;
          side = _d.subVectors(v, p).dot(nn);
        }
      }
      n++;
      if (side < -0.002) bad++;
      if (best < 0.0016) worst = Math.min(worst, side);
    }
    return { part: bad / Math.max(1, n), worst };
  };

  it.each([
    ['cow', 'holstein', {}], ['cow', 'highland', {}], ['cow', 'hereford', { sex: 'm' }], ['cow', 'charolaise', { baby: true }],
    ['goat', 'saanen', {}], ['goat', 'col_noir', { sex: 'm' }], ['goat', 'alpine', { baby: true }],
  ])('%s %s %j : muserolle, têtière, montants et anneau par-dessus la peau, larges comme la tête', (sp, breed, o) => {
    const { md, g } = gearOn(sp, breed, o, { halter: { item: 'halter', color: 'red' } });
    const parts = g.userData.meshes;
    expect(parts.length).toBe(5);
    const skin = headSkin(md);
    // (muserolle et montants : par-dessus la peau, à 1 cm près ; têtière : à 3 cm près au pied des cornes, que la race
    // allonge et tourne après les mesures — l'ancien licol passait 15 cm sous la peau)
    const [nb0, crown, ch0, ch1] = parts.map((m) => inside(m, skin));
    if (process.env.RUM_LOG) console.log('LICOL', breed, JSON.stringify([nb0, crown, ch0, ch1]));
    for (const [r, tag] of [[nb0, 'muserolle'], [ch0, 'montant'], [ch1, 'montant']]) {
      expect(r.part, `${breed} ${tag}`).toBeLessThan(0.08);
      expect(r.worst, `${breed} ${tag}`).toBeGreaterThan(-0.01);
    }
    expect(crown.worst, `${breed} têtière`).toBeGreaterThan(-0.03);
    // (la muserolle fait le tour du museau : plus large que le tiers de la tête vue de face)
    const nb = new THREE.Box3().setFromObject(parts[0]);
    const hb = new THREE.Box3();
    for (const [p, , horn] of skin) if (!horn) hb.expandByPoint(p);
    expect(nb.max.x - nb.min.x).toBeGreaterThan(0.35 * (hb.max.x - hb.min.x));
    // (l'anneau de la longe sous le menton, sous la nuque ; la longe y est attachée)
    const ring = parts[4].getWorldPosition(new THREE.Vector3());
    const lp = md.leashPoint.getWorldPosition(new THREE.Vector3());
    expect(ring.distanceTo(lp)).toBeLessThan(0.03);
    expect(ring.y).toBeLessThan(md.headBone.getWorldPosition(new THREE.Vector3()).y);
    md.dispose?.();
  });

  it('masque anti-mouches de la vache : une coque par-dessus le front et les yeux (plus une demi-sphère dans le crâne)', () => {
    for (const breed of ['holstein', 'highland']) {
      const { md, g } = gearOn('cow', breed, {}, { head: { item: 'flyMask', color: 'sky' } });
      const [shellMesh] = g.userData.meshes;
      expect(shellMesh.material.transparent).toBe(true);
      expect(inside(shellMesh, headSkin(md)).worst).toBeGreaterThan(-0.03);
      // (elle couvre les yeux : elle passe au-dessus et en dessous de la hauteur des yeux)
      const box = new THREE.Box3().setFromObject(shellMesh);
      const eyeY = md.anim.S.measure.eye.y * md.size;
      expect(box.min.y).toBeLessThan(eyeY);
      expect(box.max.y).toBeGreaterThan(eyeY);
      md.dispose?.();
    }
  });
});

describe('chèvre contre la barrière (en jeu : browseFence)', () => {
  // (critique : en s'avançant et en reculant, 14 à 82 sommets de la tête — barbe, cornes, mâchoire — dans la lisse du
  // haut ; dressées, les onglons de l'alpine et de la poitevine dans la lisse ; se dresser et redescendre en 0,77 s, les
  // antérieurs jusqu'à 10 cm par image)
  const RAIL_Z = 1.2;
  const soleLow = (md, k) => {
    let lo = Infinity;
    for (const p of md.anim.solePts[k]) lo = Math.min(lo, p.clone().applyMatrix4(md.legs[k].paw.matrixWorld).y);
    return lo;
  };
  const fenceRun = (breed, sex) => {
    const a = createAnimal({ species: 'goat', breed, sex, colorIndex: 0, ageDays: 80, seed: 7, rng: () => 0.42 });
    const md = buildRealGoatModel({ ...a.look, sex }, breed, GG);
    const e = entity(md, a, a.look.scale * growthScale(a));
    // (bergerie : la barrière de devant, le long de x, à 1,2 m devant la chèvre ; celle du fond, loin derrière)
    e.world = { fences: [{ core: 'pen', x: 0, z: RAIL_Z, hw: 3, hd: 0.04 }, { core: 'pen', x: 0, z: -5, hw: 3, hd: 0.04 }], heightAt: () => 0 };
    const m = md.mesh;
    const pos = m.geometry.attributes.position;
    const V = new THREE.Vector3();
    const anim = md.anim;
    anim.browseCheck = 0.05;
    const out = { phases: new Set(), railHits: 0, railFrames: 0, rearUpFrames: 0, rearDownFrames: 0, frontStepMax: 0, upFront: [], upHind: [] };
    const prevF = [null, null];
    const rnd = Math.random;
    Math.random = () => 0.2; // (la barrière est choisie, la durée dressée fixée : 7,2 s)
    try {
      for (let f = 0; f < 900; f++) {
        e.time += 1 / 30;
        anim.seen = true;
        md.lodHold = true;
        animateRealGoat(e, 1 / 30, false);
        e.root.updateMatrixWorld(true);
        const b = e.goatBrowse;
        if (!b) {
          if (out.phases.size) break;
          continue;
        }
        out.phases.add(b.phase);
        if (b.phase === 'go') continue;
        const tr = anim.trans?.name;
        if (tr === 'rear_up') out.rearUpFrames++;
        if (tr === 'rear_down') out.rearDownFrames++;
        for (let l = 0; l < 2; l++) {
          const c = new THREE.Vector3();
          for (const sp of anim.solePts[l]) c.add(V.copy(sp).applyMatrix4(md.legs[l].paw.matrixWorld));
          c.multiplyScalar(1 / anim.solePts[l].length);
          if (prevF[l] && tr) out.frontStepMax = Math.max(out.frontStepMax, c.distanceTo(prevF[l]));
          prevF[l] = c;
        }
        if ((b.phase === 'up' || b.phase === 'off') && !tr && b.t > 1.5) {
          out.upFront.push(Math.min(soleLow(md, 0), soleLow(md, 1)) - FENCE_RAIL);
          out.upHind.push(Math.min(soleLow(md, 2), soleLow(md, 3)));
        }
        if (f % 2) continue;
        // (sommets de la peau dans les lisses : centrées à 0,45 et 0,9 m, 10 cm de haut, 8 cm d'épaisseur — les onglons
        // posés sur la lisse du haut, à 0,95 m, la touchent sans y entrer)
        let hits = 0;
        for (let i = 0; i < pos.count; i++) {
          V.fromBufferAttribute(pos, i);
          m.applyBoneTransform(i, V);
          V.applyMatrix4(m.matrixWorld);
          if (Math.abs(V.z - RAIL_Z) < 0.04 && (Math.abs(V.y - 0.45) < 0.05 || Math.abs(V.y - 0.9) < 0.05)) hits++;
        }
        out.railHits = Math.max(out.railHits, hits);
        if (hits) out.railFrames++;
      }
    } finally {
      Math.random = rnd;
    }
    out.done = !e.goatBrowse;
    md.dispose?.();
    return out;
  };

  // (les boucs, 12 % plus grands : leur clip lève les antérieurs jusqu'à 15 cm au-dessus de la lisse — RealGoatAnim.railPitch
  // les y ramène, la glissade les pose au milieu de la lisse)
  it.each([['alpine', 'f'], ['col_noir', 'm'], ['saanen', 'm'], ['alpine', 'm']])('%s (%s) : ni la tête ni les sabots dans les lisses, onglons posés sur la lisse du haut, se dresse en 1,1 s', (breed, sex) => {
    const r = fenceRun(breed, sex);
    if (process.env.RUM_LOG) console.log('BARRIERE', breed, JSON.stringify({ ...r, phases: [...r.phases], upFront: [Math.min(...r.upFront), Math.max(...r.upFront)], upHind: [Math.min(...r.upHind), Math.max(...r.upHind)] }));
    expect([...r.phases]).toEqual(expect.arrayContaining(['step', 'settle', 'up', 'off', 'down', 'back']));
    expect(r.done).toBe(true);
    expect(r.railHits, `${breed} : ${r.railHits} sommets dans une lisse (${r.railFrames} images)`).toBe(0);
    // (dressée : la sole des antérieurs 0 à 2,5 cm au-dessus du dessus de la lisse, les postérieurs au sol)
    expect(r.upFront.length).toBeGreaterThan(60);
    expect(Math.min(...r.upFront)).toBeGreaterThan(-0.002);
    expect(Math.max(...r.upFront)).toBeLessThan(0.025);
    expect(Math.min(...r.upHind)).toBeGreaterThan(-0.012);
    expect(Math.max(...r.upHind)).toBeLessThan(0.02);
    // (se dresser et redescendre : ≈ 1,1 s chacun, les antérieurs à moins de 8,5 cm par image)
    expect(r.rearUpFrames).toBeGreaterThanOrEqual(30);
    expect(r.rearDownFrames).toBeGreaterThanOrEqual(30);
    expect(r.frontStepMax).toBeLessThan(0.085);
  }, 120000);
});

describe('poil long des chèvres (col noir, poitevine)', () => {
  // (critique : mèches claires de l'arrière du col noir en « plumes » qui se chevauchent, languettes sombres qui dépassent
  // du dessus de l'encolure)
  it.each([['col_noir', 'f'], ['col_noir', 'm'], ['poitevine', 'f']])('%s (%s) : mèches étroites, aucune devant les épaules', (breed, sex) => {
    const md = buildRealGoatModel(lookOf('goat', breed, { sex }), breed, GG);
    const M = md.anim.S.measure;
    const g = md.hair.geometry;
    const top = g.attributes.hairTop;
    const pos = g.attributes.position;
    let zMax = -Infinity;
    for (let i = 0; i < top.count; i++) zMax = Math.max(zMax, top.getZ(i));
    // (racines derrière les épaules : rien sur l'encolure)
    expect(zMax).toBeLessThan(M.shZ - 0.02);
    // (largeur d'une mèche : les deux sommets d'un même rang, au plus 6,6 cm au tiers de sa longueur)
    let wMax = 0;
    for (let v = 0; v + 1 < pos.count; v += 2) {
      wMax = Math.max(wMax, Math.hypot(pos.getX(v) - pos.getX(v + 1), pos.getY(v) - pos.getY(v + 1), pos.getZ(v) - pos.getZ(v + 1)));
    }
    // (l'ondulation déplace les deux bords ensemble : elle ne change pas la largeur ; 9,2 cm avant)
    expect(wMax).toBeLessThan(0.068);
    expect(g.userData.cards).toBeGreaterThan(80);
    md.dispose?.();
  });
});

describe('mèches couchées : jamais sous le sol (islandais, poil long des chèvres et de la Highland)', () => {
  // (critique : islandais couché, les longues mèches pendaient droit sous le ventre et entraient dans le sol)
  it('le sol sous l\'animal est donné aux mèches et le shader y pose leur bout', () => {
    const md = buildRealSheepModel(lookOf('sheep', 'islandais_mouton'), 'islandais_mouton', GS);
    const g = new THREE.Group();
    g.position.set(1, 0.3, -2);
    g.add(md.root);
    g.updateMatrixWorld(true);
    const st = { v: 0, moving: false, size: 1, posture: 'lie', action: null };
    for (let i = 0; i < 90; i++) {
      md.anim.update(1 / 30, st);
      g.updateMatrixWorld(true);
    }
    const lu = md.lockUniforms;
    expect(lu.hState.value.y).toBeGreaterThan(0.8);
    expect(lu.hFloor.value).toBeCloseTo(0.305, 3);
    // (le shader des mèches : après le squelette, le sommet sous le sol remonte au sol)
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    md.locks.material.onBeforeCompile(sh);
    expect(sh.uniforms.hFloor).toBe(lu.hFloor);
    const iSkin = sh.vertexShader.indexOf('#include <skinning_vertex>');
    const iClamp = sh.vertexShader.indexOf('hFloor - hw.y');
    expect(iSkin).toBeGreaterThan(0);
    expect(iClamp).toBeGreaterThan(iSkin);
    expect(iClamp).toBeLessThan(sh.vertexShader.indexOf('#include <project_vertex>'));
    md.dispose?.();
  });
});

describe('mèches longues couché : rabattues sur les flancs, étalées au sol (et dans la caisse de voyage)', () => {
  // (couché, elles se repliaient aux trois quarts et disparaissaient dans la toison ; dans la pose figée — caisse et van,
  // Vehicle.js — le repli n'était pas donné : elles pendaient droit sous le ventre, à travers le plancher)
  it('pose figée couchée : repli donné tout de suite (islandais, col noir, poitevine, Highland), rien de tel debout', () => {
    const cases = [
      ['sheep', 'islandais_mouton', (md) => md.uniforms.sState.value.w, 1],
      ['goat', 'col_noir', (md) => md.uniforms.gStyle.value.w, 1],
      ['goat', 'poitevine', (md) => md.uniforms.gStyle.value.w, 1],
      // (Highland : repli à moitié — tout à fait, elle perdait son long poil couchée)
      ['cow', 'highland', (md) => md.uniforms.cStyle.value.w, 0.45],
    ];
    for (const [sp, breed, coatLie, fold] of cases) {
      const md = sp === 'cow' ? buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex: 'f' }, breed, GC) : build(sp, breed);
      expect(md.lockUniforms, breed).toBeTruthy();
      expect(md.lockUniforms.hState.value.y).toBe(0);
      md.staticPose('lie');
      expect(md.lockUniforms.hState.value.y, breed).toBeCloseTo(fold, 5);
      expect(coatLie(md), breed).toBeCloseTo(1, 5);
      // (toison et longueur des mèches jamais NaN, même pour une pose figée demandée pendant la construction)
      for (const v of md.lockUniforms.hState.value.toArray()) expect(Number.isFinite(v), breed).toBe(true);
      md.staticPose('stand');
      expect(md.lockUniforms.hState.value.y).toBe(0);
      md.dispose?.();
    }
  });
  it('shader : couchée, la mèche se replie aux trois quarts, se rabat contre la peau et s\'étale au sol vers l\'extérieur (gardée à 88 %, elle faisait des éclats de papier)', () => {
    const md = buildRealSheepModel(lookOf('sheep', 'islandais_mouton'), 'islandais_mouton', GS);
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    md.locks.material.onBeforeCompile(sh);
    const v = sh.vertexShader;
    expect(v).toContain('(1.0 - 0.72 * hState.y)');
    const iSkin = v.indexOf('#include <skinning_vertex>');
    const iFold = v.indexOf('L - nw * dot(L, nw) * 0.7');
    const iSpread = v.indexOf('o * (ex * 0.75 * hState.y)');
    expect(iFold).toBeGreaterThan(iSkin);
    expect(iSpread).toBeGreaterThan(iFold);
    expect(iSpread).toBeLessThan(v.indexOf('#include <project_vertex>'));
    md.dispose?.();
  });
});

describe('restes de mesures : se relever en marchant, col noir couché', () => {
  const skinLow = (md, step = 2) => {
    md.root.updateMatrixWorld(true);
    const m = md.mesh;
    const v = new THREE.Vector3();
    let lo = Infinity;
    for (let i = 0; i < skinCount(m.geometry); i += step) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      lo = Math.min(lo, v.y);
    }
    return lo;
  };
  const st = (o = {}) => ({ v: 0, moving: false, size: 1, posture: 'stand', action: null, ...o });

  // (critique : le taureau Highland qui se relève en repartant au pas passait 4,5 cm sous le sol — à genoux, posé sur
  // ses seules soles ; mesuré ici 4,7 cm pour le Highland, 5,3 cm pour le Hereford)
  it.each([['highland', 'm'], ['hereford', 'm']])('taureau %s : se relève en marchant sans passer sous le sol', (breed, sex) => {
    const md = buildRealCowModel(lookOf('cow', breed, { sex }), breed, GC);
    const a = md.anim;
    for (let i = 0; i < 200; i++) a.update(1 / 30, st({ posture: 'lie' }));
    let lo = Infinity;
    let rose = false;
    for (let i = 0; i < 90; i++) {
      a.update(1 / 30, st({ moving: true, v: 0.9 }));
      md.root.position.z += 0.9 / 30;
      if (a.trans?.name === 'get_up') rose = true;
      if (i % 2 === 0) lo = Math.min(lo, skinLow(md));
    }
    expect(rose).toBe(true);
    expect(lo, `${breed} : ${(lo * 100).toFixed(1)} cm`).toBeGreaterThan(-0.012);
    md.dispose?.();
  }, 60000);

  // (critique : col noir couché, peau 1,1 à 1,2 cm au-dessus du sol — relevé du plus long poil qui pend sous le ventre)
  it.each([['col_noir', 'f'], ['col_noir', 'm'], ['poitevine', 'f']])('%s (%s) couchée : posée sur le sol', (breed, sex) => {
    const md = buildRealGoatModel(lookOf('goat', breed, { sex }), breed, GG);
    for (let i = 0; i < 200; i++) md.anim.update(1 / 30, st({ posture: 'lie' }));
    const lo = skinLow(md, 1);
    expect(lo).toBeLessThan(0.009);
    expect(lo).toBeGreaterThan(-0.012);
    md.dispose?.();
  }, 60000);

});

describe('demi-tour sur place et petit pas vers la barrière : les sabots piétinent au lieu de glisser', () => {
  // (vérification de la passe précédente : la chèvre qui s'avance vers la barrière et se retourne — correction des
  // sabots jusqu'à 0,5 rad, sabot qui glisse —, et tout demi-tour de l'entité, tournée à 3,5 rad/s : le clip du pas,
  // joué au moins à 0,45 fois sa vitesse, balayait les sabots sans que le corps avance ; mesuré avant : glissement d'un
  // sabot posé, cumulé sur son appui, 36 cm (chèvre), 59 cm (mouton), 117 cm (vache), correction 0,52 rad)
  /** Suivi des sabots : glissement cumulé par appui (sole sous 1 cm), correction de footLock la plus grande. */
  const tracker = (md) => {
    const an = md.anim;
    const prev = md.legs.map(() => null);
    const cur = md.legs.map(() => 0);
    const r = { slips: [], lock: 0 };
    r.tick = () => {
      md.root.updateMatrixWorld(true);
      md.legs.forEach((leg, l) => {
        let lo = Infinity;
        for (const p of an.solePts[l]) lo = Math.min(lo, p.clone().applyMatrix4(leg.paw.matrixWorld).y);
        const toe = an.toePts[l].clone().applyMatrix4(leg.paw.matrixWorld);
        toe.lo = lo;
        if (prev[l]) {
          if (lo < 0.01 && prev[l].lo < 0.01) cur[l] += Math.hypot(toe.x - prev[l].x, toe.z - prev[l].z);
          else if (cur[l] > 0) {
            r.slips.push(cur[l]);
            cur[l] = 0;
          }
        }
        prev[l] = toe;
        r.lock = Math.max(r.lock, Math.abs(an.lockAng[l]));
        r.side = Math.max(r.side ?? 0, Math.abs(an.lockSide[l]));
      });
    };
    r.max = () => Math.max(0, ...r.slips, ...cur);
    return r;
  };
  const ANIM = { sheep: animateRealSheep, goat: animateRealGoat, cow: animateRealCow };
  const BUILD = { sheep: buildRealSheepModel, goat: buildRealGoatModel, cow: buildRealCowModel };

  // (l'entité comme AnimalEntity : debout 3 s, puis elle part vers une cible presque derrière elle, au pas)
  it.each([
    ['goat', 'alpine', 'f', false, 0.06], ['goat', 'col_noir', 'm', false, 0.06], ['sheep', 'suffolk', 'f', false, 0.1],
    ['cow', 'holstein', 'f', false, 0.18], ['cow', 'hereford', 'm', false, 0.1], ['cow', 'holstein', 'f', true, 0.12],
  ])('%s %s (%s, petit : %s) : demi-tour de l\'entité, aucun sabot posé ne glisse de plus de %s m', (sp, breed, sex, baby, maxSlip) => {
    const G = { sheep: GS, goat: GG, cow: GC }[sp];
    const a = createAnimal({ species: sp, breed, sex, colorIndex: 0, ageDays: baby ? 3 : 80, seed: 7, rng: () => 0.42 });
    const md = BUILD[sp]({ ...a.look, sex, ...(baby ? { calf: true, lamb: true, kid: true } : {}) }, breed, G);
    const e = entity(md, a, a.look.scale * growthScale(a));
    expect(typeof md.steer).toBe('function');
    const dt = 1 / 30;
    const rnd = Math.random;
    Math.random = () => 0.9;
    const T = tracker(md);
    let turned = 0;
    try {
      for (let f = 0; f < 90; f++) {
        e.time += dt;
        ANIM[sp](e, dt, false);
      }
      const th = Math.PI * 0.98;
      e.target.set(Math.sin(th) * 6, 0, Math.cos(th) * 6);
      const ws = { sheep: 1.1, goat: 1.2, cow: 1 }[sp];
      for (let f = 0; f < 8 / dt; f++) {
        e.time += dt;
        const p = e.position;
        e.targetSpeed = Math.hypot(e.target.x - p.x, e.target.z - p.z) < 0.5 ? 0 : ws;
        let diff = Math.atan2(e.target.x - p.x, e.target.z - p.z) - e.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (e.targetSpeed > 0) {
          const s = md.steer(diff, Math.hypot(e.target.x - p.x, e.target.z - p.z), e.speed, e.targetSpeed, dt);
          e.heading += s.turn;
          e.targetSpeed = s.speed;
        }
        if (Math.abs(diff) < 0.1) turned++;
        e.speed += (e.targetSpeed - e.speed) * Math.min(1, dt * 3);
        p.x += Math.sin(e.heading) * e.speed * dt;
        p.z += Math.cos(e.heading) * e.speed * dt;
        e.root.rotation.y = e.heading;
        e.root.updateMatrixWorld(true);
        ANIM[sp](e, dt, false);
        T.tick();
      }
    } finally {
      Math.random = rnd;
    }
    if (process.env.RUM_LOG) console.log('DEMITOUR', sp, breed, sex, baby, (T.max() * 100).toFixed(1), T.lock.toFixed(2));
    // (retournée en moins de 7 s — la vache, longue, tourne large —, elle repart vers sa cible)
    expect(turned).toBeGreaterThan(30);
    expect(T.max(), `${breed} : glissement ${(T.max() * 100).toFixed(1)} cm`).toBeLessThan(maxSlip);
    // (correction plafonnée à 0,38 rad en long et 0,2 de côté : au-delà, le sabot se replace d'un pas)
    expect(T.lock).toBeLessThan(0.385);
    expect(T.side).toBeLessThan(0.205);
    md.dispose?.();
  }, 120000);

  // (critique de la passe précédente : pressé — il suit la joueuse, sa mère, le chien —, il tournait deux fois plus vite
  // au trot et un postérieur posé était traîné jusqu'à 54 cm (Holstein), 48 cm (Highland), 41 cm (Hereford), 36 cm
  // (suffolk) ; correction des membres jusqu'à 0,52 rad en long, 0,28 de côté ; demi-tours ordinaires de 3,5 à 6 s)
  it.each([
    ['cow', 'holstein', 'f', 3.5, 0.08], ['cow', 'hereford', 'm', 3.5, 0.09], ['cow', 'highland', 'm', 3.5, 0.08], ['sheep', 'suffolk', 'f', 4, 0.08], ['goat', 'alpine', 'f', 4.5, 0.08],
  ])('%s %s (%s) pressé vers une cible derrière lui à %s m/s : sabots posés tenus (moins de %s m), membres jamais lancés', (sp, breed, sex, run, maxSlip) => {
    const G = { sheep: GS, goat: GG, cow: GC }[sp];
    const a = createAnimal({ species: sp, breed, sex, colorIndex: 0, ageDays: 80, seed: 7, rng: () => 0.42 });
    const md = BUILD[sp]({ ...a.look, sex }, breed, G);
    const e = entity(md, a, a.look.scale * growthScale(a));
    const dt = 1 / 30;
    const rnd = Math.random;
    Math.random = () => 0.9;
    const T = tracker(md);
    let faced = null;
    try {
      for (let f = 0; f < 90; f++) {
        e.time += dt;
        ANIM[sp](e, dt, false);
      }
      const th = Math.PI * 0.97;
      e.target.set(Math.sin(th) * 14, 0, Math.cos(th) * 14);
      for (let f = 0; f < 8 / dt; f++) {
        e.time += dt;
        const p = e.position;
        e.targetSpeed = Math.hypot(e.target.x - p.x, e.target.z - p.z) < 3 ? 0 : run;
        let diff = Math.atan2(e.target.x - p.x, e.target.z - p.z) - e.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (e.targetSpeed > 0) {
          // (comme AnimalEntity : tourné autour du milieu de ses sabots, s.pz)
          const s = md.steer(diff, Math.hypot(e.target.x - p.x, e.target.z - p.z), e.speed, e.targetSpeed, dt, 1);
          const h0 = e.heading;
          e.heading += s.turn;
          p.x += s.pz * (Math.sin(h0) - Math.sin(e.heading));
          p.z += s.pz * (Math.cos(h0) - Math.cos(e.heading));
          e.targetSpeed = s.speed;
        }
        if (faced === null && Math.abs(diff) < 0.15) faced = f * dt;
        e.speed += (e.targetSpeed - e.speed) * Math.min(1, dt * 3);
        p.x += Math.sin(e.heading) * e.speed * dt;
        p.z += Math.cos(e.heading) * e.speed * dt;
        e.root.rotation.y = e.heading;
        e.root.updateMatrixWorld(true);
        ANIM[sp](e, dt, false);
        T.tick();
      }
    } finally {
      Math.random = rnd;
    }
    if (process.env.RUM_LOG) console.log('PRESSE', sp, breed, sex, (T.max() * 100).toFixed(1), T.lock.toFixed(2), T.side.toFixed(2), faced);
    // (retourné en 3,5 s au plus — 0,9 s avant, sabots traînés ; 1,7 à 1,8 s pour la vache à la passe précédente,
    // sabot traîné de 54 cm —, membres corrigés de 0,38 rad au plus en long et 0,2 de côté : au-delà, il se replace)
    expect(faced).not.toBeNull();
    expect(faced).toBeLessThan(3.5);
    expect(T.max(), `${breed} : glissement ${(T.max() * 100).toFixed(1)} cm`).toBeLessThan(maxSlip);
    expect(T.lock).toBeLessThan(0.385);
    expect(T.side).toBeLessThan(0.205);
    md.dispose?.();
  }, 120000);

  // (la chèvre au repos, tournée de côté ou dos à la barrière : elle se retourne sur place, s'avance, se dresse, recule)
  it.each([['alpine', 'f', Math.PI / 2], ['alpine', 'f', Math.PI], ['col_noir', 'm', Math.PI]])('%s (%s) partie tournée de %s rad : vers la barrière, sabots posés qui ne glissent pas', (breed, sex, heading) => {
    const a = createAnimal({ species: 'goat', breed, sex, colorIndex: 0, ageDays: 80, seed: 7, rng: () => 0.42 });
    const md = buildRealGoatModel({ ...a.look, sex }, breed, GG);
    const e = entity(md, a, a.look.scale * growthScale(a));
    e.heading = heading;
    e.root.rotation.y = heading;
    e.world = { fences: [{ core: 'pen', x: 0, z: 1.2, hw: 3, hd: 0.04 }, { core: 'pen', x: 0, z: -5, hw: 3, hd: 0.04 }], heightAt: () => 0 };
    md.anim.browseCheck = 0.05;
    const T = tracker(md);
    const phases = new Set();
    const rnd = Math.random;
    Math.random = () => 0.2;
    try {
      for (let f = 0; f < 1100; f++) {
        e.time += 1 / 30;
        md.anim.seen = true;
        md.lodHold = true;
        animateRealGoat(e, 1 / 30, false);
        e.root.updateMatrixWorld(true);
        if (!e.goatBrowse) {
          if (phases.size) break;
          continue;
        }
        phases.add(e.goatBrowse.phase);
        T.tick();
      }
    } finally {
      Math.random = rnd;
    }
    if (process.env.RUM_LOG) console.log('BARRIERE-TOUR', breed, sex, heading, (T.max() * 100).toFixed(1), T.lock.toFixed(2));
    expect([...phases]).toEqual(expect.arrayContaining(['step', 'settle', 'up', 'down', 'back']));
    expect(T.max(), `${breed} : glissement ${(T.max() * 100).toFixed(1)} cm`).toBeLessThan(0.075);
    expect(T.lock).toBeLessThan(0.385);
    expect(T.side).toBeLessThan(0.205);
    md.dispose?.();
  }, 120000);
});

describe('tête claire des ruminants : plus de strie d\'ombre des oreilles et des cornes derrière l\'œil', () => {
  // Les cornes et les oreilles, minces et proches, posaient en qualité haute une strie gris-bleu à bord net sur la joue
  // blanche (Hereford, Charolais, saanen, mérinos). Leur ombre est reculée le long du rayon, dans la passe d'ombre
  // seulement (ruminantShadow.js) : rien ne change pour la tête qui reçoit l'ombre — une lisse, un râtelier ou un
  // barreau à 12 cm de la tête y porte toujours la sienne (le biais sur la tête de la passe précédente l'effaçait).
  const shade = (mesh) => {
    const out = {};
    if (mesh.material.onBeforeCompile) {
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      mesh.material.onBeforeCompile(sh, null);
      out.v = sh.vertexShader;
    }
    const dsh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader };
    mesh.customDepthMaterial.onBeforeCompile(dsh, null);
    out.dv = dsh.vertexShader;
    out.du = dsh.uniforms;
    return out;
  };
  // recul après la projection (mvPosition : repère de la lumière), à la taille de la bête
  const gapAfterProject = (dv, expr, gap, unit = '1.0') => {
    const at = dv.indexOf('#include <project_vertex>');
    const k = dv.indexOf('mvPosition.z -= rGap');
    expect(at).toBeGreaterThan(0);
    expect(k).toBeGreaterThan(at);
    expect(dv).toContain(`float rGap = (${expr}) * ${gap.toFixed(3)} * length(modelMatrix[0].xyz) * (${unit});`);
    expect(dv.indexOf('gl_Position = projectionMatrix * mvPosition;', k)).toBeGreaterThan(k);
  };
  // part des sommets portée par les oreilles (et les cornes) : dedans pour elles, nulle sur le tronc et le reste de la
  // tête (joue, front, museau)
  const weights = (n, w, head, trunk, isEar) => {
    let ear = 0, earIn = 0, face = 0, faceIn = 0, body = 0, bodyIn = 0;
    for (let i = 0; i < n; i++) {
      const k = w(i);
      if (isEar(i)) { ear++; if (k > 0.5) earIn++; } else if (head(i) > 0.95) { face++; if (k > 0.15) faceIn++; }
      if (trunk(i)) { body++; if (k > 0.01) bodyIn++; }
    }
    return { ear, earIn, face, faceIn, body, bodyIn };
  };
  it('recul de 20 à 70 cm (bête à l\'échelle 1), par espèce', () => {
    for (const sp of ['cow', 'goat', 'sheep']) {
      expect(SELF_SHADOW_GAP[sp]).toBeGreaterThanOrEqual(0.2);
      // (au-delà, les cornes et les oreilles ne porteraient plus d'ombre sur l'encolure, ni la tête baissée au sol)
      expect(SELF_SHADOW_GAP[sp]).toBeLessThanOrEqual(0.7);
    }
  });
  it('vaches et taureaux : recul des cornes et des oreilles, rien sur la tête qui reçoit l\'ombre', () => {
    for (const [breed, sex] of [['hereford', 'm'], ['charolaise', 'm'], ['hereford', 'f'], ['holstein', 'f']]) {
      const md = buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex }, breed, GC);
      const { v, dv } = shade(md.mesh);
      // (coordonnées d'ombre de la robe intactes : plus de biais sur la tête)
      expect(v).not.toContain('vDirectionalShadowCoord[ i ].z -=');
      expect(v).not.toContain('rGap');
      gapAfterProject(dv, 'max(smoothstep(0.15, 0.5, cowPart.x), smoothstep(0.15, 0.5, cowAux.x))', SELF_SHADOW_GAP.cow);
      const g = md.mesh.geometry;
      const mask = g.attributes.cowMask, part = g.attributes.cowPart, aux = g.attributes.cowAux, pos = g.attributes.position;
      const land = md.mesh.material.userData.cowUniforms.cLand.value;
      const sm = (x) => THREE.MathUtils.smoothstep(x, 0.15, 0.5);
      const W = weights(mask.count, (i) => Math.max(sm(part.getX(i)), sm(aux.getX(i))), (i) => mask.getY(i),
        (i) => pos.getZ(i) < land.w - 0.1 && pos.getY(i) > land.x, (i) => aux.getX(i) > 0.5 || part.getX(i) > 0.5);
      expect(W.ear).toBeGreaterThan(20);
      expect(W.earIn / W.ear).toBeGreaterThan(0.95);
      expect(W.face).toBeGreaterThan(200);
      expect(W.faceIn / W.face).toBeLessThan(0.1);
      expect(W.body).toBeGreaterThan(200);
      expect(W.bodyIn).toBe(0);
      md.dispose?.();
    }
  });
  it('chèvres (saanen, alpine, bouc cornu) : oreilles et cornes', () => {
    for (const [breed, sex] of [['saanen', 'm'], ['saanen', 'f'], ['alpine', 'm']]) {
      const md = build('goat', breed, { sex });
      const { v, dv } = shade(md.mesh);
      expect(v).not.toContain('rGap');
      gapAfterProject(dv, 'max(smoothstep(0.15, 0.5, goatPart.x), smoothstep(0.15, 0.5, goatEar))', SELF_SHADOW_GAP.goat);
      const g = md.mesh.geometry;
      const mask = g.attributes.goatMask, part = g.attributes.goatPart, ear = g.attributes.goatEar;
      expect(ear.count).toBe(mask.count);
      const sm = (x) => THREE.MathUtils.smoothstep(x, 0.15, 0.5);
      const W = weights(mask.count, (i) => Math.max(sm(part.getX(i)), sm(ear.getX(i))), (i) => mask.getY(i),
        (i) => part.getW(i) > 0.9, (i) => ear.getX(i) > 0.5 || part.getX(i) > 0.5);
      expect(W.ear).toBeGreaterThan(20);
      expect(W.earIn / W.ear).toBeGreaterThan(0.95);
      expect(W.face).toBeGreaterThan(100);
      expect(W.faceIn / W.face).toBeLessThan(0.1);
      expect(W.body).toBeGreaterThan(80);
      expect(W.bodyIn).toBe(0);
      md.dispose?.();
    }
  });
  it('moutons (mérinos, suffolk) : oreilles, et cornes du bélier (maillage à part, à l\'échelle du mouton)', () => {
    for (const [breed, sex] of [['merinos', 'f'], ['merinos', 'm'], ['suffolk', 'f']]) {
      const md = build('sheep', breed, { sex });
      const { v, dv } = shade(md.mesh);
      expect(v).not.toContain('rGap');
      gapAfterProject(dv, 'smoothstep(0.15, 0.5, sheepEar)', SELF_SHADOW_GAP.sheep);
      const g = md.mesh.geometry;
      const mask = g.attributes.sheepMask, ear = g.attributes.sheepEar, trunk = g.attributes.sheepTrunk;
      expect(ear.count).toBe(mask.count);
      let n = 0, body = 0, bodyIn = 0;
      for (let i = 0; i < ear.count; i++) {
        if (ear.getX(i) > 0.5) n++;
        if (trunk.getX(i) > 0.9) { body++; if (ear.getX(i) > 0.01) bodyIn++; }
      }
      expect(n).toBeGreaterThan(20);
      expect(n / ear.count).toBeLessThan(0.08);
      expect(body).toBeGreaterThan(80);
      expect(bodyIn).toBe(0);
      const horns = md.horns;
      if (sex === 'm' && breed === 'merinos') {
        expect(horns).toBeTruthy();
        const h = shade(horns);
        gapAfterProject(h.dv, '1.0', SELF_SHADOW_GAP.sheep, 'rUnit');
        md.root.updateMatrixWorld(true);
        const rel = new THREE.Matrix4().copy(md.root.matrixWorld).invert().multiply(horns.matrixWorld);
        const sc = new THREE.Vector3().setFromMatrixColumn(rel, 0).length();
        // (recul des cornes à l'échelle du mouton, pas à celle de leur maillage)
        expect(h.du.rUnit.value * sc).toBeCloseTo(1, 3);
      }
      md.dispose?.();
    }
  });
});

describe('bouc : nettement plus grand et plus massif que la chèvre', () => {
  it('× 1,12, tête plus forte, encolure et poitrail épaissis (ni la tête ni l\'arrière du corps touchés)', () => {
    for (const breed of ['saanen', 'alpine', 'col_noir', 'poitevine']) {
      const f = buildRealGoatModel(lookOf('goat', breed, { sex: 'f' }), breed, GG);
      const m = buildRealGoatModel(lookOf('goat', breed, { sex: 'm' }), breed, GG);
      expect(m.size / f.size).toBeGreaterThanOrEqual(1.1);
      expect(m.size / f.size).toBeLessThanOrEqual(1.15);
      expect(m.headBone.scale.x / f.headBone.scale.x).toBeGreaterThan(1.03);
      const pf = f.mesh.geometry.attributes.position;
      const pm = m.mesh.geometry.attributes.position;
      const mask = f.mesh.geometry.attributes.goatMask;
      const land = f.uniforms.gLand.value;
      let neck = 0, neckN = 0, neckMax = 0, other = 0;
      for (let i = 0; i < skinCount(f.mesh.geometry); i++) {
        const d = Math.hypot(pm.getX(i) - pf.getX(i), pm.getY(i) - pf.getY(i), pm.getZ(i) - pf.getZ(i));
        const z = pf.getZ(i);
        if (mask.getY(i) > 0.9 || z < land.w - 0.2) other = Math.max(other, d);
        else if (z > land.w + 0.06 && mask.getY(i) < 0.05 && pf.getY(i) > land.x + 0.1) {
          neck += d;
          neckN++;
          neckMax = Math.max(neckMax, d);
        }
      }
      // (encolure : 2,5 à 6 cm de peau en plus, à la taille 1 — avant le × 1,12)
      expect(neckN).toBeGreaterThan(30);
      expect(neck / neckN).toBeGreaterThan(0.025);
      expect(neckMax).toBeLessThan(0.06);
      expect(other).toBeLessThan(0.0005);
      f.dispose?.();
      m.dispose?.();
    }
  });
});

describe('van : deux moutons ou chèvres dans une place sans se traverser', () => {
  // (place du van à deux chevaux : barre de poitrail à z = 1,06, barre arrière 1,95 m derrière, séparation à x = 0 —
  // vehicles.js ; avant, la seconde bête se tenait 0,95 m derrière la première, au milieu : deux chèvres de 1,3 à 1,6 m
  // du nez à la queue se traversaient de 32 à 44 cm)
  const stall = { x: 0.44, zFront: 1.06, zRear: 1.06 - 1.95, y: 0.4 };
  const vehicleWith = async (ids, ents, travellers = null, nStalls = 1) => {
    const { TripVehicle } = await import('../src/game/Vehicle.js');
    const v = Object.create(TripVehicle.prototype);
    const stalls = Array.from({ length: nStalls }, (_, i) => ({ ...stall, x: i % 2 ? -0.44 : 0.44 }));
    Object.assign(v, { trailer: { stalls }, stallUse: ids, travellers, game: { entities: ents, profile: { animals: travellers ?? [] } } });
    return v;
  };
  // sommets du maillage (debout, après le squelette), par tranche de 2 cm en z : étendue en x et en y
  const slices = (md, at) => {
    md.root.position.copy(at);
    md.root.updateMatrixWorld(true);
    const S = new Map();
    const v = new THREE.Vector3();
    const pos = md.mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      md.mesh.getVertexPosition(i, v);
      v.applyMatrix4(md.mesh.matrixWorld);
      const k = Math.floor(v.z / 0.02);
      const q = S.get(k) ?? [Infinity, -Infinity, Infinity, -Infinity];
      S.set(k, [Math.min(q[0], v.x), Math.max(q[1], v.x), Math.min(q[2], v.y), Math.max(q[3], v.y)]);
    }
    return S;
  };
  // pénétration (m) : le plus petit du chevauchement en travers et de la longueur où les deux corps se recouvrent
  const penetration = (A, B) => {
    let over = 0, n = 0;
    for (const [k, a] of A) {
      const b = B.get(k);
      if (!b || a[3] < b[2] || b[3] < a[2]) continue;
      const ov = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
      if (ov > 0) { over = Math.max(over, ov); n++; }
    }
    return Math.min(over, n * 0.02);
  };
  it('deux chèvres prennent chacune leur place quand il y en a ; un mouton partage la sienne s\'il faut garder la place du cheval', async () => {
    const g1 = createAnimal({ species: 'goat', breed: 'alpine', sex: 'f', colorIndex: 0, ageDays: 400, seed: 1 });
    const g2 = createAnimal({ species: 'goat', breed: 'alpine', sex: 'f', colorIndex: 0, ageDays: 400, seed: 2 });
    let v = await vehicleWith([[g1.id], []], new Map(), [g1, g2], 2);
    expect(v.freeStall(g2)).toBe(1);
    const s1 = createAnimal({ species: 'sheep', breed: 'suffolk', sex: 'f', colorIndex: 0, ageDays: 400, seed: 3 });
    const s2 = createAnimal({ species: 'sheep', breed: 'suffolk', sex: 'f', colorIndex: 0, ageDays: 400, seed: 4 });
    const h = createAnimal({ species: 'horse', breed: 'selle_francais', sex: 'f', colorIndex: 0, ageDays: 2000, seed: 5 });
    v = await vehicleWith([[s1.id], []], new Map(), [s1, s2, h], 2);
    expect(v.freeStall(s2)).toBe(0);
    expect(v.freeStall(h)).toBe(1);
  });
  it('deux boucs col noir, deux chèvres alpines, deux béliers suffolk : décalés en long et en travers, dans la place', async () => {
    for (const [sp, breed, sex, maxPen] of [['goat', 'col_noir', 'm', 0.08], ['goat', 'alpine', 'f', 0.01], ['sheep', 'suffolk', 'm', 0.01]]) {
      const a = createAnimal({ species: sp, breed, sex, colorIndex: 0, ageDays: 400, seed: 1 });
      const b = createAnimal({ species: sp, breed, sex, colorIndex: 0, ageDays: 400, seed: 2 });
      const ma = build(sp, breed, { sex }), mb = build(sp, breed, { sex });
      for (const md of [ma, mb]) md.anim.staticPose('stand');
      const ents = new Map([[a.id, { model: ma }], [b.id, { model: mb }]]);
      const v = await vehicleWith([[a.id, b.id]], ents);
      const pa = v.stallPose(0, a, 1), pb = v.stallPose(0, b, 1);
      const A = slices(ma, pa), B = slices(mb, pb);
      expect(penetration(A, B), `${breed} ${sex}`).toBeLessThan(maxPen);
      // (ancienne règle : 0,95 m l'une derrière l'autre, au milieu de la place)
      const half = a.look.bodyLen / 2;
      const old = penetration(slices(ma, new THREE.Vector3(stall.x, 0, stall.zFront - half - 0.14)), slices(mb, new THREE.Vector3(stall.x, 0, stall.zFront - half - 0.14 - 0.95)));
      expect(old, `${breed} ${sex} avant`).toBeGreaterThan(sp === 'goat' ? 0.2 : 0.02);
      // dans la place : le nez au plus 22 cm devant la barre de poitrail, la pointe des fesses au plus 28 cm derrière la
      // barre arrière, les flancs entre la séparation et la paroi
      for (const S of [A, B]) {
        const ks = [...S.keys()];
        expect(Math.max(...ks) * 0.02 + 0.02).toBeLessThan(stall.zFront + 0.22);
        expect(Math.min(...ks) * 0.02).toBeGreaterThan(stall.zRear - 0.28);
        const xs = [...S.values()];
        expect(Math.min(...xs.map((q) => q[0])), `${breed} ${sex}`).toBeGreaterThan(0.02); // (oreilles du bouc arrondies : 3 mm de plus de chaque côté)
        expect(Math.max(...xs.map((q) => q[1])), `${breed} ${sex}`).toBeLessThan(0.885);
      }
      // seule dans sa place : au milieu
      const v1 = await vehicleWith([[a.id]], ents);
      expect(v1.stallPose(0, a, 1).x).toBeCloseTo(stall.x, 5);
      ma.dispose?.();
      mb.dispose?.();
    }
  });
});
