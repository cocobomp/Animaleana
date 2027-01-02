// ⛄ Le bonhomme de neige de la cour : quand la neige tient bien au sol (src/sim/snowCover.js), un tas de neige attend
// devant la maison ; chaque toucher du bouton vert ajoute une pièce (la grosse boule, le ventre, la tête, le nez en
// carotte et les yeux en cailloux, l'écharpe à la couleur de ton pull). Fini, un animal vient le voir. Quand la neige
// s'en va, il fond : il rapetisse, penche, puis disparaît (et tout recommence à la prochaine neige).
// Logique pure (tests/snowman.test.js) ; le jeu : src/game/Snowman.js ; les textes : src/ui/snowmanTexts.js.
//
// Dans le profil (sauvegardé) : profile.snowman = { x, z (sa place), step (pièces posées, 1 à 5), scarf (couleur de
// l'écharpe), day (le jour où il a été commencé, 'AAAA-MM-JJ'), melt (1 entier, 0 fondu : il ne regrossit pas) }.
// Absent (anciennes parties, ou fondu) : pas de bonhomme.

export const SNOWMAN = {
  buildFrom: 0.45, // (assez de neige au sol pour rouler des boules)
  tiltBelow: 0.3, // (en dessous, il fond : il rapetisse et penche)
  goneBelow: 0.08, // (en dessous, il n'en reste rien)
  tiltMax: 0.32, // (rad : penché au plus, juste avant de disparaître)
  shrinkTo: 0.45, // (sa taille juste avant de disparaître)
  oldAfter: 75, // (vrais jours : un bonhomme d'un autre hiver a fondu depuis longtemps)
  meltPerSecond: 1 / 90, // (il fond peu à peu sous tes yeux, même si le sol a reverdi d'un coup : au retour dans la partie)
  reach: 1.6, // (m : le bouton vert, à côté du tas ou du bonhomme)
};

/** Les pièces, dans l'ordre : step = le nombre de pièces posées. */
export const PARTS = ['base', 'body', 'head', 'face', 'scarf'];
export const FULL = PARTS.length;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** On peut rouler des boules : à la ferme, dehors, et assez de neige (0 à 1, la part du sol blanche). */
export const canBuild = (snowCover, isHome) => !!isHome && snowCover >= SNOWMAN.buildFrom;

/** Ce qu'il reste de lui avec tant de neige au sol : 1 entier (au-dessus de tiltBelow), 0 fondu (goneBelow). */
export function meltScale(cover) {
  return clamp01((cover - SNOWMAN.goneBelow) / (SNOWMAN.tiltBelow - SNOWMAN.goneBelow));
}

/** Comment il se voit à melt (0 à 1) : sa taille, et de combien il penche (rad). */
export function meltLook(melt) {
  const m = clamp01(melt);
  return { scale: SNOWMAN.shrinkTo + (1 - SNOWMAN.shrinkTo) * m, tilt: SNOWMAN.tiltMax * (1 - m) };
}

/** Le jour (date de l'appareil) : 'AAAA-MM-JJ'. */
export function snowDay(date = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p2(date.getMonth() + 1)}-${p2(date.getDate())}`;
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Le bonhomme de la partie, ou null (absent, abîmé). */
export function snowmanOf(profile) {
  const s = profile?.snowman;
  if (!s || typeof s !== 'object' || !isNum(s.x) || !isNum(s.z) || !isNum(s.step) || s.step < 1) return null;
  return s;
}

/**
 * Les places possibles, devant la maison (house : { x, z, c, s, d }, son repère, src/game/Interiors.js) : devant le
 * banc, de l'autre côté de la porte que le sapin de Noël (farmChristmas.js), puis un peu plus loin ; le jeu garde la
 * première qui est libre.
 */
export function snowmanSpots(house) {
  const front = house.d / 2;
  const local = [[-2.6, front + 2.6], [-3.8, front + 3.6], [-1.6, front + 4.4], [3.9, front + 3.6], [0.6, front + 5.6]];
  return local.map(([lx, lz]) => ({
    x: house.x + lx * house.c + lz * house.s,
    z: house.z - lx * house.s + lz * house.c,
    face: Math.atan2(house.s, house.c), // (tourné comme la maison : il regarde la cour)
  }));
}

/**
 * Pose la pièce suivante (at : { x, z } sa place, s'il n'existe pas encore ; scarf : la couleur de l'écharpe ; cover :
 * la neige au sol). Renvoie { step, part, done } ou null (pas assez de neige, pas à la ferme, déjà fini).
 */
export function addPart(profile, { at, scarf, cover, isHome, date = new Date() }) {
  if (!canBuild(cover, isHome)) return null;
  let s = snowmanOf(profile);
  if (s && s.step >= FULL) return null;
  if (!s) {
    if (!at || !isNum(at.x) || !isNum(at.z)) return null;
    s = { x: at.x, z: at.z, step: 0, scarf: null, day: snowDay(date), melt: 1 };
    profile.snowman = s;
  }
  s.step += 1;
  s.melt = 1; // (de la neige fraîche tassée dessus)
  const part = PARTS[s.step - 1];
  if (part === 'scarf') s.scarf = isNum(scarf) ? scarf : 0xc0392b;
  return { step: s.step, part, done: s.step >= FULL };
}

/** Jours entre deux 'AAAA-MM-JJ' (NaN si l'un est abîmé). */
function daysBetween(a, b) {
  const t = (k) => (typeof k === 'string' ? Date.parse(`${k}T12:00:00Z`) : NaN);
  return Math.round((t(b) - t(a)) / 86400000);
}

/**
 * Le temps passe sur lui (cover : la neige au sol maintenant ; dt : secondes réelles depuis la dernière fois) : il fond
 * vers meltScale(cover), d'au plus meltPerSecond par seconde (melt ne remonte jamais). La neige tombée n'est pas
 * sauvegardée (src/game/seasonGround.js) : en rouvrant la partie un jour sans vieille neige, le sol est vert tout de
 * suite, et le bonhomme fond alors en une minute et demie au lieu de disparaître d'un coup. Fondu, ou d'un autre hiver,
 * il s'en va (profile.snowman supprimé). Renvoie le bonhomme, ou null.
 */
export function settleSnowman(profile, cover, date = new Date(), dt = Infinity) {
  const s = snowmanOf(profile);
  if (!s) {
    if (profile && 'snowman' in profile) delete profile.snowman; // (abîmé : on repart de rien)
    return null;
  }
  const age = daysBetween(s.day, snowDay(date));
  const was = isNum(s.melt) ? s.melt : 1;
  const melt = Math.min(was, Math.max(meltScale(cover), was - SNOWMAN.meltPerSecond * Math.max(0, dt)));
  if (melt <= 0 || age > SNOWMAN.oldAfter) {
    delete profile.snowman;
    return null;
  }
  s.melt = melt;
  return s;
}
