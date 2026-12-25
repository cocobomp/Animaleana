// Le moment où la première image de la ferme est vraiment là. Sur un téléphone Android, la carte graphique met encore
// plusieurs secondes à la finir après l'avoir reçue : le voile partait trop tôt, sur un écran tout bleu (vu le 24.12 sur un
// Galaxy A15 et un A16).

const LONGEST_WAIT_MS = 12000; // une carte qui ne répond pas ne garde pas le joueur derrière le voile

/** Appelle onReady une seule fois, quand les images demandées jusqu'ici sont finies (ou après maxMs). */
export function whenImageIsReady(gl, onReady, { maxMs = LONGEST_WAIT_MS, nextFrame = (f) => requestAnimationFrame(f), now = () => performance.now() } = {}) {
  if (!gl?.fenceSync) return void onReady();
  const start = now();
  // (deux images d'écran : la boucle du jeu a dessiné au moins une fois la ferme)
  nextFrame(() => nextFrame(() => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const look = () => {
      const isPending = fence && !gl.isContextLost() && now() - start < maxMs
        && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED;
      if (isPending) return void nextFrame(look);
      gl.deleteSync(fence);
      onReady();
    };
    look();
  }));
}
