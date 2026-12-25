// 🌲 La place de chaque chose d'une balade (src/game/trail/findRoom.js) : jamais dans un mur, assez près pour la photo.
import { describe, it, expect } from 'vitest';
import { findRoom, gap, nearestWay, roomyStop } from '../src/game/trail/findRoom.js';

const LEGS = [[{ x: 0, z: 0 }, { x: 0, z: 50 }], [{ x: 0, z: 50 }, { x: 40, z: 70 }]];
const open = { isFree: () => true, isKept: () => false };
const house = { x: 10, z: 25 };
const PHOTO = 14; // (m : la règle du jeu, src/game/TrailGuide.js)

describe('la place des choses d\'une balade', () => {
  it('garde la place voulue quand elle est libre', () => {
    const pos = { x: 10, z: 25, dir: 0 };
    expect(findRoom({ type: 'sight', id: 'windmill', pos, leg: 0 }, LEGS, open)).toBe(pos);
    const root = { x: 0, z: 20, dir: 0 };
    expect(findRoom({ type: 'fall', pos: root, leg: 0 }, LEGS, open)).toBe(root);
  });

  it('un moulin prévu dans une maison se pose à côté, visible du chemin', () => {
    const land = { isFree: (x, z, m) => gap({ x, z }, house) > 6 + m, isKept: () => false };
    const spot = findRoom({ type: 'sight', id: 'windmill', pos: { ...house }, leg: 0 }, LEGS, land);
    expect(gap(spot, house)).toBeGreaterThan(10);
    expect(spot.x < house.x || Math.abs(spot.z - house.z) > 8).toBe(true); // (pas caché derrière elle)
    const away = gap(spot, nearestWay(LEGS[0], spot));
    expect(away).toBeGreaterThan(5); // (on ne passe pas dedans)
    expect(away).toBeLessThan(PHOTO);
  });

  it('évite les places que le pays garde libres, sauf s\'il n\'y a rien d\'autre', () => {
    const pos = { x: 0, z: 20, dir: 0 };
    const kept = { isFree: () => true, isKept: (x, z) => z < 30 };
    expect(findRoom({ type: 'fall', pos, leg: 0 }, LEGS, kept).z).toBeGreaterThanOrEqual(30);
    expect(findRoom({ type: 'fall', pos, leg: 0 }, LEGS, { isFree: () => true, isKept: () => true })).toBe(pos);
  });

  it('les racines et la pause restent sur leur étape', () => {
    const land = { isFree: (x, z, m) => gap({ x, z }, { x: 0, z: 25 }) > 5 + m, isKept: () => false };
    const spot = findRoom({ type: 'break', pos: { x: 0, z: 25, dir: 0 }, leg: 0 }, LEGS, land);
    expect(spot.x).toBeCloseTo(0);
    expect(spot.z).toBeGreaterThan(0);
    expect(spot.z).toBeLessThan(50);
    expect(spot.dir).toBe(0);
  });

  it('suit le chemin quand il fait un détour', () => {
    const bent = [[{ x: 0, z: 0 }, { x: 12, z: 25 }, { x: 0, z: 50 }]];
    const land = { isFree: (x, z, m) => gap({ x, z }, { x: 0, z: 25 }) > 5 + m, isKept: () => false };
    const spot = findRoom({ type: 'fall', pos: { x: 0, z: 25, dir: 0 }, leg: 0 }, bent, land);
    expect(gap(spot, nearestWay(bent[0], spot))).toBeLessThan(0.01);
    expect(spot.dir).not.toBe(0);
  });

  it('sans aucune place, garde celle qu\'on voulait', () => {
    const pos = { x: 3, z: 25, dir: 0 };
    expect(findRoom({ type: 'scare', pos, leg: 0 }, LEGS, { isFree: () => false, isKept: () => false })).toBe(pos);
  });
});

describe('la balise d\'une étape', () => {
  const BY_A_WALL = { x: 0.6, z: 5 };
  const besideWall = (x, z, margin) => Math.abs(x) > 0.35 + margin;

  it('ne bouge pas en terrain libre', () => {
    expect(roomyStop({ x: 3, z: 4 }, () => true)).toEqual({ x: 3, z: 4 });
  });

  it('contre un mur, le chemin passe un peu à côté, assez près pour la valider', () => {
    const stop = roomyStop({ ...BY_A_WALL, kind: 'marker' }, besideWall);
    expect(besideWall(stop.x, stop.z, 1.7)).toBe(true);
    expect(gap(stop, BY_A_WALL)).toBeLessThan(2.5);
    expect(stop.kind).toBe('marker');
  });

  it('sans place, elle reste où elle est', () => {
    expect(roomyStop(BY_A_WALL, () => false)).toEqual(BY_A_WALL);
  });
});
