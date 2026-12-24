// Le ciel et la lumière du trajet : ceux de la ferme, prêtés le temps de la route (même soleil, mêmes nuages, même brume,
// même neige au sol). La ferme n'est pas dessinée pendant ce temps ; tout lui revient à l'arrivée.

import { gfx } from '../gfx.js';

const FULL_SNOW = 1;

export class RoadSky {
  constructor(game, scene) {
    this.game = game;
    this.scene = scene;
    const w = game.world;
    this.home = game.scene;
    this.lent = [w.sky, w.clouds.mesh, w.hemi, w.sun, w.sun.target, w.moon, w.stars, game.weather3d?.rain, game.weather3d?.snow].filter(Boolean);
    for (const o of this.lent) scene.add(o);
    scene.fog = this.home.fog;
    // (téléphone : la carte d'ombre de la ferme n'a rien à dire ici ; le véhicule a sa tache au sol)
    this.castShadow = w.sun.castShadow;
    if (game.stillShadows) w.sun.castShadow = false;
    this.snow = { ground: gfx.snow.value, top: gfx.snowTop.value };
  }

  /**
   * hour : l'heure du trajet ; focus : où regarde l'ombre ; white (0 à 1) : part de pays
   * enneigé traversé ; holds (0 à 1) : ce qui reste de la neige du départ.
   */
  update(dt, { hour, focus, white, holds, camera }) {
    const g = this.game;
    const base = this.snow.ground * holds;
    gfx.snow.value = base + (FULL_SNOW - base) * white;
    gfx.snowTop.value = gfx.snow.value;
    const { day } = g.world.updateSky(hour, g.weather, focus, g.sun);
    g.world.updateClouds(dt);
    g.weather3d?.update(dt, camera.position);
    if (g.weather3d) g.weather3d.splash.visible = false; // (ses anneaux restent à la ferme)
    g.dayLight = day;
    this.scene.environment = this.home.environment;
    this.scene.environmentIntensity = this.home.environmentIntensity;
    return day;
  }

  giveBack() {
    for (const o of this.lent) this.home.add(o);
    this.game.world.sun.castShadow = this.castShadow;
    gfx.snow.value = this.snow.ground;
    gfx.snowTop.value = this.snow.top;
  }
}
