// 🐴 Quoi de neuf ? Les nouveautés du cheval, montrées une fois aux parties déjà commencées (une nouvelle partie les
// découvre avec l'histoire de son premier cheval) ; on les revoit toutes dans ❓ Aide. Chaque ligne dit où les trouver.
// La fenêtre ne montre que celles venues depuis la dernière liste vue (since : le numéro de leur liste ; au plus les
// RECENT_LISTS dernières listes et MAX_LINES lignes) : une courte liste, pas un mur de texte. (Vingt listes : jusqu'à quinze
// versions en une nuit ; avec moins, une partie ne voyait jamais les croisements de races.)

import { h } from './dom.js';
import { t } from '../i18n.js';
import { visitAvailable } from './visit.js';
import { photoPetAvailable } from '../cloud/photoPet.js';
import { hasHorses } from '../sim/species.js'; // (ferme sans chevaux : pas les nouveautés du cheval)

/** Change quand une nouvelle liste arrive : elle est montrée une fois de plus (ses nouveautés : since, son numéro). */
export const NEWS_ID = 'cheval42';
// (look : une retouche de l'image, qui passe après les nouveautés à jouer dans la fenêtre)
export const NEWS = [
  { icon: '👋', key: 'friendVisit', since: 42, isShown: () => visitAvailable() }, // sa ferme visitée par un ami, avec un lien (sur le site : visit.js)
  { icon: '⚡', key: 'readyFarm', since: 42 }, // la ferme se bâtit pendant l'accueil (farmAhead.js)
  { icon: '🐴', key: 'threeHorses', horse: true, since: 42 }, // une nouvelle partie en un écran, et trois chevaux à choisir (quickStart.js, StarterHorses.js)
  { icon: '🏞️', key: 'brookRide', horse: true, since: 41 }, // le ruisseau et les panneaux des balades (trail/TrailScenery.js)
  { icon: '💬', key: 'plainWords', since: 41 }, // la correction des taches comprend bien plus de phrases (markReading.js)
  { icon: '⚡', key: 'lighterFarm', since: 41 }, // bêtes légères de loin, os envoyés avant le dessin (farBody.js, bonesFirst.js)
  { icon: '🌳', key: 'livingScenery', since: 41, look: true }, // herbe, arbres, bâtiments et ciel refaits
  { icon: '💧', key: 'mirrorWater', since: 41, look: true }, // reflets de l'étang, des bassins et des flaques (stillWater.js)
  { icon: '🌫️', key: 'morningMist', since: 41, look: true }, // brume au ras du sol, ombres de la lune (groundMist.js)
  { icon: '🐾', key: 'wholePets', since: 40 }, // Android : le corps manquait à la création et à l'arrivée à la ferme (ownMarks.js, farmShadows.js)
  { icon: '🎨', key: 'petSpots', since: 39 }, // son vrai animal : ses taches, dites ou touchées (petMaker.js)
  { icon: '⚡', key: 'fastStart', since: 39 }, // l'écran de lancement, et la nouvelle version toute seule (startScreen.js, updates.js)
  { icon: '💬', key: 'oneMessage', since: 39 }, // un message court et une carte à la fois ; le retour du navigateur (toastQueue.js, webBack.js)
  { icon: '🏇', key: 'easyRide', horse: true, since: 39 }, // descendre du côté libre, l'allure gardée, le deuxième doigt (bodyMove.js, heldPress.js)
  { icon: '💺', key: 'quiltedSaddle', horse: true, since: 39, look: true }, // selle et tapis matelassé (saddleWorn.js) ; clôtures et arbres qui s'effacent (fenceVeil.js)
  { icon: '📷', key: 'myPet', since: 38, isShown: () => photoPetAvailable() }, // son vrai animal d'après une photo (sur le site) : son bouton
  { icon: '🐔', key: 'realVoices', since: 38 }, // vrais enregistrements : poules, coq, chiots, chatons, canards, mouettes, langue
  { icon: '🏇', key: 'smoothMount', horse: true, since: 38 }, // la vue glisse quand on monte ou descend (placeGlide.js)
  { icon: '👥', key: 'ridersReins', horse: true, since: 38, look: true }, // élèves et visiteurs : rênes, étriers (otherRider.js)
  { icon: '🐴', key: 'steadyView', horse: true, since: 37 }, // l'écran restait noir quand on montait en selle (rideSettle.js)
  { icon: '🔇', key: 'noRobotVoice', since: 37 }, // plus de texte lu par une machine, ni de « Ho… » de synthèse
  { icon: '🤚', key: 'pictureMenu', since: 36 }, // le menu d'un animal en images, sur téléphone (animalMenu.js)
  { icon: '🏇', key: 'realMount', horse: true, since: 36 }, // il monte et descend de cheval pour de vrai (mountMove.js)
  { icon: '⭐', key: 'levelCard', since: 36 }, // la carte de chaque niveau, et ce qu'il débloque (levelCard.js)
  { icon: '✈️', key: 'tripPhotos', since: 36 }, // onze photos des lieux dans « Voyager »
  { icon: '🐾', key: 'realPrints', since: 36, look: true }, // l'empreinte de chaque animal : neige, sable, terre (trackShapes.js)
  { icon: '🐶', key: 'curledUp', since: 36, look: true }, // chiens endormis en boule, queues et poitrails, regard des chats
  { icon: '🎥', key: 'clearView', since: 36, look: true }, // arbres et murs s'effacent devant la joueuse (treeVeil.js, seeThrough.js)
  { icon: '📱', key: 'sharpPhone', since: 36, look: true }, // image plus nette sur un téléphone qui suit (phoneSharpness.js)
  { icon: '👥', key: 'variedPeople', since: 36, look: true }, // visiteurs et clients tous différents, bombe des élèves
  { icon: '🐾', key: 'followMe', since: 35 }, // « Me suivre » marche de nouveau avec toutes les espèces (Leading.js)
  { icon: '🎥', key: 'calmView', since: 35, look: true }, // la vue ne tourne plus sans fin, joystick tiré vers soi (cameraFollow.js)
  { icon: '🌳', key: 'sunnyLeaves', since: 34, look: true }, // plus de reflet blanc sur les feuilles à contre-jour (treeMaterial.js)
  { icon: '❄️', key: 'whiteRoofs', since: 33, look: true }, // toits sans tache sombre au cœur de l'hiver ; étoile à facettes
  { icon: '🎄', key: 'christmas', since: 32 }, // du 1er décembre aux Rois : sapin, lumières du toit, couronne de la porte
  { icon: '⏱️', key: 'quickOpen', since: 32, look: true }, // « La ferme se prépare… » dès qu'on touche sa partie
  { icon: '🐶', key: 'closeUp', since: 31, look: true }, // la langue des chiens essoufflés, les coussinets des chats et des petits chiens
  { icon: '🚗', key: 'driver', since: 30, look: true }, // son personnage conduit, les mains au volant ; vrai rétroviseur
  { icon: '👥', key: 'crowd', since: 30, look: true }, // le public des tribunes : visages, vestes, chapeaux
  { icon: '🐾', key: 'sureFeet', since: 30, look: true }, // les pieds et les pattes sur le plancher, avec leur ombre
  { icon: '🌿', key: 'countryside', since: 30, look: true }, // verts d'une vraie prairie, bois lointains, nuages, toits sous la neige
  { icon: '🐈', key: 'sphynxSkin', since: 30, look: true }, // la peau nue du sphynx : plis, marbrures, doigts roses
  { icon: '🚗', key: 'town', since: 29 }, // sa voiture dans la cour, la route, la rue, avec ses chiens et ses chats
  { icon: '🛍️', key: 'petMarket', since: 29 }, // la grande animalerie : essayer avant d'acheter, jouets, gamelles, médailles
  { icon: '🐄', key: 'aliveHerd', since: 29, look: true }, // yeux qui clignent, pas du troupeau, robes à la distance du jeu
  { icon: '🌲', key: 'realTrees', since: 29, look: true }, // sapins, essences de chaque pays, herbes hautes
  { icon: '🗺️', key: 'realLands', since: 29, look: true }, // mer, montagnes, un repère dans chaque direction de chaque lieu
  { icon: '🚶', key: 'realWalk', since: 29, look: true }, // le personnage vu de dos : posture, marche, cheveux, tissu
  { icon: '🩺', key: 'vetTools', since: 29, look: true }, // le cabinet du vétérinaire, ses outils tenus par la main
  { icon: '🛋️', key: 'homeInside', since: 28, look: true }, // la maison meublée, le plafond de bois, le refuge et la clinique
  { icon: '🧽', key: 'careTools', since: 28, look: true }, // éponge, brosse, étrille, cure-pied ; dessous du sabot, onglons
  { icon: '🥕', key: 'careTreats', since: 28, look: true }, // carotte, maïs, chou, pomme, sardine ; petits objets des soins
  { icon: '🤠', key: 'bigTackShop', horse: true, since: 27 }, // la sellerie en rayons, trois selles western, chapeaux, tapis tissés
  { icon: '🧺', key: 'petBeds', since: 27 }, // un panier par chien et par chat, six modèles, sept couleurs
  { icon: '🤚', key: 'realHand', since: 27, look: true }, // une vraie main articulée dans tous les soins
  { icon: '🏠', key: 'stableInside', since: 27, look: true }, // pavés, paille, foin, selles de l'écurie ; vrais troncs des chemins
  { icon: '🌾', key: 'careScenery', since: 26, look: true }, // vrai bois, paille, chaux, sable et herbe des soins ; nuages et flaques
  { icon: '🐶', key: 'petFaces', since: 26, look: true }, // regard des chiens, robe du golden, tête des lapins nains et béliers
  { icon: '⛅', key: 'realSky', since: 25, look: true }, // vrais nuages, autre ciel chaque jour, ciel de pluie et d'orage
  { icon: '🐴', key: 'groundwork', horse: true, since: 24 }, // le travail à pied, en longe ou en liberté, partout à la ferme
  { icon: '🤠', key: 'western', horse: true, since: 24 }, // tonneaux, lasso, country ; et le cross dans les activités
  { icon: '☀️', key: 'newLight', since: 23, look: true }, // lumière du ciel, relief des blancs, ombre plus claire
  { icon: '🐎', key: 'trueShadows', since: 23, look: true }, // ombres des corps sur téléphone (castBlobs.js)
  { icon: '💩', key: 'droppings', since: 23, look: true }, // crottins, bouses et flaques de chaque espèce
  { icon: '🍼', key: 'babies', since: 22 }, // présenter deux animaux, le ventre qui s'arrondit, assister à la naissance
  { icon: '🐈', key: 'blackFur', since: 22, look: true }, // reflets du ciel et du soleil sur les robes noires
  { icon: '🐾', key: 'mix', since: 21 }, // deux races au choix, à l'animalerie ou entre ses propres animaux
  { icon: '🐕', key: 'moreBreeds', since: 21 }, // dix-neuf races : chiens, chats, chevaux, lapins
  { icon: '🐑', key: 'allFur', since: 20, look: true }, // de vraies mèches pour toutes les espèces dans les soins
  { icon: '➰', key: 'neckRope', horse: true, since: 19 }, // la cordelette : en selle sans filet, ou à pied
  { icon: '🐕', key: 'dogFur', since: 19, look: true }, // de vraies mèches de poil dans les soins
  { icon: '✨', key: 'newLook', since: 18, look: true }, // lumière, neige, arbres, intérieurs, objets de la cour, têtes des animaux
  { icon: '🏡', key: 'yourFarm', since: 17 }, // choisir ses élevages, entrer dans les bâtiments, animaux du refuge, joystick à droite
  { icon: '🏮', key: 'valley', since: 16 }, // histoire en cinq chapitres, trois courses, le vallon
  { icon: '🧭', key: 'newMenu', since: 15 }, // barre du haut à cinq boutons, menu en trois groupes, messages sur le côté
  { icon: '⏱️', key: 'crossRace', horse: true, since: 15 }, // élan, caméra, sabots et poussière ; cross au dixième, médailles, appels
  { icon: '📷', key: 'photoMode', since: 15 }, // caméra libre, focale, heure, filtres et cadres
  { icon: '🏆', key: 'stableProject', horse: true, since: 15 }, // trois voies, réputation, tapis à gagner, panneau de l'écurie
  { icon: '🌳', key: 'scenery', since: 15 }, // arbres, herbe, lumière du soir, brume, qualité graphique
  { icon: '🧢', key: 'teens', since: 14 }, // six ados, tenues, couleurs, bombe ajustée, écran du personnage refait
  { icon: '🐎', key: 'fineHorses', horse: true, since: 14 }, // contour arrondi, tête affinée, robes naturelles
  { icon: '🐕', key: 'truerPets', since: 14 }, // chiens, chats, lapins, poules, coq, vrai rouge-gorge
  { icon: '🧒', key: 'realAvatar', since: 13 }, // personnages réalistes (Rocketbox), choix fille / garçon / dessiné
  { icon: '🐔', key: 'realAnimals', since: 13 }, // poules et coq réalistes, robe du cheval, chiens, moustaches
  { icon: '🧒', key: 'people', since: 12 }, // corps des enfants, femmes et hommes
  { icon: '❄️', key: 'snow', since: 12 }, // neige qui suit la météo, herbe d'hiver, ciel nuageux
  { icon: '🏡', key: 'yard', since: 12 }, // chemins, herbe, arbres, ardoise, niche, clapier, sable
  { icon: '🌳', key: 'careView', since: 12 }, // arbres, haies, collines, grange derrière les soins dehors
  { icon: '🐴', key: 'horseLook', horse: true, since: 12 }, // cils, sabots, yeux, robe mate, nœuds et boue du pansage
  { icon: '🐰', key: 'petsLook', since: 12 }, // chiens, chats, lapins, vaches, moutons, chèvres
  { icon: '🐔', key: 'hens', since: 11 }, // 🐔 le poulailler et ses œufs
  { icon: '🐴', key: 'lead', horse: true, since: 11 }, // licol, pré, poneys miniatures, amazone
  { icon: '🧑‍🏫', key: 'lessons', horse: true, since: 11 }, // cours d'équitation, 🎥 vues à cheval
  { icon: '❄️', key: 'seasons', since: 11 }, // jours courts en hiver, givre, neige
  { icon: '🩺', key: 'vet3d', since: 11 }, // examen vétérinaire en 3D
  { icon: '🌳', key: 'family', since: 11 }, // carnet de famille, 🎪 portes ouvertes
  { icon: '🤝', key: 'sell', since: 11 }, // vendre un animal
  { icon: '🪙', key: 'money', since: 10 }, // 🐷 la tirelire, le « Bravo » qui rapporte, les défis du jour et le coffre
  { icon: '👆', key: 'wishTap', since: 9 },
  { icon: '🏇', key: 'rideCard', since: 9 },
  { icon: '🤚', key: 'praise', since: 9 },
  { icon: '🧦', key: 'legMud', since: 9 },
  { icon: '💪', key: 'starsFelt', since: 9 },
  { icon: '💬', key: 'wish', since: 8 },
  { icon: '⭐', key: 'stars', since: 8 },
  { icon: '🍀', key: 'lucky', since: 8 },
  { icon: '🌬️', key: 'breath', since: 8 },
  { icon: '📸', key: 'photos', since: 8 },
  { icon: '🎃', key: 'halloween', since: 8 },
  { icon: '🃏', key: 'cards', since: 7 },
  { icon: '🔍', key: 'quirks', since: 7 },
  { icon: '🐴', key: 'bridle', since: 7 },
  { icon: '🎨', key: 'matchy', since: 7 },
  { icon: '🎂', key: 'anniv', since: 7 },
  { icon: '📖', key: 'story2' },
  { icon: '🐢', key: 'warmup' },
  { icon: '📸', key: 'memories' },
  { icon: '💞', key: 'bond' },
  { icon: '🔢', key: 'logsNum' },
  { icon: '🩺', key: 'real' },
  { icon: '🌾', key: 'ration' },
  { icon: '🧽', key: 'pansage' },
  { icon: '🐴', key: 'saddle' },
  { icon: '🦶', key: 'hooves' },
  { icon: '📒', key: 'health' },
  { icon: '☀️', key: 'day' },
  { icon: '🎯', key: 'challenge' },
  { icon: '🏅', key: 'galops' },
  { icon: '✨', key: 'coat' },
  { icon: '👂', key: 'ears' },
  { icon: '📣', key: 'call' },
  { icon: '⬆️', key: 'post' },
  { icon: '⤴️', key: 'jumps' },
  { icon: '🐎', key: 'life' },
];

/** Le numéro d'une liste (« cheval6 » → 6 ; jamais vue : 0). */
const listN = (id) => Number(/\d+$/.exec(String(id ?? ''))?.[0] ?? 0);

/** Les nouveautés venues après la liste vue seen (au plus celles des RECENT_LISTS dernières listes). */
const RECENT_LISTS = 20;
export const freshNews = (seen) => NEWS.filter((n) => (n.since ?? 0) > Math.max(listN(seen), listN(NEWS_ID) - RECENT_LISTS));

/** Au plus MAX_LINES nouveautés : celles à jouer d'abord, puis les retouches de l'image (look), s'il reste de la place. */
export const MAX_LINES = 6;
export const briefNews = (list) => [...list.filter((n) => !n.look), ...list.filter((n) => n.look)].slice(0, MAX_LINES);

/** Une nouveauté du cheval ? (marquée horse, ou d'avant la liste 10 : elles parlaient toutes de lui) */
const FIRST_MIXED_LIST = 10;
export const isHorseNews = (n) => !!n.horse || (n.since ?? 0) < FIRST_MIXED_LIST;

/**
 * Les nouveautés de cette partie : sans celles du cheval dans une ferme sans chevaux (profile absent : toutes), ni
 * celles qui n'existent pas ici (isShown : la photo, seulement sur le site).
 */
export const newsFor = (list, profile = null) => list
  .filter((n) => n.isShown?.() ?? true)
  .filter((n) => !profile || hasHorses(profile) || !isHorseNews(n));

/** La liste (pour l'aide : toutes ; pour la fenêtre : celles venues depuis la liste vue seen), pour cette partie. */
export function newsList(onlyFresh = false, seen = null, profile = null) {
  const list = onlyFresh ? briefNews(newsFor(freshNews(seen), profile)) : newsFor(NEWS, profile);
  return h('ul', { class: 'news-list' }, list.map((n) => h('li', {},
    h('span', { class: 'news-icon', 'aria-hidden': 'true' }, n.icon),
    h('span', {}, h('b', {}, t(`news_${n.key}`)), ' ', t(`news_${n.key}_d`)))));
}

/** Au début de la partie : la fenêtre, une fois, si la partie avait déjà commencé (sinon c'est noté, sans rien montrer). */
export function maybeShowNews(ui) {
  const p = ui.game?.profile;
  if (!p || p.newsSeen === NEWS_ID) return false;
  const started = p.animals.length > 0 && p.tutorial?.done !== false;
  const seen = p.newsSeen; // (la dernière liste vue : ce qui est venu depuis)
  p.newsSeen = NEWS_ID;
  if (!started || !newsFor(freshNews(seen), p).length) return false; // (rien de neuf pour cette ferme)
  ui.showModal([
    h('h2', {}, `🐴 ${t('news_title')}`),
    h('p', { class: 'note' }, t('news_intro')),
    newsList(true, seen, p),
    h('div', { class: 'row end' }, h('button', { class: 'primary', 'data-escape': true, onClick: () => ui.hideModal() }, t('news_ok'))),
  ]);
  return true;
}
