// La paille des petits objets (une botte, un tas dans la brouette) : la vraie image de brins des bottes de la cour, plus
// pâle et plus contrastée ; sans elle, des brins peints.

import { BUILDING_TEX, photoImage } from '../../textureAssets.js';
import { canvasTex, rng } from '../textures.js';

const SIZE = 256;

function paintStrands(c, r) {
  c.fillStyle = '#8f7544';
  c.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 2600; i++) {
    const [x, y, len, tilt] = [r() * SIZE, r() * SIZE, 8 + r() * 26, (r() - 0.5) * (r() < 0.2 ? 2.6 : 0.6)];
    c.strokeStyle = ['#c9b27a', '#d8c48f', '#b89e64', '#e4d4a6', '#6e5630'][Math.floor(r() * 5)];
    c.globalAlpha = 0.4 + r() * 0.5;
    c.lineWidth = 0.7 + r();
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(tilt) * len, y + Math.sin(tilt) * len);
    c.stroke();
  }
  c.globalAlpha = 1;
}

export function strawTexture() {
  const photo = photoImage(BUILDING_TEX.hay.color);
  return canvasTex(SIZE, SIZE, (c) => {
    if (!photo) {
      paintStrands(c, rng(31));
      return;
    }
    c.filter = 'contrast(1.25) brightness(1.12) saturate(0.85)';
    c.drawImage(photo, 0, 0, SIZE, SIZE);
    c.filter = 'none';
  }, { key: photo ? 'paille-photo' : 'paille-peinte' });
}
