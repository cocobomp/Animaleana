// Notre main dessinée par le code : elle remplace la vraie (realHand.js) tant que hand.glb n'est pas là. Une main d'enfant,
// les doigts serrés et un peu pliés comme une main au repos, des ongles, un poignet qui s'affine et une manche.

import * as THREE from 'three';

import { handSleeve } from './handSleeve.js';
import { tube } from './tube.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WRIST = v3(-0.046, 0, 0.0015); // (l'avant-bras tourne autour)

/** Une phalange : tube effilé de longueur len (le long de +x), arrondi aux deux bouts. */
function phalanx(len, r0, r1, flat = 0.86) {
  const path = [];
  const r = [];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    path.push(v3(k * len, 0, 0));
    // (un peu plus épais aux articulations)
    const rr = r0 + (r1 - r0) * k + Math.sin(k * Math.PI) * -0.0004;
    r.push([rr, rr * flat]);
  }
  return tube(path, r, v3(0, 0, 1), { segs: 14, squircle: 2.2 });
}

/** Mêmes réglages que petHand.js. */
export function drawnHand(keep, { skin, sleeve, size, forearm, fade }) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(size);
  g.add(inner);
  const skinCol = new THREE.Color(skin);
  const skinMat = keep(new THREE.MeshPhysicalMaterial({ color: skinCol, roughness: 0.62, sheen: 0.5, sheenRoughness: 0.55, sheenColor: skinCol.clone().lerp(new THREE.Color(0xff9a8a), 0.5) }));
  const nailMat = keep(new THREE.MeshStandardMaterial({ color: skinCol.clone().lerp(new THREE.Color(0xffe4e0), 0.55), roughness: 0.28 }));
  const mesh = (geo, mat) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // ---- la paume et le dos de la main, jusqu'au poignet : une section plate, plus large aux jointures
  const PALM = 0.034; // (des jointures au milieu de la paume)
  const palmPath = [v3(-0.05, -0.001, 0.002), v3(-0.036, -0.001, 0.003), v3(-0.018, 0, 0.002), v3(0, 0.0005, 0), v3(0.018, 0, -0.001), v3(PALM, -0.0015, -0.001)];
  const palmR = [[0.019, 0.0145], [0.021, 0.013], [0.025, 0.0118], [0.0275, 0.011], [0.0285, 0.0098], [0.0275, 0.0085]];
  const palm = mesh(tube(palmPath, palmR, v3(0, 0, 1), { segs: 22, squircle: 2.6 }), skinMat);
  inner.add(palm);
  // l'éminence du pouce (le gras de la main, côté pouce)
  const thenar = mesh(new THREE.SphereGeometry(1, 16, 10), skinMat);
  thenar.position.set(-0.012, 0.004, 0.015);
  thenar.scale.set(0.024, 0.009, 0.012);
  thenar.rotation.y = 0.5;
  inner.add(thenar);
  // ---- les doigts : trois phalanges chacun, serrés (index du côté du pouce)
  const FINGERS = [
    { z: 0.0185, len: 0.05, r: 0.0074, ang: 0.06 },
    { z: 0.0062, len: 0.055, r: 0.0077, ang: 0.0 },
    { z: -0.0062, len: 0.052, r: 0.0073, ang: -0.04 },
    { z: -0.0182, len: 0.041, r: 0.0064, ang: -0.1 },
  ];
  const joints = [];
  for (const f of FINGERS) {
    const base = new THREE.Group();
    base.position.set(PALM - 0.004 - Math.abs(f.z) * 0.12, -0.001, f.z);
    base.rotation.y = -f.ang;
    inner.add(base);
    const lens = [f.len * 0.46, f.len * 0.3, f.len * 0.24];
    const rad = [f.r, f.r * 0.93, f.r * 0.86, f.r * 0.8];
    let parent = base;
    const chain = [];
    for (let k = 0; k < 3; k++) {
      const j = new THREE.Group();
      if (k > 0) j.position.x = lens[k - 1];
      parent.add(j);
      const ph = mesh(phalanx(lens[k], rad[k], rad[k + 1]), skinMat);
      j.add(ph);
      chain.push(j);
      parent = j;
    }
    // l'ongle, sur le dessus du bout du doigt
    const nail = mesh(new THREE.SphereGeometry(1, 12, 8), nailMat);
    nail.position.set(lens[2] * 0.62, -rad[3] * 0.62, 0);
    nail.scale.set(lens[2] * 0.42, rad[3] * 0.32, rad[3] * 0.72);
    chain[2].add(nail);
    joints.push(chain);
  }
  // ---- le pouce : deux phalanges, depuis le bas de la paume côté +z
  const tb = new THREE.Group();
  tb.position.set(-0.008, 0.002, 0.024);
  inner.add(tb);
  const t1 = new THREE.Group();
  tb.add(t1);
  t1.add(mesh(phalanx(0.024, 0.0095, 0.0088), skinMat));
  const t2 = new THREE.Group();
  t2.position.x = 0.024;
  t1.add(t2);
  t2.add(mesh(phalanx(0.02, 0.0088, 0.0078), skinMat));
  const tnail = mesh(new THREE.SphereGeometry(1, 12, 8), nailMat);
  tnail.position.set(0.013, 0, 0.0055);
  tnail.scale.set(0.0085, 0.0058, 0.0028);
  t2.add(tnail);
  // ---- l'avant-bras nu (manche retroussée), un peu plus fort vers le coude ; il tourne au poignet
  const wrist = new THREE.Group();
  wrist.position.copy(WRIST);
  inner.add(wrist);
  const arm = new THREE.Group();
  arm.position.copy(WRIST).negate();
  wrist.add(arm);
  if (forearm > 0) {
    const steps = [0, 0.25, 0.55, 0.8, 1].map((k) => ({ x: -0.044 - k * (forearm + 0.012), k }));
    const geo = tube(steps.map(({ x }) => v3(x, -0.001, 0.002)), steps.map(({ k }) => [0.0192 + 0.006 * k, 0.0148 + 0.0065 * k]), v3(0, 0, 1), { segs: 22, squircle: 2.3 });
    arm.add(mesh(geo, skinMat));
  }
  arm.add(handSleeve(keep, { color: sleeve, bare: forearm, fade }));

  /** Plie la main : curl (0 à plat → 1 le poing), thumb (0 le long de la main → 1 en face des doigts), spread. */
  const pose = ({ curl = 0.12, thumb = 0, spread = 0 } = {}) => {
    joints.forEach((chain, i) => {
      // (le petit doigt se plie un peu plus, l'index un peu moins : une main au repos)
      const c = curl * (0.9 + i * 0.06);
      chain[0].rotation.z = c * 1.15;
      chain[1].rotation.z = c * 1.45 + 0.05;
      chain[2].rotation.z = c * 1.05 + 0.04;
      chain[0].rotation.y = (i - 1.5) * -spread * 0.12;
    });
    // pouce : le long de la main, ou replié en face des doigts (pour tenir une anse, un sac)
    tb.rotation.set(-0.25 - thumb * 0.7, -0.55 + thumb * 0.15, 0.12 + thumb * 0.35);
    t2.rotation.z = 0.15 + thumb * 0.45;
  };
  g.userData.pose = pose;
  g.userData.forearm = wrist;
  return g;
}
