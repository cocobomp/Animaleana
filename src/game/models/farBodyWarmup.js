// Préparer les robes de loin (farBody.js) avant la première image de la ferme : toutes les bêtes déjà là passent au four, une
// par image, puis chaque robe lue est dessinée une fois. Plus rien ne se fabrique ensuite, quand on s'éloigne d'une bête.
// (Une bête qui arrive en pleine partie : objectWarmup.js dessine ses robes, et le four la cuit aussitôt.)

import { FarBodyOven } from './farBodyOven.js';

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

/** draw(meshes) : une image de scene dans un seul pixel, eux seuls visibles ; stopped() : abandonner. */
export async function warmFarBodies(scene, { draw, stopped }) {
  const oven = FarBodyOven.of(scene);
  if (!oven) return;
  oven.warmPacks();
  for (let left = oven.bodies().length; left > 0 && oven.next(); left--) {
    draw([]); // (le four travaille à la fin d'une image de la scène, même vide)
    await nextFrame();
    if (stopped()) return;
  }
  const twins = oven.bodies().flatMap((body) => body.pieces.map((piece) => piece.twin));
  if (!twins.length) return;
  for (const twin of twins) twin.visible = true;
  draw(twins);
  for (const twin of twins) twin.visible = false;
}
