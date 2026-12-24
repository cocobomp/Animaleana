// L'image d'un panier : seul (les petites vignettes), ou avec tes animaux couchés dedans (la grande photo de l'écran
// « Son panier », src/ui/petBed.js). Un genre de vignette comme les autres ('petBed'), sur des doubles des animaux.

import * as THREE from 'three';

import { BED_MODELS } from '../sim/petBeds.js';
import { nestPlaces, nestSize } from '../sim/petBedRoom.js';
import { buildPetBeds, disposePetBeds } from './models/petBedModels.js';
import { samplePoints } from './thumbs.js';
import { lookSig, photoDouble, thumb, thumbsFor } from './thumbScenes.js';

/** Un panier de démonstration, à la taille d'un chien moyen. */
const SHOW_SIZE = { w: 0.86, d: 0.69 };
const VIEW = { alone: [0.42, 0.55, 1], lived: [0.34, 0.52, 1] };
const AWAKE = 0.95; // (couché, réveillé : tourné vers toi)

/** Un double couché à sa place dans le panier. */
function sleeper(game, id, spot, top, alone) {
  const e = game.entities.get(id);
  if (!e) return null;
  const d = photoDouble(e);
  d.model.anim?.staticPose?.(alone ? 'lie' : 'sleep');
  d.holder.position.set(spot.x, top, spot.z);
  d.holder.rotation.y = alone ? AWAKE : spot.turn;
  return d;
}

function buildBedPhoto(game, { model, color, who }) {
  const group = (who ?? []).map((id) => game.entities.get(id)?.data).filter(Boolean);
  const size = group.length ? nestSize(group) : SHOW_SIZE;
  const { group: bed, tops } = buildPetBeds([{ model, color, ...size }]);
  const object = new THREE.Group();
  object.add(bed);
  const doubles = group.length ? nestPlaces(group, size).map((spot) => sleeper(game, spot.id, spot, tops[0], group.length === 1)).filter(Boolean) : [];
  for (const d of doubles) object.add(d.holder);
  return {
    object,
    points: samplePoints(object),
    dir: doubles.length ? VIEW.lived : VIEW.alone,
    pad: 1.05,
    ground: 0,
    shadowScale: 1.12,
    dispose: (onMat) => {
      for (const d of doubles) d.dispose(onMat);
      disposePetBeds(bed);
    },
  };
}

/** La photo d'un panier ; group : les animaux qui y dorment (aucun : le panier seul). opts : comme les vignettes. */
export function petBedThumb(g, { model, color, group = [] }, opts = {}) {
  const th = thumbsFor(g);
  if (th && !th.kinds.has('petBed')) th.register('petBed', (spec) => buildBedPhoto(g, spec));
  const look = group.map((a) => `${lookSig(a.look)}:${Math.floor(a.ageDays ?? 0)}`).join('|');
  return thumb(g, { kind: 'petBed', model, color, who: group.map((a) => a.id), look }, { emoji: BED_MODELS[model].emoji, ...opts });
}
