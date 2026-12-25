// La robe d'un animal posé (refuge, animalerie), cuite dans une image. Le pelage est calculé à chaque point de l'écran
// (taches, mèches, relief : dogCoat.js, catCoat.js, rabbitCoat.js) : quatre petits vus de près coûtaient plus cher que
// toute la pièce. Ici, on le calcule une fois, dans une petite image où chaque triangle de l'animal a sa case ; ensuite
// il se dessine comme un meuble : même silhouette, mêmes couleurs, mêmes poses. Les programmes se compilent sans
// bloquer l'image : l'animal se montre quand tout est prêt (et si quelque chose manque, il garde sa robe calculée).

import * as THREE from 'three';

import { compileReady } from './compileReady.js';

const CELL = 8; // (points d'image) le côté d'une case ; deux triangles par case
const INSET = 1.1; // la part de la case qu'on ne lit pas (le bord, où deux triangles se touchent)

/** Côté de l'image et cases par ligne pour n triangles. */
export function atlasSize(triangles) {
  const perRow = Math.ceil(Math.sqrt(triangles / 2));
  return { perRow, size: perRow * CELL };
}

/** Les coins (en points d'image) du triangle t : le bas de sa case, ou le haut ; toujours dans le même sens. */
export function cellCorners(t, perRow, inset = 0) {
  const cell = t >> 1;
  const x = (cell % perRow) * CELL;
  const y = Math.floor(cell / perRow) * CELL;
  const far = CELL - inset * 2.4; // (l'hypoténuse s'écarte plus que les côtés)
  return t % 2
    ? [[x + CELL - inset, y + CELL - inset], [x + CELL - far, y + CELL - inset], [x + CELL - inset, y + CELL - far]]
    : [[x + inset, y + inset], [x + far, y + inset], [x + inset, y + far]];
}

/** La géométrie, un triangle par case : bakeAt (où l'on peint) et bakeUv (où l'on lit), de 0 à 1. */
export function atlasGeometry(source) {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  geo.userData = {};
  const n = geo.attributes.position.count / 3;
  const { perRow, size } = atlasSize(n);
  const at = new Float32Array(n * 6);
  const uv = new Float32Array(n * 6);
  for (let t = 0; t < n; t++) {
    at.set(cellCorners(t, perRow).flat().map((v) => v / size), t * 6);
    uv.set(cellCorners(t, perRow, INSET).flat().map((v) => v / size), t * 6);
  }
  geo.setAttribute('bakeAt', new THREE.BufferAttribute(at, 2));
  geo.setAttribute('bakeUv', new THREE.BufferAttribute(uv, 2));
  return { geo, size };
}

/** Copie de la matière coat dont on retouche les programmes après elle ; key : son nom dans le cache de three.js. */
function derive(coat, key, edit) {
  const m = coat.clone();
  m.onBeforeCompile = (sh, renderer) => {
    coat.onBeforeCompile(sh, renderer);
    edit(sh);
  };
  m.customProgramCacheKey = () => `${key}|${coat.customProgramCacheKey()}`;
  return m;
}

/** Peint la robe à plat : la couleur (en racine, pour garder les sombres) et la rugosité. */
const paintMaterial = (coat) => {
  const m = derive(coat, 'bake-paint-v1', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bakeAt;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position = vec4(bakeAt * 2.0 - 1.0, 0.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <dithering_fragment>', 'gl_FragColor = vec4(sqrt(clamp(diffuseColor.rgb, 0.0, 1.0)), clamp(roughnessFactor, 0.0, 1.0));');
  });
  Object.assign(m, { side: THREE.DoubleSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, fog: false, envMap: null });
  return m;
};

/** L'animal habillé de l'image : les sommets de la robe (volume du poil, coupe), et une matière ordinaire. */
const wornMaterial = (coat, map) => derive(coat, 'bake-worn-v1', (sh) => {
  sh.uniforms.bakeMap = { value: map };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 bakeUv;\nvarying vec2 vBakeUv;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakeUv = bakeUv;');
  sh.fragmentShader = THREE.ShaderLib.standard.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D bakeMap;\nvarying vec2 vBakeUv;')
    .replace('#include <map_fragment>', '')
    .replace('#include <color_fragment>', 'vec4 baked = texture2D(bakeMap, vBakeUv);\ndiffuseColor.rgb = baked.rgb * baked.rgb;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = baked.a;');
});

/** Compile les matières d'un objet sans bloquer (si le navigateur le permet), pour la cible où il sera peint. */
function ready(renderer, object, { camera, scene, target = null }) {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const done = compileReady(renderer, object, { camera, scene });
  renderer.setRenderTarget(before);
  return done;
}

/**
 * Cuit la robe de model (son coatMesh) et l'en habille ; holder, qui le porte, reste caché jusque-là.
 * game : { renderer, scene, camera }.
 * Renvoie dispose() : à appeler avant de libérer le modèle (il retrouve sa robe calculée).
 */
export function bakeCoat({ renderer, scene, camera }, model, holder) {
  const mesh = model.coatMesh;
  if (!mesh?.isSkinnedMesh || !renderer?.compile || !renderer.capabilities?.isWebGL2) return () => {};
  const coat = mesh.material;
  const source = mesh.geometry;
  const { geo, size } = atlasGeometry(source);
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false });
  const paint = paintMaterial(coat);
  const worn = wornMaterial(coat, target.texture);
  let isGone = false;
  const bench = new THREE.Scene();
  const flat = new THREE.SkinnedMesh(geo, paint);
  flat.bind(mesh.skeleton, mesh.bindMatrix);
  flat.frustumCulled = false;
  bench.add(flat);
  const eye = new THREE.OrthographicCamera();
  const undress = () => {
    mesh.geometry = source;
    mesh.material = coat;
  };
  mesh.geometry = geo;
  mesh.material = worn;
  holder.visible = false;
  Promise.all([ready(renderer, flat, { camera: eye, scene: bench, target }), ready(renderer, holder, { camera, scene })]).then(() => {
    if (isGone) return;
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    Object.assign(renderer.shadowMap, { autoUpdate: false, needsUpdate: false });
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(bench, eye);
    renderer.setRenderTarget(before);
    Object.assign(renderer.shadowMap, { autoUpdate, needsUpdate });
    paint.dispose();
  }).catch((err) => {
    console.warn('Robe non cuite, on garde la robe calculée.', err?.message ?? err);
    if (!isGone) undress();
  }).finally(() => {
    holder.visible = true;
  });
  return () => {
    isGone = true;
    undress();
    for (const x of [target, paint, worn, geo]) x.dispose();
  };
}
