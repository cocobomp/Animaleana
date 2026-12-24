// Les deux nappes d'un ruisseau : son lit de galets, qui épouse la berge, et l'eau, posée à plat d'un bord à l'autre.

import * as THREE from 'three';

/** Au-dessus du sol (m) : l'eau, le lit, son bord extérieur (il se fond dans l'herbe). */
const LIFT = { water: 0.075, bed: 0.03, rim: 0.012 };
const BANK = { near: 0.35, far: 1 }; // (m hors de l'eau : les galets mouillés, puis les derniers dans l'herbe)
const FADE = 5; // (m : il s'efface à ses deux bouts)
const BED = [
  { half: -1, out: -BANK.far, solid: 0, light: 1, y: 'rim' }, { half: -1, out: -BANK.near, solid: 0.8, light: 0.72 },
  { half: -1, out: 0, solid: 1, light: 0.44 }, { half: 0, out: 0, solid: 1, light: 0.5 }, { half: 1, out: 0, solid: 1, light: 0.44 },
  { half: 1, out: BANK.near, solid: 0.8, light: 0.72 }, { half: 1, out: BANK.far, solid: 0, light: 1, y: 'rim' },
];
const WATER = [-1, -0.6, 0, 0.6, 1];

/** Pour chaque point du tracé : sa travers (vers la droite du courant), la hauteur de l'eau et son effacement. */
export function crossings(points, heightAt) {
  const total = points[points.length - 1].s;
  const ground = points.map((p) => heightAt(p.x, p.z));
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const near = ground.slice(Math.max(0, i - 2), i + 3);
    return {
      ...p,
      nx: (b.z - a.z) / length,
      nz: -(b.x - a.x) / length,
      y: near.reduce((sum, h) => sum + h, 0) / near.length + LIFT.water,
      fade: Math.min(1, Math.min(p.s, total - p.s) / FADE),
    };
  });
}

/** Une nappe : rows × columns sommets ; vertex(row, column) rend { x, y, z, ...ses attributs }. */
function sheet(rows, columns, vertex) {
  const data = { position: [], run: [], look: [] };
  const index = [];
  rows.forEach((row, i) => columns.forEach((column, j) => {
    const v = vertex(row, column);
    data.position.push(v.x, v.y, v.z);
    data.run.push(...v.run);
    data.look.push(...v.look);
    if (i === rows.length - 1 || j === columns.length - 1) return;
    const a = i * columns.length + j;
    index.push(a, a + 1, a + columns.length, a + 1, a + columns.length + 1, a + columns.length);
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.position, 3));
  geometry.setAttribute('aRun', new THREE.Float32BufferAttribute(data.run, 2));
  geometry.setAttribute('aLook', new THREE.Float32BufferAttribute(data.look, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Le lit : aLook = (présence des galets, clarté : mouillés, ils sont sombres) ; aRun = l'endroit, en mètres. */
export function bedGeometry(rows, heightAt) {
  return sheet(rows, BED, (row, { half, out, solid, light, y }) => {
    const across = half * row.half + out;
    const x = row.x + row.nx * across;
    const z = row.z + row.nz * across;
    const ground = heightAt(x, z) + LIFT[y ?? 'bed'];
    // (dans une pente, la berge du bas monte jusqu'à l'eau)
    const bank = solid === 1 ? row.y - (half ? 0.02 : LIFT.water) : -Infinity;
    return { x, y: Math.max(ground, bank), z, run: [x, z], look: [solid * row.fade, light] };
  });
}

/** L'eau : aRun = (en travers, au fil de l'eau) en mètres ; aLook = (profondeur de 0 au bord à 1, présence). */
export function waterGeometry(rows) {
  return sheet(rows, WATER, (row, k) => {
    const across = k * (row.half + 0.06);
    return { x: row.x + row.nx * across, y: row.y, z: row.z + row.nz * across, run: [across, row.s], look: [1 - k * k, row.fade] };
  });
}
