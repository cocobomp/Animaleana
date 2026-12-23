// Vache ajustée (haute.json, 93 000 triangles) → maillage du jeu : node alleger.mjs <dossier de travail> [triangles] [cornes] [pieds]
//
// Fusion d'arêtes de meshoptimizer : il ne garde que des sommets de la référence, avec leurs UV, normales et poids. Les
// zones regardées de près (tête, naseaux, paupières, cornes, oreilles, pieds) sont agrandies pendant le calcul : l'écart
// y compte davantage, elles gardent plus de triangles. Écrit basse.json (mêmes champs).
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

// (taureau : moitié moins de triangles ; pieds et cornes y prennent une part moins grande, le corps en garde assez)
const [dir, budget = '6200', hornBudget = '400', feet = '1.35'] = process.argv.slice(2);
const FEET_ZOOM = Number(feet);
/** Agrandissement autour d'un centre (x en valeur absolue) : fort jusqu'à r0, nul après r1. */
const ZONES = [
  { c: [0, 1.17, 0.95], r0: 0.2, r1: 0.42, k: 1.45 },
  { c: [0.1, 1.245, 0.905], r0: 0.035, r1: 0.075, k: 2.6 },
  { c: [0.04, 1.0, 1.13], r0: 0.05, r1: 0.12, k: 1.35 },
  { c: [0.24, 1.32, 0.76], r0: 0.1, r1: 0.16, k: 1.15 },
  { c: [0.25, 0.05, 0.34], r0: 0.1, r1: 0.2, k: FEET_ZOOM },
  { c: [0.155, 0.05, -0.9], r0: 0.1, r1: 0.2, k: FEET_ZOOM },
];
const HORN_TRIANGLES = Number(hornBudget);
const INNER = 0.45; // (intérieur de la bouche : à peine vu)
const NORMAL_WEIGHT = 0.35;
const UV_WEIGHT = 0.4;

const made = JSON.parse(readFileSync(`${dir}/haute.json`));
const n = made.pos.length;
const ramp = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const pos = new Float32Array(n * 3);
const attr = new Float32Array(n * 5);
for (let i = 0; i < n; i++) {
  let p = made.pos[i].slice();
  const side = p[0] < 0 ? -1 : 1;
  const zoom = (c, k) => {
    p = p.map((x, a) => c[a] + (x - c[a]) * k);
  };
  if (!made.horn[i]) {
    for (const z of [...ZONES].reverse()) {
      const c = [z.c[0] * side, z.c[1], z.c[2]];
      const d = Math.hypot(...made.pos[i].map((x, a) => x - c[a]));
      zoom(c, 1 + (z.k - 1) * (1 - ramp(z.r0, z.r1, d)));
    }
    if (made.inner[i]) zoom([0, 0.95, 1.05], INNER);
  }
  pos.set(p, i * 3);
  attr.set([...made.nor[i], ...made.uv[i]], i * 5);
}
await MeshoptSimplifier.ready;
const simplify = (isHorn, triangles) => {
  const part = made.index.filter((_, i) => !!made.horn[made.index[i - (i % 3)]] === isHorn);
  const weights = [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT];
  return MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(part), pos, 3, attr, 5, weights, null, triangles * 3, 0.1, []);
};
// (cornes à part : allongées trois fois chez la Highland, elles montraient leurs facettes)
const [body, error] = simplify(false, Number(budget) - HORN_TRIANGLES);
const index = [...body, ...simplify(true, HORN_TRIANGLES)[0]];
const used = new Map();
for (const v of index) if (!used.has(v)) used.set(v, used.size);
const keep = [...used.keys()];
const out = { index: [...index].map((v) => used.get(v)), hornHeads: made.hornHeads };
for (const k of ['pos', 'nor', 'uv', 'joints', 'weights', 'horn', 'inner']) out[k] = keep.map((v) => made[k][v]);
writeFileSync(`${dir}/basse.json`, JSON.stringify(out));
const count = (f) => index.length / 3 && out.index.filter((v, i) => i % 3 === 0 && f(v)).length;
console.log(`${index.length / 3} triangles, ${keep.length} sommets, écart ${(error * 100).toFixed(2)} % ; tête ${count((v) => out.pos[v][2] > 0.72)}, cornes ${count((v) => out.horn[v])}, bouche ${count((v) => out.inner[v])}, pieds ${count((v) => out.pos[v][1] < 0.15)}`);
