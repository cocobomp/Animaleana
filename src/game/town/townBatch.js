// 🏘️ Toute la rue en quelques maillages : les pièces sont réunies par matière (enduit, pierre, tuiles, bois peint,
// tissu…), et chacune garde sa couleur (par sommet). Une vingtaine de maisons ne coûtent pas plus cher qu'une seule.

import * as THREE from 'three';

import { glassMaterial } from '../models/exteriorKit.js';
import { facadeMaterial } from '../models/facade.js';
import { mat } from '../models/interiorKit.js';
import { MeshBatch } from '../models/shapes.js';

const WHITE = 0xffffff;
const painted = { vertexColors: true };
const LEDGE_SNOW = 0.7; // pente à partir de laquelle la neige tient sur ce qui n'a pas de photo

function plain(roughness, extra = {}) {
  const m = mat(WHITE, roughness, { ...painted, ...extra });
  m.userData.snow = LEDGE_SNOW;
  return m;
}

/** Les matières de la rue (une seule de chaque) : les couleurs viennent des pièces. */
function townMaterials() {
  const bloom = plain(0.6);
  bloom.userData.plant = 'bloom';
  const leaf = plain(0.85);
  leaf.userData.plant = 'leaf';
  return {
    plaster: facadeMaterial('plaster', WHITE, { ...painted, roughness: 0.93 }) ?? plain(0.93),
    stone: facadeMaterial('stone', WHITE, { ...painted, roughness: 0.95 }) ?? plain(0.95),
    tiles: facadeMaterial('tiles', 0x9a5a40, { ...painted, relief: 1.1, roughness: 0.8 }) ?? plain(0.8),
    slate: facadeMaterial('slate', 0x7a8087, { ...painted, relief: 1, roughness: 0.8 }) ?? plain(0.8),
    planks: facadeMaterial('planks', WHITE, { ...painted, rotate: true, roughness: 0.78 }) ?? plain(0.78),
    paint: plain(0.62),
    gloss: plain(0.3, { metalness: 0.15 }),
    iron: plain(0.5, { metalness: 0.5 }),
    cloth: plain(0.92, { side: THREE.DoubleSide }),
    glass: glassMaterial(),
    carGlass: new THREE.MeshStandardMaterial({ color: 0x17262f, roughness: 0.03, metalness: 0.65, transparent: true, opacity: 0.6, depthWrite: false }),
    leaf,
    bloom,
  };
}

/** Des matières simples, sans photo : ce qu'on croise sur la route (tracteur, train, canards). */
export const plainMaterials = () => ({ paint: plain(0.7), gloss: plain(0.32, { metalness: 0.15 }), iron: plain(0.45, { metalness: 0.6 }) });

/** Un lot de pièces peintes : put(matière, forme, couleur, place, rotation, échelle). */
export class TownBatch extends MeshBatch {
  constructor(materials = townMaterials()) {
    super();
    this.M = materials;
    this.tint = new THREE.Color();
  }

  put(kind, geo, color = WHITE, pos = null, rot = null, scale = null) {
    const g = this.add(geo, this.M[kind], pos, rot, scale);
    if (kind !== 'glass') paint(g, this.tint.set(color));
    return g;
  }

  /** Une boîte [largeur, hauteur, profondeur]. */
  box(kind, size, color, pos, rot = null) {
    return this.put(kind, new THREE.BoxGeometry(...size), color, pos, rot);
  }

  /** Un tube droit de a à c, de rayon r. */
  rod(kind, a, c, r, color, seg = 6) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...c);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    const mid = from.clone().add(to).multiplyScalar(0.5);
    return this.put(kind, new THREE.CylinderGeometry(r, r, from.distanceTo(to), seg), color, mid.toArray(), new THREE.Euler().setFromQuaternion(turn));
  }

  /** Tout devient des maillages (un par matière) ; rien n'y est « occulteur » : la caméra ne passe pas dans les murs. */
  finish(group) {
    const meshes = this.build(group);
    for (const m of meshes) {
      m.userData.noOccluder = true;
      m.castShadow = m.material !== this.M.glass && m.material !== this.M.carGlass;
    }
    return meshes;
  }
}

function paint(geo, color) {
  const n = geo.attributes.position.count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(data, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(data, 3));
  geo.deleteAttribute('uv1');
}
