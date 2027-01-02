// Poules et coqs réalistes : « Bird_Chicken_Brown_01 », « Bird_Chicken_White_01 » et « Bird_Rooster_Brown_01 » de la
// Microsoft Rocketbox Avatar Library (MIT), exportés en GLB par tools/oiseaux/ (public/models/hen.glb, hen_white.glb,
// rooster.glb) avec des clips calculés pour le jeu. Ils marchent (en hochant la tête), picorent, regardent autour
// d'eux, mangent ; le coq chante.
//
// createHen() fabrique une poule (ou un coq) qui vit toute seule dans une zone : elle choisit où aller, s'y tourne
// (en arc, sans glisser : le pas suit sa vitesse), picore un moment, lève la tête, repart. C'est la même pour les
// objets du jour des scènes de soin (care/extras.js : la poule qui passe, les poules au loin) et pour le futur
// poulailler : la zone est un segment le long de x (userData.range, comme la poule dessinée d'avant) ou un rectangle
// (area), et henApi() permet de l'envoyer quelque part (vers la mangeoire, le nid) ou de la faire picorer.
//
// Repère : comme les objets du jour, regard vers +x, origine au sol sous ses pattes. Si le GLB n'est pas encore là
// (ou dans les tests), createHen() rend null : l'appelant garde la poule dessinée par le code.

import * as THREE from 'three';
import { getModel, instantiate, instantiateGltf } from '../assets.js';
import { isHigh } from '../gfx.js';

export const HEN_KEY = 'hen_real';
export const HEN_WHITE_KEY = 'hen_white_real';
export const ROOSTER_KEY = 'rooster_real';
export const SPARROW_KEY = 'sparrow_real';
export const ROBIN_KEY = 'robin_real';
/** Tous les oiseaux GLB (Game.js les charge après le cheval, sans jamais les attendre). */
export const BIRD_MODEL_KEYS = [HEN_KEY, HEN_WHITE_KEY, ROOSTER_KEY, SPARROW_KEY, ROBIN_KEY];

/** Vitesse au pas (m/s, taille du GLB) pour laquelle le clip « walk » ne fait pas glisser les pattes (make_hen.py). */
const WALK_SPEED = { hen: 0.234, rooster: 0.271 };
/** Rotation la plus rapide autour de la verticale (rad/s). */
const TURN_RATE = 3.2;
/** Fondu entre deux clips (s). */
const FADE = 0.22;
/** Arrivée : assez près de son but (m). */
const NEAR = 0.025;
/** Les becquées d'une séance (picore, picore, picore…). */
const PECKS = ['peck1', 'peck2', 'peck3'];

/**
 * Plumes des races sans GLB à elles (HEN_KINDS, src/sim/hens.js) : la poule blanche, teinte. La teinte multiplie
 * seulement ce qui est peu coloré (les plumes, la queue) : la crête rouge, le bec et les pattes jaunes restent.
 */
export const HEN_TINT = {
  noire: [0.08, 0.08, 0.1], // (noire à reflet bleuté : elle pond des œufs chocolat)
  bleue: [0.34, 0.42, 0.56], // (gris-bleu ardoise : des œufs bleu-vert)
  doree: [1, 0.7, 0.34], // (fauve doré : des œufs crème)
};

/** Le GLB d'une poule (rousse, blanche, ou une race teinte de la blanche), ou d'un coq. */
const keyOf = (rooster, coat) => {
  if (rooster) return ROOSTER_KEY;
  return coat === 'blanche' || HEN_TINT[coat] ? HEN_WHITE_KEY : HEN_KEY;
};

/** Vrai si le GLB de cette poule (ou de ce coq) est chargé. */
export const hasRealHen = (rooster = false, coat = 'rousse') => !!getModel(keyOf(rooster, coat));

/** Les clips du GLB, par nom, prêts à jouer sur ce mixeur. */
function actionsOf(mixer, clips) {
  const out = {};
  for (const clip of clips) {
    const a = mixer.clipAction(clip);
    if (clip.name !== 'walk' && clip.name !== 'idle') {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    out[clip.name] = a;
  }
  return out;
}

/**
 * Éclat des plumes : les textures de Rocketbox sont peintes pour une lumière plus forte que celle du jeu. La poule
 * blanche et le coq sont repeints dans leur fichier (tools/oiseaux/robes.mjs : blanc vrai, queue noire, crête vive).
 */
const BRIGHT = { rousse: 1.12, blanche: 0.87, coq: 1.1 };
/** Au-delà de cette saturation (0 à 1), un pixel n'est plus une plume : la teinte s'efface (crête, bec, pattes). */
const TINT_SAT = [0.2, 0.42];
/** Blanc des plumes, un peu crème : en plein soleil, un blanc pur perdait ses plumes et faisait papier découpé. */
const WHITE_PLUMES = new THREE.Color(1, 0.965, 0.9);

/**
 * Teint les plumes d'une matière (HEN_TINT) : dans le nuanceur, après la texture, les pixels peu colorés sont
 * multipliés par la teinte. Un seul programme pour toutes les teintes (c'est une uniforme).
 */
function tintFeathers(m, tint) {
  const uTint = { value: new THREE.Color(...tint) };
  m.userData.featherTint = uTint;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFeatherTint = uTint;
    shader.fragmentShader = `uniform vec3 uFeatherTint;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
  {
    float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    float sat = (hi - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(hi, 1e-3);
    float plume = 1.0 - smoothstep(${TINT_SAT[0].toFixed(2)}, ${TINT_SAT[1].toFixed(2)}, sat);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uFeatherTint, plume);
  }`);
  };
  m.customProgramCacheKey = () => 'henFeatherTint';
}

/** Matières de cette copie : éclat de la robe, teinte des plumes, sans carte de normales en qualité basse (téléphone). */
function dress(scene, { keep, bright, isWhite, tint = null }) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    m.color.multiplyScalar(bright);
    if (isWhite) m.color.multiply(WHITE_PLUMES);
    if (tint) tintFeathers(m, tint);
    if (!isHigh()) m.normalMap = null;
    m.needsUpdate = true;
    keep?.(m);
  });
}

/**
 * Boîte et sphère fixes de chaque maillage animé : celles de la pose de repos, un peu élargies pour les gestes. Sinon
 * three.js les calcule à la première demande, d'après les os du moment : avant la première image, ils ne sont pas
 * encore à leur place (la boîte tenait dans 2 cm), et les objets du jour s'en servent pour se placer.
 */
export function fixBounds(scene, pad = 0.15) {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    o.computeBoundingBox();
    const b = o.boundingBox;
    const floor = b.min.y;
    b.expandByVector(b.getSize(new THREE.Vector3()).multiplyScalar(pad));
    b.min.y = floor; // (jamais sous ses pieds)
    o.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  });
}

/** Un point au hasard de la zone (repère du groupe). */
function pickTarget(zone, rand, from) {
  for (let i = 0; i < 6; i++) {
    const x = zone.x0 + rand() * (zone.x1 - zone.x0);
    const z = zone.z0 + rand() * (zone.z1 - zone.z0);
    if (Math.hypot(x - from.x, z - from.z) > (zone.x1 - zone.x0) * 0.3) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(zone.x0 + rand() * (zone.x1 - zone.x0), 0, zone.z0 + rand() * (zone.z1 - zone.z0));
}

/** La zone où elle vit : area, sinon un segment le long de x (± userData.range, 0,3 m par défaut). */
function zoneOf(g, area) {
  if (area) return area;
  const r = g.userData.range ?? 0.3;
  return { x0: -r, x1: r, z0: -0.02, z1: 0.02 };
}

/** L'angle (autour de y) le plus court de a vers b. */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Une poule (ou un coq) réaliste qui vit toute seule, ou null si le GLB manque.
 * opts : rooster (un coq), coat (la race d'une poule : 'rousse', 'blanche', ou une de HEN_TINT), area ({ x0, x1, z0,
 * z1 } : sa zone ; sinon ± userData.range le long de x), rand (tirages, Math.random par défaut), keep (ramasse les matières à libérer),
 * calm (0 à 1 : la part du temps où elle picore ou regarde plutôt que de marcher), gltf (un GLB déjà chargé à la
 * place de celui d'assets.js : tests).
 */
export function createHen({ rooster = false, coat = 'rousse', area = null, rand = Math.random, keep = null, calm = 0.55, gltf = null } = {}) {
  const inst = gltf ? instantiateGltf(gltf) : instantiate(keyOf(rooster, coat));
  if (!inst) return null;
  const kind = rooster ? 'rooster' : 'hen';
  const tint = rooster ? null : HEN_TINT[coat] ?? null;
  const bright = rooster ? BRIGHT.coq : BRIGHT[tint ? 'blanche' : coat] ?? BRIGHT.rousse;
  dress(inst.scene, { keep, bright, isWhite: !rooster && (coat === 'blanche' || !!tint), tint });
  fixBounds(inst.scene);
  const g = new THREE.Group();
  g.name = rooster ? 'coq' : 'poule';
  const body = new THREE.Group();
  g.add(body);
  // (le GLB regarde vers +z : tourné d'un quart de tour, il regarde vers +x comme les objets du jour)
  inst.scene.rotation.y = Math.PI / 2;
  body.add(inst.scene);
  const mixer = new THREE.AnimationMixer(inst.scene);
  const acts = actionsOf(mixer, inst.animations);
  const brain = makeBrain({ g, body, acts, kind, area, rand, calm });
  g.userData.step = (dt) => {
    brain.think(dt);
    mixer.update(dt);
  };
  g.userData.hen = brain.api;
  g.userData.real = true;
  // (libère ses gestes : à appeler quand la poule quitte la scène pour de bon)
  g.userData.dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(inst.scene);
  };
  return g;
}

/** La poule de ce groupe (createHen) : goTo(x, z), peck(), play(clip), state. Null pour une poule dessinée. */
export const henApi = (g) => g?.userData?.hen ?? null;

/** Ce qu'elle fait, et quand elle passe à autre chose. */
function makeBrain({ g, body, acts, kind, area, rand, calm }) {
  let cur = null;
  let state = 'idle';
  let left = 0.5 + rand() * 1.5;
  let pecks = 0;
  let target = null;
  let order = null;
  // (sur son segment, elle regarde le long de lui ; dans un rectangle, n'importe où)
  body.rotation.y = area ? rand() * Math.PI * 2 : Math.PI * Math.floor(rand() * 2);
  play('idle');

  function play(name, speed = 1) {
    const a = acts[name] ?? acts.idle;
    if (!a) return 0;
    a.timeScale = speed;
    if (a !== cur) {
      a.reset().setEffectiveWeight(1).fadeIn(cur ? FADE : 0).play();
      cur?.fadeOut(FADE);
      cur = a;
    } else if (a.loop === THREE.LoopOnce) a.reset().play();
    return a.getClip().duration / speed;
  }

  function next() {
    if (order) {
      target = order;
      order = null;
      state = 'walk';
      return;
    }
    const r = rand();
    if (state !== 'walk' && r > calm) {
      target = pickTarget(zoneOf(g, area), rand, body.position);
      state = 'walk';
      return;
    }
    if (kind === 'rooster' && rand() < 0.22) {
      state = 'crow';
      left = play('crow');
      return;
    }
    if (rand() < 0.65) {
      state = 'peck_begin';
      pecks = 2 + Math.floor(rand() * 4);
      left = play('peck_begin');
      return;
    }
    state = rand() < 0.5 ? 'look' : 'idle';
    left = state === 'look' ? Math.min(play('look'), 3 + rand() * 3) : (play('idle'), 1 + rand() * 2.5);
  }

  function walk(dt) {
    const dx = target.x - body.position.x;
    const dz = target.z - body.position.z;
    const d = Math.hypot(dx, dz);
    if (d < NEAR) {
      state = 'stop';
      left = 0;
      return;
    }
    const want = Math.atan2(-dz, dx);
    const err = wrap(want - body.rotation.y);
    body.rotation.y += Math.sign(err) * Math.min(Math.abs(err), TURN_RATE * dt);
    // (elle se tourne d'abord, puis avance : plus vite quand elle regarde son but, jamais plus loin que lui)
    const v = WALK_SPEED[kind] * Math.max(0.25, Math.cos(err));
    const s = Math.min(d, v * dt);
    body.position.x += Math.cos(body.rotation.y) * s;
    body.position.z -= Math.sin(body.rotation.y) * s;
    // (en tournant, elle ne sort jamais de sa zone : le bord la retient)
    const z = zoneOf(g, area);
    body.position.x = THREE.MathUtils.clamp(body.position.x, z.x0, z.x1);
    body.position.z = THREE.MathUtils.clamp(body.position.z, z.z0, z.z1);
    play('walk', v / WALK_SPEED[kind]);
  }

  function think(dt) {
    if (state === 'walk') {
      walk(dt);
      return;
    }
    left -= dt;
    if (left > 0) return;
    if (state === 'peck_begin' || state === 'peck') {
      if (pecks-- > 0) {
        state = 'peck';
        left = play(PECKS[Math.floor(rand() * PECKS.length)]);
        return;
      }
      state = 'peck_end';
      left = play('peck_end');
      return;
    }
    if (state === 'peck_end' || state === 'stop' || state === 'crow' || state === 'look') play('idle');
    next();
  }

  const api = {
    get state() {
      return state;
    },
    /** L'envoyer en (x, z) (repère de son groupe), dès qu'elle a fini ce qu'elle fait. */
    goTo(x, z) {
      order = new THREE.Vector3(x, 0, z);
    },
    /** Qu'elle picore tout de suite (n becquées). */
    peck(n = 3) {
      state = 'peck_begin';
      pecks = n;
      left = play('peck_begin');
    },
    play,
  };
  return { think, api };
}
