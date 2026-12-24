// Le chemin du corps pour monter à cheval et en descendre : où sont le bassin, les deux pieds et les mains à chaque
// instant (u : 0 au début, 1 à la fin). Tout est dans le repère du cheval (m) : x vers sa gauche, y depuis ses sabots, z
// devant. Monter : elle prend appui, met le pied à l'étrier, se hisse, passe la jambe par-dessus la croupe et s'assoit
// en douceur. Descendre : la jambe repasse la croupe, elle se laisse glisser, les genoux amortissent.
// M, les mesures : { side (1 : flanc gauche, -1 : droit), size (échelle du personnage), seat (bassin en selle),
// feet, hands (en selle, [gauche, droite]), croup (haut de la croupe), place : { x, y, z, yaw } à pied, stirrup (faux à
// cru), isAside (en amazone : les deux jambes du même côté) }.

/** Hauteur du bassin et de la cheville debout, demi-écart des pieds, jambe tendue (m, échelle 1). */
const BODY = { hip: 0.82, ankle: 0.06, stance: 0.1, leg: 0.72 };
/** Elle monte depuis là : à côté de l'étrier (m), un peu derrière. */
const FLANK = { out: 0.32, back: 0.08 };
/** Le pied passe la croupe à cette hauteur au-dessus, à cette distance derrière le bassin (m). */
const SWING = { over: 0.17, back: 0.58 };
/** Les pas jusqu'à l'étrier : leur part du geste (jusqu'à end), le dernier posé (un seul pas, plusieurs), longueur, bosse
 * du pied, détour par mètre (m). */
const STEP = { end: 0.29, from: 0.02, to: 0.17, last: 0.23, long: 0.7, most: 3, lift: 0.08, bow: 0.09 };
/** Durées (s) : base, par mètre à grimper ; les pas, au moins, et leur allure (m/s) ; descente : la jambe, l'amorti. */
const TIME = { up: 0.68, climb: 0.26, step: 0.27, pace: 3.6, off: 0.42, land: 0.24 };
const GRAVITY = 9.81;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const near = (M) => (M.side > 0 ? 0 : 1);
/** Du côté du cheval (n) et de l'autre, rangés [gauche, droite] du personnage. */
const pair = (n, mine, other) => (n === 0 ? [mine, other] : [other, mine]);

/** Pente en i (canal c) : la moyenne douce des deux côtés, nulle aux bouts et aux arrêts (elle ne dépasse jamais). */
function slope(keys, i, c) {
  if (i === 0 || i === keys.length - 1) return 0;
  const before = (keys[i][c] - keys[i - 1][c]) / (keys[i][0] - keys[i - 1][0]);
  const after = (keys[i + 1][c] - keys[i][c]) / (keys[i + 1][0] - keys[i][0]);
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
}

/** Valeurs à l'instant u le long de clés [instant, ...valeurs] : passe par toutes, part et arrive à l'arrêt. */
export function along(keys, u, out = []) {
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const span = b[0] - a[0];
  const k = clamp((u - a[0]) / span, 0, 1);
  const [k2, k3] = [k * k, k * k * k];
  for (let c = 1; c < a.length; c++) {
    out[c - 1] = (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * span * slope(keys, i, c)
      + (3 * k2 - 2 * k3) * b[c] + (k3 - k2) * span * slope(keys, i + 1, c);
  }
  return out;
}

/** La cheville i de quelqu'un debout en place, tourné vers yaw. */
function footOf(M, i, { x, y, z, yaw }) {
  const w = (i === 0 ? 1 : -1) * BODY.stance * M.size;
  return [x + Math.cos(yaw) * w, y + BODY.ankle * M.size, z - Math.sin(yaw) * w];
}

const at = (u, v, [dx, dy, dz] = [0, 0, 0]) => [u, v.x + dx, v.y + dy, v.z + dz];
/** L'angle le plus proche de to qui montre la même direction que yaw. */
const nearest = (yaw, to) => to + Math.atan2(Math.sin(yaw - to), Math.cos(yaw - to));

/** Le pied qui passe par-dessus la croupe, d'un flanc (s) à l'autre, entre les instants from et to. */
function overCroup(M, s, from, to) {
  const z = M.seat.z - SWING.back;
  const wide = Math.abs(M.feet[0].x);
  return [
    [mix(from, to, 0.2), s * wide * 1.05, M.croup - 0.12, z + 0.02],
    [mix(from, to, 0.52), 0, M.croup + SWING.over, z],
    [mix(from, to, 0.82), -s * (wide + 0.08), M.croup - 0.14, z + 0.18],
  ];
}

/** En chemin vers l'étrier (k : 0 à 1), un peu au large de l'épaule ou de la croupe. */
function wayTo(place, spot, k) {
  const bow = Math.sign(spot.x) * STEP.bow * Math.abs(place.z - spot.z) * 4 * k * (1 - k);
  const yaw = mix(nearest(place.yaw, spot.yaw), spot.yaw, k);
  return { x: mix(place.x, spot.x, k) + bow, y: place.y, z: mix(place.z, spot.z, k), yaw };
}

/** Ses pas jusque-là, un pied puis l'autre [gauche, droite] : le dernier pose celui qui la pousse, à côté de l'étrier. */
function stepsTo(M, spot) {
  const { place } = M;
  const count = clamp(Math.ceil((Math.hypot(place.x - spot.x, place.z - spot.z) - 0.3) / STEP.long), 1, STEP.most);
  const end = count === 1 ? STEP.to : STEP.last;
  const keys = [0, 1].map((i) => [[0, ...footOf(M, i, place)]]);
  for (let j = 0; j < count; j++) {
    const i = (count - j) % 2 === 1 ? 1 - near(M) : near(M);
    const from = mix(STEP.from, end, j / count);
    const to = mix(STEP.from, end, (j + 1) / count);
    const [, ...left] = keys[i].at(-1);
    const down = footOf(M, i, wayTo(place, spot, (j + 1) / count));
    const up = left.map((v, c) => mix(v, down[c], 0.5) + (c === 1 ? STEP.lift : 0));
    keys[i].push([from, ...left], [(from + to) / 2, ...up], [to, ...down]);
  }
  return keys;
}

/** Les clés, écrites pour un seul pas : de plus loin, l'approche prend sa part (0 à 1) du geste, le reste suit. */
const lateBy = (keys, part) => keys.map(([u, ...v]) => [
  u < STEP.end ? (u / STEP.end) * part : part + ((u - STEP.end) / (1 - STEP.end)) * (1 - part), ...v,
]);
const allLateBy = (tracks, part) => Object.fromEntries(Object.entries(tracks).map(([name, keys]) => [
  name, Array.isArray(keys[0][0]) ? keys.map((one) => lateBy(one, part)) : lateBy(keys, part),
]));

/** Monter. */
export function pathUp(M) {
  const { side: s, seat, place, size } = M;
  const stirrup = M.feet[near(M)];
  const spot = { x: s * (Math.abs(stirrup.x) + FLANK.out), y: place.y, z: stirrup.z - FLANK.back, yaw: -s * 1.2 };
  const walk = Math.max(TIME.step, Math.hypot(place.x - spot.x, place.z - spot.z) / TIME.pace);
  const time = walk + (TIME.up + TIME.climb * clamp(seat.y - place.y - BODY.hip * size, 0, 1)) * (1 - STEP.end);
  return { time, ...allLateBy(tracksUp(M, spot), walk / time) };
}

/** Monter : vers où elle regarde, le buste (penché devant, sur le côté) et l'écart des bras. */
function anglesUp({ side: s, place }, spot) {
  return {
    yaw: [[0, nearest(place.yaw, spot.yaw)], [0.2, spot.yaw], [0.42, -s * 0.95], [0.62, -s * 0.42], [0.82, 0], [1, 0]],
    lean: [[0, 0.04], [0.16, 0.26], [0.34, 0.3], [0.52, 0.6], [0.66, 0.62], [0.82, 0.24], [0.92, 0.12], [1, 0.04]],
    roll: [[0, 0], [0.42, 0], [0.64, -s * 0.28], [0.84, 0], [1, 0]],
    look: [[0, 0.1], [0.2, 0.26], [0.5, -0.1], [0.7, -0.45], [0.9, -0.1], [1, 0]],
    spread: [[0, 0.1], [1, 0.1]],
  };
}

/** Monter, en un pas : bassin, pieds, mains et angles le long du geste. */
function tracksUp(M, spot) {
  const { side: s, seat, size, place } = M;
  const n = near(M);
  const f = 1 - n;
  const stirrup = M.feet[n];
  const hip = place.y + BODY.hip * size;
  const top = M.stirrup ? Math.max(seat.y + 0.06, stirrup.y + BODY.leg * size) : seat.y + 0.1;
  const steps = stepsTo(M, spot);
  const [landed, sx, ground, sz] = steps[f].at(-1);
  const [, ...left] = steps[n].at(-1);
  const off = landed - 0.05; // (l'autre pied quitte le sol juste avant)
  const half = wayTo(place, spot, 0.62);
  const farKeys = M.isAside
    ? [[0.56, s * (Math.abs(stirrup.x) + 0.3), mix(ground, seat.y, 0.6), seat.z + 0.1]]
    : overCroup(M, s, 0.46, 0.84);
  return {
    pelvis: [
      [0, place.x, hip, place.z],
      [0.15, half.x, hip - 0.08 * size, half.z],
      [0.29, spot.x, hip - 0.02, spot.z],
      [0.46, s * 0.36, mix(hip, top, 0.62), mix(spot.z, seat.z, 0.6)],
      [0.6, s * 0.16, top, seat.z + 0.03],
      [0.74, s * 0.02, mix(seat.y, top, 0.8), seat.z + 0.04],
      at(0.9, seat),
      at(1, seat),
    ],
    feet: pair(n, [
      ...steps[n],
      [off, ...left],
      [mix(off, 0.32, 0.5), mix(left[0], stirrup.x, 0.5) + s * 0.04, mix(ground, stirrup.y, 0.62) + 0.04, mix(left[2], stirrup.z, 0.5)],
      at(0.32, stirrup),
      at(1, stirrup),
    ], [
      ...steps[f],
      [0.35, sx, ground + 0.02, sz],
      ...farKeys,
      at(0.93, M.feet[f]),
      at(1, M.feet[f]),
    ]),
    // (à plat : posé au sol ou dans l'étrier ; sinon la pointe du pied tombe)
    flat: pair(n, [[0, 1], [off, 1], [mix(off, 0.32, 0.5), 0.4], [0.32, 1], [1, 1]], [[0, 1], [0.3, 1], [0.4, 0], [0.84, 0], [0.94, 1], [1, 1]]),
    knees: pair(n, [[0, 0.1, 0, 1], [0.22, 0.4, 0.9, 0.5], [0.36, 0.4, 0.7, 0.7], [0.58, 0.3, 0, 1], [1, 0.4, 0, 1]],
      [[0, 0.1, 0, 1], [0.42, 0.1, 0, 1], [0.6, 1, 0.1, 0.25], [0.78, 1, 0.3, 0.5], [1, 0.4, 0, 1]]),
    hands: pair(n, [at(0, M.hands[n], [0, -0.07, -0.03]), at(0.8, M.hands[n], [0, -0.07, -0.03]), at(1, M.hands[n])],
      [[0, s * 0.04, seat.y + 0.05, seat.z + 0.2], [0.7, s * 0.02, seat.y + 0.07, seat.z + 0.2], at(0.93, M.hands[f]), at(1, M.hands[f])]),
    hold: pair(n, [[0, 0], [0.04, 0], [0.24, 1], [1, 1]], [[0, 0], [0.1, 0], [0.3, 1], [1, 1]]),
    ...anglesUp(M, spot),
  };
}

/** Descendre : les mêmes angles ; elle lâche l'étrier à free, touche terre à land (fall : entre les deux). */
function anglesDown({ side: s, place }, { free, land, fall }) {
  return {
    yaw: [[0, 0], [free * 0.6, -s * 0.3], [fall(0.3), -s * 0.6], [land, -s * 0.35], [1, nearest(place.yaw, 0)]],
    lean: [[0, 0.04], [free * 0.35, 0.3], [free * 0.75, 0.6], [fall(0.5), 0.3], [land, 0.2], [mix(land, 1, 0.42), 0.32], [1, 0.03]],
    roll: [[0, 0], [free * 0.55, -s * 0.28], [fall(0.2), -s * 0.1], [land, 0], [1, 0]],
    look: [[0, 0], [free * 0.6, -0.4], [fall(0.5), 0.05], [land, 0.12], [1, 0]],
    spread: [[0, 0.1], [free, 0.1], [land, 0.65], [1, 0.1]],
  };
}

/** Descendre, toujours par la gauche du cheval : place, là où elle arrive (Player.dismount). */
export function pathDown(M) {
  const { side: s, seat, size, place } = M;
  const n = near(M);
  const f = 1 - n;
  const stirrup = M.feet[n];
  const hip = place.y + BODY.hip * size;
  const slide = Math.max(0.16, Math.sqrt((2 * Math.max(0, seat.y + 0.06 - hip)) / GRAVITY));
  const time = TIME.off + slide + TIME.land;
  const free = TIME.off / time; // (elle lâche l'étrier)
  const land = 1 - TIME.land / time; // (les pieds touchent le sol)
  const fall = (k) => mix(free, land, k);
  const flank = s * (Math.abs(stirrup.x) + 0.24);
  const farKeys = M.isAside ? [] : overCroup(M, -s, free * 0.12, free * 1.02);
  return {
    time,
    pelvis: [
      at(0, seat),
      at(free * 0.35, seat, [0, 0.05, 0.05]),
      at(free * 0.72, seat, [s * 0.07, 0.11, 0.05]),
      at(free, seat, [s * 0.2, 0.06, 0.03]),
      [fall(0.55), mix(flank, place.x, 0.25), mix(seat.y, hip, 0.36), mix(seat.z, place.z, 0.4)],
      [land, mix(flank, place.x, 0.72), hip - 0.06 * size, mix(seat.z, place.z, 0.8)],
      [mix(land, 1, 0.42), mix(flank, place.x, 0.95), hip - 0.14 * size, place.z],
      [1, place.x, hip, place.z],
    ],
    feet: pair(n, [
      at(0, stirrup),
      at(free, stirrup),
      [fall(0.4), flank + s * 0.06, stirrup.y - 0.02, stirrup.z],
      [land, ...footOf(M, n, place)],
      [1, ...footOf(M, n, place)],
    ], [
      at(0, M.feet[f]),
      ...farKeys,
      [fall(0.5), flank + s * 0.04, mix(M.croup, place.y, 0.55), mix(seat.z, place.z, 0.5) - 0.16],
      [land, ...footOf(M, f, place)],
      [1, ...footOf(M, f, place)],
    ]),
    flat: pair(n, [[0, 1], [free, 1], [fall(0.4), 0], [land, 0.8], [1, 1]], [[0, 1], [free * 0.2, 0], [fall(0.7), 0], [land, 0.8], [1, 1]]),
    knees: pair(n, [[0, 0.4, 0, 1], [1, 0.12, 0, 1]], [[0, 0.4, 0, 1], [free * 0.4, 1, 0.2, 0.4], [free * 0.9, 1, 0, 0.3], [fall(0.6), 0.12, 0, 1], [1, 0.12, 0, 1]]),
    hands: pair(n, [at(0, M.hands[n]), at(free * 0.4, M.hands[n], [0, -0.08, -0.04]), at(1, M.hands[n], [0, -0.08, -0.04])],
      [at(0, M.hands[f]), [free * 0.4, s * 0.02, seat.y + 0.07, seat.z + 0.2], [1, s * 0.04, seat.y + 0.06, seat.z + 0.2]]),
    hold: pair(n, [[0, 1], [fall(0.2), 1], [mix(land, 1, 0.3), 0], [1, 0]], [[0, 1], [fall(0.45), 1], [mix(land, 1, 0.5), 0], [1, 0]]),
    ...anglesDown(M, { free, land, fall }),
  };
}
