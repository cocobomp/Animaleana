// 🌲 Le décor d'une balade (src/game/trail/stageRide.js) : chaque événement a sa vraie chose, et le chemin les relie.
import { describe, it, expect } from 'vitest';
import { bushOf, millOf, MILLS, shadeOf } from '../src/game/trail/landmarkLooks.js';
import { stageRide } from '../src/game/trail/stageRide.js';
import { SPECIES } from '../src/game/models/essences.js';
import { TRAIL } from '../src/sim/activities.js';
import { PLACES } from '../src/sim/places.js';
import { ridePlan, ROUTES } from '../src/sim/trailGuide.js';

/** Un faux décor qui note ce qu'on lui demande. */
function notebook() {
  const calls = [];
  const note = (name) => (...args) => { calls.push([name, ...args]); return name === 'addBrook' ? { x: 1, z: 2, dir: 0 } : { setScary() {} }; };
  const names = ['addBag', 'addRoots', 'addPicnic', 'addLandmark', 'addBrook', 'addRoute', 'finish'];
  const open = { isFree: () => true, isKept: () => false };
  return { calls, scenery: { ...Object.fromEntries(names.map((n) => [n, note(n)])), open }, of: (name) => calls.filter(([n]) => n === name) };
}

const START = { x: -13, z: -4 };
const staged = (route, duration) => {
  const plan = ridePlan({ route, duration, place: 'alpes' });
  const events = plan.events.map((e) => ({ ...e, pos: { x: plan.points[e.leg].x - 3, z: plan.points[e.leg].z, dir: 0 } }));
  const book = notebook();
  stageRide(book.scenery, { start: START, points: plan.points, events });
  return { plan, events, ...book };
};

describe('le décor d\'une balade', () => {
  it.each(Object.keys(ROUTES).flatMap((route) => ['half', 'trek'].map((duration) => ({ route, duration }))))('$route, $duration : tout est posé une fois', ({ route, duration }) => {
    const { plan, events, of, calls } = staged(route, duration);
    const count = (type) => plan.events.filter((e) => e.type === type).length;
    expect(of('addBag')).toHaveLength(count('scare'));
    expect(of('addRoots')).toHaveLength(count('fall'));
    expect(of('addPicnic')).toHaveLength(count('break'));
    expect(of('addLandmark')).toHaveLength(count('sight'));
    expect(of('addBrook')).toHaveLength(count('stream'));
    expect(events.filter((e) => e.type === 'scare').every((e) => e.bag)).toBe(true);
    expect(calls[calls.length - 1][0]).toBe('finish');
  });

  it('un panneau par étape, une maison à l\'arrivée, un lit au gîte', () => {
    const { plan, of } = staged('river', 'trek');
    const signs = of('addRoute')[0][1].map((s) => s.sign).filter(Boolean);
    expect(signs).toHaveLength(plan.points.length + 1); // (et celui du départ)
    expect(signs[signs.length - 1]).toEqual({ picture: 'home' });
    expect(signs.filter((s) => s.picture === 'bed')).toHaveLength(1);
  });

  it('le gué devient la place de l\'événement', () => {
    const { events } = staged('river', 'half');
    expect(events.find((e) => e.type === 'stream').pos).toEqual({ x: 1, z: 2, dir: 0 });
  });
});

describe('les repères, pays par pays', () => {
  const places = Object.keys(PLACES).filter((id) => !PLACES[id].near);

  it('chaque pays a son moulin, son arbre et son buisson, qui existent', () => {
    for (const id of places) {
      expect(MILLS).toHaveProperty(millOf(id));
      const [species, size] = shadeOf(id);
      expect(SPECIES[species]).toBeDefined();
      expect(size).toBeGreaterThan(0.5);
      expect(SPECIES[bushOf(id)].form).toBe('bush');
    }
    expect(new Set(places.map(millOf)).size).toBeGreaterThan(3); // (pas partout le même)
  });

  it('la balade libre a gardé ses quatre repères', () => {
    expect(TRAIL.sights.map((s) => s.id).sort()).toEqual(['cairn', 'oldTree', 'viewpoint', 'windmill']);
  });
});
