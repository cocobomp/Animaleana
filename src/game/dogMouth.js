// 🐕 La langue d'un chien qu'on voit de près. Celle des petits chiens (modèle du jack) pend bien ; celle des autres, toute
// fine, passait à travers leur menton dès qu'ils étaient contents. En ville, en voiture et dans les petites scènes, elle
// reste dans leur gueule : ils sourient.

const STRAIGHT = [0, 0, 0, 0, 0, 0]; // (courbure de chacun de ses os)

const hangsWell = (e) => e.model?.build?.model === 'jack';

export function keepTongueIn(e) {
  const anim = e.model?.anim;
  if (e.data.species !== 'dog' || hangsWell(e) || !anim?.tongueSlide) return;
  anim.tongueSlide.set(0, 0, 0);
  anim.tongueCurl = STRAIGHT;
}

/** Tout content en voiture pendant sec secondes : la langue au vent, ou un grand sourire. */
export function enjoyRide(e, sec) {
  keepTongueIn(e);
  if (hangsWell(e)) e.panting = sec;
  else e.happyFor = sec;
}
