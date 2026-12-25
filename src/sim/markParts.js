// Quelle couleur va avec quel endroit ? « une tache noire sur le front les pattes blanches » : la phrase est coupée en
// morceaux (des endroits et leurs couleurs), et parmi toutes les façons de couper, on garde la moins étrange : celle qui
// coûte le moins. Une seule règle pour le français, l'anglais et la dictée sans ponctuation. (src/sim/markWords.js)

/** Ce que coûte ce qui est étrange. */
const COST = {
  split: 20, // « le nez et le ventre | sont feu » : c'est pour les deux
  sentence: 6, // un point au milieu
  lonely: 5, // un endroit sans couleur, ou une couleur sans endroit
  unsaid: 2, // une balzane sans sa couleur : on la connaît
  newMark: 3, // « … une tache » de plus au milieu d'un morceau
  clause: 3, // « … il manque », « … elle a », « … mets » : une autre phrase, sans point
  taken: 5, // « il est marron, le ventre | est blanc » : le ventre va avec la suite
  torn: 2, // commencer un morceau par « sur le ventre » : c'est la suite d'avant
  misplaced: 2, // « noires le ventre », « black his ears » : ce n'est pas l'ordre des mots
  layered: 1.5, // deux couleurs au même endroit
  loose: 1.5, // « les oreilles, noires »
  gap: 1, // deux mots qui se suivent sans rien pour les relier
  uneven: 0.5, // « blanc sur le ventre et pattes | et son oreille est noire »
};

/** Un morceau plus long que cela n'est plus une phrase d'enfant (et « dos dos dos… » prendrait trop de temps). */
const MAX_PART = 12;

const isPlaced = ({ isOn, isOf, isSome }) => isOn || (isOf && !isSome);
/** « … une autre sur le dos », « pas noir mais brun » : la phrase d'avant dit le reste. */
const isFollowing = (head) => head.isSame || (head.kind === 'colour' && head.isBut);

/** « il est noir », « elles sont noires », « plus grande », « de grandes oreilles », « la queue aussi » : c'est déjà tout dit. */
const isComplete = (head) => (
  head.isCoat || head.isCompared || head.isToo || head.isThey || (head.kind === 'zone' && !!head.size && !head.hasMark && !head.isMarking)
);

/** « sur la tête, il y a une tache noire » : une seule phrase, qui commence par l'endroit. */
const isOpening = (before, head) => before.kind === 'zone' && isPlaced(before) && before.isApart && !!(head?.isClause || head?.who);

/** Ce que coûte de lire ces deux mots, qui se suivent, dans le même morceau. */
function linkCost(before, head) {
  if (head.isCut || before.isToo || [before.kind, head.kind].includes('bare')) return Infinity;
  if (head.who && before.isMany && !before.hasMark) return Infinity; // « il a de grandes oreilles, il est noir »
  if (head.isThey && !before.isMany) return Infinity; // « une sur le dos, une sur la fesse, elles sont noires »
  // « pas de blanc sur le dos, l'oreille noire » : ce qu'on enlève et ce qu'on met ne vont pas ensemble.
  if (before.isRemoved && !head.isRemoved && !(head.isIs && head.kind === 'colour')) return Infinity;
  if (head.kind === 'zone' && head.isClause && !isPlaced(head)) return Infinity; // « du blanc sur le dos, fais la queue noire »
  if (before.kind === head.kind) {
    if (head.isOneHalf) return Infinity; // « sa tête est coupée en deux, un côté noir… »
    if (before.isRemoved !== head.isRemoved || isComplete(before)) return Infinity;
    if (before.kind === 'zone' && before.isSame) return Infinity; // « une autre sur le dos, le ventre blanc »
    if (before.usual && !head.usual && !head.isJoined && (head.isClause || !isPlaced(head))) return Infinity; // « une étoile et les oreilles noires » : elle est blanche
    if (before.isNamed && !head.hasMark) return Infinity; // « a white spot and a brown tail » : la tache n'est pas marron
    if (head.kind === 'colour' && head.isClause) return Infinity; // « il a du noir, il a du blanc sur le ventre »
    if (head.kind === 'colour') return COST.layered + (head.hasMark || (head.isOf && head.isApart) ? COST.newMark : 0); // « blanc, du noir sur… »
    if (head.hasMark) return Infinity;
    return (head.isAnd ? 0 : COST.gap) + (head.hasArticle && !before.hasArticle ? COST.uneven : 0);
  }
  // « bai trois balzanes », « bai liste en tête » : elles sont blanches
  if (head.usual && (!isPlaced(head) || head.isSettled) && (head.isApart || !before.isEnglish)) return Infinity;
  if (head.kind === 'zone' && head.isHas && !isPlaced(head) && !before.isEnglish) return Infinity; // « mon akita roux a le ventre blanc »
  const isMisplaced = head.kind === 'zone' && !isPlaced(head) && !head.isRemoved && (!before.isEnglish || head.hasArticle || head.isApart);
  const isNewMark = head.hasMark && (!head.isHas || head.isClause) && !isOpening(before, head); // mais « l'oreille a une tache noire »
  const isLoose = head.kind === 'colour' && head.isApart && !head.isIs && !isOpening(before, head);
  return (isNewMark ? COST.newMark : 0) + (head.isAnd ? COST.gap : 0) + (isMisplaced ? COST.misplaced : 0) + (isLoose && !head.isAnd ? COST.loose : 0);
}

/** Un morceau entier tout seul : un endroit sans couleur ou une couleur sans endroit, sauf s'ils se suffisent. */
function aloneCost(part, next) {
  const isMixed = part.some(({ kind }) => kind !== part[0].kind);
  const isEnough = part.every(({ isRemoved }) => isRemoved) || isComplete(part[0]) || isFollowing(part[0]) || next?.isOneHalf;
  if (isMixed || isEnough) return 0;
  return part.every(({ usual }) => usual) ? COST.unsaid : COST.lonely;
}

/** Une couleur, et un endroit qui est le sujet de la suite. (Mais « la tache noire de l'oreille est en fait marron ».) */
function isTaken(part, next) {
  const last = part.at(-1);
  const isSubject = next?.kind === 'colour' && next.isIs && !next.who && !next.hasArticle;
  return last.kind === 'zone' && !isPlaced(last) && (isSubject || next?.isOneHalf) && part.some(({ kind }) => kind === 'colour');
}

/** « noir sur le dos, une étoile » : l'étoile est blanche ; mais « noir sur le dos et les chaussettes ». */
function hasOwnColour(part) {
  const at = part.findIndex(({ kind }) => kind === 'colour');
  const isShared = (head) => (isPlaced(head) && !head.isSettled) || head.hasMark || (head.isAnd && head.hasArticle && !head.isNew && !head.count);
  return at >= 0 && part.slice(at + 2).some((head) => head.kind === 'zone' && head.usual && !isShared(head));
}

/** « c'est bon pour les oreilles, la queue, elle, est blanche », « une balzane, et sur le dos il y a du noir » : le dernier seul. */
const isOnlyLast = (part) => part.some((head, i) => {
  const [first, before] = [part[i - 2], part[i - 1]];
  if (first?.kind !== 'zone' || before.kind !== 'zone' || head.kind !== 'colour') return false;
  const isSubject = !!head.who || (!!head.isIs && before.isApart && !!first.usual); // « une liste, la patte avant est noire »
  return isOpening(before, head) || (isSubject && !before.isAnd);
});

/** links : ce que coûte de lire chaque mot avec celui d'avant. */
function partCost(heads, links, [from, to]) {
  const joined = links.slice(from + 1, to).reduce((sum, link) => sum + link, 0);
  if (joined === Infinity) return Infinity;
  const part = heads.slice(from, to);
  // « a black face with a white stripe » : la même tête
  const isOnePlace = part.filter(({ kind }) => kind === 'zone').length === 1;
  const turns = part.filter(({ kind, isWith }, i) => i > 0 && kind !== part[i - 1].kind && !(isWith && isOnePlace)).length;
  if (turns > 1 || hasOwnColour(part) || isOnlyLast(part)) return Infinity;
  let cost = joined + aloneCost(part, heads[to]);
  if (part[0].isJoined) cost += COST.split;
  if (isTaken(part, heads[to])) cost += COST.taken;
  if (part[0].kind === 'zone' && isPlaced(part[0]) && !isOpening(...part)) cost += part[0].isAnd ? COST.gap : COST.torn;
  return cost;
}

/** Ce que coûte de passer d'une phrase à l'autre. */
const crossingCost = (before, head) => (
  (head.isSentence ? COST.sentence : 0) + (head.isClause && !isOpening(before, head) ? COST.clause : 0)
);

/** Les morceaux d'une phrase : des listes de mots importants. */
export function splitParts(heads) {
  const links = heads.map((head, i) => (i > 0 ? linkCost(heads[i - 1], head) + crossingCost(heads[i - 1], head) : 0));
  const best = [{ cost: 0, parts: [] }];
  for (let to = 1; to <= heads.length; to++) {
    best[to] = { cost: Infinity };
    for (let from = Math.max(0, to - MAX_PART); from < to; from++) {
      const cost = best[from].cost + partCost(heads, links, [from, to]);
      if (cost < best[to].cost) best[to] = { cost, parts: [...best[from].parts, heads.slice(from, to)] };
    }
  }
  return best[heads.length].parts;
}
