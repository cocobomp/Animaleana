// Le cabinet vétérinaire en 3D, décor de l'examen (src/game/care/vetScene.js) : propre et lumineux, carrelage blanc
// et murs vert d'eau, sol en vinyle clair, une grande fenêtre, l'armoire à pharmacie, l'évier, l'affiche, l'horloge.
// - Petits animaux (chien, chat, lapin) : sur la table d'examen en inox (un tapis antidérapant dessus) ; la table est
//   aussi la balance.
// - Grands animaux (cheval, vache, mouton, chèvre) : debout sur le plateau de la balance au sol, contre le travail (les
//   barres de contention), seulement du côté du fond, pour ne rien cacher de l'animal.
// L'écran de la balance est accroché au mur du fond, au-dessus de l'animal.
//
// Repère des scènes de soin : l'animal au milieu, de profil, la tête vers +x ; on se tient du côté +z.

import * as THREE from 'three';
import { careEnvironment } from './environment.js';
import { tileTexture, vinylTexture, rubberTexture, posterTexture, windowTexture, screenDisplay } from './clinicTextures.js';

/** Hauteur de la table d'examen (m). */
export const TABLE_H = 0.82;
const TABLE_TOP = 0.04;
const MAT_H = 0.012;
const PLATE_H = 0.04;
const WALL_H = 3.2;
const TILE_H = 1.3;
const ROOM_TINT = new THREE.Color(0.98, 1.0, 1.0);
const ENV_INTENSITY = 0.75;
const BACKGROUND = 0xeef5f6;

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
  // 📱 Seuls la table, le travail et ses barres (et l'animal) font de l'ombre : pas les murs, le sol ni les meubles.
  let casts = false;
  const mesh = (geo, mat, pos, rot = null, into = g) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    m.castShadow = casts;
    m.receiveShadow = true;
    into.add(m);
    return m;
  };
  const mat = (o) => keep(new THREE.MeshStandardMaterial(o));

  // L'animal au milieu, posé sur sa table ou sur la balance.
  stage.holder.position.x -= stage.marks.body.x;
  stage.holder.position.z -= stage.marks.body.z;
  const floorY = small ? TABLE_H + TABLE_TOP / 2 + MAT_H : PLATE_H;
  stage.holder.position.y += floorY;
  stage.measure();
  const L = stage.marks;
  const len = Math.max(0.15, L.nose ? L.nose.x - L.tail.x : L.muzzle.x - L.tail.x);
  const H = Math.max(0.1, L.withers.y - floorY);
  const width = Math.max(0.12, L.size?.w ?? H * 0.5);
  const back = -(small ? 1.3 : 1.2 + 0.9 * H);
  const left = -(len * 1.4 + (small ? 1.6 : 2.4));
  const R = { back, left, right: -left, floorY, len, H };

  const room = { mesh, mat, keep, R };
  buildRoom(g, room, small);
  const steel = mat({ color: 0xdfe6ea, metalness: 0.85, roughness: 0.28 });
  casts = true;
  const tableHalf = small ? buildTable(g, room, { len, width, steel }) : 0;
  if (!small) buildStocks(g, room, { len, width, steel });
  casts = false;

  // L'écran de la balance, au mur du fond, au-dessus de l'animal.
  const screen = screenDisplay();
  keep(screen.texture);
  const screenY = small ? TABLE_H + 1.0 : Math.min(WALL_H - 0.4, floorY + H + 0.55);
  mesh(new THREE.BoxGeometry(0.62, 0.32, 0.05), mat({ color: 0xf4f7f8, roughness: 0.4 }), [0, screenY, back + 0.03]);
  const face = mesh(new THREE.PlaneGeometry(0.54, 0.24), keep(new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false })), [0, screenY, back + 0.058]);
  face.castShadow = false;
  screen.at = new THREE.Vector3(0, screenY, back + 0.06);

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
    tableHalf,
    room: R,
    screen,
    lights,
    restore(st) {
      if (st.headless) return;
      env?.dispose();
      env = careEnvironment(st, { tint: ROOM_TINT });
      st.scene.environment = env.texture;
    },
    update() {},
    dispose() {
      env?.dispose();
      for (const x of own) x.dispose?.();
    },
  };
}

/** Le sol, les murs (carrelage en bas, peinture vert d'eau en haut), la fenêtre, l'armoire, l'évier, l'affiche. */
function buildRoom(g, { mesh, mat, keep, R }, small) {
  const vinyl = keep(vinylTexture());
  vinyl.repeat.set(8, 8);
  const floor = mesh(new THREE.PlaneGeometry(24, 24), mat({ map: vinyl, roughness: 0.55 }), [0, 0, 0], [-Math.PI / 2, 0, 0]);
  floor.castShadow = false;
  const tiles = keep(tileTexture());
  tiles.repeat.set(10, 2);
  const tileMat = mat({ map: tiles, roughness: 0.25 });
  const paint = mat({ color: 0xdcefe8, roughness: 0.9 });
  const wall = (w, pos, rotY) => {
    const grp = new THREE.Group();
    grp.position.set(...pos);
    grp.rotation.y = rotY;
    mesh(new THREE.PlaneGeometry(w, TILE_H), tileMat, [0, TILE_H / 2, 0], null, grp);
    mesh(new THREE.PlaneGeometry(w, WALL_H - TILE_H), paint, [0, TILE_H + (WALL_H - TILE_H) / 2, 0], null, grp);
    mesh(new THREE.BoxGeometry(w, 0.05, 0.03), mat({ color: 0x5aa58f, roughness: 0.5 }), [0, TILE_H, 0.015], null, grp);
    g.add(grp);
    return grp;
  };
  wall(24, [0, 0, R.back], 0);
  wall(12, [R.left, 0, R.back + 6], Math.PI / 2);
  // La grande fenêtre (lumière du jour), à droite.
  const winX = small ? 1.5 : R.len * 0.6 + 1.4;
  mesh(new THREE.PlaneGeometry(1.6, 1.2), keep(new THREE.MeshBasicMaterial({ map: keep(windowTexture()), toneMapped: false })), [winX, 1.95, R.back + 0.01]);
  const frame = mat({ color: 0xffffff, roughness: 0.4 });
  for (const [w, h, x, y] of [[1.72, 0.07, 0, 0.62], [1.72, 0.07, 0, -0.62], [0.07, 1.3, -0.82, 0], [0.07, 1.3, 0.82, 0], [0.05, 1.2, 0, 0]]) {
    mesh(new THREE.BoxGeometry(w, h, 0.06), frame, [winX + x, 1.95 + y, R.back + 0.03]);
  }
  // L'armoire à pharmacie (portes blanches, croix verte) et l'évier, à gauche.
  const cabX = small ? -1.6 : -(R.len * 0.6 + 1.6);
  mesh(new THREE.BoxGeometry(1.0, 1.9, 0.45), mat({ color: 0xf6f8f8, roughness: 0.5 }), [cabX, 0.95, R.back + 0.23]);
  const green = mat({ color: 0x2fa36b, roughness: 0.5 });
  mesh(new THREE.BoxGeometry(0.22, 0.07, 0.02), green, [cabX, 1.55, R.back + 0.465]);
  mesh(new THREE.BoxGeometry(0.07, 0.22, 0.02), green, [cabX, 1.55, R.back + 0.465]);
  const handle = mat({ color: 0x9aa6ad, metalness: 0.8, roughness: 0.3 });
  for (const x of [-0.06, 0.06]) mesh(new THREE.BoxGeometry(0.02, 0.24, 0.03), handle, [cabX + x, 1.0, R.back + 0.47]);
  const sinkX = cabX - 1.25;
  mesh(new THREE.BoxGeometry(1.2, 0.9, 0.6), mat({ color: 0xe8eef0, roughness: 0.6 }), [sinkX, 0.45, R.back + 0.3]);
  mesh(new THREE.BoxGeometry(1.24, 0.04, 0.64), mat({ color: 0xc9d3d8, metalness: 0.7, roughness: 0.3 }), [sinkX, 0.92, R.back + 0.31]);
  // L'affiche et l'horloge.
  mesh(new THREE.PlaneGeometry(0.55, 0.73), keep(new THREE.MeshStandardMaterial({ map: keep(posterTexture()), roughness: 0.7 })), [cabX + 1.0, 1.75, R.back + 0.01]);
  const clock = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 32), mat({ color: 0xffffff, roughness: 0.4 }), [cabX, 2.35, R.back + 0.03], [Math.PI / 2, 0, 0]);
  clock.castShadow = false;
  const hand = mat({ color: 0x22313a });
  mesh(new THREE.BoxGeometry(0.015, 0.12, 0.01), hand, [cabX, 2.39, R.back + 0.055]);
  mesh(new THREE.BoxGeometry(0.09, 0.015, 0.01), hand, [cabX + 0.04, 2.35, R.back + 0.055]);
}

/** La table d'examen en inox sur son pied, le tapis antidérapant dessus. Renvoie sa demi-longueur. */
function buildTable(g, { mesh, mat, keep }, { len, width, steel }) {
  const tl = Math.max(0.9, len * 1.7);
  const td = Math.max(0.55, width * 3);
  mesh(new THREE.BoxGeometry(tl, TABLE_TOP, td), steel, [0, TABLE_H, 0]);
  const rubber = keep(rubberTexture());
  rubber.repeat.set(tl * 4, td * 4);
  mesh(new THREE.BoxGeometry(tl * 0.86, MAT_H, td * 0.8), mat({ map: rubber, roughness: 0.95 }), [0, TABLE_H + TABLE_TOP / 2 + MAT_H / 2, 0]);
  mesh(new THREE.CylinderGeometry(0.07, 0.09, TABLE_H - 0.1, 20), steel, [0, (TABLE_H - 0.1) / 2 + 0.06, 0]);
  mesh(new THREE.BoxGeometry(tl * 0.5, 0.06, td * 0.7), mat({ color: 0x8e9ba3, metalness: 0.6, roughness: 0.4 }), [0, 0.03, 0]);
  // Le lampadaire d'examen au-dessus de la table : un grand disque lumineux.
  const lampY = TABLE_H + 1.45;
  mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.1, 32), mat({ color: 0xf5f7f8, roughness: 0.3 }), [0.2, lampY, -0.1]);
  const glow = mesh(new THREE.CircleGeometry(0.24, 32), keep(new THREE.MeshBasicMaterial({ color: 0xfffbe8, toneMapped: false })), [0.2, lampY - 0.051, -0.1], [Math.PI / 2, 0, 0]);
  glow.castShadow = false;
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 10), steel, [0.2, lampY + 0.65, -0.1]);
  return tl / 2;
}

/** Le travail : le plateau de la balance au sol (bords jaunes), les poteaux et les barres du côté du fond. */
function buildStocks(g, { mesh, mat, R }, { len, width, steel }) {
  const pl = len * 1.45;
  const pw = Math.max(0.6, width * 2.4);
  mesh(new THREE.BoxGeometry(pl, PLATE_H, pw), mat({ color: 0x6f7c86, metalness: 0.6, roughness: 0.5 }), [0, PLATE_H / 2, 0]);
  const yellow = mat({ color: 0xf2c230, roughness: 0.6 });
  for (const z of [-pw / 2, pw / 2]) mesh(new THREE.BoxGeometry(pl, PLATE_H + 0.004, 0.05), yellow, [0, PLATE_H / 2, z]);
  const H = R.H;
  const post = Math.max(0.035, H * 0.03);
  const px = pl / 2 + post;
  const farZ = -pw / 2 - 0.12;
  const pipe = mat({ color: 0x3f8f7a, metalness: 0.5, roughness: 0.45 });
  // (seulement au fond : les poteaux et les barres de notre côté cacheraient le flanc et la tête qu'on examine)
  for (const x of [-px, px]) mesh(new THREE.CylinderGeometry(post, post, H * 1.1, 14), pipe, [x, H * 0.55, farZ]);
  for (const k of [0.45, 0.85]) {
    const bar = mesh(new THREE.CylinderGeometry(post * 0.8, post * 0.8, px * 2, 12), steel, [0, H * k, farZ], [0, 0, Math.PI / 2]);
    bar.castShadow = true;
  }
}

/** Lumière du cabinet : un ciel blanc, une grande lumière douce de face qui porte les ombres, un contre-jour. */
function buildLights(g, { L, small, H, len, high }) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcdd8dc, 1.15);
  g.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6ea, 2.1);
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
  const fill = new THREE.DirectionalLight(0xe6f0ff, 0.7);
  fill.position.set(L.body.x - 2 * span, L.withers.y + span, 1.5 * span);
  fill.target.position.copy(key.target.position);
  g.add(fill, fill.target);
  return { hemi, key, fill };
}
