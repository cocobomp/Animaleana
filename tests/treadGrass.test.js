// L'herbe foulée (treadGrass.js) : la joueuse d'abord, puis les bêtes les plus proches, toujours le même nombre de ronds.
import { describe, expect, it } from 'vitest';

import { TREAD_GLSL, TREADS, tread, updateTread } from '../src/game/models/treadGrass.js';

const player = (more = {}) => ({ position: { x: 0, z: 0 }, heading: 0, mount: null, ...more });
const beast = (species, x, z, more = {}) => ({ data: { species }, position: { x, z }, heading: 0, scale: 1, lie: 0, ...more });
const active = () => tread.value.filter((v) => v.z > 0);

describe('herbe foulée', () => {
  it('à pied, un rond sous les pieds ; à cheval, deux', () => {
    updateTread(player());
    expect(active()).toHaveLength(1);
    const horse = beast('horse', 0, 0);
    updateTread(player({ mount: horse }), [horse]);
    expect(active()).toHaveLength(2); // (sa monture n'est pas comptée deux fois)
  });

  it('se couche sous les trois bêtes les plus proches, devant et derrière', () => {
    const herd = [beast('cow', 9, 0), beast('sheep', 3, 0), beast('goat', 5, 0), beast('cow', 30, 0), beast('horse', 7, 0)];
    updateTread(player(), herd);
    expect(tread.value).toHaveLength(TREADS);
    expect(tread.value.slice(2).map((v) => v.x)).toEqual([3, 3, 5, 5, 7, 7]);
    expect(tread.value[2].y).toBeGreaterThan(tread.value[3].y);
  });

  it('plus largement sous une bête couchée ; rien sous une poule ni dans un bâtiment', () => {
    updateTread(player(), [beast('cow', 4, 0)]);
    const standing = tread.value[2].z;
    updateTread(player(), [beast('cow', 4, 0, { lie: 1 })]);
    expect(tread.value[2].z).toBeGreaterThan(standing);
    updateTread(player(), [beast('hen', 2, 0), beast('horse', 3, 0, { inside: true })]);
    expect(active()).toHaveLength(1);
  });

  it('le shader lit autant de ronds qu’il y en a', () => {
    expect(TREAD_GLSL).toContain(`uTread[${TREADS}]`);
    expect(TREAD_GLSL).toContain(`i < ${TREADS}`);
  });
});
