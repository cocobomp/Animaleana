import { describe, expect, it } from 'vitest';

import { GEAR, equipHelmet } from '../src/sim/gear.js';
import { headgearNow, isHat, safeHelmet } from '../src/sim/safeHelmet.js';

const profile = (items, helmet) => ({ items: { helmet: 1, ...items }, animals: [], rider: { helmet } });

describe('le chapeau de cow-boy et le casque', () => {
  it('garde le chapeau à pied et en balade, met un casque pour travailler', () => {
    const p = profile({ hatFelt: 1 }, { item: 'hatFelt', color: 'sand' });
    expect(headgearNow(p, { mounted: false }).item).toBe('hatFelt');
    expect(headgearNow(p, { mounted: true, working: false }).item).toBe('hatFelt');
    const safe = headgearNow(p, { mounted: true, working: true });
    expect(isHat(safe)).toBe(false);
    expect(GEAR[safe.item].colors).toContain(safe.color);
  });

  it('prend le casque western quand on l\'a, dans la couleur du chapeau si elle existe', () => {
    const p = profile({ hatFelt: 1, helmetWestern: 1 }, { item: 'hatFelt', color: 'black' });
    expect(safeHelmet(p)).toEqual({ item: 'helmetWestern', color: 'black' });
  });

  it('ne change rien à une bombe : sur la tête à cheval seulement', () => {
    const p = profile({}, { item: 'helmet', color: 'black' });
    expect(headgearNow(p, { mounted: false })).toBe(null);
    expect(headgearNow(p, { mounted: true, working: true })).toEqual({ item: 'helmet', color: 'black' });
  });

  it('se choisit comme une bombe', () => {
    const p = profile({ hatStraw: 1 }, { item: 'helmet', color: 'black' });
    expect(equipHelmet(p, 'hatStraw', 'straw').ok).toBe(true);
    expect(headgearNow(p, { mounted: false })).toEqual({ item: 'hatStraw', color: 'straw' });
  });
});
