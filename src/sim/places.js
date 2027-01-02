// Les lieux du monde, leur climat, et les règles de voyage.

import { pickWeighted, seeded } from './rng.js';

// weather : poids de chaque météo par saison.
// temp : température moyenne à midi par saison (°C).
// far : ce qui change aux collines du lointain (models/farHills.js : PLAIN). arrival : où l'on descend du van, et vers où
// l'on regarde (turn : cap, 0 au sud) : face à ce qui fait le pays.
export const PLACES = {
  maison: {
    id: 'maison', flag: '🇫🇷', lat: 49.2, lon: 0.4, landmass: 'europe', biome: 'countryside', country: 'fr',
    name: { fr: 'Normandie', en: 'Normandy' }, region: { fr: 'Normandie, France', en: 'Normandy, France' },
    climate: { fr: 'Doux et souvent pluvieux, de grands prés verts.', en: 'Mild and often rainy, big green meadows.' },
    hills: 1, trees: 'bocage', treeCount: 140,
    temp: { spring: 14, summer: 23, autumn: 14, winter: 5 },
    weather: {
      spring: { clear: 4, cloudy: 3, rain: 3 }, summer: { clear: 6, cloudy: 2, rain: 1, storm: 1 },
      autumn: { clear: 2, cloudy: 3, rain: 4, fog: 2 }, winter: { clear: 2, cloudy: 3, rain: 3, snow: 1, fog: 2 },
    },
  },
  bretagne: {
    id: 'bretagne', flag: '🇫🇷', lat: 48.3, lon: -4.5, landmass: 'europe', biome: 'beach', country: 'fr',
    climate: { fr: 'Au bord de la mer, du vent et de la pluie.', en: 'By the sea, windy and rainy.' },
    name: { fr: 'Plage de Bretagne', en: 'Brittany beach' }, region: { fr: 'Bretagne, France', en: 'Brittany, France' },
    hills: 0.6, trees: 'coast', treeCount: 60, sea: true,
    arrival: { x: 37, z: 6, turn: 1.85 }, // (en haut de la plage, face à la mer et au phare)
    temp: { spring: 13, summer: 21, autumn: 14, winter: 8 },
    weather: {
      spring: { clear: 3, cloudy: 3, rain: 4 }, summer: { clear: 6, cloudy: 3, rain: 2 },
      autumn: { clear: 2, cloudy: 3, rain: 5, storm: 1 }, winter: { clear: 1, cloudy: 3, rain: 5, storm: 2, fog: 1 },
    },
  },
  alpes: {
    id: 'alpes', flag: '🇨🇭', lat: 46.0, lon: 7.75, landmass: 'europe', biome: 'mountain', country: 'ch',
    climate: { fr: 'En montagne : beaucoup de neige l\'hiver.', en: 'In the mountains: lots of snow in winter.' },
    name: { fr: 'Alpes suisses', en: 'Swiss Alps' }, region: { fr: 'Valais, Suisse', en: 'Valais, Switzerland' },
    hills: 2.4, trees: 'alpine', treeCount: 160, mountains: true, range: 'alps',
    arrival: { x: 23, z: -21, turn: 3 },
    temp: { spring: 8, summer: 18, autumn: 9, winter: -4 },
    weather: {
      spring: { clear: 4, cloudy: 3, rain: 2, snow: 1 }, summer: { clear: 6, cloudy: 2, storm: 2 },
      autumn: { clear: 3, cloudy: 3, rain: 2, fog: 2, snow: 1 }, winter: { clear: 3, cloudy: 2, snow: 6 },
    },
  },
  islande: {
    id: 'islande', flag: '🇮🇸', lat: 64.1, lon: -21.0, landmass: 'islande', biome: 'tundra', country: 'is',
    climate: { fr: 'Froid, venteux, des volcans à l\'horizon.', en: 'Cold, windy, volcanoes on the horizon.' },
    name: { fr: 'Plaines d\'Islande', en: 'Iceland plains' }, region: { fr: 'Islande', en: 'Iceland' },
    hills: 1.6, trees: 'tundra', treeCount: 25, mountains: true, range: 'iceland', volcano: true,
    arrival: { x: -13, z: -4, turn: -2.92 },
    temp: { spring: 4, summer: 12, autumn: 5, winter: -2 },
    weather: {
      spring: { clear: 2, cloudy: 4, rain: 3, snow: 1 }, summer: { clear: 4, cloudy: 4, rain: 2 },
      autumn: { clear: 2, cloudy: 3, rain: 4, storm: 1 }, winter: { clear: 2, cloudy: 2, snow: 6, storm: 1 },
    },
  },
  canada: {
    id: 'canada', flag: '🇨🇦', lat: 51.1, lon: -114.6, landmass: 'amerique', biome: 'prairie', country: 'ca',
    name: { fr: 'Ranch en Alberta', en: 'Alberta ranch' }, region: { fr: 'Alberta, Canada', en: 'Alberta, Canada' },
    climate: { fr: 'Grandes prairies au pied des Rocheuses, hivers très froids.', en: 'Wide prairies below the Rockies, very cold winters.' },
    hills: 0.8, trees: 'boreal', treeCount: 50, mountains: true, range: 'rockies',
    arrival: { x: 19, z: -20, turn: 3.22 },
    temp: { spring: 9, summer: 23, autumn: 10, winter: -10 },
    weather: {
      spring: { clear: 5, cloudy: 3, rain: 2, snow: 1 }, summer: { clear: 7, cloudy: 2, storm: 2 },
      autumn: { clear: 5, cloudy: 3, rain: 1, snow: 1 }, winter: { clear: 4, cloudy: 2, snow: 6 },
    },
  },
  japon: {
    id: 'japon', flag: '🇯🇵', lat: 35.0, lon: 135.8, landmass: 'japon', biome: 'garden', country: 'jp',
    climate: { fr: 'Cerisiers au printemps, étés chauds et humides.', en: 'Cherry blossoms in spring, hot humid summers.' },
    name: { fr: 'Campagne de Kyoto', en: 'Kyoto countryside' }, region: { fr: 'Kyoto, Japon', en: 'Kyoto, Japan' },
    hills: 1.3, trees: 'sakura', treeCount: 120,
    far: { height: 1.35, woods: 0.07, hedges: false },
    plain: { x: -100, z: 20, hw: 20, hd: 30, soft: 20 }, // (la plaine des rizières : aplanie, src/sim/plain.js)
    arrival: { x: 0.6, z: 38, turn: 0.1 }, // (la caméra passe entre les deux piliers du premier torii)
    temp: { spring: 17, summer: 30, autumn: 19, winter: 6 },
    weather: {
      spring: { clear: 5, cloudy: 3, rain: 2 }, summer: { clear: 4, cloudy: 2, rain: 3, storm: 2 },
      autumn: { clear: 6, cloudy: 2, rain: 2 }, winter: { clear: 5, cloudy: 3, snow: 1 },
    },
  },
  angleterre: {
    id: 'angleterre', flag: '🇬🇧', lat: 51.8, lon: -1.8, landmass: 'grande-bretagne', biome: 'countryside', country: 'gb', // une île : bateau ou avion
    name: { fr: 'Campagne anglaise', en: 'English countryside' }, region: { fr: 'Cotswolds, Royaume-Uni', en: 'Cotswolds, United Kingdom' },
    climate: { fr: 'Collines vertes, haies et murets de pierre, souvent gris.', en: 'Green hills, hedges and stone walls, often grey.' },
    hills: 1.1, trees: 'downs', treeCount: 110,
    far: { height: 0.8, woods: -0.07 },
    arrival: { x: -1.5, z: 38, turn: 0.1 },
    temp: { spring: 12, summer: 20, autumn: 13, winter: 5 },
    weather: {
      spring: { clear: 3, cloudy: 4, rain: 3 }, summer: { clear: 5, cloudy: 3, rain: 2 },
      autumn: { clear: 2, cloudy: 4, rain: 4, fog: 2 }, winter: { clear: 2, cloudy: 4, rain: 3, fog: 2, snow: 1 },
    },
  },
  andalousie: {
    id: 'andalousie', flag: '🇪🇸', lat: 37.2, lon: -5.9, landmass: 'europe', biome: 'mediterranean', country: 'es',
    name: { fr: 'Hacienda d\'Andalousie', en: 'Andalusian hacienda' }, region: { fr: 'Andalousie, Espagne', en: 'Andalusia, Spain' },
    climate: { fr: 'Soleil, chaleur l\'été, oliviers et collines sèches.', en: 'Sun, hot summers, olive trees and dry hills.' },
    hills: 1.2, trees: 'groves', treeCount: 70,
    far: { height: 1.1, woods: -0.12, hedges: false, groves: true, earth: 0xb08d5c },
    arrival: { x: -1.5, z: 38, turn: 0.1 },
    temp: { spring: 20, summer: 33, autumn: 22, winter: 13 },
    weather: {
      spring: { clear: 6, cloudy: 2, rain: 2 }, summer: { clear: 9, cloudy: 1 },
      autumn: { clear: 6, cloudy: 2, rain: 2, storm: 1 }, winter: { clear: 5, cloudy: 3, rain: 3 },
    },
  },
  kentucky: {
    id: 'kentucky', flag: '🇺🇸', lat: 38.0, lon: -84.5, landmass: 'amerique', biome: 'countryside', country: 'us',
    name: { fr: 'Haras du Kentucky', en: 'Kentucky horse farm' }, region: { fr: 'Kentucky, États-Unis', en: 'Kentucky, USA' },
    climate: { fr: 'Prairies d\'herbe bleue, étés chauds, orages.', en: 'Bluegrass meadows, hot summers, thunderstorms.' },
    hills: 0.9, trees: 'bluegrass', treeCount: 90,
    far: { height: 0.8, woods: -0.03, hedges: false },
    arrival: { x: -1.5, z: 38, turn: 0.1 },
    temp: { spring: 16, summer: 28, autumn: 16, winter: 2 },
    weather: {
      spring: { clear: 4, cloudy: 3, rain: 3, storm: 1 }, summer: { clear: 6, cloudy: 2, storm: 2 },
      autumn: { clear: 6, cloudy: 3, rain: 2 }, winter: { clear: 3, cloudy: 3, rain: 2, snow: 2 },
    },
  },
  pampa: {
    id: 'pampa', flag: '🇦🇷', lat: -36.0, lon: -60.0, landmass: 'amsud', biome: 'prairie', country: 'ar',
    name: { fr: 'Estancia de la Pampa', en: 'Pampas estancia' }, region: { fr: 'Pampa, Argentine', en: 'Pampas, Argentina' },
    climate: { fr: 'Immense plaine d\'herbe, pays des gauchos. Saisons inversées !', en: 'Endless grassland, land of the gauchos. Seasons are reversed!' },
    hills: 0.4, trees: 'pampas', treeCount: 25,
    far: { height: 0.14, woods: -0.16, hedges: false },
    arrival: { x: -1.5, z: 38, turn: 0.1 },
    temp: { spring: 17, summer: 26, autumn: 16, winter: 8 },
    weather: {
      spring: { clear: 5, cloudy: 3, rain: 2, storm: 1 }, summer: { clear: 6, cloudy: 2, storm: 2 },
      autumn: { clear: 5, cloudy: 3, rain: 2 }, winter: { clear: 4, cloudy: 3, rain: 2, fog: 1 },
    },
  },
  australie: {
    id: 'australie', flag: '🇦🇺', lat: -33.5, lon: 150.0, landmass: 'australie', biome: 'outback', country: 'au',
    name: { fr: 'Station du bush', en: 'Bush station' }, region: { fr: 'Nouvelle-Galles du Sud, Australie', en: 'New South Wales, Australia' },
    climate: { fr: 'Terre rouge, eucalyptus et grand soleil. Saisons inversées !', en: 'Red earth, eucalyptus and big sun. Seasons are reversed!' },
    hills: 0.9, trees: 'bush', treeCount: 60,
    far: { height: 0.4, woods: -0.13, hedges: false, earth: 0xa05a34 },
    arrival: { x: -29, z: 41, turn: -1.55 },
    temp: { spring: 20, summer: 29, autumn: 20, winter: 12 },
    weather: {
      spring: { clear: 7, cloudy: 2, rain: 1 }, summer: { clear: 7, cloudy: 1, storm: 2 },
      autumn: { clear: 6, cloudy: 2, rain: 2 }, winter: { clear: 6, cloudy: 3, rain: 1, fog: 1 },
    },
  },
  // 🏘️ La petite ville tout près de la ferme (src/sim/town.js) : on y va en voiture, sans bagages ni voyage. near : ce
  // n'est pas une destination (PLACE_IDS ne la contient pas) ; la saison, l'heure et la météo y sont celles de la ferme.
  // flat : jusqu'où le sol est plat, et d'où montent les collines (m du centre) ; peaks : d'où montent les montagnes.
  ville: {
    id: 'ville', near: true, flag: '🏘️', lat: 46.58, lon: 7.08, landmass: 'europe', biome: 'countryside', country: 'ch',
    name: { fr: 'La petite ville', en: 'The little town' }, region: { fr: 'Au pied des Préalpes', en: 'At the foot of the Alps' },
    climate: { fr: 'Une rue pavée, une fontaine, des boutiques.', en: 'A cobbled street, a fountain, shops.' },
    hills: 1.6, trees: 'deciduous', treeCount: 90, mountains: true, range: 'prealps', flat: [62, 100], peaks: [112, 196],
    temp: { spring: 12, summer: 22, autumn: 12, winter: 1 },
    weather: {
      spring: { clear: 4, cloudy: 3, rain: 3 }, summer: { clear: 6, cloudy: 2, rain: 1, storm: 1 },
      autumn: { clear: 3, cloudy: 3, rain: 3, fog: 2 }, winter: { clear: 3, cloudy: 3, snow: 3, fog: 1 },
    },
  },
};

/** Les destinations de voyage (la petite ville d'à côté n'en est pas une : near). */
export const PLACE_IDS = Object.keys(PLACES).filter((id) => !PLACES[id].near);

// Le bétail (comme les chevaux) ne rentre pas dans une voiture : même liste que TRAILER_SPECIES (sim/trip.js).
const LIVESTOCK = ['cow', 'sheep', 'goat'];

export const TRAVEL_MODES = {
  car: { emoji: '🚗', speed: 85, ground: true, horses: false, cost: 0.15 },
  van: { emoji: '🚐', speed: 70, ground: true, horses: true, cost: 0.2 },
  horse: { emoji: '🐎', speed: 9, ground: true, horses: true, needsHorse: true, cost: 0 },
  boat: { emoji: '⛴️', speed: 35, ground: false, horses: true, cost: 0.1, extraHours: 2 },
  plane: { emoji: '✈️', speed: 750, ground: false, horses: true, cost: 0.3, extraHours: 3 },
};

export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

/**
 * Vérifie un mode de transport.
 * travelers : animaux emmenés ; rider : le cheval monté (pour le mode cheval).
 */
export function checkTravel(fromId, toId, modeId, travelers = [], hasRideableHorse = false) {
  const from = PLACES[fromId];
  const to = PLACES[toId];
  const mode = TRAVEL_MODES[modeId];
  if (fromId === toId) return { ok: false, reason: 'samePlace' };
  if (mode.ground && from.landmass !== to.landmass) return { ok: false, reason: 'sea' };
  if (modeId === 'boat' && from.landmass === to.landmass) return { ok: false, reason: 'noPort' };
  if (!mode.horses && travelers.some((a) => a.species === 'horse')) return { ok: false, reason: 'horseNeedsVan' };
  // Le bétail voyage debout dans la remorque (il monte par le pont), pas dans une caisse au coffre.
  if (!mode.horses && travelers.some((a) => LIVESTOCK.includes(a.species))) return { ok: false, reason: 'livestockNeedsVan' };
  if (mode.needsHorse && !hasRideableHorse) return { ok: false, reason: 'needHorse' };
  const km = distanceKm(from, to);
  const hours = km / mode.speed + (mode.extraHours ?? 0);
  return { ok: true, km, hours, cost: Math.round(km * mode.cost + travelers.length * 5) };
}

/** Saison du lieu : dans l'hémisphère sud, les saisons sont inversées. */
export function placeSeason(placeId, northSeason) {
  if (PLACES[placeId].lat >= 0) return northSeason;
  return { spring: 'autumn', summer: 'winter', autumn: 'spring', winter: 'summer' }[northSeason];
}

export function rollWeather(placeId, season, key) {
  const rng = seeded(`${placeId}-${season}-${key}`);
  return pickWeighted(PLACES[placeId].weather[season], rng);
}

/** La météo change par tranches de 6 heures (0 h, 6 h, 12 h, 18 h). */
export const WEATHER_BLOCK_H = 6;

/**
 * La clé d'une tranche de météo (src/game/Game.js updateWeather, la graine de rollWeather) : le jour, la tranche, et la
 * météo imposée par un événement (src/game/Events.js weatherOverride), s'il y en a une.
 */
export function weatherKey(day, hour, forced = null) {
  return `${day}-${Math.floor(hour / WEATHER_BLOCK_H)}${forced ? `-${forced}` : ''}`;
}

/** 🌈 La météo de la tranche d'avant (sans événement) : la veille au soir pour la tranche de minuit. */
export function previousWeather(placeId, season, day, hour) {
  const block = Math.floor(hour / WEATHER_BLOCK_H);
  const last = 24 / WEATHER_BLOCK_H - 1;
  const [d, b] = block > 0 ? [day, block - 1] : [day - 1, last];
  return rollWeather(placeId, season, weatherKey(d, b * WEATHER_BLOCK_H));
}

/** Température indicative : plus froid la nuit et par mauvais temps. */
export function temperature(placeId, season, hour, weather) {
  const base = PLACES[placeId].temp[season];
  const daily = -Math.cos(((hour - 3) / 24) * Math.PI * 2) * 5;
  const w = { rain: -3, storm: -4, snow: -3, fog: -2, cloudy: -1 }[weather] ?? 0;
  return Math.round(base - 3 + daily + w);
}

export const WEATHER_EMOJI = { clear: '☀️', cloudy: '⛅', rain: '🌧️', storm: '⛈️', snow: '❄️', fog: '🌫️' };
