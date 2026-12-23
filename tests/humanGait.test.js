// Marche et course des personnages : un pied posé recule exactement comme le corps avance (il ne glisse pas), en marche, en
// course, en virage et à l'arrêt.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { footAt, footCycle, FOOT, stanceShare, strideLength, stridePhase } from '../src/sim/humanGait.js';
import { animateGait } from '../src/game/models/avatarGait.js';
import { drainFootfalls } from '../src/game/footfalls.js';

/** Point du pied qui touche le sol : le talon quand la pointe est relevée, la pointe quand le talon se lève. */
const contact = (f) => {
  const p = f.roll < 0 ? FOOT.heel : FOOT.ball;
  return { z: f.z + p * Math.cos(f.roll) - FOOT.ankle * Math.sin(f.roll), y: f.y - p * Math.sin(f.roll) - FOOT.ankle * Math.cos(f.roll) };
};

/** Un personnage réduit à ses jambes : hanches, genoux, chevilles (mêmes longueurs que buildAvatar). */
function legsOnly() {
  const body = new THREE.Group();
  const root = new THREE.Group();
  body.add(root);
  const groups = (n) => Array.from({ length: n }, () => new THREE.Group());
  const a = { root, legs: groups(2), knees: groups(2), ankles: groups(2), arms: groups(2), elbows: groups(2), hands: groups(2), torso: new THREE.Group(), head: new THREE.Group(), life: { t: 0 }, tracks: true };
  for (let i = 0; i < 2; i++) {
    a.legs[i].position.set(i === 0 ? 0.095 : -0.095, 0.82, 0);
    a.knees[i].position.y = -0.4;
    a.ankles[i].position.y = -0.36;
    root.add(a.legs[i]);
    a.legs[i].add(a.knees[i]);
    a.knees[i].add(a.ankles[i]);
  }
  return { a, body };
}

/** Avance n images ; renvoie le plus grand déplacement (m) d'un pied tenu, d'une image à l'autre. */
function walk({ a, body }, state, n, { v, turn = 0 }) {
  let worst = 0;
  const last = [null, null];
  const dt = 1 / 60;
  for (let k = 0; k < n; k++) {
    state.heading += turn * dt;
    body.position.x += Math.sin(state.heading) * v * dt;
    body.position.z += Math.cos(state.heading) * v * dt;
    body.rotation.y = state.heading;
    state.phase += stridePhase(v, dt);
    a.life.t += dt;
    animateGait(a, state.phase, v);
    body.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const roll = Math.abs(a.gait.feet[i].ly - FOOT.ankle);
      const flat = a.gait.feet[i].held && a.gait.feet[i].step < 0 && roll < 1e-4;
      const p = flat ? a.ankles[i].getWorldPosition(new THREE.Vector3()) : null;
      if (p && last[i]) worst = Math.max(worst, Math.hypot(p.x - last[i].x, p.z - last[i].z));
      last[i] = p;
    }
  }
  return worst;
}

describe('foulée', () => {
  for (const v of [0.8, 1.4, 2.9, 4.5, 6.2]) {
    it(`à ${v} m/s, le point posé reste au sol et immobile`, () => {
      const duty = stanceShare(v);
      for (let u = 0.02; u < 0.98; u += 0.02) {
        const a = footAt(u * duty, v);
        const b = footAt((u + 0.005) * duty, v);
        if (Math.sign(a.roll) !== Math.sign(b.roll)) continue;
        const moved = contact(b).z - contact(a).z + 0.005 * duty * strideLength(v);
        expect(Math.abs(moved)).toBeLessThan(0.002);
        expect(Math.abs(contact(a).y)).toBeLessThan(0.002);
      }
    });
  }

  it('deux pieds au sol au pas, un temps en l’air en courant', () => {
    expect(stanceShare(1.2)).toBeGreaterThan(0.55);
    expect(stanceShare(6)).toBeLessThan(0.4);
    expect(footCycle(0, 0)).toBe(0);
    expect(footCycle(0, 1)).toBe(0.5);
  });

  it('le pied levé ne passe jamais sous le sol', () => {
    for (const v of [0.6, 1.4, 3, 6]) for (let c = 0; c < 1; c += 0.01) expect(footAt(c, v).y).toBeGreaterThan(FOOT.ankle * 0.7);
  });
});

describe('pieds tenus dans le monde', () => {
  it('ne glissent ni en ligne droite, ni en virage, ni à l’arrêt', () => {
    const p = legsOnly();
    const s = { heading: 0, phase: 0 };
    walk(p, s, 60, { v: 1.4 });
    expect(walk(p, s, 120, { v: 1.4 })).toBeLessThan(0.004);
    expect(walk(p, s, 120, { v: 1.4, turn: 1.2 })).toBeLessThan(0.006);
    expect(walk(p, s, 90, { v: 0 })).toBeLessThan(0.004);
  });

  it('à l’arrêt, les deux pieds reviennent sous le corps ; en pivotant, ils se replacent', () => {
    const p = legsOnly();
    const s = { heading: 0, phase: 0 };
    walk(p, s, 80, { v: 2 });
    walk(p, s, 120, { v: 0 });
    for (const f of p.a.gait.feet) expect(Math.hypot(f.cx, f.cz)).toBeLessThan(0.1);
    walk(p, s, 120, { v: 0, turn: 1 });
    for (const f of p.a.gait.feet) expect(Math.abs(f.cyaw)).toBeLessThan(0.75);
  });

  it('déplacé d’un coup, il repose ses pieds sous lui', () => {
    const p = legsOnly();
    const s = { heading: 0, phase: 0 };
    walk(p, s, 60, { v: 1.4 });
    p.body.position.x += 40;
    walk(p, s, 60, { v: 1.4 });
    for (const f of p.a.gait.feet) expect(Math.hypot(f.lx, f.lz)).toBeLessThan(0.9);
  });

  it('annonce ses pas, en nombre borné même si personne ne les lit', () => {
    drainFootfalls(() => {});
    const p = legsOnly();
    walk(p, { heading: 0, phase: 0 }, 6000, { v: 2 });
    let n = 0;
    drainFootfalls(() => { n += 1; });
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThanOrEqual(24);
    drainFootfalls(() => { n = -1; });
    expect(n).toBeGreaterThan(0);
  });
});
