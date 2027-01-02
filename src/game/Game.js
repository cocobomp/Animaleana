// Boucle de jeu : relie la simulation (src/sim), la 3D et l'interface.

import * as THREE from 'three';
import { World } from './World.js';
import { applyFarmTones, gfx } from './gfx.js';
import { StillShadows } from './farmShadows.js'; // ombres du décor sur téléphone
import { drawWithoutNearAnimals } from './nearAnimals.js';
import { CastBlobs } from './castBlobs.js'; // silhouettes au sol de ce qui bouge, sur téléphone
import { ImageFinish } from './imageFinish.js'; // occlusion ambiante et halo (qualité haute)
import { preloadModels, loadModel, MODELS } from './assets.js';
import { preloadLeaves, preloadTextures, preloadWorldTextures, WORLD_TEX_WAIT_MS } from './textureAssets.js';
import { REAL_HORSE_KEY, horseView, realHorseBase } from './models/horseReal.js'; // cheval réaliste : chargé à part
import { REAL_DOG_KEYS, realDogBase } from './models/dogReal.js'; // chiens réalistes : chargés après le cheval
import { REAL_SHEEP_KEY, realSheepBase } from './models/sheepReal.js'; // mouton réaliste : chargé après les chiens
import { REAL_GOAT_KEY, realGoatBase } from './models/goatReal.js'; // chèvre réaliste : chargée après le mouton
import { REAL_COW_KEY, REAL_BULL_KEY, realCowBase } from './models/cowReal.js'; // vache et taureau réalistes : après la chèvre
import { hairTexture } from './models/horseHair.js';
import { PhoneSharpness } from './phoneSharpness.js'; // netteté de l'image réglée sur le téléphone
import { renderSetup, PixelBudget, SLOW_KEY, HIGH_SLOW_KEY, HIGH_SLOW_GAMES, slowHighGames } from './pixelBudget.js'; // définition et anticrénelage selon la qualité
import { mirrorWaters } from './planarWater.js'; // 💧
import { SLOW_GAMES, slowGames } from './slowGames.js';
import { createRenderer, readQuality, watchContext, POWER_PREFERENCE, QUALITY_KEY } from './webgl.js'; // WebGL 2, contexte perdu, qualité de départ
import { APP } from '../native/platform.js'; // 📱 l'appli des stores
import { REAL_CAT_KEYS, realCatBase } from './models/catReal.js'; // chats réalistes : chargés après les chiens
import { REAL_RABBIT_KEYS, realRabbitBase } from './models/rabbitReal.js'; // lapins réalistes : chargés après les chats
import { BIRD_MODEL_KEYS } from './models/henReal.js'; // poules, coq, moineau : chargés après le cheval
import { Weather3D } from './Weather3D.js';
import { Headgear } from './Headgear.js';
import { HorseBreath } from './HorseBreath.js'; // 🌬️ son souffle dans le froid
import { renderForPhoto } from './wishBubble.js'; // (photo : sans les bulles « il te demande »)
import { Player, CameraRig, placeRidePhotoCamera, restorePhotoCamera } from './Player.js';
import { AnimalEntity, setRealHorsePending } from './AnimalEntity.js';
import { Input, MENU_CODES } from './Input.js';
import { HelperEntity } from './HelperEntity.js';
import { DogTrainer } from './DogTrainer.js'; // métier éducateur canin : clients, séances, livraison
import { Herding } from './Herding.js';
import { Groundwork } from './Groundwork.js'; // 🐴 travail à pied : il tourne autour de toi
import { Leading } from './Leading.js'; // 🐴 chevaux menés au licol (à pied, à cheval)
import { HorseRoundup } from './HorseRoundup.js'; // 🐕 le chien rassemble les chevaux
import { TaskQueue } from './TaskQueue.js';
import { Interiors, setStableExt } from './Interiors.js'; // écurie et maison où l'on entre, box, corvées
import { ensureFacilities, stableExt } from '../sim/facilities.js'; // taille de l'écurie
import { Events } from './Events.js'; // événements spéciaux (orage, animal blessé…)
import { Clients } from './Clients.js'; // clients (pension, soins) et métiers
import { EQUIPMENT_MODELS } from './models/equipment.js';
import { droppingModel } from './models/droppings.js';
import { disposeModel } from './models/animalModel.js';
import {
  EQUIPMENT, HERD_SPECIES, equipmentAt, buyEquipment, refillEquipment, wantedEquipment, useEquipment,
  passiveEquipment, hireHelper, fireHelper, payHelpers, doHelperTask, tickProduce, collectProduct,
  socialMoment, graze, companionsOf, hasStock, helperTask as helperTaskFn, HELPERS, equipmentShown, helperShown,
} from '../sim/farm.js';
import { SPECIES, isOffered, coreShown, anyAvailable, hasHorses, setFarmSpecies, offeredSpeciesIds } from '../sim/species.js';
import { farmDecor } from '../sim/farmDecor.js'; // verger et potager d'une ferme sans écurie, chemin du poulailler
import { farmSpeciesOf, addFarmKind, penWord, COOP_SPOTS } from '../sim/farmKinds.js'; // les élevages de la ferme (« Ta ferme »)
import { farmTextKey } from '../ui/farmKindsTexts.js';
import { jobPayout, recordJob, goalBought, jobCheer, returnBonus } from '../sim/piggyBank.js'; // 🐷 tirelire : série des boulots, objectif d'épargne, mot de fête, bon retour
import { wellDonePreview, recordWellDone } from '../sim/wellDone.js'; // ⭐ la prime du travail bien fait
import { todayDaily, dailyJustDone, DAILY, chestGolden } from '../sim/dailyChallenges.js'; // 🎯 les défis du jour de la ferme et le coffre
import { localDay } from '../sim/saveFile.js'; // (☀️ bon retour : la date du calendrier)
import {
  NEEDS, createAnimal, tickAnimal, applyCare, careFull, bondStage, CARE, trainTrick, trainSkill, canRide, cure, checkup, mood, ageYears,
  namesInUse,
} from '../sim/animal.js';
import { minutesPerSecond, dayOf, hourOf, isNight, seasonOf, DAYS_PER_YEAR } from '../sim/time.js';
import { sunOfPlace } from '../sim/daylight.js'; // 🌅 durée du jour selon la saison
import { updateSeasonGround, showSeasonGround } from './seasonGround.js'; // ❄️
import { RideCamera } from './rideCamera.js'; // 🎥
import { FarmAhead } from './farmAhead.js'; // 🌅 la ferme se bâtit pendant l'accueil
import { arrivalTurn } from '../sim/starterHorses.js';
import { StarterHorses } from './StarterHorses.js'; // 🐴 trois chevaux attendent le nouveau joueur dans la cour
import { AfterRide } from './afterRide.js'; // 🎥 elle et son cheval dans l'image, une fois descendue
import { SeeThrough } from './seeThrough.js'; // murs et toits devant le personnage
import { ShelterPets, ShopPets } from './ShelterPets.js'; // les animaux à adopter, dans les box du refuge
import { photoFlash } from './photoFlash.js'; // l'éclair de la photo d'un souvenir
import { PhotoMode } from './PhotoMode.js'; // mode photo : caméra libre, ferme en pause
import { StableProjects } from './StableProjects.js'; // projet d'écurie, panneau à l'entrée
import { RideFeel } from './rideFeel.js'; // 🐎 la sensation à cheval
import { clearMist, fadeInMist, layMist, placeMist } from './groundMist.js'; // 🌫️ la brume couchée au ras du sol
import { GroundTracks } from './groundTracks.js';
import { SoftLeash } from './models/softLeash.js'; // 🦮
import { updateTread } from './models/treadGrass.js';
import { openRidingSchool } from '../ui/ridingSchool.js'; // 🧑‍🏫
import { PLACES, rollWeather, temperature, checkTravel, TRAVEL_MODES, placeSeason, weatherKey, previousWeather, WEATHER_BLOCK_H } from '../sim/places.js';
import { rainbowStrength, RAINBOW_SEEN, followSky, rainbowSince } from '../sim/skyWonders.js'; // 🌈 l'arc-en-ciel après la pluie
import { placeRainbowPhotoCamera } from './rainbow.js';
import { muddyGround } from '../sim/legMud.js'; // 🧦 ses chaussettes de boue
import { adoptionPrice, animalPrice, stageAgeDays } from '../sim/adoption.js';
import { checkObjectives, objectiveParams } from '../sim/objectives.js';
import { mainQuest, afterQuestsDone } from '../sim/quests.js'; // l'histoire de la ferme : fin d'un chapitre
import { loadProfile, spend, earn, canAfford, addStat, isSandbox } from '../sim/profile.js';
import { isLedInHand } from '../sim/leading.js';
import { seatStyle } from '../sim/sideSaddle.js';
import { deviceStore, saveGuarded } from '../sim/saveStore.js'; // sauvegarde qui n'écrase rien en silence
import { buildingActions, animalActionAllowed } from '../sim/buildings.js';
import { addHelperXp, tireHelper, restHelper, updateBreak, onBreak, startBreak } from '../sim/helpers.js'; // les aides progressent
import { addXp, isUnlocked, levelOf, UNLOCKS } from '../sim/progress.js';
import { digest, addDropping, dryPuddles, dirtNear, removeDroppings, scoopZone } from '../sim/droppings.js';
import { enclosure } from './nav.js';
import { missingTool, buyTool, TOOLS } from '../sim/tools.js';
import { healthDay, noteHealth, WORMER_COST, WORMER_LOW_AGAIN, HEALTH_PLAN } from '../sim/horseHealth.js'; // le carnet de santé du cheval
import { markHorseDay } from '../sim/horseDay.js'; // la journée de ton cheval
import { galopLevel, nextGalop, canTakeExam } from '../sim/galops.js'; // 🏅 les Galops
import { CALL, answerCall, cameWhenCalled } from '../sim/horseCall.js'; // 📣 appeler ton cheval
import { tapPost, postMilestone } from '../sim/posting.js'; // ⬆️ trot enlevé
import { todayChallenge, challengeJustDone, challengeDef, challengeReward, riderCtx } from '../sim/horseChallenge.js'; // 🎯 le défi du jour
import { newStars, starUnlock, starPerk } from '../sim/horseStars.js'; // ⭐ ses étoiles
import {
  GEAR, buyGear, equip, unequip, rideGear, tackUpForRide, starterTack, feltWeather, canLead, canLeash, equipHelmet, riderHelmet, LEASH_LEN,
  unsaddle, saddleUp, unbridle, bridleUp, removeVaultGear, sizeFor,
} from '../sim/gear.js';
import { openChest, CHEST_DUP } from '../sim/chestLoot.js'; // 🎁 le trésor du coffre surprise
import { PEN, FIELD } from './AnimalEntity.js';
import { Activities } from './Activities.js'; // activités : saut, balade, agility, spectacles, concours
import { Valley } from './Valley.js'; // 🏮 la vallée autour de la ferme
import { FreeJumps } from './FreeJumps.js'; // ⤴️ sauter des troncs en balade libre
import { nearFocus } from './nearFocus.js'; // 👆 l'animal (ou la porte) du bouton vert
import { Halloween } from './Halloween.js'; // 🎃 la fête d'Halloween au poney-club (fin octobre)
import { LuckyShoes } from './LuckyShoes.js'; // 🍀 le fer porte-bonheur du jour, sur le chemin de balade
import { Snowman } from './Snowman.js'; // ⛄ le bonhomme de neige de la cour
import { Babies } from './Babies.js'; // 🍼 les petits : rencontres, attente, naissances
import { OpenDay } from './OpenDay.js'; // 🎪 portes ouvertes : planches, décorations, visiteurs, chiens du refuge
import { memorialEntry } from '../sim/pedigree.js'; // 🌳 (les Souvenirs gardent la fiche de famille)
import { inShowground } from '../sim/activities.js'; // (la carrière : du sable)
import { WARMUP, WARM_FOR, warmSession, workedSession, dismountVerdict } from '../sim/warmup.js'; // 🐢 détente et retour au calme
import { newRideLog, tickRideLog, rideReport, dayLeft } from '../sim/rideLog.js'; // 🏇 la carte « Ta balade »
import { showRideCard, closeRideCard } from '../ui/rideCard.js';
import { simRules } from '../sim/difficulty.js'; // 🌱 Facile / 🔥 Hardcore
import { vitalEvents, deathAllowed, deathNoted, skipBlocked, emergencyVetFree, emergencyVetDone } from './vitals.js';
import { remember, anniversaryDue, togetherSince, BOND_MEMORIES, PHOTO_MEMORIES, PHOTO, attachPhoto } from '../sim/memories.js'; // 📸 les souvenirs de ton cheval
import { collectFact } from '../sim/horseFacts.js'; // 🃏 les cartes « Le savais-tu ? »
import { quirksOf, discoverQuirk, spookCause, noteFear, QUIRK_BOND, calmFear, FEAR_CALM, learnTaste } from '../sim/horseQuirks.js'; // 🔍 ce que tu sais de lui
import { doPraise, canPraise } from '../sim/praise.js'; // 🤚 « Bravo ! » / « Rassure-le » en selle
import { matchyOf } from '../sim/matchy.js'; // 🎨 tout assorti : tapis, guêtres et bombe
import { Beauty } from './Beauty.js'; // concours de beauté : préparation visible sur l'animal, présentation au juge
import { TrailGuide } from './TrailGuide.js'; // 🧭 métier guide de randonnée : visiteurs, balades guidées
import { RidingSchool } from './RidingSchool.js'; // 🧑‍🏫 cours d'équitation : élèves, cours dans la carrière
import './TeachSession.js'; // (inscrit la séance « teach » dans SESSION_TYPES)
import { t, ta, L, getLang, fmtHour, setTextVariant } from '../i18n.js'; // (ta : « blessée » plutôt que « malade », src/i18n.js)
// Vue d'ensemble (d'en haut) et constructions du joueur.
import { Structures } from './Structures.js';
import { ManagementView } from './ManagementView.js';
import { openStructure } from '../ui/construction.js';
import { runMenuKey } from '../ui/controls.js'; // ⌨️ J le journal, P la pause, H les touches, Échap le menu
import { isDesk } from '../ui/dom.js';
import { RIDE_TIP } from '../ui/toastQueue.js'; // 💬 un conseil qui ne vaut qu'en selle
import { openWarmCover } from '../ui/warmCover.js'; // ⏳ « La ferme se prépare… » pendant warmUp
import { AVATAR_BODY_KEY, BODY_KEYS } from './models/avatarBody.js';
import { GpuTidy } from './gpuTidy.js'; // téléphone : la mémoire de la carte graphique rendue quand elle ne sert plus
import { askShaders, canWarm, warmScene } from './farmWarmup.js'; // shaders, textures et ombres prêts avant la première image
import { whenImageIsReady } from './firstImage.js'; // le voile attend la première image
import { LaterWarmup } from './laterWarmup.js'; // ce qu'on ne voit pas en arrivant se prépare après
import { ObjectWarmer } from './objectWarmup.js';
import { watchScene } from './watchScene.js';
import { doorOf, equipmentPos, STRUCTURES, structureShown } from '../sim/construction.js';
import { applyCoreLayout, setCorePresence } from './coreLayout.js';
import { TripFlow } from './TripFlow.js'; // voyages réalistes (véhicule, trajet, pauses)
import { CompetitionVenue } from './CompetitionVenue.js'; // concours à l'extérieur : site, épreuve, podium
import './Dressage.js'; // séances de dressage (s'enregistrent dans Activities)
import './Vaulting.js'; // 🤸 voltige (s'enregistre dans Activities)
import './western/index.js'; // 🤠 western : tonneaux, lasso, country (idem)
import { Marker } from './Marker.js';
import { Arrivals, isBadTime } from './arrivals.js'; // les visiteurs des métiers arrivent chacun leur tour
import { Emitter } from './emitter.js'; // petit système d'événements (on / emit)
import { audio } from './audio.js'; // sons synthétisés : voix, pas, ambiance, interface
import { Groomer } from './Groomer.js'; // métier Toiletteur : salon, clients et leurs animaux
import { HenHouse } from './HenHouse.js'; // 🐔 le poulailler : ses poules, la ponte, leurs caquètements
import { FarmCar } from './town/FarmCar.js'; // 🚗 sa voiture, garée dans la cour ou au parking
import { Town } from './town/Town.js'; // 🏘️ la petite ville, en voiture avec ses chiens et ses chats
import { PetMarket } from './town/PetMarket.js'; // 🛍️ la grande animalerie : rayons, essais, achats
import { PetToys } from './PetToys.js'; // 🎾 les jouets achetés, à la maison
import { PetWelcome } from './petWelcome.js'; // 📷 son vrai animal arrive, devant toi
import { TownTrip } from './town/TownTrip.js'; // 🚗 l'embarquement, la route, le retour

// Animaux qu'on range dans la maison des animaux.
const PET_HOUSED = ['dog', 'cat', 'rabbit'];
const MENU_KEYS = new Set(MENU_CODES); // (J, P, H, Échap : Game.onKey)
// Attente du cheval réaliste au plus (ms après l'ouverture de la page) avant d'ouvrir une partie : un fichier en
// cache arrive tout de suite, et pendant qu'on crée son profil et son avatar il a le temps d'arriver. Sur un réseau
// très lent, la partie s'ouvre quand même, les chevaux cachés jusqu'à son arrivée (AnimalEntity.setRealHorsePending) ;
// l'ancien cheval sculpté (horseModel.js : yeux-boutons, oreilles en cornes) ne sert que si le chargement échoue.
// (1,5 s avant : sur un réseau moyen, on voyait l'ancien cheval, et on le gardait tant qu'on était monté dessus.)
export const HORSE_GRACE_MS = 8000;

// Dans un bâtiment : la force du soleil par les fenêtres selon le temps qu'il fait (src/game/insideView.js).
const ROOM_SUN = { clear: 1, cloudy: 0.4, rain: 0.1, storm: 0, snow: 0.3, fog: 0.15 };
const CARE_EMOJI = {
  feed: '🍖', water: '💧', brush: '✨', wash: '🧼', clean: '🧹', nails: '✂️', shoe: '🔨',
  pet: '❤️', treat: '🍪', play: '⚽', lunge: '⭐', liberty: '💛',
};
/** L'emoji qui monte après un soin : 🌾 le foin d'un cheval (comme son bouton Nourrir), 🍖 pour les autres. */
const careEmoji = (action, a) => (action === 'feed' && a.species === 'horse' ? '🌾' : CARE_EMOJI[action] ?? '❤️');
// (ce qu'il a pris seul à une mangeoire, un abreuvoir, une brosse : la faim d'un cheval, 🌾)
const USE_EMOJI = { hunger: '🍖', thirst: '💧', grooming: '✨' };
const ARRIVAL_PITCH = 0.14; // (rad : encore moins que WALK_PITCH, Player.js, pour voir le pays plutôt que le sol en descendant du van)
// Hors partie (écran des profils, avatar) : la ferme derrière est presque immobile, une image tous les 0,1 s suffit
// (batterie, chaleur du téléphone).
const IDLE_FRAME_S = 0.1;

/** Les élevages de la partie pour tout le jeu : les espèces proposées et les mots de la ferme (« Étable »…). */
function syncFarmKinds(profile) {
  setFarmSpecies(profile ? farmSpeciesOf(profile) : null);
  setTextVariant(profile ? penWord(profile) : null);
}

export const JOBS = [
  { id: 'walk', pay: 25, hours: 1 },
  { id: 'catsit', pay: 30, hours: 1.5, needs: ['cat'] }, // (affiché quand les chats sont proposés : anyAvailable)
  { id: 'stable', pay: 40, hours: 2, needs: ['horse'] }, // (aider à l'écurie du voisin : une ferme qui a des chevaux)
  { id: 'hay', pay: 35, hours: 2 },
];
/** Les voisins n'ont besoin de nous qu'en journée (de 8 h à 18 h, fini avant le soir), une fois par jour chacun. */
export const JOB_HOURS = { from: 8, to: 18 };

/** Pourquoi on ne peut pas faire ce petit boulot maintenant : 'done' (déjà fait aujourd'hui), 'closed' (nuit), ou null. */
export function jobBlock(profile, job, day, hour) {
  const j = profile.jobsToday;
  if (j && j.day === day && j.done.includes(job.id)) return 'done';
  if (hour < JOB_HOURS.from || hour + job.hours > JOB_HOURS.to) return 'closed';
  return null;
}

/** Les petits boulots proposés à ce profil (un boulot avec une espèce pas encore proposée n'apparaît pas). */
export const availableJobs = (profile) => JOBS.filter((j) => anyAvailable(profile, j.needs));

/**
 * 🐷 Ce qui reste possible aujourd'hui, d'après jobBlock (les règles ne changent pas) : any (encore au moins un boulot
 * avant 18 h, maintenant ou plus tard dans la journée), all (tous ceux qui restent, l'un après l'autre, finis avant
 * 18 h : la journée complète est encore possible). Pour ne rien promettre « aujourd'hui » quand il est trop tard.
 */
export function jobsStillToday(profile, jobs, day, hour) {
  const h0 = Math.max(hour, JOB_HOURS.from);
  const left = jobs.filter((j) => jobBlock(profile, j, day, h0) !== 'done');
  const hours = left.reduce((n, j) => n + j.hours, 0);
  return { any: left.some((j) => !jobBlock(profile, j, day, h0)), all: !left.length || h0 + hours <= JOB_HOURS.to };
}

export const VET_COST = { clinic: 30, home: 50 };

const _occScale = new THREE.Vector3();
const LEASH_HAND = new THREE.Vector3(); // (updateLeashes)
const LEASH_NECK = new THREE.Vector3();

// Part du détail du décor (sceneryDetail.js) à partir de laquelle la finition d'image est complète, puis légère ; en
// dessous, elle s'efface en fondu.
const FINISH_FROM_SHARE = { full: 1, light: 0.6 };

export class Game {
  constructor(container, ui) {
    this.ui = ui;
    this.quality = readQuality();
    gfx.quality = this.quality;
    // Définition et anticrénelage (src/game/pixelBudget.js) : en qualité basse sur un écran fin, 1,25 pixel par
    // point et MSAA au départ, puis selon ce que tient le téléphone (src/game/phoneSharpness.js).
    // 📱 Dans l'appli, la qualité haute est surveillée aussi (moins de pixels et plus d'ombres si c'est trop lent ;
    // retenu après HIGH_SLOW_GAMES parties lentes de suite).
    const highSlow = slowHighGames(readItem(HIGH_SLOW_KEY)) >= HIGH_SLOW_GAMES;
    const isNotedSlow = slowGames(SLOW_KEY) >= SLOW_GAMES;
    const setup = renderSetup(this.quality, window.devicePixelRatio, isNotedSlow, APP.native ? { highSlow } : null);
    // Sans WebGL 2 (ou rendu refusé) : une erreur avec son code, que src/main.js montre (src/ui/noWebGL.js).
    const renderer = createRenderer(THREE.WebGLRenderer, { antialias: setup.msaa, powerPreference: POWER_PREFERENCE });
    renderer.capabilities?.getMaxAnisotropy(); // (demandé plus tard, il attendrait tous les programmes en cours)
    renderer.setPixelRatio(setup.ratio);
    gfx.msaa = setup.msaa && renderer.getContextAttributes?.()?.antialias !== false;
    this.pixelBudget = setup.budget && setup.high ? new PixelBudget({ fallback: setup.fallback, high: true }) : null;
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = this.quality === 'high' && setup.shadows !== false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Tons neutres (src/game/gfx.js) : les hautes lumières (ciel, soleil) restent douces, les couleurs restent justes.
    applyFarmTones(renderer);
    container.prepend(renderer.domElement);
    this.renderer = renderer;
    this.finish = renderer.shadowMap.enabled ? new ImageFinish(renderer) : null;
    // (avant la première matière : sur l'image finie à l'ordinateur, dans les matières au téléphone, sauf trouvé trop lent)
    if (this.finish || !isNotedSlow) layMist({ isInImage: !!this.finish });
    // Contexte WebGL perdu : la partie est sauvegardée, la ferme s'arrête, « Un instant… », puis la page est rechargée
    // (src/game/webgl.js).
    this.glWatch = this.watchGl(renderer.domElement);

    this.gpuTidy = this.quality === 'low' ? new GpuTidy(this) : null;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 5000);
    this.beforeDraw = []; // (à dessiner avant l'image : un miroir d'eau ; chacun reçoit le jeu)
    this.world = new World(this.scene, this.quality);
    if (setup.shadows === false) this.world.sun.castShadow = false; // (📱 qualité haute déjà trouvée trop lente)
    this.world.setRenderer(renderer);
    mirrorWaters(this); // 💧
    // (un animal qui arrive en pleine partie se montre quand ses matières sont prêtes : l'image ne se fige pas)
    const isMoreComing = () => [this.dogSwap, this.catSwap, this.rabbitSwap, this.sheepSwap, this.goatSwap, this.cowSwap, this.horseSwap].some((list) => list?.length);
    this.warmer = new ObjectWarmer({ renderer, scene: this.scene, camera: this.camera, target: () => this.finish?.sceneTarget ?? null, isMoreComing });
    this.later = new LaterWarmup(this.warmer, () => this.player?.root);
    watchScene(renderer, this.scene); // (🐎 bêtes et passants légers : os envoyés d'avance, robe de loin déjà peinte)
    this.world.warmModel = (object) => (this.running && !this.warming ? this.warmer.warm(object) : null);
    this.sharpness = this.quality === 'low' ? new PhoneSharpness({ renderer, world: this.world, setup, isNotedSlow }) : null;
    // (téléphone à écran fin et pas trouvé trop lent : comme l'anticrénelage, src/game/pixelBudget.js)
    this.stillShadows = this.quality === 'low' && setup.msaa ? new StillShadows(renderer, this.world) : null;
    this.castBlobs = this.stillShadows ? new CastBlobs(this.scene, this.world) : null;
    if (this.castBlobs) fadeInMist(this.castBlobs.mesh.material);
    this.weather3d = new Weather3D(this.scene, this.quality);
    this.horseBreath = new HorseBreath(this.scene);
    this.headgear = new Headgear(this);
    this.rig = new CameraRig(this.camera);
    this.rideCamera = new RideCamera(this); // 🎥 vues à cheval : derrière, entre les oreilles, de côté
    this.afterRide = new AfterRide();
    this.input = new Input(renderer.domElement, document.getElementById('joystick'));
    this.input.onKey = (code) => this.onKey(code);
    this.input.onTap = (x, y) => this.onTap(x, y);
    this.raycaster = new THREE.Raycaster();
    // Petit cercle blanc là où on a touché le sol (renommé : game.marker est le repère réutilisable).
    this.tapRing = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.5, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.tapRing.visible = false;
    this.scene.add(this.tapRing);
    // Événements du jeu (game.on / game.emit) et repère 3D réutilisable (game.marker.show / hide).
    this.bus = new Emitter(); // (game.events = événements spéciaux)
    this.marker = new Marker(this);
    this.entities = new Map();
    this.seeThrough = new SeeThrough(); // (murs et toits devant le personnage)
    this.helpers = new Map();
    this.equipment = [];
    this.herding = new Herding(this);
    this.leading = new Leading(this);
    this.groundwork = new Groundwork(this);
    this.horseRoundup = new HorseRoundup(this);
    this.tasks = new TaskQueue(this);
    this.interiors = new Interiors(this);
    this.events = new Events(this);
    this.arrivals = new Arrivals({ clock: () => this.profile?.clock ?? 0, isQuiet: () => isBadTime(this) }); // (avant les métiers qui l'utilisent)
    this.clients = new Clients(this); // visiteurs, animaux confiés, métiers
    this.activities = new Activities(this);
    this.freeJumps = new FreeJumps(this); // ⤴️ les troncs du chemin de balade
    this.valley = new Valley(this); // 🏮 la vallée : histoire, courses, vallon
    this.shopPets = new ShopPets(this); // (et ceux à vendre, à l'animalerie)
    this.shelterPets = new ShelterPets(this); // les animaux à adopter, visibles dans les box du refuge
    this.photoMode = new PhotoMode(this);
    this.stableProjects = new StableProjects(this);
    this.tracks = new GroundTracks(this); // 👣 traces dans la neige et le sable
    this.rideFeel = new RideFeel(this); // 🐎 sabots, poussière, caméra qui respire
    this.rig.feel = (dt, first) => this.rideFeel.camera(dt, first);
    this.halloween = new Halloween(this); // 🎃 citrouilles-lanternes et chasse aux citrouilles
    this.luckyShoes = new LuckyShoes(this); // 🍀 le fer du jour, puis sur la porte de son box
    this.snowman = new Snowman(this); // ⛄ quand la neige tient, un bonhomme de neige devant la maison
    this.openDay = new OpenDay(this); // 🎪 portes ouvertes (src/game/OpenDay.js)
    this.babies = new Babies(this); // 🍼 rencontres, attente, naissances (src/game/Babies.js)
    this.beauty = new Beauty(this); // concours de beauté (game.beauty)
    this.dogTrainer = new DogTrainer(this);
    this.trailGuide = new TrailGuide(this); // 🧭 guide de randonnée
    this.ridingSchool = new RidingSchool(this); // 🧑‍🏫 cours d'équitation
    this.droppingMeshes = new Map();
    this.timeScale = 1; // 0 = pause
    this.profile = null;
    this.running = false;
    this.simAcc = 0;
    this.checkAcc = 0;
    this.saveAcc = 0;
    this.focus = null;
    this.structures = new Structures(this);
    this.mgmt = new ManagementView(this);
    this.tripFlow = new TripFlow(this);
    // Sons (src/game/audio.js) : l'animal répond quand on s'occupe de lui, petits sons sur ⏩ et ×2/×4.
    this.audio = audio;
    this.on('care', ({ a, action }) => this.entities.get(a.id)?.speak(['pet', 'treat', 'play', 'feed', 'water'].includes(action) ? 'happy' : null));
    // Le personnage fait le geste du soin (verser, brosser, caresser…), tourné vers l'animal.
    this.on('care', ({ a, action }) => this.player?.careGesture?.(action, this.entities.get(a.id)));
    this.on('adopted', (a) => setTimeout(() => this.entities.get(a.id)?.speak('happy'), 350));
    this.on('skip', (hours) => audio.ui(hours > 0 ? 'skip' : 'cancel'));
    this.on('timeFast', () => audio.ui('fast'));
    this.venue = new CompetitionVenue(this); // concours à l'extérieur (site, épreuve, podium)
    this.groomer = new Groomer(this); // salon de toilettage (métier Toiletteur)
    this.henHouse = new HenHouse(this); // 🐔 le poulailler
    this.town = new Town(this); // 🏘️ la petite ville
    this.petMarket = new PetMarket(this); // 🛍️ la grande animalerie
    this.petToys = new PetToys(this); // 🎾 ses jouets, à la maison
    this.petWelcome = new PetWelcome(this); // 📷 son vrai animal arrive
    this.farmCar = new FarmCar(this);
    this.townTrip = new TownTrip(this);
    this.starters = new StarterHorses(this); // 🐴 les trois chevaux du début
    this.ahead = new FarmAhead(this); // 🌅

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save();
    });
    window.addEventListener('pagehide', () => this.save());
    this.clock = new THREE.Clock();
    renderer.setAnimationLoop((now) => this.frame(now));
    // Modèles 3D (GLB) : chargés pendant l'écran des profils ; start() attend les petits (arbres, rochers…).
    // Le cheval réaliste (≈ 0,75 Mo) n'est attendu qu'un court instant après l'ouverture de la page (assez pour
    // un fichier déjà en cache) : sur un réseau lent, la partie s'ouvre avec le cheval sculpté (horseModel.js)
    // et les chevaux prennent le réaliste dès qu'il arrive (onRealHorse).
    // (le cheval est demandé après les petits : sur un réseau lent, il ne leur prend pas la bande passante)
    this.modelsLoaded = false;
    this.horseSwap = [];
    this.dogSwap = [];
    this.catSwap = [];
    this.rabbitSwap = [];
    this.sheepSwap = [];
    this.goatSwap = [];
    this.cowSwap = [];
    const grace = new Promise((r) => setTimeout(r, HORSE_GRACE_MS));
    setRealHorsePending(true);
    const dogKeys = Object.values(REAL_DOG_KEYS);
    const catKeys = Object.values(REAL_CAT_KEYS);
    const rabbitKeys = Object.values(REAL_RABBIT_KEYS);
    const others = preloadModels(Object.keys(MODELS).filter((k) => k !== REAL_HORSE_KEY && k !== REAL_SHEEP_KEY && k !== REAL_GOAT_KEY
      && k !== REAL_COW_KEY && k !== REAL_BULL_KEY
      && !dogKeys.includes(k) && !catKeys.includes(k) && !rabbitKeys.includes(k) && !BIRD_MODEL_KEYS.includes(k)
      // (personnages réalistes, 0,4 à 0,75 Mo chacun : demandés par chaque personnage qui en a besoin, avatarBody.js)
      // (corps dessinés, 0,6 Mo : pareil, et tous après le cheval)
      && !k.startsWith('human_') && !k.startsWith(AVATAR_BODY_KEY)));
    const horse = others.then(() => loadModel(REAL_HORSE_KEY));
    // (les textures photographiées des scènes de soin, ≈ 150 Ko : textureAssets.js)
    others.then(() => preloadTextures());
    // Chiens réalistes (shiba ≈ 0,85 Mo, jack ≈ 0,5 Mo) : demandés après le cheval, jamais attendus à l'ouverture ;
    // les chiens prennent le modèle réaliste dès qu'il arrive (onRealDogs), le procédural en attendant.
    this.realDogsReady = horse.then(() => Promise.all(dogKeys.map((k) => loadModel(k)))).then((list) => {
      if (list.some(Boolean)) this.onRealDogs(list);
      return list.filter(Boolean).length;
    });
    // Chats réalistes (≈ 0,95 Mo, le même modèle pour tous les âges) : demandés après les chiens, jamais attendus ; les chats
    // prennent le modèle réaliste dès qu'il arrive (onRealCats), le chat procédural (catModel.js) en attendant.
    this.realCatsReady = this.realDogsReady.then(() => Promise.all(catKeys.map((k) => loadModel(k)))).then((list) => {
      if (list.some(Boolean)) this.onRealCats(list);
      return list.filter(Boolean).length;
    });
    // Oiseaux réalistes (poule ≈ 0,17 Mo, coq ≈ 0,21 Mo, moineau ≈ 0,08 Mo) et corps dessinés : demandés après les chiens,
    // jamais attendus ; les objets du jour des scènes de soin prennent les oiseaux dès qu'ils sont là (care/extras.js).
    this.realDogsReady.then(() => preloadModels([...BIRD_MODEL_KEYS, ...Object.values(BODY_KEYS)]));
    // Lapins réalistes (lapin gris ≈ 0,6 Mo, bélier ≈ 0,45 Mo) : demandés après les chats, jamais attendus ; les lapins
    // prennent le modèle réaliste dès qu'il arrive (onRealRabbits), le lapin procédural (animalModel.js) en attendant.
    this.realRabbitsReady = this.realCatsReady.then(() => Promise.all(rabbitKeys.map((k) => loadModel(k)))).then((list) => {
      if (list.some(Boolean)) this.onRealRabbits(list);
      return list.filter(Boolean).length;
    });
    // Mouton réaliste (≈ 0,5 Mo) : demandé après les chiens, jamais attendu ; les moutons prennent le modèle réaliste
    // dès qu'il arrive (onRealSheep), le procédural en attendant.
    this.realSheepReady = this.realDogsReady.then(() => loadModel(REAL_SHEEP_KEY)).then((gltf) => {
      if (gltf) this.onRealSheep(gltf);
      return !!gltf;
    });
    // Chèvre réaliste (≈ 0,53 Mo) : demandée après le mouton, jamais attendue ; les chèvres prennent le modèle réaliste
    // dès qu'il arrive (onRealGoats), la chèvre procédurale en attendant.
    this.realGoatReady = this.realSheepReady.then(() => loadModel(REAL_GOAT_KEY)).then((gltf) => {
      if (gltf) this.onRealGoats(gltf);
      return !!gltf;
    });
    // Vache réaliste (≈ 0,75 Mo) et taureau (≈ 0,6 Mo) : demandés après la chèvre, jamais attendus ; les vaches prennent
    // le modèle réaliste dès qu'il arrive (onRealCows), la vache procédurale en attendant.
    this.realCowReady = this.realGoatReady.then(() => Promise.all([loadModel(REAL_COW_KEY), loadModel(REAL_BULL_KEY)])).then((list) => {
      if (list.some(Boolean)) this.onRealCows(list);
      return list.filter(Boolean).length;
    });
    // Sol, murs et toits de la ferme (≈ 1,5 Mo de photos, textureAssets.js) : attendus au plus WORLD_TEX_WAIT_MS avant
    // de construire la ferme ; plus tard (réseau lent), le sol peint passe aux photos dès qu'elles arrivent.
    const texStart = performance.now();
    const isAutumn = seasonOf(new Date()) === 'autumn';
    const worldTextures = preloadWorldTextures({ hasLeaves: isAutumn }).then(() => {
      this.worldTexturesMs = Math.round(performance.now() - texStart); // (mesure : temps de chargement des photos)
      this.world?.refreshGroundPhotos?.();
    });
    const worldTexturesOrLate = Promise.race([worldTextures, new Promise((r) => setTimeout(r, WORLD_TEX_WAIT_MS))]);
    this.modelsReady = Promise.all([others, Promise.race([horse, grace]), worldTexturesOrLate])
      .then(([n]) => { this.modelsLoaded = true; return n; });
    // (les bruitages, 1,4 Mo : après ce que la ferme attend, les sons fabriqués en attendant)
    this.audio.samplesAfter = this.modelsReady;
    if (!isAutumn) this.realCowReady.then(preloadLeaves).then(() => this.world?.refreshGroundPhotos?.());
    this.realHorseReady = horse.then((gltf) => {
      if (gltf) this.onRealHorse(gltf);
      else this.showFallbackHorses(); // (chargement impossible : l'ancien cheval, plutôt que pas de cheval)
      return !!gltf;
    });
  }

  /**
   * Le cheval réaliste est chargé. La texture des crins puis ses données de repos (≈ 0,3 s de calcul, une fois)
   * sont faites juste après, hors de l'image en cours ; puis les chevaux déjà là avec le modèle de repli prennent le
   * réaliste, un par image (Game.frame : swapRealHorses), et les vignettes de chevaux sont refaites.
   */
  onRealHorse(gltf) {
    // (texture des crins, faite en code une fois : ≈ 30 ms, dans sa propre tâche plutôt qu'au premier cheval)
    setTimeout(() => hairTexture(), 0);
    setTimeout(() => {
      try {
        realHorseBase(gltf);
      } catch (err) {
        console.warn('Cheval réaliste : préparation impossible', err);
        this.showFallbackHorses();
        return;
      }
      setRealHorsePending(false);
      for (const e of this.allEntities()) if (e.data.species === 'horse' && !e.model?.real) this.horseSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 30);
  }

  /** Le cheval réaliste ne viendra pas (réseau coupé, fichier abîmé) : les chevaux cachés en l'attendant reprennent l'ancien modèle. */
  showFallbackHorses() {
    setRealHorsePending(false);
    for (const e of this.allEntities()) {
      if (!e.waitingReal) continue;
      e.waitingReal = false;
      if (e.model?.root) e.model.root.visible = true;
      if (e.scaleGroup) e.scaleGroup.visible = true;
    }
  }

  /**
   * Les chiens réalistes sont chargés (l'un, l'autre ou les deux). Leurs données de repos sont tirées des GLB juste
   * après, hors de l'image en cours ; puis les chiens au modèle de repli prennent le réaliste, un par image
   * (swapRealDogs), et les vignettes d'animaux et d'équipement sont refaites.
   */
  onRealDogs(list) {
    setTimeout(() => {
      const kinds = Object.keys(REAL_DOG_KEYS);
      list.forEach((gltf, i) => {
        if (!gltf) return;
        try {
          realDogBase(gltf, kinds[i]);
        } catch (err) {
          console.warn('Chien réaliste : préparation impossible', kinds[i], err);
        }
      });
      for (const e of this.allEntities()) if (e.data.species === 'dog' && !e.model?.realDog) this.dogSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 60);
  }

  /**
   * Le modèle des chats réalistes est chargé. Ses données de repos sont tirées du GLB juste
   * après, hors de l'image en cours ; puis les chats au modèle de repli prennent le réaliste, un par image
   * (swapRealCats), et les vignettes d'animaux et d'équipement sont refaites.
   */
  onRealCats(list) {
    setTimeout(() => {
      const kinds = Object.keys(REAL_CAT_KEYS);
      list.forEach((gltf, i) => {
        if (!gltf) return;
        try {
          realCatBase(gltf, kinds[i]);
        } catch (err) {
          console.warn('Chat réaliste : préparation impossible', kinds[i], err);
        }
      });
      for (const e of this.allEntities()) if (e.data.species === 'cat' && !e.model?.realCat) this.catSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 90);
  }

  /**
   * Les lapins réalistes sont chargés. Leurs données de repos sont tirées des GLB juste
   * après, hors de l'image en cours ; puis les lapins au modèle de repli prennent le réaliste, un par image
   * (swapRealRabbits), et les vignettes d'animaux sont refaites.
   */
  onRealRabbits(list) {
    setTimeout(() => {
      const kinds = Object.keys(REAL_RABBIT_KEYS);
      list.forEach((gltf, i) => {
        if (!gltf) return;
        try {
          realRabbitBase(gltf, kinds[i]);
        } catch (err) {
          console.warn('Lapin réaliste : préparation impossible', kinds[i], err);
        }
      });
      for (const e of this.allEntities()) if (e.data.species === 'rabbit' && !e.model?.realRabbit) this.rabbitSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 120);
  }

  /**
   * Un lapin au modèle de repli prend le lapin réaliste (un par image). Pas pendant une séance qui le guide (jeux du
   * clapier, lapin-hop, agility, spectacle, concours), porté dans les bras ni sur la table du salon : il attend son tour.
   */
  swapRealRabbits() {
    const list = this.rabbitSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realRabbit) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable || e.carried) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (e.model?.realRabbit) return;
    }
  }

  /**
   * Un chat au modèle de repli prend le chat réaliste (un par image). Pas pendant une séance qui le guide (spectacle,
   * concours), porté dans les bras, sur la table du salon ni perché sur une barrière : il attend son tour.
   */
  swapRealCats() {
    const list = this.catSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realCat) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable || e.carried || e.perch) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (e.model?.realCat) return;
    }
  }

  /**
   * Le mouton réaliste est chargé. Ses données de repos sont tirées du GLB juste après, hors de l'image en cours ; puis
   * les moutons au modèle de repli prennent le réaliste, un par image (swapRealSheep), et les vignettes sont refaites.
   */
  onRealSheep(gltf) {
    setTimeout(() => {
      try {
        realSheepBase(gltf);
      } catch (err) {
        console.warn('Mouton réaliste : préparation impossible', err);
        return;
      }
      for (const e of this.allEntities()) if (e.data.species === 'sheep' && !e.model?.realSheep) this.sheepSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 90);
  }

  /**
   * La chèvre réaliste est chargée : données de repos tirées du GLB juste après, hors de l'image en cours ; puis les
   * chèvres au modèle de repli prennent la réaliste, une par image (swapRealGoats), et les vignettes sont refaites.
   */
  onRealGoats(gltf) {
    setTimeout(() => {
      try {
        realGoatBase(gltf);
      } catch (err) {
        console.warn('Chèvre réaliste : préparation impossible', err);
        return;
      }
      for (const e of this.allEntities()) if (e.data.species === 'goat' && !e.model?.realGoat) this.goatSwap.push(e);
      this.thumbs?.modelsChanged?.();
    }, 90);
  }

  /**
   * La vache (ou le taureau) réaliste est chargée : données de repos tirées des GLB juste après, hors de l'image en cours
   * (l'un après l'autre : ≈ 0,1 à 0,3 s chacun) ; puis les vaches au modèle de repli prennent la réaliste, une par image
   * (swapRealCows), et les vignettes sont refaites.
   */
  onRealCows(list) {
    const todo = list.filter(Boolean);
    const next = () => {
      const gltf = todo.shift();
      if (gltf) {
        try {
          realCowBase(gltf);
        } catch (err) {
          console.warn('Vache réaliste : préparation impossible', err);
        }
        if (todo.length) {
          setTimeout(next, 60);
          return;
        }
      }
      for (const e of this.allEntities()) if (e.data.species === 'cow' && !e.model?.realCow) this.cowSwap.push(e);
      this.thumbs?.modelsChanged?.();
    };
    setTimeout(next, 90);
  }

  /**
   * Une vache au modèle de repli prend la vache réaliste (une par image). Pas quand elle est menée (troupeau), guidée par
   * une activité (van, concours, spectacle), en pose ni sur la table : elle attend son tour. (Un taureau dont le GLB
   * manque garde la vache procédurale : on passe à la suivante.)
   */
  swapRealCows() {
    const list = this.cowSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realCow) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable) continue;
      list.splice(i--, 1);
      e.rebuildModel();
      if (e.model?.realCow) return;
    }
  }

  /**
   * Une chèvre au modèle de repli prend la chèvre réaliste (une par image). Pas quand elle est menée (troupeau), guidée
   * par une activité (van, concours, spectacle, agility), en pose, sur la table du salon ni en train de monter dans le
   * van : elle attend son tour.
   */
  swapRealGoats() {
    const list = this.goatSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realGoat) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (e.model?.realGoat) return;
    }
  }

  /**
   * Un mouton au modèle de repli prend le mouton réaliste (un par image). Pas quand il est mené (troupeau), guidé par
   * une activité (van, concours, spectacle), en pose ni sur la table du salon : il attend son tour.
   */
  swapRealSheep() {
    const list = this.sheepSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realSheep) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (e.model?.realSheep) return;
    }
  }

  /**
   * Un chien au modèle de repli prend le chien réaliste (un par image). Pas pendant une séance qui le guide, une
   * démonstration de l'éducateur, sur la table du salon ni quand il conduit le troupeau : il attend son tour.
   */
  swapRealDogs() {
    const list = this.dogSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.realDog) {
        list.splice(i--, 1);
        continue;
      }
      if (e.scripted || e.herdCtrl || e.posing || e.onTable) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (e.model?.realDog) return;
    }
  }

  /**
   * Tous les animaux de la scène : ceux de la partie, ceux en visite au salon de toilettage, l'animal du client
   * qui attend (vétérinaire, pension : src/game/Clients.js) ou qui repart, le chien du maître en visite.
   */
  allEntities() {
    const out = [...this.entities.values()];
    for (const v of this.groomer?.visitors?.values() ?? []) if (v.e) out.push(v.e);
    for (const v of this.groomer?.leaving ?? []) if (v.e) out.push(v.e);
    if (this.clients?.visitor?.e) out.push(this.clients.visitor.e);
    for (const l of this.clients?.leaving ?? []) if (l.e) out.push(l.e);
    if (this.dogTrainer?.visitor?.e) out.push(this.dogTrainer.visitor.e);
    out.push(...(this.starters?.all() ?? []));
    return [...new Set(out)];
  }

  /**
   * Un cheval au modèle de repli prend le cheval réaliste (un par image : la première construction d'une race
   * coûte quelques dizaines de ms). Pas pendant qu'on le monte, qu'une séance le guide ou qu'on le mène :
   * il attend son tour.
   */
  swapRealHorses() {
    const list = this.horseSwap;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const here = e.root?.parent && !e.disposed;
      if (!here || e.model?.real) {
        list.splice(i--, 1);
        continue;
      }
      // (le cheval monté : dès qu'il s'arrête, en balade libre — avant, on gardait l'ancien tant qu'on était dessus)
      const pl = this.player;
      const mounted = pl?.mount === e;
      if (mounted && (pl.speed > 0.05 || this.activities?.active || e.scripted)) continue;
      if (!mounted && (e.ridden || e.scripted || e.herdCtrl || e.posing)) continue;
      list.splice(i, 1);
      e.rebuildModel();
      if (mounted) {
        pl.rideRest = undefined;
        pl.seat?.(); // (la cavalière se remet en selle sur le nouveau modèle : hauteur, étriers, rênes)
      }
      return;
    }
  }

  // ---------------------------------------------------------------- partie

  /**
   * Ouvre la partie. Renvoie false si elle est déjà ouverte dans un autre onglet ou une autre fenêtre (registre
   * des parties ouvertes, branché par src/main.js sur this.openElsewhere) : deux onglets sur la même partie se
   * remplaceraient l'un l'autre à chaque sauvegarde.
   */
  start(profile) {
    if (this.openElsewhere?.(profile.id)) {
      this.ui.toast(t('cloud_openElsewhere'), 8000);
      return false;
    }
    if (!this.modelsLoaded) {
      // Partie « en train de s'ouvrir » (comptée comme ouverte par la synchro, src/main.js). Quand elle démarre
      // vraiment, on la relit sur l'appareil : une synchro a pu la mettre à jour pendant le chargement des modèles.
      this.opening = profile;
      this.emit('opening', profile);
      this.modelsReady.then(() => {
        if (this.opening !== profile) return; // une autre partie a été choisie entre-temps
        this.opening = null;
        this.start(loadProfile(profile.id) ?? profile);
      });
      return;
    }
    this.opening = null;
    this.profile = profile;
    syncFarmKinds(profile); // les élevages de cette ferme : espèces proposées, bâtiments, mots (src/sim/farmKinds.js)
    // Version de départ sur l'appareil : Game.save ne l'écrasera pas en silence si quelqu'un d'autre l'a changée.
    this.savedAt = profile.updatedAt;
    this.savedKey = null;
    this.otherCopy = null; // la copie de secours faite pendant cette partie (une seule, mise à jour ensuite)
    this.rig.mode = profile.settings.camera ?? 'third';
    this.rideCamera.riding = false; // (la vue à cheval de cette partie, dès qu'on monte)
    this.player = this.player ?? new Player(this.scene, this.world, profile.avatar);
    this.player.setAvatar(profile.avatar);
    // Bruit des pas selon le sol (herbe, terre, plancher, pierre…) ; à cheval, les sabots : src/game/rideFeel.js.
    this.player.onStep = (running) => {
      const surface = this.surfaceAt();
      audio.step(surface, running);
      this.rideFeel.footDown(surface);
    };
    // Balade libre à cheval : le cheval trop fatigué pour galoper, ou qui fait un écart (src/sim/riding.js).
    this.player.onGait = (gait, why) => {
      const m = this.player.mount?.data;
      if (!m) return;
      if (why === 'tired' || why === 'exhausted') this.ui.toast(t(`ride_${why}`, { name: m.name, g: m.sex }), 4500);
      else if (why === 'graze') this.ui.toast(t('ride_graze', { name: m.name, g: m.sex }), 6000, RIDE_TIP);
      else if (why === 'sitTrot') this.ui.toast(t('ride_sitTrot', { name: m.name, g: m.sex }), 6000, RIDE_TIP);
      // 🐢 la détente (src/sim/warmup.js) : dit les premières fois seulement
      else if (why === 'cold' || why === 'warm') {
        const k = why === 'cold' ? 'warmTipCold' : 'warmTipOk';
        const n = this.profile[k] ?? 0;
        if (n < 3) {
          this.profile[k] = n + 1;
          this.ui.toast(t(`ride_${why}`, { name: m.name, g: m.sex }), why === 'cold' ? 6500 : 3500, RIDE_TIP);
        }
      }
      else if (why === 'spook') {
        // 🔍 Le plus souvent, sa peur à lui (src/sim/horseQuirks.js) : la deuxième fois, tu as compris ; ensuite, le jeu
        // te rappelle de lui parler doucement.
        const cause = spookCause(m);
        this.player.spookCause = cause; // (🤚 rassuré juste après : Game.praiseHorse)
        const seen = noteFear(m, cause);
        if (seen === 'again') this.ui.toast(t('ride_spookAgain', { name: m.name, g: m.sex, what: t(`qk_fear${cause}`) }), 5000);
        else this.ui.toast(t('ride_spook', { name: m.name, g: m.sex, what: t(`ride_spookWhat${cause}`) }), 5000);
        audio.animal('horse', 'sad', m.id); // (il s'ébroue)
        if (seen === 'discovered') this.quirkFound(m, 'fear');
      }
      this.ui.updateGaitPad?.();
    };
    // Le cheval gourmand ne s'arrête pour brouter que sur l'herbe (pas dans la carrière, ni sur le chemin).
    this.player.onGrass = () => this.surfaceAt() === 'grass';
    this.player.others = () => this.allEntities(); // (elle descend du côté libre : src/game/dismountPlace.js)
    // Trois secondes de galop d'affilée (une fois par balade) : le chapitre « au trot, puis au galop ».
    this.player.onCanter = () => {
      addStat(this.profile, 'rideCanter');
      this.remember(this.player.mount?.data, 'firstCanter');
    };
    audio.configure(profile.settings.sound);
    audio.setActive(true);
    // Anciennes sauvegardes : un cheval dessellé gardait son filet au box et au pré. On le range (en silence).
    for (const a of profile.animals) {
      if (a.species === 'horse' && !a.client && !a.guest && a.location === profile.place && a.gear?.bridle && !a.gear.saddle) unbridle(profile, a, { home: this.isHome });
    }
    this.skyWas = null; // 🌈 (une autre partie : le ciel de la précédente ne compte pas)
    this.loadPlace(profile.place, { onScenery: () => this.askScenery() });
    this.running = true;
    this.arrivedAt = performance.now();
    this.clock.getDelta();
    this.warmUp?.(profile);
    this.ui.onStart(this);
    // Pendant le tutoriel guidé, c'est le guide qui explique quoi faire.
    if (profile.animals.length === 0 && profile.tutorial?.done !== false) this.ui.toast(t(farmTextKey('welcome', offeredSpeciesIds()), { name: profile.name }), 7000);
    // ☀️ Bon retour (un nouveau jour du calendrier) : un peu après l'ouverture, une fois fermée la fenêtre « Quoi de
    // neuf ? » (1,2 s) ou une autre (on réessaie chaque seconde, une minute au plus) : le message se voit, et la fête part.
    const welcome = (tries = 60) => {
      if (!this.running || this.profile !== profile) return;
      if ((this.warming || this.ui.isBlocking?.()) && tries > 0) return void setTimeout(() => welcome(tries - 1), 1000);
      this.welcomeBack();
    };
    setTimeout(welcome, 2500);
    this.emit('start', profile);
  }

  /**
   * ⏳ Avant la première image de la partie : shaders compilés sans bloquer, textures et géométries envoyées à la
   * carte graphique par petits lots (src/game/farmWarmup.js), derrière « La ferme se prépare… » et sa barre. Sans cela, la
   * première image figeait l'écran 1,7 s (bien plus sur un téléphone). Pendant ce temps, frame() ne fait rien (ni temps
   * de jeu ni image) ; une partie quittée entre-temps arrête la préparation.
   */
  warmUp(profile) {
    if (!canWarm(this.renderer)) return;
    const cover = openWarmCover();
    const token = {};
    this.warming = token;
    const done = () => {
      if (this.warming !== token) return void cover.close();
      this.isVeiled = true; // (rien d'autre à la carte graphique avant que cette image se voie)
      try {
        this.openFarm();
      } finally {
        whenImageIsReady(this.renderer.getContext(), () => {
          this.isVeiled = false;
          cover.close();
          this.ui.nextToast?.(); // (les messages qui attendaient le départ du voile)
        });
      }
    };
    this.readyScene();
    warmScene(this.renderer, this.scene, this.camera, {
      onProgress: (part) => cover.set(part),
      opening: this.openingView(),
      isCancelled: () => this.warming !== token || this.profile !== profile || !this.running,
    }).catch((err) => console.warn('[warmUp] préparation interrompue', err)).finally(done);
  }

  /** Le ciel d'abord : les matières se compilent avec son reflet, sinon la première image les recompile. */
  readyScene() {
    try { this.world.updateSky(this.hour, this.weather, this.player.position, this.sun); } catch (err) { console.warn('[warmUp] ciel', err); }
    this.interiors.hideFarRooms(this.player.position); // (le mobilier où l'on n'est pas : préparé après)
  }

  /** Ce que l'enfant voit en arrivant, sur un téléphone ordinaire (openingPlan.js). */
  openingView() {
    return this.quality === 'low' ? { later: this.later, view: { eye: this.player.position, yaw: this.rig.yaw } } : undefined;
  }

  /** Le décor est construit, pas encore les animaux : la carte graphique commence pendant ce temps (farmWarmup.js). */
  askScenery() {
    if (!canWarm(this.renderer)) return;
    this.readyScene();
    askShaders(this.renderer, this.scene, this.camera, this.openingView());
  }

  /** La ferme est prête, encore derrière son voile. */
  openFarm() {
    this.warming = null;
    this.warmer.learn();
    this.sharpness?.begin();
    this.clock.getDelta(); // (le temps de la préparation ne compte pas dans la partie)
    this.frame(); // (la première image, de loin la plus longue)
    this.sharpness?.tryOut(() => this.draw()); // (un téléphone inconnu montre ce qu'il sait faire)
  }

  /**
   * ☀️ Bon retour (src/sim/piggyBank.js returnBonus) : la première ouverture de la partie un nouveau jour du calendrier
   * (un vrai jour, pas un jour de jeu), après l'histoire du début : +10 🪙 et « Bon retour ! ». Pas de série : un jour
   * sauté ne fait rien perdre. Bac à sable : le mot, sans pièces. Renvoie le résultat de returnBonus.
   */
  welcomeBack(now = Date.now()) {
    const p = this.profile;
    if (!p) return null;
    const r = returnBonus(p, localDay(now), Number.isFinite(p.createdAt) ? localDay(p.createdAt) : '');
    if (!r.word) return r;
    earn(p, r.coins);
    addStat(p, 'returns');
    if (r.coins) audio.ui('coin');
    this.ui.toast(r.coins ? t('back_gift', { n: r.coins }) : t('back_hello'), 6000, { quiet: 'word' }); // (téléphone : le mot de fête suffit)
    this.ui.celebrate?.({ word: t('cel_back') });
    this.save?.();
    return r;
  }

  /** Événements : game.on('adopted', fn), game.emit('adopted', a). */
  on(name, fn) {
    return this.bus.on(name, fn);
  }

  emit(name, data) {
    this.bus.emit(name, data);
  }

  stop() {
    this.freeJumps?.cancel(); // (cross en cours : arrêté, sa flèche retirée)
    this.valley?.clear(); // 🏮 (personnages et course de la vallée)
    this.shopPets?.clear();
    this.shelterPets?.clear(); // (les pensionnaires du refuge)
    this.starters?.clear();
    this.tasks.clear();
    this.mgmt.stop();
    this.activities.abort();
    const saved = this.save(); // avant d'annuler un trajet en cours : on ne sauvegarde pas un voyage à moitié fait
    this.tripFlow.reset();
    this.townTrip?.reset(); // 🚗
    this.groomer?.clear(); // salon de toilettage : clients et animaux en visite repartent
    audio.setActive(false); // écran des profils : silence
    this.marker.hide();
    this.venue?.dispose(); // le site du concours (tribunes, podium) est retiré de la scène
    this.dogTrainer?.reset(); // éducateur canin : maîtres en visite, promenade-séance
    if (this.player?.mount) this.player.dismount();
    this.herding.stop(false);
    this.horseRoundup?.stop(false);
    this.ridingSchool?.clear(); // 🧑‍🏫 (l'élève de cette partie ne reste pas dans la scène)
    this.groundwork?.dispose();
    this.leading?.dispose(); // 🐴 (longes et bouton « au pré » retirés)
    this.babies?.clear(); // 🍼 (les nids et la pastille « elle t'attend »)
    for (const e of this.entities.values()) e.dispose();
    this.entities.clear();
    for (const h of this.helpers.values()) h.dispose();
    this.helpers.clear();
    this.running = false;
    this.warming = null; // (une préparation en cours s'arrête : warmUp)
    this.later?.clear();
    this.profile = null;
    syncFarmKinds(null); // (écran des parties : plus de ferme en cours)
    // Prévenu seulement maintenant : la partie est vraiment arrêtée (la synchro du retour au menu ne doit plus
    // pouvoir sauvegarder un voyage à moitié fait, ni voir la partie comme ouverte).
    this.emit('stop');
    return saved;
  }

  /** Sauvegarde le profil. Renvoie false si rien n'a été écrit (pas de profil, voyage en cours, stockage plein). */
  save() {
    if (!this.profile || this.profile?.isVisit) return false; // (👋 la ferme de quelqu'un d'autre : rien n'est gardé)
    // Pendant un trajet suivi, le profil est entre deux lieux (billet payé, animaux en route) :
    // on garde la sauvegarde d'avant le départ plutôt qu'un voyage à moitié fait.
    if (this.tripFlow?.journey && !this.tripFlow.journey.report) return false;
    for (const e of this.entities.values()) {
      e.data.pos = [e.position.x, e.position.z];
    }
    // Rien n'est écrit si rien n'a changé ; si la partie a été changée ailleurs sur l'appareil (autre onglet,
    // synchro), cette autre version est d'abord gardée en copie de secours (une seule par partie jouée : mise à
    // jour ensuite, pour ne pas remplir l'appareil si un autre onglet continue d'y jouer).
    const r = saveGuarded(deviceStore(), this.profile, {
      lastAt: this.savedAt,
      lastKey: this.savedKey,
      reuse: this.otherCopy,
      backupName: (p) => t('cloud_backupName', { name: p.name, date: new Date().toLocaleDateString(getLang() === 'fr' ? 'fr-CH' : 'en-GB', { day: '2-digit', month: '2-digit' }) }),
    });
    if (r.ok) {
      this.savedAt = r.at;
      this.savedKey = r.key;
    }
    if (r.backup) {
      this.otherCopy = r.backup.id;
      this.emit('backupKept', r.backup);
    }
    return r.ok;
  }

  get day() {
    return dayOf(this.profile.clock);
  }

  get hour() {
    return hourOf(this.profile.clock);
  }

  /** Le lieu qui donne la saison, le soleil et la météo : ici ; dans la petite ville, ceux de la ferme. */
  get skyPlace() {
    return this.town?.active ? this.profile.home : this.profile?.place ?? 'maison';
  }

  get season() {
    return placeSeason(this.skyPlace, seasonOf(new Date()));
  }

  /** 🌅 Lever et coucher du soleil aujourd'hui, ici (src/sim/daylight.js) : nuit tôt en hiver, tard en été. */
  get sun() {
    return sunOfPlace(PLACES[this.skyPlace]);
  }

  get isHome() {
    return this.profile.place === this.profile.home;
  }

  /** Sol sous les pieds du joueur, pour le bruit des pas : grass / dirt / wood / stone / snow / sand / water. */
  surfaceAt() {
    const inside = this.interiors.inside;
    if (inside) return inside === 'house' || inside === 'tackroom' ? 'wood' : 'stone'; // sellerie : plancher
    if (this.player.handling?.surface) return this.player.handling.surface; // 🤠 (les planches du petit pont, western)
    const w = this.world;
    const p = this.player.position;
    if (this.town.active) return this.town.surface(p); // 🏘️ les pavés
    if ((w.stream?.waterAt(p.x, p.z) ?? null) !== null) return 'water'; // (le gué d'une balade)
    if (w.snowy) return 'snow';
    if (w.waterLevel !== null && w.waterLevel !== undefined && w.heightAt(p.x, p.z) < w.waterLevel - 0.03) return 'water';
    if (w.onBeach?.(p.x, p.z)) return 'sand';
    if (inShowground(p.x, p.z)) return 'sand'; // (la carrière : le cheval n'y broute pas, les pas sonnent sur le sable)
    return (w.dirtAt?.(p.x, p.z) ?? 0) > 0.5 ? 'dirt' : 'grass';
  }

  get placeDef() {
    return PLACES[this.profile.place];
  }

  /** Seulement les installations des élevages de la ferme. */
  showCores(profile) {
    setCorePresence((id) => !this.town?.active && coreShown(profile, id));
  }

  /** Avant de construire : les installations de cette partie, à leur place et à leur taille. */
  layGround(profile, placeId) {
    syncFarmKinds(profile);
    this.showCores(profile);
    applyCoreLayout(profile.coreLayout?.[placeId]); // bergerie, paddock… déplacés ou agrandis par le joueur
    setStableExt(stableExt(ensureFacilities(profile))); // écurie rallongée (8, 12 ou 16 box)
  }

  /** Ce que World.build attend pour ce lieu. */
  groundArgs(profile, placeId, season) {
    return [placeId, season, placeId === profile.home, farmDecor(profile, placeId)];
  }

  loadPlace(placeId, opts = {}) {
    this.later?.clear();
    this.activities.abort();
    this.groundwork?.stop();
    if (this.player?.mount) this.player.dismount();
    this.herding.stop(false);
    this.horseRoundup?.stop(false);
    this.ridingSchool?.clear(); // 🧑‍🏫 (il revient tout seul s'il attend encore, RidingSchool.update)
    for (const e of this.entities.values()) e.dispose();
    this.entities.clear();
    this.horseBreath.clear();
    this.tracks.clear();
    for (const h of this.helpers.values()) h.dispose();
    this.helpers.clear();
    this.dogTrainer.onPlaceLoaded(); // éducateur canin : les maîtres en visite repartent
    this.shopPets.clear();
    this.shelterPets.clear(); // (les box du refuge se remplissent quand on y entre)
    if (this.ahead.take(placeId, this.profile)) this.showCores(this.profile); // (bâtie pendant l'accueil)
    else {
      this.layGround(this.profile, placeId);
      this.world.build(...this.groundArgs(this.profile, placeId, this.season));
    }
    this.world.clouds.startDay(this.day); // ⛅ chaque jour, un autre ciel
    this.interiors.onPlaceLoaded(); // coins de corvées, box des chevaux
    this.equipment = [];
    for (const eq of equipmentAt(this.profile, placeId)) this.spawnEquipment(eq);
    if (!opts.keepView) this.mgmt.stop();
    this.structures.rebuild(placeId); // constructions du joueur (avant les animaux : leur maison)
    // Anciennes sauvegardes : paddock, bergerie ou clapier qui attendent d'être agrandis (si la place le permet).
    if (this.structures.growPending()) this.save();
    this.groomer.onPlaceLoaded(placeId); // clients qui attendent au salon de toilettage
    this.droppingMeshes.clear();
    for (const d of this.profile.droppings ?? []) if (d.place === placeId) this.spawnDropping(d);
    for (const h of this.profile.helpers) {
      if (h.place === placeId) this.helpers.set(h.id, new HelperEntity(h, this.world, this.scene));
    }
    this.weatherKey = null;
    this.updateWeather();
    // (en voyage, on peut arriver ailleurs que devant le gîte : sur la plage, face à la mer)
    const arrival = placeId === this.profile.home ? null : PLACES[placeId].arrival;
    const { x, z, turn } = arrival ?? { x: 0, z: -6, turn: arrivalTurn(this.profile) };
    this.player.spawn(x, z);
    this.player.heading = turn;
    this.rig.yaw = turn;
    if (arrival && !opts.keepView) this.rig.pitch = ARRIVAL_PITCH;
    this.rig.reset();
    // (les animaux du voyage descendent avec toi : un peu devant, sur le côté)
    const beside = arrival && { x: x + Math.sin(turn) * 3.4 - Math.cos(turn) * 1.8, z: z + Math.cos(turn) * 3.4 + Math.sin(turn) * 1.8 };
    opts.onScenery?.();
    for (const a of this.profile.animals) {
      if (a.location === placeId) this.spawnEntity(a, a.following && !a.pos ? beside : null);
    }
    this.starters.onPlaceLoaded();
    this.venue.onPlaceLoaded(); // un concours ici aujourd'hui ? on installe le site
    this.farmCar?.park(); // 🚗
    this.gpuTidy?.ask();
  }

  spawnEquipment(eq) {
    const def = EQUIPMENT[eq.type];
    const mesh = EQUIPMENT_MODELS[eq.type]();
    // Position choisie dans la vue d'ensemble (eq.pos), sinon l'emplacement prévu.
    const { x, z } = equipmentPos(this.profile.coreLayout?.[eq.place], eq);
    mesh.position.set(x, this.world.heightAt(x, z), z);
    this.world.group.add(mesh);
    const col = { x, z, hw: 0.5, hd: 0.4, equip: true };
    this.world.colliders.push(col);
    const entry = { eq, def, mesh, col, pos: new THREE.Vector3(x, 0, z) };
    this.equipment.push(entry);
    return entry;
  }

  /** Crottin ou flaque de pipi (models/droppings.js). */
  spawnDropping(d) {
    const g = droppingModel(d);
    g.position.set(d.x, this.world.standHeight(d.x, d.z), d.z);
    g.userData.dropping = d;
    this.world.group.add(g);
    this.droppingMeshes.set(d.id, g);
  }

  removeDroppingMeshes(ids) {
    for (const id of ids) {
      const m = this.droppingMeshes.get(id);
      if (!m) continue;
      m.parent?.remove(m);
      this.droppingMeshes.delete(id);
    }
  }

  scoop(ids) {
    removeDroppings(this.profile, ids);
    this.removeDroppingMeshes(ids);
    if (ids.length) {
      addStat(this.profile, 'scoop', ids.length);
      this.xp('care', Math.min(2, ids.length));
    }
  }

  spawnEntity(a, near = null) {
    const e = this.ahead?.takeAnimal(a) ?? new AnimalEntity(a, this.world, this.scene, { pickedColors: () => this.profile.tackColors });
    if (near) {
      e.position.set(near.x + (Math.random() - 0.5) * 3, 0, near.z + (Math.random() - 0.5) * 3);
      this.world.resolveCollisions(e.position);
      e.snap();
    } else if (a.pos) {
      e.position.set(a.pos[0], 0, a.pos[1]);
      e.snap();
    }
    this.entities.set(a.id, e);
    e.comeIn();
    return e;
  }

  animalsHere() {
    return this.profile.animals.filter((a) => a.location === this.profile.place);
  }

  // ---------------------------------------------------------------- météo

  updateWeather() {
    // Un événement (orage, canicule, neige) peut imposer sa météo : voir Events.weatherOverride.
    const forced = this.events?.weatherOverride();
    const key = weatherKey(this.day, this.hour, forced?.weather);
    if (key === this.weatherKey) return;
    this.weatherKey = key;
    this.weather = forced?.weather ?? rollWeather(this.skyPlace, this.season, key);
    this.weather3d.set(this.weather);
    // 🌈 Le temps qu'on a vu changer (la pluie qui s'arrête) : src/sim/skyWonders.js followSky.
    const block = this.day * (24 / WEATHER_BLOCK_H) + Math.floor(this.hour / WEATHER_BLOCK_H);
    const clock = this.profile.clock;
    this.skyWas = followSky(this.skyWas, { place: this.skyPlace, block, weather: this.weather, clock, blockStart: clock - (this.hour % WEATHER_BLOCK_H) * 60 });
  }

  /** 🌈 Pour src/sim/skyWonders.js rainbowAt : la météo d'avant et depuis quand elle a cessé (rainbowSince). */
  rainbowSky(sunElevDeg) {
    const clock = this.profile.clock;
    this.prevSkyOf ??= () => this.previousSky();
    const since = rainbowSince(this.skyWas, { clock, blockStart: clock - (this.hour % WEATHER_BLOCK_H) * 60, previous: this.prevSkyOf });
    return { ...since, weather: this.weather, sunElevDeg };
  }

  /** 🌈 La tranche de 6 h d'avant, tirée au sort (src/sim/places.js previousWeather) : calculée une fois par tranche. */
  previousSky() {
    const key = `${this.skyPlace}-${this.season}-${this.weatherKey}`;
    if (this.prevSkyKey !== key) {
      this.prevSkyKey = key;
      this.prevSky = previousWeather(this.skyPlace, this.season, this.day, this.hour);
    }
    return this.prevSky;
  }

  /**
   * 🌈 À chaque image : l'arc-en-ciel dans le ciel (World.showRainbow) ; bien visible, une fois par arc-en-ciel, un petit
   * mot ; et le souvenir 'firstRainbow' (avec sa photo) pour le cheval qu'on monte ou qu'on mène.
   */
  watchRainbow(sunElevDeg) {
    const sky = this.rainbowSky(sunElevDeg);
    const strength = this.interiors.inside ? 0 : rainbowStrength(sky);
    this.world.showRainbow(strength, this.camera.position);
    if (strength < RAINBOW_SEEN || this.mgmt.active || this.tripFlow?.view) return;
    const id = Math.round(this.profile.clock - sky.minutesIntoBlock); // (le moment où la pluie a cessé : un arc-en-ciel)
    if (this.rainbowToast !== id) {
      this.rainbowToast = id;
      this.ui.toast(t('rainbow_seen'), 6000);
    }
    const ridden = this.player.mount?.data;
    if (ridden) this.remember(ridden, 'firstRainbow');
    for (const a of this.profile.animals) {
      if (a !== ridden && a.location === this.profile.place && isLedInHand(a)) this.remember(a, 'firstRainbow');
    }
  }

  get temperature() {
    return temperature(this.skyPlace, this.season, this.hour, this.weather) + (this.events?.weatherOverride()?.tempDelta ?? 0);
  }

  simWeather() {
    if (this.weather === 'clear' && this.temperature >= 28) return 'heat';
    return this.weather;
  }

  // ---------------------------------------------------------------- temps

  /** Fait passer du temps d'un coup (sommeil, voyage, petit boulot). */
  advanceTime(hours, ctx = {}, decayFactor = 1) {
    this.profile.clock += hours * 60;
    const here = this.animalsHere();
    const rules = simRules(this.profile, this.day);
    for (const a of here) {
      const events = tickAnimal(a, hours * decayFactor, { ...ctx, weather: this.simWeather(), ...this.socialCtx(a, here), ...this.mudCtx(a, this.entities.get(a.id)), rules, skipped: true });
      a.ageDays += (hours * (1 - decayFactor)) / 24;
      tickProduce(a, hours);
      this.handleEvents(a, events);
    }
    this.farmTick(here, hours, true);
    this.clients.onTimeSkipped(); // les journées des animaux confiés sont notées (src/game/Clients.js)
    this.updateWeather();
  }

  /** Le carnet de santé des chevaux (src/sim/horseHealth.js) : rappels, et effets des retards, une fois par jour. */
  horseHealthDay(here) {
    const day = this.day;
    for (const a of here) {
      if (a.species === 'horse') this.anniversary(a); // 🎂
      if (a.species !== 'horse' || a.healthDay === day) continue;
      for (const ev of healthDay(a, day)) {
        if (ev.startsWith('remind:')) this.ui.toast(t(`remind_${ev.slice(7)}`, { name: a.name, g: a.sex }), 7000);
        else if (ev === 'lostShoe') this.ui.toast(t('lostShoe', { name: a.name, g: a.sex }), 7000);
        else if (ev === 'sick') this.handleEvents(a, ['sick']);
      }
    }
  }

  /**
   * La journée de ton cheval (src/sim/horseDay.js) : un soin coche sa case ; tout coché, une journée parfaite
   * (récompense, petit mot, statistique perfectDays).
   */
  markHorseDay(a, kind) {
    if (['lunge', 'liberty', 'activity'].includes(kind)) {
      this.workedUnder(a); // 🐢 (il a travaillé : chaud ; monté : à la descente)
      delete a.freshTack; // (🧰 longé avec sa selle : elle a servi, comme en selle — Game.mountRider)
    }
    if (a.species === 'horse' && !a.client && !a.guest) this.lastHorseId = a.id; // (le défi du jour : src/sim/horseChallenge.js)
    const stage0 = bondStage(a);
    const r = markHorseDay(a, kind, this.hour, this.day);
    this.bondNews(a, stage0);
    if (!r.perfect) return r;
    addStat(this.profile, 'perfectDays');
    this.remember(a, 'firstPerfect');
    this.xp('quest');
    this.entities.get(a.id)?.emit('💕', 4);
    this.ui.toast(t('perfectDay', { name: a.name, g: a.sex }), 7000);
    return r;
  }

  /**
   * 🐢 Il vient de travailler (une séance, un concours et son échauffement, une balade guidée) : chaud. Encore en selle
   * dessus après, la balade qui suit ne redemande pas de l'échauffer (src/sim/warmup.js).
   */
  workedUnder(a) {
    a.warmAt = this.profile.clock ?? 0;
    if (this.player?.mount?.data === a) this.player.session = workedSession();
  }

  /** Les nouvelles de la ferme, toutes les deux secondes (pas en ville). */
  farmNews() {
    this.galopNews();
    this.challengeTick();
    this.dailyTick(); // (après le défi du cheval : jamais sur la même chose que lui)
    this.starsTick();
    this.stableProjects.tick();
  }

  /** 🏅 Toute la pratique du prochain Galop est faite : on le dit une fois (src/sim/galops.js). */
  galopNews() {
    const p = this.profile;
    const next = nextGalop(p);
    if (!next || p.galopReady === next.id || !canTakeExam(p, next.id).ok) return;
    p.galopReady = next.id;
    this.ui.toast(t('galop_ready', { n: next.id }), 8000);
  }

  /**
   * ⭐ Une étoile de plus pour un de tes chevaux (src/sim/horseStars.js) : fêtée, une par une (un petit mot à la fois) ;
   * les autres restent à fêter (pas encore notées : rien de perdu si on quitte la partie).
   */
  starsTick() {
    const p = this.profile;
    let a = null;
    let s = null;
    for (const x of p.animals) {
      if (x.species !== 'horse' || x.client || x.guest) continue;
      s = newStars(x, 1)[0];
      if (s) {
        a = x;
        break;
      }
    }
    if (!s) return;
    const { id, stars } = s;
    const key = canRide(a).reason === 'tooYoung' ? null : starUnlock(id, stars); // (un poulain ne se monte pas encore)
    const perk = key ? null : starPerk(id, a); // (ce qu'elle change en selle : 💪 🎠 🏃 🎓)
    const text = t('st_new', { skill: t(`skill_${id}`), name: a.name, n: stars }) + (key ? ` ${t(`st_unlock_${key}`, { g: a.sex })}` : '')
      + (perk ? ` ${t(`st_perk_${perk}`, { g: a.sex })}` : '');
    this.ui.toast(text, 6000);
    this.entities.get(a.id)?.emit('⭐', 4);
    audio.ui('ok');
  }

  /** 🎯 Le défi du jour (src/sim/horseChallenge.js) : annoncé le matin, fêté quand il est réussi. */
  /**
   * Ce qui rend un défi possible aujourd'hui, ici (src/sim/horseChallenge.js CHALLENGES.when), et où tu en es (ton
   * niveau, ton Galop : les défis grandissent avec toi).
   */
  challengeCtx() {
    const p = this.profile;
    const here = p.animals.filter((a) => a.species === 'horse' && !a.client && !a.guest && a.location === p.place);
    const canCall = here.some((a) => !a.lame && !a.sick); // (📣 il ne vient pas s'il a mal : src/sim/horseCall.js)
    return { hour: this.hour, home: this.isHome, canRide: here.some((a) => canRide(a).ok), canCall, ...riderCtx(p) };
  }

  challengeTick() {
    const p = this.profile;
    const mine = p.animals.filter((a) => a.species === 'horse' && !a.client && !a.guest);
    if (!mine.length) return;
    const here = mine.filter((a) => a.location === p.place);
    const c = todayChallenge(p, this.day, true, this.challengeCtx());
    if (!c) return;
    // (le lien gagné va au cheval monté, sinon au dernier dont tu t'es occupé)
    const mounted = this.player?.mount?.data;
    const horse = (mounted && mine.includes(mounted) ? mounted : null)
      ?? mine.find((a) => a.id === this.lastHorseId) ?? here[0] ?? mine[0];
    // (une seule bulle le matin : les défis de la ferme, dailyTick, s'y ajoutent)
    if (c.fresh && p.tutorial?.done !== false) this.ui.toast(t('ch_new', { what: t(`ch_${c.def.id}`) }), 8000, { group: 'daily', quiet: 'jobs' });
    if (!challengeJustDone(p, this.day)) return;
    const reward = challengeReward(c.def); // (un défi d'expert : un peu plus)
    earn(p, reward.coins);
    const s0 = bondStage(horse);
    horse.bond = Math.min(100, (horse.bond ?? 0) + reward.bond);
    this.bondNews(horse, s0);
    addStat(p, 'challenges');
    this.entities.get(horse.id)?.emit('🎯', 2);
    audio.ui('coin');
    const coins = isSandbox(p) ? '' : ` +${reward.coins} 🪙`;
    this.ui.toast(`${t('ch_done', { what: t(`ch_${c.def.id}`), name: horse.name, g: horse.sex })}${coins}`, 7000);
    this.ui.celebrate?.({ word: t('cel_challenge') }); // 🎉 « Défi réussi ! » et les pièces qui volent (src/ui/piggy.js)
  }

  /**
   * 🎯 Ce que tu peux faire aujourd'hui, ici, pour les défis de la ferme (src/sim/dailyChallenges.js) : mine (tes
   * animaux ici), can (les soins possibles sur eux, avec l'outil qu'il faut), jobsLeft (les petits boulots encore
   * possibles aujourd'hui, d'après jobBlock), level et galop (les défis grandissent avec toi : riderCtx).
   */
  dailyCtx() {
    const p = this.profile;
    const mine = p.animals.filter((a) => !a.client && !a.guest && a.location === p.place);
    const can = new Set();
    for (const a of mine) for (const act of SPECIES[a.species]?.actions ?? []) if (!missingTool(p, act)) can.add(act);
    const h0 = Math.max(this.hour, JOB_HOURS.from);
    const jobsLeft = availableJobs(p).filter((j) => !jobBlock(p, j, this.day, h0)).length;
    return { hour: this.hour, home: this.isHome, mine: mine.length, can, jobsLeft, ...riderCtx(p) };
  }

  /**
   * 🎯 Les défis du jour de la ferme (src/sim/dailyChallenges.js), juste après celui du cheval (challengeTick) : tirés
   * le matin (jamais sur la même chose que le défi du cheval du jour) et annoncés dans la même bulle ; chacun réussi
   * rapporte +10 🪙 ; les 2 faits, le 🎁 coffre surprise s'ouvre tout de suite, en grand. Rien pendant l'histoire du
   * début. Bac à sable : les défis et la fête, sans pièces.
   */
  dailyTick() {
    const p = this.profile;
    if (!p || p.tutorial?.done === false) return;
    const horse = p.challenge?.day === this.day ? challengeDef(p.challenge.id) : null;
    const d = todayDaily(p, this.day, this.dailyCtx(), horse?.stat ?? null);
    if (!d) return;
    if (d.fresh) {
      const list = d.list.map((x) => `${x.def.icon} ${t(`dc_${x.def.id}`)}`).join(' · ');
      this.ui.toast(t(d.list.length > 1 ? 'dc_new' : 'dc_newOne', { list }), 8000, { group: 'daily', quiet: 'jobs' });
    }
    const r = dailyJustDone(p, this.day);
    if (!r.ids.length && r.chest === null) return;
    const sandbox = isSandbox(p);
    for (const id of r.ids) {
      earn(p, DAILY.coins);
      addStat(p, 'dailyDone');
      this.ui.toast(`${t('dc_done', { what: t(`dc_${id}`) })}${sandbox ? '' : ` +${DAILY.coins} 🪙`}`, 6000);
    }
    if (r.chest === null) {
      audio.ui('coin');
      this.ui.celebrate?.({ word: t('cel_challenge') }); // 🎉 « Défi réussi ! »
      return;
    }
    // 🎁 Les 2 défis faits : le coffre s'ouvre tout de suite (un jour sur 7, le coffre doré). Dedans : un trésor
    // (src/sim/chestLoot.js, aussi en bac à sable), et les pièces en gestion.
    earn(p, r.chest);
    addStat(p, 'chests');
    audio.ui('levelUp');
    const golden = chestGolden(r.chest);
    const inside = this.chestTreasure(golden);
    this.ui.toast(`${t(golden ? 'dc_chestGolden' : 'dc_chest')} ${inside}${sandbox ? '' : ` +${r.chest} 🪙`}`, 9000);
    this.ui.celebrate?.({ word: t(golden ? 'cel_chestGolden' : 'cel_chest'), big: true });
    this.save?.();
  }

  /**
   * 🎁 Le trésor du coffre (src/sim/chestLoot.js) : un tapis ou une couverture rangé à la sellerie, à la taille de ton
   * cheval ; tout déjà trouvé : un câlin pour ton cheval (+lien) ou de l'expérience. Renvoie la phrase du toast.
   */
  chestTreasure(golden) {
    const p = this.profile;
    const horse = this.mainHorse();
    const r = openChest(p, this.day, golden, (id) => (horse ? sizeFor(id, horse) : undefined));
    if (r.item) return t('dc_chestItem', { item: `${GEAR[r.item].emoji} ${t(`gear_${r.item}`)}` });
    if (r.dup === 'bond' && horse) {
      const s0 = bondStage(horse);
      horse.bond = Math.min(100, (horse.bond ?? 0) + CHEST_DUP.bond);
      this.bondNews(horse, s0);
      return t('dc_chestBond', { name: horse.name, g: horse.sex });
    }
    this.xp(CHEST_DUP.xp);
    return t('dc_chestXp');
  }

  /**
   * 📸 Un souvenir pour ce cheval (une première fois : src/sim/memories.js). Le tout premier : un petit mot. Une grande
   * première fois en selle (PHOTO_MEMORIES) : sa photo, un peu après (memoryPhoto).
   */
  remember(a, id, day = this.day) {
    if (!a || !remember(a, id, day)) return false;
    if (!this.profile.memoryTip) {
      this.profile.memoryTip = true;
      this.ui.toast(t('memTip', { name: a.name, g: a.sex }), 6000);
    }
    if (PHOTO_MEMORIES[id] > 0) {
      const prof = this.profile;
      setTimeout(() => this.memoryPhoto?.(a, id, prof), PHOTO_MEMORIES[id] * 1000);
    }
    return true;
  }

  /**
   * 📸 La photo d'un souvenir (src/sim/memories.js attachPhoto) : l'écran tel quel, s'il montre bien le cheval (monté,
   * ou en vue à moins de 25 m) et que rien ne cache la 3D (fiche, fenêtre, mini-jeu, vue d'en haut, trajet…). Sinon,
   * pas de photo : le souvenir garde son icône. Gardée : un éclair (photoFlash.js). Seulement une fenêtre (« ⭐ Tu passes au
   * niveau 2 ! » juste après la première balade) : on réessaie chaque seconde (tries fois au plus), jusqu'à sa fermeture.
   */
  memoryPhoto(a, id, prof, tries = 10) {
    try {
      const ui = this.ui;
      if (!this.running || this.profile !== prof) return;
      if (ui.panel || ui.minigameOpen || ui.vxOpen > 0 || ui.vxCover || this.mgmt.active || this.tripFlow?.view) return;
      if (ui.modalOpen) {
        if (tries > 0) setTimeout(() => this.memoryPhoto?.(a, id, prof, tries - 1), 1000);
        return;
      }
      const e = this.entities.get(a.id);
      if (!e) return;
      // Comme les photos de balade (src/game/Activities.js takePhoto) : en 16:10, le centre de l'écran ; pas monté,
      // autour de lui (sur un téléphone en hauteur, la bande gardée est étroite : il n'était pas dans la photo).
      // Monté : une prise à part, de trois quarts avant (placeRidePhotoCamera) — la caméra du jeu, derrière, ne
      // montrait que le dos de la cavalière — puis la caméra est remise.
      const src = this.renderer.domElement;
      const ratio = PHOTO.w / PHOTO.h;
      let sw = src.width;
      let sh = sw / ratio;
      if (sh > src.height) {
        sh = src.height;
        sw = sh * ratio;
      }
      let sx = (src.width - sw) / 2;
      let sy = (src.height - sh) / 2;
      const mounted = e === this.player.mount;
      const rainbow = id === 'firstRainbow'; // 🌈 (sa propre prise : dos au soleil, l'arc au-dessus du cheval)
      if (!mounted && !rainbow) {
        const v = (this.photoAt ??= new THREE.Vector3()).copy(e.position);
        v.y += 1;
        if (v.distanceTo(this.camera.position) > 25) return;
        v.project(this.camera);
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9 || v.z >= 1) return; // (hors de l'écran, ou derrière)
        sx = THREE.MathUtils.clamp(((1 + v.x) / 2) * src.width - sw / 2, 0, src.width - sw);
        sy = THREE.MathUtils.clamp(((1 - v.y) / 2) * src.height - sh / 2, 0, src.height - sh);
      }
      const c = document.createElement('canvas');
      c.width = PHOTO.w;
      c.height = PHOTO.h;
      const ctx = c.getContext('2d');
      let saved = null;
      const avatar = this.player.avatar?.root;
      const hidden = mounted && avatar && !avatar.visible;
      try {
        if (rainbow) {
          const others = this.allEntities().filter((x) => x !== e && x.position).map((x) => x.position);
          saved = placeRainbowPhotoCamera(this.camera, e, this.world, { sunDir: this.world.sunDir, band: sh / src.height, others });
          this.world.rainbow?.forPhoto(true);
          if (hidden) avatar.visible = true;
        } else if (mounted) {
          const sun = this.world?.sun;
          const dir = sun ? (this.photoSun ??= new THREE.Vector3()).subVectors(sun.position, sun.target.position) : null;
          saved = placeRidePhotoCamera(this.camera, this.player, this.world, { band: sh / src.height, sun: dir, occluders: this.photoOccluders?.() });
          if (hidden) avatar.visible = true; // (vue de la selle : la cavalière est cachée)
        }
        renderForPhoto(this);
        ctx.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
      } finally {
        restorePhotoCamera(this.camera, saved);
        if (rainbow) this.world.rainbow?.forPhoto(false);
        if (hidden) avatar.visible = false;
      }
      if (!attachPhoto(prof, a, id, c.toDataURL('image/jpeg', PHOTO.q))) return;
      photoFlash(src);
      this.save();
    } catch {
      /* pas de photo possible : tant pis */
    }
  }

  /**
   * 🃏 La carte « Le savais-tu ? » id, lue à la fin d'un mini-jeu (src/sim/horseFacts.js). Nouvelle : comptée dans le
   * carnet, et à la 9e et à la 18e, des pièces (en gestion ; sinon coins vaut 0). Renvoie { isNew, n, total, coins, all }.
   */
  collectFact(id) {
    const p = this.profile;
    const r = collectFact(p, id);
    if (r.isNew) {
      addStat(p, 'factCards');
      if (r.coins && !isSandbox(p)) {
        earn(p, r.coins);
        audio.ui('coin');
      } else r.coins = 0;
    }
    return r;
  }

  /**
   * 🎂 Un an de plus avec ton cheval (src/sim/memories.js anniversaryDue) : 🎂 au-dessus de lui, un petit mot, un peu
   * de lien ; ce jour-là, sa première friandise lui fait encore plus plaisir (care). La première année : un souvenir.
   */
  anniversary(a) {
    const k = anniversaryDue(a, this.day);
    if (!k) return;
    const s0 = bondStage(a);
    a.bond = Math.min(100, (a.bond ?? 0) + 2);
    this.bondNews(a, s0);
    a.annivDay = this.day;
    this.entities.get(a.id)?.emit('🎂', 4);
    this.ui.toast(t('anniv', { name: a.name, g: a.sex, n: k }), 8000);
    // (une seule fois, à son vrai jour : même fêté en retard, s'il était loin ce jour-là ou dans une vieille partie)
    this.remember(a, 'year1', togetherSince(a) + DAYS_PER_YEAR);
  }

  /** 🔍 Tu viens de découvrir un de ses goûts (src/sim/horseQuirks.js) : un petit mot, un souvenir, le lien grandit. */
  quirkFound(a, key) {
    const s0 = bondStage(a);
    a.bond = Math.min(100, (a.bond ?? 0) + QUIRK_BOND);
    this.bondNews(a, s0);
    this.remember(a, { spot: 'quirkSpot', treat: 'quirkTreat', fear: 'quirkFear' }[key]);
    this.entities.get(a.id)?.emit('🔍', 3);
    const q = quirksOf(a);
    const what = t(key === 'spot' ? `qk_where_${q.spot}` : key === 'treat' ? `qk_${q.treat}` : `qk_fear${q.fear}`);
    this.ui.toast(t(`qk_found_${key}`, { name: a.name, g: a.sex, what }), 6000);
  }

  /**
   * 🍐 Tu sais maintenant s'il aime les friandises kinds (src/sim/horseQuirks.js learnTaste) : un seul petit mot pour
   * toutes celles qu'il aime ou n'aime pas (un mot chacune attendait son tour : jusqu'à 20 s de bulles après le jeu).
   * Renvoie { pear: 'like', … } : ce qu'on vient d'apprendre.
   */
  tastesFound(a, kinds = []) {
    const found = {};
    for (const k of kinds) {
      const taste = learnTaste(a, k);
      if (taste) found[k] = taste;
    }
    const lines = Object.entries(found).filter(([, v]) => v === 'like' || v === 'dislike')
      .map(([k, v]) => t(`qk_found_${v}`, { name: a.name, g: a.sex, what: t(`qk_${k}`) }));
    if (lines.length) this.ui.toast(lines.join(' '), 4000 + 1500 * lines.length);
    return found;
  }

  /** Ton cheval du moment : celui que tu montes, sinon le dernier dont tu t'es occupé, sinon le plus proche de toi. */
  mainHorse() {
    const mine = this.profile.animals.filter((a) => a.species === 'horse' && !a.client && !a.guest);
    const m = this.player?.mount?.data;
    if (m && mine.includes(m)) return m;
    return mine.find((a) => a.id === this.lastHorseId) ?? [...mine].sort((x, y) => (y.bond ?? 0) - (x.bond ?? 0))[0] ?? null;
  }

  /** Le lien vient de passer une étape (src/sim/animal.js BOND_STAGES) : un petit mot et des cœurs. */
  bondNews(a, before) {
    const now = bondStage(a);
    // 📸 🤝 💖 🦮 (aussi une étape passée sans petit mot : un tour, une balade guidée, un concours de beauté…)
    this.remember(a, BOND_MEMORIES[now]);
    if (now === before || a.client || a.guest) return;
    const order = ['new', 'trust', 'love', 'best'];
    if (order.indexOf(now) < order.indexOf(before)) return;
    // (un soin qui finit aussi la journée parfaite le dirait deux fois : une seule)
    this.bondShown = this.bondShown ?? new Map();
    if (this.bondShown.get(a.id) === now) return;
    this.bondShown.set(a.id, now);
    this.entities.get(a.id)?.emit('💞', 5);
    // (un cheval : ce que l'étape débloque, src/sim/animal.js BOND_PERKS)
    const key = a.species === 'horse' && (now === 'love' || now === 'best') ? `bondUp_${now}Horse` : `bondUp_${now}`;
    this.ui.toast(t(key, { name: a.name, g: a.sex }), 7000);
  }

  /**
   * Le vermifuge (carnet de santé, dans la fiche du cheval). dose : ce que dit le mini-jeu ('low' | 'just' | 'high').
   * Sous-dosé : noté, mais à refaire bientôt (dans WORMER_LOW_AGAIN jours), et pas compté pour le Galop 3.
   */
  deworm(a, dose = 'just') {
    if (!canAfford(this.profile, WORMER_COST)) return this.ui.toast(t('r_money'));
    spend(this.profile, WORMER_COST);
    if (dose === 'low') {
      noteHealth(a, 'worm', this.day);
      a.healthLog.worm -= HEALTH_PLAN.worm.every - WORMER_LOW_AGAIN; // (le prochain revient plus tôt)
      this.entities.get(a.id)?.emit('😝', 2);
      this.ui.toast(t('wormedLow', { name: a.name, g: a.sex, n: WORMER_LOW_AGAIN }), 6000);
      this.save();
      return true;
    }
    noteHealth(a, 'worm', this.day);
    addStat(this.profile, 'horse_deworm'); // (Galop 3)
    this.remember(a, 'firstDeworm'); // (pas sous-dosé)
    this.entities.get(a.id)?.emit('😝', 2);
    this.ui.toast(t('wormed', { name: a.name, g: a.sex }), 5000);
    this.save();
    return true;
  }

  socialCtx(a, here) {
    const companions = companionsOf(a, here);
    return { companions, alone: HERD_SPECIES.includes(a.species) && companions === 0 };
  }

  /**
   * 🧦 Ses chaussettes de boue (src/sim/legMud.js) : dehors (ni dans la maison des animaux ni dans son box), sur un sol
   * boueux. sky : le vrai ciel (une couverture de pluie ne couvre pas ses jambes).
   */
  mudCtx(a, e) {
    if (a.species !== 'horse') return null;
    const outdoors = !!e && !e.inside && !this.interiors.inBox(a);
    const muddy = outdoors && muddyGround({ placeId: this.profile.place, season: this.season, weather: this.weather });
    return { outdoors, muddy, sky: this.weather };
  }

  /** Effets de la ferme pendant `hours` heures : litière, pâturage, aides (si temps sauté), salaires. */
  farmTick(here, hours, skipped = false) {
    const p = this.profile;
    passiveEquipment(p, here, p.place, hours);
    this.horseHealthDay(here);
    this.interiors.farmTick(here, hours); // propreté et usure des bâtiments
    this.structures.tick(here, hours, skipped); // confort de la maison pendant le sommeil
    for (const a of here) {
      if (a.zone === 'field') graze(a, hours, this.world.snowy);
    }
    // Quand on saute du temps (nuit, voyage…), les aides travaillent quand même.
    if (skipped) {
      for (const h of p.helpers.filter((x) => x.place === p.place)) {
        for (let i = 0; i < Math.min(12, Math.ceil(hours)); i++) {
          const task = this.helperTaskFor(h);
          if (!task) break;
          if (doHelperTask(p, task, here, h).ok) addHelperXp(h, 3);
        }
        restHelper(h, hours * 0.5); // la nuit, on se repose aussi
      }
    }
    // Pauses des aides : fin de la pause, ou pause d'office quand elles sont épuisées.
    for (const h of p.helpers.filter((x) => x.place === p.place)) {
      if (updateBreak(h, p.clock)) this.ui.toast(t('helperBack', { name: h.name, g: h.sex }), 4000);
      else if (!onBreak(h, p.clock) && (h.mood ?? 80) < 12) {
        startBreak(h, p.clock);
        this.ui.toast(t('helperTiredBreak', { name: h.name, g: h.sex }), 5000);
      }
    }
    const day = this.day;
    if (p.lastPayDay === undefined) p.lastPayDay = day;
    if (day > p.lastPayDay) {
      const left = payHelpers(p, day - p.lastPayDay);
      p.lastPayDay = day;
      for (const h of left) {
        this.helpers.get(h.id)?.dispose();
        this.helpers.delete(h.id);
        this.ui.toast(t('helperLeft', { name: h.name, g: h.sex }), 6000);
      }
    }
    this.autoHerd();
  }

  helperTaskFor(h) {
    return helperTaskFn(this.profile, h, this.animalsHere());
  }

  handleEvents(a, events) {
    if (events.includes('sick')) this.ui.toast(t(a.lame?.cause === 'abscess' ? 'gotAbscess' : 'gotSick', { name: a.name, g: a.sex }), 6000, { rank: 'alert' });
    if (events.includes('lame')) this.ui.toast(t('gotLame', { name: a.name, g: a.sex }), 7000, { rank: 'alert' });
    if (events.includes('died') && deathAllowed(this)) this.animalDied(a);
    else vitalEvents(this, a, events); // 🌱/🔥 alertes, doyen à la retraite, mort en Hardcore (src/game/vitals.js)
  }

  /** cause : 'oldAge' (🌈) ou 'neglect' (⭐, en Hardcore seulement). */
  animalDied(a, cause = 'oldAge') {
    const p = this.profile;
    p.animals = p.animals.filter((x) => x.id !== a.id);
    const y = Math.floor(ageYears(a));
    p.memorial.push({ ...memorialEntry(a, this.day, y), cause }); // (avec sa fiche de famille : src/sim/pedigree.js)
    const farewell = deathNoted(this, a, cause);
    const e = this.entities.get(a.id);
    if (e) {
      if (this.player.mount === e) this.player.dismount();
      e.dispose();
      this.entities.delete(a.id);
    }
    this.ui.closePanelFor(a.id);
    this.ui.alert(farewell ?? t('died', { name: a.name, g: a.sex, age: t('years', { n: y }) }));
  }

  // ---------------------------------------------------------------- boucle

  /** now : l'instant de l'image (ms, requestAnimationFrame). */
  frame(now) {
    const dt = Math.min(0.1, this.clock.getDelta());
    horseView.frame++; // (une image : les chevaux dessinés à la précédente sont vus pour tous ses pas)
    if (!this.running) {
      this.idleAcc = (this.idleAcc ?? IDLE_FRAME_S) + dt;
      if (this.idleAcc < IDLE_FRAME_S || this.ahead?.isWorking) return; // (la ferme se prépare derrière l'accueil)
      this.idleAcc = 0;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    // ⏳ La ferme se prépare (warmUp) : ni temps de jeu ni image, le voile « La ferme se prépare… » est devant.
    if (this.warming) {
      this.sharpness?.rest(now);
      return;
    }
    const wasPreparing = this.isPreparing;
    this.isPreparing = this.isVeiled || this.later?.frame(dt);
    // 📱 Qualité haute dans l'appli, trop lente : moins de pixels et plus d'ombres pour cette partie (et les suivantes
    // après plusieurs parties lentes de suite).
    if (this.pixelBudget) this.measureHigh(dt);
    if (this.sharpness?.frame(wasPreparing ? 0 : dt)) this.dropPhoneShadows();
    if (this.photoMode.frame(dt)) return; // (mode photo : tout s'arrête, seule la caméra bouge)
    // Pendant le trajet (écran du voyage), la ferme est en pause : TripFlow fait avancer le voyage et dessine la 3D.
    if (this.tripFlow.frame(dt) || this.townTrip.frame(dt)) return; // (🚗 la route vers la ville : TownTrip)
    const p = this.profile;
    // Vitesse : réglage de la durée d'une journée × boutons pause / ×1 / ×2 / ×4.
    const mps = p.isVisit ? 0 : minutesPerSecond(p.settings.timeSpeed) * this.timeScale; // (👋 en visite, l'heure ne passe pas)
    p.clock += dt * mps;
    const night = isNight(p.clock, this.sun);

    const ctrl = this.petMarket.control(this.input.poll()); // (🛍️ un rayon ouvert : glisser change d'article)
    if (ctrl.look.dx || ctrl.look.dy || ctrl.zoom) this.ui.hideHelp?.();
    // En pause, personne ne bouge (on peut seulement tourner la vue et ouvrir les menus).
    // En ×2 / ×4, le monde est simulé en plusieurs petits pas : tout le monde va plus vite.
    const steps = this.paused ? 1 : Math.max(1, Math.round(this.timeScale));
    const wdt = this.paused ? 0 : dt;
    if (this.paused) ctrl.move = { x: 0, y: 0 };
    // Vue d'ensemble : le joueur ne bouge pas, la caméra est au-dessus de la ferme.
    const mgmt = this.mgmt.active;
    // Vue dans le véhicule de voyage (cabine, compartiment, coffre) : on ne marche pas (src/game/TripFlow.js).
    const pctrl = mgmt || this.tripFlow.view ? { ...ctrl, move: { x: 0, y: 0 }, run: false } : ctrl;
    // Cheval réaliste arrivé en cours de partie : un cheval de plus prend le vrai modèle.
    if (this.horseSwap.length) this.swapRealHorses();
    // Chiens réalistes arrivés en cours de partie : un chien de plus prend le vrai modèle.
    if (this.dogSwap.length) this.swapRealDogs();
    // Chats réalistes arrivés en cours de partie : un chat de plus prend le vrai modèle.
    if (this.catSwap.length) this.swapRealCats();
    // Lapins réalistes arrivés en cours de partie : un lapin de plus prend le vrai modèle.
    if (this.rabbitSwap.length) this.swapRealRabbits();
    // Mouton réaliste arrivé en cours de partie : un mouton de plus prend le vrai modèle.
    if (this.sheepSwap.length) this.swapRealSheep();
    // Chèvre réaliste arrivée en cours de partie : une chèvre de plus prend le vrai modèle.
    if (this.goatSwap.length) this.swapRealGoats();
    // Vache réaliste arrivée en cours de partie : une vache de plus prend le vrai modèle.
    if (this.cowSwap.length) this.swapRealCows();
    // Point de vue pour la version réduite des chevaux au loin (horseReal.js) : la caméra de l'image d'avant.
    horseView.eye.setFromMatrixPosition(this.camera.matrixWorld);
    horseView.on = true;
    const entities = [...this.entities.values()];
    const ctx = { playerPos: this.player.position, night, entities, game: this };
    for (let i = 0; i < steps; i++) {
      this.player.gaitEnabled = !this.activities.active; // (pendant une activité, c'est elle qui mène le cheval)
      this.player.postAuto = !!this.tripFlow?.active; // (voyage à cheval : trot enlevé sans le bouton)
      this.groundwork.step(mgmt ? 0 : wdt, pctrl); // 🐴 travail à pied : sa place, et toi qui pivotes avec lui
      this.player.update(mgmt ? 0 : wdt, pctrl, this.rig.yaw, this.rig.mode === 'first');
      this.tickRide(mgmt ? 0 : wdt); // 🏇 ta balade
      this.headgear.update(wdt); // 🤠 chapeau ou casque
      for (const e of entities) e.update(wdt, ctx);
      this.starters.update(wdt, ctx); // 🐴
      this.player.lateUpdate?.(mgmt ? 0 : wdt); // le cavalier suit le cheval qu'on vient d'animer
      if (i === 0) this.ui.updatePostBtn?.(); // ⬆️ le cercle du trot enlevé, au rythme des foulées
      if (i === 0) this.ui.updateGaitPad?.(); // (boutons d'allure : montrés ou cachés, allure allumée — très léger)
      for (const h of this.helpers.values()) h.update(wdt, this);
      this.dogTrainer.update(wdt); // maîtres en visite, promenade-séance, démonstration
      this.herding.update(wdt);
      this.horseRoundup.update(wdt); // 🐕 le chien et les chevaux
      if (!this.town.active) this.tasks?.update(); // (🏘️ en ville, la ferme attend)
      this.activities.update(wdt); // après les animaux : l'activité ajuste leur pose (sauts, tours)
      this.freeJumps.update(wdt); // ⤴️ en balade libre, le saut d'un tronc (même pose)
      if (!mgmt) this.rideFeel.update(); // 🐎 les sabots qui se posent
      this.valley.update(wdt); // 🏮 (personnages, courses, grille)
      this.halloween.update(wdt); // 🎃 (pendant la fête)
      this.luckyShoes.update(wdt); // 🍀 (à la ferme)
      this.snowman.update(wdt); // ⛄ (à la ferme, dans la neige)
      if (i === 0) this.petMarket.update(dt); // 🛍️ (en ville : toujours à la vitesse normale, même en pause)
      this.petToys.update(wdt); // 🎾 (à la ferme)
    }
    this.player.afterSessions?.(); // rênes : à la place finale du cheval et du cavalier (saut soulevé)
    this.world.watched = null; // (l'arbre qui cache le personnage s'efface : seulement dans la vue derrière lui)
    if (mgmt) this.mgmt.update(dt, ctrl);
    else if (!this.tripFlow.viewCamera(dt, ctrl) && !this.townTrip.viewCamera(dt)) { // (vue dans le véhicule : TripFlow place la caméra)
      // (chien en laisse : la caméra cadre la joueuse et le chien ensemble — le teckel sortait de l'écran en courant ;
      // cheval qui suit ou mené en main : de côté, eux deux entiers — il marchait entre elle et la caméra)
      this.petWelcome.update(dt, pctrl.move);
      this.rig.focus ??= this.afterRide.shot(this.player); // (elle vient de descendre)
      if (!this.rig.focus) {
        for (const e of entities) {
          if (!e.data.following || e.inside) continue;
          if (e.data.species === 'horse') {
            if (this.player.mount || e.ridden) continue;
            this.rig.focus = { pair: e.position, side: true, scale: e.scale ?? 1 };
            break;
          }
          if (e.data.leashed && canLeash(e.data)) {
            this.rig.focus = { pair: e.position };
            break;
          }
        }
      }
      // (séance à cheval vers des repères — saut, leçon, dressage, balade : la caméra montre ce qui arrive devant)
      const ses = this.activities.session;
      this.rig.course = !!(ses?.mount && this.player.mount === ses.mount);
      this.rig.beasts = entities;
      this.rideCamera.update();
      this.rig.update(dt, ctrl, this.player, this.world);
      this.world.watched = this.rig.mode === 'third' ? this.rig.watched : null;
      this.seeThrough.frame(dt, { camera: this.camera, player: this.player, world: this.world, isOn: this.rig.mode === 'third' });
    }
    // (pas d'étiquette pour un cheval caché en attendant son vrai modèle : son nom flottait au-dessus de rien)
    const isUnseen = (e) => e.isComing || this.interiors.view.hides(e); // (dans un bâtiment : pas de nom à travers les murs)
    this.ui.updateLabels(entities.some(isUnseen) ? entities.filter((e) => !isUnseen(e)) : entities, this.camera, this.player.position);
    this.updateLeashes(entities);
    this.farmCar.update(dt); // 🚗
    this.townTrip.update(dt);
    this.town.update(wdt); // 🏘️
    this.leading.update(dt); // 🐴 longes, place des chevaux menés, bouton « au pré » / « au box »
    this.groundwork.update(dt); // 🐴 (tes bras, sa longe, le bruit de ses sabots)
    this.interiors.update(dt);
    this.tracks.update(wdt, entities);
    updateTread(this.player, entities); // 🌿 l'herbe s'écarte sous les pas, et se couche sous les bêtes
    this.rideFeel.draw(wdt); // 🐎 la poussière des sabots
    this.horseBreath.update(wdt, entities, this); // 🌬️ (buée des naseaux quand il fait froid, vapeur s'il a transpiré)
    this.groomer.update(wdt); // salon de toilettage : arrivée et départ des clients
    this.henHouse.update(wdt); // 🐔 les poules, la ponte du matin
    this.structures.update(wdt); // 🐦 les décorations qui vivent (girouette, oiseaux du bain, lanterne…)
    this.openDay.update(wdt); // 🎪 planches, décorations, visiteurs du jour J
    for (const q of this.equipment) {
      if (q.mesh.userData.spin) q.mesh.userData.spin.rotation.y += dt * 2;
    }

    const { day, elev } = this.world.updateSky(this.hour, this.weather, this.mgmt.active ? this.mgmt.focus : this.player.position, this.sun);
    this.dayLight = day; // 0 la nuit, 1 le jour (ambiance sonore)
    this.watchRainbow(elev); // 🌈
    if (this.mgmt.active) this.mgmt.liftFog(); // vue d'en haut : le brouillard commence plus loin
    this.world.updateClouds(dt);
    showSeasonGround(this, dt);
    this.player.torch.intensity = (1 - day) * 6;
    if (day < 1) this.player.aimTorch(this.camera);
    const flash = this.weather3d.update(dt, this.camera.position);
    if (flash) this.world.hemi.intensity += flash * 3;
    // Le tonnerre suit l'éclair, un peu après.
    if (flash > (this.lastFlash ?? 0) + 0.4) audio.thunder(0.3 + Math.random() * 1.2);
    this.lastFlash = flash;

    // Simulation des besoins 2 fois par seconde.
    this.simAcc += dt;
    if (this.simAcc >= 0.5) {
      const hours = (this.simAcc * mps) / 60;
      this.simAcc = 0;
      this.updateWeather();
      // Nappe sonore : oiseaux le jour, grillons la nuit, vent, pluie ; assourdie dans un bâtiment.
      audio.ambience({ weather: this.weather, night: (this.dayLight ?? 1) < 0.35, biome: this.placeDef.biome, indoors: !!this.interiors.inside });
      const weather = this.simWeather();
      updateSeasonGround(this, hours); // ❄️ neige qui tient, givre du matin (src/game/seasonGround.js)
      // En pause, rien ne change (on peut quand même se promener).
      const here = hours > 0 ? this.animalsHere() : [];
      if (hours > 0) this.farmTick(here, hours);
      this.babies.tick(); // 🍼 le ventre, le nid des mamans prêtes, « J'y vais » (src/game/Babies.js)
      this.removeDroppingMeshes(dryPuddles(this.profile, this.profile.clock));
      // 🌱/🔥 les règles du mode, une fois par pas de simulation (src/sim/difficulty.js) ; pendant un soin, un
      // mini-jeu ou un examen vétérinaire, comme un saut de temps : aucun animal ne s'éteint pendant qu'on le soigne.
      const rules = simRules(this.profile, this.day);
      const inCare = !!(this.ui.minigameOpen || this.ui.vxOpen > 0 || this.ui.vxCover);
      for (const a of here) {
        const e = this.entities.get(a.id);
        const before = mood(a);
        if (e) {
          const kind = digest(a, hours);
          if (kind && e.inside) {
            // Dans la maison des animaux : ça salit les paniers (à nettoyer).
            this.profile.petHouse = { ...(this.profile.petHouse ?? {}), dirt: Math.min(9, (this.profile.petHouse?.dirt ?? 0) + (kind === 'poop' ? 1 : 0.5)) };
          } else if (kind && !this.town.active) { // (🏘️ jamais sur les pavés)
            const back = 0.5 * (a.look.bodyLen * e.scale);
            const d = addDropping(this.profile, this.profile.place, e.position.x - Math.sin(e.heading) * back, e.position.z - Math.cos(e.heading) * back, kind, this.profile.clock, a.species);
            this.spawnDropping(d);
            this.removeDroppingMeshes(d.removed);
            delete d.removed;
            if (kind === 'poop' && a.species === 'dog' && a.following) this.ui.toast(t('dogPoop', { name: a.name, g: a.sex }), 4000);
          }
        }
        // + la saleté de son box / de la maison (src/game/Interiors.js)
        const dirt = e?.inside ? Math.floor(this.profile.petHouse?.dirt ?? 0)
          : (e ? dirtNear(this.profile, this.profile.place, e.position.x, e.position.z) : 0) + this.interiors.dirtFor(a);
        const events = tickAnimal(a, hours, {
          dirt,
          rules,
          skipped: inCare,
          weather: e?.inside ? 'clear' : this.interiors.feltWeather(a, feltWeather(a, weather, this.temperature, this.season)), sleeping: e?.sleeping, ridden: e?.ridden, moving: e && e.speed > 0.3, ...this.socialCtx(a, here),
          freeRide: !!e?.ridden && !this.mgmt.active && this.player.gaitEnabled !== false && !this.player.auto, // (sa sueur : Player.rideStep)
          ...this.mudCtx(a, e), // 🧦
        });
        tickProduce(a, hours);
        // Chaque promenade fait progresser le chien (obéissance et « Au pied »).
        if (a.species === 'dog' && a.following && e && e.speed > 0.5) {
          a.skills.obedience = Math.min(100, a.skills.obedience + 1.2 * hours * (a.leashed ? 1 : 0.5));
          a.tricks.heel = Math.min(100, (a.tricks.heel ?? 0) + 2.5 * hours * (a.leashed ? 1 : 0.4));
        }
        if (before !== 'sad' && mood(a) === 'sad') this.ui.toast(t('sad', { name: a.name, g: a.sex }), 4000);
        this.handleEvents(a, events);
        if (e && e.stage !== undefined) {
          const oldScale = e.scale;
          e.applyScale();
          if (Math.abs(e.scale - oldScale) > 0.01) e.placeLabels();
        }
      }
      this.ui.refresh();
    }

    this.checkAcc += dt;
    if (this.checkAcc > 2 && !p.isVisit) {
      this.checkAcc = 0;
      if (!this.town.active) this.farmNews();
      // Toute quête finie est récompensée, rejointe ou non ; une quête rejointe et finie quitte « Mes quêtes », et
      // la fin du chapitre en cours de l'histoire est fêtée par le guide, qui annonce le suivant (src/sim/quests.js).
      const chapterBefore = mainQuest(p);
      const done = checkObjectives(p);
      const story = done.length ? afterQuestsDone(p, done, chapterBefore) : null;
      for (const o of done) {
        this.xp(o.kind === 'quest' ? 'quest' : 'achievement');
        const name = t(`o_${o.id}`, objectiveParams(p, o));
        const reward = o.reward && p.mode === 'manage' ? t('reward', { n: o.reward }) : '';
        if (o.id === story?.chapter && this.ui.tutorial?.chapterDone) {
          this.ui.tutorial.chapterDone(o.id, story, reward); // (bravo, et la suite : chapitre suivant, fin, chapitres passés)
          continue;
        }
        const msg = o.kind === 'quest' ? t('questDone', { name }) : t('achievementDone', { name });
        this.ui.toast(reward ? `${msg} ${reward}` : msg, 5000, { rank: 'alert' });
      }
    }
    this.saveAcc += dt;
    if (this.saveAcc > 15) {
      this.saveAcc = 0;
      this.save();
    }

    if (this.tapRing.visible) {
      this.tapRing.scale.setScalar(1 + Math.sin(performance.now() / 150) * 0.12);
      if (!this.player.auto) this.tapRing.visible = false;
    }
    this.marker.update(dt);
    this.updateFocus(dt);
    if (!p.isVisit) this.farmLife(dt);
    // Examen ou école vétérinaire en plein écran (téléphone, src/ui/vetExam.js) : la 3D est cachée, on ne la dessine pas.
    this.interiors.view.frame(dt, { day, clear: ROOM_SUN[this.weather] ?? ROOM_SUN.cloudy }); // dans un bâtiment : la pièce seule, sa lumière
    if (!this.ui.vxCover) {
      this.draw();
      this.sharpness?.drawn();
    }
    this.gpuTidy?.update(dt);
  }

  /** Tous ceux qui viennent à la ferme demander quelque chose. */
  farmLife(dt) {
    this.events.update(dt); // événements spéciaux
    this.venue.update(dt); // concours à l'extérieur
    this.clients.update(dt); // clients et métiers
    this.trailGuide.update(dt); // 🧭 visiteurs qui demandent une balade
    this.ridingSchool.update(dt); // 🧑‍🏫 élèves qui viennent prendre un cours
    this.ridingSchool.updateLeaving(dt);
  }

  /** Dessine la ferme : avec la finition d'image en qualité haute (imageFinish.js), sinon directement. */
  draw() {
    for (const prepare of this.beforeDraw) prepare(this);
    if (this.player) {
      this.stillShadows?.update(this.mgmt?.active ? this.mgmt.focus : this.player.position);
      this.castBlobs?.update(this);
    }
    drawWithoutNearAnimals(this.entities.values(), this.camera.position, () => this.drawScene(), gfx.msaa ? this.renderer.getContext() : null);
  }

  /** Dessine scene ; la brume couchée au ras du sol, seulement sur la ferme et ses lieux, vus de dehors. */
  drawScene(scene = this.scene, camera = this.camera) {
    if (scene === this.scene && !this.world.cutaway) placeMist(camera, scene, this.world.sun);
    try {
      this.finishScene(scene, camera);
    } finally {
      clearMist();
    }
  }

  finishScene(scene, camera) {
    // (l'ordinateur peine — sceneryDetail.js — : une finition plus légère, puis aucune, et le jeu respire)
    const { share } = this.world.detail;
    if (this.finish?.fadeTo(share >= FINISH_FROM_SHARE.light, share < FINISH_FROM_SHARE.full)) {
      try {
        this.finish.render(scene, camera, { day: this.dayLight ?? 1, hasMarks: scene === this.scene });
        return;
      } catch (err) {
        console.warn("[draw] finition d'image coupée", err);
        this.finish.dispose();
        this.finish = null;
      }
    }
    this.renderer.render(scene, camera);
  }

  /**
   * 📸 Les objets de la scène qui peuvent cacher le cheval sur une photo souvenir (placeRidePhotoCamera) : bâtiments,
   * barrières, lices de la carrière, arbres, décor d'un concours… Recherchés à chaque photo (elles sont rares) dans
   * toute la scène, pas seulement dans le groupe du lieu : une lice blanche, pas dans cette liste, traversait le petit
   * poney sur la photo ; et un bâtiment construit ensuite est compté. Sans les animaux, la joueuse, les panneaux plats,
   * les sprites et les petites pièces (moins de 30 cm).
   */
  photoOccluders() {
    const skip = new Set([this.player?.avatar?.root, this.player?.root]);
    for (const e of this.entities?.values?.() ?? []) skip.add(e.root);
    const out = [];
    const walk = (o) => {
      if (skip.has(o) || o.visible === false || o.userData?.noOccluder) return;
      if ((o.isMesh || o.isInstancedMesh) && !o.isSkinnedMesh && o.geometry && o.geometry.type !== 'PlaneGeometry') {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const sc = o.getWorldScale(_occScale);
        if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) > 0.3) out.push(o);
      }
      for (const c of o.children) walk(c);
    };
    if (this.scene) walk(this.scene);
    return out;
  }

  /** Ce que la caméra a rendu transparent devant le personnage (seeThrough.js) : le doigt passe au travers. */
  get faded() {
    return this.seeThrough.faded;
  }

  // ---------------------------------------------------------------- toucher l'écran

  /** L'animal sous le doigt (this.raycaster), ou undefined. */
  animalUnder() {
    const roots = [...this.entities.values()].filter((e) => !e.ridden && !e.inside && !e.bagged).map((e) => e.root); // (🎒 sur son dos, il prenait les touchers d'à côté)
    const hit = this.raycaster.intersectObjects(roots, true).find((h) => !h.object.isSprite || h.object === h.object.parent?.userData?.entity?.label);
    let o = hit?.object;
    while (o && !o.userData.entity) o = o.parent;
    return o?.userData.entity;
  }

  /** 👋 En visite : on se promène, et on va dire bonjour à l'animal touché (src/ui/visit.js). */
  tapVisit() {
    const e = this.animalUnder();
    if (e) return this.walkTo(e.position, e.radius + 1.2, () => this.greet(e), true);
    const hit = this.raycaster.intersectObject(this.world.group, true)[0];
    return hit && this.walkTo(hit.point, 1);
  }

  greet(e) {
    e.emit('💕', 3);
    e.speak('happy');
  }

  /** Toucher le sol : on y va. Toucher un animal ou un bâtiment : on y va puis on choisit quoi faire. */
  onTap(sx, sy) {
    if (this.photoMode.onTap()) return;
    if (!this.running || this.ui.isBlocking()) return;
    if (this.mgmt.active) {
      this.mgmt.onTap(sx, sy);
      return;
    }
    if (this.activities.onTap(sx, sy)) return;
    const paused = this.paused;
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    if (this.profile?.isVisit) return void this.tapVisit();
    if (this.tripFlow.onTap(this.raycaster)) return; // chargement du véhicule de voyage
    if (this.farmCar.onTap(this.raycaster) || this.town.onTap(this.raycaster)) return; // 🚗 sa voiture ; 🏘️ les gens de la ville
    if (this.trailGuide.onTap(this.raycaster)) return; // 🧭 des visiteurs : on va leur parler
    if (this.ridingSchool.onTap(this.raycaster)) return; // 🧑‍🏫 un élève : on va lui parler
    // Une aide : on va la voir et on discute (src/ui/helperChat.js).
    const hitH = this.raycaster.intersectObjects([...this.helpers.values()].map((x) => x.root), true)[0];
    if (hitH) {
      const helper = [...this.helpers.values()].find((x) => { let o = hitH.object; while (o && o !== x.root) o = o.parent; return !!o; });
      if (helper) {
        if (paused) this.ui.openHelper(helper.data);
        else this.walkTo(helper.position, 1.8, () => this.ui.openHelper(helper.data), true);
        return;
      }
    }
    if (this.dogTrainer.onTap(this.raycaster, paused)) return; // un maître en visite (éducateur canin)
    if (this.clients.onTap(this.raycaster)) return; // un visiteur (client) : on va lui parler
    if (this.petMarket.onTap(this.raycaster)) return; // 🛍️ un article de la grande animalerie
    if (this.starters.onTap(this.raycaster)) return; // 🐴 un des trois chevaux du début : on le choisit
    if (this.shelterPets.onTap(this.raycaster) || this.shopPets.onTap(this.raycaster)) return; // un pensionnaire du refuge, dans son box : sa fiche d'adoption
    const e = this.animalUnder();
    if (e) {
      if (paused) this.ui.openAnimalActions(e.data);
      else this.walkTo(e.position, e.radius + 1.2, () => this.ui.openAnimalActions(e.data), true);
      return;
    }
    if (this.groomer.onTap(this.raycaster)) return; // un client du salon de toilettage et son animal
    if (this.openDay.onTap(this.raycaster)) return; // 🎪 une planche abîmée, une décoration à poser
    const poops = [...this.droppingMeshes.values()].filter((m) => m.userData.dropping.kind === 'poop');
    const hitP = this.raycaster.intersectObjects(poops, true)[0];
    if (hitP && !this.player.mount) {
      let o = hitP.object;
      while (o && !o.userData.dropping) o = o.parent;
      if (o) {
        const id = o.userData.dropping.id;
        this.walkTo(o.position.clone(), 1, () => {
          this.scoop([id]);
          this.ui.toast(t('scooped'));
        });
        return;
      }
    }
    if (this.player.mount) {
      const hitG = this.raycaster.intersectObject(this.world.group, true)[0];
      if (hitG) this.walkTo(hitG.point, 1);
      return;
    }
    const hit = this.raycaster.intersectObject(this.world.group, true)[0];
    if (!hit) return;
    if (this.interiors.onTap(hit)) return; // dans l'écurie ou la maison
    // Une construction du joueur : on va devant son entrée, puis on choisit quoi faire.
    const built = this.structures.pick(this.raycaster, hit.point);
    if (built) {
      const door = doorOf(built);
      this.walkTo(new THREE.Vector3(door.x, 0, door.z), 1.2, () => openStructure(this.ui, built));
      return;
    }
    const kind = this.world.kindAt(hit.point.x, hit.point.z);
    if (paused) {
      if (kind) this.ui.openBuilding(kind);
      else this.ui.toast(t('pausedNoMove'));
      return;
    }
    // Un enclos : on va à l'endroit touché (en passant par la porte), puis on choisit quoi faire.
    if (['paddock', 'pen', 'hutch'].includes(kind)) {
      this.walkTo(hit.point, 0.8, () => this.ui.openBuilding(kind));
      return;
    }
    if (kind) {
      const door = this.world.interactables.find((i) => i.kind === kind);
      if (door) {
        this.walkTo(new THREE.Vector3(door.x, 0, door.z), 1.2, () => this.ui.openBuilding(kind));
        return;
      }
    }
    if (this.world.isWater(hit.point.x, hit.point.z)) return;
    this.walkTo(hit.point, 0.5);
  }

  walkTo(point, radius, onArrive = null, follow = false) {
    const target = point.clone ? point : new THREE.Vector3(point.x, 0, point.z);
    this.tapRing.position.set(target.x, this.world.standHeight(target.x, target.z) + 0.05, target.z);
    this.tapRing.visible = !follow;
    // Si on vise un animal qui bouge, on vise sa position actuelle.
    this.player.goTo(follow ? target.clone() : target, radius, onArrive);
  }

  buildingContext() {
    const here = this.animalsHere();
    const sp = (a) => SPECIES[a.species];
    return {
      hour: this.hour,
      season: this.season,
      home: this.isHome,
      count: {
        horse: here.filter((a) => a.species === 'horse').length,
        livestock: here.filter((a) => sp(a).livestock).length,
        pets: here.filter((a) => ['dog', 'cat', 'rabbit'].includes(a.species)).length,
        dog: here.filter((a) => a.species === 'dog').length,
        rabbit: here.filter((a) => a.species === 'rabbit').length,
        sick: here.filter((a) => a.sick).length,
        milkable: here.filter((a) => a.produceReady && sp(a).product?.action === 'milk').length,
        shearable: here.filter((a) => a.produceReady && sp(a).product?.action === 'shear').length,
        paddockDroppings: this.zoneDroppings('paddock'),
        // Maison des animaux et sellerie
        petsOut: here.filter((a) => PET_HOUSED.includes(a.species) && !a.housed).length,
        housed: here.filter((a) => a.housed).length,
        petHouseDirt: Math.floor(this.profile.petHouse?.dirt ?? 0),
        tackDirty: this.day - (this.profile.tackCleanedDay ?? -99) >= 2 ? 1 : 0,
        penDroppings: this.zoneDroppings('pen'),
      },
      // Le clapier et la bergerie de la ferme ne sont là que si leurs espèces comptent pour la partie
      // (proposées ou déjà là : src/sim/species.js).
      shown: { hutch: coreShown(this.profile, 'hutch'), pen: coreShown(this.profile, 'pen'), horse: hasHorses(this.profile) },
    };
  }

  zoneDroppings(id) {
    const z = enclosure(id);
    return (this.profile.droppings ?? []).filter((d) => d.place === this.profile.place && d.kind === 'poop'
      && Math.abs(d.x - z.x) < z.hw + 1 && Math.abs(d.z - z.z) < z.hd + 1).length;
  }

  /** Curer : ramasse tous les crottins d'un enclos. */
  cleanZone(id) {
    const ids = scoopZone(this.profile, this.profile.place, enclosure(id));
    this.removeDroppingMeshes(ids);
    this.interiors.zoneCleaned(id);
    if (ids.length) {
      addStat(this.profile, 'scoop', ids.length);
      this.xp('care', Math.min(3, ids.length));
    }
    return ids.length;
  }

  buildingActions(kind) {
    return buildingActions(kind, this.buildingContext());
  }

  animalActionAllowed(a, action) {
    return animalActionAllowed(action, { sleeping: this.entities.get(a.id)?.sleeping });
  }

  /** Un soin pour tout un groupe d'animaux (ex. foin pour tous les chevaux). */
  groupCare(filter, action, quality = 1) {
    let n = 0;
    const reasons = new Set();
    const group = this.animalsHere().filter(filter).filter((a) => SPECIES[a.species].actions.includes(action));
    for (const a of group) {
      if (!canAfford(this.profile, CARE[action].cost)) {
        reasons.add('money');
        break;
      }
      const before = { ...a.needs };
      const stage0 = bondStage(a);
      const res = applyCare(a, action, quality);
      if (res.ok) {
        if (n === 0) this.ui.showDeltas(a, before);
        spend(this.profile, CARE[action].cost);
        addStat(this.profile, action);
        addStat(this.profile, 'cares'); // (🎯 « fais 5 soins » : chaque animal soigné compte)
        if (res.unlame) this.ui.toast(t('unlame', { name: a.name, g: a.sex }), 6000); // (pieds curés : le caillou est parti)
        this.bondNews(a, stage0);
        // (l'histoire de ton premier cheval, sa journée : tes chevaux, pas ceux qu'on te confie)
        if (a.species === 'horse' && !a.client && !a.guest) {
          addStat(this.profile, `horse_${action}`);
          this.markHorseDay(a, action);
        }
        this.entities.get(a.id)?.emit(careEmoji(action, a), 2);
        n++;
      } else reasons.add(res.reason);
    }
    if (n) {
      this.xp('care', Math.min(n, 3));
      this.ui.toast(t('doneAll', { n }));
    } else if (!group.length) this.ui.toast(t('nobody'));
    else if (reasons.has('money')) this.ui.toast(t('r_money'));
    else if (reasons.has('full')) this.ui.toast(t(`allFull_${CARE[action].full ?? 'x'}`));
    else this.ui.toast(ta(`r_${[...reasons][0]}`, group[0]));
    this.ui.refresh();
    return n;
  }

  groupCollect(action) {
    let n = 0;
    for (const a of this.animalsHere()) {
      if (a.produceReady && SPECIES[a.species].product?.action === action && collectProduct(this.profile, a).ok) {
        this.entities.get(a.id)?.emit(action === 'shear' ? '🧶' : '🥛', 2);
        n++;
      }
    }
    this.ui.toast(n ? t('doneAll', { n }) : t('nobody'));
    return n;
  }

  /** Les chevaux rentrent au paddock (ou en sortent pour aller au pré). */
  sendHorses(where) {
    // Au box : chaque cheval rentre dans son box de l'écurie.
    if (where === 'box') return this.interiors.stallAll();
    const target = where === 'field' ? FIELD : enclosure('paddock'); // (le paddock peut être déplacé)
    let n = 0;
    for (const e of this.entities.values()) {
      if (e.data.species !== 'horse' || e.ridden) continue;
      e.data.following = false;
      e.data.stalled = false; // il sort de son box
      this.unbridle(e.data, where); // (au pré et au paddock, jamais de filet)
      e.data.zone = where === 'field' ? 'field' : undefined;
      e.state = 'walk';
      e.target.set(target.x + (Math.random() - 0.5) * 6, 0, target.z + (Math.random() - 0.5) * 6);
      e.timer = 30;
      n++;
    }
    this.ui.toast(n ? t(where === 'field' ? 'horsesOut' : 'storedHorses') : t('nobody'));
  }

  /** Chiens, chats et lapins vont dormir dans la maison des animaux (in = true) ou en sortent. */
  housePets(inside = true) {
    if (inside && !this.world.petHouse) return this.ui.toast(t('noPetHouse'));
    let n = 0;
    for (const e of this.entities.values()) {
      const a = e.data;
      if (!PET_HOUSED.includes(a.species) || !!a.housed === inside) continue;
      if (inside && a.following) {
        a.following = false;
        a.leashed = false;
      }
      a.housed = inside;
      if (!inside) e.leaveHouse();
      n++;
    }
    this.ui.toast(n ? t(inside ? 'petsHoused' : 'petsOutside', { n }) : t('nobody'));
    if (n) this.xp('care');
    return n;
  }

  /** Nettoyer les paniers et les coins de la maison des animaux. */
  cleanPetHouse() {
    const p = this.profile;
    const n = Math.floor(p.petHouse?.dirt ?? 0);
    p.petHouse = { ...(p.petHouse ?? {}), dirt: 0 };
    if (n) {
      addStat(p, 'scoop', n);
      this.xp('care', Math.min(3, n));
    }
    this.ui.toast(n ? t('petHouseCleaned', { n }) : t('why_alreadyClean'));
  }

  /** Entretenir le cuir (selles, filets, licols) : nettoyer puis graisser. */
  cleanTack() {
    this.profile.tackCleanedDay = this.day;
    addStat(this.profile, 'tackClean');
    this.xp('care', 2);
    this.ui.toast(t('tackCleaned'));
  }

  /** Ce qui demande l'attention du joueur maintenant (pour le bouton ⏩). */
  needsAttention() {
    const out = [];
    for (const a of this.animalsHere()) {
      if (a.sick) out.push({ a, what: 'sick' });
      else if (a.lame) out.push({ a, what: 'lame' });
      else {
        const low = NEEDS.filter((n) => a.needs[n] < 40).sort((x, y) => a.needs[x] - a.needs[y])[0];
        if (low) out.push({ a, what: low });
        else if (a.produceReady) out.push({ a, what: SPECIES[a.species].product.id });
      }
    }
    return out;
  }

  /**
   * ⏩ Avance jusqu'au prochain moment intéressant : un animal qui a besoin de toi,
   * ou un rendez-vous de la journée (traite, sortie au pré, ouverture du refuge…). 12 h au plus.
   */
  setTimeScale(x) {
    const was = this.timeScale;
    this.timeScale = x;
    if (x === 0) this.player.cancelGoTo();
    this.ui.refresh();
    if (x > 1 && was !== x) this.emit('timeFast', x); // tutoriel : « ⏩ fait avancer le temps »
  }

  get paused() {
    return this.timeScale === 0;
  }

  /** Les actions sont bloquées pendant la pause. Renvoie vrai si c'est bloqué. */
  blockedByPause() {
    if (!this.paused) return false;
    this.ui.toast(t(isDesk() ? 'pausedNoAction_desk' : 'pausedNoAction')); // (sur ordinateur : « appuie sur P »)
    return true;
  }

  /** Avance jusqu'à une heure précise (aujourd'hui ou demain). Les aides travaillent pendant ce temps. */
  skipTo(hour) {
    if (skipBlocked(this)) return 0; // 🆘 un animal va très mal (Hardcore)
    const now = this.hour;
    let hours = hour - now;
    if (hours <= 0.05) hours += 24;
    let done = 0;
    while (done < hours) {
      const step = Math.min(0.5, hours - done);
      this.advanceTime(step);
      done += step;
    }
    this.ui.toast(t('skippedTo', { h: fmtHour(hour) }), 3500);
    this.ui.refresh();
    return done;
  }

  skipAhead(force = false) {
    if (skipBlocked(this)) {
      this.emit('skip', 0);
      return 0;
    }
    const now = this.needsAttention();
    if (now.length && !force) {
      const { a, what } = now[0];
      this.ui.toast(t('skipBusy', { name: a.name, g: a.sex, what: t(`attn_${what}`, { g: a.sex }) }), 5000);
      this.emit('skip', 0);
      return 0;
    }
    const RDV = [6, 8, 9, 17, 20];
    let hours = 0;
    while (hours < 12) {
      const step = 0.25;
      const before = this.hour;
      this.advanceTime(step);
      hours += step;
      const after = this.hour;
      const crossed = RDV.find((r) => (before < r && after >= r) || (before > after && after >= r));
      if (this.needsAttention().length || crossed !== undefined) break;
    }
    this.ui.toast(t('skipped', { h: Math.round(hours * 10) / 10 }), 4000);
    this.ui.refresh();
    this.emit('skip', hours);
    return hours;
  }

  /** Gagne de l'expérience ; annonce le nouveau niveau et ce qu'il débloque. */
  xp(kind, times = 1) {
    const up = addXp(this.profile, kind, times);
    // Les quêtes et succès sont vérifiés dès l'image suivante (pas jusqu'à 2 s plus tard) : « Adopte ton
    // premier animal » et son passage de niveau arrivent avec l'achat, et non plus quand on est déjà
    // retourné à l'animalerie.
    this.checkAcc = Infinity;
    if (!up) return;
    // (pas d'annonce pour ce qui est caché : clapier, litière, berger… tant que leurs espèces ne sont pas proposées)
    this.ui.levelUp(up.level, up.unlocked.filter((k) => this.unlockShown(k)).map((key) => ({ key, name: this.unlockName(key) })));
  }

  /** Ce qu'un niveau débloque est-il montré ? (équipement, aide ou construction pour une espèce proposée) */
  unlockShown(key) {
    if (EQUIPMENT[key]) return equipmentShown(this.profile, key);
    if (HELPERS[key]) return helperShown(this.profile, key);
    return !STRUCTURES[key] || structureShown(this.profile, key);
  }

  unlockName(key) {
    if (EQUIPMENT[key]) return t(`eq_${key}`);
    if (['petsitter', 'groom', 'shepherd', 'farmhand', 'vet'].includes(key)) return t(`helper_${key}`);
    if (STRUCTURES[key]?.cat === 'decor') return t(`con_n_${key}`); // (une décoration a son propre nom)
    return t(`st_${key}`);
  }

  get level() {
    return levelOf(this.profile.xp ?? 0);
  }

  isUnlocked(key) {
    return isUnlocked(this.profile, key);
  }

  unlockLevel(key) {
    return UNLOCKS[key] ?? 1;
  }

  buyGear(item, size) {
    const r = buyGear(this.profile, item, size ?? undefined); // taille poney / cheval / trait (src/sim/gear.js)
    if (!r.ok) return this.ui.toast(t(r.reason === 'owned' ? 'gear_owned' : 'r_money'));
    this.ui.toast(t('gearBought', { name: t(`gear_${item}`) }));
    this.goalDone({ kind: 'gear', id: item }, t(`gear_${item}`));
    this.audio?.ui?.('coin');
    return r;
  }

  /**
   * Bombe du cavalier : on la choisit à la sellerie, on la porte quand on monte. horse : le cheval de l'ensemble (🎨)
   * d'où l'on vient. Ta bombe compte pour tous tes chevaux d'ici : chacun dont l'ensemble est complet a ses ✨ (avant,
   * seulement mainHorse : la fiche de la bombe, ouverte depuis Étoile, fêtait le poulain soigné juste avant).
   */
  equipHelmet(item, color, horse = null) {
    const mine = new Set([horse, ...this.animalsHere().filter((a) => a.species === 'horse' && !a.client && !a.guest)].filter(Boolean));
    const lv0 = new Map([...mine].map((a) => [a, matchyOf(a, riderHelmet(this.profile)).level]));
    const r = equipHelmet(this.profile, item, color);
    if (!r.ok) return this.ui.toast(t(`gear_${r.reason}`, { item: t(`gear_${item}`) }), 4500);
    this.ui.toast(t('tk_helmetOn', { item: t(`gear_${item}`) }));
    this.headgear?.now(); // (tout de suite sur sa tête, à cheval, ou à pied si c'est un chapeau)
    let said = false; // (deux ensembles complets d'un coup : le petit mot une fois)
    for (const a of mine) said = this.matchyNews(a, lv0.get(a), said) || said;
    return r;
  }

  equip(a, item, color, opts = {}) {
    const mine = a.species === 'horse' && !a.client && !a.guest;
    const lv0 = mine ? matchyOf(a, riderHelmet(this.profile)).level : 0; // (🎨 son ensemble avant)
    const slot = GEAR[item]?.slot; // (le même pour tous les modèles d'un type)
    const was = a.gear?.[slot]?.item;
    // À la maison, la sellière échange gratuitement la taille si besoin (src/sim/gear.js).
    // opts.exact : CE modèle (boutons des fiches de la sellerie), jamais un autre du même type.
    const r = equip(this.profile, a, item, color, { autoSwap: this.isHome, exact: !!opts.exact });
    // (en voyage : resté à la maison, ou pas la bonne taille dans le coffre — on nomme l'objet et la taille)
    if (!r.ok) return this.ui.toast(t(`gear_${r.reason}`, { item: t(`gear_${r.item ?? item}`), size: r.need ? t(`tk_size_${r.need}`) : '' }), 4500);
    if (r.swapped) this.ui.toast(t('tk_swappedAuto', { item: t(`gear_${r.item}`), size: t(`tk_size_${r.swapped}`) }), 4000);
    // 🧰 une selle ou un filet mis depuis sa fiche ou la sellerie (pas le même dans une autre couleur) : pas encore
    // monté avec, comme Game.saddle (src/sim/horseWish.js) ; en selle sur lui, il sert déjà
    if ((slot === 'saddle' || slot === 'bridle') && r.item !== was && this.player.mount?.data !== a) a.freshTack = true;
    this.entities.get(a.id)?.applyGear();
    if (this.player.mount?.data === a) this.player.seat();
    if (mine) this.matchyNews(a, lv0);
    return r;
  }

  /**
   * 🎨 Son ensemble vient de monter d'un cran (src/sim/matchy.js) : tapis et jambes de la même couleur, puis ta
   * bombe aussi. Des étincelles, un petit mot (pas avec quiet : déjà dit pour un autre cheval), et la première fois,
   * un souvenir. Renvoie true s'il est monté d'un cran.
   */
  matchyNews(a, lv0, quiet = false) {
    const m = matchyOf(a, riderHelmet(this.profile));
    if (m.level <= lv0) return false;
    this.entities.get(a.id)?.emit('✨', 6);
    if (!quiet) this.ui.toast(t(m.level === 2 ? 'mx_lvl2' : 'mx_lvl1', { color: t(`col_${m.color}`) }), 5000);
    this.remember(a, 'firstMatchy');
    return true;
  }

  unequip(a, slot) {
    unequip(a, slot);
    this.entities.get(a.id)?.applyGear();
  }

  /** Desseller (menu du cheval) : la selle, le tapis et le filet retournent à la sellerie ; il pourra se rouler au pré. */
  unsaddle(a) {
    if (this.player.mount?.data === a) return null;
    const saddled = unsaddle(a);
    const bridled = unbridle(this.profile, a, { home: this.isHome });
    if (!saddled && !bridled) return null;
    delete a.freshTack;
    this.entities.get(a.id)?.applyGear();
    // (sellé sans filet, après ✕ dans « Brider » : la selle seule)
    this.ui.toast(t(saddled && bridled ? 'unsaddled' : saddled ? 'unsaddledOnly' : 'unbridled', { name: a.name, g: a.sex }), 4000);
    this.save();
    return true;
  }

  /** 🤸 Enlever le surfaix et le tapis de voltige (menu du cheval) : ils retournent à la sellerie. */
  removeVaultGear(a) {
    if (this.player.mount?.data === a || !removeVaultGear(a)) return null;
    this.entities.get(a.id)?.applyGear();
    this.ui.toast(ta('vt_gearOff', a), 3500);
    this.save();
    return true;
  }

  /** Débrider en le rentrant au box ou en le lâchant au pré (src/game/Interiors.js) ; la première fois, on dit pourquoi. */
  unbridle(a, why = null) {
    if (!unbridle(this.profile, a, { home: this.isHome })) return false;
    this.entities.get(a.id)?.applyGear();
    if (why && !this.profile.bridleTip) {
      this.profile.bridleTip = true;
      this.ui.toast(t('bridleOff'), 5000);
    }
    return true;
  }

  /** Brider (après le mini-jeu « Brider », src/ui/minigames/bridle.js). */
  bridle(a) {
    const r = bridleUp(this.profile, a, { home: this.isHome });
    if (!r.ok) {
      this.ui.toast(t(`gear_${r.reason}`, { item: t('gear_bridle'), size: r.need ? t(`tk_size_${r.need}`) : '' }), 4500);
      return null;
    }
    a.freshTack = true; // (🧰 pas encore monté avec : il ne demande pas qu'on le lui enlève, src/sim/horseWish.js)
    this.entities.get(a.id)?.applyGear();
    if (a.species === 'horse' && !a.client && !a.guest) addStat(this.profile, 'horse_bridle'); // (« ⏩ Brider vite » après 3)
    this.save();
    return r;
  }

  /** Seller (après le mini-jeu « Seller », src/ui/minigames/seller.js). */
  saddle(a) {
    const r = saddleUp(this.profile, a, { home: this.isHome });
    if (!r.ok) {
      this.ui.toast(t(`gear_${r.reason}`, { item: t('gear_saddle'), size: r.need ? t(`tk_size_${r.need}`) : '' }), 4500);
      return null;
    }
    a.freshTack = true; // (🧰 sellé pour plus tard, après une première balade : pas « desselle-moi » tout de suite)
    this.entities.get(a.id)?.applyGear();
    if (a.species === 'horse' && !a.client && !a.guest) addStat(this.profile, 'horse_saddle'); // (Galop 2 : tes chevaux)
    this.save();
    return r;
  }

  /**
   * Mode Auto : les tâches simples les plus urgentes (nourrir, abreuver, brosser,
   * nettoyer, câliner, ramasser les crottins). keys : tâches déjà prévues, à ne pas doubler.
   */
  planAutoTasks(max, keys = new Set()) {
    if (max <= 0) return [];
    const ICON = { feed: '🍖', water: '💧', brush: '🧽', clean: '🧹', pet: '🤚', play: '⚽' };
    const NEED_ACTION = { hunger: 'feed', thirst: 'water', grooming: 'brush', hygiene: 'clean', affection: 'pet', exercise: 'play' };
    const out = [];
    for (const a of this.animalsHere()) {
      const e = this.entities.get(a.id);
      if (!e || e.ridden) continue;
      for (const [need, action] of Object.entries(NEED_ACTION)) {
        if (a.needs[need] >= 55) continue;
        if (!SPECIES[a.species].actions.includes(action) || !this.canCare(a, action).ok) continue;
        if (e.sleeping && !['feed', 'water', 'pet'].includes(action)) continue;
        const key = `${a.id}:${action}`;
        if (keys.has(key)) continue;
        out.push({
          key,
          urgency: a.needs[need],
          label: `${action === 'clean' ? t(`act_${a.species}_clean`) : t(`act_${action}`)} · ${a.name}`,
          icon: action === 'feed' && a.species === 'horse' ? '🌾' : ICON[action], // (le foin d'un cheval)
          target: () => this.entities.get(a.id)?.position ?? null,
          radius: 1.8,
          auto: () => this.autoCare(a, action),
          manual: () => this.ui.careWithGame(a, action),
        });
      }
    }
    for (const d of (this.profile.droppings ?? []).filter((x) => x.place === this.profile.place && x.kind === 'poop').slice(0, 3)) {
      const key = `poop:${d.id}`;
      if (keys.has(key)) continue;
      out.push({
        key,
        urgency: 50,
        label: t('autoScoop'),
        icon: '💩',
        target: () => this.droppingMeshes.get(d.id)?.position ?? null,
        radius: 1,
        auto: () => this.scoop([d.id]),
        manual: () => this.scoop([d.id]),
      });
    }
    return out.sort((x, y) => x.urgency - y.urgency).slice(0, max);
  }

  /** Endroit où aller pour un bâtiment ou un enclos (sa porte). */
  buildingSpot(kind) {
    const it = this.world.interactables.find((i) => i.kind === kind);
    return it ? new THREE.Vector3(it.x, 0, it.z) : null;
  }

  /** Soin fait automatiquement (liste de tâches) : un peu moins bien qu'à la main. */
  autoCare(a, action) {
    const check = this.canCare(a, action);
    if (!check.ok) return this.ui.toast(ta(check.reason === 'money' ? 'r_money' : `r_${check.reason}`, a));
    return this.care(a, action, 0.75);
  }

  moodOf(a) {
    return mood(a);
  }

  /** Emmène le troupeau : avec le chien ou le berger s'il y en a un, sinon les animaux y vont seuls. */
  moveFlock(dest) {
    if (this.herder()) return this.startHerding(dest);
    let n = 0;
    for (const e of this.entities.values()) {
      if (!e.sp.livestock) continue;
      e.data.zone = dest;
      e.data.following = false;
      e.state = 'walk';
      e.pickWanderTarget();
      e.timer = 40;
      n++;
    }
    this.ui.toast(n ? t('flockMoving') : t('noFlock'), 5000);
    return n > 0;
  }

  /** Diriger le troupeau soi-même, à pied ou à cheval : les animaux s'écartent devant le joueur. */
  leadFlock(dest) {
    const me = { isPlayer: true, position: this.player.position, data: { name: this.profile.name } };
    if (!this.herding.start(dest, me)) return this.ui.toast(t('noFlock'));
    this.ui.toast(t(this.player.mount ? 'leadFlockRiding' : 'leadFlockFoot'), 6000);
    return true;
  }

  checkHorses() {
    const horses = this.animalsHere().filter((a) => a.species === 'horse');
    const sick = horses.filter((a) => a.sick || mood(a) === 'sad');
    this.ui.toast(sick.length ? t('checkBad', { names: sick.map((a) => a.name).join(', '), n: sick.length }) : t('checkGood', { n: horses.length }), 5000);
  }

  /** Cherche ce qui est à portée de main (animal, porte…) pour le bouton d'action. */
  updateFocus(dt) {
    if (this.ui.isActionPressed()) return; // 👆 (un doigt est sur le bouton : il agit sur ce qui est écrit)
    let best = null;
    const pp = this.player.position;
    if (this.tripFlow.view) {
      best = null; // dans le véhicule de voyage : le panneau du bas remplace le bouton d'action
    } else if (this.player.mount) {
      best = this.valley.focusNear(pp) ?? { kind: 'dismount' };
    } else {
      best = this.tripFlow.focusNear(pp) ?? this.town?.focusNear(pp) ?? this.clients.focusNear(pp) ?? this.trailGuide.focusNear(pp) ?? this.ridingSchool.focusNear(pp) ?? this.valley.focusNear(pp) ?? this.petMarket.focusNear(pp) // véhicule de voyage, visiteur (client) ou 🧭 visiteurs
        ?? nearFocus(this, dt); // sinon l'animal, l'aide ou la porte d'à côté
    }
    const key = best ? `${best.kind}-${best.entity?.data.id ?? best.id ?? best.key ?? ''}-${best.entity?.wish?.task ?? ''}` : ''; // (🧼 le bouton suit sa bulle, et sa tâche : le foin du matin, puis « a faim »)
    if (key !== this.focusKey) {
      this.focusKey = key;
      this.focus = best;
      this.ui.setFocus(best);
    }
  }

  onKey(code) {
    if (!this.running || this.ui.isBlocking()) return;
    if (this.photoMode.onKey(code)) return;
    if (this.petMarket.onKey(code)) return;
    // ⌨️ J le journal, P la pause, H les touches, Échap le menu (src/ui/controls.js) ; dans le véhicule, Échap n'ouvre
    // pas le menu : on en sort, juste dessous.
    if (MENU_KEYS.has(code) && runMenuKey(this.ui, code)) return;
    if (code === 'Escape' && this.tripFlow.view && this.tripFlow.view !== 'ramp') this.tripFlow.setView(null); // sortir du véhicule
    if (this.groundwork.onKey(code)) return; // 🐴 travail à pied : 0 à 3, X, V… (src/ui/controls.js)
    if (code === 'KeyE' || code === 'Enter' || code === 'NumpadEnter') {
      const before = this.ui.panel;
      this.interact();
      // Panneau ouvert au clavier : le focus va sur son premier bouton (Tab parcourt le panneau, Entrée
      // l'active) au lieu de rester derrière, dans la barre du haut.
      if (this.ui.panel && this.ui.panel !== before) this.ui.focusPanel();
    }
    if (code === 'KeyC') this.toggleCamera();
    if (code === 'KeyN') this.ui.tutorial?.cycleQuest(1); // ⇄ la quête suivante dans le suivi à l'écran
    // À cheval, en balade libre : 0 arrêt, 1 pas, 2 trot, 3 galop.
    const gaitKey = { Digit0: 'halt', Numpad0: 'halt', Digit1: 'walk', Digit2: 'trot', Digit3: 'canter' }[code];
    if (gaitKey && this.player.mount && !this.activities.active) this.setRideGait(gaitKey, { isChosen: true });
    if (code === 'Space' && this.freeJumps.canJump()) this.freeJumps.want(); // ⤴️ sauter le tronc
    else if (code === 'Space' && this.canPraise()) this.praiseHorse(); // 🤚 bravo, rassure-le
    else if (code === 'Space' && this.canPostTrot()) this.postTrot(); // ⬆️ trot enlevé
  }

  interact() {
    if (this.activities.onInteract()) return;
    const f = this.focus;
    if (!f) return;
    if (this.profile?.isVisit) return void (f.kind === 'animal' && this.greet(f.entity));
    switch (f.kind) {
      case 'animal': f.entity.wish ? this.ui.doWish(f.entity.data) : this.ui.openAnimalActions(f.entity.data); break; // (🧼 ce qu'il demande)
      case 'helper': this.ui.openHelper(f.helper.data); break;
      case 'refuge':
      case 'petshop':
      case 'tackroom':
      case 'pethouse':
      case 'vet':
      case 'house':
      case 'lodge':
      case 'jobs':
      case 'stable':
      case 'paddock':
      case 'kennel':
      case 'hutch':
      case 'showground':
      case 'pen': this.ui.openBuilding(f.kind); break;
      case 'dismount': this.dismount({ gesture: true }); break;
      case 'spot': f.run(); break; // un coin de l'écurie ou de la maison
      case 'vehicle': this.tripFlow.interact(); break;
      case 'salon': this.groomer.open(); break; // salon de toilettage
      case 'client': this.clients.talk(); break; // parler au visiteur (src/game/Clients.js)
      case 'trailVisitor': this.trailGuide.talk(); break; // 🧭 parler aux visiteurs (src/game/TrailGuide.js)
      case 'ridingStudent': openRidingSchool(this.ui); break; // 🧑‍🏫 parler à l'élève (src/ui/ridingSchool.js)
      case 'coop': // 🐔 la porte de l'enclos des poules (src/game/HenHouse.js)
      case 'act': f.run(); break; // 🏘️ la voiture, les portes de la ville (src/game/town/)
      default:
    }
  }

  toggleCamera() {
    // (une activité qui mène la caméra a ses propres vues : 🎥 passe de l'une à l'autre — voltige)
    if (this.activities?.session?.cameraButton?.()) return;
    if (this.rideCamera?.cycle()) return; // 🎥 en selle : derrière, entre les oreilles, de côté (src/game/rideCamera.js)
    this.rig.mode = this.rig.mode === 'third' ? 'first' : 'third';
    this.profile.settings.camera = this.rig.mode;
  }

  /**
   * Qualité choisie dans ⚙️ Réglages (la page est rechargée ensuite). 📱 Le choix du joueur gagne : la qualité haute
   * allégée d'office dans l'appli (HIGH_SLOW_KEY, src/game/pixelBudget.js) repart de zéro (sur le site, cette clé
   * n'existe pas : rien ne change).
   */
  setQuality(q) {
    try {
      localStorage.setItem(QUALITY_KEY, q);
      localStorage.removeItem(HIGH_SLOW_KEY);
    } catch {
      /* rien */
    }
  }

  /**
   * 📱 Qualité haute dans l'appli : une image des premières secondes de jeu (src/game/pixelBudget.js). Mesure finie
   * et trop lente : plus légère pour cette partie (lightenHigh), et une partie lente de plus dans HIGH_SLOW_KEY (à
   * HIGH_SLOW_GAMES de suite, les parties suivantes démarrent allégées) ; fluide : le compte repart de zéro.
   */
  measureHigh(dt) {
    const b = this.pixelBudget;
    const r = b.frame(dt, this.renderer.getPixelRatio());
    if (!b.done) return;
    this.pixelBudget = null;
    if (b.slow) this.lightenHigh(r);
    try {
      if (b.slow) localStorage.setItem(HIGH_SLOW_KEY, String(slowHighGames(localStorage.getItem(HIGH_SLOW_KEY)) + 1));
      else localStorage.removeItem(HIGH_SLOW_KEY);
    } catch {
      /* rien */
    }
  }

  /** Téléphone trop lent : plus d'ombres au sol pour la partie en cours. */
  dropPhoneShadows() {
    this.stillShadows?.stop();
    this.stillShadows = null;
    this.castBlobs?.dispose();
    this.castBlobs = null;
  }

  /**
   * 📱 Qualité haute trop lente dans l'appli, pour la partie en cours : la définition de repli (ratio, s'il y en a
   * une) et plus d'ombres du soleil (les matériaux se recompilent une fois).
   */
  lightenHigh(ratio) {
    if (ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.shadowMap.enabled = false;
    this.finish?.dispose();
    this.finish = null;
    if (this.world?.sun) this.world.sun.castShadow = false;
  }

  /**
   * Surveille le contexte WebGL du jeu (src/game/webgl.js) : perdu, la partie est sauvegardée (si elle tourne) et la
   * ferme s'arrête (freezeFarm), puis la page est rechargée.
   */
  watchGl(canvas) {
    return watchContext(canvas, { save: () => this.running && this.save(), halt: () => this.freezeFarm() });
  }

  /**
   * Contexte WebGL perdu : la ferme s'arrête net. Le rendu ne dessine plus rien, mais sa boucle continuerait de faire
   * avancer la partie (heure, faim, santé des animaux) derrière « Un instant… » ou « La 3D s'est endormie », où
   * l'enfant ne peut ni mettre en pause ni revenir au menu : le temps du jeu ne passe que pendant qu'on joue. Les sons
   * se taisent aussi. Le rechargement de la page (tout seul ou « Réessayer ») relance tout.
   */
  freezeFarm() {
    this.renderer.setAnimationLoop(null);
    audio.setActive(false);
  }

  // ---------------------------------------------------------------- actions

  /** Vérifie qu'un soin est possible avant de lancer son mini-jeu. */
  canCare(a, action) {
    const care = CARE[action];
    const tool = missingTool(this.profile, action);
    if (tool) return { ok: false, reason: 'needTool', tool };
    if (!canAfford(this.profile, care.cost)) return { ok: false, reason: 'money' };
    if (careFull(a, action)) return { ok: false, reason: 'full' };
    if (care.tiring && a.needs.energy < 15) return { ok: false, reason: 'tired' };
    if (care.tiring && a.sick) return { ok: false, reason: 'sick' };
    if (care.tiring && a.lame) return { ok: false, reason: 'lameWork' };
    return { ok: true };
  }

  /** opts : ce que dit le mini-jeu (le pansage : opts.hooves, les pieds curés et le caillou ; voir applyCare). */
  care(a, action, quality = 1, opts = {}) {
    const care = CARE[action];
    const tool = missingTool(this.profile, action);
    if (tool) return this.ui.toast(t('r_needTool', { tool: `${TOOLS[tool].emoji} ${t(`tool_${tool}`)}` }), 5000);
    if (!canAfford(this.profile, care.cost)) return this.ui.toast(t('r_money'));
    const before = { ...a.needs };
    const stage0 = bondStage(a);
    const res = applyCare(a, action, quality, opts);
    // 🎂 Le jour de votre anniversaire, sa première friandise lui fait encore plus plaisir (une seule : pas plus de sucre).
    if (res.ok && action === 'treat' && a.annivDay === this.day && a.annivTreat !== this.day) {
      a.annivTreat = this.day;
      a.needs.affection = Math.min(100, (a.needs.affection ?? 50) + 15);
      this.entities.get(a.id)?.emit('🎂', 3);
    }
    if (res.ok) this.ui.showDeltas(a, before);
    if (!res.ok) return this.ui.toast(ta(`r_${res.reason}`, a));
    if (res.unlame) this.ui.toast(t('unlame', { name: a.name, g: a.sex }), 6000);
    // Beaucoup trop de granulés (la ration, src/ui/minigames/ration.js) : une fois sur deux, les coliques.
    if (action === 'feed' && opts.colic && a.species === 'horse' && !a.sick && Math.random() < 0.5) {
      a.sick = 'belly';
      this.entities.get(a.id)?.emit('🤢', 3);
      this.ui.toast(t('colicSick', { name: a.name, g: a.sex }), 7000, { rank: 'alert' });
    }
    // Ferrer : les fers neufs (carnet de santé) ; il avait perdu un fer : il ne boite plus.
    if (action === 'shoe' && a.species === 'horse') {
      const lostShoe = a.lame?.cause === 'shoe';
      noteHealth(a, 'farrier', this.day);
      if (lostShoe) this.ui.toast(t('shoeFixed', { name: a.name, g: a.sex }), 5000);
    }
    spend(this.profile, care.cost);
    addStat(this.profile, action);
    addStat(this.profile, 'cares'); // (🎯 le défi du jour « fais 5 soins » : src/sim/dailyChallenges.js)
    // (l'histoire de ton premier cheval, sa journée, les Galops : tes chevaux, pas ceux qu'on te confie)
    if (a.species === 'horse' && !a.client && !a.guest) {
      addStat(this.profile, `horse_${action}`);
      this.markHorseDay(a, action);
    }
    this.bondNews(a, stage0);
    // 🔍 Le mini-jeu a trouvé son coin préféré ou sa friandise préférée (opts.quirk) : la première fois, on le note.
    if (opts.quirk && discoverQuirk(a, opts.quirk)) this.quirkFound(a, opts.quirk);
    // 🍐 Les friandises qu'il a goûtées ou refusées (opts.tastes) : tu sais maintenant s'il les aime (dans sa fiche).
    this.tastesFound(a, opts.tastes ?? []);
    this.xp('care');
    this.entities.get(a.id)?.emit(careEmoji(action, a));
    this.ui.refresh();
    this.emit('care', { a, action, quality });
    return { ...res, quality }; // (la qualité du mini-jeu : le bain du concours en a besoin, src/ui/beauty.js)
  }

  trick(a, trickId) {
    if (a.client) return this.ui.toast(t('cl_notYours', { name: a.name, g: a.sex })); // animal confié (src/sim/clients.js)
    const r = trainTrick(a, trickId);
    if (!r.ok) return this.ui.toast(ta(`r_${r.reason}`, a, { n: r.need }));
    const e = this.entities.get(a.id);
    this.xp(r.learned ? 'trickLearned' : 'trick');
    if (r.learned) {
      addStat(this.profile, 'tricksLearned');
      e?.emit('🎉', 5);
      this.ui.toast(t('trickLearned', { name: a.name, g: a.sex, trick: t(`trick_${trickId}`) }));
    } else if (r.success) {
      e?.emit('⭐', 2);
      this.ui.toast(t('trickSuccess', { name: a.name, g: a.sex, p: r.progress }));
    } else {
      this.ui.toast(t('trickFail', { name: a.name, g: a.sex }));
    }
    this.ui.refresh();
    return r;
  }

  buyTool(tool) {
    const r = buyTool(this.profile, tool);
    if (!r.ok) return this.ui.toast(t({ money: 'r_money', soon: 'moreSoon' }[r.reason] ?? 'alreadyOwned'));
    this.ui.toast(t('gearBought', { name: t(`tool_${tool}`) }));
    this.goalDone({ kind: 'tool', id: tool }, t(`tool_${tool}`));
    return r;
  }

  /** 🎯 On vient d'acheter l'objectif de la tirelire (src/sim/piggyBank.js) : on le fête, il s'efface. */
  goalDone(bought, label) {
    if (!goalBought(this.profile, bought)) return;
    addStat(this.profile, 'goalsReached');
    audio.ui('levelUp');
    this.ui.toast(t('goal_bought', { name: label }), 6000);
    this.ui.celebrate?.({ word: t('cel_goalDone'), big: true }); // 🎉 « Objectif atteint ! » (le mot seul : on a payé)
  }

  /**
   * ⭐ Ce qu'on donne au mini-jeu d'un soin ou d'une corvée pour la prime du travail bien fait (src/sim/wellDone.js) :
   * { key, own, stars, preview }. Le cadre (src/ui/minigames.js showEnd) y écrit les étoiles de sa carte de fin et y lit
   * la pastille « +5 🪙 » (preview) ; on paie avec wellDone, après le soin réussi.
   */
  wellDoneFor(key, own = true) {
    const wd = { key, own: !!own, stars: null };
    wd.preview = (stars) => wellDonePreview(this.profile, { stars, key, own: wd.own, day: this.day });
    return wd;
  }

  /**
   * ⭐ La prime du travail bien fait, APRÈS le soin ou la corvée réussis (wd : wellDoneFor). Les étoiles sont celles de
   * la carte de fin (wd.stars) ; pas de mini-jeu, donc pas d'étoiles : rien. ★★★ +5 🪙, ★★ +2 🪙, au plus 20 🪙 par
   * jour de jeu ; « Bravo ! » (ou « Bien joué ! ») vole avec les pièces depuis « Continuer ». Bac à sable : le mot seul.
   */
  wellDone(wd) {
    const p = this.profile;
    if (!p || !wd || !Number.isInteger(wd.stars)) return null;
    if (wd.own && wd.stars >= 2) addStat(p, 'wellDone');
    if (wd.own && wd.stars === 3) addStat(p, 'wellDone3'); // (🎯 le défi du jour « 2 soins ★★★ »)
    const r = recordWellDone(p, { stars: wd.stars, key: wd.key, own: wd.own, day: this.day });
    if (r.coins > 0) {
      earn(p, r.coins);
      audio.ui('coin');
    }
    if (r.n > 0) this.ui.celebrate?.({ word: t(wd.stars === 3 ? 'cel_bravo' : 'cel_wellDone') });
    return r;
  }

  train(a, trainingId) {
    if (a.client) return this.ui.toast(t('cl_notYours', { name: a.name, g: a.sex })); // animal confié
    const tool = missingTool(this.profile, trainingId);
    if (tool) return this.ui.toast(t('r_needTool', { tool: `${TOOLS[tool].emoji} ${t(`tool_${tool}`)}` }), 5000);
    const r = trainSkill(a, trainingId);
    if (!r.ok) return this.ui.toast(ta(`r_${r.reason}`, a, { n: r.need }));
    addStat(this.profile, 'trainings');
    this.entities.get(a.id)?.emit('💪', 2);
    this.ui.toast(t('skillGain', { name: a.name, g: a.sex, skill: t(`skill_${r.skill}`), n: r.gain }));
    this.ui.refresh();
    return r;
  }

  ride(a, bareback = false) {
    // (cheval caché en attendant son vrai modèle : on ne monte pas sur rien)
    if (this.entities.get(a.id)?.isComing) {
      this.ui.toast(t('r_horseLoading', { name: a.name }), 3000);
      return null;
    }
    const r = canRide(a);
    if (!r.ok) return this.ui.toast(ta(`r_${r.reason}`, a));
    let gear = rideGear(a, bareback);
    // Pas de filet (même avec son licol, ou sellé sans filet) : on lui met celui qui reste à la sellerie, puis on
    // monte (src/sim/gear.js). Sans filet libre, on monte avec le licol.
    const tack = tackUpForRide(this.profile, a, { home: this.isHome });
    if (tack.ok && tack.item) {
      this.entities.get(a.id)?.applyGear();
      this.ui.toast(t(GEAR[tack.item]?.type === 'halter' ? 'r_putHalterFirst' : 'actv_putBridleFirst', { name: a.name, g: a.sex }), 3000);
      gear = rideGear(a, bareback);
    }
    if (!gear.ok) return this.ui.toast(t('r_needBridle', { name: a.name, g: a.sex }), 5000);
    this.bareback = gear.bareback;
    this.player.bareback = gear.bareback;
    const e = this.entities.get(a.id);
    if (!e) return null;
    // (en selle sur un autre cheval : on en descend d'abord, sans la carte « Ta balade » qu'on ne verrait pas — on est
    // aussitôt sur l'autre — mais avec les petits mots d'avant : « Retour au calme », « Desselle-le »)
    if (this.player.mount && this.player.mount !== e) this.dismount({ card: false });
    // Pas de laisse à cheval (elle traversait les barrières) : le chien promené suit librement, comme un animal
    // qu'on emmène (il vient aussi en balade : Activities, walkers).
    for (const d of this.profile.animals) {
      if (!d.following || !d.leashed || d.location !== this.profile.place) continue;
      d.leashed = false;
      this.ui.toast(t('leashRide', { name: d.name, g: d.sex }), 5000);
    }
    e.stopRoll?.(); // (il se roulait : debout d'abord, avant de mesurer la selle)
    this.player.riderLevel = galopLevel(this.profile); // (Galops obtenus : il s'effraie moins)
    // (séance, voyage, vue de la selle : en selle tout de suite)
    const isBusy = this.activities?.starting || this.activities?.active || this.tripFlow?.active;
    this.mountRider(e, { gesture: !isBusy && this.rig?.mode !== 'first' });
    // 🐢 il vient de travailler (une leçon, une balade…) : déjà chaud, pas besoin de le réchauffer (src/sim/warmup.js)
    if ((this.profile.clock ?? 0) - (a.warmAt ?? -1e9) < WARM_FOR) this.player.session = warmSession();
    this.rideLog = newRideLog(a, this.profile.stats, this.player.session); // 🏇 (la carte en descendant)
    this.ui.updateGaitPad?.();
    addStat(this.profile, 'rides');
    this.markHorseDay(a, 'ride');
    this.remember(a, 'firstRide');
    const w = this.simWeather();
    if (w === 'rain' || w === 'storm') this.remember(a, 'firstRain');
    else if (w === 'snow') this.remember(a, 'firstSnow');
    // 🎨 en selle avec un ensemble assorti (src/sim/matchy.js) : quelques étincelles (et le défi du jour le compte)
    if (matchyOf(a, riderHelmet(this.profile)).level >= 1) {
      addStat(this.profile, 'rideMatchy');
      e.emit('✨', 2);
    }
    this.xp('ride');
    // 👒 sur la selle d'amazone : les deux jambes du même côté (src/sim/sideSaddle.js)
    const side = seatStyle(a, gear.bareback) === 'side';
    this.ui.toast(side ? t('ride_sideOn') : t(gear.bareback ? 'ridingBareback' : 'ridingHint', { name: a.name, g: a.sex }), undefined, RIDE_TIP);
    return r;
  }

  /**
   * 🏇 Ta balade, à chaque image (src/sim/rideLog.js) : le carnet d'une balade libre seulement. Pendant une activité
   * ou un voyage, qui mènent le cheval, pas de carnet ; on reste en selle après (une séance, l'arrivée d'un voyage à
   * cheval) : un carnet neuf à la première image libre, avec la détente de ce moment (src/sim/warmup.js).
   */
  tickRide(dt) {
    const pl = this.player;
    if (!pl.mount || this.activities.active || this.tripFlow.active) {
      this.rideLog = null;
      return;
    }
    this.rideLog ??= newRideLog(pl.mount.data, this.profile.stats, pl.session); // (null pour un cheval confié)
    tickRideLog(this.rideLog, pl.auto ? null : pl.gaitNow, pl.speed, dt, pl.position); // (« aller vers » : l'allure d'après sa vitesse)
  }

  /**
   * En selle sur l'entité e, toujours avec sa bombe (aussi en voyage à cheval, src/game/TrailView.js, et remis en
   * selle à l'arrivée). Mise avant de monter : setHelmet refait l'avatar (mèches rentrées), qui n'est ainsi posé en
   * selle (et ajusté au cheval, riderFit) qu'une fois. La carte « Ta balade » d'avant s'en va : cachée en selle, elle
   * revenait après une balade trop courte pour avoir la sienne, avec le temps et le cheval d'avant.
   * gesture : elle met le pied à l'étrier et passe la jambe (src/game/mountMove.js) ; sinon, déjà assise.
   */
  mountRider(e, { gesture = false } = {}) {
    closeRideCard();
    this.player.setHelmet(riderHelmet(this.profile));
    this.player.ride(e, { gesture });
    delete e.data.freshTack; // (🧰 sa selle toute neuve sert, aussi en voyage : après, il demandera qu'on la lui enlève)
  }

  /**
   * Descendre de cheval. card : false pour changer de cheval (pas de carte « Ta balade », les petits mots d'avant) ;
   * gesture : la joueuse l'a demandé, on voit le geste (src/game/mountMove.js) ; le jeu, lui, descend tout de suite.
   */
  dismount({ card = true, gesture = false } = {}) {
    this.freeJumps?.cancel(); // (en plein saut : droit d'abord)
    const e = this.player.mount;
    const log = this.rideLog; // 🏇 ta balade
    this.rideLog = null;
    if (log) addStat(this.profile, 'rideMeters', Math.round(log.dist)); // (projet d'écurie)
    const worked = !!this.player.cantered; // (il a galopé : de retour au pré, il ira se rouler)
    // 🐢 Le retour au calme (src/sim/warmup.js) : il a galopé, puis marché un moment au pas avant qu'on descende ?
    const calm = e && this.player.gaitEnabled !== false && !this.tripFlow?.active ? dismountVerdict(this.player.session) : null;
    if (e && this.player.session?.started) e.data.warmAt = this.profile.clock ?? 0; // (encore chaud un moment)
    this.player.dismount({ gesture: gesture && this.rig.mode !== 'first' });
    if (e && gesture) this.afterRide.start(e, this.player.position);
    // 🏇 Ta balade (src/sim/rideLog.js) : une balade libre d'au moins 40 s, la carte dit tout (à la place des petits mots)
    const h = e?.data;
    const rep = card && log && h && this.player.gaitEnabled !== false && !this.tripFlow?.active && !this.activities?.starting && this.profile.tutorial?.done !== false
      ? rideReport(log, { a: h, stats: this.profile.stats, session: this.player.session, postBest: this.player.posting?.best, verdict: calm, left: dayLeft(h, this.day, this.hour), worked, saddled: !!h.gear?.saddle })
      : null;
    if (calm && e.data.species === 'horse') {
      const a = e.data;
      if (calm === 'cooled') {
        const s0 = bondStage(a);
        a.bond = Math.min(100, (a.bond ?? 0) + WARMUP.coolBond);
        a.needs.affection = Math.min(100, (a.needs.affection ?? 50) + WARMUP.coolAffection);
        if (!a.client && !a.guest) addStat(this.profile, 'cooldowns');
        this.remember(a, 'firstCool');
        e.emit('😌', 2);
        this.bondNews(a, s0);
      }
      if (!rep?.show) this.ui.toast(t(`ride_${calm}`, { name: a.name, g: a.sex }), 6000);
    }
    if (e && worked) {
      e.rollSoon = true;
      // (sellé, il attend qu'on lui enlève sa selle pour aller se rouler : on le dit une fois)
      if (e.data.gear?.saddle && !rep?.show) this.ui.toast(t('ride_unsaddle', { name: e.data.name, g: e.data.sex }), 5000);
    }
    this.ui.updateGaitPad?.();
    if (rep?.show) showRideCard(this.ui, rep, h); // (après : plus « en selle », la carte se montre et ses barres se remplissent)
  }

  /** L'allure du cheval qu'on monte ; isChosen : choisie au bouton ou au clavier (0 1 2 3), il la tient. */
  setRideGait(g, { isChosen = false } = {}) {
    const pl = this.player;
    if (!pl.mount) return;
    pl.setGait(g, { isChosen });
    this.ui.updateGaitPad?.();
  }

  /** Laisses : souples, de sa main au collier (models/softLeash.js) ; le chien qui tire entraîne le joueur. */
  updateLeashes(entities) {
    this.leashLines = this.leashLines ?? new Map();
    let pull = null;
    const seen = new Set();
    for (const e of entities) {
      if (!(e.data.following && e.data.leashed && canLeash(e.data))) continue;
      if (e.careHold) continue; // (🛍️ il essaie un panier ou un jouet : détaché un moment)
      seen.add(e.data.id);
      let leash = this.leashLines.get(e.data.id);
      if (!leash) this.leashLines.set(e.data.id, leash = new SoftLeash(this.scene));
      // (de la main du côté du chien à l'anneau du collier, qui suit l'encolure ; elle pend d'après la longueur de la laisse)
      this.player.avatar.hands[(e.heelSlot?.left ?? 1) > 0 ? 0 : 1].getWorldPosition(LEASH_HAND);
      if (e.model.leashPoint) e.model.leashPoint.getWorldPosition(LEASH_NECK);
      else LEASH_NECK.copy(e.position).setY(e.position.y + (e.model.y0 + e.data.look.bodyR) * e.scale);
      leash.hold(LEASH_HAND, LEASH_NECK, LEASH_LEN, this.player.position.y);
      if (e.leashPull > 0) pull = { x: e.leashDir.x * e.leashPull, z: e.leashDir.z * e.leashPull };
    }
    for (const [id, leash] of this.leashLines) {
      if (seen.has(id)) continue;
      leash.dispose();
      this.leashLines.delete(id);
    }
    this.player.pull = this.town?.active ? null : pull; // (🏘️ plusieurs chiens en ville : aucun ne l'entraîne)
  }

  /**
   * Une activité commence (parcours, dressage, agility…) : les animaux qui nous suivent (sauf ceux de l'activité,
   * keep : leurs identifiants) restent là où ils sont. Le chien promené restait au bout de sa laisse, dehors,
   * la laisse à travers la barrière de la carrière.
   */
  stopFollowers(keep = []) {
    const list = this.profile.animals.filter((a) => !keep.includes(a.id) && a.following && a.location === this.profile.place);
    if (list.length === 1) {
      const a = list[0];
      this.ui.toast(t(a.leashed ? 'leashDropped' : 'staying', { name: a.name, g: a.sex }), 5000);
    } else if (list.length) this.ui.toast(t('followersWait', { names: list.map((a) => a.name).join(', ') }), 5000);
    for (const a of list) {
      a.following = false;
      a.leashed = false;
    }
  }

  /** Promener un chien en laisse (collier + laisse). */
  toggleLeash(a) {
    if (!a.following || !a.leashed) {
      if (!canLeash(a)) return this.ui.toast(t('r_needLeash', { name: a.name, g: a.sex }), 5000);
      a.following = true;
      // Déjà à cheval : pas de laisse non plus (comme en montant, ride) ; le chien suit librement.
      if (this.player.mount) {
        a.leashed = false;
        return this.ui.toast(t('leashRide', { name: a.name, g: a.sex }), 5000);
      }
      a.leashed = true;
      this.ui.toast(t('leashOn', { name: a.name, g: a.sex }));
    } else {
      a.following = false;
      a.leashed = false;
      this.ui.toast(t('leashOff', { name: a.name, g: a.sex }));
    }
  }

  toggleFollow(a) {
    a.leashed = false;
    if (!a.following) {
      const lead = canLead(a);
      if (!lead.ok) return this.ui.toast(t('r_needHalter', { name: a.name, g: a.sex }), 5000);
      const full = this.leading.refusal(a); // 🐴 un cheval en main à pied, deux de plus à cheval
      if (full) return this.ui.toast(full, 5000);
    }
    const wasLed = isLedInHand(a);
    a.following = !a.following;
    let said = t(a.following ? 'following' : 'staying', { name: a.name, g: a.sex });
    if (isLedInHand(a)) said = this.leading.takenText(a);
    else if (wasLed) said = t('lead_off', { name: a.name, g: a.sex });
    this.ui.toast(said);
    if (a.following) addStat(this.profile, 'walks');
  }

  /** ⬆️ Le bouton du trot enlevé est là : en balade libre, en selle (étriers), au trot. */
  canPostTrot() {
    const pl = this.player;
    return !!pl.mount && pl.gaitEnabled !== false && !pl.auto && !this.activities.active && !this.tripFlow?.active
      && !!pl.canPost && pl.gaitNow === 'trot' && pl.speed > 0.3;
  }

  /** ⬆️ Tu te lèves (bouton ou Espace) : au temps fort, la série monte ; trop tôt ou trop tard, elle repart à zéro. */
  postTrot() {
    const pl = this.player;
    if (!pl.posting || !pl.mount) return null;
    const r = tapPost(pl.posting, pl.stride ?? 0);
    this.ui.postFeedback?.(r);
    audio.ui(r.ok ? 'tap' : 'cancel'); // (un « toc » au bon temps)
    if (r.ok && postMilestone(pl.posting)) {
      addStat(this.profile, 'risingTrot'); // (Galop 2)
      this.ui.toast(t('post_great', { name: pl.mount.data.name, g: pl.mount.data.sex }), 5000);
    }
    return r;
  }

  /**
   * 🤚 Le bouton « Bravo ! » / « Rassure-le » est là : en balade libre, quelques secondes (src/sim/praise.js). Pas en
   * pleine série de trot enlevé : ⬆️ (et Espace) garde sa place, la série ne casse pas.
   */
  canPraise() {
    const pl = this.player;
    return !!pl?.mount && pl.gaitEnabled !== false && !pl.postingNow && !this.activities.active && !this.tripFlow?.active
      && canPraise(pl.praise, pl.mount.time);
  }

  /**
   * 🤚 Touché (bouton ou Espace) : la main gratte le garrot, des 💕 (💖 si c'est son coin préféré). Après un écart de sa
   * peur à lui (connue) : elle recule, et la cinquième fois, elle s'en va (src/sim/horseQuirks.js calmFear).
   */
  praiseHorse() {
    if (!this.canPraise()) return null;
    const pl = this.player;
    const e = pl.mount;
    const a = e.data;
    const s0 = bondStage(a);
    const r = doPraise(pl.praise, a, e.time, this.day);
    if (!r.ok) return null;
    pl.careGesture('pet', e, { withers: true });
    e.emit(r.fav ? '💖' : '💕', 3);
    audio.animal('horse', 'happy', a.id);
    addStat(this.profile, 'praises');
    pl.praised(r.why);
    const p = { name: a.name, g: a.sex };
    if (r.why === 'spook') {
      const f = calmFear(a, pl.spookCause);
      const what = t(`qk_fear${pl.spookCause}`);
      if (f === 'gone') {
        a.bond = Math.min(100, (a.bond ?? 0) + 3);
        this.remember(a, 'fearGone');
        this.ui.toast(t('pr_fearGone', { ...p, what }), 6000);
      } else if (f === 'progress') this.ui.toast(t('pr_fearStep', { ...p, what, n: a.fearCalm, total: FEAR_CALM }), 4500);
      else this.ui.toast(t('pr_calm', p), 3500);
    } else if (!this.profile.praiseTip) {
      this.profile.praiseTip = true;
      this.ui.toast(t('pr_tip', p), 6000);
    } else if (r.fav) this.ui.toast(t('pr_fav', p), 2500);
    this.bondNews(a, s0);
    return r;
  }

  /**
   * 📣 Appeler ton cheval (src/sim/horseCall.js) : il lève la tête et hennit ; s'il te fait assez confiance, il
   * vient vers toi au trot (le lien grandit un peu), sinon il te regarde et reste là.
   */
  callHorse(a) {
    if (this.blockedByPause()) return null;
    const e = this.entities.get(a.id);
    if (!e || a.location !== this.profile.place || this.player.mount === e) return null;
    const pp = this.player.position;
    const dist = Math.hypot(e.position.x - pp.x, e.position.z - pp.z);
    const p0 = { name: a.name, g: a.sex };
    // (il te suit déjà : il faut d'abord lui dire de rester, puis s'éloigner)
    if (a.following) {
      this.ui.toast(t('call_following', p0), 5000);
      return 'following';
    }
    // (il arrive déjà : rappeler ne compte pas une deuxième fois)
    if (e.comeTrot && e.state === 'walk' && dist >= CALL.near) {
      this.ui.toast(t('call_coming', p0), 4000);
      return 'coming';
    }
    const busy = e.ridden || e.scripted || e.herdCtrl || e.posing || a.following;
    const answer = busy ? 'near' : answerCall(a, { dist, sleeping: e.sleeping });
    const p = { name: a.name, g: a.sex };
    addStat(this.profile, 'horse_call');
    if (answer === 'come' && e.comeTo(pp, dist, true)) {
      e.speak('happy', dist);
      e.emit('❗', 1.5);
      const s0 = bondStage(a);
      const grew = cameWhenCalled(a, this.day);
      this.bondNews(a, s0);
      this.remember(a, 'firstCall');
      this.ui.toast(t(grew ? 'call_comeBond' : 'call_come', p), 5000);
      addStat(this.profile, 'horse_came');
      return 'come';
    }
    if (answer === 'look' || answer === 'box') {
      e.speak(null, dist);
      e.lookAtPlayer(6);
      e.emit('👀', 2);
    } else if (answer === 'pain') e.speak('sad', dist);
    this.ui.toast(t(`call_${answer}`, p), 5000);
    return answer;
  }

  callHere(a) {
    const e = this.entities.get(a.id);
    if (!e) return;
    const p = this.player.position;
    e.position.set(p.x + Math.sin(this.player.heading) * 2, 0, p.z + Math.cos(this.player.heading) * 2);
    this.world.resolveCollisions(e.position, e.radius * 0.6, { small: e.small, from: p }); // (de ton côté du mur)
    e.snap();
  }

  rename(a, name) {
    a.name = name.trim().slice(0, 20) || a.name;
    this.entities.get(a.id)?.rename();
  }

  adopt(candidate, name, price = adoptionPrice(candidate), from = 'refuge') {
    if (!spend(this.profile, price)) return this.ui.toast(t('r_money'));
    // paid : ce qu'il a coûté (0 au refuge : il ne se revendra pas, src/sim/sale.js)
    const a = { ...candidate, name: name?.trim() || candidate.name, location: this.profile.place, paid: price };
    if (candidate.adoptKey) this.profile.adoptedKeys.push(candidate.adoptKey);
    delete a.adoptKey;
    this.profile.animals.push(a);
    if (a.species === 'horse') delete this.profile.starter; // (le premier cheval est choisi : src/sim/starterHorses.js)
    addStat(this.profile, 'adopted');
    this.remember(a, 'arrived');
    this.xp('adopt');
    // Le premier cheval reçoit tout de suite le licol offert (à sa taille : un poney ou un cheval de trait aussi ; sa
    // selle et son filet l'attendent à la sellerie), le premier chien son collier et sa laisse (src/sim/gear.js).
    starterTack(this.profile, a, { home: this.isHome });
    const door = a.pos ? null : this.world.interactables.find((i) => i.kind === from) ?? this.world.interactables.find((i) => i.kind === 'refuge');
    const e = this.spawnEntity(a, door);
    e.emit('❤️', 5);
    this.ui.toast(t('adopted', { name: a.name, g: a.sex }));
    this.save();
    this.emit('adopted', a);
    return a;
  }

  /** Acheter un animal choisi à l'animalerie (ou à l'élevage en voyage). */
  buyAnimal(cfg, name) {
    // (une espèce pas encore proposée ne s'achète pas, même depuis une vieille fenêtre restée ouverte)
    if (!isOffered(cfg.species)) {
      this.ui.toast(t('moreSoon'));
      return null;
    }
    const price = animalPrice({ ...cfg, look: cfg.cross }, cfg.stage); // (cross : l'apparence d'un croisé, src/ui/crossPicker.js)
    const a = createAnimal({
      species: cfg.species, breed: cfg.breed, colorIndex: cfg.colorIndex, sex: cfg.sex, cross: cfg.cross,
      ageDays: stageAgeDays(cfg.species, cfg.stage), name: name?.trim() || undefined, location: this.profile.place, day: this.day,
      seed: cfg.seed, // (la graine de l'aperçu de l'animalerie : mêmes marques blanches)
    });
    const out = this.adopt(a, name, price, this.isHome ? 'petshop' : 'refuge');
    if (out && !cfg.cross) this.goalDone({ kind: 'animal', species: cfg.species, breed: cfg.breed }, L(SPECIES[cfg.species].breeds.find((b) => b.id === cfg.breed)?.name));
    return out;
  }

  /** 📷 L'animal du joueur, fait d'après sa photo (src/ui/photoPet.js) : il est à lui, il vient gratuitement. */
  welcomePet({ species, look, sex, stage }, name) {
    if (!isOffered(species)) return null;
    const a = createAnimal({
      species, cross: look, sex, ageDays: stageAgeDays(species, stage), location: this.profile.place, day: this.day,
      avoidNames: namesInUse(this.profile),
    });
    const pet = this.adopt({ ...a, isRealPet: true }, name, 0, 'petshop');
    if (pet) this.petWelcome.start(pet);
    return pet;
  }

  /** 📷 On a corrigé les taches ou la couleur de son vrai animal : il change sur place. */
  repaintPet(a, look) {
    a.look = look;
    const e = this.entities.get(a.id);
    e?.rebuildModel();
    e?.emit('💛', 3);
    this.save();
    this.ui.refresh();
  }

  /** Soins faits soi-même avec la trousse (sans vétérinaire, gratuit). */
  selfCare(a) {
    const wasSick = !!a.sick;
    if (wasSick) cure(a, this.day);
    else checkup(a, this.day);
    addStat(this.profile, 'vet');
    this.xp('vet');
    this.entities.get(a.id)?.emit('💚', 4);
    this.ui.refresh();
  }

  /** a : l'animal soigné (🆘 en Hardcore, le vétérinaire d'urgence est gratuit). */
  vetCost(atClinic, a = null) {
    if (emergencyVetFree(this.profile, a)) return 0;
    return atClinic ? VET_COST.clinic : VET_COST.home;
  }

  vetDone(a, atClinic) {
    spend(this.profile, this.vetCost(atClinic, a));
    const wasSick = !!a.sick;
    if (wasSick) cure(a, this.day);
    else checkup(a, this.day);
    addStat(this.profile, 'vet');
    this.xp('vet');
    this.entities.get(a.id)?.emit('💚', 4);
    this.ui.toast(t(wasSick ? 'vetCured' : 'vetCheckupDone', { name: a.name, g: a.sex }));
    emergencyVetDone(this, a); // 🆘
    this.remember(a, 'firstVet');
    // Le cheval : vaccins et dents contrôlés à chaque visite (carnet de santé).
    if (a.species === 'horse' && noteHealth(a, 'vaccine', this.day) && noteHealth(a, 'teeth', this.day)) {
      this.ui.toast(t('vetHorsePlan', { name: a.name, g: a.sex }), 5000);
    }
    this.ui.refresh();
  }

  sleep() {
    const h = this.hour;
    if (h >= 7 && h < 19) return this.ui.toast(t('why_notTired', { h: fmtHour(19) })); // on dort de 19 h à 7 h
    if (skipBlocked(this)) return; // 🆘
    const hours = h < 7 ? 7 - h : 31 - h;
    this.advanceTime(hours, { sleeping: true });
    for (const a of this.animalsHere()) a.needs.energy = Math.max(a.needs.energy, 90);
    this.ui.toast(t('sleepDone'), 4000);
    this.save();
  }

  doJob(job) {
    // 🏡 Les voisins sont à la maison : en voyage, pas de petit boulot (le compteur 🪙 ouvre les boulots partout).
    // jobBlock ne change pas : c'est une garde en plus, avant lui.
    if (!this.isHome) return this.ui.toast(t('job_why_away'), 4000);
    if (skipBlocked(this)) return; // 🆘 un animal va très mal (Hardcore)
    const why = jobBlock(this.profile, job, this.day, this.hour);
    if (why) return this.ui.toast(t(`job_why_${why}`, { from: fmtHour(JOB_HOURS.from), to: fmtHour(JOB_HOURS.to) }), 4000);
    const p = this.profile;
    const day = this.day;
    // 🐷 Ce qu'il rapporte : sa paie, le bonus de série (premier boulot du jour) et celui de la journée complète.
    const pay = jobPayout(p, job, day, availableJobs(p));
    if (p.jobsToday?.day !== day) p.jobsToday = { day, done: [] };
    p.jobsToday.done.push(job.id);
    recordJob(p, day);
    this.advanceTime(job.hours);
    earn(p, pay.total);
    audio.ui('coin');
    addStat(p, 'jobs');
    // Les messages d'abord : « 🎯 Tu as assez ! » (src/ui/piggy.js, au rafraîchissement) vient après eux, en dernier,
    // et reste visible au téléphone quand le panneau est ouvert (style.css : seuls les deux derniers s'affichent).
    if (isSandbox(p)) this.ui.toast(t('jobDone', { n: job.pay }));
    else {
      this.ui.toast(t('jobDone', { n: pay.total }) + (pay.streak ? ` ${t('job_streakGain', { n: pay.streak, days: pay.n })}` : ''), 4500);
      if (pay.full) this.ui.toast(t('job_fullGain', { n: pay.full }), 5000);
    }
    // 🎉 Tout de suite : « Bravo ! » (ou « 🔥 3 jours de suite ! », « Journée complète ! ») part du boulot touché et
    // accompagne les pièces jusqu'au compteur (src/ui/piggy.js : celebrate, qui rafraîchit l'écran).
    const cheer = jobCheer(pay);
    this.ui.celebrate({ word: t(cheer.key, cheer), big: cheer.big });
  }

  // ---------------------------------------------------------------- ferme

  wantedEquipment(a) {
    if (a.stalled && this.interiors.stallOf(a)) return null; // au box, on ne va pas au paddock boire
    const eq = wantedEquipment(this.profile, a, this.profile.place);
    return eq ? this.equipment.find((q) => q.eq.id === eq.id) ?? null : null;
  }

  animalUsedEquipment(entity, entry) {
    if (!entry) return;
    const r = useEquipment(this.profile, entity.data, entry.eq);
    if (r.ok) entity.emit(r.need === 'hunger' && entity.data.species === 'horse' ? '🌾' : USE_EMOJI[r.need] ?? '❤️', 2);
  }

  socialMoment(entity, kind) {
    socialMoment(entity.data, kind);
    entity.emit({ play: '⚽', groom: '💕', nurse: '🍼' }[kind], 1);
  }

  /**
   * Ajoute un élevage à la ferme (src/sim/farmKinds.js) : ses animaux sont proposés, ses bâtiments arrivent
   * (le lieu est reconstruit, sans bouger le joueur). Rien n'est perdu.
   */
  addFarmKind(id) {
    // (le poulailler offert avec les poules : à la première place libre de la maison)
    const coopSpot = this.isHome ? COOP_SPOTS.find((c) => this.structures.validate('coop', c.x, c.z, c.rot).ok) : null;
    const r = addFarmKind(this.profile, id, { coopSpot });
    if (!r.ok) return r;
    syncFarmKinds(this.profile);
    this.structures.reloadPlace();
    this.ui.toast(t('fk_added', { name: t(`fk_${id}`) }), 5000);
    this.ui.buildHud();
    this.ui.refresh();
    return r;
  }

  buyEquipment(type) {
    if (!this.isUnlocked(type)) return this.ui.toast(t('lockedLevel', { n: this.unlockLevel(type) }));
    const r = buyEquipment(this.profile, type, this.profile.place);
    if (!r.ok) return this.ui.toast(t({ money: 'r_money', soon: 'moreSoon' }[r.reason] ?? 'alreadyOwned'));
    this.spawnEquipment(r.equipment);
    addStat(this.profile, 'equipment');
    this.ui.toast(t('equipmentBought', { name: t(`eq_${type}`) }));
    this.save();
    return r;
  }

  refillEquipment(eq) {
    const r = refillEquipment(this.profile, eq);
    if (!r.ok) return this.ui.toast(t(r.reason === 'money' ? 'r_money' : 'alreadyFull'));
    this.ui.toast(t('refilled', { name: t(`eq_${eq.type}`) }));
    return r;
  }

  hire(type) {
    if (!this.isUnlocked(type)) return this.ui.toast(t('lockedLevel', { n: this.unlockLevel(type) }));
    const r = hireHelper(this.profile, type, this.profile.place);
    if (!r.ok) return this.ui.toast(t(r.reason === 'soon' ? 'moreSoon' : 'alreadyHired'));
    this.helpers.set(r.helper.id, new HelperEntity(r.helper, this.world, this.scene));
    addStat(this.profile, 'hired');
    this.ui.toast(t('hired', { name: r.helper.name, g: r.helper.sex, job: t(`helper_${type}`, { g: r.helper.sex }) }));
    this.save();
    return r;
  }

  fire(helperId) {
    this.helpers.get(helperId)?.dispose();
    this.helpers.delete(helperId);
    fireHelper(this.profile, helperId);
    this.save();
  }

  taskPosition(task) {
    if (task.droppingId) {
      const m = this.droppingMeshes.get(task.droppingId);
      return m ? m.position : null;
    }
    if (task.animalId) {
      const e = this.entities.get(task.animalId);
      return e ? e.position : null;
    }
    if (task.equipmentId) return this.equipment.find((q) => q.eq.id === task.equipmentId)?.pos ?? null;
    return null;
  }

  helperDone(helper, task) {
    if (!task) return;
    const r = doHelperTask(this.profile, task, this.animalsHere(), helper.data);
    if (!r.ok) return;
    // L'aide gagne de l'expérience (et se fatigue un peu).
    tireHelper(helper.data);
    const up = addHelperXp(helper.data, 5);
    if (up.levelUp) {
      helper.refreshTag();
      this.ui.toast(t('helperLevelUp', { name: helper.data.name, g: helper.data.sex, n: up.level }), 5000);
    }
    if (r.scooped) {
      this.removeDroppingMeshes([r.scooped]);
      return;
    }
    const e = task.animalId && this.entities.get(task.animalId);
    if (e) e.emit(task.kind === 'cure' ? '💚' : task.kind === 'product' ? '🪣' : '❤️', 2);
    if (task.kind === 'product') this.ui.toast(t(`collected_${r.product}`, { name: helper.data.name, g: helper.data.sex, n: r.earned }));
  }

  collect(a) {
    const r = collectProduct(this.profile, a);
    if (!r.ok) return this.ui.toast(ta(`r_${r.reason}`, a));
    const e = this.entities.get(a.id);
    e?.emit(r.product === 'wool' ? '🧶' : '🥛', 3);
    // La joueuse fait le geste : la main aux trayons pour traire (vache, chèvre : Player.milkAtUdder), la tonte au flanc
    // (rien ne l'appelait : elle restait les bras ballants pendant que la mamelle se vidait).
    this.player?.careGesture?.(SPECIES[a.species]?.product?.action ?? (r.product === 'wool' ? 'shear' : 'milk'), e);
    audio.ui('coin');
    this.xp('collect');
    this.ui.toast(t(`got_${r.product}`, { name: a.name, g: a.sex, n: r.earned }));
    this.ui.refresh();
    return r;
  }

  /** Qui peut conduire le troupeau ici : un chien de troupeau, sinon le berger. */
  herder() {
    const dogs = [...this.entities.values()].filter((e) => e.data.role === 'herder' && !e.ridden);
    const dog = dogs.find((e) => !e.data.housed) ?? dogs[0]; // de préférence un chien qui n'est pas rangé pour la nuit
    if (dog) return dog;
    return [...this.helpers.values()].find((h) => h.def.herds) ?? null;
  }

  startHerding(dest, pusher = this.herder()) {
    if (!pusher) return this.ui.toast(t('noHerder'));
    if (!this.herding.start(dest, pusher)) return this.ui.toast(t('noFlock'));
    this.ui.toast(t(dest === 'pen' ? 'herdingIn' : 'herdingOut', { name: pusher.data.name, g: pusher.data.sex }));
    return true;
  }

  herdingDone(dest, pusher) {
    addStat(this.profile, 'herds');
    this.xp('herd');
    if (pusher.data.skills) {
      pusher.data.skills.herding = Math.min(100, (pusher.data.skills.herding ?? 0) + 2);
      socialMoment(pusher.data, 'play');
      pusher.emit('⭐', 2);
    }
    this.ui.toast(t(dest === 'pen' ? 'herdedIn' : 'herdedOut'), 4000);
  }

  autoHerd() {
    const p = this.profile;
    if (!p.farm?.autoHerd || this.herding.active) return;
    const h = this.hour;
    const slot = h >= 20 || h < 8 ? 'pen' : 'field';
    const key = `${this.day}-${slot}`;
    if (p.farm.lastHerd === key) return;
    if (h < 8 && slot === 'pen' && p.farm.lastHerd === `${this.day - 1}-pen`) return;
    const flock = [...this.entities.values()].filter((e) => e.sp.livestock && !e.customHome);
    if (!flock.length) return;
    const pusher = this.herder();
    if (!pusher) return;
    if (flock.every((e) => (e.data.zone ?? 'pen') === slot)) {
      p.farm.lastHerd = key;
      return;
    }
    p.farm.lastHerd = key;
    this.startHerding(slot, pusher);
  }

  setHerder(a, on) {
    for (const x of this.profile.animals) if (x.role === 'herder' && x.location === a.location) delete x.role;
    if (on) a.role = 'herder';
    this.ui.toast(t(on ? 'herderOn' : 'herderOff', { name: a.name, g: a.sex }));
  }

  equipmentHere() {
    return this.equipment;
  }

  equipmentStock(eq) {
    return hasStock(this.profile, eq);
  }

  travelOptions(destId, travelers) {
    const horseOk = travelers.some((a) => a.species === 'horse' && canRide(a).ok);
    return Object.keys(TRAVEL_MODES).map((mode) => ({
      mode, ...checkTravel(this.profile.place, destId, mode, travelers, horseOk),
    }));
  }

  /**
   * Change de lieu. opts.trip : voyage réaliste déjà fait par TripFlow (sim/trip.js) :
   * le coût, le temps qui passe et les besoins pendant le trajet ont déjà été comptés.
   */
  travel(destId, mode, travelerIds, opts = {}) {
    const p = this.profile;
    const done = !!opts.trip;
    const travelers = this.animalsHere().filter((a) => travelerIds.includes(a.id));
    const horse = travelers.find((a) => a.species === 'horse' && canRide(a).ok);
    const check = checkTravel(p.place, destId, mode, travelers, done || !!horse);
    if (!check.ok) return this.ui.toast(t(`tr_${check.reason}`));
    if (!done && !spend(p, check.cost)) return this.ui.toast(t('r_money'));

    // Pendant le voyage on fait des pauses : les besoins baissent moins vite.
    const hours = check.hours;
    if (!done) p.clock += hours * 60;
    const rules = simRules(p, this.day);
    for (const a of travelers) {
      const events = done ? [] : tickAnimal(a, hours * 0.25, { moving: true, ridden: mode === 'horse' && a === horse, rules, skipped: true });
      if (!done) a.ageDays += (hours * 0.75) / 24;
      a.location = destId;
      a.following = true;
      delete a.pos;
      if (events.includes('died') && deathAllowed(this)) this.animalDied(a);
      else if (!vitalEvents(this, a, events) && events.includes('sick')) this.ui.toast(t('gotSick', { name: a.name, g: a.sex }), 6000, { rank: 'alert' }); // (🌱/🔥)
    }
    for (const a of travelers) if (a.species === 'horse') this.remember(a, 'firstTrip'); // 📸 (à cheval, en van…)
    p.place = destId;
    if (!p.visited.includes(destId)) p.visited.push(destId);
    addStat(p, 'travels');
    this.xp('travel');
    if (mode === 'horse') addStat(p, 'horseTravels');
    this.loadPlace(destId);
    if (mode === 'horse' && horse && this.entities.get(horse.id)) {
      this.mountRider(this.entities.get(horse.id)); // (avec sa bombe)
      // 🐢 (des heures de route sous toi : il est chaud, la balade qui suit ne redemande pas de l'échauffer)
      horse.warmAt = p.clock ?? 0;
      this.player.session = workedSession();
    }
    const def = PLACES[destId];
    this.ui.toast(t('arrived', { flag: def.flag, place: L(def.name) }), 5000);
    this.save();
    return check;
  }

  /** 🏘️ En ville avec ces animaux, et retour à la ferme (src/game/town/Town.js). */
  goToTown(ids) {
    this.town.arrive(ids);
  }

  leaveTown() {
    this.town.leave();
  }

  hud() {
    const p = this.profile;
    return {
      name: p.name,
      money: p.mode === 'sandbox' ? null : p.money,
      day: this.day,
      clock: p.clock,
      place: this.placeDef,
      isHome: this.isHome,
      weather: this.weather,
      temperature: this.temperature,
      season: this.season,
      level: this.level,
      levelProgress: (() => {
        const xp = p.xp ?? 0;
        const lv = levelOf(xp);
        const a = 25 * lv * (lv - 1);
        const b = 25 * (lv + 1) * lv;
        return (xp - a) / (b - a);
      })(),
    };
  }
}

/** Valeur du stockage local, null si absente ou si le stockage est indisponible. */
function readItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export { SPECIES };
