// Ce qui prend déjà de la place dans le pays, pour ne rien poser dedans : murs, clôtures, étangs, troncs, buissons,
// rochers et murets des champs, puis ce que la balade y ajoute.

import { SPECIES } from '../models/essences.js';

const CELL = 8; // (m : tout est rangé par cases)
const STEM = { bush: 0.55, spruce: 1.6, cypress: 0.8 }; // (rayon, en parts de la taille de la plante ; un épicéa a des branches jusqu'en bas)
const TRUNK = 0.4; // (les autres arbres : on passe sous leurs branches)
const ROCK = 0.9; // (de même pour un rocher)
const LINE = { every: 0.8, r: 0.35 }; // (m : un muret, une clôture ; un point tous les 80 cm)
const WIDEST = 2.4; // (m : le plus gros de tous)

const isInBox = (c, x, z, margin) => Math.abs(x - c.x) < c.hw + margin && Math.abs(z - c.z) < c.hd + margin;

/** Une ligne des champs [[x, z]] en points serrés. */
const pointsOn = (line) => line.flatMap(([x, z], i) => {
  const [bx, bz] = line[i + 1] ?? [x, z];
  const count = Math.max(1, Math.ceil(Math.hypot(bx - x, bz - z) / LINE.every));
  return Array.from({ length: count }, (_, k) => ({ x: x + ((bx - x) * k) / count, z: z + ((bz - z) * k) / count, r: LINE.r }));
});

/** Les troncs, les buissons, les rochers et les murets du pays : [{ x, z, r }]. */
function standing({ grove, fieldRocks = [], fieldLines = [] }) {
  const solid = [...(grove?.kinds.values() ?? [])].filter(({ species }) => SPECIES[species].form !== 'tuft');
  const plants = solid.flatMap(({ species, trees }) => {
    const stem = STEM[SPECIES[species].form] ?? TRUNK;
    return trees.map((t) => ({ x: t.x, z: t.z, r: stem * t.s }));
  });
  return [...plants, ...fieldRocks.map((s) => ({ x: s.x, z: s.z, r: s.s * ROCK })), ...fieldLines.flatMap(pointsOn)];
}

export class OpenGround {
  constructor(world) {
    this.world = world;
    this.blocks = []; // (ce que la balade ajoute : { x, z, hw, hd })
    this.cells = new Map();
    for (const c of world.colliders) this.keep(c, c.hw, c.hd);
    for (const one of standing(world)) this.keep(one, 0, 0);
    this.isFree = this.isFree.bind(this);
    this.isKept = this.isKept.bind(this);
  }

  /** Range one dans les cases qu'il touche. */
  keep(one, hw, hd) {
    for (let i = Math.floor((one.x - hw) / CELL); i <= Math.floor((one.x + hw) / CELL); i++) {
      for (let j = Math.floor((one.z - hd) / CELL); j <= Math.floor((one.z + hd) / CELL); j++) {
        const key = `${i}:${j}`;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(one);
      }
    }
  }

  /** Une place gardée libre par le pays : autour de ses grands bâtiments, devant une belle vue. */
  isKept(x, z) {
    return this.world.clearZones.some((c) => Math.hypot(x - c.x, z - c.z) < c.r);
  }

  /** Rien de construit ni de planté à moins de margin m de (x, z), et pas d'étang. */
  isFree(x, z, margin) {
    const isHit = (c) => (c.hw === undefined ? Math.hypot(c.x - x, c.z - z) < c.r + margin : isInBox(c, x, z, margin));
    if (this.world.isWater(x, z) || this.blocks.some(isHit)) return false;
    const reach = margin + WIDEST;
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++) {
      for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
        if (this.cells.get(`${i}:${j}`)?.some(isHit)) return false;
      }
    }
    return true;
  }
}
