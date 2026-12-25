// Les ombres de la ferme au téléphone (src/game/farmShadows.js).
import { describe, expect, it } from 'vitest';

import { tellUnitsOneByOne } from '../src/game/farmShadows.js';

/** Une carte graphique qui note ce qu'on lui dit. */
function listener() {
  const told = [];
  return { told, uniform1i: (...said) => told.push(['nombre', ...said]), uniform1iv: (...said) => told.push(['liste', ...said]) };
}

describe('tellUnitsOneByOne : Chrome sur Android ne retient pas une liste, et refusait de dessiner le personnage et les animaux', () => {
  it('un numéro seul est dit par un nombre', () => {
    const gl = listener();
    tellUnitsOneByOne(gl);
    gl.uniform1iv('ombre', new Int32Array([5]));
    expect(gl.told).toEqual([['nombre', 'ombre', 5]]);
  });

  it('une vraie liste, ou une partie de liste, reste une liste', () => {
    const gl = listener();
    const pair = new Int32Array([5, 6]);
    tellUnitsOneByOne(gl);
    gl.uniform1iv('deux', pair);
    gl.uniform1iv('partie', pair, 1, 1);
    expect(gl.told).toEqual([['liste', 'deux', pair], ['liste', 'partie', pair, 1, 1]]);
  });

  it('un faux rendu sans carte graphique ne gêne pas', () => {
    for (const gl of [undefined, null, {}]) expect(() => tellUnitsOneByOne(gl)).not.toThrow();
  });
});
