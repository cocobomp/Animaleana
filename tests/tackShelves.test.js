import { describe, it, expect } from 'vitest';
import { GEAR } from '../src/sim/gear.js';
import { TACK_SHELVES, featured, openTab, shelfOf, shelfSections } from '../src/sim/tackShelves.js';

const itemsOf = (id) => shelfSections(id).flatMap((s) => s.items);

describe('les rayons de la boutique de la sellerie', () => {
  it('sept grands rayons, le western en premier', () => {
    expect(TACK_SHELVES.map((s) => s.id)).toEqual(['western', 'classic', 'halters', 'groundwork', 'protect', 'rider', 'pets']);
  });

  it('tout le catalogue est dans un rayon, et jamais deux fois dans le même', () => {
    for (const id of Object.keys(GEAR)) expect(shelfOf(id), id).toBeTruthy();
    for (const s of TACK_SHELVES) {
      const items = itemsOf(s.id);
      expect(items.length, s.id).toBeGreaterThan(0);
      expect(new Set(items).size, s.id).toBe(items.length);
    }
  });

  it('le travail à pied montre tout ce qui a la discipline « groundwork », le western tout ce qui est western', () => {
    const by = (d) => Object.keys(GEAR).filter((id) => GEAR[id].discipline === d).sort();
    expect([...itemsOf('groundwork')].sort()).toEqual(by('groundwork'));
    expect([...itemsOf('western')].sort()).toEqual(by('western'));
    expect(itemsOf('classic').some((id) => GEAR[id].discipline === 'western')).toBe(false);
  });

  it('les anciens raccourcis (onglets) mènent au bon rayon, et au bon groupe', () => {
    expect(openTab('vaulting')).toEqual({ page: 'shelf', shelf: 'classic', section: 'vaulting' });
    expect(openTab('halter')).toEqual({ page: 'shelf', shelf: 'halters', section: null });
    expect(openTab('pets')).toEqual({ page: 'shelf', shelf: 'pets', section: null });
    expect(openTab('western').shelf).toBe('western');
    for (const page of ['tools', 'mine']) expect(openTab(page).page).toBe(page);
    expect(openTab('nimportequoi').page).toBe('home');
    // (le groupe visé existe bien dans son rayon)
    for (const tab of ['saddle', 'bridle', 'pad', 'vaulting', 'legs', 'blanket']) {
      const o = openTab(tab);
      expect(shelfSections(o.shelf).map((s) => s.id), tab).toContain(o.section);
    }
  });

  it('en vedette : le premier objet qui se vend et qu\'on n\'a pas encore', () => {
    expect(featured('western', () => false)).toBe('saddleWestern');
    expect(featured('classic', (id) => id === 'saddle')).toBe('saddleDressage');
    expect(featured('pets', () => true)).toBe('collar'); // (tout est déjà à toi : le premier)
  });
});
