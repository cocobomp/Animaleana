// Menus d'actions qui apparaissent quand on touche un bâtiment ou un animal :
// de gros boutons faciles pour les enfants, avec la raison quand une action est impossible.

import { h, isPhone } from './dom.js';
import { t, ta, hourParams } from '../i18n.js';
import { SPECIES, speciesAvailable, CORE_SPECIES, coreShown } from '../sim/species.js';
import { canRide } from '../sim/animal.js';
import { CALL } from '../sim/horseCall.js'; // 📣 (trop près : pas besoin de l'appeler)
import { canProduce } from '../sim/farm.js';
import { canLeash, owned, inUse, freeSaddle } from '../sim/gear.js';
import { eligibility, knownTricks } from '../sim/activities.js';
import { vaultBlock } from '../sim/vaulting.js'; // 🤸 voltige
import { TOOLS } from '../sim/tools.js';
import { isSandbox } from '../sim/profile.js';

const canLeashNow = (a) => canLeash(a) || (a.following && a.leashed);
import { speciesName, speciesList } from './names.js';
import { CARE, NEEDS, happiness } from '../sim/animal.js';
import { needIcon } from './UI.js'; // (🌾 la faim d'un cheval)
import { bar } from './dom.js';
import { horseBoxItems } from './facilitiesPanel.js';
import { activityRuns, openActivities } from './activities.js';
import { isTrainingClient, nextProblem, canSession, PROBLEMS } from '../sim/dogTrainer.js'; // éducateur canin
import { wishFirst, WISH_ACTION } from '../sim/horseWish.js'; // 🧼 ce qu'il demande, en premier
import { petBedButton } from './petBed.js'; // 🧺 choisir son panier
import { leadItem, sideSaddleItem, rideLabel, miniNote, isMiniPony } from './leadActions.js'; // 🐴 licol, 👒 amazone, poneys miniatures
import { birthItem } from './babiesSheet.js'; // 🍼 l'heure de la naissance
import { openPhotoPet } from './photoPet.js'; // 📷 son vrai animal, d'après une photo
import { canFixCoat } from '../sim/ownPet.js';
import { fixPet } from './openPetMaker.js'; // 🎨 corriger ses taches
import { openAnimalMenu, openTiles, pressItem, queueItem } from './animalMenu.js'; // 📱 au téléphone : de grosses tuiles, sans calculs

/** Nom d'un soin pour cet animal : « Curer le box » (cheval), « Panser » (brosser un cheval)… */
const careLabel = (a, x) => (x === 'clean' || (x === 'brush' && a.species === 'horse') ? t(`act_${a.species}_${x}`) : t(`act_${x}`));

const BUILDING_ICON = { petshop: '🛒', tackroom: '🏇', pethouse: '🐾', stable: '🐴', paddock: '🌾', kennel: '🐶', hutch: '🐰', pen: '🐑', house: '🏠', lodge: '🛏️', refuge: '🐾', vet: '🩺', jobs: '📋', showground: '🏆' };

export function sheet(ui, title, subtitle, items, header = null, live = false) {
  ui.openPanel({
    title,
    kind: 'actions',
    live,
    render: () => [
      subtitle ? h('p', { class: 'note' }, subtitle) : null,
      header ? header() : null,
      h('div', { class: 'action-sheet' }, items().map((it) => h('div', { class: 'ba-wrap' }, h('button', {
        class: `big-action ${it.enabled === false ? 'off' : ''} ${it.primary ? 'primary' : ''} ${it.cls ?? ''}`,
        onClick: () => pressItem(ui, it),
      }, h('span', { class: 'ba-icon' }, it.icon), h('span', { class: 'ba-text' }, h('b', {}, it.label),
        it.enabled === false && it.why ? h('small', {}, it.why) : it.effect ? h('small', { class: 'effect' }, it.effect) : null)),
      // 📝 : ajouter cette action à « Ma liste de tâches »
      it.queue ? h('button', {
        class: 'ba-queue',
        title: t('addToTasks'),
        'aria-label': t('addToTasks'),
        onClick: (e) => { e.stopPropagation(); queueItem(ui, it); },
      }, '📝') : null))),
    ],
  });
}

export function openBuilding(ui, kind) {
  if (kind === 'tackroom') return ui.openTack(); // la boutique tout de suite (entrer, nettoyer : en bas de son accueil)
  const g = ui.game;
  const home = g.isHome;
  const name = kind === 'refuge' && !home ? t('bld_breeder') : t(`bld_${kind}`);
  const close = () => ui.closePanel();
  const run = {
    checkHorses: () => g.checkHorses(),
    storeHorses: () => { g.sendHorses('box'); close(); }, // chacun dans son box
    outHorses: () => { g.sendHorses('field'); close(); },
    hayHorses: () => ui.groupCareWithGame((a) => a.species === 'horse', 'feed'),
    waterHorses: () => ui.groupCareWithGame((a) => a.species === 'horse', 'water'),
    brushHorses: () => ui.groupCareWithGame((a) => a.species === 'horse', 'brush'),
    cleanStalls: () => {
      const n = g.cleanZone('paddock');
      if (n) ui.toast(t('scoopedN', { n }));
      ui.groupCareWithGame((a) => a.species === 'horse', 'clean');
    },
    cleanPen: () => { ui.toast(t('scoopedN', { n: g.cleanZone('pen') })); ui.renderPanel(); },
    outFlock: () => { close(); g.moveFlock('field'); },
    inFlock: () => { close(); g.moveFlock('pen'); },
    leadIn: () => { close(); g.leadFlock('pen'); },
    leadOut: () => { close(); g.leadFlock('field'); },
    hayFlock: () => ui.groupCareWithGame((a) => SPECIES[a.species].livestock, 'feed'),
    waterFlock: () => ui.groupCareWithGame((a) => SPECIES[a.species].livestock, 'water'),
    milkAll: () => g.groupCollect('milk'),
    shearAll: () => g.groupCollect('shear'),
    horsesToPaddock: () => { g.sendHorses('paddock'); close(); },
    dogHorsesIn: () => { close(); g.horseRoundup.start('in'); }, // 🐕 (src/game/HorseRoundup.js)
    dogHorsesOut: () => { close(); g.horseRoundup.start('out'); },
    hayPaddock: () => ui.groupCareWithGame((a) => a.species === 'horse', 'feed'),
    cleanPaddock: () => { ui.toast(t('scoopedN', { n: g.cleanZone('paddock') })); ui.renderPanel(); },
    feedDogs: () => ui.groupCareWithGame((a) => a.species === 'dog', 'feed'),
    waterDogs: () => ui.groupCareWithGame((a) => a.species === 'dog', 'water'),
    feedRabbits: () => ui.groupCareWithGame((a) => a.species === 'rabbit', 'feed'),
    cleanHutch: () => ui.groupCareWithGame((a) => a.species === 'rabbit', 'clean'),
    farm: () => ui.openFarm(),
    moveCore: () => { close(); g.mgmt.build.moveCore(kind); }, // vue d'ensemble : déplacer cette installation
    // Vue construction, cet enclos (ou l'écurie) déjà choisi : il n'y a plus qu'à tirer les poignées.
    resizeCore: () => { close(); g.mgmt.openBuild(); g.mgmt.construct.select({ kind: 'core', id: kind }); },
    extendStable: () => { close(); g.mgmt.openBuild(); g.mgmt.construct.select({ kind: 'stable' }); },
    tack: () => ui.openTack(),
    cleanTack: () => ui.choreWithGame('tack').then((q) => { if (q !== null) g.cleanTack(); ui.renderPanel(); }),
    // Maison des animaux
    storePets: () => { g.housePets(true); close(); },
    outPets: () => { g.housePets(false); close(); },
    cleanPetHouse: () => ui.choreWithGame('pethouse').then((q) => { if (q !== null) g.cleanPetHouse(); ui.renderPanel(); }),
    sleep: () => { close(); g.sleep(); },
    feedPets: () => ui.groupCareWithGame((a) => ['dog', 'cat', 'rabbit'].includes(a.species), 'feed'),
    avatar: () => { close(); ui.showAvatarEditor(g.profile, () => ui.clearScreen()); },
    adopt: () => ui.openAdoption(),
    shop: () => ui.openShop(),
    photoPet: () => openPhotoPet(ui),
    vet: () => ui.openVetClinic(),
    vetSchool: () => ui.openVetSchool(), // 🎓 école vétérinaire
    galops: () => ui.openGalops(), // 🎓 les Galops
    jobs: () => ui.openJobs(),
    // Bâtiments à entretenir (src/ui/facilitiesPanel.js)
    facPaddock: () => { g.sendHorses('paddock'); close(); },
    facEnter: () => { close(); g.interiors.enter(kind); },
    facManage: () => ui.openFacility(kind),
    dogTrainer: () => ui.openDogTrainer(), // carnet de l'éducateur canin (niche)
    ...activityRuns(ui), // activités : terrain de concours
  };
  // Maison des animaux : qui dort dans quel coin. Clapier ou bergerie qui ne sert pas encore (ni lapin, ni
  // troupeau possible : src/sim/species.js) : le petit mot « D'autres animaux arrivent bientôt ! » à la place.
  const idle = !!CORE_SPECIES[kind] && !coreShown(g.profile, kind);
  const header = kind === 'pethouse' ? () => petHouseList(ui) : idle ? () => h('p', { class: 'note more-soon' }, t('moreSoon')) : null;
  sheet(ui, `${BUILDING_ICON[kind]} ${name}`, idle ? null : t(`bldd_${kind}`), () => g.buildingActions(kind).filter((a) => run[a.id] !== null).map((a) => ({
    icon: a.icon,
    label: t(`do_${a.id}`),
    enabled: a.enabled,
    why: a.reason ? t(`why_${a.reason}`, hourParams(a.params)) : '',
    run: run[a.id],
    queue: ['farm', 'tack', 'avatar', 'adopt', 'shop', 'photoPet', 'vet', 'vetSchool', 'galops', 'jobs', 'sleep', 'dogTrainer'].includes(a.id) ? null : {
      label: `${t(`do_${a.id}`)} (${name})`,
      icon: a.icon,
      target: () => g.buildingSpot(kind),
      radius: 1.5,
      auto: () => run[a.id](),
      manual: () => { ui.openBuilding(kind); },
    },
    free: ['farm', 'tack', 'avatar', 'adopt', 'shop', 'photoPet', 'checkHorses', 'vetSchool', 'galops', 'dogTrainer'].includes(a.id), // possible même en pause
  })), header, kind === 'pethouse');
}

/** Les coins de la maison des animaux : un panier par chien, chat ou lapin. */
function petHouseList(ui) {
  const g = ui.game;
  const pets = g.animalsHere().filter((a) => ['dog', 'cat', 'rabbit'].includes(a.species));
  // (« Adopte un chien ! » : seulement les espèces proposées, ou déjà à la ferme)
  if (!pets.length) return h('p', { class: 'note' }, t('ph_empty', { who: speciesList(['dog', 'cat', 'rabbit'].filter((sid) => speciesAvailable(g.profile, sid)), { one: true, or: true }) }));
  return h('div', { class: 'ph-list' }, pets.map((a, i) => {
    const e = g.entities.get(a.id);
    const where = !a.housed ? t('ph_outside') : e?.inside ? (e.sleeping ? t('ph_sleeping') : t('ph_inside')) : t('ph_coming');
    return h('div', { class: `ph-row ${a.housed ? 'in' : ''}` },
      h('span', { class: 'ph-spot' }, `${i + 1}`),
      h('span', { class: 'ph-emoji' }, SPECIES[a.species].emoji),
      h('b', {}, a.name),
      h('small', {}, where),
      petBedButton(ui, a));
  }));
}

/** Les soins courants d'un animal, en boutons de menu. */
function careItems(ui, a) {
  const g = ui.game;
  const icons = {
    feed: a.species === 'horse' ? '🌾' : '🍖', // (le foin, comme sa bulle)
    water: '💧', brush: '🧽', wash: '🧼', clean: '🧹', pet: '🤚', treat: '🍪', play: '⚽',
  };
  const acts = ['feed', 'water', 'pet', 'brush', 'play', 'wash', 'clean', 'treat'].filter((x) => SPECIES[a.species].actions.includes(x));
  return acts.map((x) => {
    const allowed = g.animalActionAllowed(a, x);
    return {
      act: x,
      icon: icons[x],
      label: careLabel(a, x),
      enabled: allowed.ok,
      why: allowed.ok ? '' : ta(`why_${allowed.reason}`, a),
      effect: effectText(x, a),
      run: () => ui.careWithGame(a, x),
      queue: {
        label: `${careLabel(a, x)} · ${a.name}`,
        icon: icons[x],
        target: () => g.entities.get(a.id)?.position ?? null,
        radius: 1.8,
        auto: () => g.autoCare(a, x),
        manual: () => ui.careWithGame(a, x),
      },
    };
  });
}

/** 📱 « Ajouter à ma liste » (la fiche au téléphone) : quel soin noter ? */
export function openTaskPicker(ui, a) {
  const items = () => careItems(ui, a).map((it) => ({ ...it, enabled: true })); // (il dort : on peut le noter pour plus tard)
  openTiles(ui, { title: `📝 ${t('addToTasks')} · ${a.name}`, items, press: (it) => queueItem(ui, it) });
}

/** Menu rapide d'un animal touché : les soins les plus courants + « Plus… » pour la fiche complète. */
export function openAnimalActions(ui, a) {
  const g = ui.game;
  const sp = SPECIES[a.species];
  const title = `${sp.emoji} ${a.name}`;
  const menuItems = () => {
    const items = careItems(ui, a);
    if (sp.product && canProduce(a)) {
      items.push({
        act: 'produce',
        icon: sp.product.id === 'wool' ? '🧶' : '🥛',
        label: t(`act_${sp.product.action}`),
        enabled: !!a.produceReady,
        why: ta('r_notReady', a),
        run: () => ui.collectWithGame(a),
      });
    }
    // Sans selle, mais une selle libre à la sellerie : « Seller et monter » (le mini-jeu, puis en selle) ; pas pour un
    // poulain trop jeune pour être monté (ni « 🐴 Seller » : sa selle restait au pré).
    const saddled = !!a.gear?.saddle;
    const rideable = sp.rideable && !isMiniPony(a); // (poney miniature : pas de « Monter », le mot gentil est en haut)
    const canSaddle = rideable && !saddled && canRide(a).reason !== 'tooYoung' && !!freeSaddle(g.profile, a, { home: g.isHome });
    if (rideable) {
      const r = canRide(a);
      const asleep = g.entities.get(a.id)?.sleeping;
      items.push({
        act: 'ride',
        icon: '🏇',
        label: rideLabel(a, canSaddle ? 'act_saddleRide' : 'act_ride'),
        enabled: r.ok && !asleep,
        why: asleep ? ta('why_animalAsleep', a) : ta(`r_${r.reason}`, a),
        primary: true,
        rare: r.reason === 'tooYoung', // (📱 un poulain : sa barre est « Mener au licol »)
        run: canSaddle
          ? () => { ui.closePanel(); ui.saddleWithGame(a, true); }
          : () => { if (g.ride(a)) ui.closePanel(); },
      });
    }
    // 👒 Avant de monter : seller en amazone (une selle d'amazone libre à la sellerie)
    const side = rideable ? sideSaddleItem(ui, a, { canSaddle, rideOk: canRide(a) }) : null;
    if (side) items.push(side);
    // À cru (sans selle) : après « Seller et monter », comme au club (à cru, pas d'étriers : pas de trot enlevé)
    if (rideable && (saddled || canSaddle)) {
      const r = canRide(a);
      items.push({
        act: 'bareback',
        icon: '🐎',
        label: t('rideBareback'),
        enabled: r.ok,
        why: ta(`r_${r.reason}`, a),
        run: () => { if (g.ride(a, true)) ui.closePanel(); },
      });
    }
    // Seller sans monter (pour un concours, une balade plus tard…), ou desseller après la balade.
    if (canSaddle) {
      items.push({ act: 'saddle', icon: '🐴', label: t('act_saddle'), run: () => { ui.closePanel(); ui.saddleWithGame(a, false); } });
    } else if (sp.rideable && saddled && g.player.mount?.data !== a) {
      items.push({ act: 'unsaddle', icon: '🧰', label: t('act_unsaddle'), effect: ta('unsaddleHint', a), run: () => { g.unsaddle(a); ui.closePanel(); } });
    }
    // 🤸 Après la voltige : enlever le surfaix et le tapis de voltige (sinon une selle se posait sur le tapis épais).
    if (a.species === 'horse' && (a.gear?.surcingle || a.gear?.pad?.item === 'vaultPad') && g.player.mount?.data !== a) {
      items.push({ act: 'vaultGearOff', icon: '🧰', label: t('vt_gearOffBtn'), effect: ta('vt_gearOffHint', a), run: () => { g.removeVaultGear(a); ui.closePanel(); } });
    }
    // Monté à cru avec le filet : on le lui enlève aussi (il ne le garde pas au pré).
    if (sp.rideable && !saddled && a.gear?.bridle && g.player.mount?.data !== a) {
      items.push({ act: 'unsaddle', icon: '🧰', label: t('act_unbridle'), effect: t('bridleOff'), run: () => { g.unsaddle(a); ui.closePanel(); } });
    }
    if (a.species === 'dog') {
      items.push({
        act: 'leash',
        icon: '🦮',
        label: a.following && a.leashed ? t('leashStop') : t('leashWalk'),
        enabled: canLeashNow(a),
        why: ta('r_needLeash', a),
        primary: !a.following,
        run: () => { g.toggleLeash(a); ui.closePanel(); },
      });
    }
    if (a.species === 'horse') items.push(leadItem(ui, a)); // 🐴 au licol (src/game/Leading.js)
    else {
      items.push({
        act: 'follow',
        icon: a.following ? '✋' : '🐾',
        label: a.following ? t('act_stay') : t('act_follow'),
        run: () => { g.toggleFollow(a); ui.closePanel(); },
      });
    }
    // 📣 L'appeler (src/sim/horseCall.js) : il vient vers toi au trot s'il te fait confiance.
    if (a.species === 'horse' && !a.client && !a.guest && a.location === g.profile.place && g.player.mount?.data !== a) {
      const e = g.entities.get(a.id);
      const pp = g.player.position;
      const near = e && Math.hypot(e.position.x - pp.x, e.position.z - pp.z) < CALL.near; // (trop près : il est déjà là)
      items.push({ act: 'call', rare: near || a.following, icon: '📣', label: t('act_call', { name: a.name }), effect: t(a.following ? 'call_following' : near ? 'callTooNear' : 'callHint', { name: a.name, g: a.sex }), free: true, run: () => { ui.closePanel(); g.callHorse(a); } });
    }
    items.push(...horseBoxItems(ui, a)); // box à l'écurie
    // Longe, liberté, saut d'obstacles, balade, agility… : un sous-menu qui dit ce qui est possible.
    const acts = activityItems(ui, a);
    if (acts.length) {
      items.push({
        act: 'activities',
        icon: '🎯',
        label: t('actv_hud'),
        effect: acts.map((it) => it.label).join(' · '),
        free: true,
        run: () => openAnimalActivities(ui, a),
      });
    }
    const birth = birthItem(ui, a);
    if (birth) items.unshift(birth);
    // Chien en éducation (métier éducateur canin) : la séance du jour, en un geste.
    const lesson = isTrainingClient(a) ? nextProblem(a) : null;
    if (lesson) {
      const can = canSession(a, g.day);
      items.unshift({
        act: 'lesson',
        icon: PROBLEMS[lesson].emoji,
        label: t('dt_quickSession', { what: t(`dt_session_${lesson}`) }),
        enabled: can.ok,
        why: can.ok ? '' : t(`dt_cant_${can.reason}`, { name: a.name, g: a.sex }),
        effect: t('dt_sessionsDone', { n: a.client.sessionsDone, total: a.client.sessionsNeeded }),
        primary: true,
        cls: 'dt-quick',
        run: () => g.dogTrainer.session(a, lesson),
      });
    }
    if (canFixCoat(a)) items.push({ act: 'spots', icon: '🎨', label: t('mk_ownSpots'), free: true, run: () => fixPet(ui, a) });
    items.push({ act: 'more', icon: '📋', label: t('more'), free: true, run: () => ui.openAnimal(a) });
    return wishFirst(items, WISH_ACTION[g.entities.get(a.id)?.wish?.id] ?? null); // (🧼 ce qu'il demande, cerclé d'or)
  };
  if (isPhone()) return openAnimalMenu(ui, a, { title, items: menuItems });
  return sheet(ui, title, `${speciesName(a)} · ${ta('mood_' + g.moodOf(a), a)}${miniNote(a)}`, menuItems, () => h('div', { class: 'bars compact' },
    bar(t('happiness'), happiness(a), 'big'),
    NEEDS.map((n) => bar(`${needIcon(n, a)} ${t(`need_${n}`)}`, a.needs[n]))), true);
}

/**
 * Les activités d'un animal : travail à pied (longe, liberté), saut d'obstacles, leçon, balade,
 * agility, lapin-hop, spectacle. Chaque entrée dit pourquoi elle n'est pas possible ; sans l'outil,
 * on propose de l'acheter ; sans filet mais avec un filet en stock, on le met d'abord.
 */
export function activityItems(ui, a) {
  const g = ui.game;
  const sp = SPECIES[a.species];
  const items = [];
  const sandbox = isSandbox(g.profile);
  const groundWork = (x, icon) => {
    const check = g.canCare(a, x);
    const missing = check.reason === 'needTool';
    const tool = missing ? `${TOOLS[check.tool].emoji} ${t(`tool_${check.tool}`)}` : '';
    items.push({
      icon,
      label: t(`act_${x}`),
      enabled: check.ok || missing,
      why: check.ok || missing ? '' : ta(check.reason === 'money' ? 'r_money' : `r_${check.reason}`, a),
      effect: missing ? t(sandbox ? 'needToolTapFree' : 'needToolTap', { tool, price: TOOLS[check.tool].price }) : effectText(x, a),
      run: () => ui.careWithGame(a, x),
    });
  };
  if (sp.actions.includes('lunge')) groundWork('lunge', '🌀');
  if (sp.actions.includes('liberty')) groundWork('liberty', '💛');
  const activity = (type, icon) => {
    const why = eligibility(a, type);
    const spareBridle = why === 'needBridle' && owned(g.profile, 'bridle') > inUse(g.profile, 'bridle');
    items.push({
      icon,
      label: t(`actv_type_${type}`),
      enabled: !why || spareBridle,
      why: why && !spareBridle ? ta(`actv_why_${why}`, a) : '',
      effect: spareBridle ? ta('actv_putBridleFirst', a) : t(`actv_desc_${type}`),
      run: () => {
        if (spareBridle && !g.equip(a, 'bridle')?.ok) return;
        openActivities(ui, { pick: type, animal: a });
      },
    });
  };
  if (sp.rideable) {
    activity('lesson', '🎓');
    activity('jumping', '🏇');
    activity('trail', '🧭');
  }
  // 🤸 Voltige (src/sim/vaulting.js) : au pas d'abord ; sans surfaix ni tapis, le menu de la voltige dit quoi faire.
  if (a.species === 'horse' && !a.client) {
    const why = vaultBlock(a, 'walk');
    const gear = why === 'noSurcingle' || why === 'noVaultPad';
    items.push({
      icon: '🤸',
      label: t('actv_type_vaulting'),
      enabled: !why || gear,
      why: why && !gear ? ta(`vt_why_${why}`, a) : '',
      effect: gear ? ta(`vt_why_${why}`, a) : t('actv_desc_vaulting'),
      run: () => openActivities(ui, { pick: 'vaulting', animal: a }),
    });
  }
  if (sp.training?.includes('agility')) activity('agility', '🐕');
  if (a.species === 'rabbit') activity('hop', '🐇');
  if (knownTricks(a).length) activity('show', '🎪');
  return items;
}

/** Sous-menu « Activités » d'un animal (depuis son menu rapide). */
export function openAnimalActivities(ui, a) {
  const title = `🎯 ${t('actv_hud')} · ${a.name}`;
  const items = () => activityItems(ui, a);
  if (isPhone()) return openTiles(ui, { title, items }); // (📱 grisée, la tuile touchée dit pourquoi)
  return sheet(ui, title, `${SPECIES[a.species].emoji} ${t('actv_sheetHelp')}`, items);
}

/** « 🍖 Faim +45 · ❤️ +6 » : ce que remplit chaque soin (pour un cheval, « 🌾 Faim +45 »). */
function effectText(action, a) {
  return Object.entries(CARE[action]?.needs ?? {})
    .filter(([, v]) => v > 0)
    .map(([n, v]) => `${needIcon(n, a)} ${t(`need_${n}`)} +${v}`)
    .join(' · ');
}

// Pour les feuilles d'actions des constructions (src/ui/construction.js).
export { sheet as actionSheet };
