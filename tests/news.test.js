// 🐴 Quoi de neuf ? (src/ui/news.js) : chaque nouveauté a son titre et sa phrase, en français et en anglais.
import { describe, it, expect, beforeAll } from 'vitest';

let i18n;
let news;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  globalThis.location = { protocol: 'https:' }; // (le site : la photo de son animal n'existe que là)
  i18n = await import('../src/i18n.js');
  news = await import('../src/ui/news.js');
});

describe('quoi de neuf', () => {
  it('chaque nouveauté a son titre et sa phrase (FR et EN), et la fenêtre ses textes', () => {
    const { t, setLang } = i18n;
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      for (const k of ['news_title', 'news_intro', 'news_ok']) expect(t(k), `${lang} ${k}`).not.toBe(k);
      for (const n of news.NEWS) {
        expect(t(`news_${n.key}`), `${lang} ${n.key}`).not.toBe(`news_${n.key}`);
        expect(t(`news_${n.key}_d`), `${lang} ${n.key}_d`).not.toBe(`news_${n.key}_d`);
      }
    }
    setLang('fr');
    expect(new Set(news.NEWS.map((n) => n.key)).size).toBe(news.NEWS.length);
  });

  it('🧰 : sa selle et son filet (monté à cru, il n\'a qu\'un filet) ; 🧦 : ce que le jeu fait (la boue sèche au box)', () => {
    const { t, setLang } = i18n;
    setLang('fr');
    expect(t('news_wishTap_d')).toContain('il veut qu\'on lui enlève sa selle et son filet.');
    expect(t('news_legMud_d')).toContain('Au box, la boue sèche ; au pansage, brosse ses jambes de haut en bas.');
    expect(t('news_legMud_d')).not.toContain('laisse sécher');
    setLang('en');
    expect(t('news_wishTap_d')).toContain('they want their saddle and bridle off.');
    expect(t('news_legMud_d')).not.toContain('let it dry');
    setLang('fr');
  });

  it('une nouvelle partie ne la voit pas (elle découvre tout avec son premier cheval) ; c\'est noté', () => {
    const ui = { game: { profile: { animals: [], tutorial: { done: false } } }, showModal: () => { throw new Error('pas de fenêtre'); } };
    expect(news.maybeShowNews(ui)).toBe(false);
    expect(ui.game.profile.newsSeen).toBe(news.NEWS_ID);
    // déjà vue : rien
    const seen = { game: { profile: { animals: [{}], newsSeen: news.NEWS_ID } }, showModal: () => { throw new Error('pas deux fois'); } };
    expect(news.maybeShowNews(seen)).toBe(false);
  });

  it('la fenêtre montre ce qui est venu depuis la dernière liste vue (« cheval8 » : aussi la bulle, le conseil des jambes…)', () => {
    const keys = (seen) => news.freshNews(seen).map((n) => n.key);
    const last = ['friendVisit', 'readyFarm', 'threeHorses'];
    const before = ['brookRide', 'plainWords', 'lighterFarm', 'livingScenery', 'mirrorWater', 'morningMist', 'wholePets', 'petSpots', 'fastStart', 'oneMessage', 'easyRide', 'quiltedSaddle', 'myPet', 'realVoices', 'smoothMount', 'ridersReins', 'steadyView', 'noRobotVoice', 'pictureMenu', 'realMount', 'levelCard', 'tripPhotos', 'realPrints', 'curledUp', 'clearView', 'sharpPhone', 'variedPeople', 'followMe', 'calmView', 'sunnyLeaves', 'whiteRoofs', 'christmas', 'quickOpen', 'closeUp', 'driver', 'crowd', 'sureFeet', 'countryside', 'sphynxSkin', 'town', 'petMarket', 'aliveHerd', 'realTrees', 'realLands', 'realWalk', 'vetTools', 'homeInside', 'careTools', 'careTreats', 'bigTackShop', 'petBeds', 'realHand', 'stableInside', 'careScenery', 'petFaces', 'realSky', 'groundwork', 'western', 'newLight', 'trueShadows', 'droppings'];
    expect(news.NEWS_ID).toBe('cheval42');
    expect(keys('cheval41')).toEqual(last);
    expect(keys('cheval40')).toEqual([...last, ...before.slice(0, 6)]);
    expect(keys('cheval39')).toEqual([...last, ...before.slice(0, 7)]);
    expect(keys('cheval38')).toEqual([...last, ...before.slice(0, 12)]);
    expect(keys('cheval37')).toEqual([...last, ...before.slice(0, 16)]);
    expect(keys('cheval36')).toEqual([...last, ...before.slice(0, 18)]);
    expect(keys('cheval35')).toEqual([...last, ...before.slice(0, 27)]);
    expect(keys('cheval34')).toEqual([...last, ...before.slice(0, 29)]);
    expect(keys('cheval33')).toEqual([...last, ...before.slice(0, 30)]);
    expect(keys('cheval32')).toEqual([...last, ...before.slice(0, 31)]);
    expect(keys('cheval31')).toEqual([...last, ...before.slice(0, 33)]);
    expect(keys('cheval30')).toEqual([...last, ...before.slice(0, 34)]);
    expect(keys('cheval29')).toEqual([...last, ...before.slice(0, 39)]);
    expect(keys('cheval28')).toEqual([...last, ...before.slice(0, 46)]);
    expect(keys('cheval27')).toEqual([...last, ...before.slice(0, 49)]);
    expect(keys('cheval26')).toEqual([...last, ...before.slice(0, 53)]);
    expect(keys('cheval25')).toEqual([...last, ...before.slice(0, 55)]);
    expect(keys('cheval24')).toEqual([...last, ...before.slice(0, 56)]);
    // (plus ancienne, ou jamais vue : au plus les vingt dernières listes)
    const recent = [...last, ...before];
    for (const seen of ['cheval10', 'cheval2', undefined]) expect(keys(seen)).toEqual(recent);
    expect(keys(news.NEWS_ID)).toEqual([]);
  });

  it('au plus six lignes, pas un mur de texte : les nouveautés à jouer d\'abord, puis les retouches de l\'image', () => {
    const keys = (seen) => news.briefNews(news.freshNews(seen)).map((n) => n.key);
    const toPlay = ['friendVisit', 'readyFarm', 'threeHorses', 'brookRide', 'plainWords', 'lighterFarm'];
    for (const seen of [undefined, 'cheval26', 'cheval31', 'cheval35']) expect(keys(seen)).toEqual(toPlay);
    expect(keys('cheval40')).toEqual(['friendVisit', 'readyFarm', 'threeHorses', 'brookRide', 'plainWords', 'lighterFarm']);
    expect(news.MAX_LINES).toBe(6);
  });

  it('🪙 la tirelire, le « Bravo » qui rapporte, les défis du jour et le coffre, en mots d\'enfant (FR et EN)', () => {
    const { t, setLang } = i18n;
    setLang('fr');
    const fr = `${t('news_money')} ${t('news_money_d')}`;
    for (const w of ['tirelire', 'objectif', '★★★', '« Bravo »', '+5 🪙', '2 défis', 'coffre surprise']) expect(fr).toContain(w);
    expect(fr).not.toMatch(/\S[!?:;]/); // (espace avant « ! ? : ; »)
    setLang('en');
    const en = `${t('news_money')} ${t('news_money_d')}`;
    for (const w of ['piggy bank', 'goal', '★★★', '+5 🪙', '2 challenges', 'surprise chest']) expect(en).toContain(w);
    setLang('fr');
  });

  it('une partie restée à « cheval11 » : la fenêtre s\'ouvre une fois, avec les nouveautés des dernières listes', () => {
    // (un tout petit DOM pour h() : src/ui/dom.js)
    class El {
      constructor(tag) { Object.assign(this, { tag, children: [], style: {}, className: '' }); }
      append(c) { this.children.push(c); }
      setAttribute() {}
      addEventListener() {}
    }
    globalThis.Node = El;
    Object.assign(globalThis.document, { createElement: (tag) => new El(tag), createTextNode: (data) => ({ data }) });
    const find = (els, cls) => els.flat(Infinity).map((e) => (e?.className === cls ? e : e?.children && find(e.children, cls))).find(Boolean);
    const shown = [];
    const ui = { game: { profile: { animals: [{}], newsSeen: 'cheval11' } }, showModal: (c) => shown.push(c), hideModal() {} };
    expect(news.maybeShowNews(ui)).toBe(true);
    expect(shown).toHaveLength(1);
    expect(find(shown[0], 'news-list').children).toHaveLength(news.MAX_LINES);
    expect(ui.game.profile.newsSeen).toBe(news.NEWS_ID);
    expect(news.maybeShowNews(ui)).toBe(false);
  });

  it('📷 la photo de son animal et 👋 la visite : annoncées sur le site, pas dans l\'appli des stores (elles n\'y sont pas)', () => {
    const keys = () => news.newsFor(news.freshNews('cheval20')).map((n) => n.key);
    const onSite = keys();
    expect(onSite).toContain('myPet');
    const site = globalThis.location;
    globalThis.location = { protocol: 'capacitor:' };
    expect(keys()).toEqual(onSite.filter((k) => k !== 'myPet' && k !== 'friendVisit'));
    globalThis.location = site;
  });

  it('🐔 les nouveautés de « cheval11 » à « cheval42 » ont leur texte en FR et en EN, et disent où les trouver', () => {
    const { t, setLang } = i18n;
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      for (const k of ['friendVisit', 'readyFarm', 'threeHorses', 'brookRide', 'plainWords', 'lighterFarm', 'livingScenery', 'mirrorWater', 'morningMist', 'wholePets', 'petSpots', 'fastStart', 'oneMessage', 'easyRide', 'quiltedSaddle', 'realVoices', 'smoothMount', 'ridersReins', 'steadyView', 'noRobotVoice', 'pictureMenu', 'realMount', 'levelCard', 'tripPhotos', 'realPrints', 'curledUp', 'clearView', 'sharpPhone', 'variedPeople', 'followMe', 'calmView', 'sunnyLeaves', 'whiteRoofs', 'christmas', 'quickOpen', 'closeUp', 'driver', 'crowd', 'sureFeet', 'countryside', 'sphynxSkin', 'town', 'petMarket', 'aliveHerd', 'realTrees', 'realLands', 'realWalk', 'vetTools', 'homeInside', 'careTools', 'careTreats', 'bigTackShop', 'petBeds', 'realHand', 'stableInside', 'careScenery', 'petFaces', 'realSky', 'groundwork', 'western', 'newLight', 'trueShadows', 'droppings', 'babies', 'blackFur', 'hens', 'lead', 'lessons', 'seasons', 'vet3d', 'family', 'sell', 'people', 'snow', 'yard', 'horseLook', 'petsLook', 'realAvatar', 'realAnimals', 'teens', 'fineHorses', 'truerPets', 'newMenu', 'crossRace', 'photoMode', 'stableProject', 'scenery', 'valley', 'yourFarm', 'newLook', 'neckRope', 'dogFur', 'allFur', 'mix', 'myPet', 'moreBreeds']) {
        expect(t(`news_${k}`)).not.toBe(`news_${k}`);
        expect(t(`news_${k}_d`)).not.toBe(`news_${k}_d`);
      }
    }
    setLang('fr');
  });

  it('« cheval17 » : choisir sa ferme, entrer dans les bâtiments, les animaux du refuge, le joystick à droite', () => {
    const { t, setLang } = i18n;
    setLang('fr');
    const fr = t('news_yourFarm_d');
    for (const w of ['choisis qui tu élèves', 'refuge', 'dans leur box', 'joystick est à droite']) expect(fr).toContain(w);
    setLang('en');
    for (const w of ['choose who you raise', 'shelter', 'joystick is on the right']) expect(t('news_yourFarm_d')).toContain(w);
    setLang('fr');
  });

  it('ferme sans chevaux : pas les nouveautés du cheval ; elles reviennent avec l\'élevage', async () => {
    const { setFarmSpecies } = await import('../src/sim/species.js');
    const keys = (profile) => news.newsFor(news.NEWS, profile).map((n) => n.key);
    const p = { animals: [] };
    setFarmSpecies(['cow']);
    expect(keys(p)).toContain('yourFarm');
    expect(keys(p)).toContain('hens');
    for (const k of ['crossRace', 'stableProject', 'galops', 'saddle', 'lessons']) expect(keys(p), k).not.toContain(k);
    expect(keys({ animals: [{ species: 'horse' }] })).toContain('galops'); // (un cheval est déjà là)
    setFarmSpecies(['cow', 'horse']);
    expect(keys(p)).toHaveLength(news.NEWS.length);
    setFarmSpecies(null);
    expect(keys(null)).toHaveLength(news.NEWS.length);
  });
});
