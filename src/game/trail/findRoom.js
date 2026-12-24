// La place de chaque chose d'une balade : la plus proche de celle qu'on voulait, là où rien ne gêne. En voyage, un grand
// bâtiment du pays occupe parfois la place prévue. Fonctions pures (tests/findRoom.test.js).

const RINGS = { every: 1.5, count: 14, sides: 12 }; // (m entre deux ronds de places essayées)
const STOP = { every: 0.75, count: 3, sides: 12, room: 1.7 }; // (m : une balise se valide de plus loin que ça)
const LEG = { every: 1.5, from: 0.14, to: 0.86 }; // (m ; part de l'étape)
/** La place qu'il faut autour de chacun (m) : repère, ou événement. */
const ROOM = { windmill: 4.4, oldTree: 3, viewpoint: 2.6, cairn: 2.4, scare: 1.1, fall: 2.8, break: 2.4 };
const APART = 1.4; // (m entre un repère et le chemin)
const SEEN = 12; // (m : on le photographie sans quitter le chemin)
const GLANCE = { every: 1.2, margin: 0.3 }; // (m ; un mur ou un gros tronc entre les deux le cacherait)

export const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Le point du segment [a, b] le plus près de p. */
function onSegment(p, a, b) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

/** Le point de la ligne d'étapes line le plus près de p. */
export function nearestWay(line, p) {
  return line.slice(1).map((b, i) => onSegment(p, line[i], b)).reduce((best, q) => (gap(p, q) < gap(p, best) ? q : best));
}

/** Les places autour de p, de la plus proche à la plus lointaine. */
function around(p, { every, count, sides }) {
  const rings = Array.from({ length: count }, (_, i) => (i + 1) * every);
  return [p, ...rings.flatMap((r) => Array.from({ length: sides }, (_, k) => {
    const a = (k / sides) * Math.PI * 2 + r;
    return { ...p, x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r };
  }))];
}

/** Où passe le chemin à la balise p : tout contre elle, là où l'on ne frôle ni mur ni arbre. */
export const roomyStop = (p, isFree) => around(p, STOP).find((q) => isFree(q.x, q.z, STOP.room)) ?? p;

/** Les places le long d'une étape (des points), de la plus proche de p à la plus lointaine. */
function alongLeg(p, leg) {
  const total = leg.slice(1).reduce((sum, b, i) => sum + gap(leg[i], b), 0);
  let done = 0;
  const spots = leg.slice(1).flatMap((b, i) => {
    const a = leg[i];
    const length = gap(a, b);
    const dir = Math.atan2(b.x - a.x, b.z - a.z);
    const count = Math.floor(length / LEG.every);
    const list = Array.from({ length: count + 1 }, (_, k) => ({ ...p, x: a.x + Math.sin(dir) * k * LEG.every, z: a.z + Math.cos(dir) * k * LEG.every, dir, part: (done + k * LEG.every) / total }));
    done += length;
    return list;
  });
  const inside = spots.filter(({ part }) => part > LEG.from && part < LEG.to).map(({ part, ...spot }) => spot);
  const isOnIt = gap(p, nearestWay(leg, p)) < LEG.every / 2;
  return [...(isOnIt ? [p] : []), ...inside.sort((q, r) => gap(p, q) - gap(p, r))];
}

/** Rien entre le chemin et p : on le voit en passant. */
function isInSight(p, way, isFree) {
  const count = Math.ceil(gap(p, way) / GLANCE.every);
  return Array.from({ length: count }, (_, i) => i / count).every((t) => isFree(way.x + (p.x - way.x) * t, way.z + (p.z - way.z) * t, GLANCE.margin));
}

/**
 * La place de l'événement { type, id, pos, leg (son étape ; absente : n'importe laquelle) }. legs : le chemin, étape par
 * étape [[{ x, z }]]. land : { isFree(x, z, marge), isKept(x, z) (à éviter si l'on peut) }. Sans place, celle qu'on voulait.
 */
export function findRoom({ type, id, pos, leg }, legs, { isFree, isKept }) {
  const room = ROOM[id ?? type];
  const line = legs.flat();
  const own = legs[leg] ?? line;
  const isOnTheWay = type === 'fall' || type === 'break';
  const isBeside = (p) => {
    const way = nearestWay(own, p);
    return gap(p, nearestWay(line, p)) > room + APART && gap(p, way) < SEEN && isInSight(p, way, isFree);
  };
  const spots = (isOnTheWay ? alongLeg(pos, own) : around(pos, RINGS)).filter((p) => isFree(p.x, p.z, room) && (isOnTheWay || isBeside(p)));
  return spots.find((p) => !isKept(p.x, p.z)) ?? spots[0] ?? pos;
}
