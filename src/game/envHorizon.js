// Le tour d'horizon des reflets : collines, arbres et toits en silhouette, posés dans la petite scène qui éclaire le monde
// (World.envScene). Sans eux, une flaque ne renvoie que du ciel et vire au blanc ; avec eux, on y voit des arbres sombres.

import * as THREE from 'three';

import { mulberry32 } from '../sim/rng.js';
import { drawHills, drawRoof, drawTree } from './horizonShapes.js';
import { FOLIAGE } from './models/nature.js';

const PAPER = { w: 512, h: 64 }; // (tout le tour, et du sol à TOP)
const RADIUS = 300; // (m)
const TOP = 0.84; // (tangente : l'image monte à 40 degrés)
const GROUND_Y = -2; // (m : le sol de la petite scène)
const AIR = 60; // (m : les silhouettes sont à cette distance, la brume les pâlit d'autant)
const MIST_STEP = 0.1; // (si la brume a changé d'autant juste après une photo, on la reprend)
// Ce que l'horizon prend à la lumière du ciel lui est rendu (mesuré au sol, sous la pluie et au soleil).
const GIVEN_BACK = 1.06;

const LEAFY = ['deciduous', 'deciduous', 'pine'];
// Ce qu'on voit autour, par paysage. hill, hedge, tall : hauteurs (tangentes) des collines, de la lisière serrée qui les borde
// et des plus grands arbres ; bushes, trees, roofs : combien ; big : de vieux arbres tout près, pour les flaques à nos pieds.
const LANDS = {
  countryside: { hill: 0.12, hedge: 0.2, bushes: 60, tall: 0.46, trees: 24, big: 3, roofs: 3, woods: LEAFY },
  beach: { hill: 0.06, hedge: 0.12, bushes: 24, tall: 0.3, trees: 9, big: 1, roofs: 2, woods: ['pine'] },
  mountain: { hill: 0.32, hedge: 0.24, bushes: 44, tall: 0.46, trees: 28, big: 3, roofs: 2, woods: ['pine'] },
  tundra: { hill: 0.2, hedge: 0.06, bushes: 14, tall: 0.2, trees: 3, big: 0, roofs: 2, woods: ['birch'] },
  prairie: { hill: 0.08, hedge: 0.12, bushes: 26, tall: 0.32, trees: 9, big: 1, roofs: 1, woods: LEAFY },
  garden: { hill: 0.22, hedge: 0.2, bushes: 50, tall: 0.42, trees: 24, big: 2, roofs: 2, woods: ['cherry', 'maple', 'pine'] },
  mediterranean: { hill: 0.13, hedge: 0.16, bushes: 40, tall: 0.36, trees: 18, big: 2, roofs: 3, woods: ['olive', 'pine'] },
  outback: { hill: 0.11, hedge: 0.12, bushes: 30, tall: 0.36, trees: 12, big: 2, roofs: 1, woods: ['olive'] },
};
const TOWN = { ...LANDS.countryside, hedge: 0.16, trees: 12, big: 2, roofs: 16 };
const BIG = 0.8; // (tangente : 39 degrés)

/** Le paysage d'un lieu (src/sim/places.js). */
export const landOf = (place) => (place?.id === 'ville' ? TOWN : LANDS[place?.biome] ?? LANDS.countryside);

/** Peint le tour d'horizon d'un lieu en cette saison, du plus loin au plus près. */
export function paintHorizon(ctx, land, { season, isWhite }) {
  const rng = mulberry32(11);
  const plant = (count, tall, least) => {
    for (let i = 0; i < count; i++) {
      const kind = land.woods[Math.floor(rng() * land.woods.length)];
      drawTree(ctx, PAPER, { rng, at: (i + rng()) / count, height: (tall / TOP) * (least + (1 - least) * rng()), kind, color: FOLIAGE[kind][season] });
    }
  };
  ctx.clearRect(0, 0, PAPER.w, PAPER.h);
  drawHills(ctx, PAPER, { rng, height: land.hill / TOP, isWhite, season });
  plant(land.bushes, land.hedge, 0.55);
  for (let i = 0; i < land.roofs; i++) drawRoof(ctx, PAPER, { rng, at: (i + rng() * 0.6) / land.roofs, isWhite });
  plant(land.trees, land.tall, 0.5);
  plant(land.big, BIG, 0.85);
}

function horizonMesh() {
  const canvas = Object.assign(document.createElement('canvas'), { width: PAPER.w, height: PAPER.h });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const height = RADIUS * TOP;
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, height, 48, 1, true), mat);
  mesh.position.y = GROUND_Y + height / 2;
  mesh.name = 'horizon';
  mesh.visible = false;
  return mesh;
}

/** Part des silhouettes que la brume laisse voir (0 à 1). */
const clearAir = ({ near, far }) => 1 - THREE.MathUtils.smoothstep(AIR, near, far);

/** Ajoute le tour d'horizon aux reflets du monde : il se repeint quand le lieu ou la saison changent. */
export function addHorizon(world) {
  const mesh = horizonMesh();
  const ctx = mesh.material.map.image.getContext('2d');
  let painted = null;
  world.envGain = GIVEN_BACK;
  world.envScene.add(mesh);
  world.envDress.push(() => {
    const look = { season: world.season ?? 'summer', isWhite: !!world.snowy };
    const key = `${world.place?.id}|${look.season}|${look.isWhite}`;
    if (key !== painted) {
      painted = key;
      paintHorizon(ctx, landOf(world.place), look);
      mesh.material.map.needsUpdate = true;
    }
    mesh.material.opacity = clearAir(world.scene.fog);
    mesh.material.color.setScalar(world.envGround.userData.daylight);
    mesh.visible = true;
    queueMicrotask(() => {
      // (les soins photographient la même petite scène, avec leur propre décor : l'horizon n'est là que pour cette photo-ci)
      mesh.visible = false;
      // (quand la météo change, la brume n'est réglée qu'après la photo)
      if (Math.abs(clearAir(world.scene.fog) - mesh.material.opacity) > MIST_STEP) world.envKey = null;
    });
  });
}
