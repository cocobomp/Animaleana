// Doigts et griffes peints des petits chiens (modèle du jack russell) : son maillage a des pieds lisses en
// chaussettes, sans doigts ni griffes (le shiba a les siens, modelés). Le shader de la robe (dogCoat.js, cmpToes) y
// ombre les sillons entre les quatre doigts et peint une griffe sombre au bout de chacun, d'après la place des pieds
// au repos mesurée ici une fois par modèle.
import * as THREE from 'three';

/** Pieds : sommets à moins de cette hauteur (m) et de cette distance de l'os des doigts (m, de côté et en long). */
const FOOT_Y = 0.04;
const FOOT_DX = 0.05;
const FOOT_DZ = 0.06;
const TOE_BONES = ['toesL', 'toesR', 'htoesL', 'htoesR'];

/**
 * Repères des quatre pieds au repos (centre de côté, os des doigts en long, demi-largeur, avancée du bout du pied
 * devant l'os) : Vector4 × 4, ou null si le modèle n'a pas ses os de doigts.
 */
export function measureFeet(heads, index, pos) {
  const feet = [];
  for (const nm of TOE_BONES) {
    const t = heads[index.get(nm)];
    if (!t) return null;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3];
      const z = pos[i * 3 + 2];
      if (pos[i * 3 + 1] > FOOT_Y || Math.abs(x - t.x) > FOOT_DX || Math.abs(z - t.z) > FOOT_DZ) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z1 = Math.max(z1, z);
    }
    if (!(x1 > x0)) return null;
    feet.push(new THREE.Vector4((x0 + x1) / 2, t.z, (x1 - x0) / 2, z1 - t.z));
  }
  return feet;
}
