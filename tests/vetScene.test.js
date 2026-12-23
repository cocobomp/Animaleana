// L'examen vétérinaire en 3D, joué pour de vrai sans navigateur (faux rendu, vrais modèles réalistes chargés dans
// node) : le chien, le chat, le lapin sur la table d'examen, le cheval et la chèvre debout sur la balance ; les zones de
// chaque outil dans l'image ; les gestes jusqu'au bout (compter le cœur, température, palper, gencive et
// recoloration, peser, faire marcher et dire s'il boite) avec la vraie logique (src/sim/vetExam.js).
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { loadPets, buildPetModel } from './fixtures/petStage.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';

let M;
let vetScene;
let vetExam;
let stageMod;
let horseReal;
let ruminant;
let frameMod;
let horseGltf;
let goatGltf;
beforeAll(async () => {
  M = await loadPets();
  horseGltf = await loadRealHorseGltf();
  goatGltf = await loadRealGoatGltf();
  horseReal = await import('../src/game/models/horseReal.js');
  horseReal.realHorseBase(horseGltf);
  ruminant = await import('../src/game/care/ruminant.js');
  stageMod = await import('../src/game/care/stage.js');
  frameMod = await import('../src/ui/minigames/frame.js');
  vetExam = await import('../src/sim/vetExam.js');
  vetScene = await import('../src/game/care/vetScene.js');
}, 120000);

const random = Math.random;
let seed = 1;
beforeEach(() => {
  seed = 777;
  Math.random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
});
afterAll(() => {
  Math.random = random;
});

const W = 400;
const H = 300;

function modelOf(a) {
  if (a.species === 'horse') return horseReal.buildRealHorseModel(M.animal.stageLook(a), a.breed, horseGltf);
  if (a.species === 'goat') return ruminant.buildRuminantModel(a, goatGltf);
  return buildPetModel(a);
}

/** Un examen en 3D : l'animal (malade de sick), la scène, ce qu'elle a mesuré, ses consignes et ses boutons. */
function makeExam({ species = 'dog', breed = 'labrador', sick = null, sex = 'm' } = {}) {
  const a = M.animal.createAnimal({ species, breed, colorIndex: 0, ageDays: 900, seed: 77, sex });
  a.name = 'Filou';
  a.sick = sick;
  const cs = vetExam.makeCase(a, () => 0.5);
  const log = { measures: [], hints: [], buttons: null };
  const sc = new vetScene.VetScene({
    a,
    cs,
    renderer: stageMod.headlessRenderer(),
    model: modelOf(a),
    hooks: {
      measure: (id, input) => {
        const r = vetExam.evaluate(cs, id, input);
        log.measures.push({ id, input, r });
        return r;
      },
      hint: (text, kind) => log.hints.push({ text, kind }),
      buttons: (list) => { log.buttons = list; },
    },
  });
  const view = frameMod.fitView(W, H, W, H);
  sc.resize(W, H, view);
  sc.sc.ready = true;
  return { a, cs, sc, log, view };
}

function run(sc, s, dt = 1 / 30) {
  for (let k = 0; k < s / dt; k++) {
    sc.update(dt);
    sc.sc.scene.updateMatrixWorld();
  }
}

const inView = (q, v) => q.x > v.x0 && q.x < v.x1 && q.y > v.y0 && q.y < v.y1;
const zoneOf = (sc, id) => sc.screenZones([id])[0];
const measured = (log, id) => log.measures.filter((m) => m.id === id && !m.r?.retry);

describe('le cabinet et l\'animal en 3D', () => {
  for (const g of [
    { species: 'dog', breed: 'labrador' }, { species: 'dog', breed: 'chihuahua' }, { species: 'cat', breed: 'europeen' },
    { species: 'rabbit', breed: 'nain' }, { species: 'rabbit', breed: 'belier' }, { species: 'rabbit', breed: 'geant_flandres' },
    { species: 'horse', breed: 'selle_francais' }, { species: 'goat', breed: null },
  ]) {
    it(`${g.species} ${g.breed ?? ''} : sur sa table ou sa balance, chaque zone de chaque outil dans l'image`, () => {
      const { sc, view } = makeExam(g);
      run(sc, 0.8);
      const small = vetScene.SMALL_SPECIES.includes(g.species);
      expect(sc.sc.decor.kind).toBe('clinic');
      // les pieds sur la table (petits) ou sur le plateau de la balance (grands)
      for (const p of sc.L.hooves ?? []) expect(Math.abs(p.y - sc.floorY), 'pieds').toBeLessThan(sc.bh * 0.35);
      if (small) expect(sc.floorY).toBeGreaterThan(0.7);
      for (const tool of ['stetho', 'thermo', 'light', 'mouth', 'palpate']) {
        sc.setTool(tool);
        run(sc, 1.2);
        const zones = sc.screenZones();
        expect(zones.length, tool).toBe(vetExam.TOOL_ZONES[tool].length);
        for (const q of zones) expect(inView(q, view), `${tool} ${q.id}`).toBe(true);
      }
      // la tête devant, la queue derrière
      expect(zoneOf(sc, 'nose').x).toBeGreaterThan(zoneOf(sc, 'heart').x);
      expect(zoneOf(sc, 'rump').x).toBeLessThan(zoneOf(sc, 'gut').x);
      sc.dispose();
    }, 60000);
  }
});

describe('les signes de la maladie se voient sur l\'animal', () => {
  it('puces sur le chat, nez qui coule et larme du rhume, oreille rouge ; rien sur un animal en bonne santé', () => {
    const cases = [['fleas', ['fleas']], ['cold', ['drip', 'tear']], ['ear', ['ear']], [null, []]];
    for (const [sick, want] of cases) {
      const { sc } = makeExam({ species: 'cat', breed: 'europeen', sick });
      run(sc, 0.5);
      expect(Object.keys(sc.signs).sort(), String(sick)).toEqual([...want].sort());
      // (la goutte reste près du nez, même quand il bouge la tête)
      if (sc.signs.drip) expect(sc.signs.drip.getWorldPosition(sc.L.body.clone()).distanceTo(sc.spot('nose'))).toBeLessThan(sc.anchors.nose.r * 1.5);
      sc.dispose();
    }
  }, 60000);
});

describe('les gestes du vétérinaire', () => {
  it('compter le cœur : un tap à chaque boum pendant 10 secondes, le carnet reçoit le compte', () => {
    const { sc, cs, log } = makeExam({ species: 'dog' });
    sc.setTool('stetho');
    run(sc, 1.5);
    sc.down(zoneOf(sc, 'heart'));
    expect(sc.mode).toBe('count');
    const want = Math.round(vetExam.expectedCount(cs.heart, cs.slowmo));
    const every = 10 / want;
    for (let i = 0; i < want; i++) {
      sc.down({ x: 200, y: 150 });
      run(sc, every * (i === want - 1 ? 0.5 : 1));
    }
    run(sc, 1);
    const r = measured(log, 'heart')[0];
    expect(r, 'mesure du cœur').toBeTruthy();
    expect(r.input.count).toBe(want);
    expect(sc.mode).toBe('idle');
    sc.dispose();
  }, 60000);

  it('la température : le thermomètre sous la queue, bip, la mesure', () => {
    const { sc, log } = makeExam({ species: 'cat', breed: 'europeen', sick: 'flu' });
    sc.setTool('thermo');
    run(sc, 1);
    sc.down(zoneOf(sc, 'rump'));
    expect(sc.mode).toBe('thermo');
    expect(sc.props.thermo.group.visible).toBe(true);
    run(sc, 4);
    const r = measured(log, 'temp')[0].r;
    expect(r.signs).toContain('fever');
    expect(sc.mode).toBe('idle');
    sc.dispose();
  }, 60000);

  it('palper la patte qui fait mal : l\'animal réagit (oreilles couchées, sursaut)', () => {
    const { sc, cs, log } = makeExam({ species: 'dog', sick: 'paw' });
    const zone = cs.lame === 'hind' ? 'legHind' : 'legFront';
    sc.setTool('palpate');
    run(sc, 1.2);
    const q = zoneOf(sc, zone);
    sc.down(q);
    run(sc, 1);
    const r = log.measures.find((m) => m.id === (zone === 'legHind' ? 'palpHind' : 'palpFront')).r;
    expect(r.status).toBe('bad');
    expect(sc.sc.mood.annoyed).toBeGreaterThan(0);
    expect(sc.hand?.parent, 'la main posée').toBeTruthy();
    sc.up(q);
    expect(sc.mode).toBe('idle');
    sc.dispose();
  }, 60000);

  it('la gencive : appuyer, lâcher, attendre qu\'elle soit rose, « C\'est rose ! »', () => {
    const { sc, cs, log } = makeExam({ species: 'dog' });
    sc.setTool('mouth');
    run(sc, 1.2);
    sc.down(zoneOf(sc, 'mouth'));
    expect(sc.mode).toBe('mouth');
    expect(measured(log, 'gums').length).toBe(1);
    run(sc, 1.5);
    const gum = sc.props.gum.gum.getWorldPosition(new (sc.L.body.constructor)());
    const q = sc.project(gum);
    sc.down(q);
    expect(sc.g.press).not.toBe(null);
    run(sc, 1);
    sc.up(q);
    expect(log.buttons.map((b) => b.cls)).toContain('pink');
    run(sc, cs.crt);
    log.buttons.find((b) => b.cls === 'pink').onTap();
    expect(measured(log, 'crt').length).toBe(1);
    sc.dispose();
  }, 60000);

  it('peser : l\'écran de la balance s\'allume et donne le poids', () => {
    const { sc, log } = makeExam({ species: 'rabbit', breed: 'nain' });
    sc.setTool('scale');
    sc.down({ x: 200, y: 150 });
    run(sc, 3.2);
    expect(measured(log, 'weight').length).toBe(1);
    expect(sc.sc.holder.position.y).toBeCloseTo(sc.home.y, 5);
    sc.dispose();
  }, 60000);

  for (const g of [{ species: 'horse', breed: 'selle_francais' }, { species: 'dog', breed: 'labrador' }]) {
    it(`${g.species} : il marche, revient à sa place, on dit s'il boite (la boiterie se voit)`, () => {
      const tilts = {};
      for (const sick of [null, 'paw']) {
        const { sc, cs, log } = makeExam({ ...g, sick });
        sc.setTool('walk');
        sc.down({ x: 200, y: 150 });
        let maxTilt = 0;
        for (let i = 0; i < 40 * 30 && sc.mode === 'walk'; i++) {
          run(sc, 1 / 30);
          maxTilt = Math.max(maxTilt, Math.abs(sc.rig.rotation.z));
        }
        tilts[sick ?? 'sound'] = maxTilt;
        expect(sc.mode).toBe('ask');
        expect(Math.abs(sc.sc.holder.position.x - sc.home.x)).toBeLessThan(0.02);
        expect(log.buttons.length).toBe(3);
        // mauvaise réponse : on regarde encore ; bonne réponse : noté
        log.buttons[cs.lame ? 0 : 1].onTap();
        expect(sc.mode).toBe('ask');
        log.buttons[cs.lame ? 1 : 0].onTap();
        expect(measured(log, 'gait').length).toBe(1);
        expect(sc.mode).toBe('idle');
        sc.dispose();
      }
      expect(tilts.paw).toBeGreaterThan(tilts.sound * 2);
    }, 90000);
  }
});
