// 🎪 Spectacle de tours d'un cheval (src/game/Activities.js) : la caméra montre le cheval entier, tête comprise, en
// hauteur comme en largeur, pour un grand cheval comme pour un poney ; l'étoile part au-dessus de sa tête ; « recule »
// joue le pas à l'envers ; « sourire » relève la tête sans la faire rouler.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';

let A;
let CameraRig;
beforeAll(async () => {
  const mem = new Map();
  globalThis.localStorage = globalThis.localStorage ?? {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
    key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
  };
  globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600 };
  globalThis.document = globalThis.document ?? {
    addEventListener() {}, hidden: false, documentElement: { lang: 'fr' }, body: { classList: { add() {}, remove() {} } }, getElementById: () => null, createElement: () => ({ getContext: () => null, style: {} }),
  };
  globalThis.matchMedia = globalThis.matchMedia ?? (() => ({ matches: true }));
  A = await import('../src/game/Activities.js');
  ({ CameraRig } = await import('../src/game/Player.js'));
}, 60000);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PORTRAIT = 390 / 844;
const LANDSCAPE = 844 / 390;
const world = { insideBuilding: () => false, heightAt: () => 0 };
const still = () => ({ look: { dx: 0, dy: 0 }, zoom: 0 });

// Cheval réaliste de taille 1 (Selle Français), repère du cheval (x à sa gauche, y en haut, z devant) : sabots, croupe,
// bout de la queue, poitrail, oreilles et bout du nez debout ; révérence (tête basse, nez en avant) ; « reculer »
// (1,2 m en arrière).
const POSES = {
  debout: [[0.15, 0, 0.75], [-0.15, 0, -0.6], [0, 1.6, -0.8], [0, 0.5, -1.35], [0, 1.25, 0.9], [0.2, 2.05, 1.3], [-0.15, 2.05, 1.3], [0, 1.55, 1.65]],
  reverence: [[0.15, 0, 1.2], [-0.15, 0, -0.6], [0, 1.6, -0.8], [0, 0.5, -1.35], [0.2, 1.2, 1.7], [0, 0.55, 1.9]],
  recule: [[0.15, 0, -0.45], [-0.15, 0, -1.8], [0, 1.6, -2], [0, 0.5, -2.55], [0.2, 2.05, 0.1], [0, 1.55, 0.45]],
  sourire: [[0.15, 0, 0.75], [-0.15, 0, -0.6], [0, 0.5, -1.35], [0.2, 2.35, 1.2], [0, 2.15, 1.7]],
};

/** La caméra du jeu, posée sur le plan du spectacle (rig.focus.shot) après quelques secondes. */
function shotCamera(e, aspect, head = null) {
  const cam = new THREE.PerspectiveCamera(60, aspect, 0.1, 500);
  const rig = new CameraRig(cam);
  const p = { position: V(0, 0, 8), eyeHeight: 1.5, heading: Math.PI, speed: 0, auto: false, mount: null, avatar: { root: { visible: true } } };
  rig.yaw = Math.PI;
  const at = new THREE.Vector3();
  for (let i = 0; i < 400; i++) {
    rig.focus = { shot: A.showShot(e, aspect, at, head) };
    rig.update(1 / 30, still(), p, world);
  }
  cam.updateMatrixWorld(true);
  return cam;
}

const horseAt = (sc, heading = 0.3) => ({ position: V(2, 0.4, -1), heading, scale: sc, data: { species: 'horse' } });
const toWorld = (e, q) => V(q[0] * e.scale, q[1] * e.scale, q[2] * e.scale).applyAxisAngle(V(0, 1, 0), e.heading).add(e.position);

describe('🎪 spectacle : le cheval entier à l\'écran', () => {
  for (const sc of [1.05, 0.58, 0.5]) {
    for (const [label, aspect] of [['en hauteur', PORTRAIT], ['en largeur', LANDSCAPE]]) {
      it(`taille ${sc}, ${label} : sabots, croupe, queue, oreilles et nez dans l'image, pour chaque tour`, () => {
        const e = horseAt(sc);
        const cam = shotCamera(e, aspect);
        for (const [pose, pts] of Object.entries(POSES)) {
          if (pose === 'sourire') continue;
          for (const q of pts) {
            const s = toWorld(e, q).project(cam);
            expect(Math.abs(s.x), `${pose} ${q}`).toBeLessThan(0.95);
            // (bandeau « Spectacle » en haut : ndc y > 0,75 ; bouton de vue en bas à droite)
            expect(s.y, `${pose} ${q}`).toBeLessThan(0.72);
            expect(s.y, `${pose} ${q}`).toBeGreaterThan(-0.9);
          }
        }
        // assez grand : du sabot aux oreilles, au moins 30 % de la hauteur de l'écran
        const h = toWorld(e, [0.2, 2.05, 1.3]).project(cam).y - toWorld(e, [0.15, 0, 0.75]).project(cam).y;
        expect(h / 2).toBeGreaterThan(0.3);
      });
    }
  }

  it('« sourire » : visé entre le garrot et la tête, la tête relevée et le cheval entier restent dans l\'image', () => {
    const e = horseAt(1);
    const head = new THREE.Object3D();
    head.position.copy(toWorld(e, [0, 1.9, 1.35]));
    const cam = shotCamera(e, PORTRAIT, head);
    for (const q of POSES.sourire) {
      const s = toWorld(e, q).project(cam);
      expect(Math.abs(s.x)).toBeLessThan(0.95);
      expect(s.y).toBeLessThan(0.72);
      expect(s.y).toBeGreaterThan(-0.9);
    }
    const shot = A.showShot(e, PORTRAIT, new THREE.Vector3(), head);
    expect(shot.at.y).toBeGreaterThan(e.position.y + A.SHOW_SHOT.y);
    expect(shot.pitch).toBeLessThan(0.2);
  });

  it('les autres espèces gardent leur plan (showShot n\'est que pour le cheval) ; l\'étoile part au-dessus de la tête du cheval', () => {
    expect(A.cheerHeight({ data: { species: 'horse' }, scale: 1 })).toBeGreaterThan(2.4);
    expect(A.cheerHeight({ data: { species: 'horse' }, scale: 0.5 })).toBeGreaterThan(1.2); // (oreilles d'un Falabella : 1 m)
    expect(A.cheerHeight({ data: { species: 'dog' }, scale: 1 })).toBe(1.8);
  });
});

describe('🎪 tours du cheval réaliste', () => {
  const realHorse = () => {
    const root = new THREE.Group();
    const neck = new THREE.Object3D();
    const head = new THREE.Object3D();
    root.add(neck);
    neck.add(head);
    const sg = new THREE.Group();
    return {
      scaleGroup: sg, speed: 0, scale: 1, data: { species: 'horse', look: { neckAngle: 0.5 } },
      model: { real: true, neck, head, legs: [], anim: { mixer: { timeScale: 1 } } },
    };
  };

  it('« reculer » : il glisse en arrière avec le pas joué à l\'envers, puis revient au pas à l\'endroit', () => {
    const e = realHorse();
    A.animateTrick(e, 'back', 0.25, 1 / 60);
    expect(e.scaleGroup.position.z).toBeLessThan(-0.5);
    expect(e.model.anim.mixer.timeScale).toBe(-1);
    expect(e.speed).toBeGreaterThan(0.4);
    A.animateTrick(e, 'back', 0.75, 1 / 60);
    expect(e.model.anim.mixer.timeScale).toBe(1);
    // (un modèle sans clips : comme avant)
    const old = { ...realHorse(), model: { legs: [] } };
    A.animateTrick(old, 'back', 0.25, 1 / 60);
    expect(old.speed).toBe(1);
  });

  it('« sourire » : encolure un peu relevée, tête tendue, petit hochement, jamais de roulis ; oreilles en avant', () => {
    const e = realHorse();
    let maxNod = 0;
    let minNod = 0;
    for (let i = 0; i <= 40; i++) {
      const k = i / 40;
      e.model.neck.rotation.set(0, 0, 0);
      e.model.head.rotation.set(0, 0, 0);
      A.animateTrick(e, 'smile', k, 1 / 60);
      expect(Math.abs(e.model.head.rotation.z)).toBeLessThan(1e-9);
      expect(Math.abs(e.model.head.rotation.y)).toBeLessThan(1e-9);
      expect(e.model.neck.rotation.x).toBeLessThanOrEqual(0);
      expect(e.model.neck.rotation.x).toBeGreaterThan(-0.3);
      maxNod = Math.max(maxNod, e.model.head.rotation.x);
      minNod = Math.min(minNod, e.model.head.rotation.x);
    }
    expect(minNod).toBeGreaterThan(-0.25);
    expect(maxNod - minNod).toBeGreaterThan(0.05); // (il hoche la tête)
    expect(e.earsPose).toBe('forward');
  });
});

describe('😄 « sourire » sans dérive', () => {
  it('le geste s\'ajoute à la pose du clip ; si le clip est en pause, il ne s\'additionne pas d\'une image à l\'autre', () => {
    const b = new THREE.Object3D();
    const e = {};
    // clip actif : il remet la pose à chaque image, le geste s'y ajoute une fois
    for (let i = 0; i < 5; i++) {
      b.rotation.set(0.1, 0, 0);
      A.smileTurn(e, 'neck', b, -0.2);
    }
    expect(b.rotation.x).toBeCloseTo(-0.1, 5);
    // clip en pause : la pose n'est plus reprise, la tête ne tourne pas plus
    for (let i = 0; i < 30; i++) A.smileTurn(e, 'neck', b, -0.2);
    expect(b.rotation.x).toBeCloseTo(-0.1, 5);
  });
});

describe('🎪 tours du mouton, de la chèvre et de la vache (src/sim/farmTricks.js)', () => {
  const farmAnimal = (species, flag) => {
    const e = {
      scaleGroup: new THREE.Group(), speed: 0, scale: 1, time: 0, data: { species },
      model: { [flag]: true, legs: [], anim: {} },
    };
    e.spoke = 0;
    e.speak = () => { e.spoke++; };
    return e;
  };
  const play = (e, trick, frames = 156, each = () => {}) => {
    for (let f = 0; f <= frames; f++) {
      A.animateTrick(e, trick, f / frames, 1 / 60);
      each(f / frames);
    }
  };

  it('« parler » : il bêle ou meugle une fois par tour, debout (ni saut ni modèle basculé)', () => {
    for (const [sp, flag] of [['sheep', 'realSheep'], ['goat', 'realGoat'], ['cow', 'realCow']]) {
      const e = farmAnimal(sp, flag);
      play(e, 'talk', 156, () => {
        expect(e.scaleGroup.position.y).toBe(0);
        expect(e.scaleGroup.rotation.x).toBe(0);
      });
      expect(e.spoke, sp).toBe(1);
      play(e, 'talk');
      expect(e.spoke, sp).toBe(2);
    }
  });

  it('« couché ! » : couché par son clip tout le tour (jamais un saut, jamais le modèle basculé)', () => {
    for (const [sp, flag] of [['sheep', 'realSheep'], ['goat', 'realGoat'], ['cow', 'realCow']]) {
      const e = farmAnimal(sp, flag);
      play(e, 'down', 156, () => {
        expect(e.model.anim.downFor, sp).toBeGreaterThan(0);
        expect(e.scaleGroup.position.y).toBe(0);
        expect(e.scaleGroup.rotation.x).toBe(0);
        expect(e.model.anim.trick ?? null).toBeNull();
      });
      expect(e.spoke).toBe(0);
    }
  });

  it('chèvre : un seul coup de tête par tour ; saut par son clip ; révérence tête baissée', () => {
    const e = farmAnimal('goat', 'realGoat');
    let butts = 0;
    play(e, 'butt', 156, () => {
      if (e.model.anim.buttFor > 0) butts++;
      e.model.anim.buttFor = 0;
    });
    expect(butts).toBe(1);
    let top = 0;
    play(e, 'jump', 156, () => { top = Math.max(top, e.scaleGroup.position.y); });
    expect(top).toBeGreaterThan(0.3);
    expect(e.model.anim.trick.clip).toBe('jump');
    A.animateTrick(e, 'bow', 0.5, 1 / 60);
    expect(e.model.anim.trick.clip).toBe('eat');
    expect(e.scaleGroup.rotation.x).toBe(0);
  });

  it('« viens ! » : le mouton court (sabots libres) ; la vache reste à sa place (elle sortait de l\'image) ; révérence', () => {
    const s = farmAnimal('sheep', 'realSheep');
    A.animateTrick(s, 'come', 0.3, 1 / 60);
    expect(s.speed).toBe(4);
    expect(s.model.anim.noLockFor).toBeGreaterThan(0);
    expect(s.scaleGroup.position.z).toBeGreaterThan(1);
    const e = farmAnimal('cow', 'realCow');
    A.animateTrick(e, 'come', 0.3, 1 / 60);
    expect(e.model.anim.noLockFor).toBeGreaterThan(0);
    expect(e.scaleGroup.position.z).toBe(0);
    A.animateTrick(e, 'bow', 0.5, 1 / 60);
    expect(e.model.anim.trick.clip).toBe('eat');
  });
});

describe('🎪 le salut après le tour (showSalute)', () => {
  const real = (flag) => ({ scaleGroup: new THREE.Group(), lie: 0, model: { [flag]: true, legs: [], anim: {} } });

  it('mouton, chèvre et vache réalistes : tête baissée par leur clip, jamais le modèle entier basculé', () => {
    for (const flag of ['realSheep', 'realGoat', 'realCow']) {
      const e = real(flag);
      expect(A.showSalute(e, 0.4)).toBe(false);
      expect(e.model.anim.trick?.clip, flag).toBe('eat');
      expect(e.scaleGroup.rotation.x, flag).toBe(0);
      expect(A.showSalute(e, 0.9)).toBe(true);
    }
  });

  it('couché au tour « couché ! » : pas de salut tant qu\'il se relève (5 s au plus), puis il repart', () => {
    const e = real('realSheep');
    e.lie = 1;
    for (const t of [0.4, 1, 3, 4.9]) {
      expect(A.showSalute(e, t)).toBe(false);
      expect(e.model.anim.trick ?? null).toBeNull();
      expect(e.scaleGroup.rotation.x).toBe(0);
    }
    expect(A.showSalute(e, 5.1)).toBe(true); // (toujours couché : il ne bloque pas le spectacle)
    e.lie = 0;
    expect(A.showSalute(e, 2)).toBe(true); // (relevé : il repart, sans tête baissée en retard)
  });

  it('un modèle procédural salue en basculant un peu, puis se redresse', () => {
    const e = { scaleGroup: new THREE.Group(), lie: 0, model: { legs: [] } };
    A.showSalute(e, 0.4);
    expect(e.scaleGroup.rotation.x).toBeGreaterThan(0.2);
    expect(A.showSalute(e, 0.9)).toBe(true);
    expect(e.scaleGroup.rotation.x).toBe(0);
  });
});

describe('🎪 mouton, chèvre, vache procéduraux (vrai modèle pas encore chargé)', () => {
  const proc = (species) => {
    const e = { scaleGroup: new THREE.Group(), speed: 0, scale: 1, data: { species }, model: { legs: [] }, spoke: 0 };
    e.speak = () => { e.spoke++; };
    return e;
  };

  it('« parler » : il reste debout (pas le petit saut par défaut) et se fait entendre une fois', () => {
    for (const sp of ['sheep', 'goat', 'cow']) {
      const e = proc(sp);
      for (let f = 0; f <= 100; f++) {
        A.animateTrick(e, 'talk', f / 100, 1 / 60);
        expect(e.scaleGroup.position.y, sp).toBe(0);
      }
      expect(e.spoke, sp).toBe(1);
    }
  });

  it('« coup de tête » : un petit élan tête en avant, pas un saut', () => {
    const e = proc('goat');
    let lean = 0;
    for (let f = 0; f <= 100; f++) {
      A.animateTrick(e, 'butt', f / 100, 1 / 60);
      expect(e.scaleGroup.position.y).toBe(0);
      lean = Math.max(lean, e.scaleGroup.rotation.x);
    }
    expect(lean).toBeGreaterThan(0.2);
    expect(e.scaleGroup.rotation.x).toBeCloseTo(0, 5);
  });
});
