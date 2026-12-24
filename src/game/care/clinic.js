// Le cabinet vétérinaire en 3D, décor de l'examen (src/game/care/vetScene.js) : carreaux crème et enduit sauge, sol de
// granito, une paillasse de chêne et ses bocaux, une étagère, l'armoire à pharmacie, la fenêtre sur le jardin.
// - Petits animaux (chien, chat, lapin) : sur la table d'examen en inox (un tapis antidérapant dessus) ; la table est
//   aussi la balance.
// - Grands animaux (cheval, vache, mouton, chèvre) : debout sur le plateau de la balance au sol, contre le travail (les
//   barres de contention), seulement du côté du fond, pour ne rien cacher de l'animal.
// L'écran de la balance est accroché au mur du fond, au-dessus de l'animal.
//
// Repère des scènes de soin : l'animal au milieu, de profil, la tête vers +x ; on se tient du côté +z.

import * as THREE from 'three';

import { BUILDING_TEX, textureCopy } from '../textureAssets.js';
import { screenDisplay, terrazzoTexture, tileTexture } from './clinicTextures.js';
import { TABLE_H, examTable, standHeight, weighingStocks } from './clinicStand.js';
import { clinicThings } from './clinicThings.js';
import { clinicWindow } from './clinicWindow.js';
import { careEnvironment } from './environment.js';
import { gameAmbience } from './setting.js';
import { standShade } from './standShade.js';

const WALL_H = 3.2;
const TILE_H = 1.3;
const TILE_IMAGE = 0.6; // (m) ce que couvrent les images des carreaux, du granito et de l'enduit
const FLOOR_IMAGE = 1.1;
const PLASTER_IMAGE = 1.8;
const ROOM = { floor: 24, back: 24, side: 12 };
const PAINT = 0xa3ab9c;
const PLASTER = new THREE.Color(0.55, 0.64, 0.54); // (la photo de l'enduit, teintée de la même couleur)
const TRIM = 0x55665b;
const GROUND = 0xb5b0a6;
const ROOM_TINT = new THREE.Color(1.0, 0.97, 0.92);
const ENV_INTENSITY = 0.5;
const BACKGROUND = 0xa3ab9c;

/** Où se tiennent la fenêtre et les meubles, à côté d'un petit animal sur la table. */
const AROUND_TABLE = {
  window: { x: 0.92, y: 1.78, w: 1.06, h: 1.1 },
  things: {
    counter: [-3.4, 3.2], sink: -1.32, jars: -0.74, flasks: -0.06, tray: -0.32, plant: [1.02, 0.92, 0.2, 1.25],
    shelves: [[-1.5, 1.56, 1.1], [2.3, 1.56, 1.1]], pharmacy: null, clock: [-1.3, 2.25], posters: [['cat', -0.66, 1.84], ['dog', 1.98, 2.24]],
  },
};

/** Les mêmes, autour d'un grand animal de longueur len : l'armoire derrière sa croupe, la fenêtre devant sa tête. */
function aroundStocks(len) {
  const cupboard = -(len * 0.5 + 1.1);
  const light = len * 0.55 + 0.25;
  return {
    window: { x: light, y: 1.86, w: 1.3, h: 1.2 },
    things: {
      counter: [cupboard + 0.56, light + 2.2], sink: cupboard + 1.5, jars: cupboard + 2.1, flasks: light - 1.2, tray: light - 0.2, plant: [light + 0.36, 0.92, 0.2, 1.3],
      shelves: [[light + 1.5, 1.6, 1.1]], pharmacy: cupboard, clock: [cupboard + 1.62, 2.2], posters: [['dog', cupboard + 0.98, 1.78], ['vaccines', light - 1, 1.78]],
    },
  };
}

/**
 * Le cabinet. opts.small : l'animal sur la table (sinon debout sur la balance au sol, dans le travail).
 * Renvoie le décor : { group, floorY (le dessus de ce qui porte l'animal), room, screen, update, restore, dispose }.
 */
export function clinicSet(stage, opts = {}) {
  const small = !!opts.small;
  const g = new THREE.Group();
  const own = [];
  const keep = (x) => {
    own.push(x);
    return x;
  };
  // L'animal au milieu, posé sur sa table ou sur la balance.
  stage.holder.position.x -= stage.marks.body.x;
  stage.holder.position.z -= stage.marks.body.z;
  const floorY = standHeight(small);
  stage.holder.position.y += floorY;
  stage.measure();
  const L = stage.marks;
  const len = Math.max(0.15, L.nose ? L.nose.x - L.tail.x : L.muzzle.x - L.tail.x);
  const H = Math.max(0.1, L.withers.y - floorY);
  const width = Math.max(0.12, L.size?.w ?? H * 0.5);
  const back = -(small ? 1.3 : 1.2 + 0.9 * H);
  const left = -(len * 1.4 + (small ? 1.6 : 2.4));
  const R = { back, left, right: -left, floorY, len, H };

  buildShell(g, keep, R);
  const wall = new THREE.Group();
  wall.position.z = back;
  g.add(wall);
  const place = small ? AROUND_TABLE : aroundStocks(len);
  wall.add(clinicWindow(keep, { ...place.window, amb: gameAmbience(stage.game) }), clinicThings(place.things));
  // 📱 Seuls la table ou le travail (et l'animal) font de l'ombre : pas les murs, le sol ni les meubles.
  const table = small ? examTable(keep, { len, width }) : null;
  g.add(table?.group ?? weighingStocks(keep, { len, width, height: H }));
  const shade = standShade(keep, stage, { y: floorY, len, width });
  g.add(shade.group);
  const screen = scaleScreen(g, keep, { y: small ? TABLE_H + 1.0 : Math.min(WALL_H - 0.4, floorY + H + 0.55), z: back });

  const lights = buildLights(g, { L, small, H, len, high: stage.high });
  let env = careEnvironment(stage, { tint: ROOM_TINT });
  stage.scene.environment = env?.texture ?? null;
  stage.scene.environmentIntensity = ENV_INTENSITY;
  stage.scene.background = new THREE.Color(BACKGROUND);

  return {
    group: g,
    kind: 'clinic',
    small,
    floorY,
    tableHalf: table?.half ?? 0,
    room: R,
    screen,
    lights,
    restore(st) {
      if (st.headless) return;
      env?.dispose();
      env = careEnvironment(st, { tint: ROOM_TINT });
      st.scene.environment = env.texture;
    },
    update: shade.update,
    dispose() {
      env?.dispose();
      for (const x of own) x.dispose?.();
      // (les meubles : leurs formes seulement, leurs matières servent à toutes les pièces du jeu)
      wall.traverse((o) => o.geometry?.dispose());
      table?.group.traverse((o) => o.geometry?.dispose());
    },
  };
}

/** L'enduit du haut des murs : la photo de la ferme, ou une peinture unie. */
function plasterMaterial(keep, w) {
  const photo = textureCopy(BUILDING_TEX.plaster.color);
  if (!photo) return keep(new THREE.MeshStandardMaterial({ color: PAINT, roughness: 0.92 }));
  photo.repeat.set(w / PLASTER_IMAGE, (WALL_H - TILE_H) / PLASTER_IMAGE);
  return keep(new THREE.MeshStandardMaterial({ map: keep(photo), color: PLASTER, roughness: 0.92 }));
}

/** Le sol et deux murs : carreaux émaillés en bas, enduit en haut, une frise entre les deux, une plinthe. */
function buildShell(g, keep, R) {
  const add = (geo, mat, pos, into) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(...pos);
    m.receiveShadow = true;
    into.add(m);
    return m;
  };
  const ground = keep(terrazzoTexture());
  ground.repeat.set(ROOM.floor / FLOOR_IMAGE, ROOM.floor / FLOOR_IMAGE);
  add(new THREE.PlaneGeometry(ROOM.floor, ROOM.floor).rotateX(-Math.PI / 2), keep(new THREE.MeshStandardMaterial({ map: ground, color: GROUND, roughness: 0.42 })), [0, 0, 0], g);
  const trim = keep(new THREE.MeshStandardMaterial({ color: TRIM, roughness: 0.45 }));
  const wall = (w, pos, rotY) => {
    const side = new THREE.Group();
    side.position.set(...pos);
    side.rotation.y = rotY;
    const tiles = keep(tileTexture());
    tiles.repeat.set(w / TILE_IMAGE, TILE_H / TILE_IMAGE);
    add(new THREE.PlaneGeometry(w, TILE_H), keep(new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.24 })), [0, TILE_H / 2, 0], side);
    add(new THREE.PlaneGeometry(w, WALL_H - TILE_H), plasterMaterial(keep, w), [0, (WALL_H + TILE_H) / 2, 0], side);
    add(new THREE.BoxGeometry(w, 0.045, 0.024), trim, [0, TILE_H, 0.012], side);
    add(new THREE.BoxGeometry(w, 0.1, 0.02), trim, [0, 0.05, 0.01], side);
    g.add(side);
  };
  wall(ROOM.back, [0, 0, R.back], 0);
  wall(ROOM.side, [R.left, 0, R.back + ROOM.side / 2], Math.PI / 2);
}

/** L'écran de la balance, dans son boîtier au mur. Renvoie screenDisplay() et sa place (at). */
function scaleScreen(g, keep, { y, z }) {
  const screen = screenDisplay();
  keep(screen.texture);
  const box = new THREE.Mesh(keep(new THREE.BoxGeometry(0.62, 0.32, 0.05)), keep(new THREE.MeshStandardMaterial({ color: 0x2f3836, roughness: 0.42 })));
  box.position.set(0, y, z + 0.03);
  const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.55, 0.24)), keep(new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false })));
  face.position.set(0, y, z + 0.058);
  g.add(box, face);
  screen.at = new THREE.Vector3(0, y, z + 0.06);
  return screen;
}

/** Lumière du cabinet : une grande lumière douce de face qui porte les ombres, un peu de ciel, un contre-jour. */
function buildLights(g, { L, small, H, len, high }) {
  const hemi = new THREE.HemisphereLight(0xfbf7ee, 0x8d8a7c, high ? 0.62 : 0.7);
  g.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.0);
  const span = Math.max(1.2, len * 2 + (small ? 0.8 : 1.2));
  key.position.set(L.body.x + 0.8 * span, L.withers.y + 2.6 * span, 2.2 * span);
  key.target.position.set(L.body.x, L.withers.y - H * 0.5, 0);
  key.castShadow = true;
  const sm = high ? 2048 : 1024;
  key.shadow.mapSize.set(sm, sm);
  const cam = key.shadow.camera;
  cam.left = -span * 1.4;
  cam.right = span * 1.4;
  cam.top = span * 1.4;
  cam.bottom = -span * 1.4;
  cam.near = 0.1;
  cam.far = span * 10 + 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 4;
  g.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdfe9ff, 0.35);
  fill.position.set(L.body.x - 2 * span, L.withers.y + span, 1.5 * span);
  fill.target.position.copy(key.target.position);
  g.add(fill, fill.target);
  return { hemi, key, fill };
}
