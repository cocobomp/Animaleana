// Ce qu'on voit sur l'animal malade pendant l'examen (src/game/care/vetSigns.js) : les puces qui sautent sur le dos, la
// goutte au nez, la larme, l'oreille rouge. Et la fabrique des objets de la scène (propKit), aussi pour ses outils
// (vetTools.js, gumLens.js). k : la hauteur du tronc de l'animal, en mètres.

import * as THREE from 'three';

const FLEA_COUNT = 16;
const FLEA_HOP = 9;

/** Une fabrique d'objets : chaque géométrie, matière, texture est notée pour être libérée (dispose). */
export function propKit() {
  const own = [];
  const keep = (x) => {
    own.push(x);
    return x;
  };
  const mat = (o) => keep(new THREE.MeshStandardMaterial(o));
  const mesh = (geo, m, into = null) => {
    const o = new THREE.Mesh(keep(geo), m);
    o.castShadow = true;
    o.receiveShadow = true;
    into?.add(o);
    return o;
  };
  return { keep, mat, mesh, dispose: () => own.forEach((x) => x.dispose?.()) };
}

/** Pose obj sur un os (ou le porteur de l'animal) à la place monde p, sans hériter de son échelle ni de sa rotation. */
export function attachAt(bone, obj, p) {
  bone.updateWorldMatrix(true, false);
  obj.position.copy(bone.worldToLocal(p.clone()));
  const ws = bone.getWorldScale(new THREE.Vector3());
  obj.scale.set(1 / ws.x, 1 / ws.y, 1 / ws.z);
  obj.quaternion.copy(bone.getWorldQuaternion(new THREE.Quaternion()).invert());
  bone.add(obj);
  return obj;
}

/** Les puces : de petits points noirs qui sautent sur le dos et les flancs. Renvoie { group, update(time) }. */
export function fleas(kit, spots, k) {
  const geo = kit.keep(new THREE.SphereGeometry(1, 6, 4));
  const im = new THREE.InstancedMesh(geo, kit.mat({ color: 0x1b130e, roughness: 0.6 }), FLEA_COUNT);
  im.castShadow = false;
  const size = Math.max(0.0035, k * 0.016);
  const base = [];
  for (let i = 0; i < FLEA_COUNT; i++) {
    const c = spots[i % spots.length];
    base.push(new THREE.Vector3(c.x + Math.sin(i * 4.1) * c.r * 0.8, c.y + Math.cos(i * 2.7) * c.r * 0.5, c.z + c.r * 0.1));
  }
  const m = new THREE.Matrix4();
  const update = (time) => {
    for (let i = 0; i < FLEA_COUNT; i++) {
      const hop = Math.max(0, Math.sin(time * FLEA_HOP + i * 2.3)) * size * 2.5;
      m.makeScale(size, size * 0.65, size * 0.8).setPosition(base[i].x, base[i].y + hop, base[i].z);
      im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group: im, update };
}

/** Une goutte d'eau (nez qui coule, larme) : transparente, brillante. */
export function droplet(kit, r) {
  const d = kit.mesh(new THREE.SphereGeometry(r, 14, 10), kit.mat({ color: 0xcfeeff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }));
  d.castShadow = false;
  return d;
}

/** L'intérieur de l'oreille rouge : un halo rouge doux. */
export function redGlow(kit, r) {
  const m = kit.mesh(new THREE.SphereGeometry(r, 16, 12), kit.keep(new THREE.MeshBasicMaterial({ color: 0xe0433a, transparent: true, opacity: 0.45, depthWrite: false })));
  m.castShadow = false;
  return m;
}
