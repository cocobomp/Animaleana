// 🐢🐇 Caresser doucement : la réglette de vitesse des scènes de caresse (la tortue : doux ; le lièvre : trop vite). Elle
// n'apparaît que pendant la caresse, et un instant après ; la jauge du soin, elle, est en haut de la fenêtre.

import { circle, clamp, emoji, rrect } from './draw.js';

const AT = { x: 24, y: 26, w: 150 }; // (coin en haut à gauche de la scène ; longueur de la réglette)
const TOP_SPEED = 1.4; // (× la vitesse permise : le bout de la réglette)
const FADE = { in: 6, out: 1.2 }; // (par seconde)
/** (depuis le haut de la scène) un mot qui monte part d'assez bas pour ne pas passer sur la réglette. */
export const UNDER_SLIDER = 104;

/** La réglette d'une scène : update(dt, isStroking) à chaque image, draw(g, view, speed, limit). */
export function strokeSpeed() {
  let shown = 0;
  return {
    get shown() { return shown; },
    update(dt, isStroking) {
      shown = clamp(shown + (isStroking ? FADE.in : -FADE.out) * dt);
    },
    draw(g, view, speed, limit) {
      if (shown < 0.02) return;
      const x = view.x0 + AT.x;
      const y = view.y0 + AT.y;
      const at = clamp(speed / (limit * TOP_SPEED));
      const calmW = AT.w / TOP_SPEED;
      g.save();
      g.globalAlpha *= shown;
      g.fillStyle = 'rgba(255,255,255,0.88)';
      rrect(g, x - 10, y - 16, AT.w + 60, 32, 16);
      g.fill();
      g.fillStyle = '#c9ecd4';
      rrect(g, x + 18, y - 6, calmW, 12, 6);
      g.fill();
      g.fillStyle = '#f7c9c3';
      rrect(g, x + 18 + calmW, y - 6, AT.w - calmW, 12, 6);
      g.fill();
      g.fillStyle = at * TOP_SPEED > 1 ? '#e0574a' : '#3fae62';
      circle(g, x + 18 + AT.w * at, y, 9);
      g.fill();
      emoji(g, '🐢', x + 4, y, 18);
      emoji(g, '🐇', x + AT.w + 34, y, 18);
      g.restore();
    },
  };
}
