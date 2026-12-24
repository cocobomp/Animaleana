// La vache couchée s'affaisse sur son ventre (src/game/models/cowRest.js), sur les vrais modèles : la croupe descend
// jusqu'au sol, les pieds repliés restent où le clip les pose, rien ne passe sous l'herbe, la queue s'allonge derrière,
// et ni la descente ni la levée ne font sauter un pied, la tête ou la queue. Le veau garde sa pose.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildRealCowModel } from '../src/game/models/cowReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';

const BREEDS = ['holstein', 'highland', 'charolaise', 'herens'];
/** Os suivis pendant le mouvement, et leur plus grand pas en une image à 30 images/s (m). */
const WATCHED = ['toesL', 'toesR', 'htoesL', 'htoesR', 'metacarpusL', 'metatarsusR', 'head', 'tail6'];
const MAX_STEP = 0.07;
let gltf;

beforeAll(async () => {
  gltf = await loadRealCowGltf();
}, 120000);

const cow = (breed, more = {}) => buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex: 'f', ...more }, breed, gltf);
const state = (posture) => ({ v: 0, moving: false, size: 1, posture, action: null });

/** Place d'un os dans le repère de la vache. */
function joint(md, name) {
  md.root.updateMatrixWorld(true);
  const bone = md.bones[md.anim.base.index.get(name)];
  return md.root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld));
}

/** Point le plus bas de toute la peau, ventre étalé compris. */
function lowest(md) {
  md.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < md.mesh.geometry.attributes.position.count; i++) {
    low = Math.min(low, md.mesh.getVertexPosition(i, v).applyMatrix4(md.mesh.matrixWorld).y);
  }
  return low;
}

/** La même vache couchée sans s'affaisser : la pose du clip. */
function clipOnly(breed) {
  const md = cow(breed);
  md.anim.settle = () => {};
  md.staticPose('lie');
  return md;
}

describe('la vache couchée s\'affaisse sur son ventre', () => {
  it('la croupe descend, les pieds repliés restent à leur place', () => {
    for (const breed of BREEDS) {
      const flat = clipOnly(breed);
      const md = cow(breed);
      md.staticPose('lie');
      expect(joint(flat, 'pelvis').y - joint(md, 'pelvis').y, breed).toBeGreaterThan(0.08);
      for (const foot of ['toesL', 'toesR', 'htoesL', 'htoesR']) {
        expect(joint(md, foot).distanceTo(joint(flat, foot)), `${breed} ${foot}`).toBeLessThan(0.02);
      }
      flat.dispose();
      md.dispose();
    }
  });

  it('couchée ou endormie : rien ne passe sous l\'herbe, ni la queue, ni la tête posée', () => {
    for (const breed of BREEDS) {
      for (const posture of ['lie', 'sleep']) {
        const md = cow(breed);
        md.staticPose(posture);
        expect(lowest(md), `${breed} ${posture}`).toBeGreaterThan(-0.025);
        md.dispose();
      }
    }
  });

  it('l\'entité vient d\'être placée ailleurs : la même pose (les matrices du monde sont remises à jour)', () => {
    const parent = new THREE.Group();
    const md = cow('holstein');
    parent.add(md.root);
    md.staticPose('lie');
    const here = joint(md, 'pelvis');
    parent.position.set(12, 0, 33);
    parent.rotation.y = 2;
    md.staticPose('lie');
    expect(joint(md, 'pelvis').distanceTo(here)).toBeLessThan(1e-3);
    md.dispose();
  });

  it('se coucher puis se relever : aucun pied, ni la tête, ni la queue ne saute', () => {
    const md = cow('holstein');
    md.staticPose('stand');
    let before = null;
    for (let i = 0; i < 480; i++) {
      md.anim.update(1 / 30, state(i < 260 ? 'lie' : 'stand'));
      const now = WATCHED.map((name) => joint(md, name));
      now.forEach((p, k) => {
        if (before) expect(p.distanceTo(before[k]), `${WATCHED[k]} image ${i}`).toBeLessThan(MAX_STEP);
      });
      before = now;
    }
    expect(md.anim.posture).toBe('stand');
    md.dispose();
  });

  it('le ventre s\'élargit couchée et reprend sa forme debout ; le veau garde sa pose', () => {
    const md = cow('holstein');
    const wide = md.uniforms.rbAt.value;
    md.staticPose('lie');
    expect(wide.w).toBeGreaterThan(0.2);
    expect(md.uniforms.rbR.value.w).toBe(0); // (il ne descend pas sous l'herbe)
    md.staticPose('stand');
    expect(wide.w).toBe(0);
    md.dispose();
    const calf = cow('holstein', { calf: true });
    calf.staticPose('lie');
    expect(calf.anim.S.rest).toBeUndefined();
    expect(calf.uniforms.rbAt.value.w).toBe(0);
    calf.dispose();
  });
});
