// Les paniers : à petit prix, chacun le sien, à sa taille, et jamais deux paniers l'un sur l'autre.
import { describe, expect, it } from 'vitest';
import { createAnimal, lifeStage } from '../src/sim/animal.js';
import {
  BED_COLORS, BED_MODELS, bedAction, bedOf, bedSize, buyPetBed, lyingSize, ownsBed, usePetBed,
} from '../src/sim/petBeds.js';
import { BED_RIM, bedGroups, bedRoom, lookingSpot, nestPlaces, nestSize } from '../src/sim/petBedRoom.js';
import { SPECIES } from '../src/sim/species.js';

let n = 0;
function pet(species, breed, { days = 2000, sex = 'm', parents = null } = {}) {
  n += 1;
  return { ...createAnimal({ species, breed, ageDays: days, rng: () => 0.5 }), id: `p${n}`, sex, parents };
}
const purse = (money) => ({ money, mode: 'normal' });
const outer = (b) => (Math.abs(Math.sin(b.turn)) > 0.5
  ? { hx: b.d / 2 + BED_RIM, hz: b.w / 2 + BED_RIM } : { hx: b.w / 2 + BED_RIM, hz: b.d / 2 + BED_RIM });
const apart = (a, b) => {
  const [p, q] = [outer(a), outer(b)];
  return Math.abs(a.lx - b.lx) >= p.hx + q.hx - 1e-6 || Math.abs(a.lz - b.lz) >= p.hz + q.hz - 1e-6;
};

describe('choisir et acheter', () => {
  it('sans rien acheter, chacun a son panier d\'osier, toujours de la même couleur', () => {
    const a = pet('dog', 'labrador');
    expect(bedOf(a).model).toBe('wicker');
    expect(BED_COLORS[bedOf(a).color]).toBeDefined();
    expect(bedOf({ ...a })).toEqual(bedOf(a));
    expect(bedOf({ ...a, bed: { model: 'vieux', color: 'inconnu' } })).toEqual(bedOf(a));
  });

  it('un achat se paie une fois, puis couleur et retour sont gratuits', () => {
    const p = purse(60);
    const a = pet('cat', 'europeen');
    expect(bedAction(p, a, { model: 'donut', color: 'rose' })).toMatchObject({ kind: 'buy', price: BED_MODELS.donut.price });
    expect(buyPetBed(p, a, { model: 'donut', color: 'rose' }).ok).toBe(true);
    expect(p.money).toBe(60 - BED_MODELS.donut.price);
    expect(bedOf(a)).toEqual({ model: 'donut', color: 'rose' });
    expect(bedAction(p, a, { model: 'donut', color: 'rose' }).kind).toBe('using');
    expect(buyPetBed(p, a, { model: 'donut', color: 'sky' }).ok).toBe(true);
    expect(usePetBed(a, { model: 'wicker', color: 'linen' }).ok).toBe(true);
    expect(ownsBed(a, 'donut')).toBe(true);
    expect(p.money).toBe(60 - BED_MODELS.donut.price);
  });

  it('sans assez de pièces, rien ne change', () => {
    const p = purse(12);
    const a = pet('dog', 'beagle');
    expect(bedAction(p, a, { model: 'sofa', color: 'rose' })).toMatchObject({ kind: 'short', missing: BED_MODELS.sofa.price - 12 });
    expect(buyPetBed(p, a, { model: 'sofa', color: 'rose' })).toEqual({ ok: false, reason: 'money' });
    expect(a.bed).toBeUndefined();
    expect(p.money).toBe(12);
    expect(buyPetBed(p, a, { model: 'trône', color: 'rose' }).reason).toBe('unknown');
    expect(usePetBed(a, { model: 'sofa', color: 'rose' }).reason).toBe('notOwned');
    expect(buyPetBed(purse(99), pet('horse', 'pfs'), { model: 'sofa', color: 'rose' }).reason).toBe('species');
  });
});

describe('à sa taille', () => {
  it('le panier contient l\'animal couché, pour chaque race et à tout âge', () => {
    for (const species of ['dog', 'cat']) {
      for (const { id } of SPECIES[species].breeds) {
        for (const days of [3, 2000]) {
          const a = pet(species, id, { days });
          expect(bedSize(a).w, `${id} ${days}`).toBeGreaterThan(lyingSize(a).l);
          expect(bedSize(a).d, `${id} ${days}`).toBeGreaterThan(lyingSize(a).w);
        }
      }
    }
  });

  it('un croisé de teckel a un panier plus long que sa taille ne le dit', () => {
    const plain = pet('dog', 'beagle');
    const mixed = { ...plain, breed: 'mix', look: { ...plain.look, mix: ['teckel', 'beagle'] } };
    expect(bedSize(mixed).w).toBeGreaterThan(bedSize(plain).w * 1.1);
  });

  it('petit pour un chihuahua, grand pour un saint-bernard', () => {
    expect(bedSize(pet('dog', 'chihuahua')).w).toBeLessThan(0.45);
    expect(bedSize(pet('dog', 'saint_bernard')).w).toBeGreaterThan(1.2);
  });
});

describe('la maison des animaux', () => {
  const family = () => {
    const mum = pet('dog', 'golden', { sex: 'f' });
    const pups = [1, 2, 3].map(() => pet('dog', 'golden', { days: 3, parents: [mum.id, 'papa'] }));
    return [mum, ...pups];
  };

  it('la mère et ses petits partagent un grand panier, les autres ont chacun le leur', () => {
    const [mum, ...pups] = family();
    expect(pups.every((a) => lifeStage(a) === 'baby')).toBe(true);
    const cat = pet('cat', 'europeen');
    const orphan = pet('dog', 'beagle', { days: 3, parents: ['ailleurs', 'papa'] });
    const groups = bedGroups([cat, pups[0], mum, orphan, pups[1], pups[2]]);
    expect(groups.map((g) => g.length).sort()).toEqual([1, 1, 4]);
    const nest = groups.find((g) => g.length === 4);
    expect(nest[0]).toBe(mum);
    expect(nestSize(nest).d).toBeGreaterThan(bedSize(mum).d);
    const { w, d } = nestSize(nest);
    for (const p of nestPlaces(nest, { w, d })) {
      expect(Math.abs(p.x)).toBeLessThan(w / 2);
      expect(Math.abs(p.z)).toBeLessThan(d / 2);
    }
  });

  it('seul dans son panier : un chien en travers, un chat la frimousse vers nous, sous la tente la tête à l\'entrée', () => {
    const turnOf = (a, model, seed) => nestPlaces([a], { w: 1, d: 1, model }, seed)[0].turn;
    const [dog, cat] = [pet('dog', 'beagle'), pet('cat', 'europeen')];
    for (const seed of [0, 1]) {
      expect(Math.abs(turnOf(dog, 'cushion', seed))).toBeGreaterThan(1);
      expect(Math.abs(turnOf(cat, 'cushion', seed))).toBeLessThan(0.8);
      expect(Math.abs(turnOf(cat, 'tent', seed))).toBeLessThan(0.3);
    }
    expect(turnOf(dog, 'cushion', 0)).toBe(-turnOf(dog, 'cushion', 1)); // (pas tous du même côté)
  });

  it('un petit à qui l\'on a offert un panier dort dans le sien, plus dans celui de sa mère', () => {
    const [mum, gifted, ...others] = family();
    usePetBed(gifted, { model: 'wicker', color: 'rose' });
    const groups = bedGroups([mum, gifted, ...others]);
    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.includes(gifted))).toEqual([gifted]);
    expect(bedRoom([mum, gifted, ...others]).find((n) => n.group[0] === gifted).w).toBeCloseTo(bedSize(gifted).w);
  });

  it('sept chiens et chats, dont des petits : un panier chacun, aucun ne se touche, tous dans la pièce', () => {
    const list = [...family(), pet('dog', 'saint_bernard'), pet('dog', 'chihuahua'), pet('dog', 'teckel'), pet('cat', 'maine_coon'), pet('cat', 'europeen'), pet('cat', 'siamois', { days: 3 })];
    const room = bedRoom(list);
    expect(room).toHaveLength(7);
    expect(room.flatMap((b) => b.group.map((a) => a.id)).sort()).toEqual(list.map((a) => a.id).sort());
    room.forEach((b, i) => {
      const o = outer(b);
      expect(Math.abs(b.lx) + o.hx).toBeLessThan(3.88);
      expect(Math.abs(b.lz) + o.hz).toBeLessThan(2.4);
      for (const other of room.slice(i + 1)) expect(apart(b, other)).toBe(true);
    });
  });

  it('en entrant, on se tient entre deux paniers : personne n\'est caché derrière la joueuse', () => {
    const lists = [[pet('cat', 'europeen')], [pet('dog', 'golden'), pet('dog', 'chihuahua')], [...family(), pet('dog', 'border_collie'), pet('cat', 'europeen'), pet('dog', 'chihuahua')]];
    for (const list of lists) {
      const room = bedRoom(list);
      const x = lookingSpot(room);
      expect(Math.abs(x)).toBeLessThan(1.2);
      for (const b of room.filter((n) => n.turn === 0)) expect(Math.abs(b.lx - x), b.key).toBeGreaterThan(b.w / 2);
    }
    expect(lookingSpot([])).toBe(0);
  });

  it('même avec vingt-quatre animaux, chacun dort quelque part et rien ne se touche', () => {
    const breeds = ['labrador', 'beagle', 'husky', 'terre_neuve', 'corgi', 'chihuahua', 'golden', 'dalmatien'];
    const dogs = Array.from({ length: 12 }, (_, i) => pet('dog', breeds[i % breeds.length]));
    const cats = Array.from({ length: 12 }, (_, i) => pet('cat', ['europeen', 'ragdoll'][i % 2]));
    const room = bedRoom([...dogs, ...cats]);
    expect(new Set(room.flatMap((b) => b.group.map((a) => a.id))).size).toBe(24);
    room.forEach((b, i) => {
      for (const other of room.slice(i + 1)) expect(apart(b, other), `${b.key} et ${other.key}`).toBe(true);
    });
  });

  it('l\'entrée reste libre', () => {
    const list = Array.from({ length: 14 }, (_, i) => pet('dog', i % 2 ? 'labrador' : 'beagle'));
    for (const b of bedRoom(list)) {
      const o = outer(b);
      const inDoorway = Math.abs(b.lx) - o.hx < 0.6 && b.lz + o.hz > 1.2;
      expect(inDoorway, b.key).toBe(false);
    }
  });
});
