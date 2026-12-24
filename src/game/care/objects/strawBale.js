// Une botte de paille serrée par ses deux ficelles : la vraie image de brins, et des brins qui dépassent des arêtes.

import * as THREE from 'three';

import { squareBale } from '../../models/propKit.js';
import { rng } from '../textures.js';
import { assembled } from './assembled.js';
import { strawTexture } from './strawTexture.js';

/** (m) : une répétition de l'image, celle des bottes de la cour. */
const TILE = 0.62;
const LOOSE = { count: 170, len: [0.03, 0.085], half: 0.0012, out: 0.012, up: 0.03 };
const TIES = 0.23; // (part de la largeur, de part et d'autre du milieu)

/** Les UV en mètres selon la face : les brins gardent leur taille sur les six côtés. */
function mapStraw(geo) {
  const { position: p, normal: n, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const isEnd = x > y && x > z;
    uv.setXY(i, (isEnd ? p.getZ(i) : p.getX(i)) / TILE, (y > x && y > z ? p.getZ(i) : p.getY(i)) / TILE);
  }
  return geo;
}

const within = (v, most) => Math.min(most, Math.max(-most, v));

/** Des brins libres, plantés près des arêtes : chacun deux triangles étroits. */
function looseStrands([w, h, d], seed) {
  const r = rng(seed + 60);
  const pos = [];
  const uv = [];
  const at = new THREE.Vector3();
  const way = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i < LOOSE.count; i++) {
    const onEnd = r() < 0.45;
    const s = [r() < 0.5 ? -1 : 1, r() < 0.72 ? 1 : -1, r() < 0.5 ? -1 : 1];
    // (une arête : deux de ses coordonnées au bord, la troisième au hasard)
    at.set(onEnd ? s[0] : r() * 2 - 1, r() < 0.5 && onEnd ? r() * 2 - 1 : s[1], s[2] * (onEnd ? r() : 1));
    way.set(at.x * (onEnd ? 1 : 0.2) + (r() - 0.5) * 1.6, at.y * 0.5 + (r() - 0.62) * 1.1, at.z * 0.7 + (r() - 0.5) * 1.2).normalize();
    at.set((at.x * w * 0.485), h / 2 + at.y * h * 0.485, at.z * d * 0.485);
    side.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(way).normalize().multiplyScalar(LOOSE.half);
    const len = LOOSE.len[0] + r() * (LOOSE.len[1] - LOOSE.len[0]);
    const end = way.multiplyScalar(len).add(at);
    // (jamais loin de la botte : elle se range contre un mur)
    end.set(within(end.x, w / 2 + LOOSE.out), Math.min(h + LOOSE.up, Math.max(0.004, end.y)), within(end.z, d / 2 + LOOSE.out));
    const [a, b, c, e] = [at.clone().add(side), at.clone().sub(side), end.clone().add(side), end.clone().sub(side)];
    for (const q of [a, b, c, b, e, c]) pos.push(q.x, q.y, q.z);
    const v = 0.1 + r() * 0.8;
    for (let k = 0; k < 6; k++) uv.push(0.5, v);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** w × h × d : sa taille (m) ; origine au sol, au milieu. */
export function strawBale(keep, { w = 0.9, h = 0.4, d = 0.48, seed = 1 } = {}) {
  const std = (look) => keep(new THREE.MeshStandardMaterial({ roughness: 1, ...look }));
  return assembled(keep, (b) => {
    b.add(mapStraw(squareBale(w, h, d, seed)), std({ map: keep(strawTexture()) }));
    b.add(looseStrands([w, h, d], seed), std({ color: 0xd9c38c, side: THREE.DoubleSide }));
    // (les ficelles, enfoncées dans la paille : seule leur arête dépasse)
    const twine = std({ color: 0x8a7350 });
    for (const side of [-1, 1]) b.add(new THREE.BoxGeometry(0.011, h * 0.965, d * 0.965), twine, [side * w * TIES, h / 2, 0]);
  });
}
