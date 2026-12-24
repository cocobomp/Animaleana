// Animalerie, refuge, clinique et maison des animaux où l'on entre (src/game/interiorPlaces.js) : on y entre par la
// porte, on traverse chaque pièce, on ressort ; les murs et les meubles arrêtent le passage ; les portes du dehors
// (bouton d'action, tutoriel, clients) restent à leur place d'avant ; les coins où l'on agit sont dedans et
// atteignables ; la caméra n'entre jamais dans un bâtiment fermé, ni dans le bas des murs de celui où l'on est.
import { describe, it, expect, beforeAll } from 'vitest';

// Les modèles dessinent leurs panneaux sur un canvas : un faux suffit ici.
const any = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
  set: () => true,
});
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => any }) };

let nav;
let interiors;
let places;
let facilities;
beforeAll(async () => {
  nav = await import('../src/game/nav.js');
  interiors = await import('../src/game/Interiors.js');
  places = await import('../src/game/interiorPlaces.js');
  facilities = await import('../src/sim/facilities.js');
});

const NEW = ['petshop', 'refuge', 'vet', 'pethouse'];

function farm(ext = 0) {
  interiors.setStableExt(ext);
  nav.setBuiltEnclosures([], []);
  const world = { heightAt: () => 0, colliders: [], interactables: [], camVolumes: [], clearZones: [] };
  interiors.buildInteriors(world, { add() {} }, true);
  return world;
}

const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });

/** Fait marcher l'avatar (R = 0.35) de start vers goal avec navTarget et les murs ; renvoie où il finit et quand. */
function walk(world, start, goal, secs = 120, R = 0.35) {
  const pos = { x: start.x, z: start.z };
  for (let t = 0; t < secs; t += 0.1) {
    if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 0.6) return { pos, t };
    const w = nav.navTarget(pos, goal, false);
    const dx = w.x - pos.x;
    const dz = w.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.min(d, 0.3);
    pos.x += (dx / d) * step;
    pos.z += (dz / d) * step;
    for (const c of world.colliders) {
      const ox = c.hw + R - Math.abs(pos.x - c.x);
      const oz = c.hd + R - Math.abs(pos.z - c.z);
      if (ox > 0 && oz > 0) {
        if (ox < oz) pos.x += Math.sign(pos.x - c.x || 1) * ox;
        else pos.z += Math.sign(pos.z - c.z || 1) * oz;
      }
    }
  }
  return { pos, t: Infinity };
}

describe('bâtiments des animaux où l\'on entre', () => {
  it('sont construits à la maison, à la place des anciens bâtiments, et seulement là', () => {
    const world = farm();
    for (const id of NEW) expect(world.interiors[id], id).toBeTruthy();
    expect(world.camVolumes.map((v) => v.id)).toEqual(expect.arrayContaining(NEW));
    const away = { heightAt: () => 0, colliders: [], interactables: [], camVolumes: [], clearZones: [] };
    interiors.buildInteriors(away, { add() {} }, false);
    expect(Object.keys(away.interiors)).toEqual([]);
  });

  it('gardent leurs portes du dehors aux mêmes endroits (posées par World.js et farmLayout.js)', () => {
    const world = farm();
    // (Interiors.js ne pose pas de deuxième porte pour eux)
    for (const id of NEW) expect(world.interactables.some((i) => i.kind === id), id).toBe(false);
    const doorAt = (id, dist) => toWorld(world.interiors[id], 0, world.interiors[id].d / 2 + dist);
    for (const [id, x, z] of [['petshop', 18 - 4.9, -20], ['refuge', 18 - 4.9, -6], ['vet', 18 - 4.9, 9]]) {
      const p = doorAt(id, 1.4);
      expect(p.x, id).toBeCloseTo(x, 5);
      expect(p.z, id).toBeCloseTo(z, 5);
    }
    for (const ext of [0, 1, 2]) {
      const w2 = farm(ext);
      const ph = facilities.petHousePos(ext);
      const b = w2.interiors.pethouse;
      expect(b.x).toBe(ph.x);
      expect(b.z).toBe(ph.z);
      expect(toWorld(b, 0, b.d / 2 + 1.1).z).toBeCloseTo(ph.door.z, 5); // la porte où les animaux entrent
    }
  });

  for (const id of NEW) {
    it(`${id} : on entre par la porte, on traverse chaque pièce et on ressort`, () => {
      const world = farm();
      const b = world.interiors[id];
      const door = toWorld(b, 0, b.d / 2 + 1.4);
      // (où l'on se tient dans chaque pièce : un coin libre, hors des meubles)
      const stops = [b.model.stands.hall, ...b.rooms.map((r) => b.model.stands[r.id])].map(([lx, lz]) => toWorld(b, lx, lz));
      expect(stops.length).toBe(1 + b.rooms.length);
      let at = door;
      for (const goal of [...stops, ...stops.slice().reverse(), door]) {
        const r = walk(world, at, goal);
        expect(r.t, `${id} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)} vers ${goal.x.toFixed(1)},${goal.z.toFixed(1)}`).toBeLessThan(120);
        at = goal;
      }
      // (et depuis la cour, derrière le bâtiment : on en fait le tour jusqu'à la porte)
      const back = toWorld(b, 0, -b.d / 2 - 3);
      const r = walk(world, back, stops[0]);
      expect(r.t, `${id} : depuis l'arrière, bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(120);
    });

    it(`${id} : les murs arrêtent l'avatar qui marche tout droit vers l'intérieur`, () => {
      const world = farm();
      const b = world.interiors[id];
      const R = 0.35;
      for (const [lx, lz] of [[0, -b.d / 2 - 1.5], [b.w / 2 + 1.5, 0], [-b.w / 2 - 1.5, 0]]) {
        const pos = toWorld(b, lx, lz);
        const goal = toWorld(b, 0, 0);
        for (let k = 0; k < 80; k++) {
          const d = Math.hypot(goal.x - pos.x, goal.z - pos.z) || 1;
          pos.x += ((goal.x - pos.x) / d) * 0.1;
          pos.z += ((goal.z - pos.z) / d) * 0.1;
          for (const c of world.colliders) {
            const ox = c.hw + R - Math.abs(pos.x - c.x);
            const oz = c.hd + R - Math.abs(pos.z - c.z);
            if (ox > 0 && oz > 0) {
              if (ox < oz) pos.x += Math.sign(pos.x - c.x || 1) * ox;
              else pos.z += Math.sign(pos.z - c.z || 1) * oz;
            }
          }
        }
        expect(interiors.Interiors.prototype.roomAt.call({ world }, id, pos.x, pos.z), `${id} depuis ${lx},${lz}`).toBe(null);
      }
    });
  }

  it('les coins où l\'on agit sont dans leur bâtiment, hors des meubles, et on y arrive depuis la porte', () => {
    const world = farm();
    for (const [id, key] of places.PLACE_SPOTS) {
      const b = world.interiors[id];
      const sp = b.model.spots[key];
      expect(sp, `${id}.${key}`).toBeTruthy();
      const p = toWorld(b, sp.lx, sp.lz);
      expect(interiors.Interiors.prototype.roomAt.call({ world }, id, p.x, p.z), `${id}.${key}`).not.toBe(null);
      const r = walk(world, toWorld(b, 0, b.d / 2 + 1.4), p);
      expect(r.t, `${id}.${key} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(120);
    }
  });

  it('la maison des animaux a un panier pour chacun, et il disparaît quand l\'animal s\'en va', async () => {
    const { PetBedRoom } = await import('../src/game/PetBedRoom.js');
    const { createAnimal } = await import('../src/sim/animal.js');
    const world = farm();
    const b = world.interiors.pethouse;
    let pets = Array.from({ length: 9 }, (_, i) => ({ ...createAnimal({ species: i % 3 ? 'dog' : 'cat', breed: i % 3 ? 'beagle' : 'europeen', ageDays: 900 }), id: `a${i}` }));
    const entities = new Map(pets.map((data) => [data.id, { data, inside: true, scale: 1, heading: 0, root: { visible: false, position: { set(...at) { this.at = at; } }, rotation: {} } }]));
    const room = new PetBedRoom({ world, entities, animalsHere: () => pets }, b);
    const walls = world.colliders.length;
    room.refresh();
    expect(room.spots.size).toBe(9);
    expect(world.colliders.length).toBe(walls + 9);
    room.place(entities.values(), 0.14, true);
    const places = [...entities.values()].map((e) => e.root.position.at);
    places.forEach(([x, , z], i) => {
      expect(interiors.Interiors.prototype.roomAt.call({ world }, 'pethouse', x, z)).not.toBe(null);
      for (const [x2, , z2] of places.slice(i + 1)) expect(Math.hypot(x - x2, z - z2)).toBeGreaterThan(0.5);
    });
    pets = pets.slice(0, 2);
    room.refresh();
    expect(room.spots.size).toBe(2);
    expect(world.colliders.length).toBe(walls + 2);
  });
});

describe('caméra autour des bâtiments où l\'on entre', () => {
  let World;
  beforeAll(async () => {
    ({ World } = await import('../src/game/World.js'));
  }, 60000);

  /** Le test de la caméra du jeu (World.insideBuilding) sur la ferme construite ici. */
  const inside = (world, cutaway, x, y, z) => World.prototype.insideBuilding.call({ ...world, cutaway }, x, y, z);

  it('n\'entre jamais dans un bâtiment fermé, même juste derrière le joueur dos à la porte', () => {
    const world = farm();
    for (const id of [...NEW, 'house', 'tackroom']) {
      const b = world.interiors[id];
      // De la porte (où l'on se tient) jusqu'au fond, sous le toit : partout « dedans ».
      for (let lz = b.d / 2 - 0.3; lz > -b.d / 2; lz -= 0.5) {
        const p = toWorld(b, 0.3, lz);
        expect(inside(world, null, p.x, 2, p.z), `${id} ${lz}`).toBe(true);
      }
      // Au-dessus du toit : la caméra peut y passer.
      const c = toWorld(b, 0, 0);
      expect(inside(world, null, c.x, b.top + 0.2, c.z), id).toBe(false);
    }
  });

  it('dans le bâtiment où l\'on est : libre au-dessus des murs coupés, jamais dans le bas des murs', () => {
    const world = farm();
    for (const id of NEW) {
      const b = world.interiors[id];
      const mid = toWorld(b, 0, 0);
      expect(inside(world, id, mid.x, 2.5, mid.z), id).toBe(false); // au milieu de la pièce
      const wall = toWorld(b, 0, -b.d / 2);
      expect(inside(world, id, wall.x, 0.8, wall.z), id).toBe(true); // dans le bas du mur du fond
      expect(inside(world, id, wall.x, 2.5, wall.z), id).toBe(false); // au-dessus de la coupe
    }
  });

  it('elle sort : la caméra la suit à travers la pièce, sans reculer derrière le mur du fond ; de côté, elle est libre', () => {
    const world = farm();
    const b = world.interiors.pethouse;
    const leaving = Object.assign(Object.create(World.prototype), world, { passing: 'pethouse' });
    const mid = toWorld(b, 0, 0);
    expect(leaving.insideBuilding(mid.x, 2, mid.z)).toBe(false);
    const door = toWorld(b, 0, b.d / 2 + 1);
    const back = toWorld(b, 0, -b.d / 2);
    const length = Math.hypot(back.x - door.x, back.z - door.z);
    const dir = { x: (back.x - door.x) / length, z: (back.z - door.z) / length };
    const reach = leaving.roomBehind(door, dir);
    expect(reach).toBeGreaterThan(b.d / 2 + 1);
    expect(reach).toBeLessThan(length);
    expect(leaving.roomBehind(door, { x: -dir.z, z: dir.x })).toBe(Infinity); // (le long de la façade)
    expect(Object.assign(leaving, { passing: null }).roomBehind(door, dir)).toBe(Infinity);
  });
});

describe('crédits des meubles et des sols', () => {
  it('chaque meuble et chaque sol est crédité (CREDITS.md, À propos, licence fournie)', async () => {
    const fs = await import('node:fs');
    const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    const pack = read('../tools/interieurs/pack.mjs');
    const ids = [...pack.matchAll(/^ {2}\w+: \['([\w-]+)', \d+, \d+\],$/gm)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(20);
    const credits = read('../CREDITS.md');
    const licence = read('../public/models/LICENSES/polyhaven-meubles-interieurs.txt');
    for (const id of ids) {
      expect(credits, id).toContain(`https://polyhaven.com/a/${id}`);
      expect(licence, id).toContain(`https://polyhaven.com/a/${id}`);
    }
    const { MODEL_CREDITS } = await import('../src/ui/credits.js');
    const kit = MODEL_CREDITS.find((c) => c.id === 'interiors');
    expect(kit.license.name).toBe('CC0 1.0');
    expect(kit.file).toBe('interieurs.glb');
    expect(MODEL_CREDITS.find((c) => c.id === 'interiorFloors').file).toBe('textures/int-*.webp');
    for (const id of ['WoodFloor051', 'WoodFloor043', 'Tiles107', 'Tiles040', 'PaintedWood007C']) {
      expect(read('../tools/interieurs/textures.mjs'), id).toContain(id);
      expect(licence, id).toContain(`id=${id}`);
    }
    // Les fichiers existent et restent légers (budget : environ 3 Mo en tout).
    const size = (f) => fs.statSync(new URL(f, import.meta.url)).size;
    const floors = ['parquet', 'planches', 'carrelage', 'dalles', 'lambris'].map((n) => size(`../public/textures/int-${n}.webp`));
    expect(size('../public/models/interieurs.glb') + floors.reduce((a, b) => a + b, 0)).toBeLessThan(3e6);
  });

  it('chaque meuble placé existe dans le paquet', async () => {
    const fs = await import('node:fs');
    const pack = fs.readFileSync(new URL('../tools/interieurs/pack.mjs', import.meta.url), 'utf8');
    const keys = new Set([...pack.matchAll(/^ {2}(\w+): \['/gm)].map((m) => m[1]));
    const { FURNITURE } = await import('../src/game/models/furnitureKit.js');
    expect(new Set(Object.keys(FURNITURE))).toEqual(keys);
  });
});
