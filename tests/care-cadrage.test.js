// Les gros plans des soins : l'animal remplit l'image au téléphone, tout ce qu'on brosse est dedans et assez grand.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { turnedDir } from '../src/game/care/skinPoints.js';
import { ctxFor, loadPets, makePetStage, run } from './fixtures/petStage.js';

const PHONE = { w: 362, h: 616 };
const MIN_WIDTH = 0.85;
const FINGER = 44; // px
const IDLE_PHASE = 52.78; // s

let games;
beforeAll(async () => {
  await loadPets();
  games = (await import('../src/ui/minigames/pets3d.js')).PET_CARE3D_GAMES;
}, 120000);

/** Largeur de sa silhouette dans l'image (part de la largeur). */
function widthOf(sc) {
  const xs = sc.outline({ tail: true }).map((p) => p.project(sc.camera).x);
  return (Math.max(...xs) - Math.min(...xs)) / 2;
}

describe('gros plans des soins au téléphone', () => {
  it('turnedDir : tourne vers la tête, à la même hauteur', () => {
    const [x, y, z] = turnedDir([0, 0.2, 1], 1);
    expect(x).toBeCloseTo(z);
    expect(y).toBeCloseTo(0.2);
  });

  for (const [species, breed] of [['dog', 'border_collie'], ['cat', 'europeen'], ['rabbit', 'belier']]) {
    it(`${breed}, brosser : il remplit la largeur, chaque tache se touche du doigt`, () => {
      const { a, sc } = makePetStage({ species, breed, ...PHONE });
      const ctx = ctxFor(a, sc, PHONE.w, PHONE.h);
      const game = games[species].brush(ctx);
      // (la respiration et les gestes partent d'un numéro d'objet : sans phase fixe, un fichier de moins à charger
      // changeait la pose mesurée)
      sc.model.anim.t = IDLE_PHASE;
      run(ctx, game, sc, 1);
      expect(widthOf(sc)).toBeGreaterThan(MIN_WIDTH);
      const { view } = ctx;
      for (const q of game.peek().patches) {
        expect(q.x > view.x0 && q.x < view.x1 && q.y > view.y0 && q.y < view.y1).toBe(true);
        // (le geste accroche la tache 14 unités autour d'elle : pets3d.js rub)
        expect(2 * (q.r + 14) * view.scale).toBeGreaterThan(FINGER);
      }
      expect(sc.outline().every((p) => p instanceof THREE.Vector3)).toBe(true);
      game.destroy();
      sc.dispose();
    }, 60000);
  }
});
