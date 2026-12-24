// L'ombre propre des maisons d'un pays : sous le débord du toit, sous les rampants des pignons, au pied des murs, au fond
// d'un porche. Trop loin de la cour pour recevoir les ombres du soleil, leurs façades étaient plates comme du carton.
// Des voiles en dégradé (transparence par sommet), un doigt devant le mur : un seul lot, un appel de dessin.

import * as THREE from 'three';

const DARK = [0.05, 0.045, 0.06]; // (brun violacé, linéaire)
const OFF = 0.11; // (m devant le mur : l'ombre couvre aussi les fenêtres)
const EAVE = { drop: 0.62, dark: 0.5 }; // (m sous le débord, et force)
const FOOT = { rise: 0.85, dark: 0.34 };
const RAKE = { drop: 0.5, dark: 0.36 };

function shadeMaterial() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.userData.isShade = true; // (ne porte pas d'ombre : MeshBatch)
  return m;
}

/** Un voile entre quatre points [x, y, z] : a, b le bord sombre, d, c le bord clair ; strong, soft : leur force (0 à 1). */
function veil([a, b, c, d], strong, soft) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(6).fill([0, 1, 0]).flat(), 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute([strong, strong, soft, strong, soft, soft].flatMap((k) => [...DARK, k]), 4));
  return geo;
}

/** Le voile d'un pan de mur vers +z : de y0 (sombre) à y1 (clair), large de w, à z devant soi. */
export function shadeBand(b, { x = 0, z, w, y0, y1, dark, soft = 0 }) {
  b.shade ??= shadeMaterial();
  b.add(veil([[x - w / 2, y0, z], [x + w / 2, y0, z], [x + w / 2, y1, z], [x - w / 2, y1, z]], dark, soft), b.shade);
}

/** Habille d'ombre la maison de w × d, murs hauts de h, toit de roofH (repère de la maison, comme house() dans kit.js). */
export function houseShade(b, [w, d, h], roofH) {
  for (const s of [0, 1]) {
    b.local([0, 0, 0], s * Math.PI, () => {
      const z = d / 2 + OFF;
      shadeBand(b, { z, w, y0: h, y1: h - EAVE.drop, dark: EAVE.dark });
      shadeBand(b, { z, w, y0: 0, y1: FOOT.rise, dark: FOOT.dark });
    });
    b.local([0, 0, 0], Math.PI / 2 + s * Math.PI, () => {
      const z = w / 2 + OFF;
      shadeBand(b, { z, w: d, y0: 0, y1: FOOT.rise, dark: FOOT.dark });
      for (const side of [-1, 1]) {
        const [foot, top] = [[(side * d) / 2, h, z], [0, h + roofH, z]];
        b.add(veil([foot, top, [0, h + roofH - RAKE.drop, z], [foot[0], h - RAKE.drop, z]], RAKE.dark, 0), b.shade);
      }
    });
  }
}

/** L'ombre d'une tour carrée de côté w, haute de h : sous sa corniche et à son pied, sur les quatre faces. */
export function towerShade(b, w, h) {
  for (let k = 0; k < 4; k++) {
    b.local([0, 0, 0], (k * Math.PI) / 2, () => {
      shadeBand(b, { z: w / 2 + OFF, w, y0: h, y1: h - EAVE.drop * 2, dark: EAVE.dark });
      shadeBand(b, { z: w / 2 + OFF, w, y0: 0, y1: FOOT.rise * 1.6, dark: FOOT.dark });
    });
  }
}
