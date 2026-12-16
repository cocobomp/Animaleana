// Le cheval dessiné du vétérinaire (src/ui/vetHorse.js) à sa race et à son âge : gabarit (poney trapu, poulain aux
// longues jambes et à la grosse tête), crinière longue, fanons, profil camus, pommelures en taches claires pleines.
// (Les zones de l'examen sont maintenant sur le vrai cheval en 3D : tests/vetScene.test.js.)
import { describe, it, expect, beforeAll } from 'vitest';
import { createAnimal } from '../src/sim/animal.js';
import { mulberry32 as makeRng } from '../src/sim/rng.js';
import { animalShape, horseGeom } from '../src/ui/minigames/draw.js';
import { fakeDocument } from './fixtures/careCtx.js';

let vet;
beforeAll(async () => {
  fakeDocument();
  vet = await import('../src/ui/vetHorse.js');
});

const horse = (breed, ci = 0, foal = false) => createAnimal({ species: 'horse', breed, colorIndex: ci, ageDays: foal ? 7 : 72, rng: makeRng(5) });

/** Faux contexte 2D qui note les appels (nom, arguments). */
function recCtx() {
  const calls = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k in target) return target[k];
      return (...args) => calls.push([String(k), args]);
    },
    set(target, k, v) {
      target[k] = v;
      return true;
    },
  });
  return { ctx, calls };
}

describe('le cheval du vétérinaire à sa race et à son âge', () => {
  it('poney trapu, poulain haut sur jambes à grosse tête, trait épais : des gabarits différents', () => {
    const sf = vet.vetBuild(horse('selle_francais'));
    const shet = vet.vetBuild(horse('shetland'));
    const fala = vet.vetBuild(horse('falabella'));
    const foal = vet.vetBuild(horse('selle_francais', 0, true));
    const perch = vet.vetBuild(horse('percheron'));
    const arabe = vet.vetBuild(horse('arabe'));
    // (les membres et la tête, dans la géométrie d'animalShape : un Shetland court sur pattes, un poulain haut sur
    // jambes à grosse tête, un trait plus près du sol, la tête fine d'un arabe)
    const G = (b, f = false) => horseGeom(horse(b, 0, f));
    expect(G('shetland').leg).toBeLessThan(0.75);
    expect(G('falabella').leg).toBeLessThan(1);
    expect(G('percheron').leg).toBeLessThan(0.9);
    expect(G('selle_francais').leg).toBe(1);
    expect(G('selle_francais', true).leg).toBeGreaterThan(1.25);
    expect(G('selle_francais', true).head).toBeGreaterThanOrEqual(1.3);
    expect(G('shetland').head).toBeGreaterThan(1.05);
    expect(G('arabe').head).toBeLessThan(0.95);
    // sur le dessin : le sol plus près du dos d'un poney, plus loin d'un poulain
    const ground = (a) => {
      const sh = animalShape(a, { x: 0, y: 300, s: 1, f: 1 });
      return sh.groundY - sh.by;
    };
    expect(ground(horse('shetland'))).toBeLessThan(ground(horse('selle_francais')) - 20);
    expect(ground(horse('selle_francais', 0, true))).toBeGreaterThan(ground(horse('selle_francais')) + 20);
    // (ventre : un tronc profond d'un poney ou d'un trait, mince d'un poulain)
    expect(shet.belly).toBeGreaterThan(sf.belly + 3);
    expect(fala.belly).toBeGreaterThan(sf.belly);
    expect(perch.belly).toBeGreaterThan(sf.belly + 4);
    // (poulain : le ventre haut, le tronc court, la grosse tête, la crinière en brosse, la queue courte)
    expect(foal.belly).toBeLessThan(sf.belly - 3);
    expect(foal.len).toBeLessThan(sf.len);
    expect(foal.headK).toBeGreaterThan(sf.headK + 0.1);
    expect(foal.mane).toBe('foal');
    expect(foal.tail).toBeLessThan(0.6);
    expect(foal.profile).toBe('foal');
    // (trait : canons forts, croupe ronde, encolure épaisse ; arabe : profil camus, queue portée haut)
    expect(perch.bone).toBeGreaterThan(sf.bone);
    expect(perch.croup).toBeGreaterThan(sf.croup);
    expect(perch.neckW).toBeGreaterThan(sf.neckW);
    expect(arabe.profile).toBe('dish');
    expect(arabe.tailSet).toBe(1);
  });

  it('le Frison : longue crinière ondulée, grands fanons (breed.feathers, plus seulement fluff ≥ 1,1)', () => {
    const fr = vet.vetBuild(horse('frison'));
    expect(fr.mane).toBe('long');
    expect(fr.maneLen).toBeGreaterThan(2);
    expect(fr.feathers).toBeGreaterThanOrEqual(1);
    expect(vet.vetBuild(horse('selle_francais')).feathers).toBe(0);
  });

  it('gris pommelé : des taches claires pleines (plus d\'anneaux) ; gris clair : pas de pommelures', () => {
    const perch = horse('percheron', 0);
    expect(perch.look.colorName.fr).toMatch(/pommel/i);
    const p = vet.paletteOf(perch);
    expect(p.dapples.length).toBeGreaterThan(30);
    expect(p.dapple).toBeTruthy();
    // dessinées en remplissages (fill) d'ellipses, jamais en traits d'arcs
    const { ctx, calls } = recCtx();
    vet.drawHorseVet(ctx, perch, { x: 200, y: 300, s: 1.2, f: 1, time: 1 });
    const arcs = calls.filter(([k, a]) => k === 'arc' && a[2] >= 3 && a[2] <= 7).length;
    expect(arcs).toBeLessThan(5);
    expect(vet.paletteOf(horse('arabe', 0)).dapples.length).toBe(0);
  });
});
