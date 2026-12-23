// Peint l'atlas des mèches de poil (public/textures/poil-meches.webp), lu par src/game/models/furCards.js.
// Une ligne par genre de poil, VARIANTES mèches par ligne ; v = 0 à la racine (en haut), 1 à la pointe.
// R : clarté du brin · G : penchant du brin (relief) · B : profondeur dans la mèche (0 au fond) · A : le brin.
//
//   node tools/poil/meches.mjs <dossier de sharp (node_modules)> [sortie.webp] [apercu.png]
import { createRequire } from 'node:module';
import { join } from 'node:path';

const VARIANTES = 8;
const CASE_L = 128;
const CASE_H = 128;
const FIN = 4; // (suréchantillonnage)
const CLARTE = 0.75;

/**
 * Les genres de poil. clumps : touffes par mèche ; brins : par touffe ; large : demi-largeur d'un brin (points de
 * l'atlas) ; onde : amplitude et nombre de vagues ; pointe : la touffe se resserre ; longueurs : la plus courte et la
 * plus longue (part de la mèche).
 */
export const GENRES = [
  { nom: 'court', clumps: 4, brins: 26, large: 0.95, onde: [2.2, 0.7], pointe: 0.86, longueurs: [0.5, 1], clair: 0.5 },
  { nom: 'long', clumps: 3, brins: 40, large: 0.85, onde: [8, 1.05], pointe: 0.93, longueurs: [0.6, 1], clair: 0.5 },
  { nom: 'laine', clumps: 2, brins: 46, large: 0.95, onde: [6.5, 4.2], pointe: 0.8, longueurs: [0.8, 1], clair: 0.4 },
  { nom: 'reche', clumps: 3, brins: 30, large: 1.15, onde: [5, 0.8], pointe: 0.9, longueurs: [0.55, 1], clair: 0.6 },
];

function hasard(graine) {
  let s = graine;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Une mèche, peinte brin après brin (du fond vers le dessus) dans une case suréchantillonnée. */
function peindreMeche(G, rnd) {
  const L = CASE_L * FIN;
  const H = CASE_H * FIN;
  const px = new Float32Array(L * H * 4);
  const brins = [];
  for (let c = 0; c < G.clumps; c++) {
    const cx = L * (0.12 + (0.76 * (c + 0.5 + (rnd() - 0.5) * 0.7)) / G.clumps);
    const demi = (L * 0.58) / (G.clumps + 0.4);
    const long = G.longueurs[0] + (G.longueurs[1] - G.longueurs[0]) * Math.pow(rnd(), 0.6);
    const penche = (rnd() - 0.5) * L * 0.16;
    const phase = rnd() * Math.PI * 2;
    const clair = 1 + (rnd() - 0.5) * G.clair;
    const fond = rnd();
    for (let b = 0; b < G.brins; b++) {
      const u = (rnd() + rnd() - 1) * 1.05;
      brins.push({
        z: fond * 0.65 + rnd() * 0.35, u, cx, demi, penche, phase: phase + u * 0.7 + (rnd() - 0.5) * 0.5,
        fin: long * (1 - Math.abs(u) * 0.42) * (0.78 + 0.22 * rnd()), clair: clair * (1 + (rnd() - 0.5) * G.clair * 1.5),
        large: G.large * FIN * (0.7 + 0.6 * rnd()), libre: rnd() < 0.1 ? (rnd() - 0.5) * L * 0.3 : 0,
      });
    }
  }
  brins.sort((a, b) => a.z - b.z);
  for (const b of brins) {
    const fin = Math.min(H - 3 * FIN, b.fin * H);
    for (let y = 0; y < fin; y++) {
      const v = y / fin;
      const serre = 1 - G.pointe * Math.pow(v, 1.35);
      const x = b.cx + b.u * b.demi * serre + b.penche * v * v + b.libre * v * v
        + Math.sin(v * Math.PI * 2 * G.onde[1] + b.phase) * G.onde[0] * FIN * Math.min(1, v * 2.2);
      const w = b.large * (v < 0.82 ? 1 : Math.sqrt(Math.max(0, (1 - v) / 0.18)));
      const lum = b.clair * (0.66 + 0.2 * Math.pow(v, 0.8) + 0.06 * b.z);
      for (let i = Math.max(0, Math.ceil(x - w)); i <= Math.min(L - 1, x + w); i++) {
        const t = (i - x) / w;
        const o = (y * L + i) * 4;
        px[o] = lum * (1 - 0.22 * t * t);
        px[o + 1] = 0.5 + 0.26 * b.u + 0.2 * t;
        px[o + 2] = 0.25 + 0.75 * b.z;
        px[o + 3] = 1;
      }
    }
  }
  return px;
}

/** Réduit la case (moyenne pondérée par la présence du brin) dans l'atlas. */
function poser(px, atlas, largeur, cx, cy) {
  const L = CASE_L * FIN;
  for (let y = 0; y < CASE_H; y++) for (let x = 0; x < CASE_L; x++) {
    const s = [0, 0, 0, 0];
    for (let j = 0; j < FIN; j++) for (let i = 0; i < FIN; i++) {
      const o = ((y * FIN + j) * L + x * FIN + i) * 4;
      const a = px[o + 3];
      s[0] += px[o] * a; s[1] += px[o + 1] * a; s[2] += px[o + 2] * a; s[3] += a;
    }
    const o = ((cy + y) * largeur + cx + x) * 4;
    for (let k = 0; k < 3; k++) atlas[o + k] = s[3] ? s[k] / s[3] : -1;
    atlas[o + 3] = s[3] / (FIN * FIN);
  }
}

/** Même clarté moyenne (CLARTE) pour toutes les cases : une mèche a, en moyenne, la couleur de la robe. */
function egaliser(atlas, L) {
  for (let g = 0; g < GENRES.length; g++) for (let i = 0; i < VARIANTES; i++) {
    const points = [];
    for (let y = 0; y < CASE_H; y++) for (let x = 0; x < CASE_L; x++) points.push(((g * CASE_H + y) * L + i * CASE_L + x) * 4);
    const plein = points.filter((o) => atlas[o] >= 0);
    const moyenne = plein.reduce((t, o) => t + atlas[o] * atlas[o + 3], 0) / plein.reduce((t, o) => t + atlas[o + 3], 0);
    for (const o of plein) atlas[o] *= CLARTE / moyenne;
  }
}

/** Les points vides prennent la couleur de leurs voisins : pas de liseré sombre quand l'image est réduite. */
function deborder(atlas, L, H) {
  for (let tour = 0; tour < 24; tour++) {
    const avant = atlas.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
      const o = (y * L + x) * 4;
      if (avant[o] >= 0) continue;
      let n = 0;
      const s = [0, 0, 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx;
        const Y = y + dy;
        if (X < 0 || Y < 0 || X >= L || Y >= H) continue;
        const p = (Y * L + X) * 4;
        if (avant[p] < 0) continue;
        n++;
        for (let k = 0; k < 3; k++) s[k] += avant[p + k];
      }
      if (n) for (let k = 0; k < 3; k++) atlas[o + k] = s[k] / n;
    }
  }
  for (let i = 0; i < atlas.length; i += 4) if (atlas[i] < 0) atlas.set([0.75, 0.5, 0.5], i);
}

const [, , modules, sortie = 'public/textures/poil-meches.webp', apercu] = process.argv;
const sharp = createRequire(join(modules, 'x.js'))('sharp');
const L = CASE_L * VARIANTES;
const H = CASE_H * GENRES.length;
const atlas = new Float32Array(L * H * 4);
GENRES.forEach((G, g) => {
  for (let i = 0; i < VARIANTES; i++) poser(peindreMeche(G, hasard(1000 * (g + 1) + i * 77)), atlas, L, i * CASE_L, g * CASE_H);
});
egaliser(atlas, L);
deborder(atlas, L, H);
const octets = Buffer.from(Array.from(atlas, (v) => Math.max(0, Math.min(255, Math.round(v * 255)))));
const image = () => sharp(octets, { raw: { width: L, height: H, channels: 4 } });
await image().webp({ quality: 78, alphaQuality: 80, effort: 6, exact: true }).toFile(sortie);
if (apercu) await image().flatten({ background: '#3a5a48' }).png().toFile(apercu);
