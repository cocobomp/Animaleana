// Le harnachement qu'on voit dans l'écurie : un licol et sa longe près de chaque box, et le coin sellerie (selles sur
// leurs bras, filets aux crochets, coffre). Les vrais modèles de la sellerie (tackModels.js), allégés.

import * as THREE from 'three';

import { beam, iron, plain, rod, wood, WOOD } from './propKit.js';
import { MeshBatch } from './shapes.js';
import { bakeMeshes, bridleModel, halterModel, saddleModel, withLite } from './tackModels.js';

const STRAPS = [0x9a3030, 0x2f5a86, 0x3f6f4a, 0x7a4a24, 0x5a3f7a];
const HALTER = { y: 1.16, scale: 1.22 };
// (deux cuirs seulement : chaque teinte coûte un appel de dessin)
const SADDLES = [['saddle', 'havana', 2.35], ['saddleJump', 'havana', 3.75]];
const BRIDLES = [[2.0, 'black'], [2.7, 'havana'], [3.4, 'havana'], [4.1, 'black']];
const PAD = 0x5d6f7c;
const ARM = 0.52; // (m) du mur au bout du porte-selle

/** La longe repliée en grandes boucles derrière le licol (à la place de celle, serrée, du modèle de vitrine). */
function leadLoops(halter) {
  const lead = halter.children.at(-1);
  const rope = lead.material;
  halter.remove(lead);
  for (let k = 0; k < 3; k++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075 + k * 0.006, 0.0075, 4, 14), rope);
    loop.position.set((k - 1) * 0.012, -0.17 - k * 0.012, -0.03 - k * 0.012);
    loop.scale.set(1, 2.3, 1);
    halter.add(loop);
  }
}

/** Un licol pendu et sa longe en boucles ; color : sa sangle. Origine en haut de la têtière. */
export function halterOnHook(color) {
  return withLite(() => {
    const halter = halterModel('halter', color);
    leadLoops(halter);
    return halter;
  });
}

/** Un licol par box, pendu à côté de sa porte. spots : [{ x, z, face (côté de l'allée : +1 ou -1) }]. */
export function halters(parent, spots) {
  const g = new THREE.Group();
  parent.add(g);
  spots.forEach(({ x, z, face }, i) => {
    const h = halterOnHook(STRAPS[i % STRAPS.length]);
    h.position.set(x, HALTER.y, z + face * 0.03);
    h.rotation.y = face > 0 ? 0 : Math.PI;
    h.scale.setScalar(HALTER.scale);
    g.add(h);
  });
  bakeMeshes(g);
  return g;
}

/** Le bras d'un porte-selle et le tapis posé dessus. */
function saddleArm(b, M, x, z) {
  b.add(beam(0.03, 0.24, 0.16), M.wood, [x + 0.02, 1.06, z]);
  b.add(beam(ARM, 0.06, 0.16), M.wood, [x + ARM / 2, 1.14, z]);
  rod(b, M.iron, [x + 0.03, 0.96, z], [x + ARM * 0.7, 1.11, z], 0.011);
  const pad = new THREE.CylinderGeometry(0.17, 0.2, 0.5, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
  b.add(pad, M.pad, [x + 0.32, 1.06, z], null, [1, 0.95, 1.15]);
}

/** Le coffre de bois ferré, deux tapis pliés dessus. */
function chest(b, M, x, z) {
  b.add(beam(1.1, 0.5, 0.56), M.wood, [x, 0.33, z]);
  b.add(beam(1.16, 0.07, 0.62), M.lid, [x, 0.61, z]);
  for (const s of [-0.42, 0.42]) b.add(beam(0.05, 0.56, 0.6), M.iron, [x + s, 0.35, z]);
  b.add(beam(0.1, 0.12, 0.02), M.iron, [x, 0.52, z - 0.29]);
  b.add(beam(0.62, 0.045, 0.42, 0.02), M.pad, [x - 0.1, 0.67, z]);
  b.add(beam(0.58, 0.045, 0.4, 0.02), M.pad, [x - 0.08, 0.713, z + 0.01], [0, 0.06, 0]);
}

/** Le coin sellerie : x0 : le mur du bout ; from le passage, vers la porte. Renvoie le groupe. */
export function tackCorner(parent, x0) {
  const g = new THREE.Group();
  parent.add(g);
  const x = x0 + 0.1;
  const b = new MeshBatch();
  const M = { wood: wood(WOOD.mid), lid: wood(WOOD.dark), iron: iron(), pad: plain(PAD, 0.95, { side: THREE.DoubleSide }) };
  for (const [, , z] of SADDLES) saddleArm(b, M, x, z);
  for (const [z] of BRIDLES) rod(b, M.iron, [x, 1.92, z], [x + 0.09, 1.94, z], 0.01);
  chest(b, M, x0 + 2.1, 4.5);
  b.build(g);
  withLite(() => {
    for (const [id, color, z] of SADDLES) {
      const s = saddleModel(id, color);
      s.position.set(x + 0.32, 1.24, z);
      s.rotation.y = -Math.PI / 2;
      g.add(s);
    }
    for (const [z, color] of BRIDLES) {
      const h = bridleModel('bridle', color);
      h.position.set(x + 0.07, 1.9, z);
      h.rotation.y = Math.PI / 2;
      g.add(h);
    }
  });
  bakeMeshes(g);
  return g;
}
