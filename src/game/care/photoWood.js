// Le bois des soins, peint à partir d'une vraie photo de planches (textures/int-planches.webp : huit rangées de sapin,
// ses veines, ses nœuds). Chaque planche en prend une rangée au hasard, décalée ; la photo ne donne que son dessin, la
// couleur reste celle que le décor demande. Sans la photo (tests, réseau lent), textures.js peint les veines lui-même.

/** La photo, préchargée avec les textures des soins (textureAssets.js). */
export const WOOD_PHOTO = 'int-planches.webp';

// Les rangées de planches de la photo (512 × 512) : leur bord haut et leur hauteur, sans les joints.
const ROWS = [3, 69, 134, 200, 262, 325, 387, 451];
const ROW_H = 57;
// Clarté moyenne de la photo (0 à 1), force du dessin (1 : tel quel) et bornes : un nœud reste brun, pas noir.
const MEAN = 0.31;
const GRAIN = 0.82;
const SHADE = { min: 0.3, max: 1.5 };
// La couleur demandée, un peu ternie (le bois peint tirait sur l'orange), et l'écart d'une planche à l'autre.
const FADE = 0.2;
const BOARD_SPREAD = 0.16;

const LUMA = [0.299, 0.587, 0.114];
const lumaOf = (r, g, b) => LUMA[0] * r + LUMA[1] * g + LUMA[2] * b;

/** Les planches de la photo, couchées dans la toile (le long de x) : une rangée par planche, décalée. */
function layBoards(ctx, photo, { size, boards, r, vertical }) {
  const width = size / boards;
  ctx.save();
  // (debout : la toile tournée d'un quart de tour)
  if (vertical) ctx.setTransform(0, 1, 1, 0, 0, 0);
  for (let b = 0; b < boards; b++) {
    const row = ROWS[Math.floor(r() * ROWS.length)];
    const shift = Math.floor(r() * size);
    for (const x of [shift - size, shift]) ctx.drawImage(photo, 0, row, photo.width, ROW_H, x, b * width, size, width);
  }
  ctx.restore();
}

/** Teint le dessin de la couleur base ([r, g, b], 0 à 255), chaque planche un peu plus claire ou plus foncée. */
function tintBoards(ctx, base, { size, boards, r, vertical }) {
  const grey = lumaOf(...base);
  const color = base.map((v) => v + (grey - v) * FADE);
  const tones = Array.from({ length: boards }, () => 1 + (r() - 0.5) * 2 * BOARD_SPREAD);
  const image = ctx.getImageData(0, 0, size, size);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const at = i / 4;
    const across = vertical ? at % size : Math.floor(at / size);
    const shade = (lumaOf(px[i], px[i + 1], px[i + 2]) / 255 / MEAN) ** GRAIN;
    const k = Math.min(SHADE.max, Math.max(SHADE.min, shade)) * tones[Math.floor((across / size) * boards)];
    for (let c = 0; c < 3; c++) px[i + c] = color[c] * k;
  }
  ctx.putImageData(image, 0, 0);
}

/** Les joints entre les planches : le creux sombre, et l'arête de la planche suivante, usée, qui prend la lumière. */
function cutJoints(ctx, { size, boards, vertical }) {
  const width = size / boards;
  const line = size / 170;
  const stripe = (at, thick, color) => {
    ctx.fillStyle = color;
    if (vertical) ctx.fillRect(at, 0, thick, size);
    else ctx.fillRect(0, at, size, thick);
  };
  for (let b = 0; b < boards; b++) {
    stripe(b * width - line * 1.6, line * 1.6, 'rgba(20,10,4,0.28)');
    stripe(b * width, line, 'rgba(16,8,3,0.82)');
    stripe(b * width + line, line * 0.7, 'rgba(255,238,208,0.2)');
  }
  stripe(size - line * 1.6, line * 1.6, 'rgba(20,10,4,0.28)');
}

/** Peint size × size points de planches dans ctx : photo (l'image), base (couleur [r, g, b]), boards, vertical, r (hasard). */
export function paintPhotoWood(ctx, photo, { size, base, boards, vertical, r }) {
  const plan = { size, boards, vertical, r };
  layBoards(ctx, photo, plan);
  tintBoards(ctx, base, plan);
  cutJoints(ctx, plan);
}
