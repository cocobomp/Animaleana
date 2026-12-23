// Robe des poules et œil, peints dans la texture (données brutes RVB). Appelé par formes.mjs.
import sharp from 'sharp';

const FLOU_PLUMES = 7; // (pixels, texture de 512 : la largeur d'une plume)
const PEAU = [0.62, 0.05, 0.04];
const BAS_DU_CORPS = 0.785; // (v : au-delà, les pattes dépliées)

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const melange = (a, b, t) => a + (b - a) * t;
const clarte = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Plumes et pattes. plumes : la texture de la rousse (même dépliage : le dessin des plumes, la face rouge et le bec) ;
 * pattes : celle de la blanche (pattes jaunes) ; blanche : la robe à peindre (sinon la rousse).
 */
export async function plumage({ data, info, plumes, pattes, blanche }) {
  const src = Buffer.from(plumes);
  const jaunes = Buffer.from(pattes);
  const flou = await sharp(src, { raw: info }).greyscale().blur(FLOU_PLUMES).extractChannel(0).raw().toBuffer();
  const [W, H] = [info.width, info.height];
  for (let i = 0; i < W * H; i++) {
    const [u, v] = [(i % W) / W, Math.floor(i / W) / H];
    const px = [0, 1, 2].map((k) => src[i * 3 + k] / 255);
    px[2] = Math.min(px[2], Math.max(px[1] * 1.08, px[0] * 0.25)); // (ni violet, ni bleu)
    const [r, g, b] = px;
    const l = clarte(r, g, b);
    let out;
    if (v > BAS_DU_CORPS || (v > 0.765 && Math.min(u, 1 - u) > 0.14 && Math.abs(u - 0.5) > 0.07)) {
      // (la gueule, au milieu, reste celle de la rousse)
      out = Math.abs(u - 0.5) < 0.07 ? px : [0, 1, 2].map((k) => (jaunes[i * 3 + k] / 255) * [1.05, 1.0, 0.9][k] + [0.06, 0.04, 0.01][k]);
    } else {
      const detail = l - flou[i] / 255;
      const tete = v < 0.2 ? 1 : 0;
      // (face, crête, barbillons ; le roux des plumes n'est pas si saturé)
      const rouge = tete * lisse(2.2, 3.4, r / Math.max(0.02, g));
      const bec = v < 0.135 && u > 0.365 && u < 0.635 ? 1 : 0;
      const oeil = Math.hypot(Math.min(u, 1 - u) - 0.334, v - 0.111) < 0.022 ? 1 : 0;
      const garde = Math.max(rouge, bec, oeil);
      const plume = blanche
        ? [1, 0.985, 0.945].map((c) => c * Math.min(1, 0.89 + Math.max(-0.42, Math.min(0.11, detail * 1.9))))
        : px.map((c, k) => c * (1 + Math.max(-0.35, Math.min(0.5, (detail * 0.9) / Math.max(0.12, l)))) * [1.2, 1.1, 1.0][k]);
      // (blanche : la peau nue fait tout le tour de l'œil, sans sourcil de plumes)
      const pres = (a, b) => 1 - lisse(0.026, 0.036, Math.hypot(Math.min(u, 1 - u) - a, (v - b) * 1.1));
      const tour = blanche ? Math.max(pres(0.336, 0.106), pres(0.334, 0.077)) : 0;
      const peau = px.map((c, k) => melange(PEAU[k] * (0.6 + l * 1.6), c, garde));
      out = plume.map((c, k) => melange(c, peau[k], Math.max(garde, tour)));
    }
    out.forEach((c, k) => { data[i * 3 + k] = Math.round(255 * Math.min(1, Math.max(0, c))); });
  }
}

/** L'œil dans sa vignette : iris orangé, pupille noire, bord sombre, un reflet en haut vers l'avant. */
export function peindreOeil({ data, info, vignette: [u0, v0, l] }) {
  const [W, H] = [info.width, info.height];
  const [x0, y0, n] = [Math.round(u0 * W), Math.round(v0 * H), Math.round(l * W)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [dx, dy] = [(2 * (x + 0.5)) / n - 1, (2 * (y + 0.5)) / n - 1];
      const r = Math.hypot(dx, dy) / 0.92;
      const iris = [1 - 0.2 * r, 0.56 - 0.2 * r, 0.1].map((c) => c * (1 - 0.75 * lisse(0.78, 0.92, r)));
      const reflet = 1 - lisse(0.1, 0.2, Math.hypot(dx + 0.24, dy + 0.3));
      const px = iris.map((c) => melange(melange(0.02, c, lisse(0.46, 0.56, r)), 1, reflet));
      px.forEach((c, k) => { data[((y0 + y) * W + x0 + x) * 3 + k] = Math.round(255 * c); });
    }
  }
}

/** La crête : pied sombre, dents plus claires, grain et plis debout. */
export function peindreCrete({ data, info, vignette: [u0, v0, lu, lv] }) {
  const [W, H] = [info.width, info.height];
  const [x0, y0, w, h] = [u0 * W, v0 * H, lu * W, lv * H].map(Math.round);
  for (let y = -2; y < h + 2; y++) {
    for (let x = -2; x < w + 2; x++) {
      const haut = 1 - Math.min(1, Math.max(0, y / h));
      const plis = Math.sin(x * 0.9 + 1.3 * Math.sin(y * 0.35)) * 0.07 + Math.sin(x * 2.3 + y * 1.7) * 0.04;
      const f = 0.62 + 0.42 * haut + plis;
      [0.8, 0.075, 0.06].forEach((c, k) => { data[((y0 + y) * W + x0 + x) * 3 + k] = Math.round(255 * Math.min(1, c * f)); });
    }
  }
}
