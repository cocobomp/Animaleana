// L'herbe s'écarte et se couche là où passent la joueuse et son cheval : deux ronds (les pieds ; à cheval, les antérieurs
// et les postérieurs) partagés par les matières d'herbe (nature.js, nearGrass.js). Rien d'autre à dessiner.

import * as THREE from 'three';

/** Ronds foulés : x, z (m), rayon (m, 0 : aucun). */
export const tread = { value: [new THREE.Vector3(), new THREE.Vector3()] };

const RADIUS = { foot: 0.38, horse: 0.55 };
const HOOF_Z = 0.55;

/** À appeler à chaque image : player { position, mount, heading }. */
export function updateTread(player) {
  const [a, b] = tread.value;
  const { x, z } = player.position;
  const { mount } = player;
  if (!mount) {
    a.set(x, z, RADIUS.foot);
    b.set(x, z, 0);
    return;
  }
  const s = Math.sin(player.heading) * HOOF_Z * mount.scale;
  const c = Math.cos(player.heading) * HOOF_Z * mount.scale;
  a.set(x + s, z + c, RADIUS.horse * mount.scale);
  b.set(x - s, z - c, RADIUS.horse * mount.scale);
}

/** GLSL : treadPush(place) — xy : de combien l'herbe est poussée (m, à la pointe), z : de combien elle est couchée (0 à 1). */
export const TREAD_GLSL = `
uniform vec3 uTread[2];
vec3 treadPush(vec2 at) {
  vec3 push = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 away = at - uTread[i].xy;
    float d = length(away);
    float k = uTread[i].z > 0.0 ? 1.0 - smoothstep(0.25 * uTread[i].z, uTread[i].z, d) : 0.0;
    push += vec3(away / max(d, 0.02) * 0.16 * k, k);
  }
  return push;
}`;
