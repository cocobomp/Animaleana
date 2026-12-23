// Un animal collé à la caméra est coupé par son plan proche : on voyait l'intérieur de sa tête au bord de l'écran
// (à cheval, quand un autre cheval vient flairer). Il se fond à mesure que la caméra s'en approche et n'est plus dessiné
// à moins de GONE de sa peau ; jamais la monture, que l'on doit voir.
// Le fondu passe par la couverture des échantillons de l'anticrénelage (gl.sampleCoverage) : l'animal ne couvre plus
// qu'une part des échantillons de chaque pixel. Aucun shader à recompiler, aucun tri, et ses faces cachées le restent.
// Sans anticrénelage, il disparaît d'un coup à mi-chemin.

const GONE = 0.3; // (m, au-delà de la peau)
const WHOLE = 1.05;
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

/** Part visible (0 à 1) d'un animal à gap m de la caméra. */
export const nearShare = (gap) => Math.min(1, Math.max(0, (gap - GONE) / (WHOLE - GONE)));

/** Fait dessiner tout root sur la part share des échantillons ; renvoie de quoi le remettre comme avant. */
function fade(root, share, gl) {
  const was = [];
  root.traverse((o) => {
    if (!o.isMesh && !o.isSprite) return;
    const { onBeforeRender, onAfterRender } = o;
    was.push([o, onBeforeRender, onAfterRender]);
    o.onBeforeRender = function before(...args) {
      onBeforeRender.apply(this, args);
      gl.enable(gl.SAMPLE_COVERAGE);
      gl.sampleCoverage(share, false);
    };
    o.onAfterRender = function after(...args) {
      gl.disable(gl.SAMPLE_COVERAGE);
      onAfterRender.apply(this, args);
    };
  });
  return () => {
    for (const [o, before, after] of was) {
      o.onBeforeRender = before;
      o.onAfterRender = after;
    }
  };
}

/** Pendant draw(), fond ou cache les animaux trop près de la caméra, puis les remet. gl : le contexte du rendu. */
export function drawWithoutNearAnimals(entities, camera, draw, gl = null) {
  const undo = [];
  for (const e of entities) {
    if (!e.root?.visible || e.ridden) continue;
    const len = e.data.look.bodyLen * e.scale;
    if (Math.abs(camera.x - e.position.x) > len * 3 || Math.abs(camera.z - e.position.z) > len * 3) continue;
    const share = nearShare(gapToAnimal(camera, { position: e.position, heading: e.heading, len }));
    if (share >= 1) continue;
    if (share > 0 && gl) {
      undo.push(fade(e.root, share, gl));
    } else if (share < 0.5) {
      e.root.visible = false;
      undo.push(() => { e.root.visible = true; });
    }
  }
  try {
    draw();
  } finally {
    for (const back of undo) back();
  }
}
