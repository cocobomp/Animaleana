// Qui décide de ce que la cavalière a sur la tête (src/game/Headgear.js) : la règle du casque pendant une séance, mais la
// séance elle-même pendant une épreuve western, qui prête un chapeau (src/game/western/outfit.js).
import { describe, expect, it } from 'vitest';

import { Headgear } from '../src/game/Headgear.js';

const FRAMES = 120;
const LENT_HAT = { item: 'helmet', color: 'brown' };

/** Un jeu minuscule : elle est à cheval, avec une bombe noire à elle ; on compte les changements. */
function riding(session, headgear) {
  const player = { look: {}, mount: {}, headgear, changes: 0, setHelmet(h) { this.headgear = h; this.changes += 1; } };
  const profile = { items: { helmet: 1 }, animals: [], rider: { helmet: { item: 'helmet', color: 'black' } } };
  const headgearOf = new Headgear({ profile, player, activities: { active: session } });
  for (let i = 0; i < FRAMES; i++) headgearOf.update(1 / 60);
  return player;
}

describe('le chapeau et le casque, image après image', () => {
  it('pendant une séance, elle remet sa bombe une seule fois', () => {
    const player = riding({}, null);
    expect(player.headgear.color).toBe('black');
    expect(player.changes).toBe(1);
  });

  it('pendant une épreuve western, le chapeau prêté reste (il changeait quatre fois par seconde)', () => {
    const player = riding({ outfit: {} }, LENT_HAT);
    expect(player.headgear).toBe(LENT_HAT);
    expect(player.changes).toBe(0);
  });
});
