// 📷 Le cadre de « D'après une photo » : un carré où l'on place la photo du doigt (glisser, deux doigts, molette, flèches)
// ou avec le curseur. On n'envoie que ce qui est dans le cadre : de quoi laisser les gens dehors. toJpeg redessine
// l'image en petit : ses informations cachées (lieu, date, appareil) ne partent pas.

import { h } from './dom.js';
import { t } from '../i18n.js';

const MAX_ZOOM = 5;
const OUTPUT_SIDE = 512;
const JPEG_QUALITY = 0.86;
const WHEEL_STEP = 0.0016;
const KEY_STEP = 0.05; // (part du cadre, par appui sur une flèche)
const SLIDER_STEPS = 100;
const ARROWS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Où la photo se place dans un cadre de côté 1 : zoom 1, elle tient en entier ; x, y : son centre (0,5 : au milieu).
 * Elle ne laisse jamais de vide là où elle pourrait remplir le cadre.
 */
export function placePhoto({ width, height }, { zoom, x, y }) {
  const fit = zoom / Math.max(width, height);
  const [w, hh] = [width * fit, height * fit];
  const settle = (center, side) => (side <= 1 ? 0.5 : clamp(center, 1 - side / 2, side / 2));
  return { w, h: hh, x: settle(x, w), y: settle(y, hh) };
}

/** La partie de la photo qu'on voit dans le cadre, en pixels de la photo : { sx, sy, sw, sh }. */
export function visiblePart(size, view) {
  const p = placePhoto(size, view);
  const scale = size.width / p.w;
  const [left, top] = [p.x - p.w / 2, p.y - p.h / 2];
  const [sx, sy] = [Math.max(0, -left) * scale, Math.max(0, -top) * scale];
  return { sx, sy, sw: Math.min(1, p.w) * scale, sh: Math.min(1, p.h) * scale };
}

function drawPart(image, part) {
  const scale = OUTPUT_SIDE / Math.max(part.sw, part.sh);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(part.sw * scale));
  canvas.height = Math.max(1, Math.round(part.sh * scale));
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.fillStyle = '#fff'; // (une image PNG transparente : sur du blanc, pas sur du noir)
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, part.sx, part.sy, part.sw, part.sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Déplace et zoome avec un ou deux doigts (ou la souris). move(dx, dy) en parts du cadre ; zoomBy(facteur). */
function followFingers(el, { move, zoomBy }) {
  const fingers = new Map();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  el.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    const before = fingers.size === 2 ? spread() : 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const side = el.clientWidth || 1;
    move((e.clientX - last.x) / side / fingers.size, (e.clientY - last.y) / side / fingers.size);
    if (before > 0) zoomBy(spread() / before);
  });
  const lift = (e) => fingers.delete(e.pointerId);
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
}

/** Le cadre et son curseur. image : la photo dans un canvas. Renvoie { el, toJpeg() → Promise<Blob>, still() → canvas }. */
export function photoFrame(image) {
  const size = { width: image.width, height: image.height };
  const view = { zoom: 1, x: 0.5, y: 0.5 };
  const slider = h('input', { type: 'range', class: 'pp-zoom', min: 0, max: SLIDER_STEPS, value: 0, 'aria-label': t('pp_zoom') });
  image.className = 'pp-photo';
  const stage = h('div', { class: 'pp-frame', tabindex: 0, role: 'group', 'aria-label': t('pp_frameLabel') }, image);

  const show = () => {
    const p = placePhoto(size, view);
    Object.assign(view, { x: p.x, y: p.y });
    Object.assign(image.style, { width: `${p.w * 100}%`, height: `${p.h * 100}%`, left: `${(p.x - p.w / 2) * 100}%`, top: `${(p.y - p.h / 2) * 100}%` });
    slider.value = String(Math.round((Math.log(view.zoom) / Math.log(MAX_ZOOM)) * SLIDER_STEPS));
  };
  // (on zoome autour du milieu du cadre : ce qu'on y a placé y reste)
  const setZoom = (zoom) => {
    const next = clamp(zoom, 1, MAX_ZOOM);
    const k = next / view.zoom;
    Object.assign(view, { zoom: next, x: 0.5 + (view.x - 0.5) * k, y: 0.5 + (view.y - 0.5) * k });
    show();
  };
  const move = (dx, dy) => {
    Object.assign(view, { x: view.x + dx, y: view.y + dy });
    show();
  };
  followFingers(stage, { move, zoomBy: (k) => setZoom(view.zoom * k) });
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(view.zoom * Math.exp(-e.deltaY * WHEEL_STEP));
  }, { passive: false });
  stage.addEventListener('keydown', (e) => {
    const way = ARROWS[e.key];
    if (!way) return;
    e.preventDefault();
    move(way[0] * KEY_STEP, way[1] * KEY_STEP);
  });
  slider.addEventListener('input', () => setZoom(MAX_ZOOM ** (Number(slider.value) / SLIDER_STEPS)));
  show();

  const still = () => drawPart(image, visiblePart(size, view));
  const toJpeg = () => new Promise((resolve, reject) => {
    still().toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Photo illisible : le navigateur ne peut pas la redessiner'))), 'image/jpeg', JPEG_QUALITY);
  });
  return { el: h('div', { class: 'pp-framing' }, stage, slider), toJpeg, still };
}
