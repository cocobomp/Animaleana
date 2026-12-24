// 🚶 Quelqu'un qui arrive à la ferme (un client, les visiteurs d'une balade) : il suit le chemin (src/game/nav.js) en
// trottinant, puis finit au pas, comme on arrive chez quelqu'un. Avant, il courait presque jusqu'à la joueuse.
import { navTarget } from './nav.js';

/** Où les visiteurs d'une balade attendent : devant l'écurie, ou devant le gîte ; côte à côte, par rangs de trois (m). */
const WAIT_SPOT = { home: { x: -10, z: -9 }, away: { x: 4, z: -8 } };
const ROW = { size: 3, side: 1.3, back: 1.2 };
/** Ils arrivent du fond du pré (m, depuis leur place). */
const FROM = { x: 6, z: -26 };

/** Le chemin du visiteur i d'une balade : { from, to } (m). */
export function visitorWay(i, isHome) {
  const spot = isHome ? WAIT_SPOT.home : WAIT_SPOT.away;
  const to = { x: spot.x + ((i % ROW.size) - 1) * ROW.side, z: spot.z - Math.floor(i / ROW.size) * ROW.back };
  return { from: { x: to.x + FROM.x, z: to.z + FROM.z }, to };
}

/** Les derniers mètres (m) se font au pas (m/s). */
const LAST = { metres: 10, pace: 1.4 };
/** Il tourne (rad/s) et change d'allure (1/s) sans à-coup ; sa place (m) contre les murs. */
const TURN = 5.5;
const EASE = 6;
const RADIUS = 0.35;

/**
 * Avance who ({ position, heading, speed }) vers goal pendant dt ; goal absent : il s'arrête.
 * run : son allure de loin (m/s) ; beyond : ce qu'il lui restera à marcher après goal (m).
 */
export function walkStep(who, goal, { dt, world, run, beyond = 0 }) {
  const { position: p } = who;
  let want = 0;
  if (goal) {
    const way = navTarget(p, goal);
    const diff = Math.atan2(way.x - p.x, way.z - p.z) - who.heading;
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
    who.heading += Math.sign(turn) * Math.min(Math.abs(turn), dt * TURN);
    want = Math.hypot(goal.x - p.x, goal.z - p.z) + beyond > LAST.metres ? run : LAST.pace;
  }
  who.speed += (want - who.speed) * Math.min(1, dt * EASE);
  if (who.speed <= 0.02) return;
  const from = { x: p.x, z: p.z };
  p.x += Math.sin(who.heading) * who.speed * dt;
  p.z += Math.cos(who.heading) * who.speed * dt;
  world.resolveCollisions(p, RADIUS, { from });
}
