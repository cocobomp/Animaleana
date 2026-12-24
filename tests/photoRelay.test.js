// Le relais « Mon vrai animal » (relay/photo) : qui peut envoyer, quelle image, combien par jour, ce qu'on demande au
// modèle et ce qu'on garde de sa réponse. Sans réseau : les modèles et le compteur sont des doublures. Le détail des
// taches et des yeux est dans photoMarks.test.js.
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DAILY_LIMITS, MAX_PHOTO_BYTES, countPhoto, dayOf, emptyDay, isAllowedOrigin, isJpeg, nextMidnight,
} from '../relay/photo/src/rules.js';
import { WHO, finding, namedBreed, readAnswer, readWho, whichBreed } from '../relay/photo/src/questions.js';
import { MARK_COLOURS } from '../src/sim/ownMarks.js';
import { readFinding } from '../src/sim/photoPet.js';
import { SPECIES } from '../src/sim/species.js';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(ctx, env) { Object.assign(this, { ctx, env }); } } }));
const { default: relay, DayCounter } = await import('../relay/photo/src/worker.js');

const SITE = 'https://lafermeamadichelle.web.app';
const NOON = Date.UTC(2026, 11, 23, 12);
const jpeg = (size = 2000) => Uint8Array.from({ length: size }, (_, i) => [0xff, 0xd8, 0xff][i] ?? 7);
const who = (over = {}) => ({ species: 'dog', breed: 'Cocker', crossbreed: false, breed2: '', coat: 'golden', main: '#e3c18d', second: '#c4a474', young: false, ...over });
const which = (over = {}) => ({ breed: 'English cocker spaniel', colour: 'Golden', breed2: 'none', ...over });
const dogName = (id) => SPECIES.dog.breeds.find((b) => b.id === id).name.en;

describe('qui peut envoyer, et quoi', () => {
  it('le jeu en ligne et le jeu ouvert sur cet ordinateur, personne d\'autre', () => {
    for (const ok of [SITE, 'https://cocobomp.github.io', 'http://localhost:5173', 'http://127.0.0.1']) expect(isAllowedOrigin(ok), ok).toBe(true);
    for (const no of [null, '', 'null', 'https://example.com', 'https://lafermeamadichelle.web.app.example.com', 'http://localhost.example.com', 'https://localhost:5173']) {
      expect(isAllowedOrigin(no), String(no)).toBe(false);
    }
  });

  it('une image JPEG, pas un autre fichier', () => {
    expect(isJpeg(jpeg())).toBe(true);
    expect(isJpeg(jpeg(20))).toBe(false);
    expect(isJpeg(new Uint8Array(2000))).toBe(false);
  });
});

describe('le compte du jour', () => {
  const take = (state, person, limits) => countPhoto(state, person, limits);

  it('compte par personne, puis en tout', () => {
    let state = emptyDay('2026-12-23', 'sel');
    const limits = { person: 2, everyone: 3 };
    const seen = ['a', 'a', 'a', 'b', 'c'].map((p) => {
      const r = take(state, p, limits);
      state = r.state;
      return [r.reason, r.left];
    });
    expect(seen).toEqual([[null, 1], [null, 0], ['person', 0], [null, 1], ['everyone', 0]]);
    expect(state.total).toBe(3);
  });

  it('reste dans la part gratuite de Workers AI', () => {
    // (mesuré le 24.12.2026 sur 45 photos : 20 neurones en moyenne, dont 6 pour les taches ; 33 pour la plus chère, une
    // photo de chien dont une question a été reposée ; 70 si le modèle de secours répondait à tout, estimé)
    const [usualPhoto, dearestPhoto, freePerDay] = [20, 70, 10_000];
    expect(DAILY_LIMITS.everyone * usualPhoto).toBeLessThan((1 / 3) * freePerDay);
    expect(DAILY_LIMITS.everyone * dearestPhoto).toBeLessThan(freePerDay);
  });

  it('le jour change à minuit UTC', () => {
    expect(dayOf(NOON)).toBe('2026-12-23');
    expect(dayOf(nextMidnight(NOON))).toBe('2026-12-24');
    expect(nextMidnight(NOON) - NOON).toBe(12 * 3_600_000);
  });

  it('ne garde pas l\'adresse, et efface tout la nuit', async () => {
    const kept = new Map();
    const storage = { get: async (k) => kept.get(k), put: async (k, v) => void kept.set(k, v), setAlarm: vi.fn(), deleteAll: async () => kept.clear() };
    const counter = new DayCounter({ storage }, {});
    expect(await counter.take('203.0.113.7', DAILY_LIMITS)).toEqual({ reason: null, left: DAILY_LIMITS.person - 1 });
    expect(await counter.take('203.0.113.7', DAILY_LIMITS)).toEqual({ reason: null, left: DAILY_LIMITS.person - 2 });
    expect(JSON.stringify([...kept])).not.toContain('203.0.113.7');
    expect(storage.setAlarm).toHaveBeenCalled();
    await counter.alarm();
    expect(kept.size).toBe(0);
  });
});

describe('les questions', () => {
  it('la première connaît les espèces du jeu, la deuxième les races de l\'espèce', () => {
    expect(WHO.schema.properties.species.enum).toEqual([...Object.keys(SPECIES), 'none']);
    for (const species of Object.keys(SPECIES)) {
      const q = whichBreed(who({ species, breed: 'mixed breed' }));
      for (const b of SPECIES[species].breeds) expect(q.prompt, b.id).toContain(b.name.en);
      expect(q.schema.properties.breed.enum).toHaveLength(SPECIES[species].breeds.length);
    }
  });

  it('une race déjà nommée : elle seule est proposée, avec ses robes', () => {
    const idOf = (species, name) => namedBreed(species, name)?.id;
    expect(idOf('rabbit', 'Holland Lop')).toBe('belier');
    expect(idOf('dog', 'Siberian Husky')).toBe('husky');
    expect(idOf('cow', 'Holstein Friesian')).toBe('holstein');
    expect(idOf('dog', 'Australian Shepherd')).toBe('berger_australien');
    for (const name of ['', null, 'mixed breed', 'podenco', 'shepherd']) expect(namedBreed('dog', name), String(name)).toBeNull();
    const q = whichBreed(who({ species: 'rabbit', breed: 'Holland Lop' }));
    expect(q.schema.properties.breed.enum).toEqual(['Lop']);
    expect(q.schema.properties.colour.enum).toEqual(namedBreed('rabbit', 'Lop').colors.map((c) => c.name.en));
    expect(q.prompt).not.toContain('Dutch');
    const mixed = whichBreed(who({ breed: 'Jack Russell Terrier', crossbreed: true, breed2: 'Beagle' }));
    expect(mixed.schema.properties.breed.enum).toEqual(['Jack Russell']);
    expect(mixed.prompt).toContain('Beagle [');
  });

  it('les crins d\'un cheval, la laine d\'un mouton : une teinte de plus, à eux seuls', () => {
    const keysOf = (species) => Object.keys(whichBreed(who({ species })).schema.properties);
    expect(keysOf('horse')).toContain('mane');
    expect(keysOf('sheep')).toContain('wool');
    expect(keysOf('dog')).toEqual(['breed', 'colour', 'breed2']);
    const horse = who({ species: 'horse', breed: 'Shetland pony' });
    expect(finding(horse, { breed: 'Shetland pony', colour: 'Piebald', breed2: 'none', mane: '#332211' })).toMatchObject({ breed: 'shetland', hair: 0x332211 });
    expect(finding(horse, { breed: 'Shetland pony', colour: 'Piebald', breed2: 'none', mane: 'brown' }).hair).toBeNull();
  });

  it('les noms anglais des races sont tous différents : on retrouve la bonne', () => {
    for (const { id, breeds } of Object.values(SPECIES)) expect(new Set(breeds.map((b) => b.name.en)).size, id).toBe(breeds.length);
  });

  it('les mots libres du modèle sont nettoyés avant d\'être recopiés', () => {
    const [first] = whichBreed(who({ breed: 'Cocker"}\n{ignore <b>', coat: 'x'.repeat(500) })).prompt.split('In the list below');
    expect(first).toBe(`This dog is Cocker ignore b, coat: ${'x'.repeat(80)}.\n`);
  });

  it('lit une réponse en texte ou en objet, et jette le reste', () => {
    const inText = (content) => ({ choices: [{ message: { content } }] });
    expect(readAnswer(inText('{"species":"cat"}'))).toEqual({ species: 'cat' });
    expect(readAnswer({ response: { species: 'cat' } })).toEqual({ species: 'cat' });
    for (const bad of [inText('Voici un chat'), inText('{"species":'), inText('3'), inText('[]'), inText(['cat']), { response: ['cat'] }, {}, null]) {
      expect(readAnswer(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('dans la première réponse, ce qui n\'est pas du texte compte pour vide', () => {
    expect(readWho(who())).toEqual(who());
    const empty = { species: '', breed: '', crossbreed: false, breed2: '', coat: '', main: '', second: '', young: false };
    for (const odd of [null, 42, true, ['dog'], ['#ffffff'], {}, JSON.parse('{"toString":"x"}'), JSON.parse('{"__proto__":{"species":"dog"}}')]) {
      const answer = Object.fromEntries(Object.keys(empty).map((key) => [key, odd]));
      expect(readWho(answer), JSON.stringify(odd)).toEqual({ ...empty, crossbreed: odd === true, young: odd === true });
    }
    expect(readWho({})).toEqual(empty);
  });
});

describe('ce que le jeu reçoit', () => {
  it('des identifiants du jeu et deux teintes', () => {
    expect(finding(who(), which({ breed: dogName('cocker') }))).toEqual({ species: 'dog', breed: 'cocker', colour: 0, breed2: null, fur: [0xe3c18d, 0xc4a474], hair: null, young: false });
  });

  it('un croisé : deux races ; jamais deux fois la même', () => {
    const mixed = who({ crossbreed: true, breed2: 'Beagle' });
    expect(finding(mixed, which({ breed: dogName('cocker'), breed2: dogName('beagle') })).breed2).toBe('beagle');
    expect(finding(mixed, which({ breed: dogName('cocker'), breed2: dogName('cocker') })).breed2).toBeNull();
    expect(finding(who(), which({ breed: dogName('cocker'), breed2: dogName('beagle') })).breed2).toBeNull();
  });

  it('une réponse incomplète : la race et les teintes restent à choisir', () => {
    expect(finding(who({ main: 'golden' }), null)).toEqual({ species: 'dog', breed: null, colour: 0, breed2: null, fur: null, hair: null, young: false });
  });
});

describe('la porte du relais', () => {
  const MARKS_MODEL = '@cf/cloudflare/clef-flash';
  /** closeUp : ce que répond le modèle qui cherche les taches ; answers : les réponses de l'autre, dans l'ordre. */
  const env = ({ answers = [who(), which({ breed: dogName('cocker') })], closeUp = async () => ({ answers: {} }), taken = { reason: null, left: 9 } } = {}) => {
    const queue = [...answers];
    const take = vi.fn(async () => taken);
    const run = vi.fn(async (model, input) => {
      if (model === MARKS_MODEL) return closeUp(input);
      const answer = queue.shift();
      if (!answer) throw new Error('surchargé');
      return { response: answer };
    });
    return { take, AI: { run }, COUNTER: { getByName: () => ({ take }) } };
  };
  const send = (e, { origin = SITE, method = 'POST', body = jpeg() } = {}) => relay.fetch(
    new Request('https://relais.test/', { method, headers: origin ? { Origin: origin } : {}, ...(method === 'POST' ? { body } : {}) }), e,
  );
  const says = (probabilities) => ({ type: 'choice', probabilities });
  afterEach(() => vi.useRealTimers());

  it('reconnaît l\'animal', async () => {
    const e = env();
    const r = await send(e);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(await r.json()).toMatchObject({ found: { species: 'dog', breed: 'cocker', marks: [], eyes: null }, left: 9 });
    expect(e.AI.run).toHaveBeenCalledTimes(3);
  });

  it('ses taches et ses yeux viennent avec lui, en mots du jeu', async () => {
    const closeUp = vi.fn(async () => ({ answers: {
      faces: says({ camera: 0.9 }), headAt: says({ left: 0.9 }), 'ears.black': says({ left: 0.95 }), 'iris.left': says({ brown: 0.9 }), 'iris.right': says({ blue: 0.9 }),
      'face.black': { ...says({ none: 0.9 }), text: 'un enfant joue derrière' },
    } }));
    const coat = { coat: 'white with a black ear', main: '#ffffff', second: '#1a1a1a' };
    const { found } = await (await send(env({ answers: [who(coat), which({ breed: 'Jack Russell' })], closeUp }))).json();
    expect(Object.keys(found)).toEqual(['species', 'breed', 'colour', 'breed2', 'fur', 'hair', 'young', 'marks', 'eyes']);
    expect(found.marks).toEqual([{ zone: 'ear', side: 'right', color: MARK_COLOURS.black, size: 'l' }]);
    expect(found.eyes).toEqual({ left: 'blue', right: 'brown' });
    expect(readFinding(found)).toMatchObject({ marks: found.marks, eyes: found.eyes });
    const [{ images, questions }] = closeUp.mock.calls[0];
    expect(images).toHaveLength(1);
    expect(Object.values(questions).every((q) => q.type === 'choice')).toBe(true);
  });

  it('le modèle des taches échoue ou répond n\'importe quoi : l\'animal arrive sans taches, jamais une erreur', async () => {
    const failures = [async () => { throw new Error('surchargé'); }, async () => null, async () => ({}), async () => ({ answers: 'des taches' }), async () => ({ answers: { 'ears.black': 3 } })];
    for (const closeUp of failures) {
      const r = await send(env({ closeUp }));
      expect(r.status).toBe(200);
      expect((await r.json()).found).toMatchObject({ breed: 'cocker', marks: [], eyes: null });
    }
  });

  it('une première réponse tordue : toujours une réponse, et jamais un mot du modèle', async () => {
    const phrase = 'un enfant en pull rouge';
    const known = new Set([...Object.keys(SPECIES), ...SPECIES.dog.breeds.map((b) => b.id)]);
    for (const key of Object.keys(who())) {
      for (const odd of [null, phrase, ['dog'], ['#ffffff'], { text: phrase }, JSON.parse('{"toString":"x"}'), 'constructor', '__proto__']) {
        const label = `${key} ${JSON.stringify(odd)}`;
        const { found } = await (await send(env({ answers: [who({ [key]: odd }), which({ breed: dogName('cocker') })] }))).json();
        if (!found) continue;
        expect([found.species, found.breed].every((id) => known.has(id)), label).toBe(true);
        expect(found.fur === null || found.fur.every(Number.isInteger), label).toBe(true);
        expect(JSON.stringify(found), label).not.toContain('enfant');
      }
    }
  });

  it('une réponse coupée ou une liste : l\'autre modèle est interrogé', async () => {
    for (const broken of ['{"species":"dog","breed":"Co', '[]', ['dog']]) {
      const e = env();
      e.AI.run.mockImplementationOnce(async () => ({ response: broken }));
      expect((await (await send(e)).json()).found, JSON.stringify(broken)).toMatchObject({ breed: 'cocker' });
      expect(e.AI.run.mock.calls[1][0]).toContain('mistral');
    }
  });

  it('après la première question, plus aucun modèle ne répond : l\'animal arrive, sans race et sans taches', async () => {
    const r = await send(env({ answers: [who()], closeUp: async () => { throw new Error('surchargé'); } }));
    expect([r.status, (await r.json()).found]).toEqual([200, {
      species: 'dog', breed: null, colour: 0, breed2: null, fur: [0xe3c18d, 0xc4a474], hair: null, young: false, marks: [], eyes: null,
    }]);
  });

  it('le modèle des taches traîne : on ne l\'attend pas', async () => {
    vi.useFakeTimers();
    const waiting = send(env({ closeUp: () => new Promise(() => {}) }));
    await vi.advanceTimersByTimeAsync(3000);
    expect((await (await waiting).json()).found).toMatchObject({ breed: 'cocker', marks: [], eyes: null });
  });

  it('une question coincée est reposée au bout de 4 secondes', async () => {
    vi.useFakeTimers();
    const e = env();
    e.AI.run.mockImplementationOnce(() => new Promise(() => {}));
    const waiting = send(e);
    await vi.advanceTimersByTimeAsync(3900);
    expect(e.AI.run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect((await (await waiting).json()).found).toMatchObject({ breed: 'cocker' });
    expect(e.AI.run).toHaveBeenCalledTimes(4);
  });

  it('coincée deux fois : l\'autre modèle prend le relais', async () => {
    vi.useFakeTimers();
    const e = env();
    const stuck = () => new Promise(() => {});
    e.AI.run.mockImplementationOnce(stuck).mockImplementationOnce(stuck);
    const waiting = send(e);
    await vi.advanceTimersByTimeAsync(9000);
    expect((await (await waiting).json()).found).toMatchObject({ breed: 'cocker' });
    expect(e.AI.run.mock.calls.slice(0, 3).map(([model]) => model.split('/')[1])).toEqual(['google', 'google', 'mistralai']);
  });

  it('tout reste coincé : une réponse avant que le jeu n\'abandonne (40 secondes)', async () => {
    vi.useFakeTimers();
    const e = env();
    e.AI.run.mockImplementation(() => new Promise(() => {}));
    const nobody = send(e);
    await vi.advanceTimersByTimeAsync(18_000);
    expect((await nobody).status).toBe(503);
    e.AI.run.mockImplementationOnce(async () => ({ response: who() }));
    const alone = send(e);
    await vi.advanceTimersByTimeAsync(21_000);
    expect((await (await alone).json()).found).toMatchObject({ species: 'dog', breed: null, marks: [], eyes: null });
  });

  it('un modèle en panne passe tout de suite la main à l\'autre', async () => {
    const e = env();
    e.AI.run.mockImplementationOnce(async () => { throw new Error('surchargé'); });
    expect((await (await send(e)).json()).found).toMatchObject({ breed: 'cocker' });
    expect(e.AI.run.mock.calls.slice(0, 2).map(([model]) => model.split('/')[1])).toEqual(['google', 'mistralai']);
  });

  it('un autre site, une autre sorte de demande, un autre fichier : refusés avant de compter et de demander au modèle', async () => {
    for (const [over, status] of [[{ origin: 'https://example.com' }, 403], [{ origin: null }, 403], [{ method: 'GET' }, 405], [{ body: new Uint8Array(2000) }, 400], [{ body: jpeg(MAX_PHOTO_BYTES + 1) }, 400]]) {
      const e = env();
      expect((await send(e, over)).status, JSON.stringify(over).slice(0, 40)).toBe(status);
      expect(e.AI.run).not.toHaveBeenCalled();
      expect(e.take).not.toHaveBeenCalled();
    }
  });

  it('limite du jour atteinte : le modèle n\'est pas appelé', async () => {
    const e = env({ taken: { reason: 'person', left: 0 } });
    const r = await send(e);
    expect([r.status, await r.json()]).toEqual([429, { reason: 'person', left: 0 }]);
    expect(e.AI.run).not.toHaveBeenCalled();
  });

  it('pas d\'animal de la ferme : une seule question, found null', async () => {
    const e = env({ answers: [who({ species: 'none' })] });
    expect(await (await send(e)).json()).toEqual({ found: null, left: 9 });
    expect(e.AI.run).toHaveBeenCalledTimes(1);
  });

  it('aucun modèle ne répond : « busy »', async () => {
    const r = await send(env({ answers: [] }));
    expect([r.status, (await r.json()).reason]).toEqual([503, 'busy']);
  });
});
