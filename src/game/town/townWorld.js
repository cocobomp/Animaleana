// 🏘️ La petite ville dans le moteur du monde (appelé par World.build quand le lieu est near) : les prés et les
// montagnes autour, le sol pavé, la rue, les bâtiments où l'on entre. Rien de la ferme.

import * as THREE from 'three';

import { lampHalos } from '../ambientLife.js';
import { contactShadows } from '../contactShadows.js';
import { buildInteriors } from '../Interiors.js';
import { mountainRing } from '../models/farHills.js';
import { groundFacades } from '../models/facade.js';
import { hasNatureKit, kitForest } from '../models/natureKit.js';
import { forest } from '../models/nature.js';
import { setNavBlockers } from '../nav.js';
import { signTexture } from '../textures.js';
import { wiltPlants } from '../winterPlants.js';
import { GROUND } from '../World.js';
import { t } from '../../i18n.js';
import { TownBatch } from './townBatch.js';
import { FIR_SPOT, firStar } from './townFir.js';
import { benchTrees, EDGES, FOUNTAIN_AT, onPaving } from './townPlaces.js';
import { townGround } from './townGround.js';
import { hedgeLeaves } from './townHedge.js';
import { buildStreet } from './townStreet.js';
import { fountainWater } from './townWater.js';

const TREES = { near: 58, far: 190, share: 0.6 }; // (m, m, part du nombre d'arbres en qualité basse)
const TREE_CONTACT = 1.7; // ombre au pied d'un arbre (m, à l'échelle 1)
const UNDER_PAVING = 2.6; // (m) : autour des pavés, le terrain (un point tous les 2,5 m) passe dessous
const LAMP_HALO = 1.5; // (m)
const HILLS_AT = 230; // (m)
const HILL_ROCK = 0x8a867c; // (le calcaire clair des Préalpes)
const SIGN = { w: 3.1, h: 0.62, y: 3.62, out: 0.16 };

/** Des arbres dans les prés autour de la ville (jamais dans les rues), et ceux de la place dans leur banc rond. */
function townTrees(world, { season, rng }) {
  const p = world.place;
  const count = world.quality === 'high' ? p.treeCount : Math.round(p.treeCount * TREES.share);
  const out = benchTrees(season).map((tree, i) => ({ ...tree, y: 0, r: i * 2.1 }));
  for (let guard = 0; out.length < count && guard < count * 20; guard++) {
    const a = rng() * Math.PI * 2;
    const r = TREES.near + rng() * (TREES.far - TREES.near);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (onPaving(x, z, 14)) continue;
    out.push({ x, y: world.heightAt(x, z), z, s: 0.8 + rng() * 0.7, r: rng() * Math.PI * 2 });
  }
  return out;
}

/** Les prés, les arbres et les montagnes. */
function countryside(world, g, { season, rng }) {
  const p = world.place;
  g.add(world.makeTerrain(season, rng));
  townGround(world, g);
  const winter = season === 'winter';
  const look = { range: p.range, woods: 'alpine', rim: (x, z) => world.heightAt(x, z), snowable: true, snow: winter, season, winter, meadow: GROUND[p.biome][season] };
  const ring = mountainRing(HILLS_AT, true, HILL_ROCK, rng, look);
  ring.userData.noOccluder = true;
  g.add(ring);
  const trees = townTrees(world, { season, rng });
  const grow = hasNatureKit() ? kitForest : forest;
  g.add(grow(p.trees, trees, season, false, true));
  hedgeLeaves(g, season);
  if (winter) g.add(grow('pine', [FIR_SPOT], season, false, false, { variants: 1 })); // (bien vert : on voit ses boules)
  world.contacts = contactShadows(trees.map((s) => ({ x: s.x, z: s.z, radius: s.s * TREE_CONTACT })), (x, z) => world.heightAt(x, z));
  g.add(world.contacts);
}

/** L'enseigne écrite de la sellerie. */
function tackSign(g, { x, z, face }) {
  const map = signTexture(t('town_tackSign'), '#4a2f22', '#efe3c8');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.w, SIGN.h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
  sign.position.set(x + face * SIGN.out, SIGN.y, z);
  sign.rotation.y = (face * Math.PI) / 2;
  g.add(sign);
}

export function buildTown(world, g, { season, rng }) {
  world.paved = (x, z) => onPaving(x, z, UNDER_PAVING);
  buildInteriors(world, g, false);
  setNavBlockers([]);
  world.footprints = [];
  world.paths = [];
  for (const e of EDGES) world.colliders.push({ ...e, fence: true });
  countryside(world, g, { season, rng });
  world.windowGlow = world.makeWindowGlow(g);
  if (world.windowGlow) g.add(world.windowGlow);
  // (la rue après les fenêtres de l'animalerie : ses vitres, réunies en un maillage, n'ont pas de place à elles)
  const b = new TownBatch();
  const { lamps, tack } = buildStreet(b, world, season);
  b.finish(g);
  tackSign(g, tack);
  const water = fountainWater({ isFrozen: false });
  water.group.position.set(FOUNTAIN_AT.x, 0, FOUNTAIN_AT.z);
  g.add(water.group);
  const glows = season === 'winter' ? [...lamps, firStar()] : lamps;
  const halos = lampHalos(glows.map((l) => ({ ...l, size: LAMP_HALO })));
  g.add(halos);
  world.town = { water, halos, tack };
  wiltPlants(g, season);
  groundFacades(g);
  world.dressForSeason(g);
  world.scene.add(g);
}
