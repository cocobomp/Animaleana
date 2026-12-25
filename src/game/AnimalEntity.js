// Un animal dans le monde 3D : déplacements, comportement et animations.

import * as THREE from 'three';
import { SPECIES } from '../sim/species.js';
import { growthScale, mood, lifeStage, stageLook, happiness, isHurt } from '../sim/animal.js';
import { earsOf } from '../sim/horseEars.js'; // 👂 ce que disent ses oreilles
import { wishOf, wishDone, WISH } from '../sim/horseWish.js'; // 🧼 ce qu'il te demande
import { bubbleTexture, bubbleScale } from './wishBubble.js';
import { buildAnimalModel, disposeModel } from './models/animalModel.js';
import { buildGltfAnimal } from './models/gltfAnimal.js';
import { emojiTexture } from './textures.js';
import { enclosure, inside, navTarget } from './nav.js';
import { buildGear, removeGear } from './gearModels.js';
import { applyCoatState } from './careLook.js'; // 🪞 même robe qu'au soin
import { joinHerd } from './coatHerd.js';
import { drawCoatLate } from './coatOrder.js';
import { coatStateOf } from '../sim/careLook.js';
import { buildAccessories, removeAccessories } from './models/salon.js'; // accessoires de toilettage
import { engraveWorn } from './models/nameMedal.js'; // 🏅 la médaille du collier
import { canLeash, heelSkill, LEASH_LEN, feltWeather } from '../sim/gear.js';
import { audio } from './audio.js'; // voix des animaux
import { GRAZE_PACE, grazeHere, grazeOn, isGrazeStepping } from './herdRhythm.js'; // 🌿 brouter en avançant pas à pas
import { avoidAhead, bodyGap, feederSpot } from '../sim/herdSpace.js'; // chacun sa place dans le troupeau
import { PAW_WADE } from '../sim/shore.js';
import { angleTo, steerStep, TURNING } from '../sim/turning.js';
import { t } from '../i18n.js'; // (le cheval qui a faim t'appelle)
import { legRig, gaitStride, gaitFrame, makeGaitFrame } from '../sim/horseGait.js'; // allures du cheval réaliste
import { animateCat } from './catAnim.js'; // chats : assis, toilette, en boule, queue levée
import { animateRealHorse, realLegPose } from './models/horseReal.js'; // cheval réaliste (GLB) : allures du mixeur ; couché
import { animateRealDog } from './models/dogReal.js'; // chien réaliste (GLB) : allures, postures, actions
import { animateRealCat } from './models/catReal.js'; // chat réaliste (GLB) : allures, postures, gestes
import { animateRealRabbit } from './models/rabbitReal.js'; // lapin réaliste (GLB) : allures, postures, gestes
import { animateRealSheep } from './models/sheepReal.js'; // mouton réaliste (GLB) : allures, couché, brouter, toison
import { readableGear } from '../sim/saddleLeather.js';
import { sheepLookOf, sheepStage } from '../sim/sheepLook.js';
import { animateRealGoat } from './models/goatReal.js'; // chèvre réaliste (GLB) : allures, dressée, traite, chevreau
import { goatLookOf, goatStage } from '../sim/goatLook.js';
import { leadStep } from './leadStep.js'; // 🐴 cheval mené au licol
import { nestStep } from './nest.js'; // 🍼 la maman couchée dans son nid
import { heavyPace } from '../sim/babies.js';
import { blinkEyes } from './models/eyeBlink.js'; // les paupières battent
import { OWN_DEPTH, THROUGH_ALL } from './tagSprite.js'; // sa bulle et son nom
import { standOnSlope } from './models/slopeStand.js'; // les pieds sur la pente
import { animateRealCow, calfNurseSpot, calfMotherBox } from './models/cowReal.js'; // vache réaliste (GLB) : allures, couchée, traite, veau, taureau
import { cowLookOf, cowStage, cowModelKind } from '../sim/cowLook.js';
import { walkHeight } from './interiorFloor.js'; // (au plancher, dans un bâtiment)

// Où chaque espèce aime traîner (les chevaux au paddock, le troupeau à la bergerie…).
// Un cercle { x, z, r } ; les enclos ont aussi leur rectangle intérieur hw × hd (toute la place, même agrandi).
export const HOME = { // (place et taille appliquées par coreLayout.js : enclos déplacés ou agrandis)
  horse: { x: -16, z: 20, r: 9, hw: 9, hd: 11 },
  dog: { x: -8, z: -5, r: 3.5 }, // près de la niche
  cat: { x: -1, z: -8.4, r: 2.6 }, // devant le perron de la maison (pas sur la marche : ils s'y enfonçaient)
  rabbit: { x: 9, z: 4.7, r: 1.6, hw: 2.2, hd: 1.5 }, // dans l'enclos du clapier
};
export const PEN = { x: 14, z: 35, r: 6, hw: 10.5, hd: 6.5, gate: { x: 14, z: 47 } };
export const FIELD = { x: 0, z: 60, r: 12 };

/** Le cheval rentré est-il arrivé dans son box (à 1,2 m du centre au plus) ? stall : Interiors.stallOf, ou null. */
export const inStall = (stall, p) => !!stall && Math.hypot(p.x - stall.x, p.z - stall.z) <= 1.2;

/** Vrai si (x, z) est dans l'enclos de la bergerie. */
export const inPen = (x, z, margin = 0) => inside(enclosure('pen'), x, z, margin);

// Les petits animaux passent sous les barrières.
const SMALL = (e) => e.data.species === 'cat' || e.data.species === 'rabbit' || (e.data.species === 'dog' && e.scale < 0.65);

/** Le veau e est-il avec sa mère o (état « mother », vaches réalistes) ? */
const calfOf = (e, o) => e.state === 'mother' && e.partner === o && !!e.model?.realCow && !!o.model?.realCow;

/**
 * Veau d'une vache réaliste qui rejoint sa mère pour téter : sa cible (out) et sa vitesse. Il va à sa place de tétée
 * (calfNurseSpot : à côté de la mamelle, tourné vers la croupe) en longeant le flanc de son côté — s'il est devant, derrière
 * ou de l'autre côté, il gagne d'abord le côté, sans traverser sa mère — et s'y arrête : la tétée prend alors la main
 * (animateRealCow). Le côté est celui où il arrive, sauf si un jumeau tète déjà de ce côté.
 */
function calfApproach(e, mother, out) {
  const p = e.root.position;
  const m = mother.position;
  const h = mother.heading ?? 0;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const rx = p.x - m.x;
  const rz = p.z - m.z;
  const lz = rx * fx + rz * fz;
  const lx = rx * fz - rz * fx;
  const box = calfMotherBox(mother);
  const ks = e.scale * (e.model?.size ?? 1);
  const nursing = e.nursing === mother;
  if (!nursing) {
    const s = lx >= 0 ? 1 : -1;
    const other = mother.nurseBy?.[s];
    if (!other || other === e || other.nursing !== mother) e.nurseSide = s;
  }
  const side = e.nurseSide ?? 1;
  const lane = box.halfW + 0.22 * ks + 0.12;
  const own = lx * side;
  calfNurseSpot(e, mother, out);
  let lead = false;
  if (!nursing && own < lane * 0.75) {
    lead = true;
    let tz = Math.min(box.front, Math.max(box.rear, lz));
    let tx = side * lane;
    // (de l'autre côté de sa mère : il passe d'abord devant ou derrière elle)
    if (own < -box.halfW * 0.5 && lz < box.front + 0.2 && lz > box.rear - 0.2) {
      tz = lz >= 0 ? box.front + 0.5 : box.rear - 0.5;
      tx = lx;
    }
    out.set(m.x + fx * tz + fz * tx, 0, m.z + fz * tz - fx * tx);
  }
  const dn = Math.hypot(out.x - p.x, out.z - p.z);
  // (arrivé : il s'arrête — tétée en cours, la place corrigée par la bouche peut s'écarter un peu de la place calculée)
  if (!lead && dn < (nursing ? 1.0 : 0.4) * Math.max(0.6, ks + 0.3)) return 0;
  const near = !lead && dn < 1.6;
  return Math.min(near ? e.sp.walkSpeed * 0.7 : e.sp.runSpeed, (mother.speed ?? 0) + 0.4 + dn * 0.6);
}

const MOOD_EMOJI = { sick: '🤒', sad: '😢' };
// (la nuit, tout le troupeau dort : des « Zzz » discrets, pas une guirlande bleu vif)
const ASLEEP = { size: 0.66, opacity: 0.7 };
const HERD = ['horse', 'sheep', 'goat', 'cow'];
const HEEL = { left: 0.75, fwd: 0.35, calm: 0 }; // la place « au pied » (m, à gauche et devant)
const HORSE_BODY = { half: 0.72, r: 0.42, room: 1.5 }; // (m, cheval de taille 1 : demi-axe, demi-largeur, place pour passer)
const _gap = {};
const _around = {};
const smoothstep = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * Le cheval se roule (au pré, au paddock) : il se couche, se roule deux fois sur le flanc en gigotant, se relève et
 * s'ébroue. Durées (s) : couché à DOWN, roulades jusqu'à UP, debout à STAND, fin de l'ébrouement à END.
 */
export const ROLL = { down: 1.3, up: 5.3, stand: 6.6, end: 7.6, tilt: 1.3 };
/** Inclinaison sur le flanc à l'instant t (0 → 1 → 0 → 1 → 0 entre DOWN et UP : deux roulades). */
export function rollTilt(t) {
  if (t <= ROLL.down || t >= ROLL.up) return 0;
  return 0.5 - 0.5 * Math.cos(((t - ROLL.down) / ((ROLL.up - ROLL.down) / 2)) * Math.PI * 2);
}
/** Couché (membres repliés) à l'instant t : 0 debout, 1 couché. */
export const rollLie = (t) => smoothstep(0, ROLL.down, t) * (1 - smoothstep(ROLL.up, ROLL.stand, t));

// Décalages de phase des pattes du cheval [AVG, AVD, ARG, ARD] :
// pas latéral à quatre temps, trot en diagonale, galop à trois temps.
const P = Math.PI;
const OFF_WALK = [-P / 2, P / 2, 0, P];
const OFF_TROT = [0, P, P, 0];
const OFF_GALLOP = [4.19, 2.09, 2.09, 0];

function nameTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 30px system-ui, sans-serif';
  const w = Math.min(250, ctx.measureText(text).width + 28);
  ctx.fillStyle = 'rgba(20,24,30,0.55)';
  ctx.beginPath();
  ctx.roundRect((256 - w) / 2, 10, w, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Le cheval réaliste (horse_real.glb) est encore attendu (Game : setRealHorsePending) : un cheval construit avec
 * l'ancien modèle sculpté (horseModel.js : yeux-boutons, oreilles en cornes) reste caché jusqu'à son arrivée
 * (Game.swapRealHorses). Si le chargement échoue (réseau coupé), on montre l'ancien modèle (showFallbackHorses).
 */
let realHorsePending = false;
export function setRealHorsePending(on) {
  realHorsePending = !!on;
}

export class AnimalEntity {
  /** pickedColors() : les couleurs d'équipement choisies par la joueuse (profil.tackColors). */
  constructor(data, world, scene, { pickedColors } = {}) {
    this.data = data;
    this.pickedColors = pickedColors;
    this.world = world;
    this.scene = scene;
    this.sp = SPECIES[data.species];
    this.heading = Math.random() * Math.PI * 2;
    this.speed = 0;
    this.targetSpeed = 0;
    this.phase = Math.random() * 10;
    this.time = Math.random() * 10;
    this.state = 'idle';
    this.timer = 1 + Math.random() * 3;
    this.target = new THREE.Vector3();
    this.lie = 0;
    this.ridden = false;
    this.stillUntil = 0;
    this.sleeping = false;
    this.particles = [];
    this.target2 = null;
    this.eatTimer = 0;
    this.partner = null;

    this.build();
    const home = this.home;
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * home.r;
    this.root.position.set(home.x + Math.cos(a) * r, 0, home.z + Math.sin(a) * r);
    this.snap();
    scene.add(this.root);
  }

  build() {
    if (this.root) {
      this.scene.remove(this.root);
      (this.oldModels ??= []).push(this.model); // (rendus une fois remplacés à l'écran : comeIn)
    }
    // Modèle GLB animé si l'espèce en a un (src/game/assets.js), sinon le modèle procédural. Le poulain, le chiot du
    // chien réaliste, le chaton et le jeune du chat réaliste, le lapereau et le jeune du lapin
    // réaliste ont leur gabarit (stageLook : grosse tête, pattes courtes…) ; l'agneau et le chevreau aussi, les béliers
    // leurs cornes, le bouc ses cornes et sa barbe (sheepLook.js, goatLook.js) ; le veau, la génisse et le taureau
    // (cowLook.js : le taureau a son propre modèle).
    const sp = this.data.species;
    const look = sp === 'sheep' ? sheepLookOf(this.data) : sp === 'goat' ? goatLookOf(this.data) : sp === 'cow' ? cowLookOf(this.data) : stageLook(this.data);
    this.model = buildGltfAnimal(this.data.species, look) ?? buildAnimalModel(this.data.species, look, this.data.breed);
    drawCoatLate(this.model.root);
    joinHerd(this.model.root);
    // (cheval en attente du modèle réaliste : l'ancien reste caché, voir setRealHorsePending)
    // (tout le cheval : modèle, selle et filet ; sa bulle et son nom aussi — updateStatus, Game.frame — et on ne peut
    // pas le monter — Game.ride : avant, son nom flottait au-dessus de rien, et la cavalière flottait en l'air)
    this.waitingReal = sp === 'horse' && !this.model.real && realHorsePending;
    if (this.waitingReal) this.model.root.visible = false;
    this.root = new THREE.Group();
    this.root.userData.entity = this;
    this.scaleGroup = new THREE.Group();
    this.scaleGroup.visible = !this.waitingReal;
    this.isWarming = false;
    this.scaleGroup.add(this.model.root);
    this.root.add(this.scaleGroup);
    this.applyScale();

    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture(this.data.name), ...THROUGH_ALL }));
    this.label.renderOrder = 10;
    this.root.add(this.label);
    this.status = new THREE.Sprite(new THREE.SpriteMaterial(OWN_DEPTH));
    this.status.visible = false;
    this.root.add(this.status);
    this.statusEmoji = null;
    this.gearGroup = null;
    this.applyGear();
    this.placeLabels();
  }

  /** L'équipement qu'il porte : le sien, ou celui prêté pour une épreuve (lentGear, jamais enregistré). */
  get worn() {
    return this.lentGear ?? this.data.gear ?? {};
  }

  /** Met à jour l'équipement visible (selle, couverture…). override : essayage à la sellerie. */
  applyGear(override = null) {
    if (this.gearGroup) removeGear(this.gearGroup);
    const gear = readableGear(override ?? this.worn, this.data.look.coat, this.pickedColors?.());
    this.gearGroup = buildGear(this.model, this.data.look, gear);
    engraveWorn(this.gearGroup, this.data.name); // 🏅 son nom sur la médaille du collier
    // Accessoires du salon de toilettage (nœud, bandana… : src/game/models/salon.js)
    removeAccessories(this.accessoryMeshes);
    this.accessoryMeshes = buildAccessories(this.model, this.data.look, this.data.accessories);
    // (chien réaliste : refaits quand la coupe change la collerette où le foulard est posé — dogReal.js setCut)
    if (this.model?.realDog) {
      this.model.onCutChange = () => {
        removeAccessories(this.accessoryMeshes);
        this.accessoryMeshes = buildAccessories(this.model, this.data.look, this.data.accessories);
      };
    }
  }

  /** Refait le modèle (même place, même parent dans la scène). */
  rebuildModel() {
    const parent = this.root.parent;
    const shown = this.standIn ?? this.scaleGroup;
    const pos = this.root.position.clone();
    parent?.remove(this.root);
    this.label.material.map?.dispose();
    this.label.material.dispose();
    this.status.material.dispose();
    const hidden = this.root.visible === false;
    this.build();
    this.root.position.copy(pos);
    this.root.rotation.y = this.heading;
    // Rangé pour la nuit dans la maison des animaux (ou caché pour une autre raison) : le nouveau modèle reste caché,
    // sinon le chat ou le lapin qui prend son modèle réaliste au rechargement apparaîtrait devant la porte.
    if (hidden || this.inside) this.root.visible = false;
    (parent ?? this.scene).add(this.root);
    this.comeIn(shown);
  }

  /** Pas encore montré : son modèle arrive, ou la carte graphique prépare ses matières. */
  get isComing() {
    return this.waitingReal || (this.isWarming && !this.standIn);
  }

  /**
   * Il se montre quand ses matières sont prêtes (objectWarmup.js) : l'image ne se fige pas à son arrivée. standIn : son
   * ancien modèle, qui le remplace en attendant.
   */
  comeIn(standIn = null) {
    const { scaleGroup } = this;
    this.standIn = null;
    const ready = this.root.visible ? this.world.warmModel?.(scaleGroup) : null;
    if (!ready) return void this.dropOldModels();
    this.isWarming = true;
    scaleGroup.visible = false;
    if (standIn) this.root.add(standIn);
    this.standIn = standIn;
    ready.then(() => {
      if (this.scaleGroup !== scaleGroup) return; // (refait entre-temps : le suivant s'en occupe)
      standIn?.removeFromParent();
      this.dropOldModels();
      this.standIn = null;
      this.isWarming = false;
      scaleGroup.visible = !this.waitingReal;
    });
  }

  /** Rend ses anciens modèles. (Rendu trop tôt, celui qu'on voit encore redemanderait ses programmes à la carte graphique.) */
  dropOldModels() {
    for (const model of this.oldModels ?? []) {
      model.dispose?.();
      disposeModel(model.root);
    }
    this.oldModels = null;
  }

  applyScale() {
    this.scale = this.data.look.scale * growthScale(this.data);
    this.scaleGroup.scale.setScalar(this.scale);
    this.stage = lifeStage(this.data);
    // Le poulain (ou le chiot du chien réaliste, le chaton du chat réaliste, l'agneau, le chevreau…) a grandi : il prend le gabarit de sa race.
    if (((this.model.horseV3 && this.model.foal !== (this.stage === 'baby')) || (this.model.realDog && this.model.puppy !== (this.stage === 'baby'))
      || (this.model.realCat && this.model.stage !== (this.stage === 'baby' || this.stage === 'young' ? this.stage : 'adult'))
      || (this.model.realRabbit && this.model.stage !== (this.stage === 'baby' || this.stage === 'young' ? this.stage : 'adult'))
      || (this.model.realSheep && this.model.stage !== sheepStage(this.stage)) || (this.model.realGoat && this.model.stage !== goatStage(this.stage))
      // (veau devenu génisse ou vache ; veau mâle devenu taureau : un autre GLB)
      || (this.model.realCow && (this.model.stage !== cowStage(this.stage) || this.model.kind !== cowModelKind(cowLookOf(this.data, this.stage))))) && this.label) {
      this.rebuildModel();
      return;
    }
    // Les poulains ont de longues pattes pour leur taille : on les étire et on relève le corps d'autant.
    // (Cheval réaliste : le poulain a son propre gabarit, et les membres sont posés par l'allure.)
    const boost = this.data.species === 'horse' && !this.model.horseV3 ? (this.stage === 'baby' ? 1.22 : this.stage === 'young' ? 1.08 : 1) : 1;
    for (const l of this.model.legs) l.pivot.scale.set(1, boost, 1);
    this.legLift = (boost - 1) * (this.model.legTop ?? 0);
  }

  placeLabels() {
    const top = (this.model.headHeight + this.data.look.headR * 2.5) * this.scale;
    const s = Math.max(0.6, Math.min(1.4, top * 0.9));
    this.label.position.y = top + 0.35 * s;
    this.label.scale.set(1.6 * s, 0.4 * s, 1);
    this.status.position.y = top + 0.8 * s;
    this.status.scale.setScalar(0.5 * s);
    this.statusY = top + 0.8 * s;
    this.statusS = 0.5 * s;
    this.statusKey = undefined; // (refait au prochain updateStatus, avec la bulle de ce qu'il te demande)
  }

  rename() {
    this.label.material.map.dispose();
    this.label.material.map = nameTexture(this.data.name);
    this.applyGear(); // (la médaille de son collier aussi)
  }

  /** Passe par la barrière pour entrer dans l'enclos ou en sortir. */
  navTarget(goal) {
    return navTarget(this.root.position, goal, this.small);
  }

  get small() {
    return SMALL(this);
  }

  /** Zone de vie : les animaux de ferme sont soit à la bergerie, soit au pré. */
  get home() {
    // Cheval rentré : sa zone de vie est son box (src/game/Interiors.js).
    const stall = this.data.stalled ? this.world.stallOf?.(this.data) : null;
    if (stall) return stall;
    // Maison choisie par le joueur (niche, paddock, ranch… voir src/game/Structures.js).
    const built = this.customHome;
    if (built) return built;
    if (this.sp.livestock) return this.data.zone === 'field' ? FIELD : PEN;
    return HOME[this.data.species];
  }

  /** Zone de vie de la construction attribuée à l'animal, ou null. */
  get customHome() {
    return (this.data.homeId && this.world.structureHomes?.get(this.data.homeId)) || null;
  }

  /** Ressort de la maison des animaux (devant la porte). */
  leaveHouse() {
    if (this.inside) {
      this.catPoseOverride = null;
      const den = this.world.petHouse;
      if (den) this.root.position.set(den.door.x + (Math.random() - 0.5) * 2, 0, den.door.z + 0.8 + Math.random());
      this.snap();
    }
    this.inside = false;
    this.root.visible = true;
    this.state = 'idle';
    this.timer = 1;
  }

  get position() {
    return this.root.position;
  }

  /** Rayon approximatif, pour savoir si le joueur est assez près. */
  get radius() {
    // (vache réaliste : sa longueur mesurée — 2,3 m du nez aux fesses, pas le bodyLen de 1,85 m du modèle procédural)
    const len = this.model?.realCow ? this.model.bodyLength : this.data.look.bodyLen;
    return (len * 0.5 + 0.4) * this.scale;
  }

  snap(dt = 0.016) {
    const p = this.root.position;
    // Hauteur de la barre du haut quand le chat est perché dessus.
    const want = this.perch?.phase === 'on' ? 0.97 : 0;
    this.perchY = (this.perchY ?? 0) + (want - (this.perchY ?? 0)) * Math.min(1, dt * 10);
    p.y = walkHeight(this, this.world, p, dt) + this.perchY + (this.nest?.up ?? 0); // (nest : couchée sur la paille, le coussin)
  }

  /**
   * Le cheval vivant : quand tu reviens après être resté loin (40 s à plus de 16 m), il hennit doucement, lève la
   * tête et te regarde ; s'il t'aime bien (lien), il vient vers toi, jusqu'au bord de son pré ou de son paddock. Et
   * il se roule (wantsRoll, startRoll) : on fait avancer la roulade ici.
   */
  horseLife(dt, ctx, dist) {
    const d = this.data;
    if (dist > 16) this.awayFor = (this.awayFor ?? 0) + dt;
    // (une roulade interrompue d'ailleurs — un client, un événement… l'emmène : on le remet droit)
    if (this.state !== 'roll' && this.rollPosed) {
      this.rollPosed = false;
      this.scaleGroup.position.set(0, 0, 0);
      this.scaleGroup.rotation.set(0, 0, 0);
    }
    this.greetT = Math.max(0, (this.greetT ?? 0) - dt);
    this.rollCool = (this.rollCool ?? 60 + Math.random() * 120) - dt;
    if (this.state === 'roll') {
      if (this.ridden || this.scripted || this.herdCtrl || d.following || this.posing) this.stopRoll();
      else {
        const t0 = this.rollT;
        this.rollT += dt;
        if (t0 < ROLL.down + 0.6 && this.rollT >= ROLL.down + 0.6) this.emit('💨', 2); // (la poussière vole)
        if (t0 < ROLL.stand && this.rollT >= ROLL.stand) audio.animal('horse', 'sad', d.id, { gain: 1 / (1 + dist / 7) }); // il s'ébroue
        if (this.rollT >= ROLL.end) {
          // (il s'est roulé dans l'herbe et la poussière : un peu moins propre, plein de terre au prochain pansage — src/ui/minigames/pansage.js —, et content)
          d.needs.grooming = Math.max(0, d.needs.grooming - 6);
          d.muddy = true;
          d.needs.affection = Math.min(100, d.needs.affection + 2);
          this.stopRoll();
        }
      }
      return;
    }
    // La nuit, chez lui, il se couche parfois pour dormir (une fois sur deux à peu près), et de temps en temps il
    // s'allonge un moment sur le flanc : le sommeil profond. Il se relève quand il se réveille (sleepPose).
    if ((this.sleeping || this.nest?.there) && !this.ridden && !this.scripted && !this.herdCtrl) {
      if (this.lieWant === undefined || this.nest) this.lieWant = !!this.nest || (d.needs.energy < 80 && Math.random() < 0.5);
    } else this.lieWant = undefined;
    this.lieK = Math.max(0, Math.min(1, (this.lieK ?? 0) + (this.lieWant ? dt / 1.6 : -dt / 1.3)));
    // Sous la pluie (ou la neige), au pré : il bouge peu et tourne la croupe au vent (le vent change chaque jour).
    const wet = ['rain', 'storm', 'snow'].includes(ctx.game?.weather) && !d.stalled;
    if (wet && this.state === 'idle' && !this.sleeping && !this.attending && !d.following && !this.ridden && !this.scripted) {
      const away = ((ctx.game?.day ?? 0) * 2.399) % (Math.PI * 2) + Math.PI;
      const diff = Math.atan2(Math.sin(away - this.heading), Math.cos(away - this.heading));
      this.heading += Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.6);
      // (il reste là, le dos rond — sauf s'il a faim ou soif, et pas plus de 45 s d'affilée : il va quand même au
      // râtelier ou à l'abreuvoir, decide ; avant, il ne bougeait plus du tout tant qu'il pleuvait)
      const needy = d.needs.hunger < 50 || d.needs.thirst < 50;
      this.rainHold = (this.rainHold ?? 0) + dt;
      if (!needy && this.rainHold < 45 && this.timer < 3) this.timer = 3 + Math.random() * 5;
      else if (this.rainHold > 60) this.rainHold = 0;
    }
    const free = !this.ridden && !this.scripted && !this.sleeping && !this.herdCtrl && !d.following && !this.posing
      && this.state !== 'goTo' && this.state !== 'eat' && ctx.game?.player?.mount !== this;
    if (dist < 12 && (this.awayFor ?? 0) > 40 && free) {
      this.awayFor = 0;
      this.greetT = 6;
      this.speak('happy', dist);
      const bond = d.bond ?? 0;
      // (il a faim : il t'appelle, c'est l'heure du foin)
      if (d.needs.hunger < 45) {
        this.emit('🌾', 1);
        ctx.game?.ui?.toast?.(t('greetHungry', { name: d.name, g: d.sex }), 5000);
      } else if (bond >= 40) this.emit('💕', 1);
      if (bond >= 25 && !d.stalled && dist > 3 && this.home) this.comeTo(ctx.playerPos, dist); // il vient vers toi
      else if (this.state === 'walk') {
        this.state = 'idle';
        this.timer = 6;
      }
    }
  }

  /** Couché pour dormir (lieK : 0 debout → 1 couché) ; à plat sur le flanc par moments, puis il se relève. */
  sleepPose() {
    const md = this.model;
    const sg = this.scaleGroup;
    const k = this.lieK ?? 0;
    if (k <= 0) {
      this.liePosed = false;
      sg.position.set(0, 0, 0);
      sg.rotation.set(0, 0, 0);
      return;
    }
    this.liePosed = true;
    const lie = k * k * (3 - 2 * k);
    const real = realLegPose(md, 'down', lie, sg);
    if (!real) {
      sg.position.y = -0.22 * lie;
      for (const l of md.legs ?? []) l.pivot.rotation.x = (l.front ? -1.3 : 1.3) * lie;
      return;
    }
    // Le sommeil profond : un moment à plat sur le flanc (lentement), puis de nouveau sur le sternum.
    const deep = k >= 1 ? Math.max(0, (Math.sin(this.time * 0.07 + (this.grazeSeed ?? 0)) - 0.55) / 0.45) : 0;
    const theta = ROLL.tilt * 0.95 * deep * deep * (3 - 2 * deep);
    const L = (md.legTop ?? 0.9) * sg.scale.y;
    const hc = 1.25 * L;
    if (theta > 0.001) {
      sg.position.x = hc * Math.sin(theta);
      sg.position.y = L * (0.65 - 0.25 * Math.sin(theta)) - hc * Math.cos(theta);
    } else sg.position.x = 0;
    sg.rotation.z = theta;
  }

  /**
   * Se rouler maintenant ? Chez lui (pré, paddock : pas au box), adulte, sans selle sur le dos (on dessangle
   * d'abord : après la balade, il attend qu'on la lui enlève), pas trop souvent.
   */
  wantsRoll() {
    const d = this.data;
    if (d.stalled || this.stage === 'baby' || d.gear?.saddle || (this.rollCool ?? 1) > 0 || this.sleeping || this.greetT > 0) return false;
    const h = this.home;
    const p = this.root.position;
    if (!h || (h.hw ? !inside(h, p.x, p.z, 1) : Math.hypot(p.x - h.x, p.z - h.z) > (h.r ?? 0) - 1)) return false;
    // Après le travail (il a galopé) : tout de suite ; en sueur : souvent ; sinon, de temps en temps.
    if (this.rollSoon) return true;
    return Math.random() < (d.needs.grooming < 55 ? 0.35 : 0.06);
  }

  startRoll() {
    this.state = 'roll';
    this.rollT = 0;
    this.rollSide = Math.random() < 0.5 ? -1 : 1;
    this.rollSoon = false;
    this.targetSpeed = 0;
    this.speed = 0;
    this.timer = ROLL.end + 1;
  }

  /** Fin (ou arrêt) de la roulade : le cheval est debout, la pose redevient celle de l'animation. */
  stopRoll() {
    if (this.state !== 'roll') return;
    const sg = this.scaleGroup;
    sg.position.set(0, 0, 0);
    sg.rotation.set(0, 0, 0);
    this.rollPosed = false;
    this.state = 'idle';
    this.timer = 2 + Math.random() * 3;
    this.rollCool = 300 + Math.random() * 300;
  }

  /**
   * La pose de la roulade, après l'animation : membres repliés (realLegPose 'down'), puis le cheval bascule sur le
   * flanc autour de son ventre (le corps ne rentre pas dans le sol), les membres gigotent, et il s'ébroue debout.
   */
  rollPose() {
    const md = this.model;
    const sg = this.scaleGroup;
    const t = this.rollT ?? 0;
    this.rollPosed = true;
    const lie = rollLie(t);
    const tilt = rollTilt(t);
    const theta = ROLL.tilt * tilt * (this.rollSide ?? 1);
    const real = realLegPose(md, 'down', lie, sg);
    if (!real) {
      sg.position.y = -0.22 * lie;
      for (const l of md.legs ?? []) l.pivot.rotation.x = (l.front ? -1.3 : 1.3) * lie;
    }
    if (tilt > 0.05) for (const l of md.legs ?? []) l.pivot.rotation.x += Math.sin(this.time * 6 + (l.front ? 0 : 1.7)) * 0.3 * tilt;
    if (theta && real) {
      // Pivot au milieu du ventre (1,25 × la hauteur du coude au-dessus du sol, debout) : couché sur le sternum, il est
      // à 0,65 × ; sur le flanc, plus bas (la demi-largeur du cheval).
      const L = (md.legTop ?? 0.9) * sg.scale.y;
      const hc = 1.25 * L;
      sg.position.x = hc * Math.sin(theta);
      sg.position.y = L * (0.65 - 0.25 * Math.abs(Math.sin(theta))) - hc * Math.cos(theta);
    } else sg.position.x = 0;
    // Debout, il s'ébroue (secoue tout le corps).
    const shake = t > ROLL.stand ? Math.sin((t - ROLL.stand) * 30) * 0.06 * (1 - smoothstep(ROLL.stand, ROLL.end, t)) : 0;
    sg.rotation.z = (real ? theta : theta * 0.4) + shake;
  }

  pickWanderTarget() {
    const h = this.home;
    for (let i = 0; i < 8; i++) {
      let x;
      let z;
      if (h.hw) {
        // Enclos : n'importe où à l'intérieur (s'il est agrandi, les animaux en profitent).
        x = h.x + (Math.random() * 2 - 1) * h.hw;
        z = h.z + (Math.random() * 2 - 1) * h.hd;
      } else {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * h.r;
        x = h.x + Math.cos(a) * r;
        z = h.z + Math.sin(a) * r;
      }
      if (!this.world.isWater(x, z, 0)) { // (on patauge en passant, on ne s'y installe pas)
        this.target.set(x, 0, z);
        return;
      }
    }
    this.target.set(h.x, 0, h.z);
  }

  emit(emoji, count = 3, y = this.label.position.y - 0.2) {
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(emoji), transparent: true, depthWrite: false }));
      s.position.set((Math.random() - 0.5) * 0.4, y, (Math.random() - 0.5) * 0.4);
      s.scale.setScalar(0.35);
      s.renderOrder = 11; // (après la bulle « il te demande » : ⭐ ✨ 📸 en sortent, pas dessous)
      s.userData = { life: 1.4 + Math.random() * 0.5, vy: 0.6 + Math.random() * 0.3, delay: i * 0.2 };
      s.visible = false;
      this.root.add(s);
      this.particles.push(s);
    }
  }

  /**
   * Voix de l'animal (hennissement, aboiement, miaulement…). kind : 'happy', ou null = selon son humeur
   * (plaintive s'il est triste ou malade). dist : distance au joueur (plus loin = plus doux).
   * Les bébés ont la voix plus aiguë, les gros animaux plus grave. Limité à une voix toutes les ~2 s.
   */
  /**
   * Il vient vers toi (en restant chez lui) et s'arrête à un peu moins de 2 m ; trot : il vient en trottant (tu l'as
   * appelé, src/sim/horseCall.js) et, arrivé, il te regarde, tout content.
   */
  comeTo(pp, dist, trot = false) {
    const h = this.home;
    if (!h) return false;
    const p = this.root.position;
    const k = Math.max(0, (dist - 1.9) / dist);
    let tx = p.x + (pp.x - p.x) * k;
    let tz = p.z + (pp.z - p.z) * k;
    if (h.hw) {
      tx = Math.max(h.x - h.hw + 0.7, Math.min(h.x + h.hw - 0.7, tx));
      tz = Math.max(h.z - h.hd + 0.7, Math.min(h.z + h.hd - 0.7, tz));
    } else if (h.r) {
      const r = Math.hypot(tx - h.x, tz - h.z);
      if (r > h.r - 0.7) {
        tx = h.x + ((tx - h.x) / r) * (h.r - 0.7);
        tz = h.z + ((tz - h.z) / r) * (h.r - 0.7);
      }
    }
    if (this.state === 'roll') this.stopRoll();
    this.target.set(tx, 0, tz);
    this.state = 'walk';
    this.timer = trot ? 14 : 7;
    this.comeTrot = trot;
    return true;
  }

  /**
   * Les soins se voient sur sa robe (cheval) : de la terre sur les jambes et le corps quand il s'est roulé ou qu'il
   * n'est pas pansé (horseCoat.js, hDirt) ; bien pansé, le poil est plus satiné ; crotté, plus terne. Mouillé (la
   * sueur après le galop, ou la pluie sans couverture) : le poil fonce par plaques (hSweat).
   */
  coatCare() {
    // 🪞 (le même état que le double des scènes de soin : src/sim/careLook.js ; sueur ou pluie, 🧦 chaussettes de boue)
    applyCoatState(this.model, coatStateOf(this.data, this.rainWet ?? 0));
  }

  /** Tu l'as appelé, mais il reste là : il lève la tête et te regarde un moment (même de loin). */
  lookAtPlayer(seconds = 5) {
    if (this.state === 'walk') this.state = 'idle';
    this.lookT = seconds;
    this.timer = Math.max(this.timer, seconds);
  }

  speak(kind = null, dist = 0) {
    const m = mood(this.data);
    const how = kind ?? (m === 'sick' ? 'sick' : m === 'sad' ? 'sad' : m === 'happy' ? 'happy' : 'neutral');
    const pitch = this.stage === 'baby' ? 1.6 : this.stage === 'young' ? 1.25 : 1 / (0.55 + this.scale * 0.45);
    this.spokeAt = this.time; // (le mouton réaliste bêle : tête levée, bouche ouverte)
    return audio.animal(this.data.species, how, this.data.id, { pitch, gain: 1 / (1 + dist / 7) });
  }

  /**
   * Changement d'emoji au-dessus de la tête selon l'humeur ; ou la bulle de ce qu'il te demande (this.wish) : toujours
   * de la même taille à l'écran, comme l'étiquette de son nom (HTML), accrochée juste dessous, la queue vers sa tête (plus
   * haut, l'étiquette et le haut de l'écran la cachaient).
   */
  updateStatus(ctx) {
    const m = mood(this.data);
    const base = this.sleeping ? '💤' : (this.data.lame && m !== 'sick') || isHurt(this.data) ? '🩹' : m === 'sick' ? MOOD_EMOJI.sick : null; // (il boite, il est blessé)
    const wish = base ? null : this.wish; // (triste : sa bulle plutôt que 😢, c'est comme ça qu'on le console)
    const emoji = base ?? (wish ? wish.icon : MOOD_EMOJI[m] ?? null);
    const key = wish ? wish.id : emoji; // (son id : 'hay', 'water'… jamais un emoji ; rien de créé à chaque image)
    const st = this.status;
    if (key !== this.statusKey) {
      this.statusKey = key;
      this.statusEmoji = emoji;
      st.visible = !!emoji;
      if (emoji) {
        st.material.map = wish ? bubbleTexture(emoji) : emojiTexture(emoji);
        st.material.sizeAttenuation = !wish;
        st.material.depthTest = !wish; // (comme l'étiquette : toujours devant)
        st.material.needsUpdate = true;
        st.renderOrder = wish ? 10 : 0;
        st.position.y = wish ? this.label.position.y : this.statusY;
        st.center.set(0.5, 0.5);
        st.scale.setScalar(this.statusS * (this.sleeping ? ASLEEP.size : 1));
        st.material.opacity = this.sleeping ? ASLEEP.opacity : 1;
      }
    }
    const cam = wish && ctx?.game?.camera;
    if (cam) {
      st.visible = !this.labelMoved; // (son nom écarté par un voisin : la bulle serait sous le nom de l'autre)
      st.scale.setScalar(bubbleScale(cam.fov, window.innerHeight));
      st.center.y = 1 + Math.sin(this.time * 3) * 0.04; // (elle pend sous l'étiquette et flotte un peu)
    }
    // (cheval caché en attendant son vrai modèle ; petits blottis contre leur mère : pas trois « Zzz » l'un sur l'autre)
    if (this.isComing || this.nest?.mum) st.visible = false;
    return m;
  }

  /** Choisit une nouvelle occupation (manger, jouer, se toiletter, suivre sa mère…). */
  decide(ctx) {
    const d = this.data;
    const p = this.root.position;
    const g = ctx.game;
    this.partner = null;

    // Au box, le cheval reste chez lui : il tourne un peu, mange, dort.
    if (d.stalled && this.world.stallOf?.(d)) {
      this.state = this.state === 'idle' ? 'walk' : 'idle';
      if (this.state === 'walk') this.pickWanderTarget();
      this.timer = 3 + Math.random() * 6;
      return;
    }

    const eq = g.wantedEquipment(d);
    if (eq) {
      this.state = 'goTo';
      this.goal = eq;
      // (chacun sa place devant : ceux qui y sont déjà gardent la leur)
      const taken = ctx.entities.filter((o) => o !== this && o.goal === eq && (o.state === 'goTo' || o.state === 'eat')).length;
      this.target.set(eq.pos.x + feederSpot(taken) * Math.max(0.5, this.scale) + (Math.random() - 0.5) * 0.4, 0, eq.pos.z + 1 + Math.random() * 0.6);
      this.timer = 25;
      return;
    }

    const others = ctx.entities.filter((o) => o !== this && !o.ridden && !o.sleeping && o.state !== 'eat');
    const near = (o, r) => Math.hypot(o.position.x - p.x, o.position.z - p.z) < r;

    // Les bébés restent près de leur mère et tètent quand ils ont faim.
    if (this.stage === 'baby' && d.parents) {
      const mother = others.find((o) => d.parents.includes(o.data.id) && o.data.sex === 'f');
      if (mother) {
        this.state = 'mother';
        this.partner = mother;
        this.timer = 6 + Math.random() * 6;
        return;
      }
    }

    // Les chats aiment sauter sur les barrières et y marcher en équilibre.
    if (d.species === 'cat' && this.stage !== 'baby' && Math.random() < 0.25 && this.world.fences) {
      const fence = this.world.fences.find((f) => Math.max(f.hw, f.hd) > 2
        && Math.abs(p.x - f.x) < f.hw + 5 && Math.abs(p.z - f.z) < f.hd + 5);
      if (fence) {
        const alongX = fence.hw > fence.hd;
        this.perch = { fence, alongX, dir: Math.random() < 0.5 ? 1 : -1, phase: 'go' };
        this.state = 'perch';
        this.timer = 8 + Math.random() * 6;
        const tx = alongX ? Math.max(fence.x - fence.hw + 0.5, Math.min(fence.x + fence.hw - 0.5, p.x)) : fence.x;
        const tz = alongX ? fence.z : Math.max(fence.z - fence.hd + 0.5, Math.min(fence.z + fence.hd - 0.5, p.z));
        this.target.set(tx, 0, tz);
        return;
      }
    }

    // 🎾 Un de ses jouets traîne dans la cour : il va jouer tout seul un moment (src/game/PetToys.js).
    if (g.petToys?.invite(this)) return;

    // Les chiens jouent avec un autre chien ou courent après un chat.
    if (d.species === 'dog' && d.needs.energy > 40 && Math.random() < 0.35) {
      const mate = others.find((o) => (o.data.species === 'dog' || o.data.species === 'cat') && near(o, 12) && !o.herdCtrl);
      if (mate) {
        this.state = 'play';
        this.partner = mate;
        this.timer = 5 + Math.random() * 3;
        if (mate.state !== 'play') {
          mate.state = mate.data.species === 'cat' ? 'flee' : 'play';
          mate.partner = this;
          mate.timer = this.timer;
        }
        return;
      }
    }

    // Au pré ou au paddock, le cheval se roule de temps en temps : souvent quand il a transpiré (après le galop).
    if (d.species === 'horse' && this.wantsRoll()) {
      this.startRoll();
      return;
    }

    // Les chevaux (et vaches, chèvres) se font des toilettages mutuels ; les moutons se reniflent.
    if (HERD.includes(d.species) && !(this.lie >= 1) && Math.random() < 0.14) {
      const mate = others.find((o) => o.data.species === d.species && near(o, 8) && o.state !== 'groom' && !o.data.stalled);
      if (mate) {
        this.state = 'groom';
        this.partner = mate;
        this.timer = 6;
        mate.state = 'groom';
        mate.partner = this;
        mate.timer = 6;
        return;
      }
    }

    // (une mère garde ses habitudes : son petit la suit et la tète)
    const hasYoung = ctx.entities.some((o) => o.stage === 'baby' && o.data.parents?.includes(d.id));
    if (this.state === 'idle' && !hasYoung && grazeOn(this)) return;
    if (this.state === 'idle') {
      this.state = 'walk';
      this.pickWanderTarget();
      // Les animaux de troupeau restent groupés.
      if (HERD.includes(d.species)) {
        const herd = others.filter((o) => o.data.species === d.species || (o.sp.livestock && this.sp.livestock));
        if (herd.length) {
          const cx = herd.reduce((s, o) => s + o.position.x, 0) / herd.length;
          const cz = herd.reduce((s, o) => s + o.position.z, 0) / herd.length;
          // Chacun vise un point différent autour du groupe (sinon tout le monde finit au même endroit).
          const spread = 1.5 + herd.length * 0.8;
          const ang = Math.random() * Math.PI * 2;
          this.target.x = this.target.x * 0.5 + cx * 0.5 + Math.cos(ang) * spread;
          this.target.z = this.target.z * 0.5 + cz * 0.5 + Math.sin(ang) * spread;
        }
      }
      this.timer = 4 + Math.random() * 6;
    } else {
      this.state = 'idle';
      this.timer = 2 + Math.random() * 6;
    }
  }

  /**
   * Promenade du chien. Bien dressé : il marche au pied, à gauche du joueur.
   * Pas encore dressé : il part renifler à droite et à gauche, et en laisse il tire.
   */
  followDog(dt, ctx, distPlayer) {
    const d = this.data;
    const skill = heelSkill(d);
    const leashed = canLeash(d) && d.leashed;
    const pl = ctx.game.player;
    const h = pl.heading;
    // Place « au pied » : à gauche, un peu devant (il prend du retard en marchant : il reste à côté de la joueuse, dans
    // le champ de la caméra, au lieu de traîner derrière elle).
    // (🏘️ plusieurs chiens en ville : chacun la sienne, src/game/town/Town.js)
    const { left: side, fwd: ahead, calm } = this.heelSlot ?? HEEL;
    const heel = { x: pl.position.x + Math.cos(h) * side + Math.sin(h) * ahead, z: pl.position.z - Math.sin(h) * side + Math.cos(h) * ahead };
    this.sniff = (this.sniff ?? 0) - dt;
    if (this.sniff <= 0) {
      // Plus il est dressé, moins il est distrait.
      this.sniffing = Math.random() > Math.max(skill, calm);
      if (leashed) {
        // (en laisse : il renifle devant la joueuse, de son côté gauche — dans un carré de 10 m autour d'elle, le
        // teckel partait renifler hors de l'écran, à droite)
        const fwd = 0.4 + Math.random() * 1.4;
        const left = (0.2 + Math.random() * 1.2) * Math.sign(side);
        this.sniffSpot = { x: pl.position.x + Math.sin(h) * fwd + Math.cos(h) * left, z: pl.position.z + Math.cos(h) * fwd - Math.sin(h) * left };
      } else this.sniffSpot = { x: pl.position.x + (Math.random() - 0.5) * 10, z: pl.position.z + (Math.random() - 0.5) * 10 };
      this.sniff = 1.5 + Math.random() * 3;
    }
    const goal = this.sniffing ? this.sniffSpot : heel;
    this.target.set(goal.x, 0, goal.z);
    const dist = Math.hypot(goal.x - this.root.position.x, goal.z - this.root.position.z);
    this.targetSpeed = dist < 0.3 ? 0 : Math.min(this.sp.runSpeed, 0.8 + dist * 1.6);
    // Sans laisse, un chien pas dressé peut s'éloigner beaucoup ; il revient quand il en a envie.
    if (!leashed && distPlayer > 14 && Math.random() < dt) this.sniffing = false;
    this.leashPull = 0;
    if (leashed) {
      // (laisse courte : le chien reste près de la joueuse, visible)
      const LEASH = LEASH_LEN;
      const p = this.root.position;
      const dx = p.x - pl.position.x;
      const dz = p.z - pl.position.z;
      const len = Math.hypot(dx, dz);
      if (len > LEASH) {
        // La laisse est tendue : le chien est retenu… et il tire un peu le joueur.
        p.x = pl.position.x + (dx / len) * LEASH;
        p.z = pl.position.z + (dz / len) * LEASH;
        this.leashPull = (1 - skill) * Math.min(1, (len - LEASH) * 4 + 0.4);
        this.leashDir = { x: dx / len, z: dz / len };
      }
    }
  }

  /**
   * Veau entré dans le corps de sa mère (vache réaliste, boîte de son tronc) : il en sort sur le côté le plus proche.
   * Pas pendant la tétée (sa tête est sous le ventre, son corps contre le flanc). Renvoie vrai s'il a bougé.
   */
  calfOutOfMother(mother) {
    if (this.nursing === mother) return false;
    const p = this.root.position;
    const m = mother.position;
    const h = mother.heading ?? 0;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const rx = p.x - m.x;
    const rz = p.z - m.z;
    const lz = rx * fx + rz * fz;
    const lx = rx * fz - rz * fx;
    const box = calfMotherBox(mother);
    const w = box.halfW + 0.12 * this.scale;
    if (Math.abs(lx) >= w || lz > box.front - 0.2 || lz < box.rear + 0.15) return false;
    const s = lx >= 0 ? 1 : -1;
    const push = w - Math.abs(lx);
    p.x += fz * s * push;
    p.z -= fx * s * push;
    return true;
  }

  /** Les animaux ne se marchent pas dessus : ceux qui se chevauchent s'écartent doucement. */
  separate(ctx, dt) {
    if (this.sleeping || this.ridden || this.inside || this.data.stalled || this.perch?.phase === 'on' || this.nest?.there) return;
    const p = this.root.position;
    const from = { x: p.x, z: p.z };
    let moved = false;
    const isHorse = this.data.species === 'horse';
    for (const o of ctx.entities) {
      if (o === this || o.inside || o.ridden || o.data.stalled) continue;
      if (this.nest && o.nest) continue; // (🍼 une maman et ses petits blottis dans le nid)
      // (le chevreau qui tète se glisse sous le ventre de sa mère : ils ne s'écartent pas l'un de l'autre)
      if (o.nursing === this || this.nursing === o) continue;
      // (jumeaux qui tètent la même mère, chacun de son côté : ils ne se repoussent pas loin de la mamelle)
      if (this.nursing && this.nursing === o.nursing) continue;
      // (veau qui rejoint sa vache : le cercle de 1,5 m de rayon de la vache le tenait loin de la mamelle et il la
      // poussait ; seul le veau s'écarte, s'il entre dans le corps de sa mère — une boîte, pas un cercle)
      if (calfOf(o, this)) continue;
      if (calfOf(this, o)) {
        if (this.calfOutOfMother(o)) moved = true;
        continue;
      }
      if (isHorse && o.data.species === 'horse') {
        if (this.keepClear(o, dt)) moved = true;
        continue;
      }
      const minD = (this.radius + o.radius) * 0.85;
      const dx = p.x - o.position.x;
      const dz = p.z - o.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= minD) continue;
      // Chacun fait la moitié du chemin, en douceur (quelques images pour se dégager).
      const push = (minD - dist) * Math.min(1, dt * 4) * 0.5;
      if (dist < 1e-3) {
        const a = Math.random() * Math.PI * 2;
        p.x += Math.cos(a) * push;
        p.z += Math.sin(a) * push;
      } else {
        p.x += (dx / dist) * push;
        p.z += (dz / dist) * push;
      }
      moved = true;
    }
    if (moved) this.world.resolveCollisions(p, this.radius * 0.6, { small: this.small, from });
  }

  /** Arrêté par une barrière ou un voisin (moved : m parcourus à cette image), il ralentit au lieu de marcher sur place. */
  feelBlocked(moved, dt) {
    if (this.perch?.phase === 'on' || dt <= 0) return;
    const real = moved / dt;
    if (real < this.speed * 0.7) this.speed += (real - this.speed) * Math.min(1, dt * 10);
  }

  /** Son corps vu d'en haut : son axe et sa demi-largeur (src/sim/herdSpace.js). */
  bodyShape() {
    const b = (this.shape ??= {});
    b.x = this.root.position.x;
    b.z = this.root.position.z;
    b.heading = this.heading;
    b.half = HORSE_BODY.half * this.scale;
    b.r = HORSE_BODY.r * this.scale;
    return b;
  }

  /** Deux chevaux ne se traversent pas : leurs corps (pas des ronds) gardent un peu d'air entre eux. */
  keepClear(o, dt) {
    const g = bodyGap(this.bodyShape(), o.bodyShape(), _gap);
    if (g.gap >= 0) return false;
    // (celui qui marche cède plus que celui qui broute)
    const share = this.speed > 0.2 && o.speed < 0.2 ? 0.8 : this.speed < 0.2 && o.speed > 0.2 ? 0.2 : 0.5;
    const push = Math.min(0.9 * dt, -g.gap * share);
    this.root.position.x += g.nx * push;
    this.root.position.z += g.nz * push;
    return true;
  }

  /** En marchant, il contourne les chevaux qu'il a devant lui : { turn, slow } (avoidAhead), le plus gênant. */
  goAround(ctx) {
    let best = null;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    for (const o of ctx.entities) {
      if (o === this || o === this.partner || o.inside || o.data.species !== 'horse') continue;
      const dx = o.position.x - this.root.position.x;
      const dz = o.position.z - this.root.position.z;
      const a = avoidAhead(dx * c - dz * s, dx * s + dz * c, HORSE_BODY.room * (this.scale + o.scale) * 0.5, _around);
      if (a.turn && (!best || Math.abs(a.turn) > Math.abs(best.turn))) best = { turn: a.turn, slow: a.slow };
    }
    return best;
  }

  /** Se tourne sur place vers un cap, à son rythme. */
  turnTo(want, dt) {
    this.turning = true;
    const T = TURNING[this.data.species] ?? TURNING.other;
    const diff = angleTo(this.heading, want);
    const goal = Math.max(-T.still, Math.min(T.still, diff * 3));
    this.turnRate = (this.turnRate ?? 0) + (goal - (this.turnRate ?? 0)) * Math.min(1, dt * T.ease);
    this.heading += Math.abs(diff) < 0.01 ? diff : this.turnRate * dt;
  }

  /** Tourne le modèle vers son cap et joue sa pose du moment (marche, sommeil, roulade). */
  pose(dt, sad) {
    this.root.rotation.y = this.heading;
    this.animate(dt, sad);
    standOnSlope(this, dt);
    blinkEyes(this, dt);
    if (this.state === 'roll') this.rollPose();
    else if (this.lieK > 0 || this.liePosed) this.sleepPose();
  }

  update(dt, ctx) {
    this.time += dt;
    const d = this.data;
    const m = this.updateStatus(ctx);
    const sad = m === 'sad' || m === 'sick';
    const p = this.root.position;
    // 🪞 Pendant un soin en mini-jeu, il attend à sa place, tourné du même côté (src/game/careLook.js holdEntity).
    if (this.careHold) {
      this.speed = 0;
      return;
    }

    // Le nom n'apparaît que lorsque le joueur est proche.
    const distPlayer = p.distanceTo(ctx.playerPos);
    this.distPlayer = distPlayer; // (regard du mouton réaliste vers le joueur proche)
    this.playerAt = ctx.playerPos;
    this.label.visible = false; // les noms sont affichés en HTML (étiquettes qu'on peut toucher)

    // De temps en temps (rarement), l'animal se manifeste s'il est assez près ; plus souvent s'il va mal.
    this.voiceTimer = (this.voiceTimer ?? 8 + Math.random() * 30) - dt;
    if (this.voiceTimer <= 0) {
      this.voiceTimer = (sad ? 20 : 40) + Math.random() * 50;
      if (!this.sleeping && !this.inside && distPlayer < 28 && Math.random() < 0.6) this.speak(null, distPlayer);
    }
    if (d.species === 'horse') {
      // 🧼 Ce qu'il te demandait est fait : la bulle éclate en étincelles, la suivante vient une seconde après.
      if (this.wish && wishDone(d, this.wish, ctx.game?.day)) {
        this.wish = null;
        this.earsT = 1;
        this.emit('✨', 3, this.label.position.y - 0.4);
      }
      // 👂 Ses oreilles (src/sim/horseEars.js), revues chaque seconde : le modèle 3D les couche ou les pointe.
      this.earsT = (this.earsT ?? 0) - dt;
      if (this.earsT <= 0) {
        this.earsT = 1;
        this.earsPose = earsOf(d, { sleeping: this.sleeping, happy: happiness(d) })?.pose ?? null;
        // (sous la pluie, dehors, sans couverture imperméable : il est mouillé ; au sec, il sèche peu à peu)
        const gm = ctx.game;
        const felt = gm && !this.inside && !d.stalled ? feltWeather(d, gm.weather, gm.temperature, gm.season) : 'clear';
        const rainy = felt === 'rain' || felt === 'storm';
        this.rainWet = Math.max(0, Math.min(0.8, (this.rainWet ?? 0) + (rainy ? 0.05 : -0.01)));
        this.coatCare();
        // 🧼 Près de toi (10 m), tutoriel fini : sa bulle (src/sim/horseWish.js ; pas sur son dos, ni pendant une activité
        // ou un voyage — un cheval qui nous suit en balade aussi : la toucher la gâchait —, ni en vue d'ensemble ;
        // seulement tes chevaux : pas celui d'un visiteur, qui n'est pas dans game.entities)
        const can = gm?.profile && gm.profile.tutorial?.done !== false && distPlayer < WISH.near && !this.ridden && !this.scripted
          && gm.player?.mount !== this && gm.entities?.get(d.id) === this && !gm.mgmt?.active
          && !gm.activities?.active && !gm.tripFlow?.active;
        if (!this.nest) this.wish = can ? wishOf(d, { day: gm.day, hour: gm.hour, sleeping: this.sleeping }) : null; // (🍼 au nid : Babies.js)
      }
    }
    if (d.species === 'horse' && !d.client && !d.guest) this.horseLife(dt, ctx, distPlayer);

    // Maison des animaux : on y va par la porte, puis on dort à l'abri dans son panier.
    if (d.housed && (d.following || this.ridden || this.herdCtrl?.pusher)) d.housed = false;
    const den = d.housed ? this.world.petHouse : null;
    if (!den && this.inside) this.leaveHouse();
    if (den && this.inside) {
      // (montré dans son panier quand on est dans la maison des animaux, src/game/interiorPlaces.js : il y dort, couché)
      this.sleeping = ctx.night || d.needs.energy < 90 || this.root.visible;
      this.catPoseOverride = 'loaf'; // (chat : couché, les yeux fermés ; en boule, on ne voyait plus sa tête)
      this.speed = 0;
      if (this.root.visible) this.pose(dt, sad);
      return;
    }
    if (den) {
      const dx = den.door.x - p.x;
      const dz = den.door.z - p.z;
      if (Math.hypot(dx, dz) < 1.3) {
        this.inside = true;
        this.root.visible = false;
        this.state = 'idle';
        return;
      }
      this.state = 'walk';
      this.target.set(den.door.x, 0, den.door.z);
      this.timer = 5;
    }

    // scripted : l'animal est guidé par une activité (agility, spectacle, src/game/Activities.js) ; stillUntil : il ne bouge
    // pas, le temps qu'on en descende (src/game/mountMove.js).
    if (this.ridden || this.scripted || this.time < this.stillUntil) {
      this.sleeping = false;
    } else {
      // Un cheval qui rentre au box ne s'endort pas en chemin.
      const stall = d.stalled ? this.world.stallOf?.(d) : null;
      const atBox = inStall(stall, p); // (déjà chez lui, pas en chemin vers son box)
      const busy = this.herdCtrl || this.state === 'goTo' || this.state === 'eat' || this.state === 'roll' || den || (stall && !atBox);
      const tired = d.needs.energy < 12 || (this.sleeping && d.needs.energy < 60);
      this.sleeping = !busy && !d.following && (ctx.night || tired) && distPlayer > 2.5;
      this.targetSpeed = 0;

      if (this.herdCtrl) {
        // Conduit par le chien de troupeau ou par le berger.
        const h = this.herdCtrl;
        if (h.pusher) {
          this.target.copy(h.target);
          this.targetSpeed = this.sp.runSpeed * 0.9;
        } else {
          const away = new THREE.Vector3(p.x - h.from.x, 0, p.z - h.from.z);
          const dist = away.length();
          const toGoal = new THREE.Vector3(h.goal.x - p.x, 0, h.goal.z - p.z);
          if (toGoal.lengthSq() < 0.25) toGoal.set(0, 0, 0);
          const toCenter = new THREE.Vector3(h.center.x - p.x, 0, h.center.z - p.z);
          const pushed = dist < 9;
          const dir = toGoal.normalize().multiplyScalar(pushed ? 1 : 0.15)
            .add(toCenter.normalize().multiplyScalar(0.35))
            .add(pushed ? away.normalize().multiplyScalar(1.1 * (1 - dist / 9)) : new THREE.Vector3());
          this.target.set(p.x + dir.x * 4, 0, p.z + dir.z * 4);
          this.targetSpeed = pushed ? this.sp.walkSpeed * 2.2 : (toGoal.lengthSq() > 0 ? this.sp.walkSpeed * 0.3 : 0);
        }
      } else if (this.nest) {
        nestStep(this, dt); // 🍼 l'heure de la naissance : couchée dans son nid, elle attend la joueuse (src/game/nest.js)
      } else if (this.sleeping) {
        this.targetSpeed = 0;
      } else if (d.following && d.species === 'dog') {
        this.followDog(dt, ctx, distPlayer);
      } else if (d.following && this.leadSlot) {
        leadStep(this, ctx, dt); // 🐴 mené en main, au licol (src/game/Leading.js)
      } else if (d.following) {
        this.target.copy(ctx.playerPos);
        const far = distPlayer > 7;
        const close = distPlayer < 2.2 + this.radius;
        this.targetSpeed = close ? 0 : far ? this.sp.runSpeed : this.sp.walkSpeed * 1.4;
      } else {
        this.timer -= dt;
        const partner = this.partner;
        switch (this.state) {
          case 'goTo': {
            const dd = Math.hypot(this.target.x - p.x, this.target.z - p.z);
            if (dd < 0.6 + this.radius * 0.5) {
              this.state = 'eat';
              this.eatTimer = 4;
            } else {
              this.targetSpeed = this.sp.walkSpeed * (dd > 15 ? 2 : 1.2);
            }
            if (this.timer <= 0) this.state = 'idle';
            break;
          }
          case 'eat':
            this.eatTimer -= dt;
            if (this.eatTimer <= 0) {
              ctx.game.animalUsedEquipment(this, this.goal);
              this.goal = null;
              this.state = 'idle';
              this.timer = 2;
            }
            break;
          case 'play':
          case 'flee':
            if (!partner || partner.sleeping) {
              this.state = 'idle';
              break;
            }
            if (this.state === 'play') {
              // On court vers son copain en tournant un peu autour.
              const a = this.time * 1.5 + (this.data.id.charCodeAt(0) % 6);
              this.target.set(partner.position.x + Math.cos(a) * 1.5, 0, partner.position.z + Math.sin(a) * 1.5);
              this.targetSpeed = this.sp.runSpeed * 0.8;
            } else {
              const away = new THREE.Vector3(p.x - partner.position.x, 0, p.z - partner.position.z).normalize();
              this.target.set(p.x + away.x * 5, 0, p.z + away.z * 5);
              this.targetSpeed = this.sp.runSpeed * 0.75;
            }
            if (this.timer <= 0) {
              ctx.game.socialMoment(this, 'play');
              this.state = 'idle';
              this.timer = 3;
            }
            break;
          case 'groom': {
            if (!partner) {
              this.state = 'idle';
              break;
            }
            const dd = Math.hypot(partner.position.x - p.x, partner.position.z - p.z);
            if (dd > 1.2 + this.radius) {
              this.target.copy(partner.position);
              this.targetSpeed = this.sp.walkSpeed;
            } else {
              this.turnTo(Math.atan2(partner.position.x - p.x, partner.position.z - p.z), dt);
            }
            if (this.timer <= 0) {
              ctx.game.socialMoment(this, 'groom');
              this.state = 'idle';
              this.timer = 4;
            }
            break;
          }
          case 'perch': {
            const pc = this.perch;
            const f = pc.fence;
            if (pc.phase === 'go') {
              // Marcher jusqu'au pied de la barrière, puis sauter dessus.
              const dd = Math.hypot(this.target.x - p.x, this.target.z - p.z);
              this.targetSpeed = this.sp.walkSpeed;
              if (dd < 0.4) {
                pc.phase = 'on';
                p.x = this.target.x;
                p.z = this.target.z;
                this.heading = pc.alongX ? (pc.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (pc.dir > 0 ? 0 : Math.PI);
                this.emit('✨', 1);
              }
            } else if (pc.phase === 'on') {
              // En équilibre : on avance doucement le long de la barre.
              this.targetSpeed = 0;
              const facing = angleTo(this.heading, pc.alongX ? (pc.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (pc.dir > 0 ? 0 : Math.PI));
              const along = Math.abs(facing) < 0.5 ? 1 : 0;
              const step = this.sp.walkSpeed * 0.45 * dt * pc.dir * along;
              if (pc.alongX) {
                p.x += step;
                if (Math.abs(p.x - f.x) > f.hw - 0.4) pc.dir *= -1;
              } else {
                p.z += step;
                if (Math.abs(p.z - f.z) > f.hd - 0.4) pc.dir *= -1;
              }
              // (au bout de la barre, il se retourne avant de repartir)
              this.turnTo(pc.alongX ? (pc.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (pc.dir > 0 ? 0 : Math.PI), dt);
              this.speed = this.sp.walkSpeed * 0.45 * along;
              if (this.timer <= 0) {
                pc.phase = 'down';
                if (pc.alongX) p.z += Math.random() < 0.5 ? 0.6 : -0.6;
                else p.x += Math.random() < 0.5 ? 0.6 : -0.6;
              }
            } else {
              this.perch = null;
              this.state = 'idle';
              this.timer = 2;
            }
            break;
          }
          case 'mother': {
            if (!partner) {
              this.state = 'idle';
              break;
            }
            const dd = Math.hypot(partner.position.x - p.x, partner.position.z - p.z);
            if (partner.model?.realCow && this.model?.realCow) {
              // (veau d'une vache réaliste : il va à sa place de tétée, à côté de la mamelle, et s'y arrête — la vache fait
              // 2,3 m de long : visant 0,8 m derrière son milieu et ne s'arrêtant qu'à 1,2 m de lui, il trottait autour
              // d'elle sans jamais téter)
              this.targetSpeed = calfApproach(this, partner, this.target);
            } else {
              this.target.set(partner.position.x - Math.sin(partner.heading) * 0.8, 0, partner.position.z - Math.cos(partner.heading) * 0.8);
              this.targetSpeed = dd > 1.2 ? Math.min(this.sp.runSpeed, partner.speed + 0.8 + dd * 0.2) : 0;
            }
            if (this.timer <= 0) {
              if (d.needs.hunger < 60) ctx.game.socialMoment(this, 'nurse');
              this.decide(ctx);
            }
            break;
          }
          case 'roll':
            this.targetSpeed = 0; // (horseLife le fait rouler, puis le relève)
            break;
          case 'walk': {
            const dx = this.target.x - p.x;
            const dz = this.target.z - p.z;
            const isStepping = isGrazeStepping(this);
            if (Math.hypot(dx, dz) < 0.5) {
              if (isStepping) grazeHere(this);
              else {
                this.state = 'idle';
                this.timer = 2 + Math.random() * 5;
              }
              if (this.comeTrot) {
                // (appelé, il est arrivé : il te regarde, tout content)
                this.comeTrot = false;
                this.greetT = 6;
                this.emit('💕', 2);
              }
            }
            // (appelé : il trotte vers toi, src/sim/horseCall.js)
            this.targetSpeed = this.sp.walkSpeed * (sad ? 0.6 : 1) * (this.comeTrot && this.state === 'walk' ? 1.9 : 1);
            if (isStepping) this.targetSpeed = this.state === 'walk' ? this.sp.walkSpeed * GRAZE_PACE : 0;
            if (this.timer <= 0) {
              this.comeTrot = false;
              this.decide(ctx);
            }
            break;
          }
          default:
            if (this.timer <= 0) this.decide(ctx);
        }
      }

      // Au box, le cheval vient voir le joueur qui s'approche : il s'arrête, se tourne vers lui et lève la tête
      // (avant, on ne voyait que sa croupe depuis l'allée). Seulement une fois dans son box : en chemin (« Rentrer
      // au box », « Rentrer les chevaux »), il continue jusqu'au box même si l'enfant marche à côté de lui.
      this.lookT = Math.max(0, (this.lookT ?? 0) - dt); // (appelé, il te regarde de loin : lookAtPlayer)
      this.attending = (atBox || ((this.greetT > 0 || this.lookT > 0) && this.state !== 'walk')) && !this.sleeping && !this.herdCtrl && !d.following
        && this.state !== 'eat' && this.state !== 'roll' && !this.nest && distPlayer < (atBox ? 4.5 : this.lookT > 0 ? 80 : 12);
      if (this.attending) {
        this.targetSpeed = 0;
        if (this.state === 'walk') {
          this.state = 'idle';
          this.timer = Math.max(this.timer, 4);
        }
        this.turnTo(Math.atan2(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z), dt);
      }

      // Se tourner vers la cible puis avancer.
      if (this.targetSpeed > 0) {
        const isStraight = this.herdCtrl ? !this.herdCtrl.pusher : this.leadSlot && this.hasClearLead; // (mené : leadStep.js)
        const t = isStraight ? this.target : this.navTarget(this.target);
        const want = Math.atan2(t.x - p.x, t.z - p.z);
        let diff = want - this.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        // (ruminant réaliste : il tourne au rythme de ses sabots — sur place, ils piétinent — et ralentit pour se
        // retourner ou quand sa cible est dans son cercle de virage ; voir RealSheepAnim.steer)
        if (this.model?.steer) {
          // (pressé : conduit par le chien — il repart dès qu'il fait à peu près face —, ou il suit la joueuse, sa mère)
          const urgent = this.herdCtrl ? 2 : d.following || this.state === 'mother' ? 1 : 0;
          const s = this.model.steer(diff, Math.hypot(t.x - p.x, t.z - p.z), this.speed, this.targetSpeed, dt, urgent);
          // (sur place, il tourne autour du milieu de ses sabots, pas de sa racine : l'entité suit, s.pz)
          const h0 = this.heading;
          this.heading += s.turn;
          if (s.pz) {
            p.x += s.pz * (Math.sin(h0) - Math.sin(this.heading));
            p.z += s.pz * (Math.cos(h0) - Math.cos(this.heading));
          }
          this.targetSpeed = s.speed;
          // (le temps de se retourner sur place ne compte pas dans sa promenade, 8 s au plus par demi-tour : sinon, la
          // vache, qui met 4 à 6 s à faire demi-tour, repartait à peine tournée — 20 à 45 % de chemin en moins)
          if (Math.abs(diff) < 0.3) this.turnHold = 0;
          else if (this.state === 'walk' && Math.abs(diff) > 0.8 && (this.turnHold = (this.turnHold ?? 0) + dt) < 8) this.timer += dt;
        } else {
          // (il tourne en courbe et ralentit pour se retourner, src/sim/turning.js : plus de demi-tour d'un coup)
          const around = d.species === 'horse' && !d.stalled ? this.goAround(ctx) : null;
          if (around) {
            diff += around.turn;
            this.targetSpeed *= around.slow;
          }
          const s = steerStep({
            turn: this.turnRate ?? 0, diff, dist: Math.hypot(t.x - p.x, t.z - p.z), speed: this.speed, want: this.targetSpeed, dt,
            species: d.species, pressed: !!this.herdCtrl || d.following || this.state === 'mother',
          });
          this.turnRate = s.turn;
          this.heading += s.turn * dt;
          this.targetSpeed = s.speed;
        }
      } else if (!this.turning) this.turnRate = 0;
      this.turning = false; // (turnTo : il se tourne sur place)
      if (d.lame) this.targetSpeed = Math.min(this.targetSpeed, this.sp.walkSpeed * 0.55); // (il boite : il marche doucement)
      if (this.belly) this.targetSpeed = Math.min(this.targetSpeed, this.sp.walkSpeed * heavyPace(this.belly)); // 🍼 (le ventre rond : elle ne court plus)
      if (this.perch?.phase !== 'on') this.speed += (this.targetSpeed - this.speed) * Math.min(1, dt * 3);
      // (l'animal se relève avant de partir : le modèle demande d'attendre — catReal.js, chat couché ou en boule)
      if (this.holdMove > 0) {
        this.holdMove -= dt;
        this.speed = 0;
      }
      const x0 = p.x;
      const z0 = p.z;
      if (this.speed > 0.01 && this.perch?.phase !== 'on') {
        const step = this.speed * dt;
        const nx = p.x + Math.sin(this.heading) * step;
        const nz = p.z + Math.cos(this.heading) * step;
        if (this.world.isWater(nx, nz, this.small ? PAW_WADE : undefined)) {
          this.speed = 0;
          this.heading += Math.PI / 2;
          if (this.state === 'walk') this.state = 'idle';
        } else {
          p.x = nx;
          p.z = nz;
          this.world.resolveCollisions(p, this.radius * 0.6, { small: this.small, from: { x: x0, z: z0 } });
        }
      }
      this.separate(ctx, dt);
      this.feelBlocked(Math.hypot(p.x - x0, p.z - z0), dt);
      this.snap(dt);
    }

    this.pose(dt, sad);

    // Petites particules (cœurs, étoiles…)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const s = this.particles[i];
      const u = s.userData;
      if (u.delay > 0) {
        u.delay -= dt;
        continue;
      }
      s.visible = true;
      u.life -= dt;
      s.position.y += u.vy * dt;
      s.material.opacity = Math.min(1, u.life);
      if (u.life <= 0) {
        this.root.remove(s);
        s.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  animate(dt, sad) {
    const md = this.model;
    const sp = this.sp;
    if (md.gltf) return this.animateGltf(dt, sad);
    if (md.realCat) return animateRealCat(this, dt, sad); // chat réaliste (catReal.js)
    if (md.realRabbit) return animateRealRabbit(this, dt, sad); // lapin réaliste (rabbitReal.js)
    if (md.cat) return animateCat(this, dt, sad); // chats procéduraux, repli : poses et allures dédiées (catAnim.js)
    if (md.real) return animateRealHorse(this, dt, sad); // cheval réaliste (horseReal.js)
    if (md.realDog) return animateRealDog(this, dt, sad); // chien réaliste (dogReal.js)
    if (md.realSheep) return animateRealSheep(this, dt, sad); // mouton réaliste (sheepReal.js)
    if (md.realGoat) return animateRealGoat(this, dt, sad); // chèvre réaliste (goatReal.js)
    if (md.realCow) return animateRealCow(this, dt, sad); // vache réaliste (cowReal.js)
    const legLen = this.data.look.legLen * (this.data.look.legs ?? 1);
    const v = this.speed / Math.max(0.3, this.scale);
    const moving = this.speed > 0.05;
    const gallop = this.speed > sp.runSpeed * 0.65;
    const horse = this.data.species === 'horse';
    if (horse) {
      this.animateHorse(dt, sad, v, moving);
      return;
    }
    const stride = Math.max(0.2, legLen * 2.4);
    this.phase += dt * (v / stride) * Math.PI * 2 * 0.5;
    // Les chevaux dorment debout (tête basse) ; les autres se couchent, pattes repliées sous eux.
    const standingSleeper = horse;
    // posing 'down' : « couché ! » sur commande (démonstration de l'éducateur canin, src/game/DogTrainer.js).
    const lieDown = (this.sleeping && !standingSleeper) || this.posing === 'down';
    this.lie += ((lieDown ? 1 : 0) - this.lie) * Math.min(1, dt * (this.posing ? 4 : 2));
    this.doze = (this.doze ?? 0) + ((this.sleeping && standingSleeper ? 1 : 0) - (this.doze ?? 0)) * Math.min(1, dt * 1.5);
    const lie = this.lie;

    if (sp.hops) {
      const hop = moving ? Math.max(0, Math.sin(this.phase * 1.2)) : 0;
      md.body.position.y = hop * 0.1 - lie * 0.02;
      md.legs.forEach((l) => {
        l.pivot.rotation.x = (l.front ? hop * 0.6 : -hop * 0.9) * (1 - lie);
      });
    } else {
      const amp = (gallop ? 0.75 : Math.min(0.45, 0.15 + v * 0.12)) * (moving ? 1 : 0);
      md.legs.forEach((l, i) => {
        const offset = gallop ? [0, 0.35, Math.PI, Math.PI + 0.35][i] : [0, Math.PI, Math.PI, 0][i];
        const ph = this.phase + offset;
        const swing = Math.sin(ph) * amp;
        // Couché : les pattes avant se replient vers l'arrière, les pattes arrière vers l'avant.
        const rest = l.front ? 1.25 : -1.25;
        l.pivot.rotation.x = swing * (1 - lie) + rest * lie;
        if (l.knee) {
          // Le genou (devant) se plie vers l'arrière et le jarret (derrière) vers l'avant quand la patte
          // revient vers l'avant ; au galop les pattes se replient davantage.
          const lift = Math.max(0, -Math.cos(ph));
          const bend = lift * amp * (gallop ? 1.5 : 1.2);
          const fold = l.front ? 0.7 : -0.7;
          l.knee.rotation.x = (l.front ? bend : -bend) * (1 - lie) + fold * lie;
        }
      });
      const bob = moving ? Math.abs(Math.sin(this.phase)) * (gallop ? 0.06 : 0.02) : 0;
      md.body.position.y = bob - lie * md.y0 * 0.62;
      // Le dos se cabre un peu au galop, et l'encolure accompagne le pas.
      md.body.rotation.x = gallop ? Math.sin(this.phase) * 0.05 : 0;
    }

    // Respiration, tête, queue
    const breathe = Math.sin(this.time * (this.sleeping ? 1.2 : 2.4)) * 0.012;
    // Un animal trop gros a le ventre plus large, un animal maigre est plus fin.
    const w = this.data.weight ?? 50;
    const girth = 1 + (w - 50) / 50 * 0.22;
    md.body.scale.set(girth + breathe, 1 + (girth - 1) * 0.4 + breathe, 1);
    const look = Math.sin(this.time * 0.4) * 0.35 * (moving ? 0.2 : 1);
    md.head.rotation.y = look;
    const baseNeck = this.data.look.neckAngle;
    // Tête baissée pour manger (à la mangeoire ou en broutant au pré).
    const grazing = this.sp.livestock && this.state === 'idle' && Math.sin(this.time * 0.3 + this.phase) > 0.2;
    const eat = this.state === 'eat' || (grazing && !this.herdCtrl) ? 0.9 + Math.sin(this.time * 4) * 0.06 : 0;
    this.headDown = (this.headDown ?? 0) + (eat - (this.headDown ?? 0)) * Math.min(1, dt * 3);
    // Hochement de l'encolure au pas (chevaux, vaches) ; la tête suit un peu.
    const nod = moving && !sp.hops ? Math.sin(this.phase * 2) * (gallop ? 0.08 : 0.04) * (this.data.species === 'horse' || this.data.species === 'cow' ? 1 : 0.4) : 0;
    md.neck.rotation.x = baseNeck + (sad ? 0.35 : 0) + lie * 0.4 + this.headDown + (this.doze ?? 0) * 0.55 + nod;
    if (md.headTilt !== undefined) md.head.rotation.x = md.headTilt - nod * 0.5 + (this.sleeping ? 0.15 : 0);

    const happy = !sad;
    const t = this.time;
    // Coup de queue occasionnel (chasser une mouche).
    const swish = Math.sin(t * 0.21 + this.phase * 0.01) > 0.93 ? Math.sin(t * 9) : 0;
    switch (this.data.look.tailType) {
      case 'dog':
      case 'curl':
        md.tail.rotation.y = Math.sin(t * (happy ? 14 : 3)) * (happy ? 0.5 : 0.1);
        break;
      case 'cat':
        md.tail.rotation.z = Math.sin(t * 1.5) * 0.3;
        md.tail.rotation.y = Math.sin(t * 0.7) * 0.15;
        break;
      case 'horse':
        md.tail.rotation.z = Math.sin(t * 0.9) * 0.12 + swish * 0.35;
        break;
      case 'cow':
        md.tail.rotation.z = Math.sin(t * 1.1) * 0.18 + swish * 0.6;
        md.tail.rotation.x = -Math.max(0, Math.sin(t * 0.37)) * 0.1;
        break;
      case 'goat':
        md.tail.rotation.z = Math.sin(t * (happy ? 7 : 2)) * (happy ? 0.3 : 0.1);
        break;
      case 'stub':
      case 'pompom':
        md.tail.rotation.z = Math.sin(t * (this.state === 'eat' || this.headDown > 0.5 ? 9 : 2.5)) * 0.25;
        break;
      default:
    }
    if (md.ears.length) {
      const rabbit = this.data.look.earType === 'rabbit';
      md.ears.forEach((e, i) => {
        const rest = e.userData.rest;
        if (!rest) return;
        // Petits mouvements d'oreille : une oreille pivote de temps en temps, les deux se couchent au repos.
        const flick = Math.max(0, Math.sin(t * 1.3 + i * 2.6 + this.phase * 0.02) - 0.9) * 10;
        if (rabbit) {
          e.rotation.x = rest.x + Math.sin(t * 0.8 + i) * 0.1 - lie * 0.6 - flick * 0.25;
          e.rotation.z = rest.z + (e.userData.side ?? 1) * flick * 0.12;
        } else {
          e.rotation.x = rest.x - flick * 0.25 - (this.sleeping ? 0.2 : 0);
          e.rotation.z = rest.z + (e.userData.side ?? 1) * (flick * 0.15 + (this.sleeping ? 0.08 : 0));
        }
      });
    }
  }

  /**
   * Animation du cheval : pas à quatre temps, trot en diagonale, galop à trois temps,
   * genoux et jarrets qui se replient, tête qui balance, oreilles mobiles, queue qui chasse les
   * mouches et report de poids à l'arrêt. Les allures se fondent l'une dans l'autre.
   */
  animateHorse(dt, sad, v, moving) {
    const md = this.model;
    const sp = this.sp;
    const legLen = this.data.look.legLen * (this.data.look.legs ?? 1);
    const t = this.time;
    const k = Math.min(1, dt * 4);
    // Poids de chaque allure (lissés) : 0 = pas, 1 = trot, 2 = galop.
    const want = !moving ? 0 : v > sp.runSpeed * 0.65 ? 2 : v > sp.walkSpeed * 1.45 ? 1 : 0;
    this.gait = (this.gait ?? 0) + (want - (this.gait ?? 0)) * k;
    const g = this.gait;
    const wTrot = Math.max(0, 1 - Math.abs(g - 1));
    const wGallop = Math.max(0, g - 1);
    const wWalk = Math.max(0, 1 - g);
    // Longueur de foulée par allure : la fréquence suit la vitesse, les sabots ne glissent pas.
    const v3 = !!md.horseV3;
    const H = v3 ? md.legs[0].pivot.userData.restY ?? md.legTop : 0;
    const stride = v3
      ? gaitStride('walk', v, H) * wWalk + gaitStride('trot', v, H) * wTrot + gaitStride('gallop', v, H) * wGallop
      : legLen * (1.7 * wWalk + 2.5 * wTrot + 3.7 * wGallop);
    if (moving) this.phase += dt * (v / Math.max(0.3, stride)) * Math.PI * 2;
    const ph = this.phase;
    const amp = moving ? 0.34 * wWalk + 0.46 * wTrot + 0.72 * wGallop : 0;
    // À l'arrêt, le cheval repose un postérieur (pointe du sabot au sol) et en change de temps en temps.
    this.restLeg = this.restLeg ?? 3;
    this.restTimer = (this.restTimer ?? 10 + Math.random() * 20) - dt;
    if (this.restTimer <= 0) {
      this.restLeg = this.restLeg === 2 ? 3 : 2;
      this.restTimer = 12 + Math.random() * 25;
    }
    this.restAmt = (this.restAmt ?? 0) + ((moving || this.sleeping ? 0 : 1) - (this.restAmt ?? 0)) * Math.min(1, dt * 1.5);
    const legs = md.legs;
    // Respiration et embonpoint (plus large quand il est gros ; les membres gardent leur longueur).
    const breathe = Math.sin(t * (this.sleeping ? 1.2 : 2.2)) * 0.012;
    const w = this.data.weight ?? 50;
    const girth = 1 + (w - 50) / 50 * 0.22;
    if (v3 && legs[0].hoof) {
      const gw = (this.gaitW ??= { walk: 0, trot: 0, gallop: 0 });
      gw.walk = wWalk;
      gw.trot = wTrot;
      gw.gallop = wGallop;
      this.horseLegs(dt, gw, stride, v, moving, H);
      md.body.scale.set(girth + breathe, 1 + breathe * 0.4, 1);
      for (const l of legs) {
        l.pivot.scale.set(1 / (girth + breathe), 1 / (1 + breathe * 0.4), 1);
        l.pivot.position.y = (l.pivot.userData.restY ?? l.pivot.position.y) / (1 + breathe * 0.4);
      }
    }
    for (let i = 0; i < legs.length && !(v3 && legs[0].hoof); i++) {
      const l = legs[i];
      const aw = ph + OFF_WALK[i];
      const at = ph + OFF_TROT[i];
      const ag = ph + OFF_GALLOP[i];
      const swing = (Math.sin(aw) * wWalk + Math.sin(at) * wTrot + Math.sin(ag) * wGallop) * amp;
      // Le genou (ou le jarret) se plie quand la patte revient vers l'avant (sabot soulevé).
      const fold = moving
        ? (Math.max(0, -Math.cos(aw)) * wWalk + Math.max(0, -Math.cos(at)) * wTrot + Math.max(0, -Math.cos(ag)) * wGallop) * (0.5 + wGallop * 0.5)
        : 0;
      const rest = i === this.restLeg ? this.restAmt : 0;
      l.pivot.rotation.x = swing * (l.front ? 1 : 1.1) + rest * 0.12;
      if (l.knee) l.knee.rotation.x = (l.front ? fold * 1.1 : -fold * 0.9) - rest * 0.42;
    }
    if (!(v3 && legs[0].hoof)) {
      const bob = moving ? Math.abs(Math.sin(ph * (1 + wTrot))) * (0.012 * wWalk + 0.03 * wTrot + 0.06 * wGallop) : 0;
      md.body.position.y = bob + (this.legLift ?? 0);
      // Au galop, le corps tangue légèrement.
      md.body.rotation.x = Math.sin(ph) * 0.05 * wGallop;
      md.body.scale.set(girth + breathe, 1 + (girth - 1) * 0.4 + breathe, 1);
    }
    // À l'arrêt, le poids passe doucement d'un côté à l'autre.
    md.body.rotation.z = moving ? 0 : Math.sin(t * 0.5) * 0.012 * this.restAmt;

    // Tête : regard qui se promène, balancement au pas et au galop, somnolence, broutage.
    this.doze = (this.doze ?? 0) + ((this.sleeping ? 1 : 0) - (this.doze ?? 0)) * Math.min(1, dt * 1.5);
    const look = Math.sin(t * 0.4) * 0.3 * (moving ? 0.15 : 1);
    md.head.rotation.y = look;
    const baseNeck = this.data.look.neckAngle;
    const grazing = this.state === 'idle' && !this.sleeping && Math.sin(t * 0.3 + this.phase) > 0.2;
    // Cheval réaliste (horseModel.js) : l'encolure descend jusqu'à l'herbe et la tête se met d'aplomb.
    // Brouter : le bout du nez touche l'herbe ; manger à la mangeoire : tête moins basse.
    const reach = !v3 ? 0.92 : this.state === 'eat' ? 1.2 : 1.6;
    const eat = this.state === 'eat' || (grazing && !this.herdCtrl) ? reach + Math.sin(t * 4) * 0.05 : 0;
    this.headDown = (this.headDown ?? 0) + (eat - (this.headDown ?? 0)) * Math.min(1, dt * 2.5);
    const nod = moving ? Math.sin(ph * 2) * 0.05 * wWalk + Math.sin(ph) * 0.12 * wGallop - 0.1 * wGallop : 0;
    md.neck.rotation.x = baseNeck + (sad ? 0.3 : 0) + this.headDown + this.doze * (v3 ? 0.45 : 0.6) + nod;
    // (modèle réaliste : quand l'encolure descend, la tête se redresse pour rester d'aplomb, chanfrein vertical.)
    md.head.rotation.x = (md.head.userData.baseX ??= md.head.rotation.x) + this.headDown * (v3 ? -0.5 : 0.25) - nod * 0.5 + (v3 ? this.doze * 0.15 : 0);

    // Oreilles : elles pivotent vers ce que le cheval écoute, tombent sur le côté quand il somnole.
    md.ears.forEach((e, i) => {
      const b = e.userData.base;
      if (!b) return;
      const s = i === 0 ? 1 : -1;
      const n1 = Math.sin(t * 1.3 + i * 2.1) + Math.sin(t * 0.47 + i);
      e.rotation.x = b.x + n1 * 0.08 - this.doze * 0.25;
      e.rotation.z = b.z - s * (Math.sin(t * 0.9 + i * 1.7) * 0.1 + this.doze * 0.45);
      e.rotation.y = s * Math.sin(t * 0.7 + i * 3) * 0.25 * (1 - this.doze);
    });

    // Queue : balancement, grands coups de fouet de temps en temps, relevée au galop.
    const swish = Math.sin(t * 0.23 + this.phase) > 0.9 ? Math.sin(t * 9) * 0.45 : 0;
    md.tail.rotation.z = Math.sin(t * 0.9) * 0.1 + swish + Math.sin(ph) * 0.06 * wGallop;
    // (modèle réaliste : rotation positive = queue relevée vers l'arrière.)
    const raise = (v3 ? 1 : -1) * (0.35 * wGallop + 0.1 * wTrot);
    md.tail.rotation.x = (md.tail.userData.baseX ?? 0) + raise + Math.sin(ph * 2) * 0.04 * wTrot;
    if (md.tailTip) {
      // Le bas de la queue suit avec un temps de retard (effet de fouet).
      md.tailTip.rotation.z = Math.sin(t * 0.9 - 0.7) * 0.08 + swish * 0.55;
      md.tailTip.rotation.x = 0.25 * wGallop + Math.sin(ph * 2 - 0.8) * 0.05 * (wTrot + wGallop);
    }
    // Les crins volent plus quand il court.
    if (md.hairSway) md.hairSway.value = Math.min(2.5, v * 0.5) + (Math.abs(swish) > 0.2 ? 1 : 0);
  }

  /**
   * Membres du cheval réaliste (src/sim/horseGait.js) : en appui, chaque sabot reste posé au sol et
   * immobile pendant que le corps avance (cinématique inverse épaule/hanche → genou/jarret → sabot) ;
   * en soutien, il se lève et revient vers l'avant. Le dos monte, descend et tangue pour que les sabots
   * posés touchent le sol ; l'épaule glisse avec la jambe. À l'arrêt : pose de repos, un postérieur au
   * repos (pince au sol) de temps en temps.
   */
  horseLegs(dt, w, stride, v, moving, H) {
    const md = this.model;
    const legs = md.legs;
    if (this.gaitModel !== md) {
      this.gaitModel = md;
      this.gaitRigs = legs.map((l) => {
        const p = l.pivot.position.clone();
        l.pivot.userData.restZ = p.z;
        l.pivot.userData.restY = p.y;
        // (on vise le boulet : le sabot, articulé dessous, reste à plat au sol pendant l'appui)
        return legRig(p, p.clone().add(l.knee.position), l.fetlockRest ?? l.hoof, l.front ? -1 : 1);
      });
    }
    this.moveAmt = (this.moveAmt ?? 0) + ((moving ? 1 : 0) - (this.moveAmt ?? 0)) * Math.min(1, dt * 5);
    const m = this.moveAmt;
    this.gaitOut ??= makeGaitFrame();
    const fr = gaitFrame(this.gaitRigs, w, this.phase / (Math.PI * 2), stride, v, H, m, this.gaitOut);
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i];
      const g = fr.legs[i];
      const rest = i === this.restLeg ? this.restAmt : 0;
      l.pivot.position.z = l.pivot.userData.restZ + g.slide;
      l.pivot.rotation.x = rest * 0.12 * (1 - m) + g.a * m;
      l.knee.rotation.x = -rest * 0.42 * (1 - m) + g.b * m;
      if (l.fetlock) {
        // Appui : sabot à plat. Soutien : le boulet se fléchit, le sabot se replie sous le canon.
        const sw = Math.min(1, Math.max(0, g.lift / (0.05 * H)));
        const flat = -(fr.pitch + g.a + g.b);
        const curl = (l.front ? 0.7 : 0.4) * Math.abs(g.b) + 0.15;
        l.fetlock.rotation.x = rest * 0.3 * (1 - m) + (flat * (1 - sw) + curl * sw) * m;
      }
      // Au trot et au galop, les postérieurs passent un peu à l'extérieur des antérieurs.
      l.pivot.rotation.z = l.front ? 0 : l.side * (0.035 * w.trot + 0.06 * w.gallop) * m;
    }
    md.body.position.y = fr.by + (this.legLift ?? 0);
    md.body.rotation.x = fr.pitch;
  }

  /** Animation d'un modèle GLB : clips idle/walk/run pilotés par l'état, tête baissée pour manger. */
  animateGltf(dt, sad) {
    const md = this.model;
    const sp = this.sp;
    const v = this.speed / Math.max(0.3, this.scale);
    const moving = this.speed > 0.05 && this.perch?.phase !== 'on';
    const gallop = this.speed > sp.runSpeed * 0.65;
    const grazing = sp.livestock && this.state === 'idle' && Math.sin(this.time * 0.3 + this.phase) > 0.2;
    const eat = this.state === 'eat' || (grazing && !this.herdCtrl) ? 0.9 + Math.sin(this.time * 4) * 0.06 : 0;
    this.headDown = (this.headDown ?? 0) + (eat - (this.headDown ?? 0)) * Math.min(1, dt * 3);
    md.animate(dt, { moving, gallop, v, sleeping: this.sleeping, headDown: this.headDown, sad, time: this.time });
  }

  dispose() {
    this.disposed = true; // (Game.swapRealHorses / Dogs / Cats : plus la peine de lui donner le modèle réaliste)
    this.scene.remove(this.root);
    this.dropOldModels();
    this.model.dispose?.();
    disposeModel(this.model.root);
    this.label.material.map.dispose();
    this.label.material.dispose();
    this.status.material.dispose();
    this.particles.forEach((s) => s.material.dispose());
  }
}
