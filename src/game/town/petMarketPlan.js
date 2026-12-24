// 🛍️ Le plan de la grande animalerie (repère du bâtiment : la porte au milieu de la façade, vers +z). Pour chaque
// rayon : où l'article se montre, où l'on se tient, d'où on regarde. Des nombres seulement (petMarketModel.js bâtit,
// PetMarket.js s'en sert).

export const PET_MARKET = { w: 14, d: 10, h: 3.8 };
export const PET_MARKET_HALL = { x0: -6.8, x1: 6.8, z0: -4.8, z1: 4.8 };
/** Vue en entrant : droit sur l'estrade des paniers. */
export const PET_MARKET_VIEW = { dir: [0.1, -1], dist: 5.4, pitch: 0.4, tall: { dir: [0.04, -1], dist: 6.4, pitch: 0.44 } };
/** bright : la nuit, ses plafonniers valent cette part du jour (insideView.js) : les vraies couleurs, à toute heure. */
export const PET_MARKET_LIGHT = { at: [0, 0.6], y: 3.4, day: 5, night: { power: 5, color: 0xfff2e4 }, bright: 0.85 };

export const FLOOR = 0.14;
/** Le magasin est de plain-pied avec la rue : le bâtiment est posé plus bas de SINK, son plancher arrive au sol. */
export const SINK = 0.13;
/** Les plateaux tournants : au sol pour les paniers et le coin des chats, dans la niche éclairée des autres rayons. */
export const DISC = { h: 0.02, beds: 0.8, cats: 0.66, niche: 0.17 };
export const NICHE_Y = 0.92;
const NICHE_V = 0.24; // (du mur au milieu de la niche)

const LEFT = -6.86;
const RIGHT = 6.86;
const BACK = -4.86;
const HALF = Math.PI / 2;
const onWall = (axisX, wall, along, turn) => (axisX
  ? { show: [wall + Math.sign(-wall) * NICHE_V, along], turn, wall: [wall, along] }
  : { show: [along, wall + NICHE_V], turn, wall: [along, wall] });

/**
 * Les rayons. show : [x, z] de l'article montré ; turn : vers où le rayon regarde (0 : +z) ; floor : montré au sol ;
 * stand : où la joueuse s'arrête ; stage : où l'animal joue, mange ou se montre ; look : d'où on le regarde alors (rad,
 * à côté de turn : la caisse n'est pas devant) ; w : longueur ; box : ce qu'on touche du doigt ([centre], [taille]).
 */
export const SHELF_PLAN = {
  beds: { show: [0, 1.2], turn: 0, floor: true, stand: [1.55, 2.2], stage: [0, 1.2], box: [[0, 0.95, -0.7], [4.9, 1.7, 3.6]], accent: 0xb9714c },
  toys: { ...onWall(true, LEFT, -0.2, HALF), w: 5, stand: [-5.1, 2.2], stage: [-3.9, 0.55], box: [[-6.5, 1.3, -0.2], [0.8, 2.6, 5]], accent: 0xd39a2e },
  bowls: { ...onWall(false, BACK, -5.45, 0), w: 2.4, stand: [-4.6, -3.2], stage: [-5.4, -3.2], box: [[-5.45, 1.3, -4.55], [2.4, 2.6, 0.8]], accent: 0x4f8fae },
  treats: { ...onWall(false, BACK, -2.75, 0), w: 2.6, stand: [-1.75, -3.35], stage: [-3.0, -3.25], box: [[-2.75, 1.3, -4.55], [2.6, 2.6, 0.8]], accent: 0x7f9a4c },
  wear: { ...onWall(true, RIGHT, 0.4, -HALF), w: 4, stand: [5.4, -1.1], stage: [5.0, 0.5], box: [[6.5, 1.3, 0.4], [0.8, 2.6, 4]], accent: 0xb9627c },
  cats: { show: [3.55, -2.55], turn: 0, floor: true, stand: [2.95, -0.95], stage: [4.0, -0.55], look: -0.72, box: [[4.6, 0.9, -3.3], [4.2, 1.8, 2.9]], accent: 0x8570b4 },
};

/** D'où l'on regarde la scène d'un rayon (rad, dans le repère du magasin). */
export const stageTurn = (shelf) => SHELF_PLAN[shelf].turn + (SHELF_PLAN[shelf].look ?? 0);

/** La caisse, près de la porte ; la vendeuse accueille à côté des paniers (on la voit en entrant). */
export const DESK = { at: [4.35, 3.1], len: 2.1 };
export const SELLER = { at: [2.05, 0.6], turn: -0.45 };
export const TANK = { at: [0.35, BACK + 0.36], w: 2.7, d: 0.5, y: 0.78, h: 0.74 };
export const PODIUM = { at: [0, -1.35], w: 4.7, low: { d: 1.1, h: 0.16 }, high: { d: 1.15, h: 0.46 } };

/** Hauteur où l'article est posé (repère du bâtiment). */
export const showHeight = (id) => (SHELF_PLAN[id].floor ? FLOOR + DISC.h : FLOOR + NICHE_Y + 0.02);
