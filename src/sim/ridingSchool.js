// 🧑‍🏫 Donner des cours d'équitation : l'enfant est la monitrice (ou le moniteur). Des élèves viennent à la ferme ;
// on choisit pour chacun un cheval ou un poney calme à sa taille, on le prépare (pansage, sellage), puis dans la
// carrière on donne des consignes simples (au pas, au trot, on s'arrête, on tourne) au bon moment. L'élève
// progresse (niveaux 1 à 5), paie le cours, et revient la fois suivante.
// Logique pure (tests/ridingSchool.test.js). 3D : src/game/RidingSchool.js ; fiche : src/ui/ridingSchool.js.
//
// Dans le profil (complété pour les vieilles parties par rsState) :
//   profile.ridingSchool = {
//     students: [],    // { id, name, sex, height: 'small' | 'tall', level, progress, lessons }
//     waiting: null,   // l'élève qui attend son cours (id)
//     nextVisitAt: 0,  // horloge (minutes de jeu) à partir de laquelle un élève peut venir
//     history: [],     // cours donnés { day, student, horse, stars, pay, tip }
//   }

import { horseFit, wornOfType, RIDER_NAMES } from './trailGuide.js';
import { uid } from './rng.js';

export const SCHOOL = {
  minPlayerLevel: 2, // niveau de la joueuse pour donner des cours
  openFrom: 9, // les élèves viennent entre 9 h et 17 h (et jamais la nuit)
  openTo: 17,
  visitGapHours: 5, // heures de jeu entre deux élèves
  maxStudents: 6,
  returnChance: 0.65, // un ancien élève revient plutôt qu'un nouveau n'arrive
  smallChance: 0.55, // part des petits (sur un poney)
  maxLevel: 5,
  levelProgress: 100,
  progressPerStar: 12,
  basePay: 15,
  payPerLevel: 4,
  tip: 5,
  groomedAt: 60, // propre assez pour un cours (besoin « pansage »)
  perfectWindow: 0.8, // m du repère : consigne parfaite
  goodWindow: 2.2, // m : bien
  firstOrders: 4, // consignes au niveau 1, une de plus par niveau
  maxOrders: 8,
  historyMax: 30,
  medium: 3, // à partir du niveau 3, l'élève monte comme un cavalier moyen (chevaux un peu plus vifs)
};

/** Les consignes (un gros bouton chacune). */
export const ORDERS = ['walk', 'trot', 'halt', 'turn'];
const ORDERS_AT = { 1: ['walk', 'halt', 'turn'], 2: ORDERS };

export const ordersFor = (level) => (level >= 2 ? ORDERS_AT[2] : ORDERS_AT[1]);

export function defaultRidingSchool() {
  return { students: [], waiting: null, nextVisitAt: 0, history: [] };
}

/** L'école d'équitation de la partie (créée ou complétée pour une vieille partie). */
export function rsState(p) {
  if (!p.ridingSchool) p.ridingSchool = defaultRidingSchool();
  else for (const [k, v] of Object.entries(defaultRidingSchool())) if (p.ridingSchool[k] === undefined) p.ridingSchool[k] = v;
  return p.ridingSchool;
}

export const studentOf = (p, id) => rsState(p).students.find((s) => s.id === id) ?? null;
export const waitingStudent = (p) => studentOf(p, rsState(p).waiting);

/** Un nouvel élève (niveau 1). */
export function makeStudent(rng = Math.random) {
  const [name, sex] = RIDER_NAMES[Math.floor(rng() * RIDER_NAMES.length)];
  return { id: uid(), name, sex, height: rng() < SCHOOL.smallChance ? 'small' : 'tall', level: 1, progress: 0, lessons: 0 };
}

/** Un élève peut-il arriver maintenant ? (le jour, aux heures du club, personne n'attend déjà) */
export function visitDue(p, { clock, hour, night }) {
  const st = rsState(p);
  if (st.waiting || night) return false;
  if (hour < SCHOOL.openFrom || hour >= SCHOOL.openTo) return false;
  return clock >= st.nextVisitAt;
}

/** L'élève qui arrive : un ancien qui revient, ou un nouveau (s'il reste de la place). Il attend son cours. */
export function nextVisitor(p, rng = Math.random) {
  const st = rsState(p);
  const known = st.students.filter((s) => s.lessons > 0);
  const full = st.students.length >= SCHOOL.maxStudents;
  let s = null;
  if (known.length && (full || rng() < SCHOOL.returnChance)) s = known[Math.floor(rng() * known.length)];
  else if (full) s = st.students[Math.floor(rng() * st.students.length)];
  else {
    s = makeStudent(rng);
    st.students.push(s);
  }
  st.waiting = s.id;
  return s;
}

/** L'élève repart sans cours (on a dit non, ou on part en voyage) ; le prochain viendra plus tard. */
export function sendAway(p, clock) {
  const st = rsState(p);
  st.waiting = null;
  st.nextVisitAt = clock + SCHOOL.visitGapHours * 60;
}

/** L'élève vu comme un cavalier (règles du guide de randonnée, src/sim/trailGuide.js horseFit). */
export function studentRider(s) {
  return { weight: s.height === 'small' ? 'child' : 'adult', level: s.level >= SCHOOL.medium ? 'medium' : 'beginner' };
}

/** Ce cheval convient-il à cet élève ? { ok, reason, score } (calme, à sa taille, ni fatigué ni malade). */
export const lessonHorseFit = (horse, s) => horseFit(horse, studentRider(s));

/** Est-il prêt pour le cours ? Pansé, et sellé (selle et filet à sa taille). */
export function lessonPrep(horse) {
  const groomed = (horse.needs?.grooming ?? 0) >= SCHOOL.groomedAt;
  const fits = (type) => !!wornOfType(horse, type)?.fits;
  const saddled = fits('saddle') && fits('bridle');
  return { groomed, saddled, ready: groomed && saddled };
}

/** Les consignes du cours : on commence au pas ; jamais deux fois la même de suite ; après un arrêt, on repart au pas. */
export function lessonPlan(s, rng = Math.random) {
  const n = Math.min(SCHOOL.maxOrders, SCHOOL.firstOrders + s.level - 1);
  const pool = ordersFor(s.level);
  const plan = ['walk'];
  while (plan.length < n) {
    const last = plan[plan.length - 1];
    if (last === 'halt') {
      plan.push('walk');
      continue;
    }
    const choices = pool.filter((o) => o !== last);
    plan.push(choices[Math.floor(rng() * choices.length)]);
  }
  return plan;
}

/** La consigne donnée : 'perfect' | 'good' | 'miss' | 'wrong' (dist : mètres entre le cheval et le repère). */
export function judgeOrder(want, pressed, dist) {
  if (pressed !== want) return 'wrong';
  const d = Math.abs(dist);
  if (d <= SCHOOL.perfectWindow) return 'perfect';
  if (d <= SCHOOL.goodWindow) return 'good';
  return 'miss';
}

const POINTS = { perfect: 1, good: 0.7, miss: 0, wrong: 0 };
const THREE_STARS = 0.85;
const TWO_STARS = 0.5;

/** Les étoiles du cours (1 à 3). */
export function lessonStars(results) {
  if (!results.length) return 1;
  const score = results.reduce((sum, r) => sum + (POINTS[r] ?? 0), 0) / results.length;
  if (score >= THREE_STARS) return 3;
  if (score >= TWO_STARS) return 2;
  return 1;
}

/** Ce que paie l'élève : un peu plus à chaque niveau ; un pourboire pour un cours à 3 étoiles. */
export function lessonPay(s, stars) {
  return { pay: SCHOOL.basePay + SCHOOL.payPerLevel * (s.level - 1), tip: stars >= 3 ? SCHOOL.tip : 0 };
}

/**
 * Fin du cours : l'élève progresse (et monte peut-être de niveau), paie, et repart. earn : verse l'argent (le jeu).
 * Renvoie { pay, tip, levelUp, level }.
 */
export function applyLesson(p, studentId, { stars, horseId = null }, { day = 1, clock = 0, earn = () => {} } = {}) {
  const st = rsState(p);
  const s = studentOf(p, studentId);
  if (!s) return null;
  const { pay, tip } = lessonPay(s, stars);
  earn(pay + tip);
  s.lessons += 1;
  let levelUp = false;
  if (s.level < SCHOOL.maxLevel) {
    s.progress += stars * SCHOOL.progressPerStar;
    if (s.progress >= SCHOOL.levelProgress) {
      s.progress -= SCHOOL.levelProgress;
      s.level += 1;
      levelUp = true;
    }
  }
  if (s.level >= SCHOOL.maxLevel) s.progress = 0;
  st.history.unshift({ day, student: s.id, horse: horseId, stars, pay, tip });
  st.history.length = Math.min(st.history.length, SCHOOL.historyMax);
  sendAway(p, clock);
  return { pay, tip, levelUp, level: s.level };
}

/**
 * Le résultat d'une consigne : celle donnée au bon moment (judged : 'perfect' | 'good' | 'miss'), moins bien si on a
 * appuyé trop tôt ou sur le mauvais bouton avant (flags : { early, wrong }).
 */
export function finalResult(judged, { early = false, wrong = false } = {}) {
  if (judged === 'perfect' && (early || wrong)) return 'good';
  return judged;
}

// ---------------------------------------------------------------- la piste de la carrière

/**
 * La piste : un stade (deux lignes droites de 2L, deux demi-cercles de rayon r) autour du centre de la carrière.
 * Renvoie le point à la distance s (m, comptée le long de la piste, dans le sens des aiguilles d'une montre vue d'en
 * haut) : { x, z, heading } (relatif au centre ; heading : la direction de la marche, comme AnimalEntity.heading).
 */
export function trackAt(s, { L, r }) {
  const P = trackLength({ L, r });
  let u = ((s % P) + P) % P;
  const arc = Math.PI * r;
  if (u < 2 * L) return { x: -L + u, z: r, heading: Math.PI / 2 };
  u -= 2 * L;
  if (u < arc) {
    const a = u / r;
    return { x: L + r * Math.sin(a), z: r * Math.cos(a), heading: Math.PI / 2 + a };
  }
  u -= arc;
  if (u < 2 * L) return { x: L - u, z: -r, heading: -Math.PI / 2 };
  u -= 2 * L;
  const a = u / r;
  return { x: -L - r * Math.sin(a), z: -r * Math.cos(a), heading: -Math.PI / 2 + a };
}

export const trackLength = ({ L, r }) => 4 * L + 2 * Math.PI * r;
