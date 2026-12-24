// Des arbustes au pied des maisons d'un pays : ils cachent l'arête nette entre le mur et le pré, et disent qu'on y habite.
// Plantés avec les arbres du lieu (world.decorTrees, World.build), dans la même matière : pas un objet de plus.

const AWAY = 0.75; // (m devant le mur)
const DOORWAY = 1.5; // (m libres de chaque côté de la porte)

/**
 * Devant la façade d'une maison posée en (x, z), tournée de turn, de w × d m. mix : les essences (essences.js) ;
 * every : écart (m) ; size : [petit, grand] ; door : place de la porte (part de la largeur, null : aucune).
 */
export function footPlants(world, { x, z, turn = 0, w, d }, mix, { every = 1.7, size = [0.3, 0.5], door = 0 } = {}) {
  const n = Math.max(2, Math.round(w / every));
  const spots = [];
  for (let i = 0; i < n; i++) {
    const wild = Math.abs(Math.sin(i * 12.9898 + x * 7.23 + z)) * 43.7 % 1;
    const lx = ((i + 0.5) / n - 0.5) * (w + 0.8) + (wild - 0.5) * 0.7;
    if (door !== null && Math.abs(lx - door * w) < DOORWAY) continue;
    const lz = d / 2 + AWAY + wild * 0.35;
    spots.push({
      x: x + lx * Math.cos(turn) + lz * Math.sin(turn), z: z - lx * Math.sin(turn) + lz * Math.cos(turn),
      s: size[0] + (size[1] - size[0]) * wild, r: wild * 6.28,
    });
  }
  world.decorTrees.push({ type: 'deciduous', mix, spots });
}
