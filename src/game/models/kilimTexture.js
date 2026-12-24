// Un tapis tissé (kilim) : losanges à degrés, bordure en dents, fils et petites différences de teinte d'un rang à l'autre.

import { painted } from './insideTextures.js';

const CELLS = { u: 168, v: 126 }; // (points tissés, pour un tapis de 4 sur 3)
const PIXELS = 4;
const SCALE = 96 / CELLS.u; // (le dessin est pensé sur 96 points de large)
const PALETTES = {
  brick: { field: '#7e3a30', dark: '#2f3d4b', light: '#cdbfa3', warm: '#a77f47', edge: '#33211d' },
  sage: { field: '#868b76', dark: '#4a5548', light: '#d3cab6', warm: '#9c654a', edge: '#4a473a' },
};
/** Les bandes d'un losange, du cœur vers le bord. */
const RINGS = [[0.14, 'warm'], [0.28, 'dark'], [0.4, 'light'], [0.52, 'warm'], [0.64, 'field'], [0.78, 'dark'], [0.88, 'light'], [1, 'warm']];
const DIAMONDS = [-27, 0, 27];

/** La couleur du point (u, v) du dessin. */
function toneAt(u, v) {
  const [wide, tall] = [CELLS.u * SCALE, CELLS.v * SCALE];
  const [du, dv] = [u - wide / 2, v - tall / 2];
  const edge = Math.min(wide / 2 - Math.abs(du), tall / 2 - Math.abs(dv));
  if (edge < 1.2) return 'edge';
  if (edge < 2 || (edge >= 8 && edge < 8.8)) return 'light';
  if (edge < 8) {
    const isSide = wide / 2 - Math.abs(du) < tall / 2 - Math.abs(dv);
    const tooth = Math.abs((((isSide ? v : u) + 0.5) % 8) - 4) * 1.4;
    return tooth > edge - 2.4 ? 'dark' : 'warm';
  }
  for (const at of DIAMONDS) {
    const d = Math.abs(du - at) / 13.6 + Math.abs(dv) / 24;
    const ring = RINGS.find(([to]) => d < to);
    if (ring) return ring[1];
  }
  // (de petites croix dans le champ)
  const [cu, cv] = [Math.abs((u % 9) - 4.5), Math.abs((v % 8) - 4)];
  return (cu < 0.5 && cv < 1.4) || (cv < 0.5 && cu < 1.4) ? 'light' : 'field';
}

export const kilimTexture = (palette = 'brick') => painted(`kilim|${palette}`, CELLS.u * PIXELS, CELLS.v * PIXELS, (c, w, h, r) => {
  const tones = PALETTES[palette];
  let bath = 0;
  for (let v = 0; v < CELLS.v; v++) {
    bath = bath * 0.9 + (r() - 0.5) * 0.09; // (la laine change peu à peu de bain)
    for (let u = 0; u < CELLS.u; u++) {
      const at = [u * PIXELS, v * PIXELS, PIXELS, PIXELS];
      c.fillStyle = tones[toneAt((u + 0.5) * SCALE, (v + 0.5) * SCALE)];
      c.fillRect(...at);
      c.fillStyle = `rgba(${bath > 0 ? '255,240,214' : '18,10,6'},${Math.abs(bath) + r() * 0.1})`;
      c.fillRect(...at);
    }
  }
  // les fils
  for (let y = 0; y < h; y += PIXELS / 2) {
    c.fillStyle = `rgba(15,8,4,${0.08 + r() * 0.12})`;
    c.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += PIXELS) {
    c.fillStyle = `rgba(15,8,4,${0.05 + r() * 0.08})`;
    c.fillRect(x, 0, 1, h);
  }
});
