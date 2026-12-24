// 🪙 La pièce du jeu, la seule icône en couleurs : un disque d'or frappé d'un fer à cheval. Son bord foncé la détache du
// crème comme du sombre ; le fer est épais pour rester net à 14 px (le compteur) comme à 40 px (les pièces qui volent).

const EDGE = '#a8671a';
const RELIEF = '#8a5210';
const SHOE = 'M9.2 17.2C7.6 15.3 7 13.4 7 11.6c0-3 2.1-5 5-5s5 2 5 5c0 1.8-.6 3.7-2.2 5.6';

export const COIN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
  + '<defs><linearGradient id="or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#e9a72f"/></linearGradient></defs>'
  + `<circle cx="12" cy="12" r="11" fill="${EDGE}"/><circle cx="12" cy="12" r="9.5" fill="url(#or)"/>`
  + `<path d="${SHOE}" fill="none" stroke="${RELIEF}" stroke-width="2.7"/></svg>`;
