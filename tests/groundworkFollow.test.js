// Il te suit sans longe, près des barrières (src/sim/groundworkFollow.js) : à ton épaule quand il y a la place, sinon dans
// tes pas ; et il sait combien il peut reculer.
import { describe, expect, it } from 'vitest';

import { FOLLOW, followSpot, goAround, leaveTrail, roomBehind } from '../src/sim/groundworkFollow.js';

const SIZE = { halfWidth: 0.36, halfLength: 0.75 };
const open = () => true;
/** Une barrière tout du long, à droite de toi (tu regardes vers +z : ta droite est vers -x). */
const fenceAt = (x0) => (x) => x > x0;

describe('sa place quand il te suit', () => {
  const you = { x: 0, z: 0, heading: 0 };
  const trail = [{ x: 0, z: -4 }, { x: 0, z: -3 }, { x: 0, z: -2 }, { x: 0, z: -1 }];

  it('à ton épaule, à droite, quand c\'est libre', () => {
    const p = followSpot(you, trail, { size: SIZE, free: open });
    expect(p.x).toBeLessThan(-0.7);
    expect(Math.abs(p.z)).toBeLessThan(0.6);
  });

  it('une barrière à ta droite : dans tes pas, derrière toi, jamais de l\'autre côté', () => {
    const p = followSpot(you, trail, { size: SIZE, free: fenceAt(-0.6) });
    expect(p.x).toBeCloseTo(0, 5);
    expect(p.z).toBeCloseTo(-(FOLLOW.behind + SIZE.halfLength), 5);
  });

  it('un chemin tout court : le plus loin que tu aies marché ; arrêtée, il va de l\'autre côté', () => {
    const short = [{ x: 0, z: -0.5 }];
    expect(followSpot(you, short, { size: SIZE, free: fenceAt(-0.6), lag: 0.3 })).toMatchObject({ x: 0, z: -0.5 });
    expect(followSpot(you, short, { size: SIZE, free: fenceAt(-0.6) }).x).toBeGreaterThan(0.7);
    expect(followSpot(you, [], { size: SIZE, free: (x) => Math.abs(x) < 0.6 })).toBeNull(); // (un couloir : il ne bouge pas)
  });

  it('tes pas : un repère tous les 35 cm, pas plus de deux douzaines', () => {
    const t = [];
    for (let i = 0; i < 2000; i++) leaveTrail(t, { x: 0, z: i * 0.01 });
    expect(t.length).toBe(FOLLOW.keep);
    expect(t[1].z - t[0].z).toBeGreaterThanOrEqual(FOLLOW.every - 1e-9);
  });
});

describe('tu es sur son chemin', () => {
  const you = { x: 0, z: 0 };
  /** Le plus près de toi que passe la ligne de a à b. */
  const nearest = (a, b) => {
    let best = 99;
    for (let i = 0; i <= 50; i++) best = Math.min(best, Math.hypot(a.x + ((b.x - a.x) * i) / 50, a.z + ((b.z - a.z) * i) / 50));
    return best;
  };

  it('il passe à côté de toi, même s\'il venait droit sur toi', () => {
    for (const x of [0, 0.2, -0.5]) {
      const m = { x, z: -3 };
      const to = goAround(m, { x: 0.1, z: 3 }, you, 1);
      expect(nearest(m, to)).toBeGreaterThan(0.9);
    }
  });

  it('le chemin est libre : il va tout droit', () => {
    const aim = { x: 3, z: 3 };
    expect(goAround({ x: 3, z: -3 }, aim, you, 1)).toBe(aim);
    expect(goAround({ x: 0, z: 2 }, aim, you, 1)).toBe(aim);
  });
});

describe('la place derrière lui', () => {
  it('toute la place voulue au milieu du pré, presque rien contre une barrière', () => {
    const m = { x: 0, z: 0, heading: 0 };
    expect(roomBehind(m, 1, { free: open, far: 3 })).toBe(3);
    const near = roomBehind(m, 1, { free: (x, z) => z > -1, far: 3 });
    expect(near).toBeLessThan(0.2);
  });
});
