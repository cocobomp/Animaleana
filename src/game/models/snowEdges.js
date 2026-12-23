// La neige en épaisseur, là où l'œil la cherche : bourrelets au bord des toits (gouttières, rives, faîtage) avec quelques
// glaçons, coiffes des appuis de fenêtre et des lisses de clôture. Le reste de la neige est peint par snowCap.js.
// Tout est en boudins fondus dans une seule géométrie : un appel de dessin par bâtiment. Ils grossissent et fondent avec
// gfx.snowTop (le shader les ramène sur leur axe, caché dans le bord du toit). uv.x : 1 pour la glace, uv.y : rayon (m).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { gfx } from '../gfx.js';
import { SNOW_RGB } from '../groundSnow.js';

const ROOF = { eave: 0.11, rake: 0.075, ridge: 0.13 };
const ICICLES = { clusters: 3, each: 4, shortest: 0.12, longest: 0.44, radius: 0.022 };
const DETAIL = { high: { sides: 7, step: 0.32 }, low: { sides: 5, step: 0.55 } };
// Neige sur les toits à partir de laquelle les bourrelets naissent, et où ils sont pleins.
const GROWN = { from: 0.2, full: 0.55 };
const ICE = 'vec3(0.62, 0.74, 0.82)';

const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Bruit doux à une dimension (0 à 1). */
function wave(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const k = f * f * (3 - 2 * f);
  return hash(i + seed * 57) * (1 - k) + hash(i + 1 + seed * 57) * k;
}

/** Matière de la neige en épaisseur : mate, avec de la glace luisante là où uv.x vaut 1. */
export function snowEdgeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...SNOW_RGB).multiplyScalar(0.9), roughness: 0.95 });
  m.userData.snowEdge = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gSnowTop = gfx.snowTop;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float gSnowTop;\nvarying float vIce;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vIce = uv.x;
transformed -= normal * uv.y * (1.0 - smoothstep(${GROWN.from.toFixed(2)}, ${GROWN.full.toFixed(2)}, gSnowTop));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vIce;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, ${ICE}, vIce);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, vIce);');
  };
  m.customProgramCacheKey = () => 'snow-edge';
  return m;
}

/** Boudin de from à to (Vector3) dont le rayon suit radiusAt(part 0 à 1) ; ice : 1 pour un glaçon. */
function roll(from, to, { radiusAt, steps, sides, ice = 0 }) {
  const axis = to.clone().sub(from);
  const dir = axis.clone().normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(dir);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const up = dir.clone().cross(side);
  const [position, normal, uv, index] = [[], [], [], []];
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const r = radiusAt(i / steps);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      p.copy(from).addScaledVector(axis, i / steps).addScaledVector(n, r);
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      uv.push(ice, r);
      if (i === steps || k === sides) continue;
      const at = i * (sides + 1) + k;
      index.push(at, at + 1, at + sides + 1, at + 1, at + sides + 2, at + sides + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** Bourrelet irrégulier de rayon moyen r entre deux points, arrondi aux bouts. seed : son dessin. */
function lump(a, b, r, seed, step) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const length = from.distanceTo(to);
  const steps = Math.max(3, Math.round(length / step));
  const round = Math.min(0.3, (r * 1.2) / length);
  const radiusAt = (t) => r * (0.62 + 0.76 * wave(t * length * 0.9, seed)) * Math.sqrt(Math.min(1, Math.min(t, 1 - t) / round + 0.02));
  return roll(from, to, { radiusAt, steps, sides: (DETAIL[gfx.quality] ?? DETAIL.low).sides });
}

const stepSize = () => (DETAIL[gfx.quality] ?? DETAIL.low).step;

/** Coiffe de neige d'un rebord ou d'une lisse, de a à b (points [x, y, z]). */
export const snowLedge = (a, b, r = 0.045, seed = 1) => lump(a, b, r, seed, Math.max(stepSize(), Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 5));

/** Quelques glaçons sous une gouttière (y, z) longue de 2 × half, par petits groupes. */
function icicles(half, y, z, seed) {
  const out = [];
  for (let c = 0; c < ICICLES.clusters; c++) {
    const at = (hash(seed * 13 + c) * 1.7 - 0.85) * half;
    for (let i = 0; i < ICICLES.each; i++) {
      const h = hash(seed * 31 + c * 7 + i);
      const x = at + (i - ICICLES.each / 2) * 0.13 + h * 0.06;
      const length = ICICLES.shortest + (ICICLES.longest - ICICLES.shortest) * h * h;
      out.push(roll(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y - length, z), {
        radiusAt: (t) => ICICLES.radius * (0.7 + h * 0.6) * (1 - t * 0.96), steps: 2, sides: 4, ice: 1,
      }));
    }
  }
  return out;
}

/**
 * Les bords enneigés d'un toit à deux pans (faîte le long de X) : half (demi-longueur, débord compris), reach (z de la
 * gouttière), low et high (hauteurs du dessus du toit à la gouttière et au faîte). seed : dessin propre au bâtiment.
 */
export function roofSnowEdges({ half, reach, low, high, seed = half * 3.7 + reach }) {
  const parts = [lump([-half, high, 0], [half, high, 0], ROOF.ridge, seed, stepSize())];
  for (const s of [-1, 1]) {
    parts.push(lump([-half, low, s * reach], [half, low, s * reach], ROOF.eave, seed + s, stepSize()));
    parts.push(...icicles(half, low - 0.06, s * (reach + 0.05), seed + s * 3));
    for (const e of [-1, 1]) parts.push(lump([e * half, low, s * reach], [e * half, high, 0], ROOF.rake, seed + s * 5 + e * 7, stepSize()));
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}
