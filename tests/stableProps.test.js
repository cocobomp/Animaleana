// L'écurie vue de dedans : sa litière, son sol, ses objets (src/game/models/stableFloor.js, stableProps.js, stableTack.js).
import { beforeAll, describe, expect, it } from 'vitest';

// Les images peintes passent par un canvas : un faux suffit ici.
const any = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
  set: () => true,
});
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => any }) };

const MAX_TRIANGLES = 125000; // (tout compris : chaque box à la fois ouvert et en réserve, le toit, les murs)
const DIRTIEST = 100;

let floor;
let stable;
beforeAll(async () => {
  floor = await import('../src/game/models/stableFloor.js');
  stable = await import('../src/game/models/stableInterior.js');
});

const trianglesOf = (root) => {
  let n = 0;
  root.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry;
    n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1);
  });
  return n;
};

describe("l'écurie vue de dedans", () => {
  it('la litière remonte au pied des murs', () => {
    const [w, d] = [2.9, 3.3];
    const p = floor.strawBed(w, d, 1).attributes.position;
    const heights = { wall: [], middle: [] };
    for (let i = 0; i < p.count; i++) {
      const gap = Math.min(w / 2 - Math.abs(p.getX(i)), d / 2 - Math.abs(p.getZ(i)));
      if (gap < 0.05) heights.wall.push(p.getY(i));
      else if (gap > 0.9) heights.middle.push(p.getY(i));
    }
    const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    expect(mean(heights.wall)).toBeGreaterThan(mean(heights.middle) + 0.05);
  });

  it("tous les brins de l'allée partent quand on balaie, et reviennent avec la saleté", () => {
    const { spots } = stable.stableModel('Écurie');
    const thresholds = spots.aisle.obj.children.map((m) => m.userData.threshold);
    expect(thresholds.length).toBeGreaterThan(10);
    for (const t of thresholds) {
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThan(DIRTIEST);
    }
  });

  it.each([0, 1, 2])('chaque box a sa litière, son foin et ses saletés (agrandissement %i)', (ext) => {
    const model = stable.stableModel('Écurie', ext);
    expect(model.boxes).toHaveLength(8 + 4 * ext);
    for (const box of model.boxes) {
      expect(box.hay.parent.children.length).toBeGreaterThan(1);
      expect(box.stains).toHaveLength(4);
      expect(box.plate.position.z * box.sign).toBeGreaterThan(0.06); // (devant les ferrures de la porte)
    }
  });

  it('reste légère pour un téléphone', () => {
    expect(trianglesOf(stable.stableModel('Écurie').group)).toBeLessThan(MAX_TRIANGLES);
  });
});
