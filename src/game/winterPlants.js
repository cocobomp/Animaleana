// 🥀 Les fleurs des pots et des jardinières l'hiver : plus de fleurs rouges sous la neige. Les fleurs fanent (brun
// sec), le feuillage ternit (vert olive passé), et la neige peut se poser dessus (World.dressForSeason). Les matières à
// faner sont marquées userData.plant = 'bloom' ou 'leaf' (exteriorKit.js facadeKit, farmProps.js).

import * as THREE from 'three';

// Fleur fanée et feuillage d'hiver (sRGB).
const FADED_BLOOM = 0x8a6a55;
const WINTER_LEAF = 0x5d5c3e;
// Pente à partir de laquelle la neige tient sur les plantes (snowCap.js).
const PLANT_SNOW = 0.4;

/** Vrai si les fleurs sont fanées en cette saison. */
export const plantsWilted = (season) => season === 'winter';

/** Fane les plantes marquées de root (season : saison du lieu) et leur laisse prendre la neige. */
export function wiltPlants(root, season) {
  if (!plantsWilted(season)) return;
  const seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      const kind = m.userData?.plant;
      if (!kind || seen.has(m)) continue;
      seen.add(m);
      m.color = new THREE.Color(kind === 'bloom' ? FADED_BLOOM : WINTER_LEAF);
      m.roughness = 0.95;
      m.userData.snow ??= PLANT_SNOW;
    }
  });
}
