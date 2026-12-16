// Les outils du vétérinaire en 3D (src/game/care/vetScene.js) et ce qu'on voit sur l'animal malade :
// - le stéthoscope (la cloche posée sur la peau, son tuyau qui sort de l'image), le thermomètre, la lampe (avec sa
//   vraie lumière en cône), la gencive soulevée et ses dents (la tache blanche quand on appuie) ;
// - les signes : les puces qui sautent sur le dos, la goutte au nez, la larme, l'oreille rouge.
// Chaque objet est à la taille de l'animal (k : la hauteur de son tronc, en mètres).

import * as THREE from 'three';

const SILVER = { color: 0xd5dde2, metalness: 0.9, roughness: 0.22 };
const FLEA_COUNT = 16;
const FLEA_HOP = 9;
const LIGHT_POWER = 5;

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

/** Le stéthoscope : la cloche (origine : là où elle touche, +y : hors de la peau) et son tuyau, refait à chaque pose. */
export function stethoscope(kit, k) {
  const r = THREE.MathUtils.clamp(k * 0.07, 0.014, 0.04);
  const g = new THREE.Group();
  const head = new THREE.Group();
  g.add(head);
  kit.mesh(new THREE.CylinderGeometry(r, r * 1.05, r * 0.45, 28), kit.mat(SILVER), head).position.y = r * 0.22;
  kit.mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, r * 0.06, 28), kit.mat({ color: 0x1c2328, roughness: 0.5 }), head).position.y = 0.002;
  kit.mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.3, r * 0.9, 12), kit.mat(SILVER), head).position.y = r * 0.8;
  const tubeMat = kit.mat({ color: 0x2b6cb0, roughness: 0.45 });
  let tube = null;
  /** Pose la cloche en p (monde), contre la peau (normal), le tuyau qui part vers from (hors de l'image). */
  const place = (p, normal, from) => {
    g.position.copy(p);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
    const top = head.localToWorld(new THREE.Vector3(0, r * 1.2, 0));
    if (tube) {
      g.remove(tube);
      tube.geometry.dispose();
    }
    const pts = [top, top.clone().addScaledVector(normal, k * 0.25), from.clone().lerp(top, 0.4).add(new THREE.Vector3(0, k * 0.4, 0)), from]
      .map((q) => g.worldToLocal(q.clone()));
    tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r * 0.16, 8), tubeMat);
    tube.castShadow = true;
    g.add(tube);
  };
  g.visible = false;
  return { group: g, place, radius: r, dispose: () => tube?.geometry.dispose() };
}

/** Le thermomètre numérique : le corps blanc, le bout argenté (origine : le bout ; il pointe vers +x, le corps derrière). */
export function thermometer(kit, k) {
  const s = THREE.MathUtils.clamp(k * 0.5, 0.12, 0.3);
  const g = new THREE.Group();
  const body = kit.mesh(new THREE.CylinderGeometry(s * 0.05, s * 0.06, s * 0.75, 16), kit.mat({ color: 0xf8fafb, roughness: 0.35 }), g);
  body.rotation.z = Math.PI / 2;
  body.position.x = -s * 0.5;
  const tip = kit.mesh(new THREE.CylinderGeometry(s * 0.02, s * 0.035, s * 0.18, 12), kit.mat(SILVER), g);
  tip.rotation.z = Math.PI / 2;
  tip.position.x = -s * 0.06;
  const screen = kit.mesh(new THREE.BoxGeometry(s * 0.22, s * 0.02, s * 0.08), kit.mat({ color: 0x9fd3b9, emissive: 0x2a5a44, roughness: 0.4 }), g);
  screen.position.set(-s * 0.62, s * 0.055, 0);
  g.visible = false;
  return { group: g, size: s };
}

/** La lampe (origine : le verre ; elle éclaire vers +x) et sa lumière en cône, éteinte tant qu'on ne l'allume pas. */
export function penLight(kit, k) {
  const s = THREE.MathUtils.clamp(k * 0.4, 0.1, 0.24);
  const g = new THREE.Group();
  const body = kit.mesh(new THREE.CylinderGeometry(s * 0.07, s * 0.07, s * 0.8, 16), kit.mat({ color: 0x2d3a44, metalness: 0.4, roughness: 0.4 }), g);
  body.rotation.z = Math.PI / 2;
  body.position.x = -s * 0.42;
  const cap = kit.mesh(new THREE.CylinderGeometry(s * 0.09, s * 0.075, s * 0.14, 16), kit.mat({ color: 0xf2c230, roughness: 0.45 }), g);
  cap.rotation.z = Math.PI / 2;
  cap.position.x = -s * 0.03;
  const glass = kit.mesh(new THREE.CircleGeometry(s * 0.075, 20), kit.keep(new THREE.MeshBasicMaterial({ color: 0xfff6d0, toneMapped: false })), g);
  glass.rotation.y = Math.PI / 2;
  glass.position.x = s * 0.042;
  const spot = new THREE.SpotLight(0xfff2d0, 0, s * 12, 0.32, 0.55, 1.2);
  spot.castShadow = false;
  g.add(spot, spot.target);
  g.visible = false;
  /** Allume (on : 0 à 1) et vise la lampe de from vers to (monde). */
  const aim = (from, to, on) => {
    g.position.copy(from);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), to.clone().sub(from).normalize());
    spot.position.set(s * 0.05, 0, 0);
    spot.target.position.set(s * 2, 0, 0);
    spot.intensity = on * LIGHT_POWER;
  };
  return { group: g, spot, aim, size: s };
}

/**
 * La gencive soulevée et les dents (on la regarde de près, de profil) : origine au milieu de la gencive ; +x devant.
 * pale : gencive pâle (mal au ventre). spot : la tache blanche où l'on appuie (setBlanch).
 */
export function gumView(kit, len, pale) {
  const g = new THREE.Group();
  const gumMat = kit.mat({ color: pale ? 0xf3d4d6 : 0xf08a9a, roughness: 0.42 });
  const gum = kit.mesh(new THREE.CapsuleGeometry(len * 0.12, len * 0.62, 8, 20), gumMat, g);
  gum.rotation.z = Math.PI / 2;
  gum.scale.set(1, 1, 0.5);
  const tooth = kit.mat({ color: 0xfbf8ef, roughness: 0.3 });
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = kit.mesh(new THREE.BoxGeometry(len * 0.1, len * 0.16, len * 0.06), tooth, g);
    t.position.set(-len * 0.3 + (i * len * 0.6) / (n - 1), -len * 0.14, len * 0.012);
  }
  const lip = kit.mesh(new THREE.CapsuleGeometry(len * 0.05, len * 0.72, 6, 16), kit.mat({ color: 0x4a3430, roughness: 0.7 }), g);
  lip.rotation.z = Math.PI / 2;
  lip.position.y = len * 0.13;
  lip.scale.set(1, 1, 0.5);
  const spotMat = kit.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  const spot = kit.mesh(new THREE.CircleGeometry(len * 0.07, 24), spotMat, g);
  spot.castShadow = false;
  spot.position.z = len * 0.062;
  gum.userData.pick = 'gum';
  g.visible = false;
  return {
    group: g,
    gum,
    /** La tache blanche (0 : rose, 1 : blanche) à l'endroit p (monde) ou à sa place d'avant. */
    setBlanch(v, p = null) {
      if (p) {
        const q = g.worldToLocal(p.clone());
        spot.position.set(q.x, q.y, len * 0.062);
      }
      spotMat.opacity = Math.max(0, Math.min(1, v)) * 0.95;
    },
  };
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
