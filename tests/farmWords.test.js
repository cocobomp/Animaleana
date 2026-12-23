// « Étable » ou « Bergerie » : une ferme qui élève des vaches sans moutons ni chèvres a une étable, partout où le
// bâtiment est nommé (penWord de src/sim/farmKinds.js, setTextVariant de src/i18n.js, src/ui/farmWords.js).

import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { startFarm, addFarmKind, farmSpeciesOf, penWord } from '../src/sim/farmKinds.js';
import { createProfile } from '../src/sim/profile.js';
import { createAnimal } from '../src/sim/animal.js';
import { setFarmSpecies } from '../src/sim/species.js';
import { FARM_WORDS_FR, FARM_WORDS_EN, farmWording } from '../src/ui/farmWords.js';

let i18n;
let help;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
  help = await import('../src/ui/help.js');
});

/** Une partie neuve avec ces élevages, « en cours » : espèces proposées et mots de la ferme, comme Game.syncFarmKinds. */
function farm(kinds) {
  const p = startFarm({ ...createProfile('Lou', 'manage'), money: 5000 }, kinds);
  sync(p);
  return p;
}
function sync(p) {
  setFarmSpecies(farmSpeciesOf(p));
  i18n.setTextVariant(penWord(p));
}

afterEach(() => {
  setFarmSpecies(null);
  i18n.setTextVariant(null);
  i18n.setLang('fr');
});

describe('le mot du bâtiment du bétail', () => {
  it('vaches seules : étable ; moutons et chèvres, ou les deux : bergerie ; ancienne partie : bergerie', () => {
    expect(penWord(farm(['cows']))).toBe('cowshed');
    expect(penWord(farm(['cows', 'hens', 'pets']))).toBe('cowshed');
    expect(penWord(farm(['sheep']))).toBeNull();
    expect(penWord(farm(['cows', 'sheep']))).toBeNull();
    expect(penWord(farm(['horses']))).toBeNull();
    setFarmSpecies(null);
    expect(penWord(createProfile('Ancienne', 'manage'))).toBeNull(); // (pas de farmKinds : tout, comme avant)
  });

  it('un mouton déjà à la ferme garde la bergerie ; ajouter les moutons à une ferme de vaches la ramène', () => {
    const p = farm(['cows']);
    p.animals.push(createAnimal({ species: 'goat', name: 'Biquette', location: p.home, seed: 3 }));
    expect(penWord(p)).toBeNull();
    const q = farm(['cows']);
    expect(penWord(q)).toBe('cowshed');
    expect(addFarmKind(q, 'sheep').ok).toBe(true);
    sync(q);
    expect(penWord(q)).toBeNull();
    expect(i18n.t('bld_pen')).toBe('Bergerie');
  });
});

describe('les textes suivent, en français et en anglais', () => {
  it('étiquette, menu, entretien, équipements, troupeau, orage : « Étable » / « Cowshed »', () => {
    farm(['cows']);
    const { t, setLang } = i18n;
    expect(t('bld_pen')).toBe('Étable');
    expect(t('fac_title_pen')).toBe('Étable');
    expect(t('eq_penFeeder')).toBe('Mangeoire de l\'étable');
    expect(t('flockCount', { n: 3, pen: 2, field: 1 })).toBe('3 animaux : 2 à l\'étable, 1 au pré.');
    expect(t('flockCount', { n: 1, pen: 1, field: 0 })).toBe('1 animal : 1 à l\'étable, 0 au pré.');
    expect(t('ev_step_shelter_pen')).toBe('Va à l\'étable et rentre le troupeau.');
    // (le singulier « _one » se choisit tout seul avec n = 1 : on ne le demande jamais par son nom)
    const keys = Object.keys(FARM_WORDS_FR).filter((k) => !k.endsWith('_one')).map((k) => k.replace('_cowshed', ''));
    for (const k of keys) expect(t(k), k).not.toMatch(/bergerie/i);
    setLang('en');
    expect(t('bld_pen')).toBe('Cowshed');
    for (const k of keys) expect(t(k), k).not.toMatch(/sheepfold/i);
  });

  it('chaque variante a son texte de toujours, dans les deux langues ; sans variante, rien ne change', () => {
    const { t, setLang } = i18n;
    expect(Object.keys(FARM_WORDS_EN).sort()).toEqual(Object.keys(FARM_WORDS_FR).sort());
    farm(['sheep']);
    expect(t('bld_pen')).toBe('Bergerie');
    expect(t('herdedIn')).toContain('bergerie');
    setLang('en');
    expect(t('bld_pen')).toBe('Sheepfold');
    for (const k of Object.keys(FARM_WORDS_FR)) expect(t(k.replace(/_cowshed(_one)?$/, '$1')), k).not.toBe(k.replace(/_cowshed(_one)?$/, '$1'));
  });

  it('l\'aide : « Va à l\'étable. », « À l\'étable : … » ; avec des moutons, la bergerie', () => {
    const p = farm(['cows']);
    const steps = (id, who = p) => help.topicSteps(help.searchHelp('', who).find((x) => x.id === id), who).join(' ');
    expect(steps('herd')).toContain('Va à l\'étable.');
    expect(steps('clean')).toContain('À l\'étable : « Ramasser les crottins ».');
    expect(`${steps('herd')} ${steps('clean')}`).not.toMatch(/bergerie/i);
    i18n.setLang('en');
    expect(steps('herd')).toContain('Go to the cowshed.');
    i18n.setLang('fr');
    const q = farm(['sheep']);
    expect(steps('herd', q)).toContain('Va à la bergerie.');
    expect(farmWording('Le menu de la bergerie', 'fr', 'cowshed')).toBe('Le menu de l\'étable');
    expect(farmWording('Le menu de la bergerie', 'fr', null)).toBe('Le menu de la bergerie');
  });
});
