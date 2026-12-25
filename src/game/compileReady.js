// Préparer les programmes d'un objet sans bloquer, à la place de renderer.compileAsync : la boucle d'attente de three.js
// relit les matières sans vérifier qu'elles existent encore. Un animal retiré pendant l'attente la faisait échouer hors
// de toute promesse, et celui qui attendait ne reprenait jamais (bête du refuge invisible, vignettes arrêtées).

const POLL_MS = 10;

/** Une matière est prête quand son programme l'est, ou qu'elle n'en a plus (libérée entre-temps). */
const isReady = (renderer, material) => renderer.properties.get(material).currentProgram?.isReady() ?? true;

/** Lance la préparation tout de suite ; la promesse se tient quand toutes les matières encore là sont prêtes. */
export function compileReady(renderer, object, { camera, scene = null }) {
  const waiting = renderer.compile(object, camera, scene);
  return new Promise((resolve) => {
    const look = () => {
      for (const material of waiting) if (isReady(renderer, material)) waiting.delete(material);
      if (waiting.size) setTimeout(look, POLL_MS);
      else resolve(object);
    };
    // (comme three.js : sans compilation en parallèle, demander l'état attendrait la carte)
    if (renderer.extensions.has('KHR_parallel_shader_compile')) look();
    else setTimeout(look, POLL_MS);
  });
}
