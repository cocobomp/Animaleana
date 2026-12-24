// Une planche peinte seule (clôture, obstacle) : le sens de son fil, sa part d'ombre et son usure, écrits dans l'attribut
// wallShade que lisent les matières de façade (facadeShader.js). Les murs des bâtiments ont le leur : wallShade.js.

import * as THREE from 'three';

const BYTE = 255;
const CHANNELS = 4;

const toByte = (v) => Math.round(Math.min(1, Math.max(0, v)) * BYTE);

/**
 * Écrit l'attribut wallShade de geo et la rend. isUpright : planche dressée (le fil monte) ; shade et wear (0 à 1) :
 * l'ombre et l'usure de la peinture, un nombre ou une fonction de la hauteur y (m) dans le repère de geo.
 */
export function boardGrain(geo, { isUpright = false, shade = 0, wear = 0.15 } = {}) {
  const { position } = geo.attributes;
  const at = (rule, y) => (typeof rule === 'function' ? rule(y) : rule);
  const data = new Uint8Array(position.count * CHANNELS);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    data.set([toByte(at(shade, y)), toByte(at(wear, y)), isUpright ? BYTE : 0, BYTE], i * CHANNELS);
  }
  geo.setAttribute('wallShade', new THREE.BufferAttribute(data, CHANNELS, true));
  return geo;
}
