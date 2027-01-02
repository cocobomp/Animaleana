// 🎲 Un prénom d'enfant au hasard, pour qui ne sait pas quoi écrire (le dé de « Nouvelle partie », src/ui/playerName.js).
// Des prénoms courants, filles et garçons mêlés, dans la langue du jeu.

export const PLAYER_NAMES = {
  fr: ['Léa', 'Jules', 'Emma', 'Hugo', 'Chloé', 'Louis', 'Inès', 'Nathan', 'Zoé', 'Lucas', 'Manon', 'Tom', 'Lina', 'Noah',
    'Camille', 'Sacha', 'Alice', 'Arthur', 'Jade', 'Gabriel', 'Lou', 'Timéo', 'Rose', 'Malo'],
  en: ['Lily', 'Jack', 'Emma', 'Leo', 'Mia', 'Noah', 'Ava', 'Sam', 'Ruby', 'Max', 'Grace', 'Oliver', 'Isla', 'Finn',
    'Chloe', 'Theo', 'Zoe', 'Ben', 'Ella', 'Alex', 'Poppy', 'Harry', 'Daisy', 'Oscar'],
};

const key = (name) => String(name ?? '').trim().toLocaleLowerCase();

/**
 * Un prénom de la langue lang (le français sinon), autre que ceux de taken (le prénom déjà écrit, ceux des autres
 * parties) : le dé change toujours le prénom. Tous pris : n'importe lequel, sauf celui qui est écrit (taken[0]).
 */
export function pickPlayerName(lang, taken = [], rng = Math.random) {
  const names = PLAYER_NAMES[lang] ?? PLAYER_NAMES.fr;
  const used = new Set(taken.map(key));
  const free = names.filter((n) => !used.has(key(n)));
  const pool = free.length ? free : names.filter((n) => key(n) !== key(taken[0]));
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}
