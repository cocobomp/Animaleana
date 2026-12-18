// Éclairage par une vraie photo du ciel (HDRI) : « Belfast Farmhouse » de Poly Haven (CC0, voir CREDITS.md), une cour
// de ferme sous un ciel à nuages, réduite à 256 × 128 px (100 Ko) pour le téléphone. « Photographiée » en PMREM, elle
// donne aux matières la lumière d'un vrai dehors : le ciel bleu dessus, l'herbe et les murs qui renvoient la lumière
// dessous, des reflets doux et variés (au lieu d'un dégradé uni). Sert à l'aperçu de l'avatar (ui/avatarStudio.js).
// La ferme et les scènes de soin dehors gardent le ciel calculé, qui suit l'heure, la saison et la météo (essayée dans
// le pansage, la photo y rendait la robe plus orange et plastique, et jurait avec un ciel gris).
// Version « à emporter » : le fichier y est inclus en data: URI (vite.config.js) ; s'il manque, rien ne change.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const HDRI_FILE = 'ciel-ferme.hdr';

const BASE = `${import.meta.env?.BASE_URL ?? './'}textures/`;
let pending = null;

const canLoad = () => typeof window !== 'undefined' && typeof fetch === 'function';

/** Charge la photo du ciel (une seule fois). Résout la texture équirectangulaire, ou null si indisponible. */
export function loadHdri() {
  if (pending) return pending;
  if (!canLoad()) return Promise.resolve(null);
  const embedded = window.__ANIMADICHELLE_TEXTURES__?.[HDRI_FILE];
  pending = new HDRLoader()
    .setDataType(THREE.HalfFloatType)
    .loadAsync(embedded ?? BASE + HDRI_FILE)
    .then((tex) => {
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.userData.shared = true;
      return tex;
    })
    .catch((err) => {
      console.warn(`Ciel ${HDRI_FILE} indisponible, on garde l'éclairage calculé.`, err?.message ?? err);
      return null;
    });
  return pending;
}

/** L'environnement PMREM de la photo pour ce rendu-ci (chaque contexte WebGL a le sien) ; null sans photo. */
export function hdriEnvironment(renderer, tex) {
  if (!tex) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  return env;
}
