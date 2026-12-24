// Le nez du caveçon (travail à pied) : sur la muserolle d'un licol en cuir (src/game/gearModels.js), un boudin rembourré, un
// arc de métal qui suit le dessus du nez, et ses trois anneaux. La longe s'attache à celui du milieu : posé en dernier, c'est
// lui que trouve ringOf (src/game/Leading.js).
import * as THREE from 'three';

const PAD = { half: 0.019, thick: 0.0095, out: 0.004, from: 0.2, to: 0.8 }; // (m ; parts du tour du nez, le dessous exclu)
const ARC = { half: 0.0075, thick: 0.0028, out: 0.0135, from: 0.31, to: 0.69 };
const RING = { r: 0.0135, tube: 0.0028, out: 0.026 };
const RINGS_AT = [0.36, 0.64, 0.5]; // (le milieu en dernier)
const _x = new THREE.Vector3(1, 0, 0);

/**
 * nose : les points de la muserolle, à partir du dessous de la mâchoire ; yc : la hauteur du milieu du nez ; strap, add :
 * les outils du harnachement ; pad, metal : les matières.
 */
export function cavessonNose({ add, strap, bone, nose, yc, pad, metal }) {
  const outward = (p) => new THREE.Vector3(p.x, p.y - yc, 0).normalize();
  const at = (f, out) => {
    const p = nose[Math.round(f * nose.length) % nose.length];
    return p.clone().addScaledVector(outward(p), out);
  };
  const along = ({ from, to, out }) => {
    const first = Math.round(from * nose.length);
    const last = Math.round(to * nose.length);
    return Array.from({ length: last - first + 1 }, (_, i) => at((first + i) / nose.length, out));
  };
  add(bone, strap(along(PAD), PAD.half, PAD.thick), pad);
  add(bone, strap(along(ARC), ARC.half, ARC.thick), metal);
  for (const f of RINGS_AT) {
    const p = at(f, RING.out);
    const ring = add(bone, new THREE.TorusGeometry(RING.r, RING.tube, 7, 18), metal, p.toArray());
    // (debout sur l'arc, dans le sens du nez)
    const n = outward(p);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _x.set(n.y, -n.x, 0));
  }
}
