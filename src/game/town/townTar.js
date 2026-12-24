// 🏘️ L'enrobé de la ville (parking et rue qui y mène) : celui de la route (roadGround.js), vu de près et de haut, donc plus
// vieux et plus clair, aux reprises petites et discrètes. Il prend la même neige que les pavés d'à côté.

import { tarMaterial } from '../road/roadGround.js';
import { calmWetGlare } from '../wetGlare.js';

// (voir TRIP_TAR, roadGround.js)
const LOOK = { color: [0.172, 0.166, 0.157], patch: { wide: 2.6, long: 6, share: 0.12, tone: 0.84 }, cracks: 0.4, seam: 3.6 };
const SNOW_SLOPE = 0.45; // (pente où la neige tient : snowCap.js, posée par World)
// (seule la pluie le fait briller : la neige qui le couvre reste mate)
const SHINE = `roughnessFactor = mix(0.92, 0.42, gWet);
#include <metalnessmap_fragment>`;

/** MIST_PER_PIXEL : sur de si grandes dalles, la brume du matin se calcule point par point (airLight.js). */
export function townTarMaterial() {
  const m = tarMaterial({ marks: false, look: LOOK, beam: null });
  Object.assign(m, { polygonOffset: false, defines: { ...m.defines, MIST_PER_PIXEL: '' } });
  m.userData.snow = SNOW_SLOPE;
  const draw = m.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    draw(sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', SHINE);
    calmWetGlare(sh);
  };
  m.customProgramCacheKey = () => 'town-tar';
  return m;
}
