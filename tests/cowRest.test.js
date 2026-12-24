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
/** Pli le plus fort entre deux os de la queue couchée (rad), et hauteur de son bout (m). */
const MAX_TAIL_BEND = 0.45;
const TAIL_TIP_HEIGHT = 0.06;
let gltf;

beforeAll(async () => {
  gltf = await loadRealCowGltf();
}, 120000);

const cow = (breed, more = {}) => buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex: 'f', ...more }, breed, gltf);
/** Son état à la ferme (sink : elle s'affaisse), et assez d'images pour qu'elle soit posée. */
const state = (posture, sink = true) => ({ v: 0, moving: false, size: 1, posture, sink, action: null });
const REST_FRAMES = 260;

/** Une vache couchée (ou endormie) à la ferme ; sink : false, dans le nid de la naissance. */
function resting(breed, { posture = 'lie', sink = true, look = {} } = {}) {
  const md = cow(breed, look);
  md.staticPose('stand');
  for (let i = 0; i < REST_FRAMES; i++) md.anim.update(1 / 30, state(posture, sink));
  return md;
}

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

describe('la vache couchée s\'affaisse sur son ventre', () => {
  it('la croupe descend, les pieds repliés restent à leur place', () => {
    for (const breed of BREEDS) {
      const flat = resting(breed, { sink: false });
      const md = resting(breed);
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
        const md = resting(breed, { posture });
        expect(lowest(md), `${breed} ${posture}`).toBeGreaterThan(-0.025);
        md.dispose();
      }
    }
  });

  it('la queue tombe de la croupe et s\'allonge dans l\'herbe en courbe, sans pli marqué', () => {
    for (const breed of BREEDS) {
      const md = resting(breed);
      md.root.updateMatrixWorld(true);
      const at = md.tailBones.map((b) => b.getWorldPosition(new THREE.Vector3()));
      const parts = at.slice(1).map((p, i) => p.clone().sub(at[i]).normalize());
      for (let i = 1; i < parts.length; i++) expect(parts[i - 1].angleTo(parts[i]), `${breed} ${i}`).toBeLessThan(MAX_TAIL_BEND);
      expect(at.at(-1).y, breed).toBeLessThan(TAIL_TIP_HEIGHT);
      md.dispose();
    }
  });

  it('l\'entité a bougé depuis l\'image d\'avant : la même pose (les matrices du monde sont remises à jour)', () => {
    const parent = new THREE.Group();
    const md = resting('holstein');
    parent.add(md.root);
    const here = joint(md, 'pelvis');
    parent.position.set(12, 0, 33);
    parent.rotation.y = 2;
    md.anim.update(1 / 300, state('lie'));
    expect(joint(md, 'pelvis').distanceTo(here)).toBeLessThan(0.01);
    md.dispose();
  });

  it('se coucher puis se relever : aucun pied, ni la tête, ni la queue ne saute', () => {
    const md = cow('holstein');
    md.staticPose('stand');
    let before = null;
    for (let i = 0; i < REST_FRAMES + 220; i++) {
      md.anim.update(1 / 30, state(i < REST_FRAMES ? 'lie' : 'stand'));
      const now = WATCHED.map((name) => joint(md, name));
      now.forEach((p, k) => {
        if (before) expect(p.distanceTo(before[k]), `${WATCHED[k]} image ${i}`).toBeLessThan(MAX_STEP);
      });
      before = now;
    }
    expect(md.anim.posture).toBe('stand');
    md.dispose();
  });

  it('le ventre s\'élargit couchée et reprend sa forme debout', () => {
    const md = resting('holstein');
    const wide = md.uniforms.rbAt.value;
    expect(wide.w).toBeGreaterThan(0.2);
    expect(md.uniforms.rbR.value.w).toBe(0); // (il ne descend pas sous l'herbe)
    for (let i = 0; i < 220; i++) md.anim.update(1 / 30, state('stand'));
    expect(wide.w).toBe(0);
    md.dispose();
  });

  it('le nid de la naissance, la pose figée et le veau gardent la pose du clip', () => {
    const nest = resting('holstein', { sink: false });
    const still = cow('holstein');
    still.staticPose('lie');
    for (const md of [nest, still]) expect(md.uniforms.rbAt.value.w).toBe(0);
    expect(nest.anim.lieSoleSlack).toBe(0.025);
    expect(Math.abs(joint(nest, 'pelvis').y - joint(still, 'pelvis').y)).toBeLessThan(0.02);
    const calf = resting('holstein', { look: { calf: true } });
    expect(calf.anim.S.rest).toBeUndefined();
    expect(calf.uniforms.rbAt.value.w).toBe(0);
    for (const md of [nest, still, calf]) md.dispose();
  });
});
