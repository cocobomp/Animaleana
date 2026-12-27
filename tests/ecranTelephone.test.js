// Écran du téléphone (test de jeu 3) : les pastilles d'état ne cachent plus le nom ni la bulle 💬 d'un animal, ni la
// vue devant le cheval ; à cheval, les messages attendent leur tour à côté des allures ; « Quoi de neuf ? » montre
// toute sa liste ; « Monter » grisé se lit ; « ⭐ Niveau 2 » ne passe plus sous la bulle du guide.
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { RIDE_TIP } from '../src/ui/toastQueue.js';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

// Un tout petit DOM : ce que h() (src/ui/dom.js) et les messages (UI.toast) utilisent.
class FakeNode {}
const classes = () => {
  const s = new Set();
  return {
    set: s,
    add: (...c) => c.forEach((x) => s.add(x)),
    remove: (...c) => c.forEach((x) => s.delete(x)),
    contains: (c) => s.has(c),
    toggle: (c, on = !s.has(c)) => (on ? s.add(c) : s.delete(c), on),
  };
};
class FakeEl extends FakeNode {
  constructor(tag) {
    super();
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.classList = classes();
    this.parent = null;
    this.text = '';
  }
  set className(v) { for (const c of String(v).split(/\s+/).filter(Boolean)) this.classList.add(c); }
  get childNodes() { return this.children; }
  get parentNode() { return this.parent; }
  get firstChild() { return this.children[0] ?? null; }
  get lastChild() { return this.children.at(-1) ?? null; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  append(...xs) {
    for (const x of xs) {
      x.remove?.();
      x.parent = this;
      this.children.push(x);
    }
  }
  replaceChildren(...xs) {
    for (const c of this.children) c.parent = null;
    this.children = [];
    this.append(...xs);
  }
  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  setAttribute() {}
  addEventListener() {}
}
class FakeText extends FakeNode {
  constructor(s) { super(); this.textContent = s; }
}

let UI;
let labelsUnder;
const saved = {};
beforeAll(async () => {
  for (const k of ['document', 'window', 'Node']) saved[k] = globalThis[k];
  globalThis.Node = FakeNode;
  globalThis.document = { createElement: (tag) => new FakeEl(tag), createTextNode: (s) => new FakeText(s), body: { classList: classes() }, documentElement: { lang: 'fr' } };
  globalThis.window = { innerWidth: 390, innerHeight: 844 };
  ({ UI, labelsUnder } = await import('../src/ui/UI.js'));
}, 60000); // importer UI.js (et tout ce qu'il tire) peut être lent quand toute la suite tourne
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});

describe('pastilles d\'état et noms des animaux (P1)', () => {
  // la pastille « 🧭 Des visiteurs t'attendent » mesurée sur un téléphone (390 × 844)
  const box = { left: 22, right: 380, top: 210, bottom: 318, height: 108 };
  const label = (y, more = {}) => ({ x: 191, y, w: 86, wish: false, near: true, ...more });

  it('Praline à 5 m : son nom tombe sous la pastille', () => {
    expect(labelsUnder(box, [label(230)])).toBe(true);
  });

  it('plus bas ou plus haut que la pastille : rien à faire', () => {
    expect(labelsUnder(box, [label(400)])).toBe(false);
    expect(labelsUnder(box, [label(150)])).toBe(false);
  });

  it('son nom juste au-dessus, mais sa bulle 💬 pend dans la pastille', () => {
    expect(labelsUnder(box, [label(190)])).toBe(false);
    expect(labelsUnder(box, [label(190, { wish: true })])).toBe(true);
  });

  it('un animal loin (plus de 10 m, nom pâli) ne fait pas pâlir les pastilles', () => {
    expect(labelsUnder(box, [label(230, { near: false })])).toBe(false);
  });

  it('à côté de la pastille (une pastille étroite, à droite) : rien', () => {
    expect(labelsUnder({ left: 250, right: 380, top: 210, bottom: 260, height: 50 }, [label(230, { x: 120, w: 80 })])).toBe(false);
  });

  it('pas de pastille (ou cachée, hauteur 0) : rien', () => {
    expect(labelsUnder(null, [label(230)])).toBe(false);
    expect(labelsUnder({ left: 0, right: 390, top: 210, bottom: 210, height: 0 }, [label(210)])).toBe(false);
  });

  it('au bord : une fois en transparence, il en faut un peu plus pour revenir (pas de clignotement)', () => {
    const edge = label(360); // (la zone de son nom commence 4 px sous la pastille : y − 38 = 322)
    expect(labelsUnder(box, [edge])).toBe(false);
    expect(labelsUnder(box, [edge], 12)).toBe(true);
  });

  const fakeBar = (box, ride) => {
    const ui = { statusBar: new FakeEl('div'), statusBox: box, game: { rig: { ride } } };
    ui.dodgeStatus = UI.prototype.dodgeStatus.bind(ui);
    return ui;
  };

  it('le nom dessous : pastilles en transparence (.under), puis de retour quand il s\'en va', () => {
    const ui = fakeBar(box, 0);
    ui.dodgeStatus([label(230)]);
    expect(ui.statusBar.classList.contains('under')).toBe(true);
    ui.dodgeStatus([label(500)]);
    expect(ui.statusBar.classList.contains('under')).toBe(false);
  });

  it('à cheval sur un écran en hauteur (caméra de côté) : la vue devant le cheval passe (.ahead)', () => {
    const ui = fakeBar(box, 1);
    ui.dodgeStatus([]);
    expect(ui.statusBar.classList.contains('ahead')).toBe(true);
    // (ordinateur : les pastilles sont en bas, rien à faire ; à pied non plus)
    const low = fakeBar({ left: 400, right: 800, top: 650, bottom: 700, height: 50 }, 1);
    low.dodgeStatus([]);
    expect(low.statusBar.classList.contains('ahead')).toBe(false);
    const foot = fakeBar(box, 0);
    foot.dodgeStatus([]);
    expect(foot.statusBar.classList.contains('ahead')).toBe(false);
  });

  it('le suivi de quête aussi : Praline à 8 m, son nom dessous ; il s\'efface, puis revient (sa place : tutorial.trackerBox)', () => {
    const tracker = { left: 140, right: 382, top: 156, bottom: 204 }; // (mesuré à 390 × 844 ; placeTracker ne garde pas height)
    const praline = label(211); // (son nom de y 173 à 217)
    expect(labelsUnder(tracker, [praline])).toBe(true);
    const ui = fakeBar(null, 0);
    ui.tutorial = { tracker: new FakeEl('div'), trackerBox: tracker };
    const faded = () => ui.tutorial.tracker.classList.contains('under');
    ui.dodgeStatus([praline]);
    expect(faded()).toBe(true);
    ui.dodgeStatus([label(500)]);
    expect(faded()).toBe(false);
    ui.tutorial.trackerBox = null; // (caché : pas de quête, une fiche ouverte…)
    ui.dodgeStatus([praline]);
    expect(faded()).toBe(false);
  });

  it('CSS : effacées tout à fait, on touche le nom', () => {
    expect(css).toMatch(/#status-bar\.under \{ pointer-events: none; \}/);
    expect(css).toMatch(/#status-bar:is\(\.under, \.ahead\) > \.status-chip \{ opacity: 0; pointer-events: none; \}/);
    expect(css).toMatch(/#quest-tracker\.under \{ opacity: 0; pointer-events: none; \}/);
  });
});

describe('une seule pastille à la fois', () => {
  const chipsUi = ({ mount = null, waiting = [] } = {}) => {
    const game = {
      player: { mount }, profile: {}, animalsHere: () => [], herding: {},
      trailGuide: { statusChips: (chip) => waiting.map(([text, label]) => chip(text, label)) },
    };
    return Object.assign(Object.create(UI.prototype), { game, statusBar: new FakeEl('div') });
  };
  const texts = (ui) => ui.statusBar.children.map((c) => c.children.map((x) => x.textContent));
  const TWO = [["Des visiteurs t'attendent", 'Parler'], ['Un orage arrive', 'Voir']];

  it('la plus pressée d\'abord, et « +1 » qui montre la suivante', () => {
    const ui = chipsUi({ waiting: TWO });
    ui.renderStatus();
    expect(texts(ui)).toEqual([["Des visiteurs t'attendent", 'Parler', '+1']]);
  });

  it('en selle aussi : ce qui attend reste visible, et « Tu montes… » n\'en prend plus la place', () => {
    const ui = chipsUi({ mount: { data: { name: 'Tempête', sex: 'f' } }, waiting: TWO.slice(0, 1) });
    ui.renderStatus();
    expect(texts(ui)).toEqual([["Des visiteurs t'attendent", 'Parler']]);
  });
});

describe('à cheval, les messages attendent leur tour (P6)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.classList.set.clear();
    window.innerWidth = 390;
    window.innerHeight = 844;
  });
  afterEach(() => vi.useRealTimers());

  const fakeUi = () => {
    const ui = { toasts: new FakeEl('div') };
    for (const k of ['toast', 'showToast', 'addToastLine', 'toastTimers', 'nextToast', 'dropToasts']) ui[k] = UI.prototype[k];
    return ui;
  };
  const visible = (ui) => ui.toasts.children.filter((x) => !x.classList.contains('out')).map((x) => x.textContent);

  it('à pied, sur un grand écran aussi : un seul à la fois, le plus important d\'abord', () => {
    window.innerWidth = 1280;
    window.innerHeight = 720;
    const ui = fakeUi();
    for (let i = 1; i <= 3; i++) ui.toast(`m${i}`, 3200);
    ui.toast('⭐ Chapitre réussi', 3200, { rank: 'alert' });
    const seen = [];
    for (let k = 0; k < 4; k++) {
      expect(visible(ui)).toHaveLength(1);
      seen.push(visible(ui)[0]);
      vi.advanceTimersByTime(3200);
    }
    expect(seen).toEqual(['m1', '⭐ Chapitre réussi', 'm2', 'm3']);
  });

  it('à cheval : un seul à la fois, les suivants viennent quand un message s\'en va ; aucun perdu', () => {
    document.body.classList.add('riding');
    const ui = fakeUi();
    const seen = new Set();
    const look = () => visible(ui).forEach((x) => seen.add(x));
    for (let i = 1; i <= 5; i++) ui.toast(`m${i}`, 3200);
    look();
    expect(visible(ui)).toEqual(['m1']);
    expect(ui.toastWait.length).toBe(4);
    for (let k = 0; k < 6; k++) {
      vi.advanceTimersByTime(3200);
      look();
      expect(visible(ui).length).toBeLessThanOrEqual(1);
    }
    expect([...seen]).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    expect(ui.toastWait.length).toBe(0);
  });

  it('un message long qui attend ne reste pas plus de 5 s (la file avance)', () => {
    document.body.classList.add('riding');
    const ui = fakeUi();
    ui.toast('a', 9000);
    ui.toast('b', 9000);
    ui.toast('c', 9000);
    expect(ui.toastWait[0][1]).toBe(5000);
  });

  it('une avalanche : les plus anciens en attente partent (quatre au plus en attente)', () => {
    document.body.classList.add('riding');
    const ui = fakeUi();
    for (let i = 1; i <= 8; i++) ui.toast(`m${i}`);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['m5', 'm6', 'm7', 'm8']);
  });

  it.each(['town-ride', 'trip-report'])('en route vers la ville, fiche d\'arrivée d\'un voyage (%s) : les messages attendent la fin, aucun perdu', (mode) => {
    document.body.classList.add(mode);
    const ui = fakeUi();
    ui.toast('m1');
    expect(visible(ui)).toEqual([]);
    document.body.classList.remove(mode);
    ui.nextToast();
    expect(visible(ui)).toEqual(['m1']);
  });

  it('on descend : « Un tronc devant ! » s\'en va, à l\'écran comme dans la file ; le suivant vient tout de suite', () => {
    document.body.classList.add('riding');
    const ui = fakeUi();
    ui.toast('⤴️ Un tronc devant !', 7000, { now: true, ...RIDE_TIP });
    ui.toast('Un souvenir avec Ténor');
    ui.toast('En selle sur Ténor.', 3200, RIDE_TIP);
    document.body.classList.remove('riding');
    ui.dropToasts((opts) => opts.isRiding); // (UI.updateGaitPad)
    expect(visible(ui)).toEqual(['Un souvenir avec Ténor']);
    expect(ui.toastWait).toEqual([]);
  });

  it('un message qui ne tient pas sous la carte affichée attend ; une alerte prend sa place', () => {
    const ui = fakeUi();
    const asked = [];
    ui.tutorial = { hasNoRoomFor: (el, isUrgent) => { asked.push([el.textContent, isUrgent]); return !isUrgent; } };
    ui.toast('Un souvenir avec Ténor');
    expect(visible(ui)).toEqual([]);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['Un souvenir avec Ténor']);
    ui.toast('Ténor est malade', 4000, { rank: 'alert' });
    expect(visible(ui)).toEqual(['Ténor est malade']);
    expect(asked).toEqual([['Un souvenir avec Ténor', false], ['Ténor est malade', true]]);
  });

  it('la réponse à un toucher n\'attend pas les messages d\'avant ; celui qu\'on n\'a pas eu le temps de lire revient', () => {
    const ui = fakeUi();
    const touch = () => { ui.lastTap = { from: Date.now(), at: Date.now() }; vi.advanceTimersByTime(50); };
    ui.toast('Un souvenir avec Tempête', 6000);
    ui.toast('Zoé arrive', 6000);
    vi.advanceTimersByTime(1000);
    touch();
    ui.toast('Le jeu est en pause');
    expect(visible(ui)).toEqual(['Le jeu est en pause']);
    ui.toast('Il n\'a plus faim'); // (le même toucher : à son tour)
    expect(visible(ui)).toEqual(['Le jeu est en pause']);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['Zoé arrive', 'Un souvenir avec Tempête', 'Il n\'a plus faim']);
    vi.advanceTimersByTime(3200);
    expect(visible(ui)).toEqual(['Zoé arrive']);
    vi.advanceTimersByTime(2000); // (lu)
    touch();
    ui.toast('Le jeu est en pause');
    expect(visible(ui)).toEqual(['Le jeu est en pause']);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['Un souvenir avec Tempête', 'Il n\'a plus faim']);
  });

  it('touché deux fois : la même réponse, une seule fois', () => {
    const ui = fakeUi();
    for (let i = 0; i < 2; i++) {
      ui.lastTap = { from: Date.now(), at: Date.now() };
      vi.advanceTimersByTime(20);
      ui.toast('Le jeu est en pause');
      vi.advanceTimersByTime(300);
    }
    expect(visible(ui)).toEqual(['Le jeu est en pause']);
    expect(ui.toastWait ?? []).toEqual([]);
  });

  it('une carte ne laisse pas la place : la réponse à un toucher passe quand même, une nouvelle attend', () => {
    const ui = fakeUi();
    ui.tutorial = { hasNoRoomFor: (el, isUrgent) => !isUrgent };
    ui.toast('Un souvenir avec Tempête');
    expect(visible(ui)).toEqual([]);
    ui.lastTap = { from: Date.now(), at: Date.now() };
    ui.toast('Il faut un filet');
    expect(visible(ui)).toEqual(['Il faut un filet']);
  });

  it('téléphone en portrait ou en paysage, ordinateur : un seul à la fois, les autres à leur tour', () => {
    document.body.classList.add('riding');
    for (const [w, hgt] of [[375, 667], [390, 760], [844, 390], [667, 375], [1280, 720]]) {
      window.innerWidth = w;
      window.innerHeight = hgt;
      const ui = fakeUi();
      const seen = [];
      for (let i = 1; i <= 3; i++) ui.toast(`m${i}`, 3200);
      for (let k = 0; k < 4; k++) {
        expect(visible(ui).length).toBeLessThanOrEqual(1);
        visible(ui).forEach((x) => seen.includes(x) || seen.push(x));
        vi.advanceTimersByTime(3200);
      }
      expect(seen).toEqual(['m1', 'm2', 'm3']);
    }
  });

  it('le conseil de ⤴️ Sauter (opts.now) n\'attend pas : le tronc serait passé ; le plus ancien message s\'efface', () => {
    document.body.classList.add('riding');
    window.innerHeight = 667;
    const ui = fakeUi();
    ui.toast('fj_where', 7000);
    ui.toast('quête', 4000);
    ui.toast('fj_tip', 7000, { now: true });
    // (ôté tout de suite : le conseil prend sa place en haut, pas en dessous d'un message qui s'efface)
    expect(ui.toasts.children.map((x) => x.textContent)).toEqual(['fj_tip']);
    expect(ui.toastWait.map((x) => x[0])).toEqual(['quête']);
    vi.advanceTimersByTime(7000); // (le conseil s'en va : la quête vient à son tour)
    expect(visible(ui)).toEqual(['quête']);
  });

  it('CSS : au téléphone en selle, les messages se rangent à gauche des allures (portrait), au milieu (paysage)', () => {
    expect(css).toMatch(/@media \(pointer: coarse\) and \(max-width: 640px\) \{\s*body\.riding #toasts \{ left: calc\(12px \+ var\(--safe-l\)\); transform: none; width: calc\(100vw - 104px/);
    expect(css).toMatch(/@media \(pointer: coarse\) and \(max-height: 480px\) and \(min-width: 641px\) \{\s*body\.riding #toasts \{ left: calc\(182px \+ var\(--safe-l\)\); right: calc\(304px \+ var\(--safe-r\)\); width: auto; \}/);
    // (les allures : 56 px + 6 px de chaque côté, à 14 px du bord → 104 px laissent 10 px d'écart)
    expect(css).toMatch(/#gait-pad \{ left: auto; right: calc\(14px \+ var\(--safe-r\)\);[^}]*\}/);
    expect(css).toMatch(/\.gait-btn \{ width: 56px; height: 56px;/);
  });

  it('CSS : ⤴️ Sauter / ⬆️ Debout en bas, entre 🎥 et le joystick : rien sur le cheval, à droite comme à gauche', () => {
    const [, side, size] = css.match(/#jump-btn, #praise-btn \{ left: auto; right: calc\((\d+)px \+ var\(--safe-r\)\); bottom: calc\(12px[^}]*width: (\d+)px;/).map(Number);
    const pad = +css.match(/#touch-pad \{[^}]*bottom: calc\((\d+)px/)[1];
    expect(12 + size).toBeLessThan(pad); // (sous les boutons de vue)
    expect(size).toBeGreaterThanOrEqual(64);
    expect(side).toBeGreaterThan(14 + 54 + 8); // (🎥 : 54 px à 14 px du bord)
    const narrow = 360 - 20 - 130; // (le joystick des téléphones étroits)
    expect(side + size).toBeLessThan(narrow);
    const hand = readFileSync(new URL('../src/ui/handedness.css', import.meta.url), 'utf8');
    expect(hand).toContain(`:is(#post-btn, #jump-btn, #praise-btn) { right: auto; left: calc(${side}px + var(--safe-l)); }`);
    // (colonnes étroites, petit écran et paysage : texte un peu plus petit, « Tu montes… » ne descend plus sur ⬇️ Descendre)
    for (const q of ['\\(max-width: 640px\\) and \\(max-height: 760px\\)', '\\(max-height: 480px\\) and \\(min-width: 641px\\)']) {
      expect(css).toMatch(new RegExp(`@media \\(pointer: coarse\\) and ${q} \\{(?:\\s*body\\.riding #toasts \\{[^}]*\\})?\\s*body\\.riding #toasts \\.toast \\{ font-size: var\\(--fs-xs\\);`));
    }
  });

  it('CSS paysage (test de jeu 4) : ⤴️ / 🤚 / ⬆️ par-dessus les pastilles d\'état ; « Ta balade » jamais sur le bouton vert', () => {
    const z = (re) => +css.match(re)[1];
    const bar = z(/#status-bar \{[^}]*z-index: (\d+);/);
    const ride = z(/@media \(pointer: coarse\) and \(max-height: 480px\) \{[^}]*#post-btn, #jump-btn, #praise-btn \{ right: calc\(84px[^}]*z-index: (\d+); \}/);
    expect(ride).toBeGreaterThan(bar);
    expect(ride).toBeLessThan(z(/#tuto-bubble \{[^}]*z-index: (\d+);/)); // (la bulle du guide, une fenêtre, restent dessus)
    // (la carte : en haut, comme les autres, placée par src/ui/topStack.js ; courte : 🧰 est déjà sur le gros bouton vert)
    const top = readFileSync(new URL('../src/ui/topStack.css', import.meta.url), 'utf8');
    expect(top).toMatch(/\.ride-card \{ bottom: auto;/);
    expect(top).toMatch(/\.ride-card :is\(\.rc-goal, \.rc-day, \.rc-untack\)[^{]*\{ display: none; \}/);
  });
});

describe('« ⭐ Niveau 2 » et la bulle du guide (P6, tutoriel)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const fakeUi = (bubbleShown) => {
    const shown = [];
    const ui = {
      panel: { title: '🐾 Refuge' }, modalOpen: false,
      panelEl: Object.assign(new FakeEl('aside'), { style: {} }),
      tutorial: { bubble: { hidden: !bubbleShown } },
      game: { running: true, activities: { active: null }, input: {} },
      toast: (msg) => shown.push(['toast', msg]),
      levelCard: (level) => shown.push(['card', level]),
    };
    for (const k of ['levelUp', 'flushLevelUps', 'closePanel', 'leavePanel']) ui[k] = UI.prototype[k].bind(ui);
    return { ui, shown };
  };

  it('téléphone, le refuge ouvert sous la bulle du guide : il attend, puis vient en grand quand on ferme', () => {
    window.innerWidth = 390;
    const { ui, shown } = fakeUi(true);
    ui.levelUp(2);
    vi.advanceTimersByTime(5000);
    expect(shown).toEqual([]);
    expect(ui.levelQueue.length).toBe(1);
    ui.closePanel(); // (le ✕ que le guide montre)
    vi.advanceTimersByTime(400);
    expect(shown).toEqual([['card', 2]]);
  });

  it('fermer un panneau sans rien en attente : pas d\'annonce', () => {
    const { ui, shown } = fakeUi(true);
    ui.closePanel();
    vi.advanceTimersByTime(1000);
    expect(shown).toEqual([]);
  });

  it('sans la bulle du guide, en paysage ou sur un ordinateur (les messages passent sous la bulle) : une bulle tout de suite', () => {
    window.innerWidth = 390;
    const a = fakeUi(false);
    a.ui.levelUp(2);
    vi.advanceTimersByTime(1200);
    expect(a.shown.map((s) => s[0])).toEqual(['toast']);
    for (const w of [844, 1280]) {
      window.innerWidth = w;
      const b = fakeUi(true);
      b.ui.levelUp(2);
      vi.advanceTimersByTime(1200);
      expect(b.shown.map((s) => s[0])).toEqual(['toast']);
    }
    window.innerWidth = 390;
  });
});

describe('« Quoi de neuf ? » et « Monter » grisé (P8, P9)', () => {
  it('dans la fenêtre, la liste ne défile plus toute seule (c\'est la fenêtre qui défile) ; l\'Aide garde la sienne', () => {
    expect(css).toMatch(/\.modal-box > \.news-list \{ max-height: none; overflow: visible; \}/);
    expect(css).toMatch(/\.news-list \{[^}]*max-height: 52vh; overflow-y: auto; \}/);
  });

  it('une action principale grisée garde un texte sombre (blanc sur beige, « Monter » ne se lisait pas)', () => {
    expect(css).toMatch(/\.big-action\.off\.primary \{ color: var\(--ink\); \}/);
    expect(css).toMatch(/\.big-action\.off\.primary small \{ color: var\(--muted\); \}/);
    // (après les règles qu'elles corrigent : même poids ou plus, et plus bas dans le fichier)
    expect(css.indexOf('.big-action.off.primary {')).toBeGreaterThan(css.indexOf('.big-action.primary small {'));
    expect(css.indexOf('.big-action.off.primary {')).toBeGreaterThan(css.indexOf('button.primary {'));
  });
});
