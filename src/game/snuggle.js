// 🐣 Juste nés : pendant les premières heures, la maman reste couchée dans son nid et ses petits dorment contre elle, le
// nez dans son ventre (Babies.js). Le poulain et le veau sont déjà debout : ils restent sous son flanc (AnimalEntity,
// état « mother »). Leur place est un petit nid à eux : nestStep (nest.js) les y mène et les y couche.

const STANDING = new Set(['horse', 'cow']);
/** Leur place, du premier au dernier (parts de la longueur de la maman) : le long de son ventre, à un pas d'elle. */
const PLACE = { from: 0.04, gap: 0.13, out: 0.21, fan: 0.1 };

/** Cette espèce reste-t-elle couchée avec ses petits après la naissance ? */
export const liesWithBabies = (species) => !STANDING.has(species);

/** La place du petit i (sur n) contre sa maman couchée : { x, z, heading }, le nez vers elle. */
export function snugSpot(mum, i, n) {
  const len = (mum.data.look?.bodyLen ?? 1) * mum.scale;
  const [s, c] = [Math.sin(mum.heading), Math.cos(mum.heading)];
  const ahead = (PLACE.from - i * PLACE.gap) * len;
  const out = PLACE.out * len;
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
    e.nest = { ...snugSpot(mum, i, babies.length), floor: mum.nest.floor, there: false, waited: 0, put() {}, mum: mum.data.id };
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
