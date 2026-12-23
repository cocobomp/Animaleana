// 🍼 La rencontre et la naissance sans 3D (téléphone sans WebGL, scène impossible) : deux petites scènes dessinées, avec
// les mêmes gestes et les mêmes textes que les vraies (meet3d.js, birth3d.js). Un repli : court, mais complet.

import { SPECIES } from '../../sim/species.js';
import { t } from '../../i18n.js';

const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const PET_STEP = 0.012;

function emoji(g, ch, x, y, size) {
  g.font = `${size}px ${EMOJI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(ch, x, y);
}

function meadow(g, { x0, y0, w, h, y1 }) {
  g.fillStyle = '#cfe8f7';
  g.fillRect(x0, y0, w, h);
  g.fillStyle = '#8fbf6a';
  g.fillRect(x0, y0 + h * 0.55, w, y1 - (y0 + h * 0.55));
}

/** Ils se rapprochent à mesure qu'on caresse ; puis ils jouent. */
export function flatMeetGame(ctx, { partner }) {
  const { emoji: face } = SPECIES[ctx.a.species];
  let k = 0;
  let last = null;
  const end = () => ctx.finish(1, t('bbm_love'));
  ctx.hint(t('bbm_pet', { name: ctx.a.name, g: ctx.a.sex }));
  ctx.button(t('bbm_skip'), { cls: 'bb-skip', onTap: end });
  return {
    down(p) { last = p; },
    move(p, isDown) {
      if (!isDown || !last || ctx.done) return;
      k = Math.min(1, k + Math.hypot(p.x - last.x, p.y - last.y) * PET_STEP * 0.1);
      last = p;
      ctx.progress(k);
      if (k < 1) return;
      ctx.fx.burst(200, 190, '💕', 8);
      end();
    },
    up() { last = null; },
    key(code, pressed) { if (pressed) end(); },
    update() {},
    draw(g) {
      meadow(g, ctx.view);
      const gap = 120 - 78 * k;
      const hop = Math.abs(Math.sin(ctx.time * 3)) * 6 * k;
      emoji(g, face, 200 - gap, 236 - hop, 84);
      emoji(g, SPECIES[partner.species].emoji, 200 + gap, 236 - hop, 84);
      emoji(g, '💗', 200, 160, 20 + 34 * k);
    },
    peek: () => ({ step: 'flat', calm: k }),
    destroy() {},
  };
}

const RUB = 0.0035; // (part séchée par unité de geste)

/** On caresse la maman, puis chaque petit sort de sa couverture et sèche sous le doigt. */
export function flatBirthGame(ctx, { mother, onBaby }) {
  const { emoji: face } = SPECIES[mother.species];
  const { litter } = mother.pregnant;
  let born = Math.min(mother.pregnant.born ?? 0, litter.length);
  let dry = 0;
  let last = null;
  const say = () => ctx.hint(t(born < litter.length ? 'bbb_dry' : 'bbb_welcome', { g: litter[born]?.sex, names: litter.map((b) => b.name).join(', ') }));
  const next = () => {
    dry = 0;
    born += 1;
    mother.pregnant.born = born;
    onBaby();
    ctx.fx.burst(200, 210, '💛', 7);
    say();
    if (born >= litter.length) ctx.finish(1, t('bbb_family', { n: litter.length }));
  };
  say();
  if (born >= litter.length) ctx.finish(1, t('bbb_family', { n: litter.length }));
  return {
    down(p) { last = p; },
    move(p, isDown) {
      if (!isDown || !last || ctx.done) return;
      dry = Math.min(1, dry + Math.hypot(p.x - last.x, p.y - last.y) * RUB);
      last = p;
      ctx.progress((born + dry) / litter.length);
      if (dry >= 1) next();
    },
    up() { last = null; },
    key(code, pressed) { if (pressed && !ctx.done) next(); },
    update() {},
    draw(g) {
      const { x0, y0, w, h } = ctx.view;
      g.fillStyle = '#f3dfb4';
      g.fillRect(x0, y0, w, h);
      g.fillStyle = '#e2b95a';
      g.beginPath();
      g.ellipse(200, 268, 160, 46, 0, 0, Math.PI * 2);
      g.fill();
      emoji(g, face, 200, 196, 110);
      for (let i = 0; i < Math.min(litter.length, born + 1); i++) emoji(g, face, 110 + i * 46, 274, i < born ? 34 : 26 + 8 * dry);
      if (born < litter.length) emoji(g, '💧', 110 + born * 46 + 16, 256, 20 * (1 - dry));
    },
    peek: () => ({ step: 'flat', born, wet: 1 - dry }),
    destroy() {},
  };
}
