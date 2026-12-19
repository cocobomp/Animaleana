// Les scènes à photographier, par groupes courts (un navigateur par groupe : il peut se déconnecter après 4 à 6 minutes).

const ATTENTE = 90_000;
const IMAGES_CALMES = 45; // images à laisser passer après un changement (caméra, textures, animations)

/** Attend que la page ait dessiné n images de plus. */
async function images(page, n = IMAGES_CALMES) {
  const fin = await page.evaluate((k) => globalThis.compteurCaptures.total + k, n);
  await page.waitForFunction((k) => globalThis.compteurCaptures.total >= k, fin, { timeout: ATTENTE });
}

/** Attend la ferme : partie lancée, écran de chargement parti, vrais modèles posés. */
async function fermePrete(page) {
  await page.waitForFunction(() => {
    const { game, ui } = globalThis.animaleana ?? {};
    if (!game?.running || !ui.screen.hidden || document.querySelector('.warm-cover')?.checkVisibility()) return false;
    return game.allEntities().every((e) => !e.waitingReal);
  }, null, { timeout: ATTENTE });
  await page.waitForLoadState('networkidle', { timeout: ATTENTE });
  await images(page, 150);
}

/** Attend que les messages du haut soient partis : on voit alors la scène elle-même. */
async function messagesPartis(page) {
  await page.waitForFunction(() => !document.querySelector('#toasts')?.children.length, null, { timeout: ATTENTE });
}

async function ouvrirPartie(page) {
  await page.waitForFunction(() => globalThis.animaleana?.game, null, { timeout: ATTENTE });
  await page.locator('.profile-play').first().click();
  await fermePrete(page);
  // (une proposition de métier peut s'ouvrir à l'arrivée : elle cacherait la scène)
  await page.evaluate(() => globalThis.animaleana.ui.hideModal());
}

/** Ferme tout ce qui est ouvert (soin, fenêtre, panneau) sans rien appliquer. */
async function toutFermer(page) {
  const croix = page.locator('.minigame button[data-escape]:visible, .minigame .close:visible, .mg-close:visible').first();
  if (await croix.count()) await croix.click();
  await page.evaluate(() => {
    const { ui } = globalThis.animaleana;
    ui.hideModal();
    ui.closePanel();
  });
}

async function accueil({ page, capture, garderPartie }) {
  await page.waitForFunction(() => globalThis.animaleana?.game, null, { timeout: ATTENTE });
  await page.waitForLoadState('networkidle', { timeout: ATTENTE });
  await capture('accueil');
  await page.locator('.menu > button.primary.big').click();
  await page.locator('.menu input[type=text]').fill('Alex');
  await page.locator('.mode-card').nth(1).click();
  await capture('creation-partie');
  await page.locator('.menu .row.end button.primary').click();
  await page.locator('.home-picker').waitFor();
  await capture('creation-lieu');
  await page.locator('.home-picker .row.end button.primary').click();
  // « Ta ferme » : un peu de tout (les groupes suivants ajoutent des animaux de toutes les espèces).
  await page.locator('.farm-picker').waitFor();
  await capture('creation-ferme');
  await page.locator('.farm-picker .fk-all').click();
  await page.locator('.farm-picker .fk-go').click();
  await page.locator('.avatar-editor').waitFor();
  await page.waitForLoadState('networkidle', { timeout: ATTENTE });
  await images(page, 90);
  await capture('avatar');
  const choix = page.locator('.av-cards .av-card');
  const onglet = (n) => page.locator('.av-tabs button').nth(n);
  await choix.nth(1).click();
  await images(page, 60);
  await capture('avatar-2');
  await onglet(1).click();
  await page.locator('.av-outfit').nth(1).click();
  await images(page, 60);
  await capture('avatar-tenue');
  await onglet(2).click();
  await page.locator('.av-swatch').nth(1).click();
  await images(page, 30);
  await capture('avatar-couleurs');
  await onglet(3).click();
  await images(page, 60);
  await capture('avatar-visage');
  await onglet(0).click();
  await choix.last().click();
  await images(page, 60);
  await capture('avatar-dessine');
  await choix.first().click();
  await page.locator('.avatar-editor .av-done').click();
  await fermePrete(page);
  await capture('premiers-pas');
  garderPartie(await page.evaluate(() => {
    const { game } = globalThis.animaleana;
    game.save();
    return JSON.parse(localStorage.getItem(`animaleana.profile.${game.profile.id}`));
  }));
}

async function ferme({ page, capture }) {
  await ouvrirPartie(page);
  await capture('ferme');
  await messagesPartis(page);
  // Au bord du paddock, tourné vers les chevaux.
  await page.evaluate(() => {
    const { game } = globalThis.animaleana;
    const chevaux = game.allEntities().filter((e) => e.data?.species === 'horse');
    const cible = chevaux[0].position ?? chevaux[0].root.position;
    const d = 4.5;
    game.player.position.set(cible.x + d, 0, cible.z + d);
    game.player.heading = Math.atan2(-d, -d);
    game.rig.yaw = game.player.heading;
    game.rig.dist = 5;
  });
  await images(page);
  await capture('ferme-chevaux');
  await page.evaluate(() => globalThis.animaleana.game.mgmt.toggle());
  await images(page, 120);
  await capture('vue-ensemble');
  await page.evaluate(() => globalThis.animaleana.game.mgmt.exit());
  await page.waitForFunction(() => !globalThis.animaleana.game.mgmt.active, null, { timeout: ATTENTE });
  await page.evaluate(() => {
    const { game } = globalThis.animaleana;
    game.ride(game.profile.animals[0]);
  });
  await page.waitForFunction(() => globalThis.animaleana.game.player.mount, null, { timeout: ATTENTE });
  await images(page, 120);
  await capture('a-cheval');
  await messagesPartis(page);
  await capture('a-cheval-sans-message');
  await page.evaluate(() => globalThis.animaleana.game.setRideGait('trot'));
  await page.keyboard.down('ArrowUp');
  await images(page, 90);
  await capture('a-cheval-trot');
  await page.keyboard.up('ArrowUp');
}

/** Les vues de la cour : [nom, joueur x, z, cap (radians, 0 = vers +z), distance de la caméra]. */
const VUES_COUR = [
  ['cour-maison', 0, -5, Math.PI, 6.5],
  ['cour-ecurie', -3, -3, -Math.PI / 2, 7],
  ['cour-entree', 4, -5, Math.PI / 2, 7],
  ['cour-arrivee', 11, 0, -Math.PI * 0.62, 7],
];

async function cour({ page, capture }) {
  await ouvrirPartie(page);
  for (const [nom, x, z, cap, dist] of VUES_COUR) {
    await page.evaluate(([px, pz, h, d]) => {
      const { game, ui } = globalThis.animaleana;
      ui.hideModal();
      game.player.position.set(px, 0, pz);
      game.player.heading = h;
      game.rig.yaw = h;
      game.rig.dist = d;
    }, [x, z, cap, dist]);
    await images(page, 90);
    await page.evaluate(() => globalThis.animaleana.ui.hideModal());
    await images(page, 5);
    await capture(nom);
  }
}

async function soins({ page, capture }) {
  await ouvrirPartie(page);
  for (const [nom, espece] of [['soin-cheval', 'horse'], ['soin-chien', 'dog'], ['soin-chat', 'cat']]) {
    await page.evaluate((sp) => {
      const { game, ui } = globalThis.animaleana;
      const a = game.profile.animals.find((x) => x.species === sp);
      Object.assign(a.needs, { grooming: 30, hygiene: 40 });
      ui.careWithGame(a, 'brush');
    }, espece);
    await page.waitForFunction(() => globalThis.animaleana.ui.minigameOpen, null, { timeout: ATTENTE });
    await page.waitForLoadState('networkidle', { timeout: ATTENTE });
    await images(page, 150);
    await capture(nom);
    await toutFermer(page);
    await page.waitForFunction(() => !globalThis.animaleana.ui.minigameOpen, null, { timeout: ATTENTE });
  }
}

async function menus({ page, capture }) {
  await ouvrirPartie(page);
  await messagesPartis(page);
  const MENUS = [
    ['menu-animaux', (ui) => ui.openAnimals()],
    ['menu-fiche-cheval', (ui) => ui.openAnimal(ui.game.profile.animals[0])],
    ['menu-metiers', (ui) => ui.openCareers()],
    ['menu-activites', (ui) => ui.openActivities()],
    ['menu-journal', (ui) => ui.openJournal()],
    ['menu-reglages', (ui) => ui.openSettings()],
    ['menu-ferme', (ui) => ui.openFarm()],
    ['menu-plus', (ui) => ui.openMore()],
  ];
  for (const [nom, ouvrir] of MENUS) {
    await page.evaluate(`(${ouvrir})(globalThis.animaleana.ui)`);
    await images(page);
    await capture(nom);
    await toutFermer(page);
  }
}

export const GROUPES = { accueil, ferme, cour, soins, menus };
