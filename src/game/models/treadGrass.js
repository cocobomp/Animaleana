// L'herbe s'écarte et se couche là où passent la joueuse, son cheval et les bêtes les plus proches : des ronds (les pieds ;
// pour une bête, les antérieurs et les postérieurs) partagés par les matières d'herbe (nature.js, nearGrass.js). Rien
// d'autre à dessiner.

import * as THREE from 'three';

/** Ronds foulés : deux pour la joueuse et sa monture, deux pour chacune des bêtes les plus proches d'elle. */
const BEASTS = 3;
export const TREADS = 2 + 2 * BEASTS;
/** x, z (m), rayon (m, 0 : aucun). */
export const tread = { value: Array.from({ length: TREADS }, () => new THREE.Vector3()) };

const RADIUS = { foot: 0.38, horse: 0.55 };
const HOOF_Z = 0.55;
/** Au-delà (m), l'herbe couchée sous une bête ne se voit plus. */
const NEAR = 14;
/** Bêtes adultes : demi-écart des pieds en long, rayon foulé debout, puis couchée (m). */
const BODY = {
  horse: [0.55, 0.42, 0.62],
  cow: [0.6, 0.44, 0.66],
  sheep: [0.28, 0.26, 0.36],
  goat: [0.28, 0.24, 0.34],
  dog: [0.22, 0.2, 0.28],
};

/** Deux ronds a et b, devant et derrière (x, z). */
function pair(a, b, { x, z, heading, gap, radius }) {
  const s = Math.sin(heading) * gap;
  const c = Math.cos(heading) * gap;
  a.set(x + s, z + c, radius);
  b.set(x - s, z - c, radius);
}

/** Les bêtes les plus proches de (x, z), de la plus proche à la plus lointaine (rangées dans _near, sans rien créer). */
const _near = [];
const _far = [];
function nearest(entities, x, z, mount) {
  _near.length = 0;
  _far.length = 0;
  for (const e of entities) {
    if (e === mount || e.inside || !BODY[e.data?.species]) continue;
    const d = Math.hypot(e.position.x - x, e.position.z - z);
    if (d > NEAR) continue;
    let i = _near.length;
    while (i > 0 && _far[i - 1] > d) i--;
    _near.splice(i, 0, e);
    _far.splice(i, 0, d);
    if (_near.length > BEASTS) _near.length = _far.length = BEASTS;
  }
  return _near;
}

/** À appeler à chaque image : player { position, mount, heading } ; entities : les bêtes du lieu. */
export function updateTread(player, entities = []) {
  const [a, b] = tread.value;
  const { x, z } = player.position;
  const { mount } = player;
  if (mount) {
    pair(a, b, { x, z, heading: player.heading, gap: HOOF_Z * mount.scale, radius: RADIUS.horse * mount.scale });
  } else {
    a.set(x, z, RADIUS.foot);
    b.set(x, z, 0);
  }
  const beasts = nearest(entities, x, z, mount);
  for (let i = 0; i < BEASTS; i++) {
    const e = beasts[i];
    const front = tread.value[2 + 2 * i];
    const back = tread.value[3 + 2 * i];
    if (!e) {
      front.z = back.z = 0;
      continue;
    }
    const [gap, standing, lying] = BODY[e.data.species];
    const radius = (e.lie >= 1 || e.sleeping ? lying : standing) * e.scale;
    pair(front, back, { x: e.position.x, z: e.position.z, heading: e.heading, gap: gap * e.scale, radius });
  }
}

/** GLSL : treadPush(place) — xy : de combien l'herbe est poussée (m, à la pointe), z : de combien elle est couchée (0 à 1). */
export const TREAD_GLSL = `
uniform vec3 uTread[${TREADS}];
vec3 treadPush(vec2 at) {
  vec3 push = vec3(0.0);
  for (int i = 0; i < ${TREADS}; i++) {
    vec2 away = at - uTread[i].xy;
    float d = length(away);
    float k = uTread[i].z > 0.0 ? 1.0 - smoothstep(0.25 * uTread[i].z, uTread[i].z, d) : 0.0;
    push += vec3(away / max(d, 0.02) * 0.16 * k, k);
  }
  return push;
}`;
