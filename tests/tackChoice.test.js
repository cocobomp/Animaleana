import { describe, it, expect } from 'vitest';
import { createAnimal } from '../src/sim/animal.js';
import { buyGear, equip, equipHelmet } from '../src/sim/gear.js';
import { createProfile } from '../src/sim/profile.js';
import { freeFor, tackAction } from '../src/sim/tackChoice.js';

const horse = (breed = 'selle_francais') => createAnimal({ species: 'horse', breed, ageDays: 2000 });

/** Une partie en gestion avec un cheval et des pièces. */
function farm(money = 500) {
  const p = createProfile('A', 'manage');
  p.money = money;
  const a = horse();
  p.animals.push(a);
  return { p, a };
}

describe('le bouton de la fiche d\'un objet de sellerie', () => {
  it('acheter, mettre, puis « sur lui » : trois états qui se suivent', () => {
    const { p, a } = farm();
    const act = (color = 'tan') => tackAction(p, 'saddleWestern', { a, color, size: 'horse' }).kind;
    expect(act()).toBe('buy');
    buyGear(p, 'saddleWestern');
    expect(act()).toBe('wear');
    equip(p, a, 'saddleWestern', 'tan', { exact: true });
    expect(act()).toBe('worn');
    expect(act('black')).toBe('wear'); // une autre couleur : on la remet, sans racheter
  });

  it('il manque des pièces : combien', () => {
    const { p, a } = farm(100);
    expect(tackAction(p, 'saddleWestern', { a, color: 'tan', size: 'horse' })).toEqual({ kind: 'short', price: 280, missing: 180 });
  });

  it('un deuxième cheval : il faut une deuxième selle', () => {
    const { p, a } = farm(1000);
    const b = horse();
    p.animals.push(b);
    buyGear(p, 'saddleJump');
    equip(p, a, 'saddleJump', 'brown', { exact: true });
    expect(freeFor(p, 'saddleJump', b)).toBe(false);
    expect(tackAction(p, 'saddleJump', { a: b, color: 'brown', size: 'horse' }).kind).toBe('buy');
  });

  it('rangé dans une autre taille : à la maison, la sellière l\'échange', () => {
    const { p } = farm(1000);
    const pony = horse('shetland');
    p.animals.push(pony);
    expect(freeFor(p, 'halter', pony)).toBe(true); // (le licol offert, taille cheval)
  });

  it('un outil de travail à pied : on l\'achète une fois, il est à toi (aucun animal ne le porte)', () => {
    const { p } = farm();
    const act = (color) => tackAction(p, 'workStick', { color }).kind;
    expect(act('orange')).toBe('buy');
    expect(buyGear(p, 'workStick').ok).toBe(true);
    expect(act('orange')).toBe('mine');
    expect(act('pink')).toBe('mine'); // (une autre couleur : il est toujours à toi)
  });

  it('la bombe : à toi, sur ta tête ; un objet qui se gagne ne se vend pas', () => {
    const { p, a } = farm();
    expect(tackAction(p, 'helmet', { color: 'navy' }).kind).toBe('wear');
    equipHelmet(p, 'helmet', 'navy');
    expect(tackAction(p, 'helmet', { color: 'navy' }).kind).toBe('worn');
    expect(tackAction(p, 'helmetSparkle', { color: 'pink' }).kind).toBe('buy');
    expect(tackAction(p, 'padPumpkin', { a, color: 'orange', size: 'horse' }).kind).toBe('reward');
  });
});
