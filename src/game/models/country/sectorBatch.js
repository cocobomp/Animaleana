// Le décor d'un pays entoure la cour : fusionné d'un seul bloc par matière, il serait dessiné tout entier (et une seconde
// fois pour les ombres) où que l'on regarde. Fusionné par quart d'horizon, ce qui est dans le dos ne coûte rien.

import { MeshBatch } from '../shapes.js';

const NEAR = 26; // (m : la cour et le pas de la porte, d'un seul bloc)

/** Le quart d'horizon d'un point : 0 à 3, ou 4 tout près de la cour. */
export function sectorOf(x, z) {
  if (Math.hypot(x, z) < NEAR) return 4;
  return Math.round((Math.atan2(x, z) / (Math.PI / 2)) + 4) % 4;
}

/** Un MeshBatch dont build() fusionne à part les pièces de chaque quart d'horizon (repère du lieu). */
export class SectorBatch extends MeshBatch {
  build(parent, options) {
    const sectors = Array.from({ length: 5 }, () => new Map());
    for (const [material, geometries] of this.parts) {
      for (const geometry of geometries) {
        const { position } = geometry.attributes;
        const parts = sectors[sectorOf(position.getX(0), position.getZ(0))];
        if (!parts.has(material)) parts.set(material, []);
        parts.get(material).push(geometry);
      }
    }
    return sectors.flatMap((parts) => {
      this.parts = parts;
      return super.build(parent, options);
    });
  }
}
