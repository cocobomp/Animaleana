// 🦮 « Me suivre » marche avec toutes les espèces : la règle du cheval en main (src/game/Leading.js) ne refusait qu'un cheval
// de trop, puis elle a refusé les chiens et les chats, avec un texte de code à l'écran.
import { beforeAll, describe, expect, it } from 'vitest';

let Leading;
let t;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {}, createElement: () => ({ style: {}, classList: { add() {} }, addEventListener() {}, append() {} }) };
  ({ Leading } = await import('../src/game/Leading.js'));
  ({ t } = await import('../src/i18n.js'));
}, 60000);

const HALTER = { halter: { item: 'halter', color: 'red' } };
const withLed = (count, mount = null) => ({
  game: { player: { mount } },
  led: () => Array.from({ length: count }),
});
const refusal = (scene, animal) => Leading.prototype.refusal.call(scene, animal);

describe('🦮 « Me suivre »', () => {
  it('un chien, un chat, un lapin ou une chèvre suit toujours, même avec un cheval déjà en main ou à cheval', () => {
    for (const species of ['dog', 'cat', 'rabbit', 'goat', 'cow', 'pig', 'sheep']) {
      const pet = { species, name: 'Perle', sex: 'f', gear: {} };
      for (const scene of [withLed(0), withLed(1), withLed(2, {})]) expect(refusal(scene, pet), species).toBeNull();
    }
  });

  it('un deuxième cheval à pied est refusé, avec une vraie phrase', () => {
    const horse = { species: 'horse', name: 'Tempête', sex: 'f', gear: HALTER };
    expect(refusal(withLed(0), horse)).toBeNull();
    expect(refusal(withLed(1), horse)).toBe(t('r_tooMany', { name: 'Tempête', g: 'f' }));
    expect(refusal(withLed(2, {}), horse)).toBe(t('r_tooManyMounted', { name: 'Tempête', g: 'f' }));
    for (const scene of [withLed(1), withLed(2, {})]) expect(refusal(scene, horse)).not.toMatch(/^r_/);
  });
});
