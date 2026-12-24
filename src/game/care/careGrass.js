// L'herbe des scènes de soin dehors : le sol (la photo d'un gazon, nette de près : closeGround.js ; jaunie l'hiver :
// winterGrass.js), des touffes en cartes, de vrais brins autour de l'animal, et les fleurs de la saison. Le pré du cheval
// (stall.js), celui du bétail (farmBarn.js), le jardin (home.js), l'enclos du lapin (hutch.js), le pré des chèvres
// (paddock.js) et le tour du rond de longe (roundPen.js) la prennent ici.

import * as THREE from 'three';

import { bladeTuft } from '../models/nearGrass.js';
import { GRASS_PHOTO, textureCopy } from '../textureAssets.js';
import { closeGround } from './closeGround.js';
import { grassTexture, tuftTexture } from './paddock.js';
import { rng } from './textures.js';
import { strawGrass, GRASS_LUMA } from './winterGrass.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Couleur de l'herbe selon la saison (multipliée par la texture). */
export const GRASS_TINT = { spring: 0xe8f4cf, summer: 0xdfe8cf, autumn: 0xe0d8ae, winter: 0xd8d0a4 };
// L'herbe photographiée (textureAssets.js) : une dalle de PHOTO_TILE m, plus sombre et plus olive que l'herbe peinte
// (sa teinte l'éclaircit et la ravive : PHOTO_BOOST multiplie la couleur de la saison), et le relief de ses brins.
const PHOTO_TILE = 2.4;
export const PHOTO_BOOST = new THREE.Color(1.3, 1.5, 1.3);
// L'hiver, la photo (un gazon d'été bien vert) est ternie vers l'olive et la paille : moins de vert, plus de rouge et de
// bleu (elle en a très peu : le jaune pâle de l'herbe sèche).
const PHOTO_BOOST_WINTER = new THREE.Color(1.75, 1.38, 2.4);
/** Ce qui ravive la photo de l'herbe selon la saison (multiplié à la couleur de la saison). */
export const photoBoost = (season) => (season === 'winter' ? PHOTO_BOOST_WINTER : PHOTO_BOOST);
const PHOTO_RELIEF = 0.8;
// Vrais brins d'herbe autour de lui : touffes selon la qualité, leur forme (nearGrass.js), couleur selon la saison.
const BLADES = { high: 1500, low: 560 };
const BLADE_SHAPE = { blades: 5, wide: 0.9, tall: 0.62, spread: 0.3 };
// (l'hiver, des brins secs et fins : larges, ils se découpaient en lames sur la neige)
const BLADE_SHAPE_WINTER = { blades: 8, wide: 0.3, tall: 0.55, spread: 0.3 };
const BLADE_TINT = { spring: 0x86a648, summer: 0x6d933c, autumn: 0x9a9350, winter: 0xb9aa7c };
/**
 * L'herbe : un grand sol, des touffes (cartes en croix, une seule instance) et des fleurs. o : { x0, x1, z0, z1 }
 * (la zone où semer), keepOut (rectangle sans touffes hautes : là où il se tient), season, high, seed, flowers, bladesFrom (z à
 * partir duquel poussent les vrais brins : devant des dalles), blades ({ zone: { x0, x1, z0, z1 }, size } : les vrais
 * brins serrés autour d'un petit animal, à sa taille).
 * Renvoie { group, mats } (mats : les matières du sol, que la pluie mouille et que la neige blanchit).
 */
export function grassField(keep, { x0 = -6, x1 = 6, z0 = -6, z1 = 4, keepOut = null, season = 'summer', high = true, seed = 12, flowers = 60, size = 60, bladesFrom = z0, blades: near = {} } = {}) {
  const g = new THREE.Group();
  const r = rng(seed);
  const groundMat = keep(grassGround(keep, size, season));
  groundMat.userData.main = true; // (le sol lui-même : en voyage, il devient sable ou terre rouge, away.js)
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  ground.receiveShadow = true;
  g.add(ground);
  const tuftMat = keep(new THREE.MeshStandardMaterial({ map: keep(tuftTexture()), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, color: season === 'autumn' ? 0xe8dcb0 : 0xffffff }));
  tuftMat.userData.tuft = true;
  // (l'hiver, les touffes sèches : paille pâle, plus claires que le sol)
  if (season === 'winter') strawGrass(tuftMat, { luma: GRASS_LUMA.tuft, gain: 1.25, isTuft: true });
  const tuftGeo = keep(new THREE.PlaneGeometry(1, 1));
  tuftGeo.translate(0, 0.5, 0);
  const nT = high ? 360 : 220;
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, nT * 2);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = V();
  let k = 0;
  for (let i = 0; i < nT; i++) {
    const x = x0 + r() * (x1 - x0);
    const z = z0 + r() * (z1 - z0);
    const inside = keepOut && x > keepOut.x0 && x < keepOut.x1 && z > keepOut.z0 && z < keepOut.z1;
    if (inside && r() < 0.8) continue;
    // (cartes découpées : de trop près, autour d'un petit animal, seulement les vrais brins)
    if (near.zone && z > near.zone.z0) continue;
    const h = (0.05 + r() * 0.09) * (inside ? 0.6 : 1);
    for (const a of [0, Math.PI / 2]) {
      e.set(0, r() * 3 + a, 0);
      q.setFromEuler(e);
      s.set(h * 1.3, h, h * 1.3);
      m4.compose(V(x, 0, z), q, s);
      tufts.setMatrixAt(k++, m4);
    }
  }
  tufts.count = k;
  tufts.receiveShadow = true;
  tufts.userData.grass = true; // (sous la neige, l'herbe disparaît : ambience.js)
  g.add(tufts);
  const blades = bladeMeadow(keep, { x0, x1, z0: bladesFrom, z1, ...near.zone, bladeSize: near.size, keepOut, season, high, seed: seed + 100 });
  g.add(blades);
  // fleurs : pâquerettes au printemps et l'été, boutons d'or, quelques feuilles mortes l'automne
  const nF = season === 'winter' ? 0 : season === 'autumn' ? Math.round(flowers * 0.6) : season === 'spring' ? Math.round(flowers * 1.4) : flowers;
  if (nF > 0) {
    const petal = keep(new THREE.CircleGeometry(0.013, 8));
    petal.rotateX(-Math.PI / 2);
    const col = season === 'autumn' ? [0xc8642c, 0xd89a3a, 0x8a4a24] : [0xfbfaf4, 0xfbfaf4, 0xf4d23c];
    const mats = col.map((c) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })));
    const per = Math.ceil(nF / mats.length);
    for (const mt of mats) {
      const inst = new THREE.InstancedMesh(petal, mt, per);
      for (let i = 0; i < per; i++) {
        const x = x0 + r() * (x1 - x0);
        const z = z0 + r() * (z1 - z0);
        const sc = season === 'autumn' ? 1.6 : 1;
        m4.compose(V(x, 0.012 + r() * 0.02, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sc, 1, sc * 0.8));
        inst.setMatrixAt(i, m4);
      }
      inst.userData.grass = true;
      g.add(inst);
    }
  }
  return { group: g, mats: [groundMat, tuftMat, blades.material], ground };
}

/** Des touffes de vrais brins sur la zone (plus rases sous lui) : sombres au pied, claires au bout, chacune sa teinte. */
export function bladeMeadow(keep, { x0, x1, z0, z1, bladeSize = 1, keepOut, season, high, seed }) {
  const r = rng(seed);
  const geo = keep(bladeTuft(season === 'winter' ? BLADE_SHAPE_WINTER : BLADE_SHAPE));
  const p = geo.attributes.position;
  const shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) shade.fill(0.45 + 0.75 * Math.min(1, p.getY(i) / 0.09), i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  // (éclairés pareil des deux côtés : pas de brin noir)
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
  };
  mat.customProgramCacheKey = () => 'care-blades';
  mat.userData.blades = true;
  if (season === 'winter') mat.userData.straw = true; // (déjà couleur paille)
  const n = high ? BLADES.high : BLADES.low;
  const im = new THREE.InstancedMesh(geo, mat, n);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = V(0, 1, 0);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0);
    const z = z0 + r() * (z1 - z0);
    const isTrodden = keepOut && x > keepOut.x0 && x < keepOut.x1 && z > keepOut.z0 && z < keepOut.z1;
    const s = (0.65 + r() * 0.6) * (isTrodden ? 0.45 : 1) * bladeSize;
    im.setMatrixAt(i, m4.compose(V(x, -0.004, z), q.setFromAxisAngle(up, r() * 6.283), V(s, s, s)));
    im.setColorAt(i, c.setHex(BLADE_TINT[season] ?? BLADE_TINT.summer).multiplyScalar(0.72 + r() * 0.5));
  }
  im.receiveShadow = true;
  im.userData.grass = true; // (sous la neige, l'herbe disparaît : ambience.js)
  return im;
}

/**
 * La matière du sol herbeux (size : son côté, en m) : l'herbe photographiée si elle est chargée (textureAssets.js),
 * sinon l'herbe peinte.
 */
export function grassGround(keep, size, season) {
  const winter = season === 'winter';
  const tint = new THREE.Color(GRASS_TINT[season] ?? GRASS_TINT.summer);
  const photo = textureCopy(GRASS_PHOTO.color);
  const relief = photo ? textureCopy(GRASS_PHOTO.normal) : null;
  if (!photo || !relief) {
    const tex = keep(grassTexture());
    tex.repeat.set(size / 3.6, size / 3.6);
    const painted = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, color: winter ? 0xffffff : tint });
    // (l'hiver : le pré jauni, paille et olive — winterGrass.js ; la couleur blanche laisse la paille seule décider)
    return winter ? strawGrass(painted, { luma: GRASS_LUMA.painted }) : painted;
  }
  for (const tex of [keep(photo), keep(relief)]) tex.repeat.set(size / PHOTO_TILE, size / PHOTO_TILE);
  const mat = closeGround(new THREE.MeshStandardMaterial({
    map: photo,
    normalMap: relief,
    normalScale: new THREE.Vector2(PHOTO_RELIEF, PHOTO_RELIEF),
    roughness: 1,
    color: winter ? new THREE.Color(0xffffff) : tint.multiply(photoBoost(season)),
  }));
  return winter ? strawGrass(mat, { luma: GRASS_LUMA.photo }) : mat;
}
