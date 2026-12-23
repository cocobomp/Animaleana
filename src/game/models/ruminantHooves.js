// Onglons du mouton : la fente qui sépare les deux doigts, peinte par le shader de la robe (sheepCoat.js). Le gabarit
// a des sabots d'un seul bloc, qui se lisaient en sabots de poney ; ceux de la chèvre sont fendus dans la forme.

/** Seuil du masque des onglons (0 à 1). */
const HOOF_MASK = 0.5;

/**
 * Milieu des onglons au repos : [écart à l'axe des pieds avant, des pieds arrière, hauteur de la couronne] (m).
 * pos : sommets de la forme ; mask : masques par sommet (w = onglons) ; middle : limite avant / arrière (z).
 */
export function hoofCenters({ pos, mask, count, middle }) {
  const sum = [0, 0];
  const seen = [0, 0];
  let top = 0;
  for (let i = 0; i < count; i++) {
    if (mask[i * 4 + 3] < HOOF_MASK) continue;
    const k = pos[i * 3 + 2] > middle ? 0 : 1;
    sum[k] += Math.abs(pos[i * 3]);
    seen[k]++;
    top = Math.max(top, pos[i * 3 + 1]);
  }
  return [sum[0] / Math.max(1, seen[0]), sum[1] / Math.max(1, seen[1]), top];
}

/** GLSL : part d'ombre (0 à 1) de la fente en p (repos) ; claw : hoofCenters. Plus large vers la pointe. */
export const HOOF_CLEFT = /* glsl */ `
float hoofCleft(vec3 p, vec3 claw, float middle) {
  float center = mix(claw.y, claw.x, step(middle, p.z));
  float low = clamp(1.0 - p.y / max(0.001, claw.z * 1.15), 0.0, 1.0);
  float wide = 0.0012 + 0.0035 * low;
  return (1.0 - smoothstep(wide * 0.6, wide * 1.5, abs(abs(p.x) - center))) * smoothstep(0.0, 0.2, low);
}`;
