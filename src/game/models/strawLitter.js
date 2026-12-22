// Paille tombée devant l'écurie : des brins éparpillés sur le gravier, plus serrés au seuil. Un seul appel de dessin.

import * as THREE from 'three';

import { mulberry32 } from '../../sim/rng.js';
import { gfx } from '../gfx.js';

const COUNT = { high: 900, low: 380 };
// Un brin (m) : longueur et largeur ; sur téléphone, plus large (sinon il scintille).
const STRAND = { long: 0.26, wide: { high: 0.011, low: 0.018 } };
const SEED = 311;
const TINTS = [0xd9bd72, 0xc9a85c, 0xe6cf8e, 0xb08f4c];

/** Brins autour de spot ({ x, z }) sur spread m ; heightAt(x, z) : le sol ; isFree(x, z) : rien n'y est construit. */
export function strawLitter(spot, spread, { heightAt, isFree }) {
  const q = gfx.quality === 'high' ? 'high' : 'low';
  const rng = mulberry32(SEED);
  const geo = new THREE.PlaneGeometry(STRAND.long, STRAND.wide[q]).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const im = new THREE.InstancedMesh(geo, mat, COUNT[q]);
  const m4 = new THREE.Matrix4();
  const e = new THREE.Euler();
  const turn = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const c = new THREE.Color();
  let n = 0;
  for (let i = 0; i < COUNT[q]; i++) {
    const a = rng() * Math.PI * 2;
    const r = spread * rng() ** 1.6;
    at.set(spot.x + Math.cos(a) * r, 0, spot.z + Math.sin(a) * r);
    const tint = TINTS[Math.floor(rng() * TINTS.length)];
    turn.setFromEuler(e.set(0, rng() * Math.PI, (rng() - 0.5) * 0.12));
    const s = 0.5 + rng() * 0.8;
    if (!isFree(at.x, at.z)) continue;
    at.y = heightAt(at.x, at.z) + 0.012;
    im.setMatrixAt(n, m4.compose(at, turn, size.set(s, 1, 1)));
    im.setColorAt(n, c.setHex(tint));
    n += 1;
  }
  im.count = n;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  return im;
}
