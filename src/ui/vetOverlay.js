// Ce qui est dessiné en 2D par-dessus l'examen en 3D (src/ui/vetStage.js) : les zones où poser l'outil, les
// étiquettes des leçons, le cœur qui bat et le chrono du comptage, l'anneau de la palpation, les petits effets.
// Tout est dans l'espace du cadre (400 × 300), à partir des points 3D projetés par la scène (scene.project).

import { rrect, EMOJI_FONT, TEXT_FONT } from './minigames/draw.js';
import { ZONE_EMOJI, HEAD_ZONES } from '../game/care/vetZones.js';
import { measureFor, COUNT_SECONDS } from '../sim/vetExam.js';
import { PALP_HOLD } from '../game/care/vetGestures.js';
import { t } from '../i18n.js';

const SW = 400;
const SH = 300;
const ZONE_COLOR = '#ffd23f';
const OK_COLOR = '#3fae62';
const BAD_COLOR = '#e0574a';
const PULSE_SPEED = 4;
const PULSE_AMP = 0.08;
const DASH_SPEED = 12;
const BADGE_R = 12;
const LABEL_H = 22;
const LABEL_GAP = 18;
const ECG_SPEED = 90; // px par seconde
const ECG_H = 46;
const FX_FADE = 0.3;

const circle = (g, x, y, r) => {
  g.beginPath();
  g.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Dessine tout ce qui aide par-dessus la scène 3D. o : { view, demo, doneOf, still, label(id) }. */
export function drawOverlay(g, scene, o) {
  if (o.demo) return drawDemo(g, scene, o);
  const mode = scene.mode;
  if (scene.tool && (mode === 'idle' || mode === 'palp')) drawZones(g, scene, o);
  if (mode === 'count') drawCount(g, scene, o);
  if (mode === 'palp') drawPalp(g, scene);
  drawFx(g, scene);
}

/** Les zones de l'outil : un rond qui respire, un pointillé qui tourne, l'emoji ; ✅ / ⚠️ une fois fait. */
function drawZones(g, scene, o) {
  const active = scene.mode === 'palp' ? scene.g.zone : null;
  const time = o.still ? 0 : scene.time;
  for (const q of scene.screenZones()) {
    const done = o.doneOf?.(measureFor(scene.tool, q.id)) ?? null;
    const r = q.r * (1 + Math.sin(time * PULSE_SPEED + q.x * 0.05) * PULSE_AMP);
    g.fillStyle = 'rgba(255, 255, 255, 0.26)';
    circle(g, q.x, q.y, r);
    if (active !== q.id) g.fill(); // (sous le doigt : on voit notre main)
    g.setLineDash([6, 5]);
    g.lineDashOffset = -time * DASH_SPEED;
    g.strokeStyle = done === 'bad' ? BAD_COLOR : done ? OK_COLOR : ZONE_COLOR;
    g.lineWidth = 3;
    g.stroke();
    g.setLineDash([]);
    const bx = q.x + r * 0.72;
    const by = q.y - r * 0.72;
    g.fillStyle = 'rgba(255,255,255,0.96)';
    circle(g, bx, by, BADGE_R);
    g.fill();
    g.font = `14px ${EMOJI_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(done === 'bad' ? '⚠️' : done ? '✅' : ZONE_EMOJI[q.id], bx, by + 0.5);
  }
}

/** Leçon : les zones montrées avec leur nom (chaque étiquette de son côté, avec un petit trait). */
function drawDemo(g, scene, o) {
  const time = o.still ? 0 : scene.time;
  const list = scene.screenZones(o.demo);
  const cx = list.reduce((s, q) => s + q.x, 0) / Math.max(1, list.length);
  for (const q0 of list) {
    const q = HEAD_ZONES.includes(q0.id) ? { ...q0, r: Math.max(12, q0.r * 0.6) } : q0;
    g.fillStyle = 'rgba(255, 233, 120, 0.35)';
    circle(g, q.x, q.y, q.r * (1 + Math.sin(time * 3) * 0.06));
    g.fill();
    g.strokeStyle = '#e8a91a';
    g.lineWidth = 2.5;
    g.stroke();
    const text = `${ZONE_EMOJI[q.id]} ${o.label(q.id)}`;
    g.font = `800 13px ${TEXT_FONT}`;
    const w = g.measureText(text).width + 14;
    const side = list.length > 1 && q.x < cx ? -1 : 1;
    const lx = clamp(q.x + side * (q.r + LABEL_GAP + w / 2), w / 2 + 4, SW - w / 2 - 4);
    const ly = clamp(q.y - q.r * 0.6, LABEL_H / 2 + 4, SH - LABEL_H / 2 - 4);
    g.strokeStyle = '#b07a00';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(q.x + side * q.r, q.y);
    g.lineTo(lx - (side * w) / 2, ly);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.97)';
    rrect(g, lx - w / 2, ly - LABEL_H / 2, w, LABEL_H, LABEL_H / 2);
    g.fill();
    g.strokeStyle = '#e8a91a';
    g.stroke();
    g.fillStyle = '#5b3d00';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, lx, ly + 0.5);
  }
}

/** Le comptage du cœur : le cœur qui bat sur la poitrine, l'électrocardiogramme et le chrono en haut. */
function drawCount(g, scene, o) {
  const st = scene.g;
  const heart = scene.project(scene.spot('heart'));
  const phase = ((scene.time - st.beatT0) % st.period) / st.period;
  const pulse = Math.exp(-phase * 9);
  g.font = `${30 + pulse * 16}px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('❤️', heart.x - 34, heart.y - 30);
  if (pulse > 0.4) {
    g.font = `900 ${15 + pulse * 6}px ${TEXT_FONT}`;
    g.fillStyle = '#c8463c';
    g.fillText(t('vx_boum'), heart.x - 34, heart.y - 72);
  }
  const x0 = o.view.x0 + 12;
  const x1 = o.view.x1 - 12;
  const y0 = Math.max(o.view.y0 + 8, 8);
  drawEcg(g, scene, { x0, x1, y0 });
  const elapsed = st.started === null ? 0 : Math.min(COUNT_SECONDS, scene.time - st.started);
  const k = elapsed / COUNT_SECONDS;
  const pw = 176;
  const px = (SW - pw) / 2;
  const py = y0 + ECG_H + 6;
  g.fillStyle = 'rgba(255,255,255,0.94)';
  rrect(g, px, py, pw, 36, 18);
  g.fill();
  g.fillStyle = '#e9e3d6';
  rrect(g, px + 10, py + 28, pw - 20, 5, 3);
  g.fill();
  g.fillStyle = BAD_COLOR;
  rrect(g, px + 10, py + 28, (pw - 20) * k, 5, 3);
  g.fill();
  g.fillStyle = '#23302a';
  g.font = `900 17px ${TEXT_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const secs = st.started === null ? COUNT_SECONDS : Math.max(0, Math.ceil(COUNT_SECONDS - elapsed));
  const slow = st.slow > 1 ? `🐢 ×${st.slow}  ` : '';
  g.fillText(`${slow}❤️ ${st.taps}   ⏱️ ${secs} s`, SW / 2, py + 14);
}

function drawEcg(g, scene, { x0, x1, y0 }) {
  const st = scene.g;
  g.fillStyle = 'rgba(12, 38, 30, 0.88)';
  rrect(g, x0, y0, x1 - x0, ECG_H, 10);
  g.fill();
  g.strokeStyle = '#7dffa8';
  g.lineWidth = 2.2;
  g.beginPath();
  for (let x = x0 + 6; x <= x1 - 6; x += 2) {
    const tc = scene.time - (x1 - 6 - x) / ECG_SPEED - st.beatT0;
    const ph = (((tc % st.period) + st.period) % st.period) / st.period;
    let yv = 0;
    if (ph < 0.04) yv = -ph / 0.04;
    else if (ph < 0.07) yv = -1 + ((ph - 0.04) / 0.03) * 1.5;
    else if (ph < 0.1) yv = 0.5 - ((ph - 0.07) / 0.03) * 0.5;
    else if (ph > 0.3 && ph < 0.42) yv = -0.18 * Math.sin(((ph - 0.3) / 0.12) * Math.PI);
    const y = y0 + ECG_H * 0.62 + yv * ECG_H * 0.42;
    if (x === x0 + 6) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
}

/** Palper : l'anneau qui se remplit pendant qu'on garde le doigt posé. */
function drawPalp(g, scene) {
  const st = scene.g;
  if (!scene.pointer.down || !st.zone || st.done) return;
  const q = scene.screenZones([st.zone])[0];
  if (!q) return;
  g.strokeStyle = ZONE_COLOR;
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(q.x, q.y, q.r + 7, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * st.held) / PALP_HOLD);
  g.stroke();
  g.lineCap = 'butt';
}

/** Les petits effets : anneaux qui s'ouvrent, mots et emoji qui montent puis s'effacent. */
function drawFx(g, scene) {
  for (const f of scene.fx) {
    const q = scene.project(f.at);
    if (q.behind) continue;
    const k = f.age / f.life;
    const fade = clamp((f.life - f.age) / (f.life * FX_FADE), 0, 1);
    const x = q.x + (f.dx ?? 0);
    const y = q.y + (f.dy ?? 0) + f.vy * f.age;
    g.globalAlpha = fade;
    if (f.ring) {
      const grow = f.grow ?? 1.4;
      g.strokeStyle = f.color;
      g.lineWidth = 4 * (1 - k) + 1;
      circle(g, x, y, 18 * (1 + (grow - 1) * Math.sqrt(k) * 2));
      g.stroke();
    } else if (f.emoji) {
      g.font = `${f.size}px ${EMOJI_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(f.emoji, x, y);
    } else if (f.text) {
      g.font = `900 ${f.size}px ${TEXT_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.strokeText(f.text, x, y);
      g.fillStyle = f.color;
      g.fillText(f.text, x, y);
    }
    g.globalAlpha = 1;
  }
}
