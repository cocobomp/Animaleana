// Les petits objets du verger et du potager de l'ouest (plan : src/sim/farmDecor.js), dans une ferme sans écurie ni
// paddock : planches de légumes bordées de bois, épouvantail, tas de bûches ou de bottes de foin, brouette, échelle et
// cageots de pommes sous les fruitiers. Tout va dans le lot et les matières des objets de la cour (farmProps.js) : pas
// un appel de dessin de plus. Les arbres et la haie sont plantés par World.build avec ceux de la campagne (saisons,
// neige, vent) ; les feuilles et les fleurs d'ici fanent l'hiver comme celles des pots (winterPlants.js).

import * as THREE from 'three';

const BED_HEIGHT = 0.2;
const PLANK = 0.06;
const SCARECROW_HEIGHT = 1.9;
const LOG = { r: 0.13, len: 1.1, perRow: [6, 5, 4] };
const ROUND_BALE = { r: 0.6, len: 1.15 };

/** Planche de potager : cadre de planches, terre, et sa culture en rangs. */
function gardenBed(b, M, bed, y) {
  const { x, z, hw, hd } = bed;
  b.add(new THREE.BoxGeometry(hw * 2 - PLANK, BED_HEIGHT - 0.03, hd * 2 - PLANK), M.soil, [x, y + (BED_HEIGHT - 0.03) / 2, z]);
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(PLANK, BED_HEIGHT, hd * 2), M.wood, [x + s * hw, y + BED_HEIGHT / 2, z]);
    b.add(new THREE.BoxGeometry(hw * 2, BED_HEIGHT, PLANK), M.bench, [x, y + BED_HEIGHT / 2, z + s * hd]);
  }
  const top = y + BED_HEIGHT - 0.03;
  const rows = Math.floor((hd * 2 - 0.5) / 0.62);
  for (let i = 0; i <= rows; i++) {
    const rz = z - hd + 0.3 + i * 0.62;
    for (const [k, dx] of [-0.3, 0.3].entries()) crop(b, M, bed.crop, x + dx, top, rz + k * 0.12, i * 2 + k);
  }
}

/** Un plant : chou (boule de feuilles), fanes de carottes, ou pied de tomates sur son tuteur. */
function crop(b, M, kind, x, y, z, i) {
  if (kind === 'cabbage') {
    b.add(new THREE.IcosahedronGeometry(0.17, 1), M.leaf, [x, y + 0.1, z], [0, i, 0], [1.15, 0.75, 1.15]);
    return;
  }
  if (kind === 'carrot') {
    for (const a of [0, 2.1, 4.2]) b.add(new THREE.ConeGeometry(0.035, 0.3, 5), M.leaf, [x + Math.cos(a + i) * 0.05, y + 0.14, z + Math.sin(a + i) * 0.05], [Math.sin(a + i) * 0.35, 0, -Math.cos(a + i) * 0.35]);
    return;
  }
  b.add(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 5), M.wood, [x, y + 0.47, z]);
  b.add(new THREE.IcosahedronGeometry(0.19, 1), M.leaf, [x, y + 0.45, z], [0, i, 0], [0.9, 1.5, 0.9]);
  for (const [dx, dy, dz] of [[0.14, 0.38, 0.06], [-0.1, 0.55, 0.12], [0.03, 0.26, -0.15]]) b.add(new THREE.IcosahedronGeometry(0.05, 1), M.blooms[0], [x + dx, y + dy, z + dz]);
}

/** Épouvantail : deux bâtons en croix, une chemise, une tête de paille et un vieux chapeau. */
function scarecrow(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    b.add(new THREE.CylinderGeometry(0.035, 0.045, SCARECROW_HEIGHT, 6), M.wood, [0, SCARECROW_HEIGHT / 2, 0]);
    b.add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), M.wood, [0, 1.38, 0], [0, 0, Math.PI / 2]);
    b.add(new THREE.CylinderGeometry(0.2, 0.27, 0.62, 8, 1, true), M.bucketA, [0, 1.12, 0]);
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 6, 1, true), M.bucketA, [s * 0.42, 1.38, 0], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.07, 0.2, 6), M.straw, [s * 0.76, 1.38, 0], [0, 0, -s * Math.PI / 2]);
    b.add(new THREE.SphereGeometry(0.17, 10, 8), M.straw, [0, 1.62, 0]);
    b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 12), M.wood, [0, 1.74, 0], [0.12, 0, 0]);
    b.add(new THREE.ConeGeometry(0.17, 0.26, 10), M.wood, [0, 1.87, 0.01], [0.12, 0, 0]);
  });
}

/** Tas de bûches rangées (trois rangs). */
function logPile(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    LOG.perRow.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const lx = (i - (n - 1) / 2) * LOG.r * 2.05;
        b.add(new THREE.CylinderGeometry(LOG.r, LOG.r, LOG.len, 8), row % 2 ? M.bench : M.wood, [lx, LOG.r + row * LOG.r * 1.78, 0], [Math.PI / 2, 0, 0]);
      }
    });
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6), M.wood, [s * (LOG.r * 6.6), 0.37, 0]);
  });
}

/** Bottes de foin rondes : deux côte à côte, une troisième posée dessus. */
function baleStack(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    for (const [lx, ly] of [[-ROUND_BALE.r * 1.02, ROUND_BALE.r], [ROUND_BALE.r * 1.02, ROUND_BALE.r], [0, ROUND_BALE.r * 2.72]]) {
      b.add(new THREE.CylinderGeometry(ROUND_BALE.r, ROUND_BALE.r, ROUND_BALE.len, 16), M.straw, [lx, ly, 0], [Math.PI / 2, 0, 0]);
      for (const s of [-0.3, 0.3]) b.add(new THREE.CylinderGeometry(ROUND_BALE.r + 0.01, ROUND_BALE.r + 0.01, 0.03, 16, 1, true), M.iron, [lx, ly, s], [Math.PI / 2, 0, 0]);
    }
  });
}

/** Échelle de bois appuyée contre un fruitier. */
function ladder(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    const lean = 0.3;
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.05, 2.5, 0.04), M.wood, [s * 0.22, 1.19, -0.37], [lean, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const h = 0.3 + i * 0.32;
      b.add(new THREE.BoxGeometry(0.44, 0.035, 0.035), M.bench, [0, h * Math.cos(lean), -h * Math.sin(lean)]);
    }
  });
}

/** Deux cageots de pommes, l'un sur le coin de l'autre. */
function appleCrates(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    for (const [lx, lz, ly, turn] of [[0, 0, 0, 0], [0.5, 0.18, 0, 0.5]]) {
      b.local([lx, ly, lz], turn, () => {
        b.add(new THREE.BoxGeometry(0.6, 0.04, 0.42), M.bench, [0, 0.02, 0]);
        for (const s of [-1, 1]) {
          b.add(new THREE.BoxGeometry(0.6, 0.26, 0.03), M.bench, [0, 0.15, s * 0.21]);
          b.add(new THREE.BoxGeometry(0.03, 0.26, 0.42), M.wood, [s * 0.3, 0.15, 0]);
        }
        for (let i = 0; i < 8; i++) b.add(new THREE.IcosahedronGeometry(0.065, 1), M.blooms[i % 3 === 2 ? 1 : 0], [-0.2 + (i % 4) * 0.135, 0.27, -0.08 + Math.floor(i / 4) * 0.16]);
      });
    }
  });
}

/** Brouette de jardin (la même que celle de l'écurie), avec un peu de terre. */
function barrow(b, M, { x, z, rot }, y) {
  b.local([x, y, z], rot, () => {
    b.add(new THREE.BoxGeometry(0.62, 0.26, 0.8), M.barrow, [0, 0.47, 0], [0.12, 0, 0]);
    b.add(new THREE.BoxGeometry(0.54, 0.04, 0.7), M.soil, [0, 0.6, 0], [0.12, 0, 0]);
    b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.07, 14), M.iron, [0, 0.19, 0.55], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), M.wood, [s * 0.27, 0.36, -0.15], [Math.PI / 2 - 0.16, 0, 0]);
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6), M.iron, [s * 0.27, 0.17, -0.42]);
    }
  });
}

/**
 * Ajoute au lot b (matières M des objets de la cour) le potager et les objets du verger du plan.
 * world : pour la hauteur du sol.
 */
export function addWestDecor(b, M, world, plan) {
  const y = (p) => world.heightAt(p.x, p.z);
  for (const bed of plan.beds) gardenBed(b, M, bed, y(bed));
  const { props } = plan;
  scarecrow(b, M, props.scarecrow, y(props.scarecrow));
  (props.stack.kind === 'bales' ? baleStack : logPile)(b, M, props.stack, y(props.stack));
  ladder(b, M, props.ladder, y(props.ladder));
  appleCrates(b, M, props.crates, y(props.crates));
  barrow(b, M, props.barrow, y(props.barrow));
}
