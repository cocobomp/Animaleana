// Qui dort dans quel panier, et où le poser dans la maison des animaux : un panier par chien et par chat, un grand pour
// une mère et ses petits, rangés contre les murs puis au milieu, sans jamais se toucher. Règles seules, en mètres.

import { lifeStage } from './animal.js';
import { bedSize, lyingSize } from './petBeds.js';

const GAP = 0.14; // (entre deux paniers)
const WIDE_GAP = 0.26; // (peu de paniers : on les espace, pas plus)
export const BED_RIM = 0.1; // (le bord autour de la place où l'on dort)
const PUP_GAP = 0.03;
const PUPS_PER_ROW = 4;
const MAX_NEST = { w: 1.6, d: 1.3 }; // (un panier partagé entre copains)
const BESIDE = 0.2; // (un seul panier : on se tient à côté)
const PUP_FAN = 0.22; // (les petits en éventail contre leur mère)
// (rad) : tourné, couché en travers, la tête un peu vers nous ; un chat, sa frimousse de face ; sous la tente, à l'entrée.
const ASLEEP = { dog: 1.15, cat: 0.6 };
const IN_TENT = 0.18;

const LEFT = -3.78; // (les murs, l'arbre à chat au fond à droite, le meuble des gamelles à gauche de la porte)
const BACK = { from: LEFT, to: 2.62, back: -2.3, deep: 1.5, middle: 0 }; // (en face de la porte)
const AISLE = 0.5; // (de quoi marcher entre deux rangées)
const FRONT_LINE = 1.1; // (au-delà : l'entrée, toujours libre)
const DOOR_WALL = 2.27;
const SIDE_DEEP = 1.5;

/**
 * Les bandes de sol où l'on aligne des paniers, une fois le mur du fond rempli jusqu'à la ligne front (repère du
 * bâtiment) : le mur de gauche, le milieu, puis de chaque côté de la porte. Le dos des paniers suit la ligne ; turn :
 * vers où ils s'ouvrent (0 : vers la porte) ; deep : profondeur libre.
 */
const otherStrips = (front) => [
  { along: 'z', from: front + GAP, to: 1.35, back: LEFT, turn: Math.PI / 2, deep: SIDE_DEEP },
  { along: 'x', from: -1.3, to: 2.95, back: front + AISLE, turn: 0, deep: FRONT_LINE - front - AISLE },
  { along: 'x', from: -2.3, to: -0.85, back: DOOR_WALL, turn: Math.PI, deep: DOOR_WALL - FRONT_LINE - GAP },
  { along: 'x', from: 0.85, to: 2.15, back: DOOR_WALL, turn: Math.PI, deep: DOOR_WALL - FRONT_LINE - GAP },
];

const isPupOf = (a, mother) => lifeStage(a) === 'baby' && !!a.parents?.includes(mother.id);

/**
 * Les groupes qui partagent un panier : la mère et ses petits d'abord, puis chacun le sien. Un petit à qui l'on a choisi
 * un panier (bed) dort dans le sien.
 */
export function bedGroups(animals) {
  const left = new Set(animals);
  const groups = [];
  for (const mother of animals) {
    if (mother.sex !== 'f' || !left.has(mother)) continue;
    const babies = animals.filter((b) => left.has(b) && b !== mother && !b.bed && isPupOf(b, mother));
    if (!babies.length) continue;
    groups.push([mother, ...babies]);
    for (const one of [mother, ...babies]) left.delete(one);
  }
  for (const one of left) groups.push([one]);
  return groups;
}

const PUP_GAP_SIDES = PUP_GAP * 3;

/** Coupe la liste en rangées : une nouvelle rangée quand la précédente est pleine. */
function rowsOf(list, length, max) {
  const rows = [];
  let used = Infinity;
  for (const a of list) {
    const need = length(a) + PUP_GAP;
    if (used + need > max) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(a);
    used += need;
  }
  return rows;
}

/**
 * Les rangées d'un panier, du fond vers le devant : les grands couchés en travers, l'un derrière l'autre (deux petits
 * copains bout à bout), puis les petits de la mère, côte à côte, le nez contre elle.
 */
function nestRows(group) {
  const pups = group.filter((a, i) => i > 0 && isPupOf(a, group[0]));
  const grown = group.filter((a) => !pups.includes(a));
  const wide = Math.max(bedSize(group[0]).w - PUP_GAP_SIDES, ...grown.map((a) => lyingSize(a).l + PUP_GAP));
  const most = Math.max(wide, Math.min(pups.length, PUPS_PER_ROW) * Math.max(0, ...pups.map((a) => lyingSize(a).w + PUP_GAP)));
  const side = (row) => row.reduce((sum, a) => sum + lyingSize(a).l + PUP_GAP, 0);
  const front = (row) => row.reduce((sum, a) => sum + lyingSize(a).w + PUP_GAP, 0);
  return [
    ...rowsOf(grown, (a) => lyingSize(a).l, wide).map((list) => ({ list, across: true, w: side(list), d: Math.max(...list.map((a) => lyingSize(a).w)) })),
    ...rowsOf(pups, (a) => lyingSize(a).w, most + PUP_GAP).map((list) => ({ list, across: false, w: front(list), d: Math.max(...list.map((a) => lyingSize(a).l)) })),
  ];
}

/** L'intérieur du panier d'un groupe : { w, d }. */
export function nestSize(group) {
  const own = bedSize(group[0]);
  if (group.length === 1) return own;
  const rows = nestRows(group);
  const deep = rows.reduce((sum, r) => sum + r.d + PUP_GAP, PUP_GAP_SIDES);
  return { w: Math.max(own.w, ...rows.map((r) => r.w + PUP_GAP_SIDES)), d: Math.max(own.d, deep) };
}

/** De combien il est tourné quand il dort seul dans ce modèle de panier. */
export const leanOf = (a, model) => (model === 'tent' ? IN_TENT : ASLEEP[a.species] ?? ASLEEP.dog);

/** Où chacun se couche dans son panier : [{ id, x, z, turn }] (centre du panier : 0, 0 ; +z : devant). */
export function nestPlaces(group, { d, model }, seed = 0) {
  const side = seed % 2 ? -1 : 1;
  if (group.length === 1) return [{ id: group[0].id, x: 0, z: 0, turn: side * leanOf(group[0], model) }];
  const rows = nestRows(group);
  const spare = d - rows.reduce((sum, r) => sum + r.d, 0);
  const gap = spare / (rows.length + 1);
  const places = [];
  let z = -d / 2;
  for (const row of rows) {
    z += gap;
    let x = -row.w / 2;
    row.list.forEach((a, i) => {
      const need = (row.across ? lyingSize(a).l : lyingSize(a).w) + PUP_GAP;
      // (un petit sur trois regarde dehors, la tête sur le bord : on voit sa frimousse)
      const out = i % 3 === 1 ? 0 : Math.PI;
      const fan = (i - (row.list.length - 1) / 2) * PUP_FAN * (out ? -1 : 1);
      places.push({ id: a.id, x: x + need / 2, z: z + row.d / 2, turn: row.across ? (side * Math.PI) / 2 : out + fan });
      x += need;
    });
    z += row.d;
  }
  return places;
}

/** Le plus grand au milieu, les autres de part et d'autre, du plus grand au plus petit. */
function bigInMiddle(nests) {
  const row = [];
  nests.forEach((n, i) => (i % 2 ? row.unshift(n) : row.push(n)));
  return row;
}

/** Remplit une bande avec les premiers paniers qui y tiennent ; renvoie ceux qu'elle a pris, posés. */
function fillStrip(strip, waiting) {
  const taken = [];
  let used = 0;
  const room = strip.to - strip.from;
  for (const nest of [...waiting]) {
    const w = nest.w + BED_RIM * 2;
    if (nest.d + BED_RIM * 2 > strip.deep || used + w + (taken.length ? GAP : 0) > room) continue;
    used += w + (taken.length ? GAP : 0);
    taken.push(nest);
    waiting.splice(waiting.indexOf(nest), 1);
  }
  const spare = taken.length ? Math.min(WIDE_GAP - GAP, (room - used) / taken.length) : 0;
  const gap = GAP + Math.max(0, spare);
  const total = taken.reduce((sum, n) => sum + n.w + BED_RIM * 2, 0) + gap * (taken.length - 1);
  const middle = strip.middle ?? (strip.from + strip.to) / 2;
  let at = Math.min(strip.to - total, Math.max(strip.from, middle - total / 2));
  return bigInMiddle(taken).map((nest) => {
    const w = nest.w + BED_RIM * 2;
    const deep = nest.d / 2 + BED_RIM;
    const front = strip.along === 'x' ? Math.cos(strip.turn) : Math.sin(strip.turn);
    const center = at + w / 2;
    at += w + gap;
    const across = strip.back + front * deep;
    return { ...nest, turn: strip.turn, ...(strip.along === 'x' ? { lx: center, lz: across } : { lx: across, lz: center }) };
  });
}

/** Range les paniers ; ce qui ne tient nulle part reste dans left. */
function arrange(nests) {
  // (les plus grands d'abord, contre le mur du fond ; à taille égale, toujours dans le même ordre)
  const waiting = [...nests].sort((a, b) => b.w - a.w || String(a.key).localeCompare(String(b.key)));
  const placed = fillStrip({ ...BACK, along: 'x', turn: 0 }, waiting);
  const front = Math.max(BACK.back + 1, ...placed.map((n) => n.lz + n.d / 2 + BED_RIM));
  for (const strip of otherStrips(front)) placed.push(...fillStrip(strip, waiting));
  return { placed, left: waiting };
}

/**
 * Où se tenir pour les voir : entre deux paniers du mur du fond (devant l'un d'eux, on le cacherait), près du milieu.
 * Renvoie x (repère du bâtiment).
 */
export function lookingSpot(room) {
  const row = room.filter((n) => n.turn === 0 && n.lz - n.d / 2 < BACK.back + BED_RIM * 2).sort((a, b) => a.lx - b.lx);
  if (!row.length) return 0;
  const edge = (n, side) => n.lx + side * (n.w / 2 + BED_RIM);
  const gaps = row.slice(1).map((n, i) => (edge(row[i], 1) + edge(n, -1)) / 2);
  if (!gaps.length) return edge(row[0], 1) + BESIDE;
  return gaps.reduce((best, x) => (Math.abs(x) < Math.abs(best) ? x : best));
}

const nestOf = (group) => ({ group, key: group[0].id, ...nestSize(group) });

const hasPups = (group) => group.some((a) => isPupOf(a, group[0]));
const area = (group) => {
  const { w, d } = nestSize(group);
  return (w + BED_RIM * 2) * (d + BED_RIM * 2);
};

/** Les deux groupes d'une même espèce à qui partager un panier fait gagner le plus de place (null : aucun). */
function bestPair(groups) {
  let best = null;
  for (const [i, one] of groups.entries()) {
    for (const two of groups.slice(i + 1)) {
      if (one[0].species !== two[0].species || hasPups(one) || hasPups(two)) continue;
      const both = [...one, ...two].sort((a, b) => lyingSize(b).l - lyingSize(a).l);
      const size = nestSize(both);
      if (size.w > MAX_NEST.w || size.d > MAX_NEST.d) continue;
      const saved = (area(one) + area(two)) / area(both);
      if (!best || saved > best.saved) best = { saved, one, two, both };
    }
  }
  return best;
}

/** Trop de monde pour la pièce : deux copains se serrent. */
function squeeze(groups) {
  const best = bestPair(groups);
  return best ? [...groups.filter((g) => g !== best.one && g !== best.two), best.both] : groups;
}

/**
 * La chambre rangée : [{ group, key, w, d, lx, lz, turn }], un panier par animal (ou par famille). Quand la pièce est
 * pleine, des copains partagent un panier.
 */
export function bedRoom(animals) {
  let groups = bedGroups(animals);
  let plan = arrange(groups.map(nestOf));
  while (plan.left.length) {
    const next = squeeze(groups);
    if (next.length === groups.length) break;
    groups = next;
    plan = arrange(groups.map(nestOf));
  }
  return plan.placed;
}
