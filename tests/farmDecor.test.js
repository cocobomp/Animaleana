// Le décor de l'ouest (src/sim/farmDecor.js) : sans écurie ni paddock, un verger et un potager à leur place ; il
// disparaît quand les chevaux arrivent, et ne touche à aucune autre place de la ferme. Et le chemin du poulailler.

import { describe, it, expect, afterEach } from 'vitest';
import { westDecor, westDecorShown, westPlots, trackAroundPen, trackToYard, farmDecor, YARD_RADIUS } from '../src/sim/farmDecor.js';
import { startFarm, addFarmKind, farmSpeciesOf, COOP_SPOTS } from '../src/sim/farmKinds.js';
import { createProfile } from '../src/sim/profile.js';
import { createAnimal } from '../src/sim/animal.js';
import { setFarmSpecies } from '../src/sim/species.js';
import { coreRects, doorOf } from '../src/sim/construction.js';
import { tackRoomPos, TACKROOM_SIZE, petHousePos, PETHOUSE_SIZE } from '../src/sim/facilities.js';
import { SHOWGROUND } from '../src/sim/activities.js';

const HOME = 'maison';
function farm(kinds) {
  const p = startFarm({ ...createProfile('Lou', 'manage', HOME), money: 5000 }, kinds);
  setFarmSpecies(farmSpeciesOf(p));
  return p;
}
const within = (p, r, m = 0) => Math.abs(p.x - r.x) <= r.hw + m && Math.abs(p.z - r.z) <= r.hd + m;
const overlap = (a, b) => Math.abs(a.x - b.x) < (a.hw ?? 0) + b.hw && Math.abs(a.z - b.z) < (a.hd ?? 0) + b.hd;
/** Distance d'un point à un segment { x0, z0, x1, z1 }. */
function toSegment(p, s) {
  const vx = s.x1 - s.x0;
  const vz = s.z1 - s.z0;
  const k = Math.min(1, Math.max(0, ((p.x - s.x0) * vx + (p.z - s.z0) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(p.x - (s.x0 + vx * k), p.z - (s.z0 + vz * k));
}
// Les bâtiments de la maison (World.footprints d'une ferme sans écurie) : maison, sellerie, animalerie, refuge, clinique.
const BUILDINGS = [
  { x: 0, z: -16, hw: 5.3, hd: 3.8 }, { x: -24, z: -17, hw: 3.3, hd: 4.3 }, { x: 18, z: -20, hw: 3.8, hd: 4.8 },
  { x: 18, z: -6, hw: 3.8, hd: 4.8 }, { x: 18, z: 9, hw: 3.8, hd: 4.8 },
];

afterEach(() => setFarmSpecies(null));

describe('présent sans écurie ni paddock, absent sinon', () => {
  it('vaches seules, poules et lapins : le décor est là ; chevaux, ancienne partie, autre lieu : non', () => {
    expect(westDecor(farm(['cows']), HOME)).not.toBeNull();
    expect(westDecor(farm(['hens', 'rabbits']), HOME)).not.toBeNull();
    expect(westDecor(farm(['horses']), HOME)).toBeNull();
    expect(westDecor(farm(['cows']), 'camargue')).toBeNull();
    setFarmSpecies(null);
    const old = createProfile('Ancienne', 'manage', HOME);
    expect(westDecorShown(old, HOME)).toBe(false);
    expect(farmDecor(old, HOME).west).toBeNull();
  });

  it('il disparaît quand l\'élevage de chevaux arrive, ou qu\'un cheval est là', () => {
    const p = farm(['cows']);
    expect(farmDecor(p, HOME).west).not.toBeNull();
    expect(addFarmKind(p, 'horses').ok).toBe(true);
    setFarmSpecies(farmSpeciesOf(p));
    expect(farmDecor(p, HOME).west).toBeNull();
    const q = farm(['pets']);
    q.animals.push(createAnimal({ species: 'horse', name: 'Ténor', location: HOME, seed: 4 }));
    expect(farmDecor(q, HOME).west).toBeNull();
  });

  it('du foin en bottes avec du bétail, des bûches sinon ; toujours le même décor pour la même ferme', () => {
    expect(westDecor(farm(['cows']), HOME).props.stack.kind).toBe('bales');
    expect(westDecor(farm(['sheep', 'hens']), HOME).props.stack.kind).toBe('bales');
    const p = farm(['hens', 'rabbits']);
    expect(westDecor(p, HOME).props.stack.kind).toBe('logs');
    expect(westDecor(p, HOME)).toEqual(westDecor(p, HOME));
  });
});

describe('il tient à la place gardée pour l\'écurie et le paddock, et ne gêne rien', () => {
  const plan = () => westDecor(farm(['cows', 'pets', 'rabbits', 'hens']), HOME);

  it('arbres, haie et cageots dans la place du paddock ; potager, épouvantail et tas dans celle de l\'écurie', () => {
    const { orchard, garden } = westPlots();
    const d = plan();
    expect(d.trees.length).toBeGreaterThanOrEqual(6);
    for (const p of [...d.trees, ...d.hedge, d.props.ladder, d.props.crates]) expect(within(p, orchard), JSON.stringify(p)).toBe(true);
    for (const p of [...d.beds, d.props.scarecrow, d.props.stack, d.props.barrow]) expect(within(p, garden), JSON.stringify(p)).toBe(true);
    for (const c of d.colliders) {
      const plot = within(c, orchard) ? orchard : garden;
      expect(Math.abs(c.x - plot.x) + c.hw).toBeLessThanOrEqual(plot.hw);
      expect(Math.abs(c.z - plot.z) + c.hd).toBeLessThanOrEqual(plot.hd);
      expect(c.small).toBe(true); // (de petits obstacles : on les contourne)
    }
  });

  it('hors des autres places réservées : cour, pré, bergerie, clapier, niche, sellerie, maison des animaux, poulailler', () => {
    const d = plan();
    const reserved = [
      ...coreRects(null).filter((r) => r.id !== 'paddock'),
      { ...tackRoomPos(0), ...TACKROOM_SIZE }, { ...petHousePos(0), ...PETHOUSE_SIZE },
      ...COOP_SPOTS.map((c) => ({ x: c.x, z: c.z, hw: 3.5, hd: 3.5 })),
      { x: SHOWGROUND.x, z: SHOWGROUND.z, hw: SHOWGROUND.hw, hd: SHOWGROUND.hd },
      ...BUILDINGS,
    ];
    for (const c of d.colliders) for (const r of reserved) expect(overlap(c, r), `${JSON.stringify(c)} sur ${JSON.stringify(r)}`).toBe(false);
    for (const p of [...d.trees, ...d.hedge]) for (const r of reserved) expect(overlap(p, r)).toBe(false);
  });

  it('les chemins restent libres : rien à moins de 2 m du chemin du terrain de concours ni de celui du potager', () => {
    const d = plan();
    expect(d.lanes).toHaveLength(2);
    const gate = { x: SHOWGROUND.x + SHOWGROUND.hw, z: SHOWGROUND.gate.at };
    expect(Math.hypot(d.lanes[0].x0 - gate.x, d.lanes[0].z0 - gate.z)).toBeLessThan(3); // (il arrive à l'entrée de la carrière)
    for (const lane of d.lanes) {
      for (const p of [...d.trees, ...d.hedge]) expect(toSegment(p, lane)).toBeGreaterThan(2);
      // (aucun obstacle à moins de 60 cm du milieu du chemin)
      for (let k = 0; k <= 1; k += 0.02) {
        const at = { x: lane.x0 + (lane.x1 - lane.x0) * k, z: lane.z0 + (lane.z1 - lane.z0) * k };
        for (const c of d.colliders) expect(within(at, c, 0.6), JSON.stringify(c)).toBe(false);
      }
    }
  });
});

describe('le chemin de terre du poulailler offert', () => {
  const hits = (s, f) => {
    for (let k = 0; k <= 1; k += 0.01) if (within({ x: s.x0 + (s.x1 - s.x0) * k, z: s.z0 + (s.z1 - s.z0) * k }, f)) return true;
    return false;
  };

  it('il part de sa porte, arrive à la cour et contourne la clinique', () => {
    const p = farm(['hens']);
    const { doors, west } = farmDecor(p, HOME);
    expect(west).not.toBeNull();
    expect(doors).toEqual([doorOf(p.structures.find((s) => s.type === 'coop'))]);
    const track = trackToYard(doors[0], BUILDINGS);
    expect(track.length).toBe(2); // (tout droit, il traverserait le coin de la clinique)
    expect(track[0]).toMatchObject({ x0: doors[0].x, z0: doors[0].z });
    expect(Math.hypot(track.at(-1).x1, track.at(-1).z1)).toBeCloseTo(YARD_RADIUS, 5);
    expect(track[0].x1).toBe(track[1].x0);
    for (const s of track) for (const f of BUILDINGS) expect(hits(s, f)).toBe(false);
  });

  it('tout droit quand rien ne gêne ; aucun chemin dans la cour, ni ailleurs qu\'à la maison, ni sans poulailler', () => {
    expect(trackToYard({ x: 0, z: 30 }, BUILDINGS)).toEqual([{ x0: 0, z0: 30, x1: 0, z1: YARD_RADIUS }]);
    expect(trackToYard({ x: 3, z: 4 }, BUILDINGS)).toEqual([]);
    for (const spot of COOP_SPOTS) {
      const door = doorOf({ type: 'coop', ...spot });
      for (const s of trackToYard(door, BUILDINGS)) for (const f of BUILDINGS) expect(hits(s, f), JSON.stringify(spot)).toBe(false);
    }
    expect(farmDecor(farm(['hens']), 'camargue').doors).toEqual([]);
    expect(farmDecor(farm(['cows']), HOME).doors).toEqual([]);
  });
});

describe('le sentier de la bergerie', () => {
  const pen = { x: 14, z: 35, hw: 12, hd: 8 };
  const door = { x: 14, z: 46 };
  const inside = (x, z) => Math.abs(x - pen.x) < pen.hw && Math.abs(z - pen.z) < pen.hd;

  it("va de la porte à la cour sans traverser les barrières, et se perd dans l'herbe à la porte seulement", () => {
    const legs = trackAroundPen(door, pen, [{ x: -16, z: 20, hw: 11, hd: 13 }]);
    expect(legs[0]).toMatchObject({ x0: door.x, z0: door.z, isOpen: true });
    expect(legs.slice(1).every((s) => !s.isOpen)).toBe(true);
    for (const s of legs) {
      for (let k = 0; k <= 40; k++) expect(inside(s.x0 + ((s.x1 - s.x0) * k) / 40, s.z0 + ((s.z1 - s.z0) * k) / 40)).toBe(false);
    }
    expect(Math.hypot(legs.at(-1).x1, legs.at(-1).z1)).toBeLessThan(12);
  });

  it("passe de l'autre côté quand le premier est pris", () => {
    const legs = trackAroundPen(door, pen, [{ x: -1, z: 30, hw: 2, hd: 6 }]);
    expect(legs[1].x0).toBeGreaterThan(pen.x + pen.hw);
  });
});
