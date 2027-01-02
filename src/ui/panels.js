// Fenêtres du jeu : fiche d'un animal, liste, adoption, voyage, journal, petits boulots, réglages.

import { checkForUpdate, UPDATE_TEXTS } from './updates.js';
import { dogTrainerSection, trainingBadge } from './dogTrainer.js'; // éducateur canin : séances dans la fiche, badge
import { isTrainingClient } from '../sim/dogTrainer.js';
import { h, bar, hexColor, isDesk, isPhone } from './dom.js';
import { t, ta, L, getLang, setLang, fmtHour, hourParams } from '../i18n.js';
import { SPECIES, allOffered, anyAvailable, LIVESTOCK_IDS } from '../sim/species.js';
import { NEEDS, CARE, happiness, mood, lifeStage, ageYears, canRide, weightClass, bondStage, BOND_PERKS, isHurt } from '../sim/animal.js';
import { isMiniPony } from './leadActions.js'; // 🐴 poneys miniatures
import { DAYS_PER_YEAR } from '../sim/time.js';
import { adoptionCandidates, adoptionPrice, shopPrice, shopBreeds, AGE_STAGES, stageAgeDays } from '../sim/adoption.js';
import { createAnimal, freeName, namesInUse } from '../sim/animal.js';
import { PLACES, PLACE_IDS, distanceKm, TRAVEL_MODES } from '../sim/places.js';
import { OBJECTIVES, objectiveShown, objectiveParams } from '../sim/objectives.js';
import { canAfford, isSandbox } from '../sim/profile.js';
import { JOB_HOURS, jobBlock, availableJobs, jobsStillToday } from '../game/Game.js';
import { jobPayout, goalStatus, streakOn, streakAlive, streakBonus, JOB_STREAK, FULL_DAY_BONUS } from '../sim/piggyBank.js'; // 🐷 tirelire
import { goalCard, goalButton } from './piggy.js'; // 🐷 carte de la tirelire, bouton « 🎯 Mon objectif »
import { EQUIPMENT, HELPERS, canProduce, equipmentShown, helperShown } from '../sim/farm.js';
import { speciesName, coatName, coatLabel, availableEmojis } from './names.js';
import { GEAR, freeSaddle } from '../sim/gear.js';
import { openTackShop, animalGearSection } from './tack.js'; // sellerie : catalogue, fiches, équipement
import { hasTool } from '../sim/tools.js';
import { audio } from '../game/audio.js'; // réglage des sons
import { qualitySettings } from './qualitySettings.js'; // qualité graphique
import { facilitiesTab, horseBoxItems } from './facilitiesPanel.js'; // onglet « Bâtiments », rentrer au box
import { openTaskPicker } from './actions.js'; // 📝 noter un soin dans « Ma liste » (au téléphone)
import { homeSection } from './construction.js'; // rubrique « Maison » (constructions)
import { petBedSection } from './petBed.js'; // 🧺 son panier (chien, chat)
import { groomingSection } from './groomer.js'; // métier Toiletteur : coupe et accessoires
import { placeCard, placeGrid } from './placeCards.js'; // 🧭 les lieux en photos
import { bringPicker } from './travelBring.js'; // 🧭 qui vient en voyage
import { townHomeCard, townTravelCard } from './town.js'; // 🚗 en ville avec ses chiens et ses chats
import { travelAdvice } from './trip.js'; // voyages réalistes
import { questsTab } from './quests.js'; // onglet Quêtes : histoire de la ferme, mes quêtes, autres quêtes, terminées
import { animalActivitySection } from './activities.js';
import { competitionSection, journalCalendarButton } from './competitions.js'; // concours à l'extérieur, dressage
import { clientBadge, clientInfo, clientsTab } from './clients.js'; // animaux confiés par des clients
import { isCareerPatient } from './vet.js'; // animal confié en soins, métier commencé : examen gratuit
import { openExport, pickRestoreFile, saveWhy } from './saveGame.js'; // 💾 sauvegarder / 📂 restaurer une partie (fichier)
import { thumb, portraitSpec } from '../game/thumbScenes.js'; // vignettes 3D (animalerie, voyage, portrait de la fiche)
import { animalThumbSpec, animalPic, listPic } from './animalPic.js'; // vignette du vrai animal (refuge, listes)
import { healthPlan, HEALTH_PLAN, WORMER_COST } from '../sim/horseHealth.js'; // 📒 carnet de santé du cheval
import { horseDayView } from '../sim/horseDay.js'; // ☀️ la journée de ton cheval
import { galopLevel, nextGalop, practiceOf, canTakeExam } from '../sim/galops.js'; // 🏅 les Galops
import { albumView } from '../sim/horseFacts.js'; // 🃏 les cartes « Le savais-tu ? »
import { earsOf } from '../sim/horseEars.js'; // 👂 ce que disent ses oreilles
import { todayChallenge, challengeDef, challengeReward } from '../sim/horseChallenge.js'; // 🎯 le défi du jour
import { dailyState, DAILY } from '../sim/dailyChallenges.js'; // 🎯 les défis du jour de la ferme et le coffre
import { treasureCount } from '../sim/chestLoot.js'; // 🎁 les trésors trouvés dans le coffre
import { wellDoneToday, WELL_DONE } from '../sim/wellDone.js'; // ⭐ la prime du travail bien fait
import { huntView } from '../sim/halloween.js'; // 🎃 la chasse aux citrouilles
import { keycaps, openKeysCard, stripWanted, setStripWanted } from './controls.js'; // ⌨️ les touches sur ordinateur
import { controlsHelp } from './keys.js';
import { HANDS, readHand, setHand } from './handedness.js'; // 🤚 joystick à droite ou à gauche
import { memoriesOf } from '../sim/memories.js'; // 📸 ses souvenirs
import { groundworkSection } from './groundworkList.js'; // 🐴 travail à pied : sa cocarde, ses exercices
import { quirksOf, knows, FEAR_CALM, TREAT_ICONS, tasteSheet } from '../sim/horseQuirks.js'; // 🔍 ce que tu sais de lui
import { starsView, starHowKey, starPerk } from '../sim/horseStars.js'; // ⭐ ses étoiles
import { openFeedback } from './feedbackWindow.js'; // 💌 ton avis
import { feedbackShown } from '../cloud/feedback.js'; // (en veille, et seulement dans le jeu en ligne)
import { APP } from '../native/platform.js'; // 📱 l'appli des stores : ni mise à jour du site ni mesures pour développeur
import { parentsButton } from './parentsCorner.js'; // 👪 coin des parents
import { coopShopCard } from './coop.js'; // 🐔 l'animalerie mène au poulailler
import { openFamilyBook, familyTab } from './familyBook.js'; // 🌳 carnet de famille
import { openDayButton, fosterNote } from './openDay.js'; // 🎪 portes ouvertes, chiens du refuge
import { isFoster } from '../sim/openDay.js';
import { babiesBadge, babiesSection, babiesWaitCard } from './babiesSheet.js'; // 🍼 les petits
import { difficultySettings, vitalChip, vitalBadge, criticalFirst, memorialLine } from './difficulty.js'; // 🌱/🔥
import { sellButton } from './sellAnimal.js'; // 🤝 vendre un animal
import { breedLabel } from './crossName.js'; // 🐾 croisés
import { crossStrip } from './crossPicker.js';
import { photoPetCard } from './photoPet.js'; // 📷 son animal d'après une photo
import { fixPet } from './openPetMaker.js'; // 🎨 corriger ses taches
import { iconEl } from './icons.js';
import { canFixCoat } from '../sim/ownPet.js';
import { emergencyVetFree } from '../game/vitals.js';
import { addFarmKindButton } from './farmKindsPanel.js'; // ➕ ajouter un élevage (src/sim/farmKinds.js)
import { hasFarmKind } from '../sim/farmKinds.js';

const MOOD_EMOJI = { happy: '😄', ok: '🙂', sad: '😢', sick: '🤒' };
const CARE_ICONS = {
  feed: '🍖', water: '💧', brush: '🧽', wash: '🧼', clean: '🧹', nails: '✂️', shoe: '🔨', pet: '🤚', treat: '🍪',
};

export const breedName = (a) => breedLabel(a); // (« Croisé border collie × berger australien » : src/ui/crossName.js)

/** Prénom proposé à l'adoption : celui du refuge, sauf si un de nos animaux le porte déjà. */
function suggestedName(profile, name) {
  const taken = namesInUse(profile);
  const key = (n) => n.trim().toLocaleLowerCase('fr');
  return taken.some((n) => key(n) === key(name)) ? freeName(taken) : name;
}

export function ageText(a) {
  const y = ageYears(a);
  if (y < 1) return t('months', { n: Math.max(0, Math.floor((a.ageDays / DAYS_PER_YEAR) * 12)) });
  return t('years', { n: Math.floor(y) });
}

const sexIcon = (a) => (a.sex === 'f' ? '♀' : '♂');

function actionLabel(a, action) {
  if (action === 'clean') return t(`act_${a.species}_clean`) || t('act_clean');
  if (action === 'brush' && a.species === 'horse') return t('act_horse_brush');
  return t(`act_${action}`);
}

function money(ui, n) {
  return isSandbox(ui.game.profile) || !n ? '' : ` · ${n} 🪙`;
}

/** Petite fiche d'identité : espèce, race, âge, sexe, caractère, robe. pic : vignette 3D (sinon l'emoji). */
// Vignette 3D d'un animal du jeu (refuge, fiche, listes) : src/ui/animalPic.js (module à part, sans le jeu : les
// écrans des activités, des concours… l'importent sans boucle d'imports).
export { animalThumbSpec, animalPic, listPic } from './animalPic.js';

export function animalCard(a, pic = null) {
  const row = (k, v) => h('div', { class: 'id-row' }, h('span', {}, k), h('b', {}, v));
  return h('div', { class: 'id-card' },
    h('div', { class: 'id-head' },
      pic ?? h('span', { class: 'id-emoji' }, SPECIES[a.species].emoji),
      h('span', { class: 'swatch-dot', style: { background: hexColor(a.look.coat) } })),
    row(t('species'), speciesName(a)),
    row(t('breed'), breedName(a)),
    row(t('age'), `${ageText(a)} · ${t(`stage_${lifeStage(a)}`)}`),
    row(t('sexLabel'), `${sexIcon(a)} ${t(a.sex === 'f' ? 'female' : 'male')}`),
    row(t('personality'), t(`p_${a.personality}`, { g: a.sex })),
    row(t('coat'), coatName(a) || '—'));
}

// ---------------------------------------------------------------- fiche animal

export function openAnimal(ui, a) {
  const g = ui.game;
  ui.openPanel({
    title: () => `${SPECIES[a.species].emoji} ${a.name}`,
    live: true,
    animalId: a.id,
    kind: 'animal',
    render: () => renderAnimal(ui, g, a),
  });
}

/** ☀️ La journée de ton cheval (src/sim/horseDay.js) : ce qui est fait aujourd'hui, ce qui reste. */
/** 🎃 La chasse aux citrouilles (pendant la fête d'Halloween, src/sim/halloween.js). */
function huntLine(ui, g) {
  const v = g.isHome ? huntView(g.profile) : null;
  if (!v) return null;
  const line = h('p', { class: `note hw-line${v.done ? ' good' : ''}` }, v.done ? t('hw_lineDone') : t('hw_line', { n: v.n, total: v.total }));
  if (v.done) return line;
  // 🧭 la flèche jaune vers la citrouille la plus proche (src/game/Halloween.js guide)
  return h('div', {}, line, h('button', { class: 'small hw-guide', onClick: () => { g.halloween?.guide(true); ui.closePanel(); ui.toast(t('hw_guiding'), 4000); } }, `🧭 ${t('hw_guide')}`));
}

function daySection(ui, g, a) {
  const view = horseDayView(a, g.day, g.hour);
  const perfect = !!a.today?.perfect;
  const mark = (x) => (x.done ? '✅' : x.missed ? '⌛' : x.later ? '🕑' : '⬜');
  // 🎯 Le défi du jour (src/sim/horseChallenge.js)
  const ch = todayChallenge(g.profile, g.day, true, g.challengeCtx?.());
  const chLine = ch ? h('p', { class: `note ch-line${ch.done ? ' good' : ''}` },
    `${t('ch_title')} : ${ch.def.icon} ${t(`ch_${ch.def.id}`)} ${ch.done ? '✅' : `(${ch.have}/${ch.def.n})`}`) : null;
  return [h('h3', {}, t('hd_title')), h('p', { class: perfect ? 'note good' : 'note' }, t(perfect ? 'hd_perfect' : 'hd_help')),
    h('ul', { class: 'hd-list' }, view.map((x) => h('li', { class: `hd-row${x.done ? ' done' : x.missed ? ' missed' : ''}` },
      `${mark(x)} ${x.icon} ${t(`hd_${x.id}`)}`))), chLine, huntLine(ui, g)];
}

/** 📒 Le carnet de santé du cheval (src/sim/horseHealth.js) : chaque soin, quand, et le vermifuge à donner ici. */
function healthSection(ui, g, a, btn) {
  const plan = healthPlan(a, g.day);
  const when = (it) => {
    if (it.state === 'late') return t('hp_late', { n: -it.left });
    if (it.state === 'today') return t('hp_today');
    return t(it.state === 'soon' ? 'hp_soon' : 'hp_ok', { n: it.left });
  };
  const rows = plan.map((it) => h('li', { class: `hp-row hp-${it.state}` },
    h('span', {}, `${HEALTH_PLAN[it.id].icon} ${t(`hp_${it.id}`)}`),
    h('b', {}, when(it)),
    HEALTH_PLAN[it.id].where !== 'sheet' && it.state !== 'ok' ? h('small', {}, ` ${t(`hp_where_${HEALTH_PLAN[it.id].where}`)}`) : null));
  const worm = plan.find((it) => it.id === 'worm');
  return [h('h3', {}, t('hp_title')), h('p', { class: 'note' }, t('hp_help')), h('ul', { class: 'hp-list' }, rows),
    h('div', { class: 'grid' }, btn(`${t('hp_deworm')}${money(ui, WORMER_COST)}`, async () => { if (await ui.dewormWithGame(a)) ui.renderPanel(); },
      { cls: worm.state === 'ok' ? '' : 'primary' }))];
}

/** 👂 Ce que disent ses oreilles (src/sim/horseEars.js) : en avant, sur le côté ou couchées, et pourquoi. */
function earsLine(g, a) {
  const e = earsOf(a, { sleeping: !!g.entities?.get(a.id)?.sleeping, happy: happiness(a) });
  if (!e) return null;
  return h('p', { class: `note ears-line ears-${e.pose}` }, `👂 ${t(`ears_${e.pose}`)} ${t(`ears_why_${e.why}`, { name: a.name, g: a.sex })}`);
}

/**
 * ⭐ Ses étoiles (src/sim/horseStars.js) : 5 groupes ; on en touche un, une ligne dit ce qui manque pour la suivante.
 * (le choix est gardé dans ui : la fiche vivante se redessine toutes les 0,5 s)
 */
function starRow(ui, a) {
  const list = starsView(a);
  const open = list.find((s) => ui.starHint === `${a.id}:${s.id}`);
  const p = open && { icon: open.icon, skill: t(`skill_${open.id}`) };
  // (un poulain ne se monte pas : pas de conseil d'équitation avant 3 ans ; l'obéissance, à pied)
  const how = open && t(starHowKey(a, open.id), { name: a.name, g: a.sex });
  const perk = open?.stars > 0 && starPerk(open.id, a); // (✅ ce que ses étoiles changent déjà en selle)
  return [h('div', { class: 'star-row' }, list.map((s) => h('button', {
    class: `star-grp${open === s ? ' open' : ''}`, 'data-skill': s.id, title: t(`skill_${s.id}`), 'aria-label': `${t(`skill_${s.id}`)} ${s.stars}/5`,
    onClick: () => { ui.starHint = open === s ? null : `${a.id}:${s.id}`; ui.renderPanel(); },
  }, `${s.icon} ${'★'.repeat(s.stars)}${'☆'.repeat(5 - s.stars)}`))),
  open ? h('p', { class: 'note star-hint' }, open.stars < 5
    ? t('st_next', { ...p, n: Math.ceil(open.toNext), how }) : t('st_max', p)) : null,
  perk ? h('p', { class: 'note star-perk' }, `✅ ${t(`st_perk_${perk}`, { g: a.sex })}`) : null];
}

/** 💞 Ce que votre lien a débloqué (src/sim/animal.js BOND_PERKS) : ✅ ce qui est là, 🔒 la prochaine étape. */
function bondPerks(a) {
  const b = a.bond ?? 0;
  const p = { name: a.name, g: a.sex };
  const got = BOND_PERKS.filter(([, min]) => b >= min);
  const next = BOND_PERKS.find(([, min]) => b < min);
  return h('ul', { class: 'bond-perks' },
    got.map(([id, , icon]) => h('li', { class: 'got' }, `✅ ${icon} ${t(`perk_${id}`, p)}`)),
    next ? h('li', { class: 'next' }, `🔒 ${t('perk_next', { n: next[1] })} ${next[2]} ${t(`perk_${next[0]}`, p)}`) : null);
}

/**
 * 📸 Ses souvenirs (src/sim/memories.js) : vos premières fois, datées. Une grande première fois en selle a sa petite
 * photo (m.ph) à la place de l'icône ; la toucher l'ouvre en grand (une fenêtre : la fiche se redessine sans cesse).
 */
function memorySection(ui, a) {
  const list = memoriesOf(a);
  const p = { name: a.name, g: a.sex };
  const icon = (m) => (m.ph
    ? h('img', { class: 'mem-photo', src: m.ph, alt: t(`mem_${m.id}`, p), onClick: () => ui.showModal([
      h('img', { class: 'mem-photo-big', src: m.ph, alt: '' }),
      h('p', {}, `${t(`mem_${m.id}`, p)} · ${t('mem_day', { n: m.day })}`),
      h('div', { class: 'row end' }, h('button', { class: 'primary', 'data-escape': true, onClick: () => ui.hideModal() }, t('close')))]) })
    : h('span', { class: 'mem-icon', 'aria-hidden': 'true' }, m.icon));
  return [h('h3', {}, t('mem_title')), list.length
    ? h('ul', { class: 'mem-list' }, list.map((m) => h('li', {}, icon(m),
      h('span', {}, t(`mem_${m.id}`, p)), h('small', {}, t('mem_day', { n: m.day })))))
    : h('p', { class: 'note' }, t('mem_none', p))];
}

/** 🔍 Ce que tu sais de lui (src/sim/horseQuirks.js) : son coin préféré, sa friandise, sa peur ; ❓ tant qu'on ne sait pas. */
function quirkSection(a, season) {
  const q = quirksOf(a);
  const p = { name: a.name, g: a.sex };
  const what = { spot: t(`qk_where_${q.spot}`), treat: t(`qk_${q.treat}`), fear: t(`qk_fear${q.fear}`) };
  const icon = q.treat === 'carrot' ? '🥕' : '🍎'; // (qk_treat : l'icône de sa friandise à lui)
  // (💪 sa peur recule quand tu le rassures après un écart : src/sim/praise.js)
  const line = (k) => (k === 'fear' && a.fearGone ? t('qk_fearGone', { ...p, what: what.fear })
    : `${t(`qk_${k}`, { ...p, what: what[k], icon })}${k === 'fear' && a.fearCalm > 0 ? ` · 💪 ${a.fearCalm}/${FEAR_CALM}` : ''}`);
  return [h('h3', {}, t('qk_title', p)), h('ul', { class: 'qk-list' }, [...['spot', 'treat', 'fear'].map((k) => (knows(a, k)
    ? h('li', { class: 'known' }, line(k))
    : h('li', {}, t(`qk_hint_${k}`, p)))), ...tasteLines(a, p, season)])];
}

/**
 * 🍐 Ses goûts pour les autres friandises : ceux que tu connais (il aime, ça lui est égal, il n'aime pas), et ❓ tant
 * qu'il en reste une à goûter cette saison (🍉 la pastèque : l'été ; en hiver, le ❓ ne demande pas l'impossible).
 */
function tasteLines(a, p, season) {
  const sheet = tasteSheet(a, season);
  const lines = ['like', 'neutral', 'dislike'].filter((v) => sheet[v].length)
    .map((v) => h('li', { class: 'known' }, t(`qk_tastes_${v}`, { ...p, list: sheet[v].map((k) => `${TREAT_ICONS[k]} ${t(`qk_${k}`)}`).join(', ') })));
  if (sheet.more) lines.push(h('li', {}, t('qk_hint_tastes', p)));
  return lines;
}

/** 🏅 Tes Galops (src/sim/galops.js) : le prochain, sa pratique, le bouton vers le panneau des Galops et 🃏 mes cartes. */
function galopSection(ui, g) {
  const p = g.profile;
  const level = galopLevel(p);
  const next = nextGalop(p);
  const lines = [];
  if (level) lines.push(t('galops_level', { n: level }));
  if (next) {
    const list = practiceOf(p, next.id);
    lines.push(canTakeExam(p, next.id).ok ? t('galop_sheetReady', { n: next.id })
      : t('galop_sheetNext', { n: next.id, have: list.filter((x) => x.done).length, total: list.length }));
  } else lines.push(t('galops_all'));
  const ready = next && canTakeExam(p, next.id).ok;
  const album = albumView(p); // 🃏
  return [h('h3', {}, t('galop_sheet')), h('p', { class: ready ? 'note good' : 'note' }, lines.join(' ')),
    h('div', { class: 'grid' }, h('button', { class: `act ${ready ? 'primary' : ''} gl-open`, onClick: () => ui.openGalops() }, t('galop_open')),
      h('button', { class: 'act fc-open', onClick: () => ui.openFactAlbum() }, t('card_album', { n: album.n, total: album.total })))];
}

function renderAnimal(ui, g, a) {
  const sp = SPECIES[a.species];
  const here = a.location === g.profile.place;
  const m = mood(a);
  const stage = lifeStage(a);
  const btn = (label, fn, opts = {}) => h('button', { class: `act ${opts.cls ?? ''}`, onClick: fn, disabled: opts.disabled }, label);

  // En-tête : ses étiquettes (son portrait 3D est à côté, plus bas : une seule image, pas deux).
  const info = h('div', { class: 'animal-info' },
    h('div', { class: 'chips' },
      h('span', { class: 'chip' }, `${speciesName(a)} · ${breedName(a)}`),
      h('span', { class: 'chip' }, `${sexIcon(a)} ${t(a.sex === 'f' ? 'female' : 'male')}`),
      h('span', { class: 'chip' }, `${ageText(a)} · ${t(`stage_${stage}`)}`),
      h('span', { class: 'chip' }, t(`p_${a.personality}`, { g: a.sex })),
      h('span', { class: `chip weight-${weightClass(a)}` }, `⚖️ ${t(`weight_${weightClass(a)}`, { g: a.sex })}`),
      h('span', { class: `chip mood-${m}` }, `${isHurt(a) ? '🩹' : MOOD_EMOJI[m]} ${ta(`mood_${m}`, a)}`), // (blessée, pas malade : ta)
      vitalChip(a), // 🆘 va très mal (Hardcore), 👑 doyen à la retraite
      h('span', { class: `chip swatch${lightCoat(a.look.coat) ? ' light' : ''}`, style: { background: hexColor(a.look.coat) } }, coatName(a)),
    ),
    a.sick ? h('p', { class: 'warn' }, `${isHurt(a) ? '🩹' : '🤒'} ${ta('r_sick', a)}`) : null,
    a.lame && !a.sick ? h('p', { class: 'warn' }, `🩹 ${t(a.lame.cause === 'shoe' ? 'lostShoeSheet' : 'r_lame', { name: a.name, g: a.sex })}`) : null, // (un caillou, un fer)
    clientInfo(a, g), // animal confié : propriétaire, jours restants, soin
    isFoster(a) ? fosterNote(a) : null, // 🏡 chien du refuge, en attente d'une famille (src/ui/openDay.js)
    !here ? h('p', { class: 'note' }, t('isAt', { place: `${PLACES[a.location].flag} ${L(PLACES[a.location].name)}` })) : null,
  );

  const bars = h('div', { class: 'bars' },
    bar(t('health'), a.health, 'big'),
    bar(t('happiness'), happiness(a), 'big'),
    bar(`🤝 ${t('bond')}`, a.bond ?? 0, 'big'),
    a.client || a.guest ? null : h('p', { class: 'note bond-stage' }, `💞 ${t(`bond_${bondStage(a)}`, { name: a.name, g: a.sex })}`),
    a.species === 'horse' && !a.client && !a.guest ? bondPerks(a) : null,
    earsLine(g, a), // 👂 (cheval)
    a.species === 'horse' && !a.client && !a.guest ? starRow(ui, a) : null, // ⭐
    NEEDS.map((n) => bar(t(`need_${n}`), a.needs[n])),
  );

  // Portrait de l'animal en tête de sa fiche (vignette 3D : sa robe, son âge, de trois quarts avant). Sur un
  // téléphone en hauteur, à côté des étiquettes (style.css, .animal-head) : au-dessus, il repoussait les boutons de
  // soins sous le bas de l'écran.
  const portrait = h('div', { class: 'animal-portrait' },
    thumb(g, portraitSpec(a, stage), { w: 240, h: 180, emoji: sp.emoji, cls: 'portrait-thumb', alt: a.name, hold: `portrait:${a.id}` }),
    canFixCoat(a) ? h('button', { class: 'portrait-fix', onClick: () => fixPet(ui, a, { back: () => ui.openAnimal(a) }) }, iconEl('spots', '🎨'), ` ${t('mk_ownSpots')}`) : null);
  const head = [h('div', { class: 'animal-head' }, portrait, info), babiesWaitCard(ui, a)]; // (🍼 elle attend des petits : la barre, « J'y vais »)
  // 📱 Au téléphone, on y vient par « Plus… » pour faire quelque chose : les soins et les activités d'abord, le carnet après.
  const phone = isPhone() && here;
  const out = [...head, phone ? null : bars].filter(Boolean);
  const book = phone ? [bars] : out;
  if (!here) return out;
  const training = isTrainingClient(a); // chien en éducation (métier éducateur canin) : ses séances d'abord
  if (training) out.push(...dogTrainerSection(ui, a));

  const careActions = sp.actions.filter((x) => !['play', 'lunge', 'liberty', 'ride', 'follow', 'shear', 'milk'].includes(x));
  out.push(h('h3', {}, t('care')), h('div', { class: 'grid' },
    careActions.map((x) => btn(`${(a.species === 'horse' && x === 'feed' ? '🌾' : CARE_ICONS[x]) ?? ''} ${actionLabel(a, x)}${money(ui, CARE[x].cost)}`, () => ui.careWithGame(a, x))), // (🌾 le foin du cheval)
    phone ? btn(`📝 ${t('addToTasks')}`, () => openTaskPicker(ui, a), { cls: 'to-list' }) : null,
  ));

  if (a.species === 'horse' && !a.client && !a.guest) book.push(...daySection(ui, g, a), ...healthSection(ui, g, a, btn), ...galopSection(ui, g), ...groundworkSection(a), ...quirkSection(a, g?.season), ...memorySection(ui, a));

  const acts = [];
  if (sp.actions.includes('play')) acts.push(btn(`⚽ ${t('act_play')}`, () => ui.careWithGame(a, 'play')));
  if (sp.actions.includes('lunge')) acts.push(btn(`🌀 ${t('act_lunge')}`, () => ui.careWithGame(a, 'lunge')));
  if (sp.actions.includes('liberty')) acts.push(btn(`💛 ${t('act_liberty')}`, () => ui.careWithGame(a, 'liberty')));
  if (sp.rideable) {
    const r = canRide(a);
    // Sans selle, mais une selle libre à la sellerie : « Seller et monter », comme son menu rapide (src/ui/actions.js).
    // (il boite, trop fatigué… : le bouton dit pourquoi, sans jouer la selle et le filet pour rien ; un poulain trop
    // jeune : « 🏇 Monter » grisé, pas de selle à lui proposer)
    const canSaddle = r.reason !== 'tooYoung' && !a.gear?.saddle && !!freeSaddle(g.profile, a, { home: g.isHome });
    // (poney miniature : pas de « Monter », src/ui/leadActions.js)
    if (!isMiniPony(a)) acts.push(btn(`🏇 ${t(canSaddle ? 'act_saddleRide' : 'act_ride')}`, canSaddle && r.ok
      ? () => { ui.closePanel(); ui.saddleWithGame(a, true); }
      : () => { if (g.ride(a)) ui.closePanel(); }, { cls: 'primary', disabled: !r.ok && r.reason === 'tooYoung' }));
  }
  acts.push(btn(a.following ? `✋ ${t('act_stay')}` : `🦮 ${t('act_follow')}`, () => { g.toggleFollow(a); ui.renderPanel(); }));
  // 📣 L'appeler d'ici (src/sim/horseCall.js) : la fiche s'ouvre de loin (🐾 Animaux), sans marcher jusqu'à lui.
  if (a.species === 'horse' && !a.client && !a.guest && here && g.player.mount?.data !== a) {
    acts.push(btn(`📣 ${t('act_call', { name: a.name })}`, () => { ui.closePanel(); g.callHorse(a); }));
  }
  acts.push(btn(`📍 ${t('callHere')}`, () => g.callHere(a)));
  // Animal confié en soins et métier de vétérinaire commencé : c'est toi le docteur, sans prix affiché (gratuit).
  const emergency = emergencyVetFree(g.profile, a); // 🆘 (Hardcore : gratuit)
  const vetLabel = isCareerPatient(g.profile, a) ? t('vx_examineDoctor') : `${t('act_vet')}${money(ui, g.vetCost(false, a))}`;
  acts.push(btn(emergency ? t('diff_vetFree') : `🩺 ${vetLabel}`, () => ui.openVet(a, false), { cls: a.sick || emergency ? 'primary' : '' }));
  if (hasTool(g.profile, 'firstAid')) acts.push(btn(`🧰 ${t('vetSelfTitle')}`, () => ui.openVet(a, 'self')));
  if (!a.client && !isFoster(a)) acts.push(btn(t('fam_open'), () => openFamilyBook(ui, a.id))); // 🌳 carnet de famille
  if (!a.client) acts.push(btn(`✏️ ${t('rename')}`, async () => { // (pas pour un animal confié)
    const name = await ui.prompt(t('newName'), a.name, animalCard(a));
    if (name) {
      g.rename(a, name);
      ui.renderPanel();
    }
  }));
  acts.push(sellButton(ui, a)); // 🤝 (pas pour un animal confié)
  if (phone) acts.push(...horseBoxItems(ui, a).map((it) => btn(`${it.icon} ${it.label}`, it.run)));
  out.push(h('h3', {}, t('activities')), h('div', { class: 'grid' }, acts));
  if (phone) out.push(...book);

  // Équipement
  if (Object.values(GEAR).some((d) => d.species.includes(a.species))) {
    out.push(h('h3', {}, t('gearTitle')), gearSection(ui, a));
  }
  out.push(...petBedSection(ui, a)); // 🧺 « Son panier »

  // Maison construite par le joueur (niche, paddock, ranch…)
  out.push(...homeSection(ui, a));
  out.push(...groomingSection(ui, a)); // salon de toilettage : coupe et accessoires (src/ui/groomer.js)

  // Laine et lait
  if (sp.product) {
    const prod = sp.product;
    out.push(h('h3', {}, t(`product_${prod.id}`)));
    if (canProduce(a)) {
      out.push(h('div', { class: 'bars small' }, bar(t(`product_${prod.id}`), a.produce ?? 0)),
        h('div', { class: 'grid' }, btn(`${prod.id === 'wool' ? '🧶' : '🥛'} ${t(`act_${prod.action}`)}${isSandbox(g.profile) ? '' : ` · +${prod.value} 🪙`}`,
          () => ui.collectWithGame(a), { disabled: !a.produceReady, cls: a.produceReady ? 'primary' : '' })));
    } else {
      out.push(h('p', { class: 'note' }, t(prod.females ? 'productFemales' : 'productAdults')));
    }
  }

  // Chien de troupeau : seulement s'il peut y avoir un troupeau dans la partie (moutons, chèvres ou vaches
  // proposés ou déjà à la ferme : src/sim/species.js), ou s'il est déjà le chien de troupeau.
  const herdOn = anyAvailable(g.profile, LIVESTOCK_IDS) || a.role === 'herder';
  if (a.species === 'dog' && herdOn) {
    const skill = a.skills.herding ?? 0;
    const able = skill >= 25;
    out.push(h('h3', {}, `🐑 ${t('herdDog')}`),
      h('p', { class: 'note' }, able ? t('herdDogHelp', { g: a.sex }) : t('herdDogTrain', { n: Math.round(skill), g: a.sex })),
      h('div', { class: 'grid' },
        btn(a.role === 'herder' ? `✅ ${t('herderIs', { g: a.sex })}` : t('herderMake', { g: a.sex }), () => { g.setHerder(a, a.role !== 'herder'); ui.renderPanel(); }, { disabled: !able, cls: a.role === 'herder' ? 'done' : '' }),
        btn(`🏠 ${t('herdIn')}`, () => g.startHerding('pen', g.entities.get(a.id)), { disabled: !able }),
        btn(`🌿 ${t('herdOut')}`, () => g.startHerding('field', g.entities.get(a.id)), { disabled: !able })));
  }

  out.push(...animalActivitySection(ui, a)); // activités : saut, balade, agility, spectacle
  out.push(...competitionSection(ui, a)); // chevaux : carrière sportive (dressage, saut, concours)

  if (!training) out.push(...dogTrainerSection(ui, a)); // éducateur canin : coaching de ses propres animaux

  if (a.client) return out; // animal confié : ni entraînement, ni tours, ni bébés (il repart bientôt)
  if (isFoster(a)) return out; // 🏡 chien du refuge : il attend sa famille (pas d'entraînement ni de bébés ici)
  // (« Conduite de troupeau » et la jauge Troupeau : seulement quand un troupeau est possible, voir herdOn)
  out.push(h('h3', {}, t('training')), h('div', { class: 'grid' },
    sp.training.filter((x) => x !== 'herding' || herdOn).map((x) => btn(t(`tr_${x}`), () => g.train(a, x), { disabled: stage === 'baby' })),
  ), h('div', { class: 'bars small' },
    Object.entries(a.skills).filter(([k]) => k !== 'herding' || herdOn).map(([k, v]) => bar(t(`skill_${k}`), v)),
  ));

  out.push(h('h3', {}, t('tricks')), h('div', { class: 'grid' },
    sp.tricks.map((x) => {
      const p = a.tricks[x] ?? 0;
      return btn(h('span', {}, t(`trick_${x}`), h('small', {}, p >= 100 ? ` ✅ ${t('learned')}` : ` ${p} %`)),
        () => g.trick(a, x), { disabled: p >= 100, cls: p >= 100 ? 'done' : '' });
    }),
  ));

  out.push(...babiesSection(ui, a)); // 🍼 présenter un partenaire (src/ui/babiesSheet.js)
  return out;
}

// ---------------------------------------------------------------- liste

export function openAnimals(ui) {
  const g = ui.game;
  ui.openPanel({
    title: t('allAnimals'),
    live: true,
    render: () => {
      const p = g.profile;
      if (!p.animals.length) return [h('p', { class: 'note' }, t('noAnimals'))];
      const cards = criticalFirst(p.animals).map((a) => { // (🆘 ceux qui vont très mal d'abord)
        const m = mood(a);
        const here = a.location === p.place;
        return h('button', { class: vitalBadge(a) ? 'card card-critical' : 'card', onClick: () => ui.openAnimal(a) },
          listPic(g, a),
          h('span', { class: 'card-main' },
            h('b', {}, `${a.name} ${sexIcon(a)}`),
            h('small', {}, `${speciesName(a)} · ${breedName(a)} · ${ageText(a)}`),
            clientBadge(a, g) ?? babiesBadge(a, g) ?? trainingBadge(a), // 🏡 en pension / 🩺 en soins / 🍼 attend des petits / 🐕 en éducation
            h('span', { class: 'mini-track' }, h('span', { class: 'mini-fill', style: { width: `${happiness(a)}%` } }))),
          h('span', { class: 'card-side' }, vitalBadge(a) ?? (isHurt(a) ? '🩹' : MOOD_EMOJI[m]), h('small', {}, here ? '' : PLACES[a.location].flag)));
      });
      const out = [h('div', { class: 'cards' }, cards)];
      if (p.memorial.length) {
        out.push(h('h3', {}, `🌈 ${t('memorial')}`), h('ul', { class: 'memorial' },
          p.memorial.map((x) => h('li', {}, memorialLine(x))))); // (⭐ négligence, 🌈 vieillesse, 🤝 vendu)
      }
      return out;
    },
  });
}

// ---------------------------------------------------------------- adoption

/** Petit mot pour les enfants tant que toutes les espèces ne sont pas proposées (OFFERED_SPECIES). */
const moreSoonNote = () => (allOffered() ? null : h('p', { class: 'note more-soon' }, t('moreSoon')));

/** Son portrait, et le nom qu'on lui donne ; null si on renonce. */
const askName = (ui, a) => ui.prompt(t('chooseName'), suggestedName(ui.game.profile, a.name),
  animalCard(a, animalThumbSpec(a) ? animalPic(ui.game, a, 96, 72) : null));

/** Un des trois chevaux du début (src/game/StarterHorses.js) : on le choisit et on lui donne un nom. */
export async function chooseStarter(ui, a) {
  const name = await askName(ui, a);
  return name === null ? null : ui.game.starters.choose(a, name);
}

/**
 * La fiche d'adoption : l'animal, et le nom qu'on lui donne. Du bureau du refuge (la liste) ou de son box (on le
 * touche : src/game/ShelterPets.js). Renvoie l'animal adopté, ou null.
 */
export async function adoptWithName(ui, a) {
  const g = ui.game;
  // (le refuge a ses heures : la nuit, on regarde les pensionnaires, on n'adopte pas)
  const rule = g.buildingActions('refuge').find((x) => x.id === 'adopt');
  const why = rule && !rule.enabled ? t(`why_${rule.reason}`, hourParams(rule.params)) : canAfford(g.profile, adoptionPrice(a)) ? null : t('r_money');
  if (why) {
    ui.toast(why, 4000);
    return null;
  }
  const name = await askName(ui, a);
  if (name === null) return null;
  const adopted = g.adopt(a, name);
  ui.renderPanel();
  return adopted;
}

export function openAdoption(ui) {
  const g = ui.game;
  const home = g.isHome;
  const render = () => {
    const list = adoptionCandidates(g.profile.place, g.day, g.profile.adoptedKeys, g.isHome);
    if (!list.length) return [h('p', { class: 'note' }, t('nothingToday'))];
    return [h('div', { class: 'cards' }, list.map((a) => {
      const price = adoptionPrice(a);
      const afford = canAfford(g.profile, price);
      return h('div', { class: 'card adopt', 'data-species': a.species },
        animalPic(g, a, 72, 54, 'adopt-thumb'), // (vignette 3D de l'animal, comme à l'animalerie)
        h('span', { class: 'card-main' },
          h('b', {}, `${a.name} ${sexIcon(a)}`),
          h('small', {}, `${speciesName(a)} · ${breedName(a)} · ${coatName(a)}`),
          h('small', {}, `${ageText(a)} · ${t(`p_${a.personality}`, { g: a.sex })}`)),
        h('span', { class: 'swatch-dot', style: { background: hexColor(a.look.coat) } }),
        h('button', {
          class: 'primary',
          disabled: !afford,
          onClick: () => adoptWithName(ui, a),
        }, isPhone() ? t('adopt') : `${t('adopt')} · ${t('free')}`)); // (téléphone : le texte du haut dit déjà « gratuitement »)
    }))];
  };
  // (en bas : « Ajouter un élevage », tant que la ferme ne les a pas tous — src/ui/farmKindsPanel.js)
  ui.openPanel({ title: `🐾 ${t('refuge')}`, render: () => [h('p', { class: 'note' }, t('refugeHelp')), moreSoonNote(), ...render(), home ? addFarmKindButton(ui) : null] });
}

// ---------------------------------------------------------------- vétérinaire

export function openVetClinic(ui) {
  const g = ui.game;
  ui.openPanel({
    title: `🩺 ${t('vetTitle')}`,
    render: () => {
      const here = g.animalsHere();
      // 🎓 École vétérinaire : apprendre le métier (src/ui/vetSchool.js)
      const school = h('button', { class: 'small vs-open', onClick: () => ui.openVetSchool() }, `🎓 ${t('vs_open')}`);
      if (!here.length) return [h('p', { class: 'note' }, t('noAnimals')), school];
      return [h('p', {}, t('vetChoose')), h('div', { class: 'cards' }, here.map((a) => h('button', {
        class: `card ${a.sick ? 'sick' : ''}`,
        onClick: () => ui.openVet(a, true),
      },
      listPic(g, a),
      h('span', { class: 'card-main' }, h('b', {}, a.name), h('small', {}, `${t('health')} : ${Math.round(a.health)}`)),
      h('span', { class: 'card-side' }, a.sick ? '🤒' : '💚')))), school];
    },
  });
}

// ---------------------------------------------------------------- voyage

/** Véhicule de chaque façon de voyager (vignette 3D) ; le bateau et l'avion gardent leur emoji. */
const MODE_VEHICLE = { car: 'car', van: 'rig', horse: 'horse' };

function modePic(g, mode, emoji) {
  const id = MODE_VEHICLE[mode];
  if (!id) return h('span', { class: 'card-emoji' }, emoji);
  return thumb(g, { kind: 'vehicle', id }, { w: 92, h: 60, emoji, cls: 'veh-thumb', alt: '' });
}

/** Lieu choisi : le panneau glisse jusqu'à la suite (« Qui vient avec toi ? »), qui s'ajoute sous les photos. */
function showNextStep(ui) {
  const isCalm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  ui.panelEl.querySelector('.place-grid ~ h3')?.scrollIntoView?.({ behavior: isCalm ? 'auto' : 'smooth', block: 'start' });
}

export function openTravel(ui) {
  const g = ui.game;
  const state = { dest: null, mode: null, bring: new Set(g.animalsHere().filter((a) => !a.client).map((a) => a.id)) };
  const render = () => {
    const p = g.profile;
    if (g.town?.active) return [townHomeCard(ui)]; // (🚗 en ville : on rentre d'abord)
    const from = PLACES[p.place];
    const places = PLACE_IDS.map((id) => placeCard(id, {
      note: id === p.place ? t('currentPlace') : t('km', { n: distanceKm(from, PLACES[id]) }),
      isSelected: state.dest === id,
      isHere: id === p.place,
      isHome: id === p.home,
      onClick: () => { state.dest = id; state.mode = null; ui.renderPanel(); showNextStep(ui); },
    }));
    const out = [g.isHome ? townTravelCard(ui) : null, placeGrid(places)]; // (🚗 la ville, tout près, d'abord)
    if (!state.dest) return out;

    const here = g.animalsHere().filter((a) => !a.client); // (les animaux confiés restent à la maison)
    const travelers = here.filter((a) => state.bring.has(a.id));
    if (here.length) out.push(...bringPicker(ui, here, state));

    out.push(h('h3', {}, t('chooseMode')));
    const opts = [...g.travelOptions(state.dest, travelers)].sort((a, b) => Number(b.ok) - Number(a.ok)); // (ce qui y va d'abord)
    out.push(h('div', { class: 'cards' }, opts.map((o) => {
      const mode = TRAVEL_MODES[o.mode];
      const d = o.ok ? Math.floor(o.hours / 24) : 0;
      const hh = o.ok ? Math.round(o.hours % 24) : 0;
      const detail = o.ok
        ? `${d ? t('durationDays', { d, h: hh }) : t('duration', { h: Math.max(1, Math.round(o.hours)) })}${isSandbox(g.profile) ? '' : ` · ${t('travelCost', { n: o.cost })}`}`
        : t(`tr_${o.reason}`);
      return h('button', {
        class: `card mode ${state.mode === o.mode ? 'selected' : ''}`,
        disabled: !o.ok,
        onClick: () => { state.mode = o.mode; ui.renderPanel(); },
      }, modePic(g, o.mode, mode.emoji), h('span', { class: 'card-main' }, h('b', {}, t(`mode_${o.mode}`)), h('small', {}, detail)));
    })));
    // Voyage réaliste (ui/trip.js) : qui reste chez le voisin, véhicule, pauses, alerte long trajet.
    out.push(...travelAdvice(ui, { here, travelers, state, option: opts.find((o) => o.mode === state.mode) }));
    out.push(h('button', {
      class: 'primary big',
      disabled: !state.mode,
      onClick: () => {
        // On ne part plus directement : le véhicule se gare dans la cour (game/TripFlow.js).
        if (g.tripFlow.begin(state.dest, state.mode, [...state.bring].filter((id) => here.some((a) => a.id === id)))) ui.closePanel();
      },
    }, `${travelers.length ? t('trip_go') : t('trip_goAlone')} ${PLACES[state.dest].flag}`));
    return out;
  };
  ui.openPanel({ title: `🧭 ${t('travelTitle')}`, render });
}

// ---------------------------------------------------------------- journal

const JOURNAL_TABS = { quest: () => `🎯 ${t('quests')}`, clients: () => `🏷️ ${t('cl_tab')}`, achievement: () => `🏆 ${t('achievements')}`, family: () => t('fam_tab') };
const journalTabLabel = (k) => JOURNAL_TABS[k]();

export function openJournal(ui, tab = 'quest') {
  const g = ui.game;
  const state = { tab };
  ui.openPanel({
    title: `📖 ${t('journal')}`,
    kind: 'journal', // (J le referme, src/ui/controls.js)
    live: true,
    render: () => {
      const p = g.profile;
      const tabs = h('div', { class: 'tabs' },
        ['quest', 'achievement', 'clients', 'family'].map((k) => h('button', {
          class: state.tab === k ? 'active' : '',
          onClick: () => { state.tab = k; ui.renderPanel(); },
        }, journalTabLabel(k))));
      if (state.tab === 'clients') return [tabs, ...clientsTab(ui)]; // clients (src/ui/clients.js)
      if (state.tab === 'family') return [tabs, ...familyTab(ui)]; // 🌳 carnet de famille (src/ui/familyBook.js)
      // Quêtes : l'histoire de la ferme, mes quêtes, les autres quêtes par thème, les terminées (src/ui/quests.js).
      // (+ 🎪 portes ouvertes, src/ui/openDay.js, et le calendrier des concours)
      if (state.tab === 'quest') return [tabs, openDayButton(ui), journalCalendarButton(ui), ...questsTab(ui)];
      const list = OBJECTIVES.filter((o) => o.kind === state.tab && objectiveShown(p, o)).map((o) => {
        const done = p.completed.includes(o.id);
        const [cur, max] = o.progress(p);
        return h('div', { class: `objective ${done ? 'done' : ''}` },
          h('span', { class: 'obj-icon' }, done ? '✅' : '🏆'),
          h('span', { class: 'card-main' },
            h('b', {}, t(`o_${o.id}`, objectiveParams(p, o))),
            h('span', { class: 'mini-track' }, h('span', { class: 'mini-fill', style: { width: `${Math.min(100, (cur / max) * 100)}%` } }))),
          h('small', {}, `${Math.min(cur, max)}/${max}${o.reward && !isSandbox(p) ? ` · ${o.reward} 🪙` : ''}`));
      });
      return [tabs, journalCalendarButton(ui), h('div', { class: 'objectives' }, list)]; // + calendrier des concours
    },
  });
}

// ---------------------------------------------------------------- petits boulots

export function openJobs(ui) {
  const g = ui.game;
  ui.openPanel({
    title: `📋 ${t('jobsTitle')}`,
    render: () => {
      const p = g.profile;
      const sandbox = isSandbox(p);
      const hours = { from: fmtHour(JOB_HOURS.from), to: fmtHour(JOB_HOURS.to) };
      // (needs : un petit boulot avec une espèce pas encore proposée n'est pas affiché)
      const jobs = availableJobs(p);
      // 🏡 Le compteur 🪙 ouvre ce panneau partout ; les voisins, eux, sont à la maison (même garde dans Game.doJob).
      const away = !g.isHome;
      return [
        sandbox ? h('p', { class: 'note' }, t('jobsSandbox')) : null,
        h('p', { class: 'note' }, t('jobsRule', hours)),
        // 🐷 La tirelire et la série (src/ui/piggy.js, src/sim/piggyBank.js) : pourquoi gagner, et revenir chaque jour.
        sandbox ? null : goalCard(ui),
        // (une fois par jour chacun, en journée : src/game/Game.js, jobBlock)
        h('div', { class: 'cards' }, jobs.map((j) => {
          const block = jobBlock(p, j, g.day, g.hour);
          const why = block !== 'done' && away ? 'away' : block; // (déjà fait : ✅, même en voyage)
          const pay = jobPayout(p, j, g.day, jobs);
          // Ce que ce boulot change pour l'objectif : « 🎯 encore 95 🪙 » ou « 🎯 assez ! ».
          const after = !why && !sandbox ? goalStatus(p, pay.total) : null;
          const line = why ? t(`job_why_${why}`, hours)
            : [t('hours', { n: j.hours }), after ? (after.ready ? `🎯 ${t('job_goalEnough')}` : `🎯 ${t('job_goalLeft', { n: after.missing })}`) : null].filter(Boolean).join(' · ');
          const extra = !why && !sandbox ? [pay.streak ? `+${pay.streak} 🔥` : null, pay.full ? `+${pay.full} ⭐` : null].filter(Boolean) : [];
          return h('button', { class: 'card job-card', disabled: !!why, onClick: () => { g.doJob(j); ui.refreshPanel?.(); } },
            h('span', { class: 'card-emoji' }, { walk: '🐕', catsit: '🐈', stable: '🧹', hay: '🌾' }[j.id]),
            h('span', { class: 'card-main' }, h('b', {}, t(`job_${j.id}`)), h('small', {}, line)),
            h('span', { class: 'card-side job-pay' }, why === 'done' ? '✅' : h('b', {}, `+${j.pay} 🪙`),
              ...extra.map((x) => h('small', { class: 'job-bonus' }, x))));
        })),
        // (sous les boulots : ils restent en haut, même en paysage ; leur bonus 🔥 est déjà écrit sur chacun)
        sandbox ? null : jobStreakCard(p, g.day, g.hour, jobs),
        dailyCard(p, g.day, sandbox), // 🎯 les défis du jour et le coffre (bac à sable : sans pièces)
        sandbox ? null : wellDoneLine(p, g.day), // ⭐ les primes Bravo du jour
      ];
    },
  });
}

/**
 * 🔥 La série des petits boulots et ⭐ la journée complète (src/sim/piggyBank.js). Rien n'est promis « aujourd'hui »
 * quand il est trop tard (jobsStillToday) : « demain dans le jeu », le temps du jeu ne passe que quand on joue.
 */
function jobStreakCard(p, day, hour, jobs) {
  const s = streakOn(p.jobStreak, day);
  const alive = streakAlive(p.jobStreak, day);
  const done = Array.isArray(p.jobsToday?.done) && p.jobsToday.day === day ? jobs.filter((j) => p.jobsToday.done.includes(j.id)).length : 0;
  const still = jobsStillToday(p, jobs, day, hour);
  let title;
  let help;
  if (!s.first) { // déjà un boulot aujourd'hui
    title = t('streak_days', { n: s.n });
    help = t('streak_tomorrow', { n: streakBonus(s.n + 1) });
  } else if (alive) { // série d'hier : le premier boulot d'aujourd'hui la continue (s'il en reste un avant 18 h)
    title = t('streak_days', { n: alive });
    help = still.any ? t('streak_today', { n: streakBonus(s.n) }) : t('streak_late');
  } else {
    title = t('streak_start');
    help = t('streak_help', { n: streakBonus(JOB_STREAK.max + 1) });
  }
  const flames = Math.min(s.first ? alive : s.n, JOB_STREAK.max + 1);
  return h('div', { class: 'piggy-card streak' },
    h('span', { class: 'piggy-icon' }, '🔥'),
    h('span', { class: 'piggy-main' },
      h('b', {}, title),
      h('span', { class: 'streak-dots', 'aria-hidden': 'true' }, Array.from({ length: JOB_STREAK.max + 1 }, (_, i) => h('span', { class: `streak-dot ${i < flames ? 'on' : ''}` }))),
      h('small', {}, help),
      jobs.length > 1 ? h('small', { class: done >= jobs.length ? 'streak-full done' : 'streak-full' },
        done >= jobs.length ? `✅ ${t('job_fullDone')}`
          : still.all ? `⭐ ${t('job_fullHelp', { n: FULL_DAY_BONUS, done, total: jobs.length })}` : `⭐ ${t('job_fullLate')}`) : null));
}

/**
 * 🎯 Les défis du jour (src/sim/dailyChallenges.js) : les défis de la ferme (⬜/✅, où tu en es, +10 🪙), le 🎁 coffre
 * surprise, et en lecture seule le défi de ton cheval (+30 🪙, +45 pour un défi d'expert). Rien n'est tiré ici
 * (dailyTick et challengeTick s'en chargent, avec leur annonce du matin) : pas encore tirés aujourd'hui, pas de ligne.
 * Bac à sable : sans pièces.
 */
function dailyCard(p, day, sandbox) {
  const st = dailyState(p, day);
  // (le défi du cheval : seulement celui que challengeTick a déjà tiré aujourd'hui, sinon on volerait son annonce)
  const horse = p.challenge?.day === day ? challengeDef(p.challenge.id) : null;
  if (!st && !horse) return null;
  const pay = (n) => (sandbox ? null : h('b', { class: 'dc-pay' }, `+${n} 🪙`));
  const row = (ok, text, have, n, coins) => h('div', { class: `dc-row ${ok ? 'done' : ''}` },
    h('span', { class: 'dc-box', 'aria-hidden': 'true' }, ok ? '✅' : '⬜'),
    h('span', { class: 'dc-text' }, text, ok ? null : h('small', {}, ` (${have}/${n})`)),
    pay(coins));
  const rows = st ? st.list.map((x) => row(x.done || x.have >= x.def.n, `${x.def.icon} ${t(`dc_${x.def.id}`)}`, x.have, x.def.n, DAILY.coins)) : [];
  const opened = st && st.chest !== null;
  const chest = !st ? null : h('small', { class: `dc-chest ${opened ? 'open' : ''}` },
    opened ? `🎁 ${t('dc_chestOpened')}${sandbox ? '' : ` +${st.chest} 🪙`}` : `🎁 ${t('dc_chestHelp')}`);
  // (les trésors du coffre, src/sim/chestLoot.js : aussi en bac à sable, ils ne s'achètent pas)
  const treasures = !st ? null : h('small', { class: 'dc-treasures' }, `🎁 ${t('dc_treasures', treasureCount(p))}`);
  let horseRow = null;
  if (horse) {
    const have = Math.max(0, Math.min(horse.n, (p.stats?.[horse.stat] ?? 0) - (Number.isFinite(p.challenge.base) ? p.challenge.base : 0)));
    horseRow = row(!!p.challenge.done || have >= horse.n, `🐴 ${t(`ch_${horse.id}`)}`, have, horse.n, challengeReward(horse).coins);
  }
  return h('div', { class: `piggy-card daily ${opened ? 'ready' : ''}` },
    h('div', { class: 'piggy-main' }, h('b', {}, t('dc_title')), ...rows, chest, treasures, horseRow));
}

/** ⭐ « Primes Bravo aujourd'hui : 10/20 🪙 » (src/sim/wellDone.js) : ce que rapportent les étoiles des soins et corvées. */
function wellDoneLine(p, day) {
  const got = wellDoneToday(p, day).coins;
  const full = got >= WELL_DONE.perDay;
  return h('p', { class: 'note wd-line' },
    h('b', {}, t('wd_today', { n: got, max: WELL_DONE.perDay })), ' ',
    full ? t('wd_full') : t('wd_help', { a: WELL_DONE.pay[3], b: WELL_DONE.pay[2] }));
}

// ---------------------------------------------------------------- réglages

/**
 * Réglages : mesures des vignettes 3D (combien, place en mémoire, temps de fabrication) — pour vérifier
 * sur le téléphone que rien ne pèse sur le jeu (src/game/thumbs.js).
 */
function thumbsLine(g) {
  const th = g.thumbs;
  if (!th) return null;
  if (!th.enabled) return h('p', { class: 'note' }, t('thumbsOff'));
  const s = th.stats();
  if (!s.made) return null;
  return h('p', { class: 'note' }, t('thumbsStats', {
    n: s.cacheCount, kb: Math.round(s.cacheBytes / 1024), ms: Math.round(s.avgCpuMs), max: Math.round(s.maxCpuMs),
  }));
}

export function openSettings(ui) {
  const g = ui.game;
  // Sons : s'applique tout de suite (src/game/audio.js) ; sauvegardé avec le profil.
  const sound = () => ({ on: true, volume: 0.7, ...(g.profile.settings.sound ?? {}) });
  const setSound = (patch) => {
    g.profile.settings.sound = { ...sound(), ...patch };
    audio.configure(g.profile.settings.sound);
    ui.renderPanel();
  };
  const VOLUMES = [[0.4, 'volLow'], [0.7, 'volMid'], [1, 'volHigh']];
  ui.openPanel({
    title: () => `⚙️ ${t('settings')}`, // (une fonction : le titre suit la langue choisie dans le panneau)
    kind: 'settings', // (💌 ton avis : « panel:settings »)
    render: () => {
      const snd = sound();
      return [
        h('h3', {}, t('camera')),
        h('div', { class: 'row wrap' }, ['third', 'first'].map((m) => h('button', {
          class: g.rig.mode === m ? 'primary' : '',
          onClick: () => { if (g.rig.mode !== m) g.toggleCamera(); ui.renderPanel(); },
        }, t(m === 'third' ? 'cameraThird' : 'cameraFirst')))),
        qualitySettings(g), // automatique, haute, économie
        APP.native ? null : thumbsLine(g), // (mesures pour le développeur : seulement sur le site)
        difficultySettings(ui), // 🌱/🔥 le mode de jeu, « Passer en Facile »
        h('h3', {}, t('timeSpeed')),
        h('div', { class: 'row wrap' }, ['slow', 'normal', 'fast'].map((sp) => h('button', {
          class: (g.profile.settings.timeSpeed ?? 'normal') === sp ? 'primary' : '',
          onClick: () => { g.profile.settings.timeSpeed = sp; ui.renderPanel(); },
        }, t(`speed_${sp}`)))),
        h('h3', {}, `🔊 ${t('sound')}`),
        h('div', { class: 'row' }, [[true, 'soundOn'], [false, 'soundOff']].map(([on, key]) => h('button', {
          class: snd.on === on ? 'primary' : '',
          onClick: () => setSound({ on }),
        }, t(key)))),
        h('div', { class: 'row wrap' }, VOLUMES.map(([v, key]) => h('button', {
          class: snd.on && Math.abs(snd.volume - v) < 0.05 ? 'primary' : '',
          disabled: !snd.on,
          onClick: () => setSound({ volume: v }),
        }, t(key)))),
        h('h3', {}, t('onScreenControls')),
        h('div', { class: 'row wrap' }, [[true, 'onScreenOn'], [false, 'onScreenOff']].map(([on, key]) => h('button', {
          class: ui.onScreenControls() === on ? 'primary' : '',
          onClick: () => { ui.setOnScreenControls(on); ui.renderPanel(); },
        }, t(key)))),
        // 🤚 Le joystick sous le pouce droit (par défaut) ou gauche : seulement quand il est affiché, au doigt.
        ui.onScreenControls() && !isDesk() ? [
          h('h3', {}, t('hand_title')),
          h('div', { class: 'row wrap' }, HANDS.map((hand) => h('button', {
            class: readHand() === hand ? 'primary' : '',
            onClick: () => { setHand(hand); ui.renderPanel(); },
          }, t(`hand_${hand}`)))),
        ] : null,
        // ⌨️ Ordinateur : toutes les touches (comme H), et le bandeau des touches en bas de l'écran.
        isDesk() ? [
          h('h3', {}, `⌨️ ${t('kc_settings')}`),
          h('button', { class: 'big', onClick: () => openKeysCard(ui) }, `⌨️ ${t('kc_show')}`, keycaps(['KeyH'], 'kb-badge')),
          h('p', { class: 'note' }, t('ks_setting')),
          h('div', { class: 'row wrap' }, [[true, 'ks_on'], [false, 'ks_off']].map(([on, key]) => h('button', {
            class: stripWanted() === on ? 'primary' : '',
            onClick: () => { setStripWanted(on); ui.keyStrip.update(); ui.renderPanel(); },
          }, t(key)))),
        ] : null,
        h('h3', {}, t('language')),
        h('div', { class: 'row wrap' }, [['fr', 'Français'], ['en', 'English']].map(([l, name]) => h('button', {
          class: getLang() === l ? 'primary' : '',
          onClick: () => {
            setLang(l);
            g.save();
            g.loadPlace(g.profile.place);
            ui.buildHud();
            ui.refresh();
            ui.renderPanel();
          },
        }, name))),
        // La partie dans un fichier (changer d'appareil, nouvelle adresse du jeu) : src/ui/saveGame.js.
        h('h3', {}, `💾 ${t('sv_section')}`),
        h('div', { class: 'save-tools' },
          h('button', {
            onClick: () => {
              const saved = g.save();
              // Pas pu écrire (stockage plein) : le fichier prend la partie en mémoire, la plus récente.
              // (En plein trajet, on garde la sauvegarde d'avant le départ, comme Game.save.)
              const travelling = g.tripFlow?.journey && !g.tripFlow.journey.report;
              openExport(ui, { ids: [g.profile.id], live: !saved && !travelling ? g.profile : null });
            },
          }, `💾 ${t('sv_save')}`),
          h('button', {
            onClick: () => {
              // D'abord écrire la partie : l'aperçu la compare au fichier, et la copie de secours (si on la
              // remplace) aura son tout dernier état. (Synchrone : le choix du fichier s'ouvre dans le même tap.)
              g.save();
              pickRestoreFile(ui);
            },
          }, `📂 ${t('sv_restore')}`)),
        h('p', { class: 'note' }, saveWhy()),
        isDesk() ? null : h('p', { class: 'note' }, controlsHelp()), // (au doigt : la ligne des touches, comme avant)
        // Revoir le tutoriel guidé (src/ui/tutorial.js).
        ui.tutorial ? h('button', { class: 'big', onClick: () => ui.tutorial.replay() }, `🎓 ${t('tuto_replay')}`) : null,
        // 💌 Ton avis : un petit message pour le développeur (src/ui/feedbackWindow.js ; pas dans la version « à emporter »).
        feedbackShown() ? h('button', { class: 'big', onClick: () => openFeedback(ui) }, `💌 ${t('fb_btn')}`) : null,
        // 👪 Coin des parents (src/ui/parentsCorner.js) : les données, les parties, la politique de confidentialité.
        parentsButton(ui),
        // Mise à jour du jeu installé (src/ui/updates.js) : cherche, et l'ouvre tout de suite si elle est prête.
        // Pas dans l'appli des stores : ses mises à jour passent par l'App Store et Google Play.
        APP.native ? null : h('button', {
          class: 'big',
          onClick: async (e) => {
            e.currentTarget.disabled = true;
            const { panel } = ui;
            const r = await checkForUpdate({ isWanted: () => ui.panel === panel });
            if (r === 'ready') return; // (le jeu repart avec elle)
            ui.toast(t(UPDATE_TEXTS[r]), 4500);
            ui.renderPanel();
          },
        }, `🔄 ${t('updateCheck')}`),
        h('button', {
          class: 'danger big',
          onClick: () => {
            const ok = g.stop();
            ui.closePanel();
            ui.toast(t(ok ? 'saved' : 'saveFailed'), ok ? 3000 : 6000);
            ui.showProfiles();
          },
        }, t('quit')),
      ];
    },
  });
}

// ---------------------------------------------------------------- ferme

export function openFarm(ui) {
  const g = ui.game;
  const state = { tab: 'equipment' };
  ui.openPanel({
    title: `🚜 ${t('farm')}`,
    live: true,
    render: () => {
      const p = g.profile;
      const sandbox = isSandbox(p);
      // (onglet du troupeau : seulement si moutons, chèvres ou vaches sont proposés, ou déjà à la ferme)
      const herdShown = anyAvailable(p, LIVESTOCK_IDS);
      if (state.tab === 'herd' && !herdShown) state.tab = 'equipment';
      const tabs = h('div', { class: 'tabs' }, [['equipment', `🥣 ${t('equipment')}`], ['helpers', `🧑‍🌾 ${t('helpers')}`], herdShown ? ['herd', `🐑 ${t('herd')}`] : null, ['buildings', `🏚️ ${t('fac_tab')}`]]
        .filter(Boolean).map(([k, label]) => h('button', { class: state.tab === k ? 'active' : '', onClick: () => { state.tab = k; ui.renderPanel(); } }, label)));
      const out = [tabs];

      if (state.tab === 'equipment') {
        out.push(h('p', { class: 'note' }, t('equipmentHelp')));
        // (pas de litière ni de mangeoire de bergerie tant que leurs espèces ne sont pas proposées : equipmentShown)
        out.push(h('div', { class: 'cards' }, Object.entries(EQUIPMENT).filter(([type]) => equipmentShown(p, type)).map(([type, def]) => {
          const owned = g.equipment.find((q) => q.eq.type === type);
          const who = availableEmojis(def.serves, p);
          let side;
          if (!owned && !g.isUnlocked(type)) {
            side = h('span', { class: 'lock' }, `🔒 ${t('level', { n: g.unlockLevel(type) })}`);
          } else if (!owned) {
            side = h('button', { class: 'primary', onClick: () => { g.buyEquipment(type); ui.renderPanel(); } }, sandbox ? t('install') : `${t('install')} · ${def.price} 🪙`);
          } else if (def.stock !== null && !sandbox) {
            side = h('button', { onClick: () => { g.refillEquipment(owned.eq); ui.renderPanel(); }, disabled: owned.eq.stock >= def.stock },
              `${t('refill')} · ${def.refill} 🪙`);
          } else {
            side = h('span', { class: 'card-side' }, '✅');
          }
          return h('div', { class: 'card' },
            h('span', { class: 'card-emoji' }, def.emoji),
            h('span', { class: 'card-main' },
              h('b', {}, t(`eq_${type}`)),
              h('small', {}, `${who} · ${t(`eqd_${type}`)}`),
              owned && def.stock !== null && !sandbox
                ? h('span', { class: 'mini-track' }, h('span', { class: 'mini-fill', style: { width: `${(owned.eq.stock / def.stock) * 100}%` } }))
                : null),
            side);
        })));
      }

      if (state.tab === 'helpers') {
        out.push(h('p', { class: 'note' }, sandbox ? t('helpersHelpSandbox') : t('helpersHelp')));
        out.push(h('div', { class: 'cards' }, Object.entries(HELPERS).filter(([type]) => helperShown(p, type)).map(([type, def]) => {
          const hired = p.helpers.find((x) => x.type === type && x.place === p.place);
          const locked = !hired && !g.isUnlocked(type);
          const duties = hired && def.actions ? h('div', { class: 'duties' },
            h('small', {}, t('dutiesTitle', { g: hired.sex })),
            h('div', { class: 'checks' }, def.actions.map((act) => h('label', { class: 'check' }, h('input', {
              type: 'checkbox',
              checked: (hired.duties ?? def.actions).includes(act),
              onChange: (e) => {
                const cur = new Set(hired.duties ?? def.actions);
                if (e.target.checked) cur.add(act); else cur.delete(act);
                hired.duties = [...cur];
              },
            }), ` ${t(`act_${act}`)}`)))) : null;
          if (locked) {
            return h('div', { class: 'card locked' },
              h('span', { class: 'card-emoji' }, def.emoji),
              h('span', { class: 'card-main' }, h('b', {}, t(`helper_${type}`)), h('small', {}, t(`helperd_${type}`))),
              h('span', { class: 'lock' }, `🔒 ${t('level', { n: g.unlockLevel(type) })}`));
          }
          return h('div', { class: `card ${duties ? 'with-duties' : ''}` },
            h('span', { class: 'card-emoji' }, def.emoji),
            h('span', { class: 'card-main' },
              h('b', {}, hired ? `${hired.name} · ${t(`helper_${type}`, { g: hired.sex })}` : t(`helper_${type}`)),
              h('small', {}, t(`helperd_${type}`))),
            hired
              ? h('span', { class: 'row' },
                h('button', { class: 'primary', onClick: () => ui.openHelper(hired) }, `💬 ${t('hc_talk')}`), // discuter, consignes, formation
                h('button', { onClick: async () => { if (await ui.confirm(t('fireConfirm', { name: hired.name }))) { g.fire(hired.id); ui.renderPanel(); } } }, t('fire')))
              : h('button', { class: 'primary', onClick: () => { g.hire(type); ui.renderPanel(); } }, sandbox ? t('hire') : `${t('hire')} · ${def.salary} 🪙/${t('perDay')}`),
            duties);
        })));
      }

      // ➕ Ajouter un élevage : avec les bâtiments, à la maison (les nouveaux arrivent tout de suite).
      if (state.tab === 'buildings') out.push(...facilitiesTab(ui), g.isHome ? addFarmKindButton(ui) : null);

      if (state.tab === 'herd') {
        const flock = g.animalsHere().filter((a) => SPECIES[a.species].livestock);
        const herder = g.herder();
        out.push(h('p', { class: 'note' }, t('herdHelp')));
        out.push(h('p', {}, herder ? t('herderNow', { name: herder.data.name }) : t('noHerder')));
        out.push(h('p', {}, flock.length ? t('flockCount', {
          n: flock.length,
          pen: flock.filter((a) => (a.zone ?? 'pen') === 'pen').length,
          field: flock.filter((a) => a.zone === 'field').length,
        }) : t('noFlock')));
        out.push(h('div', { class: 'grid' },
          h('button', { class: 'act', disabled: !herder || !flock.length || !!g.herding.active, onClick: () => g.startHerding('pen') }, `🏠 ${t('herdIn')}`),
          h('button', { class: 'act', disabled: !herder || !flock.length || !!g.herding.active, onClick: () => g.startHerding('field') }, `🌿 ${t('herdOut')}`)));
        out.push(h('label', { class: 'check' }, h('input', {
          type: 'checkbox',
          checked: p.farm.autoHerd,
          onChange: (e) => { p.farm.autoHerd = e.target.checked; },
        }), ` ${t('autoHerd')}`));
      }
      return out;
    },
  });
}

// Équipement de l'animal : par emplacement, avec ce qui lui va (src/ui/tack.js).
function gearSection(ui, a) {
  return animalGearSection(ui, a);
}

// ---------------------------------------------------------------- sellerie

export function openTack(ui, opts = {}) {
  // La sellerie a maintenant son catalogue et ses fiches (src/ui/tack.js) ; ce raccourci y mène.
  return openTackShop(ui, opts);
}

// ---------------------------------------------------------------- animalerie

/** Robe claire (chat blanc, Ragdoll, Sacré de Birmanie…) : texte foncé sur la pastille de la robe. */
function lightCoat(c = 0) {
  return (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255 > 0.62;
}

/** Origine et caractère typique d'une race (fiche de la race choisie à l'animalerie). */
function breedNote(b) {
  const parts = [];
  if (b.from) parts.push(t('breedFrom', { place: L(b.from) }));
  if (b.temper?.length) parts.push(t('breedTemper', { list: b.temper.map((p) => t(`p_${p}`).toLowerCase()).join(', ') }));
  return parts.length ? h('small', { class: 'breed-note' }, parts.join(' · ')) : null;
}

/**
 * Animalerie : on choisit l'espèce, la race, la couleur, le sexe et l'âge. C'est payant. choice : les réglages d'un
 * animal vu dans le magasin (src/sim/shelter.js, shopResidents) : le menu s'ouvre sur lui.
 */
export function openShop(ui, choice = null) {
  const g = ui.game;
  const pool = shopBreeds(g.profile.place, g.isHome);
  const speciesList = [...new Set(pool.map((p) => p.species))];
  // seed : la graine de l'animal qu'on achètera (marques blanches, taches) — la même dans l'aperçu 3D.
  const st = { species: speciesList[0], breed: null, colorIndex: 0, sex: 'f', stage: 'young', seed: Math.floor(Math.random() * 1e6), ...choice };
  // 🐔 les poules (src/ui/coop.js), dans une ferme qui en élève
  const hensCard = () => (g.isHome && hasFarmKind(g.profile, 'hens') ? h('div', { class: 'cards' }, coopShopCard(ui)) : null);
  const render = () => {
    // (une ferme qui n'élève que des poules : pas d'animal à vendre, mais les poules et « Ajouter un élevage »)
    if (!speciesList.length) return [hensCard(), g.isHome ? addFarmKindButton(ui) : null];
    const breeds = pool.filter((p) => p.species === st.species).map((p) => p.breed);
    if (!breeds.find((b) => b.id === st.breed)) {
      st.breed = breeds[0].id;
      st.colorIndex = 0;
    }
    const breed = breeds.find((b) => b.id === st.breed);
    const price = shopPrice(st.species, st.breed, st.stage);
    const sandbox = isSandbox(g.profile);
    const preview = createAnimal({ species: st.species, breed: st.breed, colorIndex: st.colorIndex, sex: st.sex, ageDays: stageAgeDays(st.species, st.stage), name: '', seed: st.seed });
    const chip = (label, on, fn) => h('button', { class: `small ${on ? 'primary' : ''}`, onClick: () => { fn(); ui.renderPanel(); } }, label);
    // Vignettes 3D : l'animal tel qu'il sera (race, robe, sexe, âge), et chaque race de la liste (adulte, première robe).
    const emoji = SPECIES[st.species].emoji;
    const spec = { kind: 'animal', species: st.species, breed: st.breed, colorIndex: st.colorIndex, sex: st.sex, stage: st.stage, seed: st.seed };
    // (une seule image pour l'aperçu et la fiche : la grande sert aussi à la petite ; pendant qu'une nouvelle se
    // fait, l'ancienne reste sous un voile au lieu de redevenir un emoji — pour la même race seulement : une
    // autre race repart de l'emoji, sinon l'image de la race d'avant restait sous le nom de la nouvelle)
    const pic = (w, hh, cls) => thumb(g, spec, { w, h: hh, emoji, cls, urgent: true, alt: L(breed.name), hold: `shop:${st.species}:${st.breed}` });
    const coat = coatLabel(breed.colors[st.colorIndex % breed.colors.length], st.sex);
    return [
      g.isHome ? null : h('p', { class: 'note' }, t('breederHelp')),
      moreSoonNote(),
      h('h3', {}, t('species')),
      h('div', { class: 'row wrap' }, speciesList.map((sid) => chip(`${SPECIES[sid].emoji} ${L(SPECIES[sid].name)}`, st.species === sid, () => { st.species = sid; }))),
      // Aperçu toujours visible en haut (il suit la liste quand on la fait défiler).
      h('div', { class: 'shop-preview', 'aria-live': 'polite' }, pic(132, 99, ''),
        h('div', { class: 'shop-preview-text' },
          h('b', {}, `${breed.from?.flag ? `${breed.from.flag} ` : ''}${L(breed.name)}`),
          h('small', {}, [coat, `${st.sex === 'f' ? '♀' : '♂'} ${t(st.sex === 'f' ? 'female' : 'male')}`, t(`stage_${st.stage}`)].filter(Boolean).join(' · ')),
          sandbox ? null : h('small', {}, `${price} 🪙`))),
      crossStrip(ui, st.species, g.isHome ? photoPetCard(ui) : null), // 📷 son vrai animal, 🐾 un croisé, des mélanges célèbres
      hensCard(),
      h('h3', {}, t('breed')),
      h('div', { class: 'cards' }, breeds.map((b) => h('button', {
        class: `card ${b.id === st.breed ? 'selected' : ''}`,
        onClick: () => { st.breed = b.id; st.colorIndex = 0; ui.renderPanel(); },
      },
      thumb(g, { kind: 'animal', species: st.species, breed: b.id, colorIndex: 0, sex: 'f', stage: 'adult' }, { w: 168, h: 126, emoji, cls: 'breed-thumb', alt: '' }),
      h('span', { class: 'card-main' }, h('b', {}, `${b.from?.flag ? `${b.from.flag} ` : ''}${L(b.name)}`), h('small', {}, '⭐'.repeat(b.rarity ?? 1)),
        // Chats : taille et poil de la race (catBreeds.js), sur chaque carte.
        b.desc ? h('small', { class: 'breed-desc' }, L(b.desc)) : null,
        b.id === st.breed ? breedNote(b) : null), // vague 3 : origine et caractère de la race choisie (chevaux, chats)
      h('span', { class: 'card-side' }, sandbox ? '' : h('small', {}, `${shopPrice(st.species, b.id, st.stage)} 🪙`))))),
      h('h3', {}, t('coat')),
      h('div', { class: 'row wrap' }, breed.colors.map((c, i) => h('button', {
        class: `small color-pick ${st.colorIndex === i ? 'primary' : ''}`,
        onClick: () => { st.colorIndex = i; ui.renderPanel(); },
      }, h('span', { class: 'swatch-dot', style: { background: hexColor(c.coat) } }), ` ${coatLabel(c, st.sex)}`))),
      h('h3', {}, t('sexLabel')),
      h('div', { class: 'row' }, chip(`♀ ${t('female')}`, st.sex === 'f', () => { st.sex = 'f'; }), chip(`♂ ${t('male')}`, st.sex === 'm', () => { st.sex = 'm'; })),
      h('h3', {}, t('age')),
      h('div', { class: 'row wrap' }, AGE_STAGES.map((sg) => chip(t(`stage_${sg}`), st.stage === sg, () => { st.stage = sg; }))),
      h('h3', {}, t('shopSummary')),
      animalCard(preview, pic(96, 72, '')),
      h('button', {
        class: 'primary big',
        disabled: !canAfford(g.profile, price),
        onClick: async () => {
          const name = await ui.prompt(t('chooseName'), freeName(namesInUse(g.profile)), animalCard(preview, pic(96, 72, '')));
          if (name === null) return;
          if (g.buyAnimal({ ...st }, name)) ui.closePanel();
        },
      }, sandbox ? `🛒 ${t('buy')}` : `🛒 ${t('buy')} · ${price} 🪙`),
      // 🐷 Pas assez de pièces : combien il manque, et en faire son objectif (la tirelire du HUD se remplit vers lui).
      !canAfford(g.profile, price) ? h('p', { class: 'note goal-short' }, t('tk_missing', { n: price - (g.profile.money ?? 0) })) : null,
      // (à l'élevage d'un voyage, l'objectif garde le lieu : la tirelire dira où revenir l'acheter)
      !canAfford(g.profile, price) ? goalButton(ui, { kind: 'animal', species: st.species, breed: st.breed, stage: st.stage, place: g.isHome ? undefined : g.profile.place }, { cls: 'big-goal' }) : null,
      g.isHome ? addFarmKindButton(ui) : null, // ➕ d'autres animaux ? (src/ui/farmKindsPanel.js)
    ];
  };
  ui.openPanel({ title: `🛒 ${g.isHome ? t('bld_petshop') : t('breeder')}`, render });
}
