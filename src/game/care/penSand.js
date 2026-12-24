// Le sable du rond de longe : la photo du sable piétiné des carrières (textures/sand-arena.webp, sa clarté et son relief,
// avec les empreintes des sabots), teinte en beige ; sans elle (tests, réseau lent), un sable peint. Le sable des plages
// et la terre rouge des voyages (away.js) prennent le sable peint.

import * as THREE from 'three';

import { ARENA_TEX, textureCopy } from '../textureAssets.js';
import { canvasTex, rng } from './textures.js';

// Côté d'une dalle de la photo et du sable peint (m), couleur du sable, relief.
const PHOTO_TILE = 3.2;
const PAINTED_TILE = 3.2;
const BEIGE = 0xd3bd97;
const PALE = 0xf4ece0;
const RELIEF = 0.9;

/** Le sable du rond : beige clair, des grains plus clairs et plus foncés, de petits cailloux, des traces de râteau. */
export function sandTexture(seed = 4) {
  return canvasTex(256, 256, (c) => {
    const r = rng(seed);
    c.fillStyle = '#d9c39a';
    c.fillRect(0, 0, 256, 256);
    // (taches douces : le sable n'est jamais d'une seule couleur)
    for (let i = 0; i < 30; i++) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      const light = r() < 0.5;
      g.addColorStop(0, light ? 'rgba(240,226,196,0.18)' : 'rgba(176,148,104,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save();
      c.translate(r() * 256, r() * 256);
      c.scale(14 + r() * 30, 10 + r() * 24);
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    // traces de râteau, très légères
    c.strokeStyle = 'rgba(150,122,84,0.12)';
    c.lineWidth = 1.2;
    for (let y = 6; y < 256; y += 9) {
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) c.lineTo(x, y + Math.sin(x * 0.03 + y) * 1.5);
      c.stroke();
    }
    for (let i = 0; i < 9000; i++) {
      const k = r();
      c.fillStyle = k < 0.5 ? `rgba(${120 + r() * 40},${96 + r() * 30},${62 + r() * 20},${0.25 + r() * 0.35})` : `rgba(${238 + r() * 17},${222 + r() * 25},${190 + r() * 30},${0.3 + r() * 0.4})`;
      c.fillRect(r() * 256, r() * 256, 1, 1);
    }
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(${140 + r() * 60},${130 + r() * 50},${110 + r() * 40},0.8)`;
      c.beginPath();
      c.ellipse(r() * 256, r() * 256, 0.8 + r() * 1.4, 0.6 + r() * 1, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
  }, { key: `pen-sand|${seed}` });
}

/** La matière du sable d'un disque de side m de côté (ses uv : de 0 à 1). keep : ce que la scène libère en se fermant. */
export function penSand(keep, side) {
  const photo = textureCopy(ARENA_TEX.color);
  const relief = photo ? textureCopy(ARENA_TEX.normal) : null;
  if (!relief) {
    const map = keep(sandTexture());
    map.repeat.setScalar(side / PAINTED_TILE);
    return keep(new THREE.MeshStandardMaterial({ map, roughness: 1, color: PALE }));
  }
  for (const tex of [keep(photo), keep(relief)]) tex.repeat.setScalar(side / PHOTO_TILE);
  return keep(new THREE.MeshStandardMaterial({
    map: photo,
    normalMap: relief,
    normalScale: new THREE.Vector2(RELIEF, RELIEF),
    roughness: 1,
    color: new THREE.Color(BEIGE).multiplyScalar(1 / ARENA_TEX.mean),
  }));
}
