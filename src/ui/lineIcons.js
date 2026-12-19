// Icônes au trait (24 px, trait 1,75, couleur du texte) du mode photo et du projet d'écurie. Dessinées pour le jeu.

const PATHS = {
  lantern: '<path d="M9 3h6M12 3v3M7 9l2-3h6l2 3M7 9h10v9H7zM6 21h12M12 12c1.2 1.3 1.2 2.6 0 3.6-1.2-1-1.2-2.3 0-3.6"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="M14.3 8 20 17.5M9.7 8h11M7.4 12l5.7-9.6M9.7 16 4 6.5M14.3 16h-11M16.6 12l-5.7 9.6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  filter: '<circle cx="9" cy="9.5" r="5.5"/><circle cx="15" cy="9.5" r="5.5"/><circle cx="12" cy="15" r="5.5"/>',
  frame: '<path d="M7 2v15h15M2 7h15v15"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  hide: '<path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z"/><path d="M4 20 20 4"/>',
  album: '<rect x="3" y="5" width="14" height="14" rx="2"/><path d="m3 15 4-4 4 4 2-2 4 4"/><path d="M8 2h11a2 2 0 0 1 2 2v11"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  cross: '<path d="M3 20V9M21 20V9M3 12h18M3 16h18"/><path d="M6 8c3-5 9-5 12 0"/>',
  dressage: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 12c4.5-5 4.5 5 9 0s4.5 5 9 0"/>',
  trail: '<path d="M6 21c0-5 12-4 12-9S9 9 9 4"/><path d="m6 7 3-4 3 4"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
};

/** L'icône en SVG (texte HTML, pour h(…, { html })). Toujours décorative : le bouton porte son nom. */
export const lineIcon = (name) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] ?? ''}</svg>`;
