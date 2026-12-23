// Formes et robe des poules et du coq, retouchées dans le GLB fini (après robes.mjs) :
//   node formes.mjs <poule|coq> <entree.glb> <sortie.glb> [plumes.glb pattes.glb]
// À lancer une fois par fichier, depuis un dossier où @gltf-transform, meshoptimizer et sharp sont installés.
// - poule : queue ouverte en V renversé (c'était une lame de 3 cm, un moignon vue de dos), plus longue et plus haute,
//   crête dentelée debout, œil bombé et brillant ; plumes.glb : le fichier dont on prend le dessin des plumes et la
//   face rouge (la rousse, même dépliage) ; pattes.glb : celui dont on prend les pattes jaunes (la blanche) ;
// - coq : œil bombé et brillant.
// Repère de travail : mètres, regard vers +z, x vers la gauche de l'animal.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

import { peindreCrete, peindreOeil, plumage } from './plumage.mjs';

const [kind, entree, sortie, plumes, pattes] = process.argv.slice(2);
const WEBP = { quality: 86, effort: 6 };

/** Où est l'œil (côté x > 0), son rayon, vers où il regarde, et sa vignette dans la texture (coin, côté : 0 à 1). */
const OEIL = {
  poule: { at: [0.016, 0.4338, 0.2022], r: 0.0064, vers: [0.9, 0.05, 0.42], vignette: [0.004, 0.004, 0.075] },
  coq: { at: [0.0168, 0.527, 0.1545], r: 0.0064, vers: [0.92, 0.05, 0.38], vignette: [0.01, 0.905, 0.075] },
}[kind];
/** Crête de la poule : pied [z, y] et bord [z, y], de l'arrière vers l'avant (creux et dents alternés). */
const CRETE_PIED = [[0.184, 0.4555], [0.19, 0.4565], [0.197, 0.4565], [0.204, 0.4565], [0.211, 0.4555], [0.218, 0.453], [0.2245, 0.449], [0.2295, 0.444], [0.2335, 0.4385], [0.236, 0.432]];
const CRETE_BORD = [[0.1765, 0.461], [0.181, 0.4715], [0.1945, 0.4665], [0.1995, 0.4785], [0.211, 0.4685], [0.218, 0.476], [0.2255, 0.463], [0.234, 0.465], [0.2365, 0.4515], [0.2385, 0.436]];
const CRETE_EPAISSEUR = 0.0032;
/** Vignette de la crête, dans un coin vide de la texture des poules (u, v, largeur, hauteur : bord en haut). */
const CRETE_UV = [0.02, 0.1, 0.16, 0.08];

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const unit = (v) => v.map((c) => c / Math.hypot(...v));
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Rectrices (de chaque côté) : angle au-dessus de l'horizontale, longueur (m), écart au milieu (m). */
const RECTRICES = [[1.02, 0.108, 0.003], [0.8, 0.12, 0.007], [0.58, 0.122, 0.012], [0.35, 0.114, 0.018], [0.1, 0.1, 0.023]];
const RECTRICE_PIED = [0.302, -0.137]; // [y, z]
const RECTRICE_LARGEUR = 0.0135;
/** Une grande plume de la queue dans la texture (moitié droite, u < 0,5) : pied, pointe, demi-largeur. */
const PLUME_UV = { pied: [0.15, 0.62], pointe: [0.045, 0.745], large: 0.018 };

/** Produit de matrices 4 × 4 (colonnes), et inverse d'une matrice faite d'une échelle, d'une rotation, d'un décalage. */
const fois = (a, b) => Array.from({ length: 16 }, (_, k) => [0, 1, 2, 3].reduce((s, i) => s + a[i * 4 + (k % 4)] * b[Math.floor(k / 4) * 4 + i], 0));
const applique = (m, [x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);
function inverse(m) {
  const [a, b, c] = [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)];
  const det = a.reduce((s, x, i) => s + x * croix(b, c)[i], 0);
  const lignes = [croix(b, c), croix(c, a), croix(a, b)].map((l) => l.map((x) => x / det));
  const t = lignes.map((l) => -(l[0] * m[12] + l[1] * m[13] + l[2] * m[14]));
  return [lignes[0][0], lignes[1][0], lignes[2][0], 0, lignes[0][1], lignes[1][1], lignes[2][1], 0, lignes[0][2], lignes[1][2], lignes[2][2], 0, ...t, 1];
}

/**
 * Queue de la poule : les deux moitiés du maillage se touchent au milieu (sommets doublés) ; elles s'écartent vers le
 * bas comme un toit, la ligne du dessus reste jointe. cote : 1 à gauche, -1 à droite.
 */
function ouvrirQueue([x, y, z], cote) {
  const t = lisse(-0.1, -0.2, z) * lisse(0.236, 0.268, y);
  if (!t) return [x, y, z];
  const bas = Math.min(1, Math.max(0, (0.356 - y) / 0.085));
  const grand = 1 + 0.16 * t;
  const [cy, cz] = [0.29, -0.11];
  return [cote * (Math.abs(x) + t * 0.026 * bas ** 0.7), cy + (y - cy) * grand + 0.012 * t, cz + (z - cz) * grand];
}

/** Œil : une calotte bombée, tournée vers le côté, qui porte la vignette peinte. */
function oeil(cote) {
  const n = unit([OEIL.vers[0] * cote, OEIL.vers[1], OEIL.vers[2]]);
  const u = unit(croix([0, 1, 0], n));
  const v = croix(n, u);
  const centre = [OEIL.at[0] * cote, OEIL.at[1], OEIL.at[2]];
  const sommets = [];
  const [u0, v0, l] = OEIL.vignette;
  const poser = (a, r) => {
    const [cx, cy, h] = [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r) * 0.75];
    const dir = [0, 1, 2].map((k) => u[k] * cx + v[k] * cy + n[k] * h);
    // (le reflet est peint vers l'avant et le haut des deux côtés)
    sommets.push({ p: dir.map((c, k) => centre[k] + c * OEIL.r), n: unit(dir), uv: [u0 + l * (0.5 - 0.46 * cx * cote), v0 + l * (0.5 - 0.46 * cy)] });
  };
  poser(0, 0);
  const N = 9;
  for (let i = 0; i < N; i++) poser((i / N) * Math.PI * 2, 1);
  const tris = [];
  for (let i = 0; i < N; i++) tris.push([0, 1 + i, 1 + ((i + 1) % N)]);
  return { sommets, tris };
}

/** Grandes plumes de la queue : elles dépassent en éventail du maillage, qui finissait en moignon coupé net. */
function rectrices(cote) {
  const sommets = [];
  const tris = [];
  const { pied, pointe, large } = PLUME_UV;
  const axe = [pointe[0] - pied[0], pointe[1] - pied[1]];
  const travers = unit([-axe[1], axe[0]]);
  for (const [angle, long, ecart] of RECTRICES) {
    const dir = unit([cote * ecart * 3, Math.sin(angle), -Math.cos(angle)]);
    const plat = unit([cote * 0.35, Math.cos(angle), Math.sin(angle)]);
    const n = unit(croix(dir, plat).map((c) => c * -cote));
    const base = sommets.length;
    const poser = (t, w) => {
      const q = [cote * ecart, ...RECTRICE_PIED].map((c, k) => c + dir[k] * long * t + plat[k] * RECTRICE_LARGEUR * w);
      q[1] -= 0.012 * t * t; // (elles retombent un peu)
      const [u, v] = [0, 1].map((k) => pied[k] + axe[k] * t + travers[k] * large * w);
      sommets.push({ p: q, n: unit([cote * Math.abs(n[0]), n[1], n[2]]), uv: [cote > 0 ? 1 - u : u, v] });
    };
    // (le pied est caché dans la queue ; le bout est rond)
    poser(0.3, 0);
    poser(0.84, -1);
    poser(0.84, 1);
    poser(1, 0);
    tris.push([base, base + 1, base + 2], [base + 1, base + 3, base + 2]);
  }
  return { sommets, tris, os: queue };
}

/** Crête : deux faces dentelées, épaisses au pied, jointes au bord. */
function crete(cote) {
  const sommets = [];
  const [u0, v0, lu, lv] = CRETE_UV;
  CRETE_PIED.forEach((pied, i) => [pied, CRETE_BORD[i]].forEach(([z, y], bord) => {
    const f = i / (CRETE_PIED.length - 1);
    sommets.push({ p: [cote * (bord ? 0.0004 : CRETE_EPAISSEUR), bord ? y : y - 0.004, z], n: unit([cote, bord ? 0.5 : 0.1, 0]), uv: [u0 + lu * f, v0 + lv * (1 - bord)] });
  }));
  const tris = [];
  for (let i = 0; i < CRETE_PIED.length - 1; i++) {
    const [a, b, c, d] = [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3];
    tris.push([a, b, c], [b, d, c]);
  }
  return { sommets, tris };
}

/** Un triangle tourné du côté de ses normales (la matière est à deux faces : à l'envers, il s'éclairait en noir). */
function endroit([a, b, c], sommets) {
  const [p, q, r] = [a, b, c].map((i) => sommets[i].p);
  const face = croix(q.map((x, k) => x - p[k]), r.map((x, k) => x - p[k]));
  const n = [0, 1, 2].map((k) => sommets[a].n[k] + sommets[b].n[k] + sommets[c].n[k]);
  return face.reduce((s, x, k) => s + x * n[k], 0) < 0 ? [a, c, b] : [a, b, c];
}

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(entree);
await doc.transform(dequantize());
const root = doc.getRoot();
const prim = root.listMeshes()[0].listPrimitives()[0];
const skin = root.listSkins()[0];
const osNomme = (nom) => skin.listJoints().findIndex((j) => j.getName() === nom);
const [tete, queue] = [osNomme('head'), osNomme('tail')];
// (pose de repos : os × matrice inverse, la même pour tous les os → du fichier aux mètres)
const M = fois(skin.listJoints()[tete].getWorldMatrix(), Array.from(skin.getInverseBindMatrices().getElement(tete, [])));
const Mi = inverse(M);
const sens = (m, v) => unit(applique(m, v).map((c, k) => c - m[12 + k]));

const attr = Object.fromEntries(prim.listSemantics().map((s) => [s, prim.getAttribute(s)]));
const uv = attr.TEXCOORD_0;
const lire = (a) => Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []));
const pos = lire(attr.POSITION).map((p) => applique(M, p));
const nor = lire(attr.NORMAL).map((n) => sens(M, n));
const uvs = lire(uv);
const joints = lire(attr.JOINTS_0);
const poids = lire(attr.WEIGHTS_0);
const idx = Array.from(prim.getIndices().getArray());

if (kind === 'poule') {
  const bouge = new Set();
  pos.forEach((p, i) => {
    const q = ouvrirQueue(p, uvs[i][0] > 0.5 ? 1 : -1);
    if (Math.hypot(...q.map((c, k) => c - p[k])) > 1e-5) bouge.add(i);
    pos[i] = q;
  });
  // (normales des sommets déplacés : somme de celles de leurs faces, chaque côté pour lui)
  const somme = new Map([...bouge].map((i) => [i, [0, 0, 0]]));
  for (let f = 0; f < idx.length; f += 3) {
    const [a, b, c] = [idx[f], idx[f + 1], idx[f + 2]];
    const n = croix(pos[b].map((x, k) => x - pos[a][k]), pos[c].map((x, k) => x - pos[a][k]));
    for (const i of [a, b, c]) somme.get(i)?.forEach((x, k, s) => { s[k] = x + n[k]; });
  }
  for (const [i, n] of somme) if (Math.hypot(...n) > 0) nor[i] = unit(n);
}
for (const piece of [oeil(1), oeil(-1), ...(kind === 'poule' ? [crete(1), crete(-1), rectrices(1), rectrices(-1)] : [])]) {
  const base = pos.length;
  for (const s of piece.sommets) {
    pos.push(s.p);
    nor.push(s.n);
    uvs.push(s.uv);
    joints.push([piece.os ?? tete, 0, 0, 0]);
    poids.push([1, 0, 0, 0]);
  }
  for (const t of piece.tris) idx.push(...endroit(t, piece.sommets).map((i) => base + i));
}

const F32 = (l) => new Float32Array(l.flat());
attr.POSITION.setArray(F32(pos.map((p) => applique(Mi, p))));
attr.NORMAL.setArray(F32(nor.map((n) => sens(Mi, n))));
uv.setArray(F32(uvs));
attr.JOINTS_0.setArray(new Uint8Array(joints.flat()));
attr.WEIGHTS_0.setArray(F32(poids)).setNormalized(false);
prim.getIndices().setArray(new Uint16Array(idx));

const matiere = root.listMaterials()[0];
const couleur = async (d) => sharp(d.getRoot().listMaterials()[0].getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { data, info } = await couleur(doc);
if (kind === 'poule') {
  const [p, j] = [await couleur(await io.read(plumes)), await couleur(await io.read(pattes))];
  await plumage({ data, info, plumes: p.data, pattes: j.data, blanche: entree.includes('white') });
  peindreCrete({ data, info, vignette: CRETE_UV });
}
peindreOeil({ data, info, vignette: OEIL.vignette });
matiere.getBaseColorTexture().setImage(await sharp(data, { raw: info }).webp(WEBP).toBuffer());
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
await io.write(sortie, doc);
console.log(sortie, idx.length / 3, 'triangles');
