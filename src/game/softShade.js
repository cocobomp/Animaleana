// L'ombre douce sous un animal ou un personnage (un disque estompé, posé à plat sous son modèle). Au nid, elle tient dans le
// creux : plus large, le bord relevé de la paille la coupait net, comme une assiette sombre. Sur un téléphone à l'aise, le
// contact de ses vraies jambes la remplace (castBlobs.js) ; elle revient dès qu'il s'en va.

import { Vector3 } from 'three';

const _size = new Vector3();

/** Ce disque : un enfant direct du modèle, dessiné avant tout ce qui est transparent. */
const shadeOf = (model) => model?.root?.children.find((o) => o.isMesh && o.renderOrder === -1 && o.material.transparent) ?? null;

/** room : le diamètre où elle doit tenir (m) ; sans room, elle reprend sa taille. */
export function fitShade(model, room = Infinity) {
  const shade = shadeOf(model);
  if (!shade) return;
  shade.userData.fullScale ??= shade.scale.clone();
  shade.scale.copy(shade.userData.fullScale);
  shade.getWorldScale(_size);
  shade.scale.x *= Math.min(1, room / _size.x);
  shade.scale.z *= Math.min(1, room / _size.z);
}

// L'ombre du cheval tient avec celle de ses sabots dans un seul maillage (horseReal.js) : elle reste.
const HORSE_SHADE = 'soleShadows';
const isShade = (o) => o.userData.contactShadow === true;

/** Le disque d'un corps (castBlobs.js : { model, root }) : sous le modèle de l'animal, ou à côté du personnage. */
function shadeUnder({ model, root }) {
  if (model) {
    const shade = shadeOf(model);
    return shade?.name === HORSE_SHADE ? null : shade;
  }
  const beside = root.parent?.isScene ? null : root.parent?.children.find(isShade);
  return root.children.find(isShade) ?? beside ?? null;
}

/** Ce disque, pâli de share (0 : comme son modèle le veut, 1 : effacé). */
function dim({ material, userData }, share) {
  if (material.opacity !== userData.dimmed) userData.own = material.opacity; // (son modèle vient de la régler)
  userData.dimmed = userData.own * (1 - share);
  material.opacity = userData.dimmed;
  material.visible = share < 1;
}

/** Les disques que le contact remplace en ce moment : begin(), fade() pour chaque corps, end(), à chaque image. */
export class SoftShades {
  constructor() {
    this.dimmed = new Set();
    this.before = new Set();
  }

  begin() {
    [this.dimmed, this.before] = [this.before, this.dimmed];
  }

  /** share : ce que le contact remplace du disque de ce corps (0 à 1). */
  fade(body, share) {
    const shade = share > 0 ? shadeUnder(body) : null;
    if (!shade) return;
    dim(shade, share);
    this.dimmed.add(shade);
    this.before.delete(shade);
  }

  /** Les autres reprennent le leur : trop loin, partis, ou plus de contact. */
  end() {
    for (const shade of this.before) dim(shade, 0);
    this.before.clear();
  }

  giveBack() {
    this.begin();
    this.end();
  }
}
