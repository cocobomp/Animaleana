// 👋 Le lien de visite (src/sim/visitLink.js) : la ferme y tient, rien de personnel n'y est, un lien abîmé ne fait rien.
import { describe, expect, it } from 'vitest';

import { createAnimal } from '../src/sim/animal.js';
import { build } from '../src/sim/construction.js';
import { startFarm } from '../src/sim/farmKinds.js';
import { createProfile } from '../src/sim/profile.js';
import { farmCard, openVisit, VISIT_HASH, visitHash } from '../src/sim/visitLink.js';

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
