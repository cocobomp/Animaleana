// 🐣 Juste nés : pendant les premières heures, la maman reste couchée dans son nid et ses petits dorment contre elle, le
// nez dans son ventre (Babies.js). Le poulain et le veau sont déjà debout : ils restent sous son flanc (AnimalEntity,
// état « mother »). Leur place est un petit nid à eux : nestStep (nest.js) les y mène et les y couche.

const STANDING = new Set(['horse', 'cow']);
/**
 * Leur place, du premier au dernier : le long de son ventre (parts de la longueur de la maman ; ahead : plus loin vers
 * l'avant pour chaque petit au-delà de trois), le nez dans son poil (nose : part de leur longueur à eux), en éventail.
 */
const PLACE = { from: 0.04, gap: 0.13, ahead: 0.07, side: 0.15, nose: 0.65, fan: 0.1 };
const FEW = 3;

/** Cette espèce reste-t-elle couchée avec ses petits après la naissance ? */
export const liesWithBabies = (species) => !STANDING.has(species);

const lengthOf = (e) => (e.data.look?.bodyLen ?? 1) * e.scale;

/** La place du petit baby (le i-ème sur n) contre sa maman couchée : { x, z, heading }, le nez vers elle. */
export function snugSpot(mum, baby, { i, n }) {
  const len = lengthOf(mum);
  const [s, c] = [Math.sin(mum.heading), Math.cos(mum.heading)];
  const ahead = (PLACE.from + Math.max(0, n - FEW) * PLACE.ahead - i * PLACE.gap) * len;
  const out = PLACE.side * len + PLACE.nose * lengthOf(baby);
  return {
    x: mum.position.x + s * ahead + c * out,
    z: mum.position.z + c * ahead - s * out,
    heading: mum.heading - Math.PI / 2 + (i - (n - 1) / 2) * PLACE.fan,
  };
}

/** Ses petits viennent se coucher contre elle, une fois qu'elle est couchée. */
export function snuggleUp(mum, babies) {
  if (!mum?.nest?.there) return;
  babies.forEach((e, i) => {
    if (e.nest) return;
    e.nest = { ...snugSpot(mum, e, { i, n: babies.length }), floor: mum.nest.floor, there: false, waited: 0, put() {}, mum: mum.data.id };
  });
}

/** La maman se lève : ils se réveillent et la suivent. */
export function wakeUp(entities, mumId) {
  for (const e of entities) {
    if (e.nest?.mum !== mumId) continue;
    e.nest = null;
    if (e.posing === 'down') e.posing = null;
  }
}
