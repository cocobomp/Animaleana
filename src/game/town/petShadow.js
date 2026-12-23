// L'ombre au sol d'un animal (le petit rond sombre sous lui) : cachée quand la voiture ou le sac à dos le porte.

const shadowOf = (e) => e.model.root.children.find((m) => m.isMesh && m.material.isMeshBasicMaterial && m.geometry.type === 'PlaneGeometry');

export function showShadow(e, isShown) {
  const shadow = shadowOf(e);
  if (shadow) shadow.visible = isShown;
}
