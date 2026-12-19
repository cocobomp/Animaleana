// Le mode photo : focale, cadre, filtres et limites de la caméra libre. Logique pure (tests/photoMode.test.js) ; le jeu :
// src/game/PhotoMode.js ; le panneau : src/ui/photoMode.js. Les photos restent sur l'appareil (src/ui/photoStore.js) :
// jamais dans la partie sauvegardée, jamais envoyées.

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export const LENS = { min: 18, max: 135, start: 35 };
const SENSOR = 24; // (mm : hauteur d'une image plein format, tenue en largeur)

/** Champ vertical (degrés) d'une focale (mm). Sur un écran en hauteur, la même focale cadre la même hauteur de capteur tourné. */
export function fovOf(mm, aspect = 1.5) {
  const side = aspect < 1 ? SENSOR * 1.5 : SENSOR;
  return (Math.atan(side / 2 / clamp(mm, LENS.min, LENS.max)) * 360) / Math.PI;
}

/** La focale après un cran de molette (ou un pincement) : proportionnelle, comme une vraie bague. */
export const zoomLens = (mm, steps) => clamp(mm * Math.exp(-steps * 0.09), LENS.min, LENS.max);

export const REACH = { far: 28, low: 0.25, high: 14 };

/** La caméra reste autour du sujet et au-dessus du sol : { x, y, z } corrigés. */
export function clampCamera(pos, subject, groundAt) {
  const dx = pos.x - subject.x;
  const dz = pos.z - subject.z;
  const d = Math.hypot(dx, dz);
  const k = d > REACH.far ? REACH.far / d : 1;
  const x = subject.x + dx * k;
  const z = subject.z + dz * k;
  const ground = groundAt(x, z);
  return { x, y: clamp(pos.y, ground + REACH.low, ground + REACH.high), z };
}

/** Filtres : des réglages simples, appliqués pareil à l'aperçu (CSS) et à l'image enregistrée (développer les pixels). */
export const FILTERS = [
  { id: 'none', steps: [] },
  { id: 'golden', steps: [['sepia', 0.28], ['saturate', 1.25], ['contrast', 1.04]] },
  { id: 'crisp', steps: [['contrast', 1.16], ['saturate', 1.18]] },
  { id: 'faded', steps: [['saturate', 0.68], ['contrast', 0.88], ['brightness', 1.07]] },
  { id: 'dusk', steps: [['saturate', 0.8], ['brightness', 0.86], ['contrast', 1.1]] },
  { id: 'mono', steps: [['saturate', 0], ['contrast', 1.18]] },
];
const filterOf = (id) => FILTERS.find((f) => f.id === id) ?? FILTERS[0];

/** Le filtre en CSS, pour l'aperçu. */
export const filterCss = (id) => filterOf(id).steps.map(([k, v]) => `${k}(${v})`).join(' ') || 'none';

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; // (3 lignes de 4 : r, v, b, décalage)
const mix = (a, b, k) => a + (b - a) * k;
const LUMA = [0.213, 0.715, 0.072];
const SEPIA = [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131];

/** Matrice de couleur d'une étape, la même que celle du filtre CSS (norme Filter Effects). */
function stepMatrix([kind, v]) {
  if (kind === 'brightness') return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (kind === 'contrast') {
    const o = 0.5 * (1 - v);
    return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o];
  }
  const target = (row, col) => (kind === 'sepia' ? SEPIA[row * 3 + col] : LUMA[col]);
  const amount = kind === 'sepia' ? v : 1 - v;
  return IDENTITY.map((one, i) => (i % 4 === 3 ? 0 : mix(one, target(Math.floor(i / 4), i % 4), amount)));
}

/** Applique le filtre aux pixels (Uint8ClampedArray RVBA), sur place : Safari n'a pas toujours ctx.filter. */
export function developPixels(data, id) {
  const steps = filterOf(id).steps.map(stepMatrix);
  for (const m of steps) {
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      data[i] = m[0] * r + m[1] * g + m[2] * b + m[3] * 255;
      data[i + 1] = m[4] * r + m[5] * g + m[6] * b + m[7] * 255;
      data[i + 2] = m[8] * r + m[9] * g + m[10] * b + m[11] * 255;
    }
  }
  return data;
}

/** Cadres : ratio de l'image (null : tout l'écran) ; border : marge blanche d'un tirage, en part du petit côté. */
export const FRAMES = [
  { id: 'full', ratio: null, border: 0 },
  { id: 'square', ratio: 1, border: 0 },
  { id: 'portrait', ratio: 4 / 5, border: 0 },
  { id: 'cinema', ratio: 2.35, border: 0 },
  { id: 'print', ratio: 1, border: 0.06 },
];
export const frameOf = (id) => FRAMES.find((f) => f.id === id) ?? FRAMES[0];

/** Le plus grand rectangle de ce cadre au milieu de l'écran : { x, y, w, h }. */
export function cropOf(id, width, height) {
  const { ratio } = frameOf(id);
  if (!ratio) return { x: 0, y: 0, w: width, h: height };
  const w = Math.min(width, height * ratio);
  const h = w / ratio;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

/** « ferme-tenor-2026-12-19-1432.jpg » : sans accent ni espace, pour tous les appareils. */
export function photoFileName(name, date) {
  const slug = String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const two = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${['ferme', slug, day].filter(Boolean).join('-')}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}.jpg`;
}
