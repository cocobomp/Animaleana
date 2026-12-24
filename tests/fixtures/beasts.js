// Une bête de n'importe quelle espèce avec son vrai modèle (GLB sans textures), comme la ferme les fabrique : pour les tests
// qui valent pour toutes les espèces à la fois.
import { buildRealCatModel } from '../../src/game/models/catReal.js';
import { buildRealCowModel } from '../../src/game/models/cowReal.js';
import { buildRealDogModel } from '../../src/game/models/dogReal.js';
import { buildRealGoatModel } from '../../src/game/models/goatReal.js';
import { buildRealHorseModel } from '../../src/game/models/horseReal.js';
import { buildRealRabbitModel } from '../../src/game/models/rabbitReal.js';
import { buildRealSheepModel } from '../../src/game/models/sheepReal.js';
import { resolveLook } from '../../src/sim/animal.js';
import { dogModelOf } from '../../src/sim/dogLook.js';
import { loadRealCatGltf } from './realCatGltf.js';
import { loadRealCowGltf } from './realCowGltf.js';
import { loadRealDogGltf } from './realDogGltf.js';
import { loadRealGoatGltf } from './realGoatGltf.js';
import { loadRealHorseGltf } from './realHorseGltf.js';
import { loadRealRabbitGltf } from './realRabbitGltf.js';
import { loadRealSheepGltf } from './realSheepGltf.js';

const SEED = 4242;

/** Charge les modèles ; rend build(species, breed, colorIndex). */
export async function loadBeasts() {
  const files = {
    horse: await loadRealHorseGltf(), cat: await loadRealCatGltf('adult'), rabbit: await loadRealRabbitGltf('up'), sheep: await loadRealSheepGltf(),
    goat: await loadRealGoatGltf(), cow: await loadRealCowGltf(), shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack'),
  };
  const byBreed = (build, file) => (look, breed) => build(look, breed, file);
  const byStage = (build, file) => (look) => build(look, 'adult', file);
  const builders = {
    horse: byBreed(buildRealHorseModel, files.horse), sheep: byBreed(buildRealSheepModel, files.sheep), goat: byBreed(buildRealGoatModel, files.goat),
    cow: byBreed(buildRealCowModel, files.cow), cat: byStage(buildRealCatModel, files.cat), rabbit: byStage(buildRealRabbitModel, files.rabbit),
    dog: (look, breed) => buildRealDogModel(look, breed, files[dogModelOf(look)]),
  };
  return (species, breed, colorIndex = 0) => builders[species]({ ...resolveLook(species, breed, colorIndex), breed, seed: SEED, sex: 'f' }, breed);
}
