// Fabriquer les programmes de dessin un par un. Sur bien des téléphones, la page est bloquée tant qu'un programme n'est
// pas prêt : demandés tous ensemble, ils figent l'écran plusieurs secondes ; un à la fois, un dixième de seconde chacun.

import { asObject, planOpening } from './openingPlan.js';

const materialsOf = (o) => [o.material].flat().filter(Boolean);

/** Les objets de scene qui se dessinent ; opening : { view }, sans ce qu'on ne voit pas en arrivant (openingPlan.js). */
function drawnObjects(scene, opening) {
  if (opening) {
    const { now, aside } = planOpening(scene, opening.view);
    return [...now, ...aside];
  }
  const all = [];
  scene.traverseVisible((o) => { if (o.material) all.push(o); });
  return all;
}

/**
 * Demande et finit le programme de chaque matière de scene, l'une après l'autre. target : { renderer, scene, camera,
 * opening } ; o : { pace() : une pause s'il le faut, isStopped() }. Renvoie le nombre de matières préparées.
 */
export async function finishPrograms({ renderer, scene, camera, opening }, { pace, isStopped }) {
  const done = new Set();
  camera.updateMatrixWorld();
  for (const o of drawnObjects(scene, opening)) {
    const fresh = materialsOf(o).filter((m) => !done.has(m) && !renderer.properties.get(m).currentProgram);
    for (const m of materialsOf(o)) done.add(m);
    if (!fresh.length) continue;
    renderer.compile(asObject([o]), camera, scene);
    for (const m of fresh) renderer.properties.get(m).currentProgram?.getUniforms();
    await pace();
    if (isStopped()) break;
  }
  return done.size;
}
