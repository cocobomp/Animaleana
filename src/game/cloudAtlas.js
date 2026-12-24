// Les nuages du ciel, découpés dans de vraies photos de ciel (tools/decor/nuages.mjs ; Poly Haven, CC0) : la planche, et
// la place de chacun dessus. La couleur de l'image est une clarté (0 : à l'ombre, 1 : au soleil) ; la teinte vient de
// l'heure et de la météo (cloudSprites.js).

export const CLOUD_SHEET = 'nuages.webp';

/**
 * u, v, w, h : sa place (parts de la largeur et de la hauteur de la planche, depuis le haut à gauche) ; ratio : sa hauteur
 * pour une largeur de 1 ; side : de quel côté il est éclairé (-1 : sa gauche, 1 : sa droite).
 */
export const CLOUDS = {
  bank: { u: 0.1992, v: 0.713, w: 0.4961, h: 0.1377, ratio: 0.2343, side: 0.7 },
  giant: { u: 0.0039, v: 0.0046, w: 0.4922, h: 0.276, ratio: 0.4732, side: 0.6 },
  flock: { u: 0.5, v: 0.0046, w: 0.4961, h: 0.2541, ratio: 0.4321, side: 0.4 },
  isle: { u: 0.4238, v: 0.8605, w: 0.2402, h: 0.1047, ratio: 0.3679, side: 0.5 },
  crown: { u: 0.4043, v: 0.5243, w: 0.2891, h: 0.1609, ratio: 0.4696, side: 0.5 },
  tower: { u: 0.2969, v: 0.2853, w: 0.2891, h: 0.2049, ratio: 0.598, side: 1.0 },
  whale: { u: 0.6973, v: 0.5243, w: 0.2402, h: 0.1609, ratio: 0.565, side: -0.8 },
  wing: { u: 0.0039, v: 0.8605, w: 0.2891, h: 0.1233, ratio: 0.3598, side: -0.4 },
  puff: { u: 0.7813, v: 0.2853, w: 0.1914, h: 0.1869, ratio: 0.824, side: 0.3 },
  lace: { u: 0.0039, v: 0.5243, w: 0.1914, h: 0.184, ratio: 0.8112, side: 0.4 },
  bell: { u: 0.5898, v: 0.2853, w: 0.1875, h: 0.1933, ratio: 0.8698, side: -0.5 },
  hook: { u: 0.0039, v: 0.2853, w: 0.2891, h: 0.2344, ratio: 0.6841, side: -1.0 },
  tuft: { u: 0.1992, v: 0.5243, w: 0.2012, h: 0.1626, ratio: 0.682, side: -0.7 },
  egg: { u: 0.2969, v: 0.8605, w: 0.123, h: 0.1111, ratio: 0.7619, side: 1.0 },
  peaks: { u: 0.6992, v: 0.713, w: 0.25, h: 0.1366, ratio: 0.4609, side: 0.0 },
  rise: { u: 0.0039, v: 0.713, w: 0.1914, h: 0.1429, ratio: 0.6301, side: -0.3 },
};
