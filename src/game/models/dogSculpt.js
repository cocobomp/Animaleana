// Volumes de la tête des chiens tirés du modèle du shiba, ajoutés après dogParts.faceShape : creux entre les yeux (stop),
// sillon du front, arcades, chanfrein étroit, joue en retrait derrière le museau, babines pleines, tempes arrondies. De
// face, la tête d'origine était un seul ovale plat où yeux et truffe semblaient posés.
//
// Repères : position de repos du modèle (m), x depuis le milieu de la tête.

const bell = (d, r) => Math.exp(-(d * d) / (r * r));

/** Retouches : centre [x, y, z], rayon, poussée [vers le dehors, haut, avant] (m). x = 0 : sur le milieu. */
const TOUCHES = [
  { at: [0, 0.6, 0.422], r: 0.021, push: [0, 0, -0.011] }, // stop
  { at: [0, 0.645, 0.4], r: 0.013, push: [0, -0.002, -0.004] }, // sillon du front
  { at: [0.031, 0.627, 0.408], r: 0.017, push: [0.001, 0.002, 0.006] }, // arcade
  { at: [0.034, 0.575, 0.422], r: 0.019, push: [-0.007, 0, -0.006] }, // côté du chanfrein
  { at: [0.066, 0.548, 0.405], r: 0.024, push: [-0.014, 0, -0.008] }, // derrière le museau
  { at: [0.031, 0.532, 0.455], r: 0.017, push: [0.004, -0.001, 0.003] }, // babines
  { at: [0.068, 0.655, 0.35], r: 0.026, push: [-0.008, -0.002, 0] }, // tempe
];
/** Force selon la race : moins sur les spitz et les chiots (tête ronde en peluche) et les museaux courts. */
const FULL = 1;
const SOFT = 0.45;
const SHORT = 0.25;
const SHORT_SNOUT = 0.8;

function strengthOf(B) {
  if (B.snout < SHORT_SNOUT) return SHORT;
  return B.puppy || !(B.cheek > 0) ? SOFT : FULL;
}

/** Applique les retouches aux sommets P (déjà déformés pour la race B). */
export function sculptDogHead(base, B, P) {
  if (base.kind !== 'shiba') return;
  const k = strengthOf(B) * B.head;
  const { pos, count } = base.prims.coat;
  for (let i = 0; i < count; i++) {
    const w = base.W.head[i] * (1 - Math.min(1, base.W.ear[i * 2] + base.W.ear[i * 2 + 1]));
    if (w < 0.5) continue;
    const x = pos[i * 3] - base.land.midX;
    const side = Math.sign(x);
    for (const { at, r, push } of TOUCHES) {
      const d = Math.hypot(Math.abs(x) - at[0], pos[i * 3 + 1] - at[1], pos[i * 3 + 2] - at[2]);
      if (d > r * 2.5) continue;
      const f = k * w * bell(d, r);
      P[i * 3] += side * push[0] * f;
      P[i * 3 + 1] += push[1] * f;
      P[i * 3 + 2] += push[2] * f;
    }
  }
}

/** Index sans les triangles dont les trois sommets ont leur texel dans le rectangle [u0, v0, u1, v1]. */
export function withoutTexels(index, uv, [u0, v0, u1, v1]) {
  const inside = (i) => uv[i * 2] >= u0 && uv[i * 2] <= u1 && uv[i * 2 + 1] >= v0 && uv[i * 2 + 1] <= v1;
  const kept = [];
  for (let t = 0; t < index.length; t += 3) {
    if (inside(index[t]) && inside(index[t + 1]) && inside(index[t + 2])) continue;
    kept.push(index[t], index[t + 1], index[t + 2]);
  }
  return index.constructor.from(kept);
}
