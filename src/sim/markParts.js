// Quelle couleur va avec quel endroit ? « une tache noire sur le front les pattes blanches » : la phrase est coupée en
// morceaux (des endroits et leurs couleurs), et parmi toutes les façons de couper, on garde la moins étrange : celle qui
// coûte le moins. Une seule règle pour le français, l'anglais et la dictée sans ponctuation. (src/sim/markWords.js)

/** Ce que coûte ce qui est étrange. */
const COST = {
  lonely: 5, // un endroit sans couleur, ou une couleur sans endroit
  newMark: 3, // « … une tache » de plus au milieu d'un morceau
  torn: 2, // couper entre « blanc » et « sur le ventre »
  misplaced: 2, // « noire oreille » : l'adjectif du mauvais côté
  layered: 1.5, // deux couleurs au même endroit
  postponed: 1, // « ear black » : en anglais, l'adjectif vient plutôt avant
  gap: 1, // deux mots qui se suivent sans rien pour les relier
};

const isLinked = (head) => head.isAnd || head.isStop;

/** Ce que coûte de lire ces deux mots, qui se suivent, dans le même morceau. */
function linkCost(before, head) {
  if (head.isCut || before.kind === 'bare' || head.kind === 'bare') return Infinity;
  // « pas de blanc sur le dos, l'oreille noire » : ce qu'on enlève et ce qu'on met ne vont pas ensemble.
  if (before.isRemoved && !head.isRemoved && !head.isIs) return Infinity;
  const isPlaced = head.isOn || head.isOf;
  if (before.kind === head.kind) {
    if (before.isRemoved !== head.isRemoved) return Infinity;
    if (head.kind === 'colour') return COST.layered + (head.hasMark || head.isNew ? COST.newMark : 0);
    return (head.hasMark ? Infinity : 0) + (isLinked(head) ? 0 : COST.gap);
  }
  const extra = (before.hasMark && head.hasMark ? COST.newMark : 0) + (isLinked(head) ? COST.gap : 0);
  if (head.kind === 'zone') return extra + (before.isEnglish || isPlaced ? 0 : COST.misplaced);
  return extra + (head.isEnglish && !head.isIs && !before.isOn ? COST.postponed : 0);
}

/** Un morceau entier tout seul : un endroit sans couleur ou une couleur sans endroit, sauf s'ils se suffisent. */
function aloneCost(part) {
  const kinds = new Set(part.map(({ kind }) => kind));
  if (kinds.size > 1 || kinds.has('bare')) return 0;
  const [first] = part;
  const isEnough = part.every(({ isRemoved }) => isRemoved) || (part.length === 1 && (first.isCoat || first.isCompared || (first.size && !first.hasMark && !first.isOn)));
  return isEnough ? 0 : COST.lonely;
}

function partCost(heads, from, to) {
  const part = heads.slice(from, to);
  let cost = aloneCost(part);
  let turns = 0;
  for (let i = 1; i < part.length; i++) {
    cost += linkCost(part[i - 1], part[i]);
    if (part[i].kind !== part[i - 1].kind) turns++;
  }
  if (turns > 1) return Infinity;
  const [first] = part;
  const isTorn = first.kind === 'zone' && (first.isOn || first.isOf) && !isLinked(first) && heads[from - 1]?.kind === 'colour';
  return cost + (isTorn ? COST.torn : 0);
}

/** Les morceaux d'une phrase : des listes de mots importants. */
export function splitParts(heads) {
  const best = [{ cost: 0, parts: [] }];
  for (let to = 1; to <= heads.length; to++) {
    best[to] = { cost: Infinity };
    for (let from = 0; from < to; from++) {
      const cost = best[from].cost + partCost(heads, from, to);
      if (cost < best[to].cost) best[to] = { cost, parts: [...best[from].parts, heads.slice(from, to)] };
    }
  }
  return best[heads.length].parts;
}
