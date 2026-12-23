// Le relais « Mon vrai animal » (relay/photo) : qui peut envoyer, quelle image, combien par jour, ce qu'on demande au
// modèle et ce qu'on garde de sa réponse. Sans réseau : le modèle et le compteur sont des doublures.
import { describe, expect, it, vi } from 'vitest';

import {
  DAILY_LIMITS, MAX_PHOTO_BYTES, countPhoto, dayOf, emptyDay, isAllowedOrigin, isJpeg, nextMidnight,
} from '../relay/photo/src/rules.js';
import { WHO, finding, readAnswer, whichBreed } from '../relay/photo/src/questions.js';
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
    const [neuronsPerPhoto, freePerDay] = [11, 10_000];
    expect(DAILY_LIMITS.everyone * neuronsPerPhoto).toBeLessThan(freePerDay / 2);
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
      const q = whichBreed(who({ species }));
      for (const b of SPECIES[species].breeds) expect(q.prompt, b.id).toContain(b.name.en);
      expect(q.schema.properties.breed.enum).toHaveLength(SPECIES[species].breeds.length);
    }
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
    for (const bad of [inText('Voici un chat'), inText('{"species":'), inText('3'), {}, null]) expect(readAnswer(bad)).toBeNull();
  });
});

describe('ce que le jeu reçoit', () => {
  it('des identifiants du jeu et deux teintes', () => {
    expect(finding(who(), which({ breed: dogName('cocker') }))).toEqual({ species: 'dog', breed: 'cocker', colour: 0, breed2: null, fur: [0xe3c18d, 0xc4a474], young: false });
  });

  it('un croisé : deux races ; jamais deux fois la même', () => {
    const mixed = who({ crossbreed: true, breed2: 'Beagle' });
    expect(finding(mixed, which({ breed: dogName('cocker'), breed2: dogName('beagle') })).breed2).toBe('beagle');
    expect(finding(mixed, which({ breed: dogName('cocker'), breed2: dogName('cocker') })).breed2).toBeNull();
    expect(finding(who(), which({ breed: dogName('cocker'), breed2: dogName('beagle') })).breed2).toBeNull();
  });

  it('une réponse incomplète : la race et les teintes restent à choisir', () => {
    expect(finding(who({ main: 'golden' }), null)).toEqual({ species: 'dog', breed: null, colour: 0, breed2: null, fur: null, young: false });
  });
});

describe('la porte du relais', () => {
  const env = ({ answers = [who(), which({ breed: dogName('cocker') })], taken = { reason: null, left: 9 } } = {}) => {
    const queue = [...answers];
    const take = vi.fn(async () => taken);
    return { take, AI: { run: vi.fn(async () => { const a = queue.shift(); if (!a) throw new Error('surchargé'); return { response: a }; }) }, COUNTER: { getByName: () => ({ take }) } };
  };
  const send = (e, { origin = SITE, method = 'POST', body = jpeg() } = {}) => relay.fetch(
    new Request('https://relais.test/', { method, headers: origin ? { Origin: origin } : {}, ...(method === 'POST' ? { body } : {}) }), e,
  );

  it('reconnaît l\'animal', async () => {
    const e = env();
    const r = await send(e);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(SITE);
    expect(await r.json()).toMatchObject({ found: { species: 'dog', breed: 'cocker' }, left: 9 });
    expect(e.AI.run).toHaveBeenCalledTimes(2);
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
