// « Mon vrai animal » : la réponse du relais → un animal du jeu (src/sim/photoPet.js), l'envoi (src/cloud/photoPet.js) et
// le cadre de la photo (src/ui/photoFrame.js).
import { describe, expect, it, vi } from 'vitest';

import { askPhotoPet, photoPetAvailable } from '../src/cloud/photoPet.js';
import { t } from '../src/i18n.js';
import { createAnimal } from '../src/sim/animal.js';
import { resolveLook } from '../src/sim/baseLook.js';
import { buildingActions } from '../src/sim/buildings.js';
import { colourGap, toFurColour } from '../src/sim/coatColors.js';
import { isCross } from '../src/sim/crossBreed.js';
import { MAX_MARKS } from '../src/sim/ownMarks.js';
import { photoLook, readFinding, tintLook } from '../src/sim/photoPet.js';
import { mulberry32 } from '../src/sim/rng.js';
import { salePrice } from '../src/sim/sale.js';
import { SPECIES } from '../src/sim/species.js';
import { lookThumbSpec, animalThumbSpec } from '../src/ui/animalPic.js';
import { crossStrip } from '../src/ui/crossPicker.js';
import { coatName } from '../src/ui/names.js';
import { placePhoto, visiblePart } from '../src/ui/photoFrame.js';
import { photoPetCard } from '../src/ui/photoPet.js';
import { installFakeDom } from './helpers/fakeDom.js';

const found = (over = {}) => ({ species: 'dog', breed: 'cocker', colour: 0, breed2: null, fur: [0xe3c18d, 0xc4a474], young: false, ...over });
const CREAM = 0xe3c18d;

describe('la réponse du relais', () => {
  it('une race, une robe, deux teintes', () => {
    expect(readFinding(found())).toEqual({ species: 'dog', mix: ['cocker'], isBreedKnown: true, colorIndex: 0, fur: [0xe3c18d, 0xc4a474], stage: 'adult', marks: [], eyes: null });
    expect(readFinding(found({ breed2: 'beagle', young: true }))).toMatchObject({ mix: ['cocker', 'beagle'], stage: 'baby' });
  });

  it('rien d\'inventé n\'entre dans le jeu', () => {
    for (const bad of [null, undefined, {}, found({ species: 'dragon' }), found({ species: 'constructor' })]) expect(readFinding(bad)).toBeNull();
    expect(readFinding(found({ breed: 'licorne', breed2: 'beagle' }))).toMatchObject({ mix: [SPECIES.dog.breeds[0].id], isBreedKnown: false });
    expect(readFinding(found({ colour: 99 })).colorIndex).toBe(0);
    expect(readFinding(found({ breed2: 'cocker' })).mix).toEqual(['cocker']);
    for (const fur of [null, [1], [0xe3c18d, -1], [0xe3c18d, 0x1000000], ['#fff', '#000']]) expect(readFinding(found({ fur })).fur).toBeNull();
  });

  it('ses taches : celles que le jeu sait peindre, les autres sont jetées', () => {
    const ear = { zone: 'ear', side: 'left', color: 0x1b1817, size: 'l' };
    const marks = [ear, { zone: 'blaze', side: 'both', color: 0xffffff, size: 'm' }, { ...ear, zone: 'licorne' }, { ...ear, color: '#000' }, null];
    expect(readFinding(found({ marks })).marks).toEqual([ear, { zone: 'blaze', side: 'both', color: 0xf4f4f4, size: 'm' }]);
    for (const none of [undefined, null, 'une tache noire', {}]) expect(readFinding(found({ marks: none })).marks).toEqual([]);
    for (const zone of [['ear'], { toString: 'ear' }, 3, null]) expect(readFinding(found({ marks: [{ ...ear, zone }] })).marks, JSON.stringify(zone)).toEqual([]);
    expect(readFinding(found({ marks: Array.from({ length: 200 }, () => ear) })).marks).toHaveLength(MAX_MARKS);
  });

  it('ses yeux : deux couleurs connues, ou rien', () => {
    expect(readFinding(found({ eyes: { left: 'blue', right: 'brown', third: 'red' } })).eyes).toEqual({ left: 'blue', right: 'brown' });
    for (const none of [undefined, null, 'blue', {}, { left: 'blue' }, { left: 'blue', right: 'rose' }, { left: 'toString', right: 'blue' }]) {
      expect(readFinding(found({ eyes: none })).eyes, JSON.stringify(none)).toBeNull();
    }
  });

  it('une teinte de photo devient une teinte de poil : ni noir pur, ni blanc pur, ni couleur vive', () => {
    expect(toFurColour(0x000000)).toBe(0x141414);
    expect(toFurColour(0xffffff)).toBe(0xf4f4f4);
    expect(toFurColour(0xff0000) & 0xff).toBeGreaterThan(60);
    expect(toFurColour(CREAM)).toBe(CREAM);
  });
});

describe('la vraie couleur sur la robe du jeu', () => {
  const lookOf = (species, breed, i = 0) => resolveLook(species, breed, i);

  it('une robe unie prend la teinte partout, et garde sa forme et son dessin', () => {
    const own = lookOf('dog', 'cocker');
    const tinted = tintLook('dog', own, [CREAM, CREAM]);
    expect(tinted).toMatchObject({ coat: CREAM, secondary: CREAM, pattern: own.pattern, breed: own.breed, isOwnCoat: true });
  });

  it('une teinte déjà proche ne change rien', () => {
    const own = lookOf('dog', 'cocker');
    expect(tintLook('dog', own, [own.coat + 4, own.coat])).toBe(own);
    expect(tintLook('dog', own, null)).toBe(own);
  });

  it('deux teintes contrastées vont chacune à leur place, même données dans l\'autre ordre', () => {
    const own = lookOf('sheep', 'nez_noir');
    const [cream, black] = [0xd8cba8, 0x3a3430];
    for (const fur of [[cream, black], [black, cream]]) {
      const t = tintLook('sheep', own, fur);
      expect(colourGap(t.coat, cream), fur.join()).toBeLessThan(35);
      expect(colourGap(t.secondary, black), fur.join()).toBeLessThan(35);
    }
  });

  it('mouton clair à tête claire : la teinte principale est celle de la laine', () => {
    const [honey, ivory] = [0xd9b382, 0xf5f5dc];
    expect(tintLook('sheep', lookOf('sheep', 'merinos_australien'), [honey, ivory]).coat).toBe(honey);
  });

  it('cheval : la deuxième teinte est celle des crins, les balzanes ne changent pas', () => {
    const own = lookOf('horse', 'shetland', 1);
    const [brown, flaxen] = [0x3e2723, 0xb99a6b];
    expect(tintLook('horse', own, [brown, flaxen])).toMatchObject({ coat: brown, mane: flaxen, secondary: own.secondary });
  });

  it('toutes les races, toutes les robes : une apparence complète', () => {
    for (const [species, { breeds }] of Object.entries(SPECIES)) {
      for (const b of breeds) {
        b.colors.forEach((_, colorIndex) => {
          const look = photoLook({ species, mix: [b.id], colorIndex, fur: [0x6b4a2f, 0xe8dcc4], seed: 7 });
          for (const key of ['coat', 'secondary', 'mane', 'third']) if (key in look) expect(Number.isInteger(look[key]) || look[key] == null, `${species}/${b.id} ${key}`).toBe(true);
          expect(look).toMatchObject({ breed: b.id, seed: 7 });
        });
      }
    }
  });
});

describe('l\'animal qui arrive', () => {
  const pet = (over = {}) => createAnimal({ species: 'dog', cross: photoLook({ species: 'dog', mix: ['cocker'], fur: [CREAM, CREAM], seed: 3, ...over }), sex: 'f', day: 4, rng: mulberry32(1) });

  it('de race : il garde sa race, et sa robe s\'appelle « Comme en vrai »', () => {
    const a = pet();
    expect(a).toMatchObject({ breed: 'cocker', species: 'dog', sex: 'f' });
    expect(coatName(a)).toBe('Comme en vrai');
    expect(coatName(pet({ fur: null }))).not.toBe('Comme en vrai');
  });

  it('croisé : c\'est un croisé des deux races', () => {
    const a = createAnimal({ species: 'dog', cross: photoLook({ species: 'dog', mix: ['cocker', 'beagle'], fur: [CREAM, 0x222222], seed: 3 }, mulberry32(2)), sex: 'm', day: 4 });
    expect(a.breed).toBe('mix');
    expect(isCross(a.look)).toBe(true);
  });

  it('sa vignette montre sa vraie couleur, pas un emoji', () => {
    const a = pet();
    expect(animalThumbSpec(a)).toMatchObject({ kind: 'animal', breed: 'cocker', look: { coat: CREAM } });
    const other = lookThumbSpec({ ...a, look: { ...a.look, coat: 0x223344 }, stage: 'adult' });
    expect(other.sig).not.toBe(animalThumbSpec(a).sig);
  });

  it('avec une tache ou un œil à lui, sa vignette n\'est plus celle du catalogue', () => {
    const plain = createAnimal({ species: 'dog', breed: 'beagle', sex: 'f', day: 4 });
    expect(animalThumbSpec(plain).look).toBeUndefined();
    const marks = [{ zone: 'ear', side: 'left', color: 0x222222, size: 'm' }];
    expect(animalThumbSpec({ ...plain, look: { ...plain.look, marks } }).look.marks).toEqual(marks);
    expect(animalThumbSpec({ ...plain, look: { ...plain.look, eye2: 0x6fb6e8, isOwnCoat: true } }).look.eye2).toBe(0x6fb6e8);
  });

  it('venu gratuitement, il ne rapporte rien', () => {
    expect(salePrice({ ...pet(), paid: 0 })).toBe(0);
    expect(salePrice({ ...pet(), paid: 120 })).toBeGreaterThan(0);
  });
});

describe('l\'envoi', () => {
  const answer = (status, body) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
  const photo = new Blob(['x'], { type: 'image/jpeg' });

  it('seulement sur le site', () => {
    expect(photoPetAvailable({ protocol: 'https:' })).toBe(true);
    expect(photoPetAvailable({ protocol: 'file:' })).toBe(false);
    expect(photoPetAvailable(undefined)).toBe(false);
  });

  it('son bouton : la première vignette de l\'animalerie, et une touche du bâtiment, sur le site comme dans l\'appli', () => {
    installFakeDom({ width: 390, height: 844 });
    const ui = { game: {} };
    const site = globalThis.location;
    for (const protocol of ['https:', 'capacitor:']) {
      globalThis.location = { protocol };
      const [own, cross] = crossStrip(ui, 'dog', photoPetCard(ui)).children;
      expect([own.textContent, cross.textContent].map((s) => s.includes(t('pp_card'))), protocol).toEqual([true, false]);
    }
    globalThis.location = site;
    const ids = buildingActions('petshop', { home: true, hour: 14 }).map((x) => x.id);
    expect(ids.slice(0, 2)).toEqual(['shop', 'photoPet']);
    expect(t('do_photoPet')).not.toBe('do_photoPet');
  });

  it('envoie la photo seule : ni compte, ni cookie', async () => {
    const fetcher = answer(200, { found: found(), left: 9 });
    expect(await askPhotoPet(photo, { fetcher })).toEqual({ found: found() });
    const [, options] = fetcher.mock.calls[0];
    expect(options).toMatchObject({ method: 'POST', body: photo, credentials: 'omit', headers: { 'Content-Type': 'image/jpeg' } });
  });

  it('dit pourquoi ça n\'a pas marché', async () => {
    for (const [status, body, reason] of [[429, { reason: 'person' }, 'person'], [429, { reason: 'everyone' }, 'everyone'], [503, { reason: 'busy' }, 'busy'], [400, { reason: 'photo' }, 'photo'], [500, {}, 'offline'], [200, {}, 'offline']]) {
      expect(await askPhotoPet(photo, { fetcher: answer(status, body) }), `${status}`).toEqual({ reason });
    }
    expect(await askPhotoPet(photo, { fetcher: async () => { throw new TypeError('réseau'); } })).toEqual({ reason: 'offline' });
    expect(await askPhotoPet(photo, { fetcher: async () => new Response('<html>') })).toEqual({ reason: 'offline' });
  });

  it('le joueur a fermé l\'écran : l\'envoi s\'arrête', async () => {
    const stop = new AbortController();
    const fetcher = (_, { signal }) => new Promise((_ok, no) => { signal.addEventListener('abort', () => no(new DOMException('arrêté', 'AbortError'))); });
    const wait = askPhotoPet(photo, { fetcher, signal: stop.signal });
    stop.abort();
    await expect(wait).rejects.toThrow('arrêté');
  });
});

describe('le cadre', () => {
  const wide = { width: 2000, height: 1000 };

  it('au départ, toute la photo tient dans le cadre', () => {
    expect(placePhoto(wide, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({ w: 1, h: 0.5, x: 0.5, y: 0.5 });
    expect(visiblePart(wide, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({ sx: 0, sy: 0, sw: 2000, sh: 1000 });
  });

  it('en grand, elle remplit le cadre et n\'en sort pas', () => {
    const p = placePhoto(wide, { zoom: 4, x: 99, y: -99 });
    expect([p.x - p.w / 2, p.y + p.h / 2]).toEqual([0, 1]);
    expect(visiblePart(wide, { zoom: 4, x: 99, y: -99 })).toEqual({ sx: 0, sy: 500, sw: 500, sh: 500 });
  });
});
