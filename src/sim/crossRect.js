// Un trajet tout droit coupe-t-il un obstacle ? (logique pure, tests/bodyMove.test.js) Un obstacle est un rectangle droit
// { x, z, hw, hd } : son milieu, sa demi-largeur et sa demi-profondeur (m) ; margin l'agrandit d'autant.
export function crossesRect(from, to, rect, margin = 0) {
  const hw = rect.hw + margin;
  const hd = rect.hd + margin;
  const dx = (to.x - from.x) / 2;
  const dz = (to.z - from.z) / 2;
  const mx = from.x + dx - rect.x;
  const mz = from.z + dz - rect.z;
  if (Math.abs(mx) > hw + Math.abs(dx) || Math.abs(mz) > hd + Math.abs(dz)) return false;
  return Math.abs(mx * dz - mz * dx) <= hw * Math.abs(dz) + hd * Math.abs(dx);
}
