// Les repères de l'examen vétérinaire en 3D (src/game/care/vetScene.js) : où poser chaque outil sur le vrai modèle de
// l'animal, quelle zone est sous le doigt, la tache blanche de la gencive qui redevient rose, et la marche (un pas
// régulier, ou une boiterie qui se voit). Logique pure, sans three.js ni DOM : tests/vetZones.test.js.
//
// Repère des scènes de soin : l'animal regarde vers +x, on le voit de profil depuis +z, le sol est à y = 0 (ou le
// dessus de la table d'examen). Les repères (marks) sont ceux de la scène (stage.js, petStage.js, ruminant.js) :
// museau, nez, tête, nuque (poll), oreilles, garrot, dos, croupe, poitrail, ventre, corps, queue, sabots.

/** L'emoji de chaque zone (repères à l'écran, étiquettes des leçons). */
export const ZONE_EMOJI = {
  heart: '❤️', lungs: '🫁', gut: '🍽️', rump: '🌡️', back: '🔍', belly: '🤲', legFront: '🦵', legHind: '🦵', eye: '👁️', ear: '👂', nose: '👃', mouth: '🦷',
};
export const ZONE_IDS = Object.keys(ZONE_EMOJI);
/** Zones de la tête : petites, on les regarde de près. */
export const HEAD_ZONES = ['eye', 'ear', 'nose', 'mouth'];

/** Rayon minimal d'une zone à l'écran (unités du cadre, 400 de large) : un rond d'au moins 64 px pour un doigt. */
export const MIN_ZONE_R = 26;
/** Marge autour d'une zone où le doigt compte encore. */
export const PICK_PAD = 10;

// Proportions des zones dans le corps (part de la hauteur du tronc, du ventre au garrot).
const HEART_UP = 0.26;
const LUNGS_UP = 0.62;
const GUT_UP = 0.4;
const HEART_BACK = 0.42;
const LUNGS_BACK = 0.72;
const BELLY_UP = 0.14;
const LEG_UP = 0.5;
const RUMP_DOWN = 0.3; // sous la queue : part de la hauteur entre la queue et le ventre
const BODY_R = 0.24;
const LEG_R = 0.2;
const MIN_STANCE = 0.02; // (m) écart entre pieds avant et arrière
const HALF_WIDTH = 0.42; // demi-largeur du tronc, en part de sa hauteur
// Proportions de la tête (part de sa longueur, de la nuque au bout du nez).
const EYE_ALONG = 0.4;
const EYE_DOWN = 0.12;
const MOUTH_DOWN = 0.06;
const HEAD_R = 0.18;
const HEAD_HALF_WIDTH = 0.22;
const EAR_IN = 0.35;

const lerp = (a, b, k) => a + (b - a) * k;
const at = (x, y, z, r) => ({ x, y, z, r });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/**
 * Le sabot (ou la patte) de devant et celui de derrière les plus proches de nous (+z). bodyX : le milieu du corps, si
 * tous les pieds sont au même endroit (le bélier ramassé a les quatre pieds devant le milieu de son corps).
 */
export function frontAndHind(hooves = [], bodyX = 0) {
  const nearest = (list) => list.reduce((best, p) => (!best || p.z > best.z ? p : best), null);
  const xs = hooves.map((p) => p.x);
  const spread = Math.max(...xs) - Math.min(...xs);
  const splitX = spread > MIN_STANCE ? (Math.max(...xs) + Math.min(...xs)) / 2 : bodyX;
  return {
    front: nearest(hooves.filter((p) => p.x > splitX)),
    hind: nearest(hooves.filter((p) => p.x <= splitX)),
  };
}

/** Les zones du tronc : cœur, poumons, ventre (bruits), dessous du ventre, dos, sous la queue, pattes. */
function bodySpots(L) {
  const low = L.belly.y;
  const bh = Math.max(0.05, L.withers.y - low);
  const zs = L.body.z + bh * HALF_WIDTH;
  const up = (k) => low + bh * k;
  const r = bh * BODY_R;
  const { front, hind } = frontAndHind(L.hooves, L.body.x);
  const chestX = L.chest.x;
  // (lapin ramassé : la base de la queue est sous le ventre, rentrée dans sa croupe ronde ; la zone reste sur la peau)
  const isTailTucked = L.rump && L.tail.y < up(GUT_UP);
  const tailX = isTailTucked ? Math.min(L.rump.x, L.tail.x) : L.tail.x;
  const leg = (p, x) => (p ? at(p.x, lerp(p.y, low, LEG_UP), p.z, bh * LEG_R) : at(x, low * LEG_UP, zs, bh * LEG_R));
  return {
    heart: at(lerp(chestX, L.body.x, HEART_BACK), up(HEART_UP), zs, r),
    lungs: at(lerp(chestX, L.body.x, LUNGS_BACK), up(LUNGS_UP), zs, r),
    gut: at(lerp(L.body.x, L.croup.x, 0.55), up(GUT_UP), zs, r),
    belly: at(L.body.x, up(BELLY_UP), zs * 0.85, r),
    back: at(lerp(L.back.x, L.croup.x, 0.25), L.back.y, L.body.z + bh * HALF_WIDTH * 0.5, r),
    rump: at(lerp(tailX, L.croup.x, 0.1), lerp(L.tail.y, low, RUMP_DOWN), L.body.z, bh * 0.2),
    legFront: leg(front, lerp(L.body.x, chestX, 0.9)),
    legHind: leg(hind, lerp(L.body.x, tailX, 0.75)),
  };
}

/** Les zones de la tête : œil, oreille (celle de notre côté), nez, bouche. */
function headSpots(L) {
  const nose = L.nose ?? L.muzzle;
  const poll = L.poll ?? L.head;
  const len = Math.max(0.03, dist(poll, nose));
  const zs = L.head.z + len * HEAD_HALF_WIDTH;
  const r = len * HEAD_R;
  const ear = (L.ears ?? []).reduce((best, p) => (!best || p.z > best.z ? p : best), null) ?? { x: poll.x, y: poll.y + len * 0.15, z: poll.z };
  return {
    eye: at(lerp(poll.x, nose.x, EYE_ALONG), lerp(poll.y, nose.y, EYE_ALONG) - len * EYE_DOWN, zs, r),
    // (dans l'oreille, pas au bout : on y regarde, on la palpe)
    ear: at(lerp(ear.x, poll.x, EAR_IN), lerp(ear.y, poll.y, EAR_IN), Math.max(ear.z, zs * 0.5), r * 1.1),
    nose: at(nose.x, nose.y, nose.z, r),
    mouth: at(lerp(L.muzzle.x, nose.x, -0.2), L.muzzle.y - len * MOUTH_DOWN, L.muzzle.z + len * HEAD_HALF_WIDTH * 0.6, r),
  };
}

/**
 * Où est chaque zone de l'examen sur l'animal (repère monde, mètres) : { heart: { x, y, z, r }, … } ; r, le rayon de
 * la zone. L : les repères de la scène (nose peut manquer : le museau le remplace).
 */
export function zoneSpots(L) {
  return { ...bodySpots(L), ...headSpots(L) };
}

/**
 * La zone sous le doigt : la plus proche dont le rond (agrandi pour un doigt d'enfant) contient le point, ou null.
 * list : [{ id, x, y, r }] (espace du cadre) ; p : { x, y }.
 */
export function pickZone(list, p, pad = PICK_PAD) {
  let best = null;
  let bestD = Infinity;
  for (const q of list) {
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= Math.max(MIN_ZONE_R, q.r) + pad && d < bestD) {
      best = q.id;
      bestD = d;
    }
  }
  return best;
}

const smoothstep = (k) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

/**
 * La tache blanche de la gencive (1 : toute blanche, 0 : rose à nouveau), since secondes après avoir lâché, pour une
 * recoloration de crt secondes. Elle pâlit en douceur : vite au milieu, lentement au début et à la fin.
 */
export function gumBlanch(since, crt) {
  return 1 - smoothstep(since / Math.max(0.1, crt));
}

// La marche : amplitude des mouvements de la tête (radians) et de la hanche (part de la hauteur du tronc).
const SOUND_HEAD = 0.025;
const LAME_HEAD = 0.2;
const LAME_HIND_HEAD = 0.05;
const HIP_HIKE = 1;

/**
 * Ce qui se voit à chaque pas (phase : l'avancée du pas, en radians ; un cycle = 2π) : head, la tête qui plonge (+)
 * ou remonte ; hip, la hanche qui monte (0 à 1). lame : null, 'front' ou 'hind'.
 * Boiterie devant : la tête plonge fort quand la bonne patte se pose, remonte d'un coup sur la patte qui fait mal.
 * Boiterie derrière : la hanche du côté douloureux monte à chaque pas.
 */
export function gaitBob(phase, lame) {
  const s = Math.sin(phase);
  const stance = Math.max(0, s) ** 2;
  if (lame === 'front') return { head: LAME_HEAD * stance - SOUND_HEAD * Math.sin(phase * 2), hip: 0 };
  if (lame === 'hind') return { head: LAME_HIND_HEAD * Math.max(0, s), hip: HIP_HIKE * stance };
  return { head: SOUND_HEAD * Math.sin(phase * 2), hip: 0 };
}

/** Le chemin de la marche : il part devant, revient derrière sa place, puis la reprend. dir : vers où il regarde. */
export function walkLegs(x0, span) {
  return [
    { to: x0 + span, dir: 1 },
    { to: x0 - span * 0.8, dir: -1 },
    { to: x0, dir: 1 },
  ];
}
