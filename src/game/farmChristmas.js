// 🎄 Noël à la ferme (du 1er décembre aux Rois : src/sim/christmas.js) : un sapin décoré devant la maison, des lumières le
// long du toit et une couronne sur la porte. Rien à faire ni à ranger : tout s'en va tout seul.

import * as THREE from 'three';

import { lampHalos } from './ambientLife.js';
import { dressFir, firSpot, starSpot } from './models/christmasFir.js';
import { bulb } from './models/christmasLights.js';
import { doorWreath } from './models/doorWreath.js';
import { hasNatureKit, kitForest } from './models/natureKit.js';
import { forest } from './models/nature.js';
import { plainMaterials, TownBatch } from './town/townBatch.js';

const FIR = { lx: 2.15, out: 1.8, s: 0.46, room: 0.8 }; // (à droite de la porte, devant la maison)
const EAVES = { below: 0.36, out: 0.6, over: 0.4, hooks: 7, perSpan: 5, sag: 0.13, cord: 0x26352a }; // (sous la gouttière)
const DOOR = { x: 0.78, y: 1.66, z: 0.04 }; // (repère du battant)
const WARM = 0xffc873;
const GLOW = { day: 0.75, night: 2.3 }; // (allumées même le jour : on les voit dans la neige)
const HALO = { star: 1.5, bulb: 0.55, opacity: 0.6 };
const NIGHT_FALLS = 0.03;

function materials() {
  const M = plainMaterials();
  const glass = new THREE.MeshStandardMaterial({ color: 0xf2e2c0, roughness: 0.3, emissive: WARM, emissiveIntensity: GLOW.day });
  return { ...M, planks: M.paint, glass };
}

/** Les ampoules le long du toit, d'un crochet à l'autre (repère de la maison) ; renvoie leurs places. */
function eavesLights(b, { w, d, h }) {
  const half = w / 2 + EAVES.over;
  const span = (half * 2) / (EAVES.hooks - 1);
  const at = (i) => {
    const t = i / EAVES.perSpan;
    return [-half + t * span, h - EAVES.below - EAVES.sag * 4 * (t % 1) * (1 - (t % 1)), d / 2 + EAVES.out];
  };
  const spots = Array.from({ length: (EAVES.hooks - 1) * EAVES.perSpan + 1 }, (_, i) => at(i));
  spots.forEach((p, i) => {
    if (i) b.rod('paint', spots[i - 1], p, 0.008, EAVES.cord, 3);
    bulb(b, p[0], p[1] - 0.05, p[2]);
  });
  return spots;
}

/** Le sapin, son bac et ses paquets : { group, star (la place de l'étoile) }. */
function firTree(M, at, season) {
  const group = new THREE.Group();
  const grow = hasNatureKit() ? kitForest : forest;
  group.add(grow('pine', [firSpot(at)], season, false, false, { variants: 1 }));
  const b = new TownBatch(M);
  dressFir(b, at);
  b.finish(group);
  const top = starSpot(at.s);
  return { group, star: { x: at.x + top.x, y: at.y + top.y, z: at.z + top.z } };
}

/** Décore la maison de world (dans group). Renvoie { update(nuit 0–1, dehors) }, ou null s'il n'y a pas de maison. */
export function addFarmChristmas(world, group, season) {
  const { house } = world.interiors ?? {};
  if (!house) return null;
  const M = materials();
  const onHouse = (lx, y, lz) => ({ x: house.x + lx * house.c + lz * house.s, y, z: house.z - lx * house.s + lz * house.c });
  const eaves = new TownBatch(M);
  const spots = eavesLights(eaves, { w: house.w, d: house.d, h: house.model.inside.h });
  eaves.finish(house.model.upper); // (cachées avec le toit quand on est dans la maison)
  const wreath = new TownBatch(M);
  wreath.local([DOOR.x, DOOR.y, DOOR.z], 0, () => doorWreath(wreath));
  wreath.finish(house.model.doorHinge);

  const foot = onHouse(FIR.lx, 0, house.d / 2 + FIR.out);
  const fir = firTree(M, { ...foot, y: world.heightAt(foot.x, foot.z), s: FIR.s }, season);
  world.colliders.push({ x: foot.x, z: foot.z, hw: FIR.room, hd: FIR.room, small: true });
  const floor = house.model.group.position.y;
  const halos = lampHalos([
    { ...fir.star, size: HALO.star },
    ...spots.map(([lx, y, lz]) => ({ ...onHouse(lx, floor + y - 0.05, lz + 0.05), size: HALO.bulb })),
  ]);
  group.add(fir.group, halos);
  return {
    update(night, isOutside) {
      fir.group.visible = isOutside; // (il cacherait la pièce vue en coupe)
      halos.visible = isOutside && night > NIGHT_FALLS;
      halos.material.uniforms.uOpacity.value = night * HALO.opacity;
      M.glass.emissiveIntensity = GLOW.day + (GLOW.night - GLOW.day) * night;
    },
  };
}
