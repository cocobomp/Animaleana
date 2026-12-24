// La sellerie de la ferme montre ce qu'on possède : un objet à toi prend la place d'un objet pas encore acheté.
import { beforeAll, describe, expect, it } from 'vitest';
import { GEAR } from '../src/sim/gear.js';
import { ownedGear, wallItems } from '../src/sim/tackWall.js';

globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null }) };

let slots;
let mountOf;
beforeAll(async () => {
  const { displaySlots } = await import('../src/game/models/tackRoomInterior.js');
  const { tackMount } = await import('../src/game/models/tackModels.js');
  slots = displaySlots();
  mountOf = tackMount;
});

describe('le mur de la sellerie', () => {
  it('sans rien posséder, chaque emplacement garde son objet', () => {
    const shown = wallItems(slots, [], mountOf);
    expect(shown.size).toBe(slots.length);
    for (const [slot, id] of shown) expect(id).toBe(slot);
  });

  it('une selle western achetée prend la place d\'une selle pas encore à toi', () => {
    const owned = ownedGear({ items: { 'saddleBarrel@horse': 1, 'saddle@horse': 1, bridleWestern: 1 } });
    expect(owned).toContain('saddleBarrel');
    const shown = wallItems(slots, owned, mountOf);
    const ids = [...shown.values()];
    expect(ids).toContain('saddleBarrel');
    expect(ids).toContain('saddle'); // (la tienne ne cède pas sa place)
    expect(ids).toContain('bridleWestern');
    expect(new Set(ids).size).toBe(slots.length);
    for (const [slot, id] of shown) {
      if (slot !== id) expect(mountOf(id)).toBe(slots.find((s) => s.id === slot).mount);
    }
  });

  it('quand tout est à toi, rien ne disparaît', () => {
    const all = Object.keys(GEAR);
    const shown = wallItems(slots, all, mountOf);
    for (const [slot, id] of shown) expect(id).toBe(slot);
  });
});
