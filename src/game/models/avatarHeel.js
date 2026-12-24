// 👢 Le talon aiguille des bottines d'un des modèles devient un talon large, celui d'une bottine d'écurie (avatarOutfit.js).

/** Le talon au repos (m, repère du personnage) : son axe sous chaque pied, la semelle au-dessus, ce qui est devant. */
const AXIS = { x: 0.091, z: -0.08 };
const SOLE_Y = 0.014;
const FRONT_Z = -0.035;
/** Le talon large : demi-largeur et demi-longueur (m). */
const BLOCK = { x: 0.026, z: 0.026 };

/** Écarte le point v (au repos) jusqu'au bord du talon large ; rien d'autre ne bouge. */
export function widenHeel(v) {
  if (v.y > SOLE_Y || v.z > FRONT_Z) return;
  const cx = Math.sign(v.x) * AXIS.x;
  const [dx, dz] = [(v.x - cx) / BLOCK.x, (v.z - AXIS.z) / BLOCK.z];
  const d = Math.hypot(dx, dz);
  if (d >= 1 || d < 1e-6) return;
  v.x = cx + (dx / d) * BLOCK.x;
  v.z = AXIS.z + (dz / d) * BLOCK.z;
}
