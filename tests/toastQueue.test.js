// 💬 La file des messages courts : le plus important d'abord, un message périmé ne revient pas (src/ui/toastQueue.js).
import { describe, it, expect } from 'vitest';
import { watchTaps } from '../src/ui/lastTap.js';
import { queueToast, takeToast, dropToasts, isReply, replyOver } from '../src/ui/toastQueue.js';

const texts = (list) => list.map((x) => x[0]);
const fill = (...items) => {
  const list = [];
  for (const [msg, rank, since = 0] of items) queueToast(list, [msg, 4000, rank ? { rank } : null], since);
  return list;
};

describe('la file des messages courts', () => {
  it('même importance : dans l\'ordre d\'arrivée', () => {
    const list = fill(['a'], ['b'], ['c']);
    expect([takeToast(list, 0)[0], takeToast(list, 0)[0], takeToast(list, 0)[0], takeToast(list, 0)]).toEqual(['a', 'b', 'c', null]);
  });

  it('le plus important d\'abord : une alerte, puis une nouvelle, puis un conseil', () => {
    const list = fill(['conseil', 'tip'], ['nouvelle'], ['malade', 'alert']);
    expect([0, 1, 2].map(() => takeToast(list, 100)[0])).toEqual(['malade', 'nouvelle', 'conseil']);
  });

  it('un message périmé ne revient pas : « Un tronc devant ! » dix secondes après, non', () => {
    const list = fill(['tronc', 'tip'], ['un souvenir'], ['malade', 'alert']);
    expect(takeToast(list, 10000)[0]).toBe('malade');
    expect(texts(list)).toEqual(['un souvenir']);
    expect(takeToast(list, 31000)).toBeNull();
    expect(list).toEqual([]);
  });

  it('quatre en attente au plus : le conseil part avant les nouvelles, puis la plus ancienne', () => {
    const list = fill(['a'], ['conseil', 'tip'], ['b'], ['c'], ['d']);
    expect(texts(list)).toEqual(['a', 'b', 'c', 'd']);
    queueToast(list, ['e', 4000], 0);
    expect(texts(list)).toEqual(['b', 'c', 'd', 'e']);
  });

  it('jamais deux fois le même ; cinq secondes au plus à l\'écran pour un message qui a attendu', () => {
    const list = fill(['a'], ['b']);
    queueToast(list, ['a', 9000], 50);
    expect(texts(list)).toEqual(['b', 'a']);
    expect(list[1][1]).toBe(5000);
  });

  it('descendue de cheval : les conseils de la selle s\'en vont', () => {
    const list = [];
    queueToast(list, ['tronc', 7000, { rank: 'tip', isRiding: true }], 0);
    queueToast(list, ['un souvenir', 4000], 0);
    dropToasts(list, ([, , opts]) => !!opts?.isRiding);
    expect(texts(list)).toEqual(['un souvenir']);
  });
});

describe('la réponse à un toucher passe devant', () => {
  const tap = { from: 1000, at: 1100 };

  it('dite juste après, oui ; plus tard, c\'est une nouvelle comme une autre', () => {
    expect(isReply(tap, 1150)).toBe(true);
    expect(isReply(tap, 1900)).toBe(false);
    expect(isReply(undefined, 1150)).toBe(false);
  });

  it('elle prend la place d\'un message d\'avant le toucher ; à peine affiché, il reviendra', () => {
    expect(replyOver(-3000, tap, 1150)).toBe('yes');
    expect(replyOver(900, tap, 1150)).toBe('later');
  });

  it('deux messages du même toucher : le deuxième attend son tour', () => {
    expect(replyOver(1120, tap, 1150)).toBe('no');
  });

  it('un doigt, une touche d\'action comptent ; pousser le joystick ou marcher au clavier, non', () => {
    const heard = {};
    const last = watchTaps({ addEventListener: (name, fn) => { heard[name] = fn; } });
    const joystick = { target: { closest: (s) => (s === '#joystick' ? {} : null) } };
    heard.pointerdown(joystick);
    heard.pointerup(joystick);
    heard.keydown({ code: 'KeyW' });
    heard.keydown({ code: 'KeyE', repeat: true });
    expect(isReply(last, Date.now())).toBe(false);
    heard.keydown({ code: 'KeyE' });
    expect(isReply(last, Date.now())).toBe(true);
  });
});
