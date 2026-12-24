// Les nuages du ciel, découpés dans de vraies photos de ciel (tools/decor/nuages.mjs ; Poly Haven, CC0) : la planche, et
// la place de chacun dessus. La couleur de l'image est une clarté (0 : à l'ombre, 1 : au soleil) ; la teinte vient de
// l'heure et de la météo (cloudSprites.js).

export const CLOUD_SHEET = 'ciel-nuages.webp';

/**
 * u, v, w, h : sa place (parts de la largeur et de la hauteur de la planche, depuis le haut à gauche) ; ratio : sa hauteur
 * pour une largeur de 1 ; side : de quel côté il est éclairé (-1 : sa gauche, 1 : sa droite).
 */
export const CLOUDS = {
  bank: { u: 0.1992, v: 0.751, w: 0.4961, h: 0.124, ratio: 0.2343, side: 0.7 },
  giant: { u: 0.0039, v: 0.0042, w: 0.4922, h: 0.3578, ratio: 0.6815, side: 1.0 },
  flock: { u: 0.5, v: 0.0042, w: 0.4961, h: 0.2286, ratio: 0.4321, side: 0.3 },
  isle: { u: 0.4238, v: 0.8839, w: 0.2402, h: 0.0943, ratio: 0.3679, side: 0.7 },
  crown: { u: 0.4043, v: 0.5813, w: 0.2891, h: 0.1448, ratio: 0.4696, side: 0.6 },
  tower: { u: 0.2969, v: 0.3661, w: 0.2891, h: 0.1844, ratio: 0.598, side: 1.0 },
  whale: { u: 0.6973, v: 0.5813, w: 0.2402, h: 0.1448, ratio: 0.565, side: -0.9 },
  wing: { u: 0.0039, v: 0.8839, w: 0.2891, h: 0.1109, ratio: 0.3598, side: -0.3 },
  puff: { u: 0.7813, v: 0.3661, w: 0.1914, h: 0.1682, ratio: 0.824, side: 0.3 },
  lace: { u: 0.0039, v: 0.5813, w: 0.1914, h: 0.1656, ratio: 0.8112, side: 0.4 },
  bell: { u: 0.5898, v: 0.3661, w: 0.1875, h: 0.174, ratio: 0.8698, side: -0.5 },
  hook: { u: 0.0039, v: 0.3661, w: 0.2891, h: 0.2109, ratio: 0.6841, side: -1.0 },
  tuft: { u: 0.1992, v: 0.5813, w: 0.2012, h: 0.1464, ratio: 0.682, side: -0.7 },
  egg: { u: 0.2969, v: 0.8839, w: 0.123, h: 0.1, ratio: 0.7619, side: 0.9 },
  peaks: { u: 0.6992, v: 0.751, w: 0.25, h: 0.1229, ratio: 0.4609, side: 0.0 },
  rise: { u: 0.0039, v: 0.751, w: 0.1914, h: 0.1286, ratio: 0.6301, side: -0.4 },
};
