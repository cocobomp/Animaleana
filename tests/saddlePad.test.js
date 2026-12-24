// Le tapis et la selle portés : le tapis dépasse de la selle avec des coins arrondis, à toutes les tailles ; la robe ne
// le perce pas (repos, galop) ; rien ne dépasse du pommeau. (Avant : un papier blanc en L, arrêté au-dessus du quartier.)
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const HORSES = { poney: { k: 0.95, R: 0.33 }, cheval: { k: 1, R: 0.34 }, trait: { k: 1.05, R: 0.42 } };
/** De la robe au tissu (m), au plus serré : au-dessous de zéro, elle passe à travers. */
const LEAST_ROOM = 0.001;

let M;
beforeAll(async () => {
  M = {
    ...(await import('../src/game/models/saddlePad.js')),
    ...(await import('../src/game/models/tackModels.js')),
    ...(await import('../src/game/models/horseReal.js')),
    ...(await import('../src/game/gearModels.js')),
    ...(await import('../src/sim/animal.js')),
    gltf: await loadRealHorseGltf(),
  };
}, 120000);

const saddled = (breed, item = 'saddle') => {
  const a = M.createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 900, seed: 77 });
  const model = M.buildRealHorseModel(a.look, a.breed, M.gltf);
  const gear = M.buildGear(model, a.look, { saddle: { item, color: 'brown' } });
  return { model, meshes: gear.userData.meshes, saddle: gear.userData.saddle };
};

describe('contour du tapis', () => {
  const styles = () => Object.entries(M.SADDLE_STYLES).filter(([, st]) => st.flap);

  it.each(Object.keys(HORSES))('%s : il dépasse derrière, dessous et devant chaque selle', (size) => {
    for (const [id, st] of styles()) {
      const { k, R } = HORSES[size];
      const pad = M.padOutline(st, { k, R });
      const long = st.flap[0] * k;
      expect(pad.depth, id).toBeGreaterThan(M.FLAP.from * R + long + 0.02);
      for (const v of [0, 0.25, 0.5, 0.75]) {
        const [back, front] = M.flapOutline(st, k)(v).map((s) => s + st.len * M.FLAP.ahead * k);
        const [padBack, padFront] = pad.sides(M.FLAP.from * R + v * long);
        expect(padBack, `${id} ${v}`).toBeLessThan(back - 0.02);
        expect(padFront, `${id} ${v}`).toBeGreaterThan(front + 0.005);
      }
    }
  });

  it('ses coins du bas sont arrondis', () => {
    const { k, R } = HORSES.cheval;
    const pad = M.padOutline(M.SADDLE_STYLES.saddle, { k, R });
    const wide = (d) => pad.sides(d)[1] - pad.sides(d)[0];
    const above = wide(pad.depth - pad.corner);
    expect(wide(pad.depth)).toBeLessThan(above - 1.6 * pad.corner);
    expect(wide(pad.depth - pad.corner / 2)).toBeGreaterThan(above - 0.5 * pad.corner);
  });
});

/** De la robe déformée au tissu (m), au milieu des mailles : la plus petite distance, vers l'extérieur du cheval. */
function room(model, pad) {
  const coat = model.coatMesh;
  const v = new THREE.Vector3();
  const toPad = pad.matrixWorld.clone().invert().multiply(coat.matrixWorld);
  const pos = new Float32Array(coat.geometry.attributes.position.count * 3);
  for (let i = 0; i < pos.length / 3; i++) coat.getVertexPosition(i, v).applyMatrix4(toPad).toArray(pos, i * 3);
  const still = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(coat.geometry.index);
  const skin = new THREE.Mesh(still, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const { position, normal } = pad.geometry.attributes;
  const wide = M.PAD_GRID.along + 2;
  let least = Infinity;
  const n = new THREE.Vector3();
  // (sans l'ourlet, qui touche la robe : les deux rangs du bord)
  for (let j = 2; j < position.count / wide - 3; j += 2) {
    for (let i = 2; i < wide - 3; i += 2) {
      const at = [j * wide + i, j * wide + i + 1, (j + 1) * wide + i, (j + 1) * wide + i + 1];
      const middle = (attribute, out) => at.reduce((sum, q) => sum.add(v.fromBufferAttribute(attribute, q)), out.set(0, 0, 0)).divideScalar(4);
      const p = middle(position, new THREE.Vector3());
      middle(normal, n).normalize();
      const [hit] = new THREE.Raycaster(p.clone().addScaledVector(n, 0.06), n.clone().negate(), 0, 0.14).intersectObject(skin);
      if (hit) least = Math.min(least, hit.distance - 0.06);
    }
  }
  return least;
}

describe('sur les vrais chevaux', () => {
  it.each(['falabella', 'selle_francais', 'percheron'])('%s : la robe ne perce pas le tapis, au repos et au galop', (breed) => {
    const { model, meshes } = saddled(breed);
    model.setFine(true); // (de près, la robe s'arrondit : c'est là qu'elle perçait)
    for (const v of [0, 6.5]) {
      for (let f = 0; f < 60; f++) {
        model.anim.update(1 / 30, { v, moving: v > 0, graze: 0, feeder: 0, turn: 0, fat: 1 }, {});
        if (f % 20 !== 19) continue;
        model.root.updateMatrixWorld(true);
        expect(room(model, meshes[0]), `${breed}, vitesse ${v}`).toBeGreaterThan(LEAST_ROOM);
      }
    }
  }, 60000);

  it('le tapis regarde vers l’extérieur, et rien ne se dresse sur le pommeau', () => {
    const { meshes, saddle } = saddled('selle_francais');
    const [pad] = meshes;
    const { position, normal } = pad.geometry.attributes;
    const wide = M.PAD_GRID.along + 2;
    const isFabric = (i) => i % wide > 1 && i % wide < wide - 2 && i > 2 * wide && i < position.count - 2 * wide; // (sans l'ourlet)
    for (let i = 0; i < position.count; i++) {
      if (isFabric(i)) expect(position.getX(i) * normal.getX(i) + normal.getY(i), `point ${i}`).toBeGreaterThan(-0.2);
    }
    // (le pommeau : la dernière coupe du siège ; ses anneaux retournés dressaient une boucle de 5 cm)
    const pommel = saddle.seat.at(-1);
    const tops = meshes.filter((m) => m.geometry && m.parent === pad.parent && m !== pad).flatMap((m) => {
      const p = m.geometry.attributes.position;
      return Array.from({ length: p.count }, (_, i) => i).filter((i) => p.getZ(i) > pommel.z - 0.03 && Math.abs(p.getX(i)) < 0.06).map((i) => p.getY(i));
    });
    expect(Math.max(...tops)).toBeLessThan(pommel.y + pommel.ry + 0.01);
  });

  it('le feutre sous la selle western aussi : il n’a qu’une face', () => {
    const { model, meshes: [pad] } = saddled('quarter', 'saddleWestern');
    const { position, normal } = pad.geometry.attributes;
    const yc = model.y0 - model.dims.R * 0.2;
    for (let i = 0; i < position.count; i++) {
      expect(position.getX(i) * normal.getX(i) + (position.getY(i) - yc) * normal.getY(i), `point ${i}`).toBeGreaterThan(0);
    }
  });
});
