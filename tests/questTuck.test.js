// 📱 Sur téléphone, le suivi de quête se range tout seul après quelques secondes, et revient quand il a du nouveau.
import { describe, expect, it } from 'vitest';

import { questTuck } from '../src/ui/questTuck.js';

const QUEST = { key: 'ride|0/1', isPhone: true, isHeld: false };
/** Le suivi vu pendant s secondes (le jeu le redessine quatre fois par seconde). */
function watch(tuck, from, s, what = QUEST) {
  for (let now = from; now <= from + s; now += 0.25) tuck.update(now, what);
  return from + s;
}

describe('le suivi de quête qui se range tout seul', () => {
  it('ouvert le temps de le lire, rangé ensuite', () => {
    const tuck = questTuck();
    const now = watch(tuck, 0, 8);
    expect(tuck.isTucked).toBe(false);
    watch(tuck, now, 6);
    expect(tuck.isTucked).toBe(true);
  });

  it('il se rouvre quand la quête avance, et quand on touche la pastille', () => {
    const tuck = questTuck();
    const now = watch(tuck, 0, 15);
    tuck.update(now + 0.25, { ...QUEST, key: 'ride|1/1' });
    expect(tuck.isTucked).toBe(false);
    watch(tuck, now + 0.5, 15, { ...QUEST, key: 'ride|1/1' });
    expect(tuck.isTucked).toBe(true);
    tuck.open();
    expect(tuck.isTucked).toBe(false);
  });

  it('jamais sur ordinateur, ni pendant qu\'on suit la quête', () => {
    const [desk, held] = [questTuck(), questTuck()];
    watch(desk, 0, 60, { ...QUEST, isPhone: false });
    watch(held, 0, 60, { ...QUEST, isHeld: true });
    expect([desk.isTucked, held.isTucked]).toEqual([false, false]);
  });

  it('le temps passé dans une fenêtre (suivi caché) ne compte pas', () => {
    const tuck = questTuck();
    const now = watch(tuck, 0, 2);
    tuck.update(now + 120, QUEST);
    expect(tuck.isTucked).toBe(false);
  });
});
