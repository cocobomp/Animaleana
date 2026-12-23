// Ce qui se tourne vers nous dans une scène de soin (le bras qui caresse, la serviette) : ni vu par le bout, ni par la tranche.

/** Tourne v (unitaire) pour que sa part vers `to` (unitaire) reste entre min et max ; sinon, il ne bouge pas. */
export function keepFacing(v, to, { min = -1, max = 1 }) {
  const part = v.dot(to);
  const want = Math.max(min, Math.min(max, part));
  if (want === part) return v;
  v.addScaledVector(to, -part).normalize();
  return v.multiplyScalar(Math.sqrt(1 - want * want)).addScaledVector(to, want);
}
