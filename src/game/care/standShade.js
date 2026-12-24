// L'ombre douce sous l'animal examiné (clinic.js), là où la lumière du cabinet n'entre pas : une tache sous le ventre,
// une plus foncée sous chaque pied. Elle le suit quand il marche ; s'il quitte la table, elle s'efface.

import * as THREE from 'three';

import { softDot } from './textures.js';

const LIFT = 0.003;
const BODY = { opacity: 0.46, long: 0.62, wide: 1.25 };
const FOOT = { opacity: 0.62, size: 0.34 };
const FADE = 9; // (par seconde)

function blot(keep, map, opacity) {
  const mat = keep(new THREE.MeshBasicMaterial({ map, color: 0x0d1012, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), mat);
  m.renderOrder = 1;
  return m;
}

/** L'ombre de l'animal de la scène stage, debout à la hauteur y. Renvoie { group, update(dt, stage) }. */
export function standShade(keep, stage, { y, len, width }) {
  const g = new THREE.Group();
  const map = keep(softDot('255,255,255', 64));
  const { body, hooves = [] } = stage.marks;
  const under = blot(keep, map, BODY.opacity);
  under.scale.set(len * BODY.long, 1, width * BODY.wide);
  under.position.set(body.x, y + LIFT, body.z);
  const feet = new THREE.Group();
  for (const p of hooves) {
    const foot = blot(keep, map, FOOT.opacity);
    foot.scale.set(width * FOOT.size * 1.25, 1, width * FOOT.size);
    foot.position.set(p.x, y + LIFT * 1.5, p.z);
    feet.add(foot);
  }
  g.add(under, feet);
  const home = stage.holder.position.clone();
  const strength = [1, 1];
  const update = (dt, st) => {
    const { x, y: height } = st.holder.position;
    g.position.x = x - home.x;
    const isUp = Math.abs(height - home.y) > width * 0.05;
    const goals = [isUp ? 0 : 1, isUp || st.st.moving ? 0 : 1];
    goals.forEach((goal, i) => { strength[i] += (goal - strength[i]) * Math.min(1, dt * FADE); });
    under.material.opacity = BODY.opacity * strength[0];
    for (const foot of feet.children) foot.material.opacity = FOOT.opacity * strength[1];
  };
  return { group: g, update };
}
