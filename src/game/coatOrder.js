// La robe d'une bête se calcule point par point (taches, sens du poil, reflets) : de près, un cheval coûte plus que tout le
// décor. Elle se dessine donc après ce qui peut la cacher (la selle, la cavalière, l'herbe, une barrière) : la carte
// graphique saute les points cachés. L'image est la même.

/** Après les autres choses pleines (0), avant le sol (World.js : GROUND_ORDER), qui ne cache jamais une bête. */
export const COAT_ORDER = 0.5;

/** La peau d'une bête : un maillage à os et plein ; ni ses crins ni ses mèches découpées, qui la cachent. */
const isCoat = (o) => !!o.isSkinnedMesh && [o.material].flat().every((m) => !m.transparent && !m.alphaTest);

/** Range la robe d'un modèle (root) après le reste. */
export function drawCoatLate(root) {
  root.traverse((o) => {
    if (isCoat(o)) o.renderOrder = COAT_ORDER;
  });
}
