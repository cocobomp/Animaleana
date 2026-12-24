// Le pied de la chèvre vu par-dessous (src/game/care/goatHoof.js) : quelle que soit sa taille, la corne en trop se
// construit et se coupe sans un point hors de la courbe.
import { describe, expect, it } from 'vitest';
import { TOE, goatHoofModel } from '../src/game/care/goatHoof.js';
import { fakeDocument } from './fixtures/careCtx.js';

const SIZES = Array.from({ length: 60 }, (_, i) => 0.03 + i * 0.00137);

describe('les onglons de la chèvre', () => {
  it('à toutes les tailles, du chevreau au bouc : aucun point perdu, la coupe rend un morceau', () => {
    fakeDocument();
    for (const L of SIZES) {
      const hoof = goatHoofModel({ L });
      for (const claw of hoof.claws) {
        const tip = claw.at(1);
        expect(Number.isFinite(tip.x + tip.y + tip.z), `bout de l'onglon, L ${L}`).toBe(true);
        const piece = claw.cut(TOE);
        const { array } = piece.geometry.attributes.position;
        expect(array.length).toBeGreaterThan(0);
        expect(array.every(Number.isFinite), `morceau coupé, L ${L}`).toBe(true);
      }
      hoof.dispose();
    }
  });
});
