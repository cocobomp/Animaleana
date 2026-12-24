// Comment notre main tient chaque outil de l'examen, et où elle le pose sur l'animal (vetGestures.js) : la cloche du
// stéthoscope, le thermomètre, la lampe, la loupe. sc : la scène (vetScene.js). Directions : +x devant lui, +z vers nous.

import * as THREE from 'three';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const X = v3(1, 0, 0);
const LISTEN_CURL = 0.24;
/** Un point plus bas que ça (m, au-dessus de la table) : la main vient d'en haut, sinon elle passerait dans la table. */
const LOW = 0.16;

/** way : la direction de l'outil, vers ce qu'il touche ; arm : d'où vient le bras. */
const THERMO = {
  above: { way: v3(0.56, 0.16, -0.81).normalize(), arm: v3(-0.5, -0.8, 0.35) },
  low: { way: v3(0.62, -0.5, -0.6).normalize(), arm: v3(-0.8, 0.12, 0.6) },
  side: { thin: 0.14, bushy: 0.34 }, // (devant la queue, sinon elle le cache : part de la hauteur du tronc)
  from: 0.05, to: -0.012, // (m, main de taille 1 : son bout avant, puis une fois entré)
};
const BUSHY_TAIL = ['horse', 'dog'];

/** Où est la lampe, vue de ce qu'elle éclaire ; far : à quelle distance (part de la hauteur du tronc). */
const LAMP = {
  eye: v3(0.3, -0.75, 0.6).normalize(),
  ear: v3(0.6, -0.45, 0.66).normalize(),
  nose: v3(0.5, -0.65, 0.57).normalize(),
  back: v3(0.6, -0.1, 0.8).normalize(),
  low: v3(0.62, 0.3, 0.72).normalize(),
  far: 0.36, approach: 0.5, // (elle vient de plus loin, d'autant)
  arm: v3(0.45, -0.85, 0.6), lowArm: v3(0.8, -0.12, 0.6),
};

/** La loupe devant la bouche : à côté, un peu plus bas et vers nous (parts de son rayon). */
const LENS = { at: v3(0.35, -0.3, 1.5), arm: v3(0.6, -0.55, 0.5) };

const isLow = (sc, point) => point.y - sc.floorY < LOW;

/** La cloche contre la peau, nos doigts dessus. Renvoie où elle est. */
export function holdStetho(sc, zone) {
  const { point, normal } = sc.surface(zone);
  const { stetho } = sc.props;
  sc.hand.lay(point.clone().addScaledVector(normal, stetho.top), normal, { curl: LISTEN_CURL });
  stetho.place(point, normal, sc.hand.arm);
  stetho.group.visible = true;
  return point;
}

/** Il glisse sous la queue (into : 0 à 1), de biais et de notre côté ; la main le tient par le bout. */
export function holdThermo(sc, into) {
  const { group, grip } = sc.props.thermo;
  const { size } = sc.hand;
  const at = sc.spot('rump');
  at.z += sc.bh * (BUSHY_TAIL.includes(sc.a.species) ? THERMO.side.bushy : THERMO.side.thin);
  const { way, arm } = isLow(sc, at) ? THERMO.low : THERMO.above;
  group.position.copy(at).addScaledVector(way, -THREE.MathUtils.lerp(THERMO.from, THERMO.to, into) * size);
  group.quaternion.setFromUnitVectors(X, way);
  group.visible = true;
  sc.hand.hold(group.position.clone().addScaledVector(way, -grip), way, arm);
}

/** La main approche la lampe de la zone (near : 0 à 1) et l'allume (jusqu'à lit). */
export function holdLamp(sc, zone, near, lit) {
  const { light } = sc.props;
  const at = sc.surface(zone).point;
  const low = isLow(sc, at);
  const from = low ? LAMP.low : LAMP[zone];
  const glass = at.clone().addScaledVector(from, LAMP.far * sc.bh * (1 + LAMP.approach * (1 - near)));
  light.aim(glass, at, Math.min(near, lit));
  light.group.visible = true;
  sc.hand.hold(glass.clone().addScaledVector(from, light.grip), from.clone().negate(), low ? LAMP.lowArm : LAMP.arm);
}

/** La loupe devant sa bouche ; grown : sa taille (1 : la vraie), quand elle arrive. */
export function holdLens(sc, at, grown) {
  const { group, size, center, grip, axis } = sc.props.gum;
  group.position.copy(at).addScaledVector(LENS.at, size).addScaledVector(center, -size);
  group.scale.setScalar(size * grown);
  group.visible = true;
  sc.hand.hold(group.position.clone().addScaledVector(grip, size * grown), axis, LENS.arm);
}
