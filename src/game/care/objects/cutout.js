// Une découpe peinte (pétales, ailes, fanes, aiguilles de sapin) : sa couleur et sa forme dans deux textures. Avec la
// transparence dans l'image elle-même, les bords prendraient de loin un liseré noir, la couleur des points vides.

import * as THREE from 'three';

import { canvasTex, paint } from '../textures.js';

/**
 * w × h : la toile ; draw(c, w, h) : peint la forme ; ground(c, w, h) : la couleur derrière elle (celle de ses bords) ;
 * key : le nom de la toile, peinte une seule fois ; look : le reste de la matière.
 */
export function cutoutMaterial(keep, { w, h, draw, ground, key, look = {} }) {
  const shape = paint(w, h, draw, `${key}|forme`);
  const map = canvasTex(w, h, (c) => {
    ground(c, w, h);
    c.drawImage(shape, 0, 0);
  }, { key: `${key}|couleur`, repeat: false });
  const alphaMap = canvasTex(w, h, (c) => {
    c.drawImage(shape, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#fff';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
  }, { key: `${key}|découpe`, repeat: false, srgb: false });
  return keep(new THREE.MeshStandardMaterial({ map: keep(map), alphaMap: keep(alphaMap), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75, ...look }));
}
