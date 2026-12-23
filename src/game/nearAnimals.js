// Un animal collé à la caméra est coupé par son plan proche : on voyait l'intérieur de sa tête au bord de l'écran
// (à cheval, quand un autre cheval vient flairer). Il n'est pas dessiné tant que la caméra est dans son corps ou à moins
// de MARGIN ; jamais la monture, que l'on doit voir.

const MARGIN = 0.36; // (m, au-delà de la peau)
// Volume d'un animal, en parts de la longueur de son tronc : le corps couché le long du dos, puis l'encolure et la tête.
const BODY = { back: -0.6, front: 0.55, height: 0.85, radius: 0.28 };
const HEAD = { back: 0.5, front: 1.2, height: 1.12, radius: 0.34 };

/** Distance de p au segment couché { back, front, height } d'un animal dont le tronc mesure len, moins son rayon. */
function gapTo(part, local, len) {
  const along = Math.min(part.front * len, Math.max(part.back * len, local.z));
  return Math.hypot(local.x, local.y - part.height * len, local.z - along) - part.radius * len;
}

/** Distance (m) de la caméra à la peau de l'animal : position (au sol), heading (0 : vers +z), len (m). */
export function gapToAnimal(camera, { position, heading, len }) {
  const dx = camera.x - position.x;
  const dz = camera.z - position.z;
  const [s, c] = [Math.sin(heading), Math.cos(heading)];
  const local = { x: dx * c - dz * s, y: camera.y - position.y, z: dx * s + dz * c };
  return Math.min(gapTo(BODY, local, len), gapTo(HEAD, local, len));
}

/** Cache les animaux trop près de la caméra pendant draw(), puis les remet. */
export function drawWithoutNearAnimals(entities, camera, draw) {
  const hidden = [];
  for (const e of entities) {
    if (!e.root?.visible || e.ridden) continue;
    const len = e.data.look.bodyLen * e.scale;
    if (Math.abs(camera.x - e.position.x) > len * 3 || Math.abs(camera.z - e.position.z) > len * 3) continue;
    if (gapToAnimal(camera, { position: e.position, heading: e.heading, len }) < MARGIN) hidden.push(e.root);
  }
  for (const root of hidden) root.visible = false;
  try {
    draw();
  } finally {
    for (const root of hidden) root.visible = true;
  }
}
