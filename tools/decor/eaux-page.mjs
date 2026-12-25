// Le côté « page » de eaux.mjs : chargé dans le jeu par le serveur de Vite, il ne lui change rien pour de bon.

const COTES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const HERBE = /near-grass|tall-grass|blades/;
const LOIN = 1500; // (m)
const LOT = 32_768; // (octets : une chaîne de caractères ne se fabrique pas d'un coup)

const jeu = () => globalThis.animaleana.game;
const matiere = (o) => [].concat(o.material ?? [])[0];

/** Les eaux du lieu qui montrent une photo : { nom: [x, y, z] du milieu de la première }. */
export function trouverEaux() {
  const { scene } = jeu();
  const eaux = {};
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const { waterPhoto, basin } = matiere(o)?.userData ?? {};
    if (waterPhoto) eaux[waterPhoto] ??= o.localToWorld(basin.uAt.value.clone()).toArray();
  });
  return eaux;
}

/** Amène la joueuse près de l'eau : le décor de près s'y dessine. */
export function approcher([x, , z]) {
  const { player, rig, world } = jeu();
  player.position.set(x + 3, world.heightAt(x + 3, z), z);
  rig.reset();
}

/** Cache ce qui bouge, le ciel, l'herbe et les eaux ; renvoie de quoi tout remontrer. */
function cacher() {
  const game = jeu();
  const { scene, world } = game;
  const caches = [];
  const cache = (o) => {
    if (!o?.visible) return;
    o.visible = false;
    caches.push(o);
  };
  for (const o of [world.sky, world.clouds?.mesh, world.moon, world.stars]) cache(o);
  for (const e of [game.player, ...game.allEntities()]) cache(e.root);
  scene.traverse((o) => {
    const estHerbe = HERBE.test(matiere(o)?.customProgramCacheKey?.() ?? '') || o.geometry?.isInstancedBufferGeometry;
    if (o.isSkinnedMesh || o.isPoints || o.isSprite || estHerbe || matiere(o)?.userData?.waterPhoto) cache(o);
  });
  return () => caches.forEach((o) => { o.visible = true; });
}

/** Un côté du décor, sur fond noir puis sur fond blanc : la différence donne le ciel, qui restera transparent. */
function prendreCote({ cam, toile, face }) {
  const { renderer, scene } = jeu();
  const [noir, blanc] = [0x000000, 0xffffff].map((couleur) => {
    renderer.setClearColor(couleur, 1);
    renderer.render(scene, cam);
    toile.drawImage(renderer.domElement, 0, 0, face, face);
    return toile.getImageData(0, 0, face, face).data;
  });
  return { noir, blanc, vue: cam.matrixWorldInverse.clone() };
}

/** Les six côtés vus depuis oeil ; pres : rien de plus proche (m). */
function prendreCotes({ oeil, face, pres }) {
  const { renderer, scene, camera } = jeu();
  const cam = camera.clone();
  Object.assign(cam, { fov: 90, aspect: 1, near: pres, far: LOIN });
  cam.updateProjectionMatrix();
  cam.position.set(...oeil);
  const toile = Object.assign(document.createElement('canvas'), { width: face, height: face }).getContext('2d', { willReadFrequently: true });
  const avant = { fond: scene.background, ratio: renderer.getPixelRatio() };
  scene.background = null;
  renderer.setPixelRatio(1);
  renderer.setSize(face, face, false);
  const cotes = COTES.map(([x, y, z]) => {
    cam.up.set(0, y ? 0 : 1, y ? 1 : 0);
    cam.lookAt(oeil[0] + x, oeil[1] + y, oeil[2] + z);
    cam.updateMatrixWorld(true);
    return prendreCote({ cam, toile, face });
  });
  scene.background = avant.fond;
  renderer.setPixelRatio(avant.ratio);
  renderer.setSize(innerWidth, innerHeight);
  return cotes;
}

/** Ajoute à somme la couleur vue dans une direction, déjà multipliée par son opacité, et cette opacité. */
function lire(somme, { cotes, face, dir }, [x, y, z]) {
  const grands = [x, y, z].map(Math.abs);
  const axe = grands.indexOf(Math.max(...grands));
  const { noir, blanc, vue } = cotes[axe * 2 + ([x, y, z][axe] < 0 ? 1 : 0)];
  dir.set(x, y, z).transformDirection(vue);
  const point = (v) => Math.min(face - 1, Math.max(0, Math.floor((v / 2 + 0.5) * face)));
  const at = (point(dir.y / dir.z) * face + point(dir.x / -dir.z)) * 4;
  for (let c = 0; c < 3; c++) {
    somme[c] += noir[at + c];
    somme[3] += (255 - (blanc[at + c] - noir[at + c])) / 3;
  }
}

/** Range les six côtés en une image ronde : le zénith au milieu, l'horizon sur le cercle (stillWater.js, around). */
function arrondir({ cotes, face, taille, finesse }) {
  const pixels = new Uint8ClampedArray(taille * taille * 4); // (borné : un point à 256 deviendrait un trou)
  const lecture = { cotes, face, dir: jeu().camera.position.clone() };
  const nombre = finesse * finesse;
  const place = (i, k) => ((i + (k + 0.5) / finesse) / taille) * 2 - 1;
  for (let i = 0; i < taille * taille; i++) {
    const somme = [0, 0, 0, 0];
    for (let k = 0; k < nombre; k++) {
      const px = place(i % taille, k % finesse);
      const pz = -place(Math.floor(i / taille), Math.floor(k / finesse)); // (la ligne du haut : z positif)
      const y = (1 - px * px - pz * pz) / (1 + px * px + pz * pz);
      lire(somme, lecture, [px * (1 + y), y, pz * (1 + y)]);
    }
    somme.forEach((v, c) => { pixels[i * 4 + c] = Math.round(v / nombre); });
  }
  return pixels;
}

/** Photographie les alentours depuis oeil. Renvoie les pixels RGBA de l'image ronde, en base64. */
export function photoRonde({ oeil, taille, face, pres, finesse }) {
  const remontrer = cacher();
  const cotes = prendreCotes({ oeil, face, pres });
  remontrer();
  const pixels = arrondir({ cotes, face, taille, finesse });
  let texte = '';
  for (let i = 0; i < pixels.length; i += LOT) texte += String.fromCharCode(...pixels.subarray(i, i + LOT));
  return btoa(texte);
}
