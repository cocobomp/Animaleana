// 🏅 La médaille du collier, gravée au nom de l'animal : un disque de laiton, son nom en creux, un petit cœur dessous.
// La même image sert aux deux faces. Le collier porté (gearModels.js) et celui du magasin (petMarketShow.js) l'ont.

import * as THREE from 'three';

const PX = 128;
const RIM = 0.44; // (rayon du trait, part de l'image)
const NAME = { width: 0.74, max: 40, min: 17, y: -4 }; // (largeur, part de l'image ; tailles de lettre, px)
const BRASS = ['#f0cf7c', '#c1953c'];
const CUT = '#4a3413';
const SHINE = 'rgba(255, 244, 205, 0.75)';
export const BIGGER = 1.4; // (la médaille portée grandit un peu : son nom se lit de près)

const fontOf = (px) => `800 ${px}px 'Baloo 2', 'Avenir Next', system-ui, sans-serif`;

/** Le petit cœur sous le nom. */
function heart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  ctx.bezierCurveTo(x - s * 1.5, y, x - s * 0.8, y - s, x, y - s * 0.25);
  ctx.bezierCurveTo(x + s * 0.8, y - s, x + s * 1.5, y, x, y + s);
  ctx.fill();
}

/** Tout ce qui est gravé, une fois en clair décalé (le bord du creux), une fois en sombre. */
function engrave(ctx, name) {
  let px = NAME.max;
  ctx.font = fontOf(px);
  const wide = ctx.measureText(name).width;
  if (wide > PX * NAME.width) px = Math.max(NAME.min, (px * PX * NAME.width) / wide);
  ctx.font = fontOf(px);
  for (const [color, d] of [[SHINE, 1.6], [CUT, 0]]) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.fillText(name, d, NAME.y + d, PX * 0.8);
    heart(ctx, d, 31 + d, 7);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(d / 2, d / 2, PX * RIM, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function medalTexture(name) {
  const canvas = document.createElement('canvas');
  canvas.width = PX;
  canvas.height = PX;
  const ctx = canvas.getContext('2d');
  const metal = ctx.createLinearGradient(0, 0, PX, PX);
  metal.addColorStop(0, BRASS[0]);
  metal.addColorStop(1, BRASS[1]);
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, PX, PX);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // (les faces d'un cylindre de three.js ont leur haut à gauche : on dessine tourné d'un quart de tour)
  ctx.translate(PX / 2, PX / 2);
  ctx.rotate(-Math.PI / 2);
  engrave(ctx, name);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Grave ce nom sur la médaille d'un collier (group : ce qu'il y a dedans). Renvoie la matière à libérer, ou null. */
export function engraveMedal(group, name) {
  let medal = null;
  group.traverse((o) => { if (o.userData.collarMedal) medal = o; });
  if (!medal || !name) return null;
  const map = medalTexture(name);
  const material = medal.material.clone();
  material.map = map;
  material.color.set(0xffffff);
  material.userData = {}; // (à lui seul : libérée avec le collier)
  material.addEventListener('dispose', () => map.dispose());
  medal.material = material;
  return material;
}

/** Le collier que porte cet animal (gear : ce que rend buildGear), gravé à son nom. */
export function engraveWorn(gear, name) {
  for (const holder of gear?.userData.meshes ?? []) {
    const material = engraveMedal(holder, name);
    if (!material) continue;
    // (collier du chien : un groupe à lui, qui dit ce qu'il faut libérer ; du chat : chaque pièce l'est toute seule)
    if (!holder.isMesh) {
      holder.userData.dispose?.push(material);
      holder.traverse((o) => { if (o.userData.collarMedal) o.scale.setScalar(BIGGER); });
    }
    return;
  }
}
