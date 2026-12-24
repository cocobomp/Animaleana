// L'ombre douce sous un animal (un disque estompé, posé à plat sous son modèle). Au nid, elle tient dans le creux : plus
// large, le bord relevé de la paille la coupait net, comme une assiette sombre.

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
