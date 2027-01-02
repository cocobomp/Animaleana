// ℹ️ À propos : les crédits des modèles 3D, visibles dans le jeu (en bas de l'aide ❓).
// Les chiens, les chats, les lapins et la forme du cheval sont sous licence CC-BY 4.0 : l'attribution (auteur, titre, lien, licence,
// modifications) est obligatoire, ici comme dans CREDITS.md et public/models/LICENSES/. Les personnages réalistes, le
// mouton, la chèvre, le taureau et le moineau (Microsoft Rocketbox) sont sous licence MIT : leur notice de copyright
// et le texte de la licence sont gardés ici et dans les fichiers distribués. La vache (Lyndon Daniels), le cheval, la poule et le coq (CDmir) sont sous CC0
// (crédit recommandé, donné ici). Rien ici ne dépend du DOM (tests en node).
// 📱 Dans l'appli des stores, un lien ne s'ouvre jamais directement : le toucher pose d'abord la question pour les
// adultes (contrôle parental, src/ui/parentGate.js), puis ouvre la page dans le navigateur du système. Sur le site, les
// liens restent de simples liens (nouvel onglet).

import { h } from './dom.js';
import { L } from '../i18n.js';
import { APP } from '../native/platform.js';
import { openOutside } from './parentGate.js';

const CC_BY = { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' };
const CC0 = { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
const MIT = { name: 'MIT', url: 'https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE.md' };

/** Texte de la licence MIT du mouton, de la chèvre et du taureau (Microsoft Rocketbox) : la notice et ce texte doivent accompagner le jeu. */
export const ROCKETBOX_MIT = `MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** Modèles 3D d'autres auteurs : ce qu'ils sont dans le jeu, leur titre, auteur, lien, licence et ce qu'on y a changé. */
export const MODEL_CREDITS = [
  {
    id: 'dog_shiba', file: 'dog_shiba.glb',
    what: { fr: 'Chiens moyens et grands', en: 'Medium and large dogs' },
    title: 'Animated Dog Shiba Inu', author: 'quander',
    url: 'https://sketchfab.com/3d-models/animated-dog-shiba-inu-9abfce885a834399b2c3ccaed51cd474',
    license: CC_BY,
    changes: {
      fr: 'Squelette simplifié et renommé, moustaches retirées, allures, positions et gestes ajoutés, robes recolorées par le jeu, proportions des races, relief du poil tiré de la texture, textures WebP et compression meshopt.',
      en: 'Skeleton simplified and renamed, whiskers removed, gaits, postures and gestures added, coats recoloured by the game, breed proportions, fur relief derived from the texture, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'dog_jack', file: 'dog_jack.glb',
    what: { fr: 'Petits chiens', en: 'Small dogs' },
    title: 'Jack Russell', author: 'FainoDS (doinspire)',
    url: 'https://sketchfab.com/3d-models/jack-russell-45f1bbf15b67488fba6bea6822d8a7c3',
    license: CC_BY,
    changes: {
      fr: 'Pièces du maillage réunies et trous refermés, squelette et poids refaits (oreilles, yeux), allures, positions et gestes ajoutés, robes recolorées par le jeu, proportions des races, relief du poil tiré de la texture, textures WebP et compression meshopt.',
      en: 'Mesh parts joined and holes closed, skeleton and weights redone (ears, eyes), gaits, postures and gestures added, coats recoloured by the game, breed proportions, fur relief derived from the texture, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'dog_forme_retriever', file: 'dog_shiba.glb, dog_jack.glb',
    what: { fr: 'Tête des retrievers et de races proches', en: 'Heads of retrievers and similar breeds' },
    title: 'Retriever', author: 'FainoDS (doinspire)',
    url: 'https://sketchfab.com/3d-models/retriever-6ff3ec85501e444db8d0161c0dcfaedb',
    license: CC_BY,
    changes: {
      fr: 'Forme de la tête seule : le modèle de chien du jeu a été ajusté dessus (Blender), puis mélangé et mis aux proportions de chaque race. Ni le maillage, ni les textures de ce modèle ne sont dans le jeu.',
      en: 'Head shape only: the game\'s own dog model was fitted onto it (Blender), then blended and scaled for each breed. Neither the mesh nor the textures of this model are in the game.',
    },
  },
  {
    id: 'dog_forme_bulldog', file: 'dog_jack.glb',
    what: { fr: 'Tête du bouledogue français et du carlin', en: 'Heads of the French bulldog and the pug' },
    title: 'Bulldog Puppy', author: 'FainoDS (doinspire)',
    url: 'https://sketchfab.com/3d-models/bulldog-puppy-7081c9c27df244bf84774361888f58a2',
    license: CC_BY,
    changes: {
      fr: 'Forme de la tête seule : le modèle de chien du jeu a été ajusté dessus (Blender), puis mélangé et mis aux proportions de chaque race. Ni le maillage, ni les textures de ce modèle ne sont dans le jeu.',
      en: 'Head shape only: the game\'s own dog model was fitted onto it (Blender), then blended and scaled for each breed. Neither the mesh nor the textures of this model are in the game.',
    },
  },
  {
    id: 'dog_forme_chihuahua', file: 'dog_jack.glb',
    what: { fr: 'Tête du chihuahua et du spitz nain', en: 'Heads of the chihuahua and the pomeranian' },
    title: 'Rosalita', author: 'eric3dee',
    url: 'https://sketchfab.com/3d-models/rosalita-d7176802cbe74b7eb64043e360766e80',
    license: CC_BY,
    changes: {
      fr: 'Forme de la tête seule : le modèle de chien du jeu a été ajusté dessus (Blender), puis mélangé et mis aux proportions de chaque race. Ni le maillage, ni les textures de ce modèle ne sont dans le jeu.',
      en: 'Head shape only: the game\'s own dog model was fitted onto it (Blender), then blended and scaled for each breed. Neither the mesh nor the textures of this model are in the game.',
    },
  },
  {
    id: 'dog_forme_rocketbox', file: 'dog_shiba.glb, dog_jack.glb',
    what: { fr: 'Tête des bergers et des chiens courants', en: 'Heads of shepherds and hounds' },
    title: 'Dog_GermanShepard_01, Dog_Beagle_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    copyright: 'Copyright (c) 2020 Microsoft', licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Forme de la tête seule : le modèle de chien du jeu a été ajusté dessus (Blender), puis mélangé et mis aux proportions de chaque race. Ni le maillage, ni les textures de ce modèle ne sont dans le jeu.',
      en: 'Head shape only: the game\'s own dog model was fitted onto it (Blender), then blended and scaled for each breed. Neither the mesh nor the textures of this model are in the game.',
    },
  },
  {
    id: 'cat_adult', file: 'cat_adult.glb',
    what: { fr: 'Chats et chatons', en: 'Cats and kittens' },
    title: 'Cat game asset', author: 'Claire (claireanne3d)',
    url: 'https://sketchfab.com/3d-models/cat-game-asset-7a0c1a65e18747799af9fe9481f1bdb2',
    license: CC_BY,
    changes: {
      fr: 'Mis à l\'échelle, squelette et poids faits pour le jeu (hanches corrigées en position assise), allures, positions et gestes ajoutés, robes recolorées par le jeu, proportions et pelages des 15 races, tête ajustée sur une sculpture réaliste, proportions du chaton, textures WebP et compression meshopt.',
      en: 'Rescaled, skeleton and weights made for the game (hips corrected when sitting), gaits, postures and gestures added, coats recoloured by the game, proportions and fur of the 15 breeds, head fitted to a realistic sculpture, kitten proportions, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'cat_head', file: 'cat_adult.glb',
    what: { fr: 'Chats : forme et relief de la tête', en: 'Cats: shape and relief of the head' },
    title: 'Imagine cat', author: 'nonlly',
    url: 'https://sketchfab.com/3d-models/imagine-cat-9149100e917c4241a177a8c97ca2740f',
    license: CC_BY,
    changes: {
      fr: 'La tête du chat du jeu est ajustée sur cette sculpture (poil des joues et du crâne aplati, mâchoire resserrée) ; son relief et ses creux sont reportés dans les textures. Le maillage d\'origine n\'est pas dans le jeu.',
      en: 'The head of the game cat is fitted to this sculpture (cheek and crown fur flattened, jaw narrowed); its relief and hollows are transferred to the textures. The original mesh is not in the game.',
    },
  },
  {
    id: 'rabbit_up', file: 'rabbit.glb',
    what: { fr: 'Lapins', en: 'Rabbits' },
    title: 'Rabbit', author: 'Dakota.Hinkle',
    url: 'https://sketchfab.com/3d-models/rabbit-073eef14ae3c4d06808498c3ba895e67',
    license: CC_BY,
    changes: {
      fr: 'Mis à l\'échelle, allures (course et saut d\'après le lapin de CDmir, CC0), positions et gestes ajoutés, pattes jamais étirées, robes recolorées par le jeu, proportions et poils des races (angora, crinière du tête de lion, oreilles tombantes du bélier), cartes de relief et de poil ajoutées, textures WebP et compression meshopt.',
      en: 'Rescaled, gaits (run and jump after CDmir\'s rabbit, CC0), postures and gestures added, legs never stretched, coats recoloured by the game, breed proportions and fur (angora, lionhead mane, drooping lop ears), relief and fur maps added, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'sheep_real', file: 'sheep.glb',
    what: { fr: 'Moutons (toutes les races, agneaux)', en: 'Sheep (all breeds, lambs)' },
    title: 'Sheep_White_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, poids de la peau refaits (poitrail, cuisse, encolure), toison tondue (cible de forme), cornes et 14 animations ajoutées (allures, brouter, couché, ruminer, dormir, bêler, gambade), races et robes peintes par le jeu, occlusion ambiante cuite par sommet, textures WebP et compression meshopt.',
      en: 'Bones renamed, skin weights redone (chest, thigh, neck), shorn fleece (morph target), horns and 14 animations added (gaits, grazing, lying, ruminating, sleeping, bleating, lamb play), breeds and coats painted by the game, per-vertex ambient occlusion baked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'goat_real', file: 'goat.glb',
    what: { fr: 'Chèvres (toutes les races, chevreaux)', en: 'Goats (all breeds, kids)' },
    title: 'Goat_White_01, Goat_Brown_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, os des cornes, de la barbe et de la mamelle ajoutés, cornes arquées de la chèvre brune en cible de forme, poids de la peau refaits (poitrail, bréchet, cuisse, mamelle), 20 animations ajoutées (allures, brouter au sol et dressée contre la barrière, couchée, ruminer, dormir, bêler, traite, coup de tête, saut, gambade du chevreau), races et robes peintes par le jeu, occlusion ambiante cuite par sommet, textures WebP et compression meshopt.',
      en: 'Bones renamed, horn, beard and udder bones added, the brown goat’s curved horns as a morph target, skin weights redone (chest, brisket, thigh, udder), 20 animations added (gaits, grazing on the ground and reared up against the fence, lying, ruminating, sleeping, bleating, milking, headbutt, jump, kid play), breeds and coats painted by the game, per-vertex ambient occlusion baked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'cow_shape', file: 'cow.glb, bull.glb',
    what: { fr: 'Vaches et taureaux (forme et relief)', en: 'Cows and bulls (shape and relief)' },
    title: 'Cow Skin', author: 'GSCreations',
    url: 'https://sketchfab.com/3d-models/f79f2bc987f94c9ead02a36844e7c48b',
    license: CC_BY,
    changes: {
      fr: 'Déformée sur le squelette et les proportions de la vache et du taureau du jeu, retouchée et allégée ; relief, grain et masque repeints, ses textures ne sont pas utilisées.',
      en: 'Warped onto the skeleton and proportions of the game’s cow and bull, retouched and simplified; relief, grain and mask repainted, its textures are not used.',
    },
  },
  {
    id: 'cow_real', file: 'cow.glb',
    what: { fr: 'Vaches (toutes les races, génisses et veaux)', en: 'Cows (all breeds, heifers and calves)' },
    title: 'Realtime Rancher’s 3D Model Pack · Cow', author: 'Lyndon Daniels',
    url: 'https://opengameart.org/content/realtime-ranchers-3d-model-pack',
    license: CC0,
    changes: {
      fr: 'Squelette créé (os des cornes, de la mamelle, des oreilles et de la queue), 16 animations ajoutées (allures, brouter, manger, se coucher et se relever, couchée, ruminer, dormir, meugler, traite, queue qui chasse les mouches, gambade et tétée du veau), robe changée en carte de grain et masque, races peintes par le jeu, occlusion ambiante cuite par sommet, textures WebP et compression meshopt.',
      en: 'Skeleton created (horn, udder, ear and tail bones), 16 animations added (gaits, grazing, eating, lying down and getting up, lying, ruminating, sleeping, mooing, milking, tail swishing at flies, calf play and suckling), coat turned into a grain map and mask, breeds painted by the game, per-vertex ambient occlusion baked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'bull_real', file: 'bull.glb',
    what: { fr: 'Taureaux', en: 'Bulls' },
    title: 'Bull_Brown_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Squelette et carrure gardés, peau remplacée (voir « Cow Skin ») ; os renommés, os des cornes et du scrotum ajoutés, poids de la peau refaits, 14 animations ajoutées (allures, brouter, manger, se coucher et se relever, couché, ruminer, dormir, meugler, chasser une mouche, secouer la tête), robe changée en carte de grain et masque, races, robes et longues cornes faites par le jeu, occlusion ambiante cuite par sommet, textures WebP et compression meshopt.',
      en: 'Skeleton and build kept, skin replaced (see “Cow Skin”); bones renamed, horn and scrotum bones added, skin weights redone, 14 animations added (gaits, grazing, eating, lying down and getting up, lying, ruminating, sleeping, mooing, chasing a fly, shaking the head), coat turned into a grain map and mask, breeds, coats and long horns made by the game, per-vertex ambient occlusion baked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'hen_real', file: 'hen.glb',
    what: { fr: 'Poules rousses', en: 'Red hens' },
    title: 'Bird_Chicken_Brown_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, mis à l\'échelle, une seule matière, 9 animations ajoutées (repos, regarder, marcher en hochant la tête, picorer, manger), queue, crête, yeux et plumage retouchés, textures WebP et compression meshopt.',
      en: 'Bones renamed, rescaled, a single material, 9 animations added (idle, looking around, walking with head bobbing, pecking, eating), tail, comb, eyes and plumage reworked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'hen_white_real', file: 'hen_white.glb',
    what: { fr: 'Poules blanches (et noires, bleues, dorées)', en: 'White hens (and black, blue, golden ones)' },
    title: 'Bird_Chicken_White_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, mis à l\'échelle, une seule matière, 9 animations ajoutées (repos, regarder, marcher en hochant la tête, picorer, manger), queue, crête, yeux et plumage retouchés, textures WebP et compression meshopt.',
      en: 'Bones renamed, rescaled, a single material, 9 animations added (idle, looking around, walking with head bobbing, pecking, eating), tail, comb, eyes and plumage reworked, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'rooster_real', file: 'rooster.glb',
    what: { fr: 'Coqs', en: 'Roosters' },
    title: 'Bird_Rooster_Brown_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, mis à l\'échelle, une seule matière, 9 animations ajoutées (repos, regarder, marcher en hochant la tête, picorer, chanter), yeux ajoutés, textures WebP et compression meshopt.',
      en: 'Bones renamed, rescaled, a single material, 9 animations added (idle, looking around, walking with head bobbing, pecking, crowing), eyes added, WebP textures and meshopt compression.',
    },
  },
  {
    id: 'sparrow_real', file: 'sparrow.glb',
    what: { fr: 'Petits oiseaux (moineau, hirondelle, oiseaux en vol)', en: 'Small birds (sparrow, swallow, flying birds)' },
    title: 'Bird_Sparrow_01 · Microsoft Rocketbox Avatar Library', author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, animé par le jeu (sautiller, picorer, tourner la tête, ailes qui s\'ouvrent, vol), rouge-gorge et hirondelle repeints par le jeu, texture WebP et compression meshopt.',
      en: 'Bones renamed, animated by the game (hopping, pecking, turning the head, opening wings, flight), robin and swallow repainted by the game, WebP texture and meshopt compression.',
    },
  },
  {
    id: 'robin_real', file: 'robin.glb',
    what: { fr: 'Rouge-gorge', en: 'Robin' },
    title: 'High-Per Realistic Europen Robin', author: 'SDPM Esare (sdpm)',
    url: 'https://sketchfab.com/3d-models/49bf02ce59e04bfa858b56502b8a05a1',
    license: CC_BY,
    changes: {
      fr: 'Socle retiré, maillage allégé, squelette et poids faits pour le jeu, animé par le jeu (sautiller, picorer, tourner la tête), texture WebP et compression meshopt.',
      en: 'Base removed, mesh simplified, skeleton and weights made for the game, animated by the game (hopping, pecking, turning the head), WebP texture and meshopt compression.',
    },
  },
  {
    id: 'horse_shape', file: 'horse_real.glb',
    what: { fr: 'Chevaux (forme et relief)', en: 'Horses (shape and relief)' },
    title: 'FREE Horse 3D model', author: 'DinoReplicas',
    url: 'https://sketchfab.com/3d-models/free-horse-3d-model-e4ebd72418bb4256b04d0adca6324cdd',
    license: CC_BY,
    changes: {
      fr: 'Déformé pour prendre l\'attitude et les longueurs du cheval du jeu ; notre maillage est posé dessus, son relief et ses ombres cuits dans nos textures.',
      en: 'Warped to the pose and proportions of the game\'s horse; our mesh is fitted onto it, its relief and shading baked into our textures.',
    },
  },
  {
    id: 'horse_real', file: 'horse_real.glb',
    what: { fr: 'Chevaux', en: 'Horses' },
    title: 'Realtime Ranchers 3D model pack · Rigged horse', author: 'Lyndon Daniels · ChadM',
    url: 'https://opengameart.org/content/realtime-ranchers-3d-model-pack',
    license: CC0,
    changes: { fr: 'Squelette complété, allures, robes recolorées par le jeu.', en: 'Skeleton completed, gaits, coats recoloured by the game.' },
  },
  {
    id: 'leather', file: 'textures/leather037-nr.webp',
    what: { fr: 'Cuir des selles et des filets', en: 'Saddle and bridle leather' },
    title: 'Leather 037', author: 'ambientCG (Lennart Demes)', url: 'https://ambientcg.com/view?id=Leather037', license: CC0,
    changes: { fr: 'Relief et rugosité réunis dans une image WebP de 512 px.', en: 'Normal and roughness packed in one 512 px WebP image.' },
  },
  {
    id: 'skyphoto', file: 'textures/ciel-ferme.hdr',
    what: { fr: 'Lumière de l\'aperçu de l\'avatar', en: 'Avatar preview lighting' },
    title: 'Belfast Farmhouse (HDRI)', author: 'Poly Haven (Dimitrios Savva, Jarod Guest)',
    url: 'https://polyhaven.com/a/belfast_farmhouse', license: CC0,
    changes: { fr: 'Réduite à 256 × 128 px.', en: 'Downscaled to 256 × 128 px.' },
  },
  {
    id: 'clouds', file: 'textures/ciel-nuages*.webp',
    what: { fr: 'Nuages du ciel', en: 'Clouds in the sky' },
    title: 'Kloofendal 48d Partly Cloudy (Greg Zaal, Jarod Guest), Rural Asphalt Road (Alexander Scholten), Rosendal Plains 2 (Dimitrios Savva, Jarod Guest)',
    author: 'Poly Haven', url: 'https://polyhaven.com/hdris', license: CC0,
    changes: { fr: 'Nuages découpés, redressés et ramenés à leur seule clarté, WebP.', en: 'Clouds cut out, straightened and reduced to their brightness, WebP.' },
  },
  {
    id: 'ground', file: 'textures/ground-*.webp, textures/bld-*.webp',
    what: { fr: 'Sol, murs et toits de la ferme', en: 'Farm ground, walls and roofs' },
    title: 'Grass 004, Snow 006, Scattered Leaves 009, Plaster 003, Wood Siding 008, Planks 037 A, Bricks 089, Paving Stones 070',
    author: 'ambientCG (Lennart Demes)', url: 'https://ambientcg.com', license: CC0,
    changes: { fr: 'Réduites, ombres des creux ajoutées à la couleur, WebP.', en: 'Downscaled, crevice shading baked into the colour, WebP.' },
  },
  {
    id: 'grounds', file: 'textures/ground-path.webp, textures/ground-gravel.webp, textures/sand-arena*.webp, textures/bark-lnr.webp',
    what: { fr: 'Terre et gravier de la cour, sable des carrières, écorce des arbres', en: 'Yard earth and gravel, riding arena sand, tree bark' },
    title: 'Dirt (Charlotte Baglioni), Sandy Gravel (Charlotte Baglioni), Stadium Limestone Gravel Floor (Dimitrios Savva), Park Sand (Amal Kumar), Bark Brown 01 (Rob Tuytel)',
    author: 'Poly Haven', url: 'https://polyhaven.com/textures', license: CC0,
    changes: {
      fr: 'Réduites, ombres des creux ajoutées à la couleur, empreintes de sabots ajoutées au sable, relief réuni par paires, WebP.',
      en: 'Downscaled, crevice shading baked into the colour, hoof prints added to the sand, normals packed in pairs, WebP.',
    },
  },
  {
    id: 'yard', file: 'cour.glb',
    what: { fr: 'Objets de la cour et des lieux de voyage : tonneaux, bancs, pots, bottes, plantes', en: 'Yard and travel props: barrels, benches, pots, boots, plants' },
    title: 'Wine Barrel 01 (James Ray Cock), Wooden Bucket 01 (James Ray Cock), Planter Pot Clay (Amal Kumar), Planter Box 02 (James Ray Cock), Watering Can Metal 01 (Charles Nderitu), Wooden Crate 01 (James Ray Cock), Moon Rock 02 (Rico Cilliers, Greg Zaal, Jenelle van Heerden), Rubber Boots (L), Rusted Spade 01 (Blemonade), Old Tyre (MP), Shrub Sorrel 01 (Rico Cilliers), Fern 02 (Rob Tuytel, Rico Cilliers), Flower Gazania (James Ray Cock, Jenelle van Heerden), Modular Street Seating (Stuart Attenborrow)',
    author: 'Poly Haven', url: 'https://polyhaven.com/models', license: CC0,
    changes: {
      fr: 'Images réunies dans un atlas WebP, ombres des creux ajoutées à la couleur, maillages simplifiés et compressés.',
      en: 'Images packed in one WebP atlas, crevice shading baked into the colour, meshes simplified and compressed.',
    },
  },
  {
    id: 'interiors', file: 'interieurs.glb',
    what: { fr: 'Meubles de la maison, de l\'animalerie, du refuge, de la clinique et de la maison des animaux', en: 'Furniture of the house, pet shop, shelter, clinic and pet house' },
    title: 'Steel Frame Shelves 01 (James Ray Cock), Wooden Display Shelves 01 (James Ray Cock), Cash Register 01 (Joe Seabuhr), Cardboard Box 01 (Rahul Chaudhary), Wicker Basket 02 (Kuutti Siitonen), Potted Plant 04 (James Ray Cock), Plastic Crate 02 (Fabi_G), Metal Office Desk (Ulan Cabanilla), Medical Box (Ulan Cabanilla), Painted Wooden Bench (Kirill Sannikov), School Chair 01 (Ethan Place), Wooden Crate 02 (James Ray Cock, Jurita Burger), Wooden Bucket 01 (James Ray Cock), Painted Wooden Cabinet (Kirill Sannikov), Throw Pillows 01 (Serhii Khromov), Painted Wooden Shelves (Kirill Sannikov), Wooden Bowl 02 (Kuutti Siitonen), Sofa 01 (Kirill Sannikov), Arm Chair 01 (Kirill Sannikov), Coffee Table Round 01 (Ulan Cabanilla), Painted Wooden Chair 02 (Kirill Sannikov), Painted Wooden Table (Kirill Sannikov), Wooden Bookshelf Worn (Ulan Cabanilla), Classic Nightstand 01 (Kirill Sannikov), Painted Wooden Cabinet 02 (Kirill Sannikov), Wooden Broom (Balen), Wooden Lantern 01 (James Ray Cock)',
    author: 'Poly Haven', url: 'https://polyhaven.com/models', license: CC0,
    changes: {
      fr: 'Ombres des creux ajoutées à la couleur, textures réduites en WebP, maillages simplifiés et compressés, réunis dans un fichier ; mis à leur taille réelle.',
      en: 'Crevice shading baked into the colour, textures downsized to WebP, meshes simplified and compressed, packed in one file; set to real-world size.',
    },
  },
  {
    id: 'interiorFloors', file: 'textures/int-*.webp',
    what: { fr: 'Sols et lambris des bâtiments où l\'on entre', en: 'Floors and wainscoting of the buildings you can enter' },
    title: 'Wood Floor 051, Wood Floor 043, Tiles 107, Tiles 040, Painted Wood 007 C',
    author: 'ambientCG (Lennart Demes)', url: 'https://ambientcg.com', license: CC0,
    changes: { fr: 'Réduites, ombres des creux ajoutées à la couleur, WebP.', en: 'Downscaled, crevice shading baked into the colour, WebP.' },
  },
  {
    id: 'trees', file: 'textures/feuillages.webp, textures/feuillages-loin.webp',
    what: { fr: 'Feuillages, aiguilles, rameaux et écorces des arbres de tous les pays', en: 'Leaves, needles, twigs and bark of the trees of every country' },
    title: 'Fir Tree 01 (Rob Tuytel, Rico Cilliers), Pine Tree 01 (Rob Tuytel, Rico Cilliers), Searsia Burchellii (James Ray Cock, Jenelle van Heerden), Searsia Lucida (James Ray Cock, Jenelle van Heerden), Shrub 02 (Rico Cilliers), Shrub 04 (Rico Cilliers), Jacaranda Tree (Rob Tuytel, Rico Cilliers)',
    author: 'Poly Haven', url: 'https://polyhaven.com/models', license: CC0,
    changes: {
      fr: 'Rameaux et feuilles détourés, recomposés en grappes dans un atlas WebP ; silhouettes lointaines dessinées à partir des arbres du jeu.',
      en: 'Twigs and leaves cut out and arranged in clusters in one WebP atlas; distant silhouettes drawn from the game\'s own trees.',
    },
  },
  {
    id: 'naturekit', file: 'nature.glb',
    what: { fr: 'Rochers de la ferme', en: 'Farm rocks' },
    title: 'Stylized Nature MegaKit', author: 'Quaternius', url: 'https://quaternius.com/packs/stylizednaturemegakit.html', license: CC0,
    changes: { fr: 'Trois modèles gardés, maillages compressés, textures réduites.', en: 'Three models kept, compressed meshes, downscaled textures.' },
  },
  {
    id: 'humans', file: 'human_ado_fille1.glb, human_ado_fille2.glb, human_ado_fille3.glb, human_ado_garcon1.glb, human_ado_garcon2.glb, human_ado_garcon3.glb, human_fille1.glb, human_fille2.glb, human_garcon1.glb, human_garcon2.glb, human_femme1.glb, human_femme2.glb, human_femme3.glb, human_homme1.glb, human_homme2.glb, human_homme3.glb, hand.glb',
    what: { fr: 'Personnages réalistes (toi, les visiteurs, les aides), ta main pendant les soins', en: 'Realistic characters (you, the visitors, the helpers), your hand while you care for them' },
    title: 'Female_Adult_12, Female_Adult_08, Female_Adult_17, Male_Adult_06, Male_Adult_12, Male_Adult_16, Female_Child_01, Female_Child_02, Male_Child_01, Male_Child_02, Female_Adult_01, Female_Adult_02, Female_Adult_04, Male_Adult_01, Male_Adult_02, Male_Adult_05 · Microsoft Rocketbox Avatar Library',
    author: 'Microsoft (Rocketbox Studios, Microsoft Research)',
    url: 'https://github.com/microsoft/Microsoft-Rocketbox',
    license: MIT,
    notice: 'Copyright (c) 2020 Microsoft',
    licenseText: ROCKETBOX_MIT,
    changes: {
      fr: 'Os renommés, mis à l’échelle et recalés sur le squelette du jeu (bras le long du corps), léger sourire, couleurs de sommets retirées, normales recalculées, cartes de normales converties, textures réduites en WebP, version allégée et compression meshopt. Ados : proportions adoucies, habits et cheveux prêts à teindre, tenues ajoutées par le jeu. Main : prise seule, doigts tendus et arrondis, lissée, avant-bras ajouté, couleur de peau au choix.',
      en: 'Bones renamed, rescaled and fitted to the game’s skeleton (arms down), gentle smile, vertex colours removed, normals recomputed, normal maps converted, textures downsized to WebP, lighter version and meshopt compression. Teens: softened proportions, clothes and hair ready to be dyed, outfits added by the game. Hand: taken alone, fingers straightened and rounded, smoothed, forearm added, any skin colour.',
    },
  },
  {
    id: 'avatar_body', file: 'avatar_body.glb, avatar_body_woman.glb, avatar_body_man.glb',
    what: { fr: 'Corps des personnages dessinés', en: 'Drawn character bodies' },
    title: 'Universal Base Characters (Superhero_Female, Superhero_Male)', author: 'Quaternius',
    url: 'https://quaternius.com/packs/universalbasecharacters.html', license: CC0,
    changes: {
      fr: 'Tête retirée, corps lissés et redessinés (un enfant, une femme, un homme), bras le long du corps, tee-shirt ample, pantalon droit et bottines, couleurs choisies dans le jeu.',
      en: 'Head removed, bodies smoothed and reshaped (a child, a woman, a man), arms down, loose T-shirt, straight trousers and boots, colours chosen in the game.',
    },
  },
  {
    id: 'nature', file: 'tree_*.glb, rock_*.glb, bush.glb',
    what: { fr: 'Arbres, rochers, buissons', en: 'Trees, rocks, bushes' },
    title: 'Ultimate Nature Pack', author: 'Quaternius', url: 'https://quaternius.com', license: CC0,
    changes: null,
  },
];

/**
 * Un lien vers un site : sur le site, un nouvel onglet ; dans l'appli, le contrôle parental d'abord (ui : pour sa
 * fenêtre ; outside : tests).
 */
export function creditLink(url, text, ui = null, { outside = openOutside } = {}) {
  if (!APP.native) return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text);
  // (href « # » : un appui long sur iPhone ne propose ni d'ouvrir ni de prévisualiser la vraie adresse)
  return h('a', {
    href: '#', 'data-url': url, class: 'gated-link',
    onClick: (e) => {
      e.preventDefault(); // (jamais ouvert d'un seul tap : voir parentGate.js)
      outside(ui, url);
    },
  }, text);
}

/** Bloc « À propos » (repliable) pour le panneau d'aide. ui : pour le contrôle parental des liens (appli). */
export function creditsBlock(ui = null) {
  const link = (url, text) => creditLink(url, text, ui);
  return h('details', { class: 'help-topic credits' },
    h('summary', { class: 'help-title' }, `ℹ️ ${L({ fr: 'À propos : crédits des modèles 3D', en: 'About: 3D model credits' })}`),
    h('p', { class: 'note' }, L({
      fr: 'La ferme à Madichelle utilise ces modèles 3D d\'autres auteurs. Merci à eux !',
      en: 'La ferme à Madichelle uses these 3D models by other authors. Thank you!',
    })),
    h('ul', { class: 'credits-list' }, MODEL_CREDITS.map((c) => h('li', {},
      h('b', {}, L(c.what)), ' — ', link(c.url, `« ${c.title} »`), ` ${L({ fr: 'par', en: 'by' })} ${c.author}, `,
      link(c.license.url, c.license.name), '.',
      c.notice ? h('br') : null,
      c.notice ? h('small', {}, c.notice) : null,
      c.changes ? h('br') : null,
      c.changes ? h('small', {}, `${L({ fr: 'Modifié pour le jeu', en: 'Modified for the game' })} : ${L(c.changes)}`) : null,
      // (licence MIT : son texte accompagne le jeu)
      c.licenseText ? h('details', { class: 'credits-license' },
        h('summary', {}, L({ fr: `Texte de la licence ${c.license.name}`, en: `${c.license.name} license text` })),
        h('pre', {}, c.licenseText)) : null))),
    h('p', { class: 'note' }, L({ fr: 'Moteur 3D : ', en: '3D engine: ' }), link('https://threejs.org', 'three.js'), ' (MIT).'));
}
