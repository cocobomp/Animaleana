// 🚗 Une voiture garée : tout le modèle de car() (src/game/models/vehicles.js, une centaine de pièces) réuni en quatre
// formes, ce qui brille, le reste, les vitres et les plaques. Elle ne coûte plus que cinq appels de dessin, son ombre
// comprise.
// La voiture qui bouge (hayon, roues, animaux à bord) est le vrai modèle : TownCar.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { car, disposeVehicle } from '../models/vehicles.js';
import { underShadow } from '../models/vehicleBody.js';
import { swissPlate } from './swissPlate.js';

/** Sa couleur : un vert d'eau, que l'on reconnaît de loin. */
export const CAR_COLOR = 0x4f9a94;
export const CAR_ACCENT = 0x22282b;
export const CAR_SIZE = { length: 4.62, width: 1.84 };

const SHINY = 0.5; // rugosité en dessous de laquelle une pièce brille (tôle, jantes, phares)
const PLATE_ROUGH = 0.4;
const SNOW_HOLDS = 0.72; // pente du toit et du capot où la neige tient
const GUESSED = ['seat', 'dash', 'carpet']; // ce qu'on devine de l'habitacle, derrière des vitres sombres

const kindOf = (m, P) => {
  if (m === P.glass) return 'glass';
  if (m === P.plate) return 'plate';
  if (m.transparent) return null; // (l'ombre : refaite à part)
  return (m.roughness ?? 1) < SHINY ? 'shiny' : 'dull';
};

/** La forme d'une pièce au repère de la voiture, avec sa couleur par sommet. */
function pieceOf(o) {
  const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
  for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const { r, g, b } = o.material.color ?? new THREE.Color(0xffffff);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([r, g, b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Cache le volant, les boutons et les garnitures : un quart de la voiture, qu'on ne voit pas du dehors. */
function hideCabin({ group, screen, P }) {
  let cabin = screen;
  while (cabin.parent !== group) cabin = cabin.parent;
  const guessed = new Set(GUESSED.map((name) => P[name]));
  cabin.traverse((o) => { if (o.isMesh) o.visible = guessed.has(o.material); });
}

/** Les formes d'une voiture de cette couleur : { shiny, dull, glass, plate }. isPassing : on ne s'y arrête pas. */
export function carForms(color = CAR_COLOR, accent = CAR_ACCENT, { isPassing = false } = {}) {
  const model = car(color, accent, { isPlain: true });
  if (isPassing) hideCabin(model);
  model.group.updateMatrixWorld(true);
  const lists = { shiny: [], dull: [], glass: [], plate: [] };
  model.group.traverse((o) => {
    const kind = o.isMesh && o.visible ? kindOf(o.material, model.P) : null;
    if (kind) lists[kind].push(pieceOf(o));
  });
  disposeVehicle(model.group);
  return Object.fromEntries(Object.entries(lists).map(([kind, list]) => {
    const merged = mergeGeometries(list);
    for (const g of list) g.dispose();
    return [kind, merged];
  }));
}

/** Sa voiture, garée : un groupe prêt à poser (l'avant vers +z). */
export function parkedCar(color = CAR_COLOR) {
  const forms = carForms(color);
  const group = new THREE.Group();
  const add = (geo, material) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.noOccluder = true;
    group.add(mesh);
    return mesh;
  };
  const shiny = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2 });
  shiny.userData.snow = SNOW_HOLDS;
  add(forms.shiny, shiny).castShadow = true;
  add(forms.dull, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })).castShadow = true;
  add(forms.glass, new THREE.MeshStandardMaterial({ color: 0x17262f, roughness: 0.03, metalness: 0.65, transparent: true, opacity: 0.55, depthWrite: false }));
  add(forms.plate, new THREE.MeshStandardMaterial({ map: swissPlate(), roughness: PLATE_ROUGH }));
  group.add(underShadow(CAR_SIZE.width, CAR_SIZE.length));
  return group;
}
