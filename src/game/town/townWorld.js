// 🏘️ La petite ville dans le moteur du monde (appelé par World.build quand le lieu est near) : les prés et les
// montagnes autour, le sol pavé, les bâtiments où l'on entre. Rien de la ferme.

import * as THREE from 'three';

import { contactShadows } from '../contactShadows.js';
import { buildInteriors } from '../Interiors.js';
import { mountainRing } from '../models/farHills.js';
import { groundFacades } from '../models/facade.js';
import { hasNatureKit, kitForest } from '../models/natureKit.js';
import { forest } from '../models/nature.js';
import { setNavBlockers } from '../nav.js';
import { GROUND } from '../World.js';
import { onPaving } from './townPlaces.js';
import { townGround } from './townGround.js';

const TREES = { near: 58, far: 190, share: 0.6 }; // (m, m, part du nombre d'arbres en qualité basse)
const TREE_CONTACT = 1.7; // ombre au pied d'un arbre (m, à l'échelle 1)
const UNDER_PAVING = 2.6; // (m) : autour des pavés, le terrain (un point tous les 2,5 m) passe dessous

/** Des arbres dans les prés autour de la ville (jamais dans les rues). */
function meadowTrees(world, rng) {
  const p = world.place;
  const count = world.quality === 'high' ? p.treeCount : Math.round(p.treeCount * TREES.share);
  const out = [];
  for (let guard = 0; out.length < count && guard < count * 20; guard++) {
    const a = rng() * Math.PI * 2;
    const r = TREES.near + rng() * (TREES.far - TREES.near);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (onPaving(x, z, 4)) continue;
    out.push({ x, y: world.heightAt(x, z), z, s: 0.8 + rng() * 0.7, r: rng() * Math.PI * 2 });
  }
  return out;
}

export function buildTown(world, g, { season, rng }) {
  const p = world.place;
  world.paved = (x, z) => onPaving(x, z, UNDER_PAVING);
  buildInteriors(world, g, false);
  setNavBlockers([]);
  world.footprints = [];
  world.paths = [];
  g.add(world.makeTerrain(season, rng));
  townGround(world, g);
  const winter = season === 'winter';
  const ring = mountainRing(230, true, 0x77716b, rng, { snowable: true, snow: winter, season, winter, meadow: GROUND[p.biome][season] });
  ring.userData.noOccluder = true;
  g.add(ring);
  const trees = meadowTrees(world, rng);
  g.add((hasNatureKit() ? kitForest : forest)(p.trees, trees, season, false, true));
  world.contacts = contactShadows(trees.map((s) => ({ x: s.x, z: s.z, radius: s.s * TREE_CONTACT })), (x, z) => world.heightAt(x, z));
  g.add(world.contacts);
  world.windowGlow = world.makeWindowGlow(g);
  if (world.windowGlow) g.add(world.windowGlow);
  groundFacades(g);
  world.dressForSeason(g);
  world.scene.add(g);
}
