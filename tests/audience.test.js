// 📈 Les retours des joueurs (src/cloud/audience.js) : une visite par jour au plus, sans identifiant, seulement sur le
// site, coupée sur demande ; et le calcul des retours (tools/retours.mjs).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as A from '../src/cloud/audience.js';
import { APP } from '../src/native/platform.js';
import { summarize } from '../tools/retours.mjs';

const HOST = { hostname: 'lafermeamadichelle.web.app', protocol: 'https:' };
const at = (day) => new Date(`${day}T12:00:00`);

function fakeStore(init = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
}

describe('📈 retours des joueurs', () => {
  let store;
  let fetchFn;
  const count = (day) => A.countVisit({ store, fetchFn, now: at(day), lang: 'fr' });
  const bodies = () => fetchFn.mock.calls.map(([, o]) => JSON.parse(o.body).fields);

  beforeEach(() => {
    store = fakeStore();
    fetchFn = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('location', HOST);
    vi.stubGlobal('navigator', { onLine: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    APP.native = false;
  });

  it('une visite par jour, avec les jours écoulés et joués, rien d\'autre', async () => {
    expect(await count('2026-12-19')).toBe(true);
    expect(await count('2026-12-19')).toBe(false);
    expect(await count('2026-12-26')).toBe(true);
    expect(bodies().map((f) => [f.since.integerValue, f.days.integerValue])).toEqual([['0', '1'], ['7', '2']]);
    for (const f of bodies()) expect(Object.keys(f).sort()).toEqual(['days', 'device', 'lang', 'since', 'version']);
  });

  it('les grandes valeurs sont plafonnées (personne de reconnaissable)', () => {
    const { visit } = A.nextVisit({ first: '2025-01-01', last: '2026-12-18', days: 200 }, '2026-12-19');
    expect(visit).toEqual({ since: A.MAX_DAYS_SINCE, days: A.MAX_DAYS_PLAYED });
  });

  it('envoi raté (hors ligne, règles pas publiées) : réessayé, la première visite reçue est le jour 0', async () => {
    fetchFn.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: false });
    expect(await count('2026-12-19')).toBe(false);
    expect(await count('2026-12-19')).toBe(false);
    expect(await count('2026-12-20')).toBe(true);
    expect(bodies().at(-1).since.integerValue).toBe('0');
  });

  it('coupé : rien ne part, les dates sont effacées ; rallumé : pas un faux nouveau joueur', async () => {
    await count('2026-12-19');
    A.setAudience(false, store);
    expect(JSON.parse(store.getItem(A.AUDIENCE_KEY))).toEqual({ off: true });
    expect(await count('2026-12-20')).toBe(false);
    A.setAudience(true, store);
    expect(A.audienceOn(store)).toBe(true);
    expect(await count('2026-12-21')).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('jamais dans l\'appli, ailleurs que sur le site, piloté, ni contre le réglage du navigateur', () => {
    expect(A.audienceAvailable()).toBe(true);
    expect(A.audienceAvailable({ loc: { hostname: 'localhost' } })).toBe(false);
    for (const nav of [{ webdriver: true }, { doNotTrack: '1' }, { globalPrivacyControl: true }]) expect(A.audienceAvailable({ nav })).toBe(false);
    APP.native = true;
    expect(A.audienceAvailable()).toBe(false);
  });

  it('un appareil qui a déjà des parties n\'est pas compté ; un nouveau l\'est à sa première partie', () => {
    const on = vi.fn();
    const old = fakeStore({ 'animaleana.profiles': '[{"id":"p1"}]' });
    A.startAudience({ on }, { getLang: () => 'fr', store: old });
    expect(JSON.parse(old.getItem(A.AUDIENCE_KEY))).toEqual({ known: true });
    A.startAudience({ on }, { getLang: () => 'fr', store });
    expect(store.getItem(A.AUDIENCE_KEY)).toBe(null);
    expect(on).toHaveBeenCalledWith('start', expect.any(Function));
  });

  it('le calcul : seuls les joueurs arrivés depuis assez longtemps comptent', () => {
    const v = (day, since, days) => ({ at: Date.parse(`${day}T12:00:00Z`), since, days });
    const visits = [v('2026-12-01', 0, 1), v('2026-12-01', 0, 1), v('2026-12-02', 1, 2), v('2026-12-08', 7, 3), v('2026-12-19', 0, 1)];
    const s = summarize(visits, Date.parse('2026-12-19T18:00:00Z'));
    expect(s.newPlayers).toBe(3);
    expect(s.nextDay).toEqual({ players: 2, returned: 1, percent: 50 });
    expect(s.day7.percent).toBe(50);
    expect(s.withinWeek.percent).toBe(50);
    expect(summarize([]).day7.percent).toBe(null);
  });
});
