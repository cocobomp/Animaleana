// Le sécateur à onglons : deux lames d'acier qui se croisent, l'axe, deux longues poignées gainées d'orange, le ressort.
// Origine : le point de coupe entre les lames ; les lames le long de +x, ouvertes dans le plan xy ; les poignées vers -x.

import * as THREE from 'three';

import { tube } from './tube.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Une lame (m, sécateur de 20 cm) : le tranchant presque droit, le dos bombé, la pointe fine. */
const BLADE = { edge: [[-0.014, -0.001], [0.052, 0.0012]], back: [[0.04, 0.0095], [0.014, 0.0125], [-0.014, 0.0105]], thick: 0.0024 };
const ARM = [[-0.01, 0.005], [-0.026, 0.0085], [-0.045, 0.0145], [-0.07, 0.0205], [-0.098, 0.0225]];
const GRIP = { from: 0.3, thin: 0.0042, thick: 0.0072, flat: 0.8 };
const OPEN = 0.2; // (rad, de chaque côté)

function bladeGeometry(side) {
  const shape = new THREE.Shape();
  shape.moveTo(BLADE.edge[0][0], side * BLADE.edge[0][1]);
  shape.lineTo(BLADE.edge[1][0], side * BLADE.edge[1][1]);
  shape.splineThru(BLADE.back.map(([x, y]) => new THREE.Vector2(x, side * y)));
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: BLADE.thick, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0006, bevelSegments: 2, curveSegments: 12 });
}

/** La branche d'acier, puis sa gaine, plus grosse, un peu aplatie. */
function armGeometries(side) {
  const path = new THREE.CatmullRomCurve3(ARM.map(([x, y]) => v3(x, side * y, 0)));
  const points = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => path.getPoint(a + ((b - a) * i) / n));
  const bare = points(0, GRIP.from + 0.06, 8);
  const grip = points(GRIP.from, 1, 24);
  const swell = grip.map((_, i) => {
    const k = Math.min(1, i / 5);
    const r = GRIP.thin + (GRIP.thick - GRIP.thin) * k + 0.0004 * Math.sin(i * 1.5);
    return [r * GRIP.flat, r];
  });
  const across = v3(0, 0, 1);
  return [tube(bare, bare.map(() => [0.0028, GRIP.thin]), across, { segs: 12, squircle: 3 }), tube(grip, swell, across, { segs: 16 })];
}

/** keep : ce qu'on crée, à libérer. userData.open(k) : ouvert (1) ou fermé (0). */
export function hoofTrimmer(keep) {
  const g = new THREE.Group();
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xc4cad0, metalness: 0.9, roughness: 0.26 }));
  const orange = keep(new THREE.MeshStandardMaterial({ color: 0xd9581f, roughness: 0.5 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x33363a, metalness: 0.7, roughness: 0.38 }));
  const add = (parent, geo, material) => {
    const mesh = new THREE.Mesh(keep(geo), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const arms = [1, -1].map((side) => {
    const arm = new THREE.Group();
    g.add(arm);
    add(arm, bladeGeometry(side), steel).position.z = side > 0 ? 0.0002 : -BLADE.thick - 0.0002;
    const [bare, grip] = armGeometries(side);
    add(arm, bare, steel);
    add(arm, grip, orange);
    return { arm, side };
  });
  const bolt = add(g, new THREE.CylinderGeometry(0.0046, 0.0046, 0.0082, 6), dark);
  bolt.rotation.x = Math.PI / 2;
  bolt.position.x = -0.005;
  const coil = Array.from({ length: 40 }, (_, i) => v3(-0.034 + Math.cos(i * 0.9) * 0.0024, (i / 39 - 0.5) * 0.019, Math.sin(i * 0.9) * 0.0024));
  add(g, tube(coil, coil.map(() => [0.0005, 0.0005]), v3(0, 1, 0.3), { segs: 6 }), steel);
  g.userData.open = (k) => {
    for (const { arm, side } of arms) arm.rotation.z = side * OPEN * k;
  };
  g.userData.open(1);
  return g;
}
