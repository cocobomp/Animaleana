// Le meilleur ruisseau pour une étape : on essaie chaque gué possible, l'eau venant de gauche puis de droite, et on garde
// celui où le chemin est plat et où elle court le plus loin sans flotter au-dessus du terrain. Fonction pure (tests/brookPath.test.js).

import { brookLevel } from './brookLevel.js';
import { brookPath, fords } from './brookPath.js';

const SLOPE = 2.4; // (ce que coûte un gué en pente, par m/m)
const PROBE = 1.5; // (m avant et après le gué)
const LONG = 60; // (m : au-delà, plus long ne vaut pas mieux)
const SHORT = 0.00016; // (ce que coûte ce qui lui manque, par m² : très court, c'est une flaque)
const MARGIN = 2.2; // (m libres autour du gué)
const CLOSED = 1; // (ce que coûte un gué barré par un arbre)
const APART = 9; // (m entre le gué et ce qu'il y a d'autre à voir sur l'étape)

/** Combien ce ruisseau est loin d'être naturel (0 : parfait). */
function flaws({ heightAt, isFree }, ford, rows) {
  const [before, after] = [-PROBE, PROBE].map((d) => heightAt(ford.x + Math.sin(ford.dir) * d, ford.z + Math.cos(ford.dir) * d));
  const float = Math.max(...rows.map((r) => r.level - heightAt(r.x, r.z)));
  const missing = Math.max(0, LONG - rows[rows.length - 1].s);
  return float + (Math.abs(after - before) / (2 * PROBE)) * SLOPE + missing * missing * SHORT + (isFree(ford.x, ford.z, MARGIN) ? 0 : CLOSED);
}

/** Les gués possibles loin des places avoid ; tous, s'il n'en reste aucun. */
function openFords(a, b, avoid) {
  const all = fords(a, b);
  const open = all.filter((f) => avoid.every((p) => Math.hypot(p.x - f.x, p.z - f.z) > APART));
  return open.length ? open : all;
}

/**
 * Le ruisseau qui coupe l'étape a → b : { ford { x, z, dir }, rows (brookLevel.js) }.
 * land : { heightAt(x, z), isFree(x, z, marge) } ; avoid [{ x, z }] : le gué n'est pas à côté.
 */
export function brookCourse(land, a, b, avoid = []) {
  return openFords(a, b, avoid)
    .flatMap((ford) => [-1, 1].map((source) => {
      const rows = brookLevel(brookPath(land, ford, source), land.heightAt);
      return { ford, rows, cost: flaws(land, ford, rows) };
    }))
    .reduce((best, one) => (one.cost < best.cost ? one : best));
}
