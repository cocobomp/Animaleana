// Monter le décor d'une balade : chaque événement a sa vraie chose au bord du chemin (un sac dans un buisson, des racines,
// un ruisseau, un repère, un pique-nique), puis le chemin les relie, balisé d'étape en étape.

import { findRoom, gap, nearestWay, roomyStop } from './findRoom.js';
import { wayRound } from './wayRound.js';

const STAGE = {
  scare: (scenery, e, { way }) => { e.bag = scenery.addBag(e.pos, way(e.pos)); },
  fall: (scenery, e) => scenery.addRoots(e.pos),
  break: (scenery, e) => scenery.addPicnic(e.pos),
  sight(scenery, e, { way }) {
    const target = e.id === 'viewpoint' ? { x: 0, z: 0 } : way(e.pos); // (le banc regarde la ferme)
    scenery.addLandmark(e.id, { x: e.pos.x, z: e.pos.z, turn: Math.atan2(target.x - e.pos.x, target.z - e.pos.z) });
  },
  stream(scenery, e, { legs, events }) {
    const leg = legs[e.leg];
    const others = legs.filter((l) => l !== leg);
    e.pos = scenery.addBrook(leg[0], leg[leg.length - 1], { spots: events.filter((o) => o !== e).map((o) => o.pos), ways: others });
  },
};
/** Ceux par où le chemin passe. */
const ON_THE_WAY = new Set(['fall', 'break', 'stream']);

const signOf = ({ kind }, i) => {
  if (kind === 'lodge') return { picture: 'bed' };
  return kind === 'finish' ? { picture: 'home' } : { label: String(i + 1) };
};

/**
 * Monte la balade de start { x, z } à travers points [{ x, z, kind }] dans scenery (TrailScenery.js). events : [{ type, leg,
 * id, pos }] (leg : l'étape où l'on va ; pos : la place voulue, puis la vraie, là où il y a de la place).
 */
export function stageRide(scenery, { start, points, events }) {
  const { isFree } = scenery.open;
  const drawn = points.map((pt) => (pt.kind === 'marker' ? roomyStop(pt, isFree) : pt));
  const line = [start, ...drawn];
  const legs = drawn.map((pt, i) => wayRound(line[i], pt, isFree));
  const way = (p) => nearestWay(legs.flat(), p);
  // (les ruisseaux en dernier : ils évitent les autres)
  const ordered = events.filter((e) => STAGE[e.type]).sort((e, f) => (e.type === 'stream') - (f.type === 'stream'));
  for (const e of ordered) {
    if (e.type !== 'stream') e.pos = findRoom(e, legs, scenery.open);
    STAGE[e.type](scenery, e, { legs, way, events });
  }
  const stops = drawn.flatMap((pt, i) => {
    const between = events.filter((e) => e.leg === i && ON_THE_WAY.has(e.type)).map((e) => ({ x: e.pos.x, z: e.pos.z }));
    between.sort((p, q) => gap(line[i], p) - gap(line[i], q));
    return [...between, { x: pt.x, z: pt.z, sign: signOf(pt, i) }];
  });
  scenery.addRoute([{ x: start.x, z: start.z, sign: { label: '' } }, ...stops]);
  scenery.finish();
}
