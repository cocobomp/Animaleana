// Les outils que le vétérinaire tient (vetScene.js) : le stéthoscope, le thermomètre et la lampe, à leurs vraies mesures (m),
// multipliées par size, la taille de notre main (vetHand.js). Chacun : { group, … } ; ce qu'il crée est noté dans kit.

import * as THREE from 'three';

import { TintBatch, roundBox, turned } from '../models/tintKit.js';
import { screenDisplay } from './clinicTextures.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STEEL = 0xc9cfd1;
const DARK = 0x22282c;
const X = v3(1, 0, 0);
const DOWN = v3(0, -1, 0);

/** Un outil caché, à la taille de la main ; ses matières servent à tout le jeu : seules ses formes sont à lui. */
function toolGroup(kit, size, build) {
  const g = new THREE.Group();
  const batch = new TintBatch();
  build(batch);
  batch.build(g, { shadow: true });
  g.children.forEach((m) => kit.keep(m.geometry));
  g.scale.setScalar(size);
  g.visible = false;
  return g;
}

/** Une forme tournée, couchée le long de x (son haut vers +x). */
const lying = (profile, sides) => turned(profile, sides).rotateZ(-Math.PI / 2);

// ---------------------------------------------------------------- stéthoscope

const BELL_SIZE = 1.35; // (un peu plus grande que la vraie : on la voit sous les doigts)
const BELL_TOP = 0.03;
const STEM = { y: 0.0185, x: 0.034 };
const TUBE = { r: 0.0048, color: 0x2b4a5e };

function bell(b) {
  b.tint('matte', DARK, turned([[0, 0.001], [0.0232, 0.001], [0.0242, 0.003], [0.0232, 0.0055], [0.021, 0.0055]], 36));
  b.tint('metal', STEEL, turned([[0.0218, 0.005], [0.0222, 0.0085], [0.0178, 0.0118], [0.0098, 0.014], [0.0088, 0.0215], [0.0118, 0.0235], [0.0122, 0.027], [0.0095, 0.0295], [0, BELL_TOP]], 36));
  b.tint('metal', STEEL, new THREE.CylinderGeometry(0.0034, 0.0034, STEM.x - 0.006, 14).rotateZ(Math.PI / 2), { at: [(STEM.x + 0.006) / 2, STEM.y, 0] });
}

/** La cloche contre la peau (origine : là où elle touche, +y : hors de la peau) et son tuyau, qui part sous notre bras. */
export function stethoscope(kit, size) {
  const g = toolGroup(kit, size * BELL_SIZE, bell);
  const holder = new THREE.Group();
  holder.add(g);
  const tubeMat = kit.mat({ color: TUBE.color, roughness: 0.42 });
  let tube = null;
  const free = () => {
    tube?.removeFromParent();
    tube?.geometry.dispose();
  };
  /** Le tuyau : il sort de la tige, passe à côté du poignet et tombe vers le bas de l'image. */
  const layTube = (normal, arm) => {
    const along = (m, up, side) => g.localToWorld(v3(STEM.x, STEM.y, 0)).addScaledVector(arm, m * size).addScaledVector(DOWN, up * size).addScaledVector(v3().crossVectors(normal, arm).normalize(), side * size);
    const path = [along(-0.004, 0, 0), along(0.03, 0.004, 0.012), along(0.09, 0.03, 0.03), along(0.2, 0.12, 0.034), along(0.42, 0.4, 0.02)];
    free();
    tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 44, TUBE.r * size * BELL_SIZE, 10), tubeMat);
    tube.castShadow = true;
    holder.add(tube);
  };
  /** La cloche en point (monde), sur une peau tournée vers normal ; arm : vers où va notre bras. */
  const place = (point, normal, arm) => {
    const x = arm.clone().addScaledVector(normal, -arm.dot(normal)).normalize();
    g.position.copy(point);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, normal, v3().crossVectors(x, normal)));
    g.visible = true;
    g.updateMatrixWorld(true);
    layTube(normal, arm);
  };
  holder.visible = false;
  return { group: holder, place, top: BELL_TOP * BELL_SIZE * size, dispose: free };
}

// ---------------------------------------------------------------- thermomètre

const THERMO = { white: 0xeef0ec, teal: 0x3f8f8a, length: 0.17, screen: [0.034, 0.013] };

function thermoBody(b) {
  b.tint('metal', STEEL, lying([[0, 0], [0.0021, 0.0008], [0.0023, 0.003], [0.0023, 0.012]].map(([r, y]) => [r, -y]).reverse(), 16));
  b.tint('glossy', THERMO.white, lying([[0.0082, -0.07], [0.0062, -0.058], [0.0036, -0.044], [0.0028, -0.03], [0.0026, -0.012]], 24), { scale: [1, 0.85, 1.1] });
  b.tint('glossy', THERMO.white, roundBox(0.104, 0.0145, 0.02, 0.006, 4), { at: [-0.118, 0, 0] });
  b.tint('glossy', THERMO.teal, roundBox(0.012, 0.0152, 0.0207, 0.006, 4), { at: [-0.164, 0, 0] });
  b.tint('matte', 0x39423f, roundBox(THERMO.screen[0] + 0.005, THERMO.screen[1] + 0.003, 0.002, 0.0015), { at: [-0.093, 0, 0.0098] });
}

/** Le thermomètre (origine : le bout ; il pointe vers +x) et son petit écran, qui montre la température (show). */
export function thermometer(kit, size) {
  const g = toolGroup(kit, size, thermoBody);
  const display = screenDisplay('thermo');
  const glass = kit.mesh(new THREE.PlaneGeometry(...THERMO.screen), kit.mat({ map: kit.keep(display.texture), roughness: 0.3 }), g);
  glass.castShadow = false;
  glass.position.set(-0.093, 0, 0.0111);
  let shown = null;
  const show = (degrees) => {
    const text = degrees === null ? '--.-' : degrees.toFixed(1);
    if (text !== shown) display.setText(text, degrees !== null);
    shown = text;
  };
  return { group: g, grip: THERMO.length * 0.83 * size, show };
}

// ---------------------------------------------------------------- lampe

const LAMP_LENGTH = 0.137;
const GLASS_R = 0.0074;
const BEAM = { angle: 0.36, soft: 0.9, decay: 1.2, power: 4.2, glow: 0.3, color: 0xfff0cf };

function lampBody(b) {
  b.tint('metal', 0x39454c, lying([[0, 0], [0.0045, 0], [0.0052, 0.003], [0.0055, 0.03], [0.0055, 0.1], [0.0062, 0.106]].map(([r, y]) => [r, y - LAMP_LENGTH]), 24));
  b.tint('metal', STEEL, lying([[0.0062, 0.106], [0.0084, 0.114], [0.0088, 0.12], [0.0088, 0.135], [0.0078, LAMP_LENGTH], [0.0074, LAMP_LENGTH - 0.001]].map(([r, y]) => [r, y - LAMP_LENGTH]), 24));
  for (let i = 0; i < 7; i++) b.tint('matte', DARK, new THREE.CylinderGeometry(0.0059, 0.0059, 0.0016, 20).rotateZ(Math.PI / 2), { at: [-0.05 - i * 0.0034, 0, 0] });
  b.tint('metal', STEEL, roundBox(0.036, 0.0012, 0.004, 0.0005), { at: [-0.112, 0.0075, 0] });
}

/** Le faisceau qu'on devine dans l'air : un cône qui s'efface en s'éloignant du verre (+x). */
function beamGeometry() {
  const geo = new THREE.CylinderGeometry(1, GLASS_R, 1, 28, 8, true).translate(0, 0.5, 0).rotateZ(-Math.PI / 2);
  const { position: p } = geo.attributes;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) colors.fill(Math.max(0, 1 - p.getX(i)) ** 1.6, i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** La lampe (origine : le verre ; elle éclaire vers +x) et sa lumière, éteinte tant qu'on ne l'allume pas (aim). */
export function penLight(kit, size) {
  const g = toolGroup(kit, size, lampBody);
  const glass = kit.mesh(new THREE.CircleGeometry(GLASS_R, 20).rotateY(Math.PI / 2), kit.keep(new THREE.MeshBasicMaterial({ color: 0xfff6d8 })), g);
  glass.castShadow = false;
  const glow = kit.keep(new THREE.MeshBasicMaterial({ color: BEAM.color, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const beam = kit.mesh(beamGeometry(), glow, g);
  beam.castShadow = false;
  beam.receiveShadow = false;
  const spot = new THREE.SpotLight(BEAM.color, 0, 0, BEAM.angle, BEAM.soft, BEAM.decay);
  spot.target.position.set(1, 0, 0);
  g.add(spot, spot.target);
  /** Allume (on : 0 à 1) et vise, de from vers to (monde) : la même lumière sur la peau, de près comme de loin. */
  const aim = (from, to, on) => {
    const far = from.distanceTo(to);
    g.position.copy(from);
    g.quaternion.setFromUnitVectors(X, to.clone().sub(from).normalize());
    const wide = (Math.tan(BEAM.angle) * far) / size;
    beam.scale.set((far / size) * 0.96, wide, wide);
    glow.opacity = on * BEAM.glow;
    spot.intensity = on * BEAM.power * far ** BEAM.decay;
  };
  return { group: g, spot, aim, grip: LAMP_LENGTH * 0.72 * size };
}
