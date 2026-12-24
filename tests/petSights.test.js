// D'où l'on regarde la partie de l'animal qu'on vient de changer (src/game/petView/petSights.js).
import { describe, expect, it } from 'vitest';

import { restSide, sightOf } from '../src/game/petView/petSights.js';
import { MARK_ZONES } from '../src/sim/ownMarks.js';

describe('sightOf', () => {
  it('chaque endroit où l\'on peut mettre une tache a son point de vue, plus près que tout l\'animal', () => {
    for (const zone of Object.keys(MARK_ZONES)) {
      const { yaw, zoom } = sightOf({ zone, side: 'left' }, 'left');
      expect(Number.isFinite(yaw), zone).toBe(true);
      expect(zoom, zone).toBeGreaterThan(1);
    }
  });

  it('le côté droit est le miroir du gauche ; des deux côtés : celui qu\'on voit déjà', () => {
    const left = sightOf({ zone: 'ear', side: 'left' }, 'right');
    const right = sightOf({ zone: 'ear', side: 'right' }, 'left');
    expect(right.yaw).toBe(-left.yaw);
    expect(right.pitch).toBe(left.pitch);
    expect(sightOf({ zone: 'ear', side: 'both' }, 'right')).toEqual(right);
  });

  it('rien de précis à montrer : tout l\'animal, sans tourner', () => {
    expect(sightOf({ zone: null }, 'left')).toMatchObject({ yaw: null, zoom: 1 });
  });
});

describe('restSide', () => {
  it('il s\'ouvre du côté où il a le plus de taches ; à égalité ou sans tache, sa gauche', () => {
    const on = (...sides) => sides.map((side) => ({ zone: 'side', side }));
    expect(restSide(on('right'))).toBe('right');
    expect(restSide(on('left', 'right', 'right', 'both'))).toBe('right');
    for (const marks of [undefined, [], on('both'), on('left', 'right')]) expect(restSide(marks)).toBe('left');
  });
});
