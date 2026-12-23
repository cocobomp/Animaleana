// Les pas des personnages qui marchent dans la ferme : leur animation (avatarGait.js) les annonce ici, les traces
// (groundTracks.js) les relisent à chaque image. File courte et réutilisée ; personne ne lit : les vieux pas sont perdus.

const MAX_FALLS = 24;
const falls = Array.from({ length: MAX_FALLS }, () => ({ x: 0, z: 0, yaw: 0, size: 1, speed: 0 }));
let count = 0;

export function pushFootfall(x, z, yaw, size, speed) {
  if (count >= MAX_FALLS) return;
  Object.assign(falls[count], { x, z, yaw, size, speed });
  count += 1;
}

/** Lit et vide la file. */
export function drainFootfalls(read) {
  for (let i = 0; i < count; i++) read(falls[i]);
  count = 0;
}
