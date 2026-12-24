// Le mur chaulé des étables, fait de deux vraies photos (textures/bld-stone.webp et bld-plaster.webp) : la chaux couvre
// les moellons, dont on devine le relief ; par plaques elle est plus mince et la pierre se voit. Sans les photos,
// farmBarn.js peint les moellons lui-même.

// Clarté moyenne des photos, relief laissé par la chaux (0 : lisse, 1 : la pierre nue) et là où elle s'use.
const STONE_MEAN = 0.36;
const PLASTER_MEAN = 0.82;
const RELIEF = { covered: 0.2, worn: 0.62 };
const WORN = { from: 0.56, to: 0.74 };
const SHADE = { min: 0.45, max: 1.25 };
const LIME = [226, 218, 202];
const STONE = [176, 156, 124];
// Le bas du mur, sali par la litière et les bêtes qui se frottent.
const SOILED = { from: 0.62, dark: 0.26, color: [120, 98, 66] };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, k) => a + (b - a) * k;
const lumaAt = (px, i) => (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;

/** Un bruit doux qui se raccorde d'un bord à l'autre (0 à 1) : cells points de hasard par côté. */
function softNoise(cells, r) {
  const grid = Array.from({ length: cells * cells }, () => r());
  const at = (x, y) => grid[(y % cells) * cells + (x % cells)];
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [smooth(0, 1, x - ix), smooth(0, 1, y - iy)];
    return lerp(lerp(at(ix, iy), at(ix + 1, iy), fx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
  };
}

/** Les points de la photo, à la taille voulue (dans une toile à part : chacune n'est relue qu'une fois). */
function pixelsOf(photo, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size);
}

/** Peint size × size points de mur chaulé dans ctx : stone et plaster (les images), r (hasard). */
export function paintPhotoLime(ctx, { stone, plaster }, { size, r }) {
  const lime = pixelsOf(plaster, size).data;
  const image = pixelsOf(stone, size);
  const px = image.data;
  const broad = softNoise(5, r);
  const fine = softNoise(17, r);
  for (let i = 0; i < px.length; i += 4) {
    const u = ((i / 4) % size) / size;
    const v = Math.floor(i / 4 / size) / size;
    const worn = smooth(WORN.from, WORN.to, broad(u, v) * 0.7 + fine(u, v) * 0.3);
    const relief = (lumaAt(px, i) / STONE_MEAN) ** lerp(RELIEF.covered, RELIEF.worn, worn);
    const k = Math.min(SHADE.max, Math.max(SHADE.min, relief)) * (lumaAt(lime, i) / PLASTER_MEAN);
    const soiled = smooth(SOILED.from, 1, v + (fine(u, v) - 0.5) * 0.2) * SOILED.dark;
    for (let c = 0; c < 3; c++) px[i + c] = lerp(lerp(LIME[c], STONE[c], worn * 0.75) * k, SOILED.color[c] * k, soiled);
  }
  ctx.putImageData(image, 0, 0);
}
