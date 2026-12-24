// 📱 Le menu d'un animal au téléphone (src/ui/animalMenu.js) : peu de boutons, une icône et un mot, sans chiffre ni
// calcul ; ce qu'il demande en premier ; tout le reste à portée (la flèche, « Plus… »). L'ordinateur garde ses cartes.
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { installFakeDom } from './helpers/fakeDom.js';

installFakeDom({ width: 390, height: 844 });
const { arrange, animalMenu, openTiles } = await import('../src/ui/animalMenu.js');
const { openAnimalActions, openAnimalActivities, openTaskPicker } = await import('../src/ui/actions.js');
const { createAnimal } = await import('../src/sim/animal.js');
const { createProfile } = await import('../src/sim/profile.js');
const { setLang, t } = await import('../src/i18n.js');
const { iconName } = await import('../src/ui/icons.js');
const css = readFileSync(new URL('../src/ui/animalMenu.css', import.meta.url), 'utf8');

const item = (act, o = {}) => ({ act, icon: '🌾', label: act, run: () => {}, ...o });
const HORSE = ['feed', 'water', 'pet', 'brush', 'wash', 'clean', 'treat', 'ride', 'bareback', 'saddle', 'lead', 'activities', 'more'];
const acts = (list) => list.map((it) => it.act);
const breeds = { horse: 'selle_francais', dog: 'border_collie', cow: 'montbeliarde', sheep: 'suffolk', cat: 'europeen' };

/** Un faux jeu et une fausse interface : ce que le menu touché demande est noté dans calls. */
function setup(species, over = {}, { wish = null, gear = null, stalled = false } = {}) {
  const profile = createProfile({ name: 'Essai', place: 'maison', mode: 'sandbox' });
  const a = createAnimal({ species, breed: breeds[species], colorIndex: 0, name: 'Perle', sex: 'f', location: profile.place, seed: 7 });
  Object.assign(a, over);
  Object.assign(a.needs, { hunger: 90, thirst: 90, hygiene: 90, energy: 90, exercise: 90, affection: 90, grooming: 90, ...over.needs });
  if (gear) a.gear = gear;
  a.stalled = stalled;
  profile.animals = [a];
  const calls = [];
  const note = (name) => (...args) => { calls.push([name, ...args.slice(0, 2)]); return true; };
  const game = {
    profile, isHome: true, day: 3,
    entities: new Map([[a.id, { data: a, sleeping: false, position: { x: 0, y: 0, z: 0 }, wish }]]),
    player: { position: { x: 1, y: 0, z: 0 }, mount: null },
    animalActionAllowed: () => ({ ok: true }), canCare: () => ({ ok: true }), moodOf: () => 'happy', blockedByPause: () => false,
    interiors: { here: true, stall: note('stall'), unstall: note('unstall') },
    tasks: { add: note('task') }, ride: note('ride'), unsaddle: note('unsaddle'), toggleFollow: note('follow'), toggleLeash: note('leash'), callHorse: note('call'),
  };
  const ui = {
    game, calls, toast: note('toast'), careWithGame: note('care'), saddleWithGame: note('saddle'), closePanel: note('close'), openAnimal: note('sheet'), collectWithGame: note('collect'),
    openPanel(p) { ui.panel = p; ui.draw(); },
    renderPanel() { ui.draw(); },
    draw() { ui.body = document.createElement('div'); ui.body.append(...[ui.panel.render()].flat(Infinity).filter(Boolean)); },
  };
  return { ui, a, calls };
}
const buttons = (ui) => ui.body.findAll('big-action');
const label = (b) => b.children.find((c) => c.tagName === 'B').textContent;
const press = (b) => b.listeners.click[0]({ stopPropagation() {} });
const find = (ui, text) => buttons(ui).find((b) => label(b) === text);

beforeEach(() => { setLang('fr'); globalThis.innerWidth = window.innerWidth = 390; globalThis.innerHeight = window.innerHeight = 844; });

describe('ranger les boutons', () => {
  it('un cheval : six soins, la barre « Monter », ses autres façons derrière la flèche, trois boutons en bas', () => {
    const p = arrange(HORSE.map((x) => item(x)));
    expect(acts(p.care)).toEqual(['feed', 'water', 'pet', 'brush', 'wash', 'clean']); // (la friandise : dans « Plus… »)
    expect(p.main.act).toBe('ride');
    expect(acts(p.fold)).toEqual(['bareback', 'saddle']);
    expect(acts(p.rest)).toEqual(['lead', 'activities', 'more']);
  });

  it('ce qui n\'est pas utile tout de suite (rare) reste dans « Plus… » ; un poulain : « Mener au licol » en barre', () => {
    const p = arrange([...HORSE.filter((x) => !['bareback', 'saddle'].includes(x)).map((x) => item(x, { rare: x === 'ride' })), item('call', { rare: true }), item('box', { rare: true })]);
    expect(p.main).toMatchObject({ act: 'lead', primary: true });
    expect(acts(p.rest)).toEqual(['activities', 'more']);
  });

  it('la traite : la barre verte quand il y a du lait, sinon une tuile grisée', () => {
    const cow = (enabled) => ['feed', 'water', 'pet', 'brush', 'wash', 'clean', 'treat', 'produce', 'follow', 'more'].map((x) => item(x, x === 'produce' ? { enabled } : {}));
    expect(arrange(cow(true)).main).toMatchObject({ act: 'produce', primary: true });
    expect(arrange(cow(false)).main).toBe(null);
    expect(acts(arrange(cow(false)).rest)).toEqual(['produce', 'follow', 'more']);
  });

  it('aucun bouton ne se perd : chacun est rangé une fois, ou dans la fiche (rare, friandise)', () => {
    const all = [item('birth'), ...HORSE.map((x) => item(x)), item('unsaddle'), item('vaultGearOff'), item('box', { rare: true })];
    const p = arrange(all);
    const seen = acts([...p.top, ...p.care, p.main, ...p.fold, ...p.rest]);
    expect(new Set(seen).size).toBe(seen.length);
    expect(acts(all).filter((x) => !seen.includes(x))).toEqual(['treat', 'box']);
  });

  it('il demande qu\'on le desselle : la barre est tout en haut', () => {
    const p = arrange([item('unsaddle', { cls: 'wish' }), ...HORSE.map((x) => item(x))]);
    expect(acts(p.top)).toEqual(['unsaddle']);
    expect(acts(p.rest)).not.toContain('unsaddle');
  });
});

describe('le menu au téléphone', () => {
  it('un cheval : onze boutons au plus, sans chiffre, sans calcul, sans bouton de liste', () => {
    const { ui } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    expect(buttons(ui).length).toBeLessThanOrEqual(11);
    expect(ui.body.textContent).not.toMatch(/\d/);
    expect(ui.body.findAll('ba-queue')).toHaveLength(0);
    expect(ui.body.findAll('effect')).toHaveLength(0);
  });

  it('les mots du guide sont là, à l\'identique (il montre ces boutons du doigt)', () => {
    const { ui } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    for (const k of ['act_feed', 'act_water', 'act_pet', 'act_horse_brush', 'act_ride', 'more']) expect(find(ui, t(k)), k).toBeTruthy();
  });

  it('« Mener au licol » a sa longe : une seule tête de cheval, celle de « Monter »', () => {
    const { ui } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    const pictures = buttons(ui).map((b) => b.findAll('ba-icon')[0]).filter(Boolean);
    const ropes = pictures.filter((x) => x.children.some((n) => n.getAttribute?.('n') === 'leadRope'));
    expect(ropes).toHaveLength(1);
    expect(pictures.filter((x) => x.textContent === '🐴' && !ropes.includes(x))).toHaveLength(0);
  });

  it('un besoin bas se montre sur sa tuile, une seule fois ; un besoin comblé ne montre rien', () => {
    const { ui } = setup('horse', { needs: { hunger: 20, hygiene: 50 } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    const gauges = buttons(ui).filter((b) => b.findAll('am-gauge').length).map(label);
    expect(gauges).toEqual([t('act_feed'), t('act_wash')]);
    expect(find(ui, t('act_feed')).findAll('am-gauge')[0].getAttribute('aria-label')).toBe('Faim 20 %'); // (pour les lecteurs d'écran)
    expect(ui.body.findAll('am-low')).toHaveLength(0);
  });

  it('fatigué : dit à côté de son humeur (aucune tuile ne le remplit)', () => {
    const { ui } = setup('cow', { needs: { energy: 25 } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    expect(ui.body.findAll('am-low').map((x) => x.textContent)).toEqual([expect.stringContaining('Énergie')]);
  });

  it('ce qu\'il demande est la première tuile, cerclée d\'or ; monter : la barre passe au-dessus des soins', () => {
    const brush = setup('horse', {}, { wish: { id: 'brush' } });
    openAnimalActions(brush.ui, brush.a);
    expect(label(buttons(brush.ui)[0])).toBe(t('act_horse_brush'));
    expect(buttons(brush.ui)[0].classes.has('wish')).toBe(true);
    const work = setup('horse', {}, { wish: { id: 'work' }, gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(work.ui, work.a);
    expect(label(buttons(work.ui)[0])).toBe(t('act_ride'));
  });

  it('la flèche déplie « Monter à cru » et se replie ; elle dit son état', () => {
    const { ui, calls } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    const arrow = () => ui.body.findAll('am-fold')[0];
    expect(find(ui, t('rideBareback'))).toBeUndefined();
    expect(arrow().getAttribute('aria-expanded')).toBe('false');
    press(arrow());
    expect(arrow().getAttribute('aria-expanded')).toBe('true');
    press(find(ui, t('rideBareback')));
    expect(calls.map((c) => c[0])).toContain('ride');
    press(arrow());
    expect(find(ui, t('rideBareback'))).toBeUndefined();
  });

  it('la nuit, la barre grisée garde une flèche visible (vert sur clair, jamais vert sur vert)', () => {
    const { ui, a } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    const arrow = () => ui.body.findAll('am-fold')[0];
    openAnimalActions(ui, a);
    expect(arrow().classes.has('primary')).toBe(true);
    ui.game.entities.get(a.id).sleeping = true;
    openAnimalActions(ui, a);
    expect(find(ui, t('act_ride')).classes.has('off')).toBe(true);
    expect(arrow().classes.has('primary')).toBe(false);
    press(arrow());
    expect(arrow().getAttribute('aria-expanded')).toBe('true');
  });

  it('une tuile grisée touchée dit pourquoi, sans rien faire', () => {
    const { ui, calls } = setup('horse');
    ui.game.animalActionAllowed = () => ({ ok: false, reason: 'animalAsleep' });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    const feed = find(ui, t('act_feed'));
    expect(feed.getAttribute('aria-disabled')).toBe('true');
    press(feed);
    expect(calls).toEqual([['toast', expect.stringContaining('dort')]]);
  });

  it('en pause, un soin ne part pas ; « Plus… » s\'ouvre quand même', () => {
    const { ui, calls } = setup('dog');
    ui.game.blockedByPause = () => true;
    openAnimalActions(ui, ui.game.profile.animals[0]);
    press(find(ui, t('act_pet')));
    press(find(ui, t('more')));
    expect(calls.map((c) => c[0])).toEqual(['sheet']);
  });

  it('noter un soin dans « Ma liste » : la friandise y est aussi, et le menu reste ouvert', () => {
    const { ui, calls, a } = setup('horse');
    openTaskPicker(ui, a);
    expect(buttons(ui).map(label)).toContain(t('act_treat'));
    press(find(ui, t('act_feed')));
    expect(calls.map((c) => c[0])).toEqual(['task', 'toast']);
  });

  it('les activités : des tuiles sans explication ; grisées, elles disent pourquoi', () => {
    const { ui, calls, a } = setup('horse');
    openAnimalActivities(ui, a);
    expect(ui.body.findAll('effect')).toHaveLength(0);
    const off = buttons(ui).find((b) => b.classes.has('off'));
    if (off) { press(off); expect(calls[0][0]).toBe('toast'); }
    openTiles(ui, { title: 'x', items: () => [item('a', { enabled: false, why: 'non' })] });
    press(buttons(ui)[0]);
    expect(calls.at(-1)).toEqual(['toast', 'non']);
  });

  it('l\'anglais aussi', () => {
    setLang('en');
    const { ui } = setup('horse', {}, { gear: { saddle: { item: 'saddle' } } });
    openAnimalActions(ui, ui.game.profile.animals[0]);
    expect(find(ui, 'Ride')).toBeTruthy();
    expect(ui.body.findAll('am-fold')[0].getAttribute('aria-label')).toBe('Other ways to ride');
  });
});

describe('sur ordinateur, rien ne change', () => {
  it('les cartes, leurs effets, les huit barres et les boutons de liste', () => {
    globalThis.innerWidth = window.innerWidth = 1280; globalThis.innerHeight = window.innerHeight = 800;
    const { ui } = setup('horse');
    openAnimalActions(ui, ui.game.profile.animals[0]);
    expect(ui.body.findAll('am')).toHaveLength(0);
    expect(ui.body.findAll('bar')).toHaveLength(8);
    expect(ui.body.findAll('ba-queue')).toHaveLength(7);
    expect(ui.body.findAll('effect').length).toBeGreaterThan(6);
  });
});

describe('la feuille de style', () => {
  it('des tuiles d\'au moins 44 px, du texte d\'au moins 13 px, et sans mouvement si on le demande', () => {
    const heights = [...css.matchAll(/am-(?:tile|bar)[^{}]*\{[^}]*min-height: (\d+)px/g)].map((m) => +m[1]);
    expect(heights.length).toBeGreaterThan(3);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
    for (const m of css.matchAll(/font-size: ([\d.]+)rem/g)) expect(+m[1]).toBeGreaterThanOrEqual(0.8125);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.am-in \{ animation: none; \}/);
  });
});

describe('animalMenu', () => {
  it('sans barre (un chat) : la rangée du bas prend toute la largeur', () => {
    const { ui, a } = setup('cat');
    const el = animalMenu(ui, a, [item('feed'), item('follow'), item('more')], { open: false, fresh: false });
    expect(el.classes.has('no-bar')).toBe(true);
  });
});

describe('« Ses taches »', () => {
  const spots = (over) => {
    const { ui, a } = setup('dog', over);
    openAnimalActions(ui, a);
    return find(ui, t('mk_ownSpots'));
  };

  it('son vrai animal, ou un animal déjà repeint : le bouton est là', () => {
    expect(spots({ isRealPet: true })).toBeTruthy();
    const { a } = setup('dog');
    expect(spots({ look: { ...a.look, isOwnCoat: true } })).toBeTruthy();
  });

  it('un animal acheté, celui d\'un client, un animal de passage : pas de bouton', () => {
    expect(spots()).toBeFalsy();
    expect(spots({ isRealPet: true, client: { ownerName: 'Lina', kind: 'vet' } })).toBeFalsy();
    expect(spots({ isRealPet: true, guest: true })).toBeFalsy();
  });
});

describe('des icônes de la même famille', () => {
  it('chaque tuile a une icône au trait : ni ballon, ni verre de lait en couleurs', () => {
    const drawn = (b) => { const [x] = b.findAll('ba-icon')[0].children; return x.tagName === 'I-ICO' || !!iconName(x.textContent); };
    for (const species of Object.keys(breeds)) {
      const { ui, a } = setup(species, { product: 100 });
      openAnimalActions(ui, a);
      for (const b of buttons(ui)) expect(drawn(b), `${species} : ${label(b)}`).toBe(true);
      openAnimalActivities(ui, a);
      for (const b of buttons(ui)) expect(drawn(b), `${species} : ${label(b)}`).toBe(true);
    }
  });
});
