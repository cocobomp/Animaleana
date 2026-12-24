// 🐾 Les coussinets d'une patte vue de tout près (chat, petits chiens) : quatre petits en goutte, la pointe vers la griffe,
// et le grand à lobes. Un dôme au bord fondu dans le poil, un peu grenu ; de taille 1, à mettre à l'échelle.

import * as THREE from 'three';

const AROUND = 72;
const RINGS = 14;
const RIM = { shade: 0.66, soft: 0.1 }; // le bord : plus sombre, et fondu dans le poil sur cette part du rayon
const GRAIN = { cat: 0.012, dog: 0.035 }; // (hauteur des grains, coussinet de taille 1)

const bump = (x, width) => Math.exp(-((x / width) ** 2));
const around = (angle, middle) => Math.atan2(Math.sin(angle - middle), Math.cos(angle - middle));

/** Les contours : angle (0 : à droite, PI/2 : vers les griffes) → point du bord. */
const OUTLINES = {
  toe: (a) => ({ x: Math.cos(a) * (1 - 0.3 * Math.max(0, Math.sin(a))), y: Math.sin(a) }),
  // chat : deux lobes devant, trois derrière
  cat: (a) => {
    const [front, back] = [around(a, Math.PI / 2), around(a, -Math.PI / 2)];
    const r = 1 - 0.13 * bump(front, 0.3) - 0.13 * (bump(back - 0.52, 0.16) + bump(back + 0.52, 0.16));
    return { x: Math.cos(a) * r * (1 - 0.14 * Math.max(0, Math.sin(a))), y: Math.sin(a) * r };
  },
  // chien : une pointe ronde devant, un creux derrière
  dog: (a) => {
    const r = 1 - 0.2 * bump(around(a, -Math.PI / 2), 0.42);
    return { x: Math.cos(a) * r * (1 - 0.34 * Math.max(0, Math.sin(a))), y: Math.sin(a) * r };
  },
};

const grainAt = (x, y) => Math.sin(x * 23 + Math.sin(y * 17) * 1.7) * Math.sin(y * 21 + Math.sin(x * 13) * 1.9);

/** kind : 'toe', 'cat' ou 'dog' (le grand) ; species : son grain. */
export function padGeometry(kind, species) {
  const outline = OUTLINES[kind];
  const [pos, color, index] = [[], [], []];
  for (let r = 0; r <= RINGS; r++) {
    const t = r / RINGS;
    const dome = Math.sqrt(Math.max(0, 1 - t ** 2.4));
    const shade = RIM.shade + (1 - RIM.shade) * dome;
    const alpha = Math.min(1, (1 - t) / RIM.soft);
    for (let i = 0; i < AROUND; i++) {
      const p = outline((i / AROUND) * Math.PI * 2);
      pos.push(p.x * t, p.y * t, dome + grainAt(p.x * t, p.y * t) * GRAIN[species] * dome);
      color.push(shade, shade, shade, alpha);
      if (r === RINGS) continue;
      const [a, b] = [r * AROUND + i, r * AROUND + ((i + 1) % AROUND)];
      index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
