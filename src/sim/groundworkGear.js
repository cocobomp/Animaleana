// Le matériel du travail à pied, vendu à la sellerie (src/sim/gear.js l'ajoute à son catalogue ; tout ce qui a
// discipline: 'groundwork' va au rayon « Travail à pied »). Rien n'est obligatoire : on commence avec un licol ou une
// cordelette. slot 'hand' : c'est à TOI, dans ta main ou posé autour de toi. Aucun animal ne le porte, un seul suffit, et il
// voyage avec toi. Ce que ça change dans le jeu : src/sim/groundwork.js (reply, starsEarned) et groundworkCircle.js.

const HORSE = ['horse'];
const hand = (type, item) => ({ species: HORSE, slot: 'hand', type, discipline: 'groundwork', fx: {}, ...item });

export const GROUNDWORK_GEAR = {
  workStick: hand('workStick', { emoji: '🥢', price: 30, colors: ['orange', 'turquoise', 'purple', 'pink', 'black'] }),
  lungeLine: hand('lungeLine', { emoji: '➰', price: 25, colors: ['navy', 'red', 'turquoise', 'purple', 'green'] }),
  cavesson: {
    emoji: '🐴', price: 60, species: HORSE, slot: 'halter', type: 'halter', discipline: 'groundwork', sizes: ['pony', 'horse', 'draft'],
    colors: ['havana', 'black', 'brown'], fx: { comfort: 1 },
  },
  groundCones: hand('groundCones', { emoji: '🔶', price: 20, colors: ['orange', 'sky', 'green', 'pink'] }),
  groundPoles: hand('groundPoles', { emoji: '🚧', price: 45, colors: ['red', 'blue', 'green', 'purple', 'pink'] }),
};

/** Le stick montre où aller et de céder ; le caveçon l'aide à comprendre de ralentir, de tourner et de venir. */
const HELPS = {
  workStick: new Set(['faster', 'back', 'hips']),
  cavesson: new Set(['slower', 'change', 'come']),
};
/** Un peu de régularité en plus pour les étoiles : les plots dessinent le rond, il voit mieux les barres peintes. */
const BONUS = { groundCones: 0.05, groundPoles: 0.08 };
const PAINTED = new Set(['poles', 'jump']);

/** Cet ordre est-il plus clair pour lui avec ce matériel ? has(id) : tu l'as (ou il le porte). */
export const isClearer = (cmd, has) => Object.keys(HELPS).some((id) => HELPS[id].has(cmd) && has(id));

/** Ce que tes plots et tes barres peintes ajoutent à un exercice (starsEarned). */
export const gearBonus = (id, has) => (has('groundCones') ? BONUS.groundCones : 0) + (PAINTED.has(id) && has('groundPoles') ? BONUS.groundPoles : 0);

/** L'ordre du rayon. */
export const GROUNDWORK_ORDER = ['workStick', 'lungeLine', 'cavesson', 'groundCones', 'groundPoles'];

/** À toi, pas à un animal : dans ta main, ou posé autour de toi. */
export const isHandTool = (def) => def?.slot === 'hand';
