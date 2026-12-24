// Où sont l'oreille, le poitrail, le bout de la queue… : mesuré sur la peau de l'animal au repos, une fois par forme.
//
// Chaque zone nommée (MARK_ZONES, src/sim/ownMarks.js) devient un ellipsoïde : son milieu, ses demi-axes, son inclinaison
// de profil et la partie du corps qu'il a le droit de peindre. Les zones par deux sont décrites du côté gauche (x positif,
// compté depuis le milieu du corps). Repère de repos du modèle : y vers le haut, z vers le nez.

/** Parties du corps qu'une marque peut peindre (mêmes numéros dans le shader, ownMarks.js). */
export const GATES = { ear: 1, tail: 2, head: 3, leg: 4, trunk: 5, headAndEars: 6, any: 7 };

const SIZE_INDEX = { s: 0, m: 1, l: 2 };
/** Taille d'une marque selon s, m, l. whole : dès m, toute la partie du corps est peinte ; part : seulement en l. */
const SCALES = { patch: [0.62, 1, 1.55], whole: [0.5, 1.9, 3], part: [0.6, 1.5, 3], sock: [0.55, 1, 1.9], around: [0.72, 1, 1.35] };
/** Rayon d'un point posé du doigt (longueurs de tronc). */
const TOUCH_RADIUS = [0.045, 0.085, 0.15];
const WIDE = 3; // (demi-axe qui dépasse toujours de l'animal, en largeurs de tête ou de membre)

const emptyBox = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
const grow = (box, p) => p.forEach((v, k) => {
  box.min[k] = Math.min(box.min[k], v);
  box.max[k] = Math.max(box.max[k], v);
});
const isEmpty = (box) => box.min[0] === Infinity;
const middle = (box) => box.min.map((v, k) => (v + box.max[k]) / 2);
const half = (box) => box.min.map((v, k) => Math.max(1e-3, (box.max[k] - v) / 2));

/** La partie du corps d'un sommet, d'après son appartenance [oreille, queue, tête, membres]. */
export function partOf([ear, tail, head, leg], z, midZ) {
  if (ear > 0.5) return 'ear';
  if (head > 0.5) return 'head';
  if (tail > 0.5) return 'tail';
  if (leg > 0.6) return z > midZ ? 'foreleg' : 'hindleg';
  return 'trunk';
}

/**
 * Mesure la peau. rest : position de repos des sommets (attribut) ; partAt(i) : leur appartenance [oreille, queue, tête,
 * membres], ou null (corne, mamelle : ni poil, ni zone) ; land : { midX, hipZ, shZ, bellyY, topY, eye: [x, y, z] }, et si
 * on les connaît nose et neck [y, z] (yeux et nez comptés depuis le milieu).
 */
export function measureSkin({ rest, partAt, land }) {
  const midZ = (land.hipZ + land.shZ) / 2;
  const height = land.topY - land.bellyY;
  const box = { ear: emptyBox(), head: emptyBox(), tail: emptyBox(), foreleg: emptyBox(), hindleg: emptyBox(), trunk: emptyBox(), chest: emptyBox() };
  const tailPoints = [];
  let nose = [0, 0, -Infinity];
  for (let i = 0; i < rest.count; i++) {
    const parts = partAt(i);
    if (!parts) continue;
    const p = [Math.abs(rest.getX(i) - land.midX), rest.getY(i), rest.getZ(i)];
    const name = partOf(parts, p[2], midZ);
    grow(box[name], p);
    if (name === 'tail') tailPoints.push(p);
    if (name === 'head' && p[2] > nose[2]) nose = p;
    // (le poitrail : le devant du tronc sous l'encolure)
    if (name === 'trunk' && p[1] < land.bellyY + 0.6 * height && p[2] > midZ) grow(box.chest, p);
  }
  return {
    nose: [nose[1], nose[2]], neck: [middle(box.head)[1], box.head.min[2]], ...land,
    midZ, height, length: Math.max(0.05, land.shZ - land.hipZ), box, tail: measureTail(tailPoints, land), rest, partAt,
  };
}

/** La queue : son bout (le point le plus loin de son attache) et sa longueur. */
function measureTail(points, land) {
  const root = [0, land.topY, land.hipZ];
  const reach = (p) => Math.hypot(p[0], p[1] - root[1], p[2] - root[2]);
  const tip = points.reduce((best, p) => (reach(p) > reach(best) ? p : best), root);
  const from = points.reduce((best, p) => (reach(p) < reach(best) ? p : best), tip);
  return { tip: [0, tip[1], tip[2]], length: Math.max(1e-3, Math.hypot(tip[1] - from[1], tip[2] - from[2])) };
}

/** La face, de profil : une ligne du front (entre les yeux) au nez ; along la suit, out en sort vers l'avant et le haut. */
function faceLine(skin) {
  const width = half(skin.box.head)[0] * 2; // (demi-largeur de la tête : la boîte ne compte qu'un côté)
  const brow = [skin.eye[1] + 0.25 * width, skin.eye[2]];
  const [dy, dz] = [skin.nose[0] - brow[0], Math.max(1e-3, skin.nose[1] - brow[1])];
  const length = Math.hypot(dy, dz);
  const lean = dy / length;
  const flat = dz / length;
  const place = (along, out) => [0, brow[0] + lean * along + flat * out, brow[1] + flat * along - lean * out];
  return { width, length, lean, place };
}

function headZones(skin) {
  const { width: w, length, lean, place } = faceLine(skin);
  const [x, y, z] = skin.eye;
  const [headAt, headHalf] = [middle(skin.box.head), half(skin.box.head)];
  const gate = GATES.head;
  return {
    // (le tour de l'œil : il s'arrête avant le milieu de la face, sinon deux yeux font un masque)
    eye: { at: [Math.max(x, 0.62 * w), y, z], r: [0.48 * w, 0.5 * w, 0.56 * w], gate, scale: SCALES.around },
    cheek: { at: [0.85 * w, y - 0.6 * w, z - 0.45 * w], r: [0.6 * w, 0.55 * w, 0.6 * w], gate },
    forehead: { at: place(-0.05 * w, 0.6 * w), r: [0.36 * w, 1.1 * w, 0.42 * w], lean, gate },
    blaze: { at: place(0.48 * length, 0.7 * w), r: [0.22 * w, 1.1 * w, 0.62 * length + 0.2 * w], lean, gate },
    muzzle: { at: place(0.88 * length, -0.1 * w), r: [0.95 * w, 0.95 * w, 0.5 * length], lean, gate },
    chin: { at: place(0.72 * length, -0.75 * w), r: [0.65 * w, 0.4 * w, 0.5 * length], lean, gate },
    head: { at: [0, headAt[1], headAt[2]], r: [headHalf[0] * 2, headHalf[1], headHalf[2]], gate: GATES.headAndEars, scale: SCALES.whole },
  };
}

function trunkZones(skin) {
  const { height: h, length: l, bellyY, topY, midZ, hipZ, shZ, box } = skin;
  const w = box.trunk.max[0];
  const gate = GATES.trunk;
  const chestZ = isEmpty(box.chest) ? shZ : box.chest.max[2];
  const [ny, nz] = [skin.neck[0] - topY, Math.max(1e-3, skin.neck[1] - shZ)];
  const neckLength = Math.hypot(ny, nz);
  return {
    neck: { at: [0, topY + 0.5 * ny - 0.12 * h, shZ + 0.5 * nz], r: [WIDE * w, WIDE * w, 0.22 * neckLength + 0.05 * l], lean: ny / neckLength, gate },
    chest: { at: [0, bellyY + 0.38 * h, chestZ - 0.04 * l], r: [0.72 * w, 0.46 * h, 0.22 * l], gate },
    back: { at: [0, topY, midZ], r: [0.85 * w, 0.34 * h, 0.32 * l], gate },
    belly: { at: [0, bellyY, midZ], r: [0.95 * w, 0.28 * h, 0.62 * l], gate },
    rump: { at: [0, topY - 0.25 * h, Math.min(hipZ, box.trunk.min[2]) + 0.12 * l], r: [1.2 * w, 0.55 * h, 0.3 * l], gate },
    shoulder: { at: [0.9 * w, topY - 0.4 * h, shZ], r: [0.7 * w, 0.4 * h, 0.2 * l], gate },
    side: { at: [w, bellyY + 0.55 * h, midZ], r: [0.7 * w, 0.36 * h, 0.24 * l], gate },
    thigh: { at: [0.9 * w, topY - 0.6 * h, hipZ], r: [0.7 * w, 0.42 * h, 0.22 * l], gate },
  };
}

/** Un membre : la marque part du sol (une chaussette) ; petite, c'est une tache sur son côté dehors. */
function legZones(box) {
  const [at, r] = [middle(box), half(box)];
  const spot = { at: [at[0] + r[0], at[1], at[2]], r: [r[0], 0.24 * r[1], 1.1 * r[2]] };
  const fromGround = (part, scale) => ({ at: [at[0], box.min[1], at[2]], r: [WIDE * r[0], part * r[1], WIDE * r[2]], gate: GATES.leg, scale });
  return { leg: { ...fromGround(1.7, [1, 1, 1.4]), spot }, paw: fromGround(0.62, SCALES.sock) };
}

/** La queue. Rase ou cachée dans la laine : une tache à sa place, au bout de la croupe. */
function tailZones({ box, tail, bellyY, topY, height: h, length: l }) {
  if (isEmpty(box.tail)) {
    const [w, z] = [box.trunk.max[0], box.trunk.min[2]];
    const stub = (y, r) => ({ at: [0, y, z], r: [0.35 * w, r * h, 0.12 * l], gate: GATES.trunk });
    return { tail: stub(topY - 0.3 * h, 0.3), tailTip: stub(bellyY + 0.4 * h, 0.16) };
  }
  const [at, r] = [middle(box.tail), half(box.tail)];
  const tip = 0.3 * tail.length;
  return {
    tail: { at: [0, at[1], at[2]], r: [2 * r[0], r[1], r[2]], gate: GATES.tail, scale: SCALES.whole },
    tailTip: { at: tail.tip, r: [tip, tip, tip], gate: GATES.tail },
  };
}

function limbZones(skin) {
  const { box } = skin;
  const [fore, hind] = [legZones(box.foreleg), legZones(box.hindleg)];
  const ear = isEmpty(box.ear) ? {} : { ear: { at: middle(box.ear), r: half(box.ear), gate: GATES.ear, scale: SCALES.part } };
  return { foreleg: fore.leg, hindleg: hind.leg, forepaw: fore.paw, hindpaw: hind.paw, ...ear, ...tailZones(skin) };
}

/** Toutes les zones de cette peau (une zone que l'animal n'a pas — queue coupée — n'y est pas). */
export const zonesOf = (skin) => (skin.zones ??= { ...headZones(skin), ...trunkZones(skin), ...limbZones(skin) });

/**
 * La forme d'une marque : { at, r, lean, gate, isMirrored }, ou null si l'animal n'a pas cette zone. isMirrored : des
 * deux côtés à la fois.
 */
export function markShape(skin, mark) {
  const zone = zonesOf(skin)[mark.zone];
  if (!zone) return null;
  const sign = mark.side === 'right' ? -1 : 1;
  const shape = mark.at ? touchedShape(skin, zone, mark) : zoneShape(zone, mark.size);
  const [x, y, z] = shape.at;
  return { at: [x * sign, y, z], r: shape.r, lean: shape.lean, gate: shape.gate ?? zone.gate, isMirrored: mark.side === 'both' && zone.at[0] > 0 };
}

function zoneShape(zone, size) {
  if (size === 's' && zone.spot) return { ...zone.spot, lean: 0 };
  const k = (zone.scale ?? SCALES.patch)[SIZE_INDEX[size]];
  return { at: zone.at, r: zone.r.map((v) => v * k), lean: zone.lean ?? 0 };
}

/** Un point posé du doigt : une tache ronde, à la distance gardée du milieu de sa zone ; elle passe d'une partie à l'autre. */
function touchedShape(skin, zone, { at, size }) {
  const r = TOUCH_RADIUS[SIZE_INDEX[size]] * skin.length;
  return { at: zone.at.map((v, k) => v + at[k] * skin.length), r: [r, r, r], lean: 0, gate: zone.gate === GATES.leg ? GATES.leg : GATES.any };
}

const HOLDS = {
  [GATES.ear]: ['ear'], [GATES.tail]: ['tail'], [GATES.head]: ['head'], [GATES.leg]: ['foreleg', 'hindleg'],
  [GATES.trunk]: ['trunk', 'foreleg', 'hindleg'], [GATES.headAndEars]: ['head', 'ear'],
};

/** Cette partie du corps peut-elle porter une marque de cette sorte ? */
export const holds = (gate, part) => HOLDS[gate]?.includes(part) ?? true;

/** Du milieu d'une marque (0) à son bord (1) et plus loin : le même calcul que son programme (ownMarks.js), sans les mèches. */
export function farIn({ at, r, lean, isMirrored = false }, [x, y, z]) {
  const [dx, dy, dz] = [(isMirrored ? Math.abs(x) : x) - at[0], y - at[1], z - at[2]];
  const flat = Math.sqrt(1 - lean * lean);
  return Math.hypot(dx / r[0], (dy * flat - dz * lean) / r[1], (dz * flat + dy * lean) / r[2]);
}

/** Quelques sommets de la peau sous une marque (markShape), d'un seul côté : où elle est, quand l'animal bouge. */
export function skinUnder(skin, { at, r, lean, gate }, max = 24) {
  const inside = [];
  let nearest = { far: Infinity, i: 0 };
  for (let i = 0; i < skin.rest.count; i++) {
    const p = [skin.rest.getX(i) - skin.midX, skin.rest.getY(i), skin.rest.getZ(i)];
    const far = farIn({ at, r, lean }, p);
    if (far >= nearest.far && far > 1) continue;
    const parts = skin.partAt(i);
    if (!parts || !holds(gate, partOf(parts, p[2], skin.midZ))) continue;
    if (far < nearest.far) nearest = { far, i };
    if (far <= 1) inside.push(i);
  }
  const step = Math.max(1, Math.floor(inside.length / max));
  return inside.length ? inside.filter((_, k) => k % step === 0) : [nearest.i];
}
