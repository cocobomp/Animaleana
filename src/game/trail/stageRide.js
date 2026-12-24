// Monter le décor d'une balade : chaque événement a sa vraie chose au bord du chemin (un sac dans un buisson, des racines,
// un ruisseau, un repère, un pique-nique), puis le chemin les relie, balisé d'étape en étape.

/** Le point du segment [a, b] le plus près de p. */
function onSegment(p, a, b) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Le point de la ligne d'étapes line le plus près de p : le repère s'y montre de face. */
function nearestWay(line, p) {
  const spots = line.slice(1).map((b, i) => onSegment(p, line[i], b));
  return spots.reduce((best, q) => (gap(p, q) < gap(p, best) ? q : best));
}

const STAGE = {
  scare: (scenery, e, { way }) => { e.bag = scenery.addBag(e.pos, way(e.pos)); },
  fall: (scenery, e) => scenery.addRoots(e.pos),
  break: (scenery, e) => scenery.addPicnic(e.pos),
  sight(scenery, e, { way }) {
    const target = e.id === 'viewpoint' ? { x: 0, z: 0 } : way(e.pos); // (le banc regarde la ferme)
    scenery.addLandmark(e.id, { x: e.pos.x, z: e.pos.z, turn: Math.atan2(target.x - e.pos.x, target.z - e.pos.z) });
  },
  stream(scenery, e, { a, b, events }) {
    e.pos = scenery.addBrook(a, b, events.filter((o) => o !== e).map((o) => o.pos));
  },
};
/** Ceux que le chemin traverse. */
const ON_THE_WAY = new Set(['fall', 'break', 'stream']);

const signOf = ({ kind }, i) => {
  if (kind === 'lodge') return { picture: 'bed' };
  return kind === 'finish' ? { picture: 'home' } : { label: String(i + 1) };
};

/**
 * Monte la balade de start { x, z } à travers points [{ x, z, kind }] dans scenery (TrailScenery.js). events : [{ type, leg,
 * id, pos }] (leg : l'étape où l'on va ; pos change pour un ruisseau : c'est son gué).
 */
export function stageRide(scenery, { start, points, events }) {
  const line = [start, ...points];
  const way = (p) => nearestWay(line, p);
  // (les ruisseaux en dernier : ils évitent les autres)
  const ordered = [...events].sort((e, f) => (e.type === 'stream') - (f.type === 'stream'));
  ordered.forEach((e) => STAGE[e.type]?.(scenery, e, { a: line[e.leg], b: line[e.leg + 1], way, events }));
  const stops = points.flatMap((pt, i) => {
    const between = events.filter((e) => e.leg === i && ON_THE_WAY.has(e.type)).map((e) => ({ x: e.pos.x, z: e.pos.z }));
    between.sort((p, q) => gap(line[i], p) - gap(line[i], q));
    return [...between, { x: pt.x, z: pt.z, sign: signOf(pt, i) }];
  });
  scenery.addRoute([{ x: start.x, z: start.z, sign: { label: '' } }, ...stops]);
  scenery.finish();
}
