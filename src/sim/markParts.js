// Quelle couleur va avec quel endroit ? « une tache noire sur le front les pattes blanches » : la phrase est coupée en
// morceaux (des endroits et leurs couleurs), et parmi toutes les façons de couper, on garde la moins étrange : celle qui
// coûte le moins. Une seule règle pour le français, l'anglais et la dictée sans ponctuation. (src/sim/markWords.js)

/** Ce que coûte ce qui est étrange. */
const COST = {
  sentence: 6, // un point au milieu
  lonely: 5, // un endroit sans couleur, ou une couleur sans endroit
  unsaid: 2, // une balzane sans sa couleur : on la connaît
  newMark: 3, // « … une tache » de plus au milieu d'un morceau
  clause: 3, // « … il manque », « … elle a », « … mets » : une autre phrase, sans point
  taken: 5, // « il est marron, le ventre | est blanc » : le ventre va avec la suite
  torn: 2, // commencer un morceau par « sur le ventre » : c'est la suite d'avant
  misplaced: 2, // « noires le ventre », « black his ears » : ce n'est pas l'ordre des mots
  layered: 1.5, // deux couleurs au même endroit
  gap: 1, // deux mots qui se suivent sans rien pour les relier
};

const isPlaced = (head) => head.isOn || head.isOf;
/** « … une autre sur le dos », « pas noir mais brun » : la phrase d'avant dit le reste. */
const isFollowing = (head) => head.isSame || (head.kind === 'colour' && head.isBut);

/** « il est noir », « elles sont noires », « plus grande », « de grandes oreilles », « la queue aussi » : c'est déjà tout dit. */
const isComplete = (head) => (
  head.isCoat || head.isCompared || head.isToo || head.isThey || (head.kind === 'zone' && !!head.size && !head.hasMark && !head.isMarking)
);

/** Ce que coûte de lire ces deux mots, qui se suivent, dans le même morceau. */
function linkCost(before, head) {
  if (head.isCut || before.isToo || [before.kind, head.kind].includes('bare')) return Infinity;
  if (head.who && before.isMany && !before.hasMark) return Infinity; // « il a de grandes oreilles, il est noir »
  if (head.isThey && !before.isMany) return Infinity; // « une sur le dos, une sur la fesse, elles sont noires »
  // « pas de blanc sur le dos, l'oreille noire » : ce qu'on enlève et ce qu'on met ne vont pas ensemble.
  if (before.isRemoved && !head.isRemoved && !(head.isIs && head.kind === 'colour')) return Infinity;
  if (before.kind === head.kind) {
    if (head.isOneHalf) return Infinity; // « sa tête est coupée en deux, un côté noir… »
    if (before.isRemoved !== head.isRemoved || isComplete(before)) return Infinity;
    if (before.kind === 'zone' && before.isSame) return Infinity; // « une autre sur le dos, le ventre blanc »
    if (before.usual && !head.usual && head.hasArticle && !isPlaced(head)) return Infinity; // « une étoile et les oreilles noires » : elle est blanche
    if (before.isNamed && !head.hasMark) return Infinity; // « a white spot and a brown tail » : la tache n'est pas marron
    if (head.kind === 'colour' && head.isClause) return Infinity; // « il a du noir, il a du blanc sur le ventre »
    if (head.kind === 'colour') return COST.layered + (head.hasMark ? COST.newMark : 0);
    return (head.hasMark ? Infinity : 0) + (head.isAnd ? 0 : COST.gap);
  }
  // « bai trois balzanes », « bai liste en tête » : elles sont blanches
  if (head.usual && (!isPlaced(head) || head.isSettled) && (head.isApart || !before.isEnglish)) return Infinity;
  if (head.kind === 'zone' && head.isHas && !isPlaced(head) && !before.isEnglish) return Infinity; // « mon akita roux a le ventre blanc »
  const isMisplaced = head.kind === 'zone' && !isPlaced(head) && !head.isRemoved && (!before.isEnglish || head.hasArticle || head.isApart);
  const isNewMark = head.hasMark && (!head.isHas || head.isClause); // mais « l'oreille a une tache noire »
  return (isNewMark ? COST.newMark : 0) + (head.isAnd ? COST.gap : 0) + (isMisplaced ? COST.misplaced : 0);
}

/** Un morceau entier tout seul : un endroit sans couleur ou une couleur sans endroit, sauf s'ils se suffisent. */
function aloneCost(part) {
  const isMixed = part.some(({ kind }) => kind !== part[0].kind);
  const isEnough = part.every(({ isRemoved }) => isRemoved) || isComplete(part[0]) || isFollowing(part[0]);
  if (isMixed || isEnough) return 0;
  return part.every(({ usual }) => usual) ? COST.unsaid : COST.lonely;
}

/** Une couleur, et un endroit qui est le sujet de la suite. (Mais « la tache noire de l'oreille est en fait marron ».) */
function isTaken(part, next) {
  const last = part.at(-1);
  const isSubject = last.kind === 'zone' && !isPlaced(last) && next?.kind === 'colour' && next.isIs && !next.who;
  return isSubject && part.some(({ kind }) => kind === 'colour');
}

/** « noir sur le dos, une étoile » : l'étoile est blanche ; mais « noir sur le dos et les chaussettes ». */
function hasOwnColour(part) {
  const at = part.findIndex(({ kind }) => kind === 'colour');
  const isShared = (head) => isPlaced(head) || head.hasMark || (head.isAnd && head.hasArticle && !head.isNew && !head.count);
  return at >= 0 && part.slice(at + 2).some((head) => head.kind === 'zone' && head.usual && !isShared(head));
}

/** links : ce que coûte de lire chaque mot avec celui d'avant. */
function partCost(heads, links, [from, to]) {
  const joined = links.slice(from + 1, to).reduce((sum, link) => sum + link, 0);
  if (joined === Infinity || heads[from].isJoined) return Infinity;
  const part = heads.slice(from, to);
  // « a black face with a white stripe » : la même tête
  const turns = part.filter(({ kind, isWith }, i) => i > 0 && kind !== part[i - 1].kind && !isWith).length;
  if (turns > 1 || hasOwnColour(part)) return Infinity;
  let cost = joined + aloneCost(part);
  if (isTaken(part, heads[to])) cost += COST.taken;
  if (part[0].kind === 'zone' && isPlaced(part[0])) cost += part[0].isAnd ? COST.gap : COST.torn;
  return cost;
}

/** Ce que coûte de passer d'une phrase à l'autre ; mais « sur la tête, il y a une tache noire » n'en fait qu'une. */
function crossingCost(before, { isSentence, isClause }, isFirst) {
  const isOpening = before.kind === 'zone' && before.isOn && (isFirst || before.isApart);
  return (isSentence ? COST.sentence : 0) + (isClause && !isOpening ? COST.clause : 0);
}

/** Les morceaux d'une phrase : des listes de mots importants. */
export function splitParts(heads) {
  const links = heads.map((head, i) => (i > 0 ? linkCost(heads[i - 1], head) + crossingCost(heads[i - 1], head, i === 1) : 0));
  const best = [{ cost: 0, parts: [] }];
  for (let to = 1; to <= heads.length; to++) {
    best[to] = { cost: Infinity };
    for (let from = 0; from < to; from++) {
      const cost = best[from].cost + partCost(heads, links, [from, to]);
      if (cost < best[to].cost) best[to] = { cost, parts: [...best[from].parts, heads.slice(from, to)] };
    }
  }
  return best[heads.length].parts;
}
