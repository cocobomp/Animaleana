// La scène où l'on selle : le tapis d'abord (avec sa tresse), puis la selle ; les sangles du jeu ne s'y voient pas.
import { beforeAll, describe, expect, it } from 'vitest';

import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

let M;
beforeAll(async () => {
  M = {
    ...(await import('../src/ui/minigames/saddlePieces.js')),
    ...(await import('../src/game/models/horseReal.js')),
    ...(await import('../src/game/gearModels.js')),
    ...(await import('../src/sim/animal.js')),
    gltf: await loadRealHorseGltf(),
  };
}, 120000);

/** Les pièces rangées, comme la scène les bâtit (posées telles quelles, sans squelette). */
function piecesOf(gear) {
  const a = M.createAnimal({ species: 'horse', breed: 'quarter', colorIndex: 0, ageDays: 900, seed: 77 });
  const model = Object.assign(Object.create(M.buildRealHorseModel(a.look, a.breed, M.gltf)), { skinGear: null });
  return { model, ...M.saddlePieces(M.buildGear(model, a.look, gear).userData.meshes) };
}
/** Une pièce passe-t-elle sous le ventre ? */
const isUnderBelly = ({ y0, dims }) => (mesh) => {
  const position = mesh.geometry?.attributes.position;
  return !!position && Array.from({ length: position.count }, (_, i) => i).some((i) => Math.abs(position.getX(i)) < 0.05 && position.getY(i) < y0 - dims.R * 0.7);
};

describe('les pièces de la selle', () => {
  it.each([
    ['anglaise', { saddle: { item: 'saddle' } }, 2],
    ['tapis tressé', { saddle: { item: 'saddle' }, pad: { item: 'padShaped' } }, 3],
    ['western', { saddle: { item: 'saddleWestern' } }, 2],
    ['tapis tissé', { saddle: { item: 'saddleWestern' }, pad: { item: 'padWestern' } }, 2],
  ])('%s : tout le tapis ensemble, aucune sangle visible', (_, gear, padCount) => {
    const { model, pad, saddle, girths } = piecesOf(gear);
    expect(pad).toHaveLength(padCount);
    expect(saddle.length).toBeGreaterThan(3);
    expect(saddle.filter((mesh) => !girths.includes(mesh)).some(isUnderBelly(model))).toBe(false);
    expect(girths.every(isUnderBelly(model))).toBe(true);
  });
});
