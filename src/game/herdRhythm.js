// Le rythme d'une bête au pré (cheval, vache, mouton, chèvre). Livrée à elle-même, elle passe l'essentiel de son temps à
// brouter en avançant de quelques pas, la tête dans l'herbe, et marche plus loin de temps en temps ; couchée, elle reste
// couchée un bon moment. Avant, elle traversait l'enclos tête haute toutes les cinq secondes, comme un jouet mécanique,
// et broutait toujours le même brin. AnimalEntity.decide demande ici ce qu'elle fait quand une pause se termine.

const GRAZERS = ['horse', 'cow', 'sheep', 'goat'];
/** Part des pauses qui finissent par quelques pas dans l'herbe plutôt que par une promenade. */
const SHARE = 0.7;
/** Longueur d'une avancée (m, bête de taille 1) et écart de cap (rad). */
const REACH = [1.1, 2.6];
const ARC = 0.7;
/** Allure d'une bête qui broute en marchant, en part de son pas. */
export const GRAZE_PACE = 0.42;
/** Temps passé à brouter sur place entre deux avancées, et couchée avant d'y repenser (s). */
const PAUSE = [4, 11];
const LYING = [5, 9];
/** Temps donné à une avancée (s) : au-delà, elle est gênée, elle s'arrête là. */
const STEP_MAX = 9;

const between = ([a, b], random) => a + random() * (b - a);

/** (x, z) est-il dans la zone de vie h (rectangle d'un enclos ou cercle) ? */
function isInHome(h, x, z) {
  if (!h) return false;
  return h.hw ? Math.abs(x - h.x) < h.hw && Math.abs(z - h.z) < h.hd : Math.hypot(x - h.x, z - h.z) < h.r;
}

/** L'entité est-elle en train d'avancer en broutant ? (Sa cible est encore celle de l'avancée : rien ne l'a appelée.) */
export const isGrazeStepping = (e) => e.state === 'walk' && !!e.grazeTo && e.grazeTo.x === e.target.x && e.grazeTo.z === e.target.z;

/** Garde-t-elle la tête dans l'herbe à l'arrêt (entre deux avancées) ? */
export const isGrazingOn = (e) => (e.time ?? 0) < (e.grazeUntil ?? 0);

/** Elle s'arrête et broute sur place un moment. */
export function grazeHere(e, random = Math.random) {
  e.state = 'idle';
  e.timer = between(PAUSE, random);
  e.grazeUntil = e.time + e.timer;
}

/**
 * Fin d'une pause : elle reste couchée, ou avance de quelques pas en broutant (vers le milieu de son pré si elle est au
 * bord). Renvoie false s'il vaut mieux une vraie promenade.
 */
export function grazeOn(e, random = Math.random) {
  if (!GRAZERS.includes(e.data.species) || e.stage === 'baby' || e.data.stalled) return false;
  if (e.lie >= 1) {
    e.timer = between(LYING, random);
    return true;
  }
  if (random() > SHARE) return false;
  const home = e.home;
  const p = e.root.position;
  if (!isInHome(home, p.x, p.z)) return false;
  const reach = between(REACH, random) * Math.max(0.6, e.scale);
  for (const cap of [e.heading + (random() * 2 - 1) * ARC, Math.atan2(home.x - p.x, home.z - p.z)]) {
    const x = p.x + Math.sin(cap) * reach;
    const z = p.z + Math.cos(cap) * reach;
    if (!isInHome(home, x, z) || e.world.isWater(x, z)) continue;
    e.state = 'walk';
    e.timer = STEP_MAX;
    e.target.set(x, 0, z);
    e.grazeTo = { x, z };
    return true;
  }
  return false;
}
