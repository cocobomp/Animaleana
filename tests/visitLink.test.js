// 👋 Le lien de visite (src/sim/visitLink.js) : la ferme y tient, rien de personnel n'y est, un lien abîmé ne fait rien.
import { describe, expect, it } from 'vitest';

import { createAnimal } from '../src/sim/animal.js';
import { resolveLook } from '../src/sim/baseLook.js';
import { build } from '../src/sim/construction.js';
import { startFarm } from '../src/sim/farmKinds.js';
import { newCrossLook } from '../src/sim/crossLook.js';
import { cleanMarks } from '../src/sim/ownMarks.js';
import { createProfile } from '../src/sim/profile.js';
import { mulberry32 } from '../src/sim/rng.js';
import { farmCard, guestLook, linkLook, openVisit, VISIT_HASH, visitHash } from '../src/sim/visitLink.js';

const keep = (a) => a;

function farm() {
  const p = startFarm(createProfile('Prénom-secret'), ['horses', 'dogs']);
  p.money = 98765;
  p.animals.push(createAnimal({ species: 'horse', breed: 'haflinger', name: 'Nom-choisi', seed: 7 }));
  p.animals.push(createAnimal({ species: 'dog', breed: 'border_collie', name: 'Autre-nom', location: 'bretagne' }));
  build(p, 'shelter', 'maison', 40, 40);
  return p;
}

async function forged(card) {
  const stream = new Blob([JSON.stringify(card)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = Buffer.from(await new Response(stream).arrayBuffer());
  return `${VISIT_HASH}1${bytes.toString('base64url')}`;
}

describe('le lien de visite', () => {
  it('ne dit rien du joueur, ni le nom des animaux s\'il ne l\'a pas voulu', () => {
    const text = JSON.stringify(farmCard(farm()));
    for (const secret of ['Prénom-secret', 'Nom-choisi', 'Autre-nom', '98765', 'updatedAt', 'journal']) expect(text).not.toContain(secret);
    expect(JSON.stringify(farmCard(farm(), { withNames: true }))).toContain('Nom-choisi');
  });

  it('redonne la même ferme : bâtiments et animaux présents, à la même place', async () => {
    const p = farm();
    const guest = await openVisit(await visitHash(p), keep);
    expect(guest.isVisit).toBe(true);
    expect(guest.farmKinds).toEqual(p.farmKinds);
    expect(guest.structures.map((s) => [s.type, s.x, s.z])).toEqual(p.structures.map((s) => [s.type, s.x, s.z]));
    expect(guest.animals.map((a) => a.breed)).toEqual(['haflinger']);
    expect(guest.animals[0].look.seed).toBe(7);
  });

  it('garde les deux robes d\'un croisé et les marques posées du doigt', async () => {
    const p = farm();
    const cross = newCrossLook('dog', ['border_collie', 'labrador'], { rng: mulberry32(3) });
    p.animals.push(createAnimal({ species: 'dog', cross, seed: cross.seed }));
    // (le lien arrondit à deux décimales : un point touché au millième près bouge d'un cheveu, on le prend déjà rond)
    const marks = cleanMarks([{ zone: 'side', side: 'left', color: 0x1b1817, size: 'l', at: [0.25, -0.5, 1] }, { zone: 'blaze', color: 0xf2ede4 }]);
    const horse = p.animals.find((a) => a.breed === 'haflinger');
    horse.look = { ...horse.look, marks };
    const guest = await openVisit(await visitHash(p), keep);
    const dog = guest.animals.find((a) => a.species === 'dog');
    expect(dog.look.mix).toEqual(['border_collie', 'labrador']);
    expect(dog.look.robes).toEqual(cross.robes);
    expect(dog.look.colorName).toEqual(cross.colorName);
    expect(guest.animals.find((a) => a.breed === 'haflinger').look.marks).toEqual(marks);
  });

  it('chez le visiteur, la robe vient toute du lien : rien d\'une autre robe tirée au hasard ne s\'y ajoute', async () => {
    const p = farm();
    const shire = createAnimal({ species: 'horse', breed: 'shire', colorIndex: 0, seed: 4 });
    const cross = newCrossLook('dog', ['border_collie', 'labrador'], { rng: mulberry32(3) });
    p.animals.push(shire, createAnimal({ species: 'dog', cross, seed: cross.seed }));
    const guest = await openVisit(await visitHash(p), keep);
    const sent = (a) => JSON.parse(JSON.stringify(a.look, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v)));
    // (la base du visiteur : une robe pommelée, pour le Shire ; une autre race, pour le croisé)
    const dappled = { ...resolveLook('horse', 'shire', 2), seed: 1 };
    expect(dappled.dapple).toBeDefined();
    expect(guestLook(dappled, guest.animals.find((a) => a.breed === 'shire').look)).toEqual(sent(shire));
    const dog = guest.animals.find((a) => a.species === 'dog');
    expect(guestLook(resolveLook('dog', 'berger_allemand', 0), dog.look)).toEqual(sent(p.animals.at(-1)));
    // (une apparence sans robe garde celle de la base)
    expect(guestLook(dappled, { seed: 9 })).toEqual({ ...dappled, seed: 9 });
  });

  it('une apparence abîmée en route perd ses trous, pas l\'animal', () => {
    const cross = newCrossLook('dog', ['border_collie', 'labrador'], { rng: mulberry32(3) });
    expect(linkLook({ ...cross, robes: [null, cross.robes[1]] }).robes).toBeUndefined();
    expect(linkLook({ ...cross, mix: [null, 'labrador'] })).not.toHaveProperty('robes');
    expect(linkLook({ coat: 1, marks: [null, { zone: 'dragon', color: 1 }, { zone: 'tail', color: 0x5f3d26 }] }).marks)
      .toEqual(cleanMarks([{ zone: 'tail', color: 0x5f3d26 }]));
    expect(linkLook({ coat: 1, mix: ['a', null, 'b'] }).mix).toEqual(['a', 'b']);
  });

  it('un lien très profond ne garde que ce qui tient dans la limite, même sous look', async () => {
    const deep = (n, key) => (n === 0 ? 'fond' : { [key]: deep(n - 1, key) });
    const guest = await openVisit(await forged({
      home: 'maison', facilities: deep(40, 'a'),
      animals: [{ species: 'horse', breed: 'haflinger', ageDays: 900, look: { coat: 1, deep: deep(40, 'look'), robes: [[[[[[1]]]]]] } }],
    }), keep);
    const depth = (v) => (v && typeof v === 'object' ? 1 + Math.max(0, ...Object.values(v).map(depth)) : 0);
    expect(depth(guest.facilities)).toBeLessThanOrEqual(5);
    // (card > animals > [0] > look : 3 niveaux, puis 7 au plus en tout ; des look dans des look n'en ajoutent pas)
    expect(depth(guest.animals[0].look.deep)).toBeLessThanOrEqual(3);
    expect(guest.animals[0].look.robes).toBeUndefined();
  });

  it('un lien coupé, étranger ou absent n\'ouvre rien', async () => {
    const hash = await visitHash(farm());
    for (const bad of ['', '#', '#autre', hash.slice(0, 60), `${VISIT_HASH}1@@@`]) expect(await openVisit(bad, keep)).toBeNull();
  });

  it('un lien fabriqué ne fait entrer que ce que le jeu connaît', async () => {
    const guest = await openVisit(await forged({
      home: 'toString', animals: [{ species: 'constructor', breed: 'x', look: {}, ageDays: 1 }, { species: 'horse', breed: 'haflinger', look: 'non', ageDays: 1 }],
      structures: [{ type: '__proto__', x: 1, z: 1 }, { type: 'shelter', x: 'a', z: 1 }], hens: ['dragon'],
    }), keep);
    expect(guest.home).toBe('maison');
    expect([guest.animals, guest.structures, guest.hens.flock]).toEqual([[], [], []]);
  });

  it('un petit lien qui se déplie sans fin est refusé', async () => {
    expect(await openVisit(await forged({ home: 'x'.repeat(5e6) }), keep)).toBeNull();
  });

  it('reste court avec vingt animaux', async () => {
    const p = farm();
    for (let i = 0; i < 20; i++) p.animals.push(createAnimal({ species: 'horse' }));
    expect((await visitHash(p)).length).toBeLessThan(8000);
  });
});
