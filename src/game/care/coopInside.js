// 🐔 L'intérieur du poulailler, pour le mini-jeu « Ramasser les œufs » (src/ui/minigames/eggs3d.js) : le plancher
// couvert de paille, les murs en planches, la rangée de trois pondoirs sur leur étagère (chacun garni de paille), le
// perchoir au fond, une lucarne qui laisse entrer le soleil, une lampe chaude. Scène de soin sans animal (CareStage,
// o.noAnimal), comme les corvées de l'écurie.
//
// Repère : le devant des pondoirs regarde vers +z (la caméra) ; NESTS donne le creux de chaque nid (là où sont les
// œufs) ; BASKET la place du panier, posé sur un tabouret devant.

import * as THREE from 'three';
import { woodTexture, strawFloorTexture } from './textures.js';
import { careEnvironment } from './environment.js';

/** Les trois pondoirs : le milieu du fond de chaque nid (repère monde), leur taille intérieure. */
export const NEST_ROW = { y: 0.62, z: -0.05, gap: 0.56, w: 0.46, h: 0.44, d: 0.42 };
export const NESTS = [-1, 0, 1].map((k) => new THREE.Vector3(k * NEST_ROW.gap, NEST_ROW.y, NEST_ROW.z));
/** Le panier, sur son tabouret devant les pondoirs (le fond du panier). */
export const BASKET = new THREE.Vector3(0, 0.34, 0.62);
/** Où se pose une poule descendue du nid (devant, sur le côté). */
export const FLOOR_SPOTS = [new THREE.Vector3(-0.95, 0, 0.55), new THREE.Vector3(0.95, 0, 0.45), new THREE.Vector3(1.05, 0, 0.75)];

/** Le rebord devant chaque nid (il cache les pattes de la poule qui couve). */
const NEST_LIP = 0.09;
const ROOM = { x0: -2.2, x1: 2.2, back: -0.5, front: 2.6, roof: 2.1 };
const COOP_TINT = new THREE.Color(1.0, 0.86, 0.66);
const ENV_INTENSITY = 0.45;
const SHADOW_SIZE = 1024;
const SHADOW_SIZE_HIGH = 2048;

/** Un pondoir ouvert devant : fond, côtés, toit, rebord, et la paille du nid. */
function nestBox(g, at, m, own) {
  const N = NEST_ROW;
  const add = (geo, mat, x, y, z) => {
    const mesh = new THREE.Mesh(own(geo), mat);
    mesh.position.set(at.x + x, at.y + y, at.z + z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  add(new THREE.BoxGeometry(N.w + 0.04, 0.03, N.d), m.wood, 0, -0.015, 0);
  add(new THREE.BoxGeometry(N.w + 0.04, N.h, 0.03), m.wood, 0, N.h / 2, -N.d / 2);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, N.h, N.d), m.wood, s * (N.w / 2 + 0.005), N.h / 2, 0);
  add(new THREE.BoxGeometry(N.w + 0.1, 0.03, N.d + 0.08), m.dark, 0, N.h + 0.015, 0.02);
  add(new THREE.BoxGeometry(N.w + 0.04, NEST_LIP, 0.03), m.wood, 0, NEST_LIP / 2, N.d / 2);
  // la paille du nid : un petit creux doré
  const bed = add(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.straw, 0, -0.01, 0.02);
  bed.scale.set(1.05, 0.28, 0.9);
}

/** Les matières du poulailler (bois, paille, métal). */
function materials(own) {
  const wallTex = own(woodTexture({ base: '#b07a48', dark: '#6a4424', vertical: true, seed: 21 }));
  wallTex.repeat.set(4, 2);
  const nestTex = own(woodTexture({ base: '#a46c3c', dark: '#5a381c', vertical: false, seed: 9, boards: 4 }));
  const strawTex = own(strawFloorTexture());
  const floorTex = strawTex.clone();
  own(floorTex);
  floorTex.repeat.set(5, 3);
  return {
    wall: own(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 })),
    wood: own(new THREE.MeshStandardMaterial({ map: nestTex, roughness: 0.85 })),
    dark: own(new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.8 })),
    straw: own(new THREE.MeshStandardMaterial({ map: strawTex, roughness: 1, color: 0xf2dc9c })),
    floor: own(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1, color: 0xe8d08c })),
  };
}

/** Plancher, murs, étagère des pondoirs, perchoir, lucarne. */
function room(g, m, own) {
  const R = ROOM;
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.front - R.back)), m.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (R.back + R.front) / 2);
  floor.receiveShadow = true;
  g.add(floor);
  const back = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.roof)), m.wall);
  back.position.set(0, R.roof / 2, R.back);
  back.receiveShadow = true;
  g.add(back);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(own(new THREE.PlaneGeometry(R.front - R.back, R.roof)), m.wall);
    side.position.set(s * R.x1, R.roof / 2, (R.back + R.front) / 2);
    side.rotation.y = -s * Math.PI / 2;
    side.receiveShadow = true;
    g.add(side);
  }
  // l'étagère sous les pondoirs, sur deux pieds
  const shelfW = NEST_ROW.gap * 2 + NEST_ROW.w + 0.2;
  const shelf = new THREE.Mesh(own(new THREE.BoxGeometry(shelfW, 0.05, NEST_ROW.d + 0.08)), m.wood);
  shelf.position.set(0, NEST_ROW.y - 0.055, NEST_ROW.z);
  shelf.castShadow = shelf.receiveShadow = true;
  g.add(shelf);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(own(new THREE.BoxGeometry(0.06, NEST_ROW.y - 0.08, 0.06)), m.wood);
    leg.position.set(s * (shelfW / 2 - 0.08), (NEST_ROW.y - 0.08) / 2, NEST_ROW.z + NEST_ROW.d / 2 - 0.02);
    leg.castShadow = true;
    g.add(leg);
  }
  // le perchoir, en haut à gauche, et la lucarne qui brille
  const perch = new THREE.Mesh(own(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 10)), m.wood);
  perch.rotation.z = Math.PI / 2;
  perch.position.set(-1.35, 1.35, R.back + 0.25);
  g.add(perch);
  const pane = new THREE.Mesh(own(new THREE.PlaneGeometry(0.5, 0.36)), own(new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false })));
  pane.position.set(1.3, 1.5, R.back + 0.01);
  g.add(pane);
}

/** La lumière : douce, chaude, un rayon de soleil par la lucarne. */
function lights(g, high) {
  const hemi = new THREE.HemisphereLight(0xfff0d6, 0x7a5a38, high ? 0.75 : 0.85);
  const key = new THREE.DirectionalLight(0xffe0b0, 2.1);
  key.position.set(1.6, 3.2, 2.4);
  key.target.position.set(0, 0.5, 0);
  key.castShadow = true;
  const sm = high ? SHADOW_SIZE_HIGH : SHADOW_SIZE;
  key.shadow.mapSize.set(sm, sm);
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2, bottom: -1.2, near: 0.5, far: 9 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const fill = new THREE.PointLight(0xffc98a, 0.9, 4.5, 1.6);
  fill.position.set(-0.8, 1.7, 1.6);
  g.add(hemi, key, key.target, fill);
}

/** Le décor (CareStage o.set) : { group, props, anchors, layout, restore, update, dispose }. */
export function coopInsideSet(stage) {
  const g = new THREE.Group();
  const own = [];
  const keep = (x) => {
    own.push(x);
    return x;
  };
  const m = materials(keep);
  room(g, m, keep);
  for (const at of NESTS) nestBox(g, at, m, keep);
  lights(g, stage.high);
  stage.scene.background = new THREE.Color(0x2c1d12);
  stage.scene.fog = new THREE.Fog(0x2c1d12, 5, 11);
  let env = careEnvironment(stage, { tint: COOP_TINT });
  stage.scene.environment = env?.texture ?? null;
  stage.scene.environmentIntensity = ENV_INTENSITY;
  return {
    group: g,
    props: {},
    anchors: {},
    materials: m,
    layout() {},
    restore(st) {
      if (st.headless) return;
      env?.dispose();
      env = careEnvironment(st, { tint: COOP_TINT });
      st.scene.environment = env.texture;
    },
    dispose() {
      env?.dispose();
      for (const x of own) x.dispose?.();
    },
  };
}
