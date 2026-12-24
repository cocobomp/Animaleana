// 🐕 La langue des grands chiens (modèle du shiba). Essoufflés ou tout contents, elle avance dans la gueule, passe
// par-dessus les dents du bas, puis pend devant la lèvre. Elle suit un rail tracé une fois par chien dans le repère de sa
// mâchoire. (Avant, ses os avançaient tout droit en se courbant : elle traversait le menton.)

import * as THREE from 'three';

const AX = new THREE.Vector3(1, 0, 0);
const _move = new THREE.Vector3();
// Pour une tête de taille 1 (m) : sa ligne au-dessus des dents, ce qui pend dehors, et devant la lèvre.
const OVER = 0.0035;
const OUT = 0.05;
const AHEAD = 0.003;
const LIP = { half: 0.012, depth: 0.03 }; // le milieu de la mâchoire, et son bout
const HANG = 0.18; // (rad) : la gueule est ouverte, elle pend droit
const ROOT = 0.3; // sa racine avance de cette part de sa longueur ; elle s'allonge du reste
const WIDER = [1, 1, 1.12, 1.3, 1.12, 0.78]; // d'un os au suivant, elle s'élargit en sortant ; son bout est rond
const LIFT = 0.35; // elle quitte le fond de la gueule au début du mouvement
const STEPS = 60;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** L'angle d'une direction vers l'avant (positif : elle descend). */
const slope = (dy, dz) => Math.atan2(-dy, dz);
const spin = ({ y, z }, a) => ({ y: y * Math.cos(a) - z * Math.sin(a), z: y * Math.sin(a) + z * Math.cos(a) });
const gap = (a, b) => Math.hypot(b.y - a.y, b.z - a.z);

/** Une ligne (y, z) qu'on parcourt en mètres : le point et sa pente. */
function track(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(0, p.y, p.z)), false, 'centripetal');
  const line = curve.getPoints(STEPS);
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + gap(line[i - 1], line[i]));
  return (s) => {
    let i = 1;
    while (i < line.length - 1 && far[i] < s) i++;
    const [a, b] = [line[i - 1], line[i]];
    const k = (s - far[i - 1]) / Math.max(1e-6, far[i] - far[i - 1]);
    return { y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, slope: slope(b.y - a.y, b.z - a.z) };
  };
}

/** Le milieu de la langue autour de chacun de ses os, et le bout de la mâchoire (sa pointe, le haut de ses dents). */
function mouth({ pos, si, sw, count }, tongue, jaw, size) {
  const mid = tongue.map(() => ({ y: 0, z: 0, w: 0 }));
  const chin = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    let [onTongue, onJaw] = [0, 0];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const bone = tongue.indexOf(si[k]);
      if (bone >= 0) { onTongue += sw[k]; mid[bone].y += y * sw[k]; mid[bone].z += z * sw[k]; mid[bone].w += sw[k]; }
      if (si[k] === jaw) onJaw += sw[k];
    }
    if (onTongue < 0.05 && onJaw > 0.6 && Math.abs(x) < LIP.half * size) chin.push({ y, z });
  }
  const tip = Math.max(...chin.map((p) => p.z));
  const top = Math.max(...chin.filter((p) => p.z > tip - LIP.depth * size).map((p) => p.y));
  return { mid: mid.map((m) => ({ y: m.y / m.w, z: m.z / m.w })), tip, top };
}

export class DogTongue {
  /** skin : pos, si, sw, count (au repos) ; bones, heads : ses os et leur place au repos ; size : la tête du chien. */
  constructor({ skin, bones, indices, jaw, heads, size }) {
    const { mid, tip, top } = mouth(skin, indices, jaw, size);
    this.bones = bones;
    this.mid = mid;
    this.heads = indices.map((i) => heads[i]);
    this.rest = mid.map((m, i) => { const [a, b] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]]; return slope(b.y - a.y, b.z - a.z); });
    this.along = mid.map((_, i) => mid.slice(0, i).reduce((s, m, k) => s + gap(m, mid[k + 1]), 0));
    const over = { y: top + OVER * size, z: tip - AHEAD * size };
    const lip = { y: top - AHEAD * size, z: tip + AHEAD * size };
    const hang = (d) => ({ y: lip.y - Math.cos(HANG) * d * size, z: lip.z + Math.sin(HANG) * d * size });
    this.way = track([mid[0], mid[1], mid[2], over, lip, hang(0.03), hang(0.12)]);
    const toLip = gap(mid[0], mid[1]) + gap(mid[1], mid[2]) + gap(mid[2], over) + gap(over, lip);
    const long = this.along.at(-1);
    this.root = ROOT * long;
    this.stretch = Math.max(0, toLip + OUT * size - this.root - long) / long;
  }

  /** out (0 à 1) : rentrée, puis qui pend ; turn : tourne un os autour d'un axe du chien ; pinv : repère du parent. */
  lay(out, turn, pinv) {
    const lift = smooth(0, LIFT, out);
    let before = null;
    for (let i = 0; i < this.bones.length; i++) {
      const { mid, heads, bones } = this;
      const on = this.way(out * this.root + this.along[i] * (1 + out * this.stretch));
      const angle = (on.slope - this.rest[i]) * lift;
      const off = spin({ y: mid[i].y - heads[i].y, z: mid[i].z - heads[i].z }, angle);
      const at = { y: mid[i].y + (on.y - mid[i].y) * lift - off.y, z: mid[i].z + (on.z - mid[i].z) * lift - off.z };
      const from = before ?? { angle: 0, at: { y: 0, z: 0 }, head: { y: 0, z: 0 } };
      const step = spin({ y: at.y - from.at.y, z: at.z - from.at.z }, -from.angle);
      const bone = bones[i];
      bone.position.lerp(bone.userData.restP, lift); // (certaines allures la bougent déjà)
      bone.quaternion.slerp(bone.userData.restQ, lift);
      _move.set(0, step.y - (heads[i].y - from.head.y), step.z - (heads[i].z - from.head.z));
      bone.position.add(_move.applyQuaternion(pinv.get(bone)));
      turn(bone, AX, angle - from.angle);
      bone.scale.x = 1 + (WIDER[i] - 1) * lift;
      before = { angle, at, head: heads[i] };
    }
  }
}
