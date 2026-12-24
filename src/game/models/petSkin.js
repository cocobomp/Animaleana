// La peau d'un chien, d'un chat ou d'un lapin, mesurée pour ses vraies marques (markZones.js) : leurs trois robes gardent
// les mêmes repères (cLand, cHead, cEye, cMisc) et la même appartenance des sommets (cmpPart).

import { measureSkin } from './markZones.js';

export function petSkin(geometry, uniforms) {
  const [land, head, eye] = ['cLand', 'cHead', 'cEye'].map((name) => uniforms[name].value);
  const noseY = uniforms.cNoseY?.value ?? uniforms.cNose.value.y;
  const { cmpRest, cmpPart } = geometry.attributes;
  return measureSkin({
    rest: cmpRest,
    partAt: (i) => [cmpPart.getX(i), cmpPart.getY(i), cmpPart.getZ(i), cmpPart.getW(i)],
    land: {
      midX: uniforms.cMisc.value.x, hipZ: land.x, shZ: land.y, bellyY: land.z, topY: land.w,
      eye: [eye.x, eye.y, eye.z], nose: [noseY, head.w], neck: [head.y, head.z],
    },
  });
}
