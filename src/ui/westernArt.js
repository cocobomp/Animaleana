// Les dessins des trois grandes cartes « Western » : le trèfle et ses tonneaux, la boucle du lasso autour d'un veau, le
// chapeau et les notes. Dessinés ici (aucune image à charger).

const wrap = (inner) => `<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">${inner}</svg>`;

const barrel = (x, y) => `<g transform="translate(${x} ${y})">
  <ellipse cx="0" cy="9.5" rx="8.4" ry="2.6" fill="#7a4d22" opacity=".28"/>
  <path d="M-6.6 -8.6C-7.6 -3-7.6 3-6.6 8.6 -3 10.4 3 10.4 6.6 8.6 7.6 3 7.6 -3 6.6 -8.6Z" fill="#c8402f"/>
  <path d="M-7.3 -3C-3 -1.4 3 -1.4 7.3 -3V2.6C3 4.2-3 4.2-7.3 2.6Z" fill="#fff6e4"/>
  <path d="M3.4 -9.4C4.6 -3 4.6 3 3.4 9.7 4.6 9.4 5.8 9 6.6 8.6 7.6 3 7.6 -3 6.6 -8.6Z" fill="#000" opacity=".16"/>
  <ellipse cx="0" cy="-8.6" rx="6.6" ry="2.3" fill="#e06a52"/></g>`;

const BARRELS = wrap(`
  <path d="M48 92C47 74 52 66 62 60 78 50 88 62 80 71 71 80 60 66 48 58 34 48 16 52 15 65 14 78 32 77 35 64 38 50 38 42 34 30 31 14 44 8 53 15 64 24 55 38 50 48 46 58 48 74 48 92"
    fill="none" stroke="#fff6e4" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1.5 6.2"/>
  ${barrel(45, 27)}${barrel(24, 63)}${barrel(71, 65)}`);

const LASSO = wrap(`
  <ellipse cx="47" cy="86" rx="25" ry="4.4" fill="#7a4d22" opacity=".26"/>
  <path d="M31 46C20 43 13 46 11 52 18 57 26 57 32 53ZM63 46C74 43 81 46 83 52 76 57 68 57 62 53Z" fill="#8a4526"/>
  <path d="M34 39C32 32 34 27 38 25 39 31 41 35 44 37ZM60 39C62 32 60 27 56 25 55 31 53 35 50 37Z" fill="#efe2c4"/>
  <path d="M47 34C36 34 31 41 32 51 33 60 35 66 37 73 39 81 43 84 47 84 51 84 55 81 57 73 59 66 61 60 62 51 63 41 58 34 47 34Z" fill="#a8562f"/>
  <path d="M47 35C43 42 42 54 43 64 39 67 37 72 39 78 41 83 53 83 55 78 57 72 55 67 51 64 52 54 51 42 47 35Z" fill="#fff3e2"/>
  <ellipse cx="42.6" cy="74.5" rx="1.9" ry="2.4" fill="#6b3a2a"/><ellipse cx="51.4" cy="74.5" rx="1.9" ry="2.4" fill="#6b3a2a"/>
  <circle cx="37.4" cy="54" r="2.9" fill="#2b1a12"/><circle cx="56.6" cy="54" r="2.9" fill="#2b1a12"/>
  <circle cx="38.4" cy="53" r=".9" fill="#fff"/><circle cx="57.6" cy="53" r=".9" fill="#fff"/>
  <ellipse cx="47" cy="22" rx="34" ry="11.5" fill="none" stroke="#8a5f2c" stroke-width="5"/>
  <ellipse cx="47" cy="22" rx="34" ry="11.5" fill="none" stroke="#e9c98c" stroke-width="3.2" stroke-dasharray="4 1.4"/>
  <path d="M80 24C88 30 90 40 90 50" fill="none" stroke="#8a5f2c" stroke-width="5" stroke-linecap="round"/>
  <path d="M80 24C88 30 90 40 90 50" fill="none" stroke="#e9c98c" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="4 1.4"/>
  <circle cx="80.5" cy="24" r="4" fill="#c79a52" stroke="#8a5f2c" stroke-width="1.4"/>`);

const COUNTRY = wrap(`
  <ellipse cx="48" cy="80" rx="36" ry="5" fill="#7a4d22" opacity=".26"/>
  <path d="M6 58C16 52 22 60 32 62 43 65 53 65 64 62 74 60 80 52 90 58 88 72 70 79 48 79 26 79 8 72 6 58Z" fill="#8f6236"/>
  <path d="M6 58C16 52 22 60 32 62 43 65 53 65 64 62 74 60 80 52 90 58 84 68 68 71 48 71 28 71 12 68 6 58Z" fill="#b98550"/>
  <path d="M28 62C26 46 29 34 36 31 41 29 44 34 48 34 52 34 55 29 60 31 67 34 70 46 68 62 56 67 40 67 28 62Z" fill="#c79660"/>
  <path d="M48 34C52 34 55 29 60 31 67 34 70 46 68 62 63 64 58 65 53 65.600 57 54 55 42 48 34Z" fill="#000" opacity=".1"/>
  <path d="M27.700 55C40 60 56 60 68.300 55L68 62.500C56 67 40 67 28 62.500Z" fill="#5a3420"/>
  <path d="M48 57.500l1.700 3.200 3.600.5-2.600 2.500.6 3.500L48 65.600l-3.300 1.600.6-3.500-2.600-2.500 3.600-.5Z" fill="#ffe9a8"/>
  <g fill="#fff6e4"><path d="M74 12v17.500a5 4 -15 1 1-2.800-3.300V15.500L62 18v14.500a5 4 -15 1 1-2.800-3.300V14.600Z"/>
  <path d="M22 12v13.500a4.400 3.600 -15 1 1-2.500-3V12Z"/><path d="M22 12c4 1 6 4 5 8-1-3-3-4-5-4Z"/></g>`);

export const WESTERN_ART = { barrels: BARRELS, lasso: LASSO, country: COUNTRY };

/** Le bouton du lasso : une boucle et sa corde, au trait blanc. */
export const LASSO_ICON = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <ellipse cx="24" cy="16" rx="17" ry="9.5"/><path d="M12 23c-3 4 1 7 4 4s-1-6-4-4c-5 5-4 13 5 14s15-3 18 6"/></svg>`;
