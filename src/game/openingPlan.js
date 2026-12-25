// Ce que la ferme doit préparer avant de s'ouvrir, et ce qui peut attendre (laterWarmup.js). Sur un téléphone ordinaire,
// chaque programme de matière fait attendre un quart de seconde ou plus : on ne prépare derrière le voile que ce que
// l'enfant peut voir en arrivant.
//
// - now : tout ce qui est devant elle ou tout près, les bêtes et les gens en entier, et les petits programmes ;
// - aside : visible, mais loin derrière elle ou sur le côté ;
// - hidden : caché (le mobilier des pièces où l'on n'est pas).

import * as THREE from 'three';

const NEAR = 14; // (m) tout autour d'elle : toujours prêt
const HALF_VIEW = Math.PI / 3; // (rad) de part et d'autre du regard : bien plus large que l'écran d'un téléphone debout

const isDrawn = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
const materialsOf = (o) => [o.material].flat().filter(Boolean);
/** Les matières éclairées ont les longs programmes ; les autres ne valent pas qu'on les fasse attendre. */
const isHeavy = (o) => o.isMesh && materialsOf(o).every((m) => m.isMeshStandardMaterial);
/** Une bête ou quelqu'un : ses corps de rechange (de loin, paupières…) doivent être prêts avant qu'il bouge. */
const isAlive = (o) => !!o.userData.entity || o.name === 'avatarBody';

const _sphere = new THREE.Sphere();

/** Loin d'elle et hors de son regard ? view : { eye : où elle est, yaw : vers où elle regarde }. */
function isAside(o, { eye, yaw }) {
  if (o.isInstancedMesh || !o.geometry) return false; // (semés un peu partout)
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  _sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
  const [dx, dz] = [_sphere.center.x - eye.x, _sphere.center.z - eye.z];
  const far = Math.hypot(dx, dz);
  if (far - _sphere.radius < NEAR) return false;
  const turn = Math.atan2(dx, dz) - yaw;
  const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  return off - Math.asin(Math.min(1, _sphere.radius / far)) > HALF_VIEW;
}

/** Quand préparer o ; state : { isHidden, isWhole } de ses parents. */
function momentOf(o, state, view) {
  if (state.isWhole || !isHeavy(o)) return 'now';
  if (state.isHidden) return o.isInstancedMesh ? 'now' : 'hidden';
  return isAside(o, view) ? 'aside' : 'now';
}

/** Les objets de scene, triés : { now, aside, hidden }. Une matière vue tout de suite est prête pour tous ses objets. */
export function planOpening(scene, view) {
  scene.updateMatrixWorld();
  const moments = { now: [], aside: [], hidden: [] };
  const walk = (o, before) => {
    const isHidden = before.isHidden || !o.visible;
    const state = { isHidden, isWhole: before.isWhole || (!isHidden && isAlive(o)) };
    if (isDrawn(o)) moments[momentOf(o, state, view)].push(o);
    for (const child of o.children) walk(child, state);
  };
  walk(scene, { isHidden: false, isWhole: false });
  const soon = new Set(moments.now.flatMap(materialsOf));
  const isSoon = (o) => materialsOf(o).some((m) => soon.has(m));
  const later = (list) => list.filter((o) => !isSoon(o));
  return {
    now: [...moments.now, ...moments.aside.filter(isSoon), ...moments.hidden.filter(isSoon)],
    aside: later(moments.aside),
    hidden: later(moments.hidden),
  };
}

/** Une liste d'objets, comme renderer.compile en attend un. */
export const asObject = (list) => ({ traverse: (f) => list.forEach(f), traverseVisible: () => {} });
