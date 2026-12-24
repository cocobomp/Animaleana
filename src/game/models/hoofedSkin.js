// La peau d'une vache, d'une chèvre, d'un mouton ou d'un cheval, mesurée pour ses vraies marques (markZones.js) : chacun
// range l'appartenance de ses sommets à sa façon.

import { measureSkin } from './markZones.js';
import { PART } from './horseCoat.js';

const HAS_IT = 0.3;

/** Appartenance [oreille, queue, tête, membres] d'un sommet ; null : corne, mamelle, barbe (ni zone, ni mesure). */
const RUMINANT_PARTS = {
  cow: ({ cowMask: mask, cowPart: part, cowAux: aux }) => (i) => (part.getX(i) > HAS_IT || part.getY(i) > HAS_IT ? null
    : [aux.getX(i), part.getZ(i), mask.getY(i), mask.getZ(i)]),
  goat: ({ goatMask: mask, goatPart: part, goatEar: ear }) => (i) => (Math.max(part.getX(i), part.getY(i), part.getZ(i)) > HAS_IT ? null
    : [ear.getX(i), 0, mask.getY(i), mask.getZ(i)]),
  sheep: ({ sheepMask: mask, sheepEar: ear }) => (i) => [ear.getX(i), 0, mask.getY(i), mask.getZ(i)],
};

/** M : les mesures du gabarit (goatReal, sheepReal, cowReal). */
export function ruminantSkin(species, { attributes }, M) {
  const { bellyY, topY, hipZ, shZ, eyeL } = M;
  return measureSkin({
    rest: attributes.position,
    partAt: RUMINANT_PARTS[species](attributes),
    land: { midX: 0, bellyY, topY, hipZ, shZ, eye: [Math.abs(eyeL.c.x), eyeL.c.y, eyeL.c.z] },
  });
}

/** Le cheval : ses repères se lisent sur sa peau (aplomb des membres, dos et ventre au milieu du tronc). */
export function horseSkin({ attributes }, eyeGeometry) {
  const { position: rest, hPart, hHead } = attributes;
  const isLeg = (part) => part >= PART.leg0 && part <= PART.hoof;
  const partAt = (i) => {
    const part = hPart.getX(i);
    if (part === PART.skin) return null;
    return [part === PART.ear ? 1 : 0, 0, hHead.getX(i), isLeg(part) ? 1 : 0];
  };
  return measureSkin({ rest, partAt, land: { midX: 0, eye: eyeOf(eyeGeometry.attributes.position), ...trunkOf(rest, hPart, isLeg) } });
}

function trunkOf(rest, hPart, isLeg) {
  const points = Array.from({ length: rest.count }, (_, i) => ({ y: rest.getY(i), z: rest.getZ(i), part: hPart.getX(i) }));
  const legs = points.filter((p) => isLeg(p.part));
  const midZ = mean(legs.map((p) => p.z));
  const hipZ = mean(legs.filter((p) => p.z < midZ).map((p) => p.z));
  const shZ = mean(legs.filter((p) => p.z > midZ).map((p) => p.z));
  const waist = points.filter((p) => p.part === PART.body && Math.abs(p.z - midZ) < 0.15 * (shZ - hipZ)).map((p) => p.y);
  return { hipZ, shZ, bellyY: Math.min(...waist), topY: Math.max(...waist) };
}

const mean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);

/** Le milieu de l'œil gauche. */
function eyeOf(position) {
  const left = Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)]).filter(([x]) => x > 0);
  return [0, 1, 2].map((k) => mean(left.map((p) => p[k])));
}
