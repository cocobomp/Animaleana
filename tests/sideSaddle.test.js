// Monter en amazone : la selle d'amazone à la sellerie, et la pose (les deux jambes du même côté).
import { describe, it, expect } from 'vitest';
import { GEAR, TACK_CATEGORIES, fitReason } from '../src/sim/gear.js';
import { seatStyle, sideSaddleFeet, reachable, HIP, SIDE_SADDLE_ITEM } from '../src/sim/sideSaddle.js';
import { t, setLang } from '../src/i18n.js';

globalThis.document = globalThis.document ?? { documentElement: {} };

const horse = (saddle) => ({ species: 'horse', breed: 'selle_francais', gear: saddle ? { saddle: { item: saddle } } : {} });

describe('monter en amazone', () => {
  it('la selle d\'amazone se vend à la sellerie, au rayon des selles', () => {
    expect(GEAR[SIDE_SADDLE_ITEM]).toMatchObject({ type: 'saddle', slot: 'saddle' });
    expect(TACK_CATEGORIES.find((c) => c.id === 'saddle').items).toContain(SIDE_SADDLE_ITEM);
    setLang('fr');
    expect(t(`gear_${SIDE_SADDLE_ITEM}`)).toBe('Selle d\'amazone');
    expect(t('tk_disc_sidesaddle')).not.toBe('tk_disc_sidesaddle');
  });

  it('existe en taille poney et cheval', () => {
    expect(fitReason(SIDE_SADDLE_ITEM, { species: 'horse', breed: 'welsh' })).toBeNull();
    expect(fitReason(SIDE_SADDLE_ITEM, { species: 'horse', breed: 'selle_francais' })).toBeNull();
  });

  it('on monte en amazone sur la selle d\'amazone, à califourchon sur les autres ou à cru', () => {
    expect(seatStyle(horse(SIDE_SADDLE_ITEM))).toBe('side');
    expect(seatStyle(horse(SIDE_SADDLE_ITEM), true)).toBe('astride');
    expect(seatStyle(horse('saddle'))).toBe('astride');
    expect(seatStyle(horse(null))).toBe('astride');
  });

  it('les deux pieds sont du côté gauche (+x), à portée des jambes, la droite plus haute et plus en avant', () => {
    for (const R of [0.2, 0.3, 0.4]) {
      const f = sideSaddleFeet(R);
      expect(f.left.x).toBeGreaterThan(R);
      expect(f.right.x).toBeGreaterThan(0);
      expect(f.right.y).toBeGreaterThan(f.left.y);
      expect(f.right.z).toBeGreaterThan(f.left.z);
      expect(reachable(f.left, HIP.x), `gauche R=${R}`).toBe(true);
      expect(reachable(f.right, -HIP.x), `droite R=${R}`).toBe(true);
    }
  });
});
