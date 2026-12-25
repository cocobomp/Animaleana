// Ce qu'il dit d'une tache déjà posée : « non, l'autre oreille », « plutôt marron », « la même de l'autre côté », « un peu plus
// petite », « enlève-la ». La dernière marque de l'animal est celle dont on parle. (src/sim/markWords.js)

import { colourKey } from './markNames.js';
import { addOrders, placesOf, readPart } from './markOrders.js';
import { nextTone } from './markTones.js';
import { MARK_SIZES, MARK_ZONES, otherSide } from './ownMarks.js';

/** Un endroit dit pour un autre : « la patte » pour son bout, « la tête » pour la joue. */
const MEANS = {
  foreleg: ['forepaw'], hindleg: ['hindpaw', 'thigh'], forepaw: ['foreleg'], hindpaw: ['hindleg'],
  tail: ['tailTip'], tailTip: ['tail'], rump: ['thigh'], thigh: ['rump', 'hindleg'],
  head: ['forehead', 'blaze', 'muzzle', 'cheek', 'chin', 'eye', 'ear'], muzzle: ['blaze', 'chin'], blaze: ['muzzle', 'forehead'],
  forehead: ['blaze', 'head'], chin: ['muzzle', 'neck'], cheek: ['head'], neck: ['chest'], chest: ['neck'], side: ['belly'], belly: ['side'],
};

const legOf = ({ zone }) => /^(fore|hind)(leg|paw)$/.exec(zone) ?? [];

/** Les pattes de devant et celles de derrière, posées d'un coup (« quatre chaussettes blanches ») ne font qu'une demande. */
function lastOnes(marks) {
  const [before, last] = [marks.at(-2), marks.at(-1)];
  const isOneDemand = before && legOf(last)[2] && legOf(before)[2] === legOf(last)[2] && before.zone !== last.zone
    && ['color', 'size', 'side'].every((key) => before[key] === last[key]);
  return isOneDemand ? [before, last] : [last].filter(Boolean);
}

/** La tache dont on parle passe en dernier : « l'autre oreille » parle de l'oreille (mais « la même sur l'oreille », de la dernière). */
export function putLast(marks, words) {
  if (words.some(({ isCopy }) => isCopy) && !words.some(({ kind }) => kind === 'other')) return marks;
  const isNamed = (mark) => !!MARK_ZONES[mark.zone].isPair && words.some(({ kind, zone }) => (
    kind === 'zone' && (zone === mark.zone || (!!legOf(mark)[2] && ['leg', 'paw'].includes(zone)))
  ));
  return [...marks.filter((mark) => !isNamed(mark)), ...marks.filter(isNamed)];
}

/** L'endroit d'une marque, comme s'il venait d'être dit. */
function placeOf(mark) {
  const [, end, leg] = legOf(mark);
  const isSided = !!MARK_ZONES[mark.zone].isPair && mark.side !== 'both';
  return { kind: 'zone', zone: leg ?? mark.zone, end, side: isSided ? mark.side : undefined, isMany: !!MARK_ZONES[mark.zone].isPair && !isSided };
}

/** Les mots à lire avant les siens : « l'autre », « à droite », « juste le bout » parlent de la dernière tache. */
export function remind(marks) {
  const ones = lastOnes(marks);
  if (!ones.length) return [];
  const colours = marks.map(({ color }) => nameOf(color));
  return [{ ...placeOf(ones[0]), ...(ones.length > 1 ? { end: undefined } : {}), colours, isReminder: true }, { kind: 'stop', isHard: true }];
}

const takeOff = ({ zone, side, color }) => ({ do: 'remove', zone, side, color });
const putOn = ({ zone, side, color, size }) => ({ do: 'add', zone, side, color, size });

const nameOf = (color) => (Number.isInteger(color) ? colourKey(color) : color);
const isMet = (a, b) => a.side === b.side || [a.side, b.side].some((side) => side === 'both' || side === 'one');
const isColoured = ({ color }, wanted) => wanted === null || nameOf(color) === nameOf(wanted);

/** Les marques que montre un ordre : à cet endroit, ou sinon à celui qu'il a voulu dire. */
function marksAt(marks, { zone, side = 'both', color = null }, isEvery = false) {
  const near = marks.filter((mark) => isMet(mark, { side }) && isColoured(mark, color));
  const [exact, meant] = [near.filter((mark) => mark.zone === zone), near.filter((mark) => MEANS[zone]?.includes(mark.zone))];
  return exact.length && !isEvery ? exact : [...exact, ...meant];
}

/** « pas noir », « pas la joue » : ce qui était faux. */
const isDenied = (part) => part.isRemoved && !part.isNone && part.zones.length + part.colours.length > 0;

/** « la tache noire est trop grande » : celle de cette couleur (mais « la tache est noire »). */
const isColourSaid = ({ colours, isResized, shade }) => colours.length > 0
  && (isResized || !!shade || colours.some(({ isKnownMark, isIs }) => isKnownMark && !isIs));

/** Celle dont on parle : celle qu'il dit fausse, celle de la couleur dite, ou la dernière ; « les taches » : toutes. */
function findMeant(marks, parts, isAll) {
  const named = parts.filter((part) => isDenied(part) || isColourSaid(part));
  const isNamed = (mark) => named.some((part) => {
    const isThere = !part.zones.length || placesOf(part).some((spot) => marksAt([mark], spot).length);
    return isThere && (!part.colours.length || part.colours.some(({ color }) => isColoured(mark, color)));
  });
  const wrong = marks.filter(isNamed);
  const found = wrong.length ? wrong : marks;
  return isAll ? found : lastOnes(found);
}

/** Une patte et son bout. */
const isSameLimb = (a, b) => a.zone === b.zone || (!!legOf(a)[1] && legOf(a)[1] === legOf(b)[1]);

/** « only the front feet are white » : ses autres pattes de cette couleur sont en trop. */
function findOthers(marks, spots) {
  const isAlike = (mark, spot) => (mark.zone === spot.zone || (!!legOf(mark)[2] && !!legOf(spot)[2])) && isColoured(mark, spot.color);
  const isThere = (mark, spot) => isSameLimb(mark, spot) && isMet(mark, spot);
  return marks.filter((mark) => spots.some((spot) => isAlike(mark, spot)) && !spots.some((spot) => isThere(mark, spot)));
}

/** « l'autre patte » d'une chaussette : une chaussette ; « la joue » pour une oreille gauche : la gauche. */
function settleSpot({ zone, side }, mark) {
  const isPaw = legOf(mark)[2] === 'paw' && legOf({ zone })[2] === 'leg';
  const isSided = side === 'one' && mark.side !== 'both';
  return { zone: isPaw ? zone.replace('leg', 'paw') : zone, side: isSided ? mark.side : side };
}

/** « la tache des yeux est juste sur l'œil gauche » : d'abord laquelle, puis où. */
function dropTopic(part) {
  const [named, next] = part.zones;
  return named.isKnownMark && next && !next.isAnd ? { ...part, zones: part.zones.slice(1) } : part;
}

/** « non, l'autre oreille », « la même sur le dos » : la même marque ailleurs, ou aussi ailleurs. */
function place(part, { meant, isCopy }) {
  const [mark] = meant;
  const spots = placesOf(part).map((spot) => settleSpot(spot, mark));
  const added = spots.map((spot) => putOn({ ...mark, ...spot, size: part.saidSize ?? mark.size }));
  return { orders: isCopy ? added : [...meant.map(takeOff), ...added], meant: added };
}

/** « l'oreille est trop foncée » : ses marques à cet endroit, et la nuance. */
const isToned = ({ zones, colours, isRemoved }) => !colours.length && !isRemoved && zones.some(({ tone, isCompared }) => tone && isCompared);
const marksOf = (part, marks) => placesOf(part).flatMap((spot) => marksAt(marks, spot));

/** « plutôt marron », « un peu plus foncée » : la même marque, d'une autre couleur (à droite, s'il le dit aussi). */
function recolour(part, { meant, isEvery }) {
  const saidSize = isEvery ? undefined : part.saidSize; // « mets tout en marron » : « tout » n'est pas une taille
  const tone = [part.first, ...part.zones].find((head) => head.tone)?.tone;
  const orders = meant.flatMap((mark) => {
    const colours = part.colours.length ? part.colours : [{ color: nextTone(nameOf(mark.color), tone) }];
    const side = colours.find((colour) => colour.side)?.side ?? placeOf(mark).side;
    const painted = addOrders({ ...part, colours, zones: [{ ...placeOf(mark), side }], isAround: true, size: saidSize ?? mark.size });
    const isMoved = side !== placeOf(mark).side || mark.at;
    return [...(isMoved ? [takeOff(mark)] : []), ...painted.map((order) => (mark.at ? { ...order, at: mark.at } : order))];
  });
  return { orders, meant: orders.filter((order) => order.do === 'add') };
}

const STEPS = { s: -1, m: 0, l: 1 };
/** « plus petite » : d'un cran ; « toute petite », « c'est une petite tache » : petite. */
function resize(part, { marks, meant }) {
  const there = part.zones.length ? marksOf(part, marks) : meant;
  const chosen = there.length || !part.zones.some(({ isOn }) => isOn) ? there : meant; // « le noir va trop loin sur la joue »
  if (!chosen.length) return readPart(part);
  const sizeOf = ({ size }) => (part.isStep ? MARK_SIZES[MARK_SIZES.indexOf(size) + STEPS[part.size]] ?? size : part.size);
  const resized = chosen.map((mark) => ({ ...mark, size: sizeOf(mark) }));
  return { orders: resized.map(({ zone, side, size }) => ({ do: 'resize', zone, side, size })), meant: resized };
}

/** « enlève la tache de la patte » : celles qui y sont vraiment, même si c'est au bout. */
function remove(part, { marks, added }) {
  const read = readPart(part);
  const isEvery = part.zones.some(({ hasMarks }) => hasMarks); // « pas de taches sur la tête »
  const found = read.orders.flatMap((order) => (order.zone ? marksAt(marks, order, isEvery).map((mark) => ({ ...order, zone: mark.zone })) : [order]));
  if (found.length) return { orders: found };
  // « blanche derrière mais pas devant » : devant, il n'y a rien à enlever ; mais « toutes blanches sauf devant ».
  // « les pieds blancs mais pas la jambe » : là non plus.
  const isIn = (spot, order) => isSameLimb(spot, order) && isMet(spot, order) && !(legOf(spot)[2] === 'paw' && legOf(order)[2] === 'leg');
  const isElsewhere = added.length > 0 && !added.some((spot) => read.orders.some((order) => isIn(spot, order)));
  return isDenied(part) && isElsewhere ? { orders: [] } : read;
}

/** « c'est l'inverse » : ce qui est à gauche passe à droite ; « tu as inversé le dos et le ventre » : ce qui est sur l'un passe sur l'autre. */
function swap({ marks, meant: [mark] }, places) {
  const zones = places.length ? places.map(({ zone }) => zone) : [mark.zone];
  if (zones.length === 2 && zones[0] !== zones[1]) {
    const there = marks.filter(({ zone }) => zones.includes(zone));
    const facing = (one) => places[zones[0] === one.zone ? 1 : 0];
    return { orders: [...there.map(takeOff), ...there.map((one) => putOn({ ...one, ...facing(one) }))] };
  }
  const sided = marks.filter(({ zone, side }) => zones.includes(zone) && side !== 'both');
  return { orders: [...sided.map(takeOff), ...sided.map((one) => putOn({ ...one, side: otherSide(one.side) }))] };
}

/** Un endroit sans couleur : la tache est-elle là plutôt que là-bas, ou là aussi ? Sinon, il en veut une autre : on demande la couleur. */
function readPlace(said, talk) {
  const part = dropTopic(said);
  const { first, zones } = part;
  const spots = placesOf(part).map((spot) => settleSpot(spot, talk.meant[0]));
  const isBeside = spots.some(({ zone }) => talk.meant.some((mark) => mark.zone === zone));
  const isWider = isBeside && spots.some(({ side }) => side === 'both');
  const isCopy = talk.isCopy || (first.isAnd && !talk.isGoingOn) || first.isToo || isWider || zones.some(({ isSame }) => isSame);
  const isMoved = talk.isFix || talk.isGoingOn || first.isIs || first.isIt || first.isOther || part.isKnownMark || isBeside;
  // « la tache de la queue », et rien de plus, quand il en a une : on demande quoi en faire.
  const isAnother = part.isKnownMark && !talk.isFix && !first.isIs && marksOf(part, talk.marks).some((mark) => !talk.meant.includes(mark));
  return (isCopy || isMoved) && !isAnother ? place(part, { ...talk, isCopy }) : readPart(part);
}

const isPlaceOnly = (part, isAlike) => part.zones.length > 0 && !part.colours.length && !part.usual.length && !part.isRemoved && !part.isResized
  && !part.isIgnored && (!part.isNewMark || part.isKnownMark || isAlike || part.zones.some(({ isToo }) => isToo));

/** Une couleur sans endroit : celle de la tache, et non celle de l'animal (« il est marron ») ni une tache de plus (« une noire »). */
function isRecolouring(part, { isFix, isCopy, isPut, isGoingOn, isMarkSaid, isEvery }) {
  const { first, zones, colours, isRemoved, isResized, isNewMark, isKnownMark, isCoat, shade } = part;
  const isOneMore = isNewMark && !isKnownMark && !(isEvery && (first.isIs || isPut)) && !(isFix && !isCopy); // mais « j'ai dit une tache blanche »
  if (zones.length || isRemoved || isResized || isOneMore) return false;
  const isIt = !first.who || first.who === 'it' || (first.who === 'elle' && (isFix || isMarkSaid));
  if (!colours.length) return isIt && !!first.tone;
  const isMore = first.isAnd || first.isHas || (first.isOf && first.isMany === false && !first.isIs); // « et du blanc »
  return !!shade || (isIt && (isFix || isGoingOn || !isMore) && (!isCoat || !!first.who || isEvery));
}

/** « change la joue en blanc », « non, c'est la droite qui est noire » : la marque qui y est déjà, ou celle qui était du mauvais côté. */
function repaint(part, { marks, meant, isFix, isCopy, isPut, isDenial, isRemoving }) {
  const read = readPart(part);
  // « la tache noire est sur le dos », « … plutôt sur le dos » : et pas là où elle est
  // « … the right ear is the black one » : la noire est là
  const isThatOne = part.colours.some(({ isIs, isKnownMark }) => isIs && isKnownMark);
  const isMoved = part.isKnownMark && part.zones.length > 0 && (part.zones[0].isIs || isThatOne || (isFix && !marksOf(part, marks).length));
  if ((isMoved || (!isRemoving && part.usual.some(({ isOnly }) => isOnly))) && !isDenial && !isCopy) {
    const colours = [...part.colours.map(({ color }) => color), ...part.usual.map(({ usual }) => usual)];
    const moved = meant.filter((mark) => colours.some((color) => isColoured(mark, color)));
    return { ...read, orders: [...moved.map(takeOff), ...read.orders] };
  }
  const isThere = ({ do: what, ...spot }) => what === 'add' && marks.some((mark) => isSameLimb(mark, spot) && isMet(mark, spot) && isColoured(mark, spot.color));
  if (isRemoving && part.isOnly && read.orders.every(isThere)) return { orders: [] }; // « pas derrière, que devant » : elles y sont déjà
  if (isCopy || part.isNewMark || !(isFix || isPut || part.isOnly)) return read;
  const orders = read.orders.flatMap((order) => {
    if (order.do !== 'add') return [order];
    const there = marks.filter((mark) => isSameLimb(mark, order) && isMet(mark, order)).at(-1);
    const isOneOfTwo = there?.side === 'both' && ['left', 'right'].includes(order.side); // « il n'a que la gauche » : plus la droite
    if (there) {
      const spot = settleSpot(order, there);
      const isJustTip = legOf(spot)[2] === 'paw' && legOf(there)[2] === 'leg' && isColoured(there, order.color); // « il n'y a que le bout de blanc »
      return [...(isOneOfTwo || isJustTip ? [takeOff(there)] : []), { ...order, ...spot, size: part.saidSize ?? there.size }];
    }
    const wrong = isFix && !isDenial ? meant.filter((mark) => isSameLimb(mark, order) && isColoured(mark, order.color)) : [];
    return [...wrong.map(takeOff), order];
  });
  const others = part.isOnly && !isRemoving ? findOthers(marks, orders.filter((order) => order.do === 'add')) : [];
  return { ...read, orders: [...others.map(takeOff), ...orders] };
}

/** « garde la tache du dos » : rien à changer ; « garde que celle du dos » : enlève les autres. */
function keep(part, { marks }) {
  const kept = part.zones.length ? marksOf(part, marks) : marks.filter((mark) => part.colours.some(({ color }) => isColoured(mark, color)));
  return { orders: part.isOnly && kept.length ? marks.filter((mark) => !kept.includes(mark)).map(takeOff) : [] };
}

function correctPart(part, talk) {
  if (part.isKept && !(part.zones.length && part.colours.length)) return keep(part, talk);
  if (!talk.meant.length) return part.isRemoved ? remove(part, talk) : readPart(part);
  if (isDenied(part) && talk.isReplaced) return { orders: [] };
  const shaded = isToned(part) ? marksOf(part, talk.marks) : [];
  if (shaded.length) return recolour(part, { meant: shaded });
  if (isPlaceOnly(part, talk.isAlike)) return readPlace(part, talk);
  if (isRecolouring(part, talk)) return recolour(part, talk);
  if (part.isIgnored) return readPart(part);
  if (part.isResized) return resize(part, talk);
  return part.isRemoved ? remove(part, talk) : repaint(part, talk);
}

/** « enlève la tache de la joue, il n'en a pas » : une fois suffit, tant qu'elle n'est pas remise. */
function skipGone(marks) {
  const gone = new Set();
  return (order) => {
    const there = order.zone ? marksAt(marks, order) : marks.filter((mark) => isColoured(mark, order.color));
    const isGone = there.length > 0 && there.every((mark) => gone.has(mark));
    if (order.do === 'remove') there.forEach((mark) => gone.add(mark));
    else if (order.do === 'add') marks.filter((mark) => mark.zone === order.zone && isMet(mark, order)).forEach((mark) => gone.delete(mark));
    return order.do !== 'remove' || !isGone;
  };
}

/** Les ordres de chaque morceau, quand on sait quelles marques il a déjà. words : tous ses mots ; isUndone : « enlève-la ». */
export function readCorrections(parts, { marks, words, isUndone }) {
  const has = (key) => words.some((word) => word[key]);
  const isMarkSaid = (isMany) => words.some((word, i) => {
    const before = words[i - 1];
    if (word.kind !== 'mark' || !!(word.isMany || before?.isMany) !== isMany) return false; // « toutes les tache »
    return before?.isHard || (before?.kind === 'article' && !before.isNew && !before.count);
  });
  const isAll = words.some(({ kind }, i) => kind === 'whole' && words[i - 1]?.kind === 'put' && words[i + 1]?.typed === 'en');
  const isEvery = isMarkSaid(true) || isAll; // « les taches », « mets tout en marron »
  const talk = {
    marks, meant: findMeant(marks, parts, isEvery), added: [], isDenial: parts.some(isDenied), isFix: has('isFix') || parts.some(isDenied),
    isRemoving: parts.some(({ isRemoved }) => isRemoved), isCopy: has('isCopy'), isAlike: has('isAlike'), isPut: words.some(({ kind }) => kind === 'put'),
    isEvery, isMarkSaid: isEvery || isMarkSaid(false),
  };
  const isPaintable = ({ colours }) => !colours.length || colours.some(({ color }) => color); // « pas noir, rose » : au moins, pas noir
  talk.isReplaced = parts.some((part) => isPlaceOnly(part, talk.isAlike) || (isRecolouring(part, talk) && isPaintable(part)));
  if (isUndone) return [{ orders: talk.meant.map(takeOff) }, ...parts.map(readPart)]; // « enlève-la et mets la queue en blanc »
  const places = parts.filter((part) => isPlaceOnly(part));
  const isPlaced = words.some((word) => word.isSwap && word.isFix) && places.length === 1 && !places[0].zones[0].isMany; // « swap it to the right »
  // « c'est l'inverse, blanc sur le dos et noir sur le ventre » : c'est tout dit
  const isToldAll = parts.some((part) => part.zones.length && part.colours.some(({ color }) => !marksOf(part, marks).some((mark) => isColoured(mark, color))));
  if (has('isSwap') && talk.meant.length && !isPlaced && !isToldAll) return [swap(talk, places.flatMap((part) => placesOf(part)))];
  const isNotGone = skipGone(marks);
  return parts.map((part) => {
    const read = correctPart(part, talk);
    read.orders = read.orders.filter(isNotGone);
    if (read.meant) Object.assign(talk, { meant: read.meant, isGoingOn: true }); // « plus petite, et blanche » : toujours la même
    talk.added.push(...read.orders.filter((order) => order.do === 'add'));
    return read;
  });
}
