// L'état d'une robe : les réglages propres à l'espèce (saleté, sueur, laine, taches, couleurs…) tels qu'ils étaient quand
// sa robe de loin a été cuite (farBody.js). Quand l'un d'eux s'en écarte assez pour que l'œil le voie, elle est à refaire.

import * as THREE from 'three';

const STANDARD = new Set(Object.keys(THREE.ShaderLib.physical.uniforms));

/** Ce qui vit sans cesse et ne change pas la couleur du poil : le souffle, le nez du lapin, les reflets du ciel. */
const LIVING = new Set(['cBreath', 'cSniff', 'cPuff', 'cShut', 'cGaze', 'groundShade', 'hRim', 'hRimTint', 'hSatin', 'hSkyRim', 'hFill', 'ruSkyRim', 'cSheen', 'cEarGlow', 'rbAt', 'rbR', 'farPaint', 'farSoon', 'clippingPlanes']);

/** Écarts qui se voient : une part (0 à 1), une mesure ou une place (m), une couleur (en racine, comme l'œil la voit). */
const PART_STEP = 0.03;
const PLACE_STEP = 0.004;
const COLOR_STEP = 0.012;
/** Une image changée se reconnaît à son numéro et à sa version. */
const VERSIONS = 1000;

/** Donne à see chaque nombre de value, avec l'écart toléré pour lui (scratch : tableau de travail, pour ne rien créer). */
function readNumbers(value, see, scratch) {
  if (typeof value === 'number') see(value, PART_STEP);
  else if (value?.isTexture) see(value.id + value.version / VERSIONS, 0);
  else if (value?.toArray) {
    scratch.length = 0;
    value.toArray(scratch);
    for (const x of scratch) see(value.isColor ? Math.sqrt(Math.max(0, x)) : x, value.isColor ? COLOR_STEP : PLACE_STEP);
  } else if (Array.isArray(value)) for (const x of value) readNumbers(x, see, scratch);
  else see(Number(!!value), 0);
}

export class CoatState {
  /** uniforms : ceux de la robe (ceux de three.js sont laissés de côté). */
  constructor(uniforms) {
    this.uniforms = Object.entries(uniforms).filter(([name]) => !STANDARD.has(name) && !LIVING.has(name)).map(([, uniform]) => uniform);
    this.scratch = [];
    this.baked = null;
  }

  each(see) {
    for (const { value } of this.uniforms) readNumbers(value, see, this.scratch);
  }

  /** Retient l'état du moment : la robe vient d'être cuite. */
  take() {
    const baked = [];
    this.each((x) => baked.push(x));
    this.baked = baked;
  }

  /** L'état s'est-il écarté de celui de la cuisson ? */
  hasMoved() {
    const { baked } = this;
    if (!baked) return true;
    let [i, moved] = [0, false];
    this.each((x, step) => {
      moved ||= !(Math.abs(x - baked[i]) <= step);
      i++;
    });
    return moved || i !== baked.length;
  }
}
