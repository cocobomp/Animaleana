// Installations de base de chaque lieu (bergerie, paddock, clapier et son enclos grillagé, niche),
// et à la maison : animalerie, sellerie et maison des animaux. Ajoutées par World.build().
// Les installations de base sont dans leur propre groupe (world.coreGroup) : quand le joueur en déplace
// ou en agrandit une (vue construction), rebuildCores() les refait sans reconstruire tout le lieu.
// Leur place et leur taille viennent de coreLayout.js (enclosure('pen'), enclosure('paddock')…).

import * as THREE from 'three';
import { sheepfold, kennel, hutch, wireFences } from './models/equipment.js';
import { PEN, FIELD } from './AnimalEntity.js';
import { enclosure, fenceColliders } from './nav.js';
import * as B from './models/buildings.js';
import { facadeMaterial } from './models/facade.js';
import { veilFence } from './models/fenceVeil.js';
import { MeshBatch } from './models/shapes.js';
import { coreAt, corePresent } from './coreLayout.js'; // installations déplaçables (vue d'ensemble), présentes ou non
import { tackRoomPos, petHousePos } from '../sim/facilities.js';
import { buildHutchToys } from './showground.js'; // jouets des lapins (activités)

const GATE = 4;

// Sellerie (bâtiment où l'on entre, construit par src/game/Interiors.js) et maison des animaux
// (à la maison seulement). Elles reculent quand on rallonge l'écurie.
export const TACKROOM = { ...tackRoomPos(0) };
export const PETHOUSE = petHousePos(0);

/** Taille de l'écurie (0, 1 ou 2) : place de la sellerie et de la maison des animaux. Appelé avant World.build. */
export function setStableExt(ext) {
  Object.assign(TACKROOM, tackRoomPos(ext));
  Object.assign(PETHOUSE, petHousePos(ext));
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    o.geometry.dispose();
    for (const m of [].concat(o.material)) {
      if (m.map && !m.map.userData?.shared) m.map.dispose();
      if (m.normalMap && !m.normalMap.userData?.shared) m.normalMap.dispose();
      m.dispose();
    }
  });
}

/** Barrière en bois (lisses et poteaux) d'un enclos rectangulaire, ouverte au milieu du côté +z. */
function woodFence(world, group, e, gate) {
  const { x: cx, z: cz } = e;
  const W = e.hw * 2;
  const D = e.hd * 2;
  const plain = { color: 0x8d7355, roughness: 0.9 };
  const rail = veilFence(facadeMaterial('planks', 0x8d8068, { roughness: 0.88, relief: 0.6 }) ?? new THREE.MeshStandardMaterial(plain));
  // (le fil du bois monte le long des poteaux)
  const upright = facadeMaterial('planks', 0x7a6b58, { roughness: 0.9, relief: 0.6, rotate: true });
  const post = upright ? veilFence(upright) : rail;
  const b = new MeshBatch();
  const sides = [
    { x: cx, z: cz - D / 2, len: W, alongX: true },
    { x: cx - W / 2, z: cz, len: D, alongX: false },
    { x: cx + W / 2, z: cz, len: D, alongX: false },
    { x: cx - (W / 4 + gate / 4), z: cz + D / 2, len: W / 2 - gate / 2, alongX: true },
    { x: cx + (W / 4 + gate / 4), z: cz + D / 2, len: W / 2 - gate / 2, alongX: true },
  ];
  for (const s of sides) {
    const y = world.heightAt(s.x, s.z);
    for (const h of [0.45, 0.9]) {
      b.add(new THREE.BoxGeometry(s.alongX ? s.len : 0.06, 0.12, s.alongX ? 0.06 : s.len), rail, [s.x, y + h, s.z]);
    }
    const n = Math.max(2, Math.round(s.len / 2.5) + 1);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5;
      const px = s.alongX ? s.x + k * s.len : s.x;
      const pz = s.alongX ? s.z : s.z + k * s.len;
      const py = world.heightAt(px, pz);
      // (poteaux ronds, taillés en pointe douce, jamais tout à fait de la même hauteur)
      const tall = 1.12 + ((px * 7.3 + pz * 3.1) % 1) * 0.06;
      b.add(new THREE.CylinderGeometry(0.07, 0.08, tall, 8), post, [px, py + tall / 2 - 0.04, pz]);
      b.add(new THREE.ConeGeometry(0.07, 0.05, 8), post, [px, py + tall - 0.015, pz]);
    }
  }
  b.build(group);
}

/** Bergerie : barrière en bois, abri au fond ; on ne passe que par l'ouverture. */
function buildPen({ world, group, deco, tag }) {
  const pe = enclosure('pen');
  woodFence(world, group, pe, GATE);
  deco(sheepfold(), pe.x, pe.z - pe.hd + 2.6);
  const fences = tag('pen', fenceColliders(pe));
  world.colliders.push(...fences);
  world.fences.push(...fences);
  world.interactables.push({ kind: 'pen', x: PEN.gate.x, z: PEN.gate.z - 1, core: 'pen' });
}

/** Paddock : barrière blanche, sable et barre de saut ; abreuvoir et bottes de foin dans les coins. */
function buildPaddock({ world, group, deco, tag }) {
  const pd = enclosure('paddock');
  const base = world.heightAt(pd.x, pd.z);
  // Le modèle est tourné d'un quart de tour (son ouverture regarde vers +x) : (lx, lz) → (x + lz, z - lx).
  const model = B.paddock(pd.hd * 2, pd.hw * 2, (lx, lz) => world.heightAt(pd.x + lz, pd.z - lx) - base);
  model.position.set(pd.x, base, pd.z);
  model.rotation.y = Math.PI / 2;
  group.add(model);
  const x0 = pd.x - pd.hw;
  const z0 = pd.z - pd.hd;
  const z1 = pd.z + pd.hd;
  deco(B.trough(), x0 + 1.5, z0 + 4, Math.PI / 2);
  deco(B.hayBale(), x0 + 1.5, z1 - 4);
  deco(B.hayBale(), x0 + 2, z0 + 1.5, 0.4);
  const fences = tag('paddock', fenceColliders(pd));
  world.colliders.push(...fences);
  world.fences.push(...fences);
  // Obstacles solides : bottes de foin, abreuvoir, barre de saut (franchissable à cheval).
  world.colliders.push(...tag('paddock', [
    { x: x0 + 1.5, z: z1 - 4, hw: 0.7, hd: 0.7, small: true },
    { x: x0 + 2, z: z0 + 1.5, hw: 0.7, hd: 0.7, small: true },
    { x: x0 + 1.5, z: z0 + 4, hw: 0.45, hd: 1, small: true },
    { x: pd.x, z: pd.z - B.jumpOffset(pd.hd * 2), hw: 0.15, hd: 1.7, jump: true }, // (décalée : pas sur le chemin de la porte)
  ]));
  world.interactables.push({ kind: 'paddock', x: pd.x + pd.hw + 1.4, z: pd.z, core: 'paddock' });
}

/** Niche des chiens. */
function buildKennel({ world, deco }) {
  const [kx, kz] = coreAt('kennel', -9, -7);
  deco(kennel(), kx, kz);
  world.colliders.push({ x: kx, z: kz, hw: 0.8, hd: 0.9, small: true, core: 'kennel' });
  world.interactables.push({ kind: 'kennel', x: kx, z: kz + 1.6, core: 'kennel' });
}

/** Clapier (au fond) et son enclos grillagé, avec les jouets des lapins. */
function buildHutch({ world, group, deco, tag }) {
  const hu = enclosure('hutch');
  deco(hutch(), hu.x, hu.z - hu.hd + 0.8);
  group.add(wireFences([
    { x: hu.x, z: hu.z - hu.hd, len: hu.hw * 2, alongX: true },
    { x: hu.x - hu.hw, z: hu.z, len: hu.hd * 2, alongX: false },
    { x: hu.x + hu.hw, z: hu.z, len: hu.hd * 2, alongX: false },
    { x: hu.x - (hu.hw + 0.6) / 2, z: hu.z + hu.hd, len: hu.hw - 0.6, alongX: true },
    { x: hu.x + (hu.hw + 0.6) / 2, z: hu.z + hu.hd, len: hu.hw - 0.6, alongX: true },
  ], (x, z) => world.heightAt(x, z)));
  buildHutchToys(world, group);
  world.colliders.push(...tag('hutch', fenceColliders(hu)));
  world.interactables.push({ kind: 'hutch', x: hu.x, z: hu.z + hu.hd + 1, core: 'hutch' });
}

const CORE_BUILDERS = { pen: buildPen, paddock: buildPaddock, kennel: buildKennel, hutch: buildHutch };

/**
 * Les installations de base (dans un groupe à part, world.coreGroup) : seulement celles des élevages de la ferme
 * (corePresent, src/game/coreLayout.js). Leurs colliders, barrières et portes portent core: id, pour que
 * rebuildCores() les retrouve.
 */
export function buildCores(world, parent) {
  const group = new THREE.Group();
  group.userData.cores = true;
  parent.add(group);
  world.coreGroup = group;
  world.fences = world.fences ?? [];
  world.hutchToys = {};
  const tools = {
    world,
    group,
    tag: (id, list) => list.map((c) => ({ ...c, core: id })),
    deco: (obj, x, z, ry = 0) => {
      obj.position.set(x, world.heightAt(x, z), z);
      obj.rotation.y = ry;
      group.add(obj);
    },
  };
  for (const [id, build] of Object.entries(CORE_BUILDERS)) if (corePresent(id)) build(tools);
  // Ni arbre ni rocher à leur place, même absentes : elle leur est gardée (elles arrivent avec leur élevage).
  const [kx, kz] = coreAt('kennel', -9, -7);
  world.clearZones.push({ x: kx, z: kz, r: 2.5 }, { x: PEN.gate.x, z: PEN.gate.z + 6, r: 6 });
  for (const id of ['hutch', 'pen']) {
    const e = enclosure(id);
    world.clearZones.push({ x: e.x, z: e.z, r: Math.hypot(e.hw, e.hd) + 1 });
  }
}

/** Refait les installations de base (déplacées ou agrandies) sans reconstruire le reste du lieu. */
export function rebuildCores(world) {
  if (world.coreGroup) {
    world.coreGroup.parent?.remove(world.coreGroup);
    disposeGroup(world.coreGroup);
  }
  world.colliders = world.colliders.filter((c) => !c.core);
  world.interactables = world.interactables.filter((i) => !i.core);
  world.fences = (world.fences ?? []).filter((f) => !f.core);
  buildCores(world, world.group);
}

export function buildFarm(world, group, isHome = false) {
  buildCores(world, group);

  // Animalerie (à la maison) : on y choisit et on y achète son animal. Elle, la sellerie et la maison des animaux
  // (on y range chiens, chats et lapins pour la nuit) sont des bâtiments où l'on entre : src/game/Interiors.js.
  // Leurs portes restent ici, à leur place.
  if (isHome) {
    world.interactables.push({ kind: 'petshop', x: 18 - 4.9, z: -20 });
    world.petHouse = corePresent('pethouse') ? PETHOUSE : null;
    if (world.petHouse) world.interactables.push({ kind: 'pethouse', ...PETHOUSE.door });
    world.clearZones.push({ x: TACKROOM.x, z: TACKROOM.z, r: 6 }, { x: PETHOUSE.x, z: PETHOUSE.z, r: 5.5 });
  } else {
    world.petHouse = null;
  }
  world.clearZones.push({ x: FIELD.x, z: FIELD.z, r: FIELD.r + 3 });
}
