// Le plancher des bâtiments est plus haut que la cour (une dalle, des lames, des pavés) : là où l'on pose le pied. Avant,
// le personnage, les animaux et les aides y marchaient enfoncés jusqu'aux chevilles : ni chaussures, ni ombre.

const STALL_FLOOR = 0.07; // (m) : au box, les sabots sont dans la paille, pas dessus
const STEP_EASE = 12; // (par seconde) : on monte la marche en un pas

/** Hauteur du plancher du bâtiment b en (lx, lz), au-dessus de sa base. */
function floorOf(b, lx, lz) {
  const isStall = b.id === 'stable' && b.rooms.some((r) => r.id !== 'passage' && lx > r.x0 && lx < r.x1 && lz > r.z0 && lz < r.z1);
  return isStall ? STALL_FLOOR : b.model.floorY ?? b.model.inside?.floorY ?? 0;
}

/** Ce que le plancher ajoute au sol (à la hauteur ground) en (x, z) : 0 dehors. interiors : World.interiors. */
export function floorRise(interiors, x, z, ground) {
  for (const id in interiors) {
    const b = interiors[id];
    const dx = x - b.x;
    const dz = z - b.z;
    const lx = dx * b.c - dz * b.s;
    const lz = dx * b.s + dz * b.c;
    const { x0, x1, z0, z1 } = b.box;
    if (lx < x0 || lx > x1 || lz < z0 || lz > z1) continue;
    return Math.max(0, b.model.group.position.y + floorOf(b, lx, lz) - ground);
  }
  return 0;
}

/** Hauteur où marche walker (il garde walker.rise, la marche qu'il est en train de monter) ; world : heightAt, floorRise. */
export function walkHeight(walker, world, { x, z }, dt) {
  const ground = world.heightAt(x, z);
  const want = world.floorRise?.(x, z, ground) ?? 0;
  const from = walker.rise ?? want;
  walker.rise = from + (want - from) * Math.min(1, dt * STEP_EASE);
  return ground + walker.rise;
}
