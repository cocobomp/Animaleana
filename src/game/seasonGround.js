// ❄️ Le sol de la saison : la neige qui tombe tient sur l'herbe, fond quand il fait doux ; les matins de gel en hiver,
// l'herbe est givrée ; en plein hiver, une fine couche de vieille neige reste là. Écrit gfx.snow (0 à 1), lu par le sol et les touffes d'herbe (src/game/World.js,
// src/game/models/nature.js). Logique : src/sim/snowCover.js. Appelé par Game.frame avec la simulation des besoins.

import { gfx } from './gfx.js';
import { snowStep, frostOf, groundWhite, settledSnow } from '../sim/snowCover.js';

/** Lissage de l'affichage (par seconde réelle) : le sol blanchit et reverdit en douceur. */
const SHOW_RATE = 0.5;

/** Met à jour la neige au sol (hours : heures de jeu écoulées depuis la dernière fois). */
export function updateSeasonGround(game, hours) {
  const isArriving = game.settledSnow === undefined || game.snowPlace !== game.world?.place;
  game.snowPlace = game.world?.place;
  // (lieux déjà enneigés l'hiver : leur sol est blanc d'origine, rien à ajouter)
  if (game.world?.snowy) {
    game.snowCover = 0;
    game.settledSnow = 0;
    gfx.snow.value = 0;
    gfx.snowTop.value = 1;
    return;
  }
  const temperature = game.temperature;
  // (au bord de la mer, au sud : pas de vieille neige ; les arbres et les collines y restent verts aussi)
  const settled = game.world?.snowable === false ? 0 : settledSnow(game);
  game.snowCover = snowStep(game.snowCover ?? 0, { weather: game.weather, temperature, hours });
  game.frost = frostOf({ season: game.season, temperature, hour: game.hour, sun: game.sun });
  // (à l'arrivée, le sol a tout de suite son blanc : il ne blanchit ni ne fond sous les yeux)
  if (isArriving) gfx.snow.value = groundWhite(game.snowCover, game.frost, settled);
  game.settledSnow = settled;
}

/** Rapproche l'affichage de la neige de sa valeur (dt : secondes réelles). */
export function showSeasonGround(game, dt) {
  if (game.snowPlace !== game.world?.place) updateSeasonGround(game, 0);
  const want = game.interiors?.inside ? gfx.snow.value : groundWhite(game.snowCover ?? 0, game.frost ?? 0, game.settledSnow ?? 0);
  gfx.snow.value += (want - gfx.snow.value) * Math.min(1, dt * SHOW_RATE);
  gfx.snowTop.value = snowTopOf(game.world?.snowy, gfx.snow.value);
}

/** La neige sur le dessus des choses : toujours là dans un lieu enneigé, sinon celle du sol (elle fond pareil). */
export const snowTopOf = (snowyPlace, groundSnow) => (snowyPlace ? 1 : groundSnow);
