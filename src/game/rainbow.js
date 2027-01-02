// 🌈 L'arc-en-ciel (src/sim/skyWonders.js dit quand, et sa force) : une grande bande posée autour du point à l'opposé
// du soleil, centrée sur la caméra (il est « à l'infini » : il avance avec toi). Dessin : l'arc principal à 42°, du
// violet dedans au rouge dehors, un ciel un peu plus clair sous l'arc, et le second arc, pâle et inversé, vers 51°.
// Transparent, sans écrire la profondeur : les nuages restent visibles au travers ; les collines et les bâtiments le cachent.

import * as THREE from 'three';

const RADIUS = 1500; // (m : derrière les collines du lointain, comme les étoiles)
const INNER = 30; // (degrés : le bord de la bande, du côté du soleil…)
const OUTER = 56; // (… et de l'autre côté, après le second arc)
const SEGMENTS = 160;
const ROWS = 4;
/** Sur la photo du souvenir : l'arc plus franc (assez pour que le principal soit presque opaque, le second reste pâle). */
export const PHOTO_BOOST = 1.7;
/** Dessiné après les nuages (cloudSprites.js CLOUDS_ORDER), avant le reste des choses transparentes. */
export const RAINBOW_ORDER = -10;

/** Un anneau sur la sphère, autour de l'axe +Z (qui sera le point à l'opposé du soleil). */
function bandGeometry() {
  const pos = [];
  const index = [];
  for (let r = 0; r <= ROWS; r++) {
    const a = THREE.MathUtils.degToRad(INNER + ((OUTER - INNER) * r) / ROWS);
    for (let s = 0; s <= SEGMENTS; s++) {
      const p = (s / SEGMENTS) * Math.PI * 2;
      pos.push(Math.sin(a) * Math.cos(p) * RADIUS, Math.sin(a) * Math.sin(p) * RADIUS, Math.cos(a) * RADIUS);
    }
  }
  const W = SEGMENTS + 1;
  for (let r = 0; r < ROWS; r++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const i = r * W + s;
      index.push(i, i + 1, i + W, i + 1, i + W + 1, i + W);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  return geo;
}

const vertexShader = `
varying vec3 vLocal;
varying float vUp;
void main() {
  vLocal = position;
  vUp = normalize((modelMatrix * vec4(position, 0.0)).xyz).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// x : 0 violet … 1 rouge (la teinte, du violet au rouge en passant par le bleu, le vert, le jaune, l'orange). Posé
// « par-dessus » le ciel (alpha prémultiplié) plutôt qu'ajouté : ses couleurs restent franches sur la brume claire de
// l'horizon, et le second arc reste pâle sur le bleu profond du haut du ciel.
const fragmentShader = `
uniform float uStrength;
varying vec3 vLocal;
varying float vUp;
vec3 spectral(float x) {
  float h = (1.0 - x) * 0.76;
  vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return c * (0.55 + 0.45 * smoothstep(0.0, 0.35, x)); // (le violet, plus sombre)
}
float band(float x) { return smoothstep(-0.15, 0.12, x) * smoothstep(1.15, 0.88, x); }
void main() {
  float deg = degrees(acos(clamp(normalize(vLocal).z, -1.0, 1.0)));
  // l'arc principal : 40,6° (violet) à 42,4° (rouge)
  float x1 = (deg - 40.5) / 2.0;
  float a1 = band(x1) * 0.55;
  // le second arc : inversé (rouge dedans), plus large, bien plus pâle
  float x2 = (53.8 - deg) / 3.3;
  float a2 = band(x2) * 0.08;
  // sous l'arc, le ciel est un peu plus clair
  float a3 = 0.06 * smoothstep(30.0, 39.0, deg) * smoothstep(40.9, 40.3, deg);
  // posé sur l'horizon : il s'efface juste au-dessus, et jamais sous le sol
  float k = uStrength * smoothstep(0.0, 0.06, vUp);
  vec3 col = spectral(clamp(x1, 0.0, 1.0)) * a1 + spectral(clamp(x2, 0.0, 1.0)) * a2 + vec3(a3);
  gl_FragColor = vec4(col * k, (a1 + a2 + a3) * k);
}`;

/** L'arc-en-ciel de la scène : mesh, et show(force, œil, direction du soleil) à chaque image. */
export function createRainbow() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uStrength: { value: 0 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: THREE.DoubleSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(bandGeometry(), material);
  mesh.name = 'rainbow';
  mesh.renderOrder = RAINBOW_ORDER;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.matrixAutoUpdate = true;
  const anti = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  let shown = 0;
  return {
    mesh,
    /** strength : 0 à 1 (src/sim/skyWonders.js rainbowStrength) ; eye : la caméra ; sunDir : vers le soleil. */
    show(strength, eye, sunDir) {
      shown = strength;
      mesh.visible = strength > 0.001;
      if (!mesh.visible) return;
      material.uniforms.uStrength.value = strength;
      anti.copy(sunDir).negate().normalize();
      mesh.quaternion.setFromUnitVectors(Z, anti);
      mesh.position.copy(eye);
    },
    /**
     * 📸 Pour la photo du souvenir (192 × 120, en JPEG) : l'arc, fin, s'y perdait presque ; le temps de la prise, plus
     * franc (PHOTO_BOOST), puis remis comme avant (on = false).
     */
    forPhoto(on) {
      if (mesh.visible) material.uniforms.uStrength.value = on ? Math.min(1, shown) * PHOTO_BOOST : shown;
    },
  };
}

const PHOTO = { fov: 56, back: 6.5, aside: 1.6, eye: 1.6, pitchMin: 8, pitchMax: 18, near: 2.5 };

/**
 * 📸 La photo du souvenir 'firstRainbow' (src/game/Game.js memoryPhoto) : dos au soleil, un peu derrière et à côté du
 * cheval (monté ou mené), on regarde vers l'arc, assez haut pour qu'il soit dans l'image, le cheval en bas. subject :
 * le cheval (position, scale) ; sunDir : vers le soleil ; band : la part de la hauteur de l'écran gardée (16:10) ;
 * others : où sont les autres animaux (un autre cheval ne doit pas se mettre devant le sien). Renvoie de quoi remettre
 * la caméra (src/game/Player.js restorePhotoCamera).
 */
export function placeRainbowPhotoCamera(cam, subject, world, { sunDir, band = 1, others = [] } = {}) {
  const saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov };
  const sc = subject.scale?.x ?? subject.scale ?? 1;
  const p = subject.position;
  const sunElev = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)));
  // (vers l'arc : à l'opposé du soleil, à l'horizontale)
  const a = new THREE.Vector3(-sunDir.x, 0, -sunDir.z);
  if (a.lengthSq() < 1e-6) a.set(0, 0, 1);
  a.normalize();
  const side = new THREE.Vector3(a.z, 0, -a.x);
  const inside = (q) => {
    if (!world?.insideBuilding) return false;
    for (let i = 1; i <= 8; i++) {
      const u = i / 8;
      if (world.insideBuilding(p.x + (q.x - p.x) * u, p.y + 1 + (q.y - p.y - 1) * u, p.z + (q.z - p.z) * u)) return true;
    }
    return false;
  };
  // (un autre animal à moins d'un mètre de la ligne de visée, entre la caméra et le cheval ; ou juste à côté de la
  // caméra : il prenait tout un côté de la photo)
  const blocked = (q) => others.some((o) => {
    if (Math.hypot(o.x - q.x, o.z - q.z) < PHOTO.near * sc) return true;
    const dx = p.x - q.x;
    const dz = p.z - q.z;
    const L2 = dx * dx + dz * dz;
    const u = ((o.x - q.x) * dx + (o.z - q.z) * dz) / (L2 || 1);
    if (u <= 0.05 || u >= 0.9) return false;
    return Math.hypot(q.x + dx * u - o.x, q.z + dz * u - o.z) < 1.1 * sc;
  });
  const at = (back, s) => new THREE.Vector3(p.x, p.y + PHOTO.eye, p.z).addScaledVector(a, -back * sc).addScaledVector(side, s * PHOTO.aside * sc);
  let pos = null;
  let fallback = null;
  for (const back of [PHOTO.back, PHOTO.back * 0.6]) {
    for (const s of [1, -1, 2.5, -2.5]) {
      const q = at(back, s);
      if (inside(q)) continue;
      fallback ??= q;
      if (!blocked(q)) {
        pos = q;
        break;
      }
    }
    if (pos) break;
  }
  pos ??= fallback ?? at(PHOTO.back * 0.6, 1);
  const ground = (world?.heightAt?.(pos.x, pos.z) ?? p.y) + PHOTO.eye;
  if (pos.y < ground) pos.y = ground;
  // (le haut de l'arc est à 42° moins la hauteur du soleil : on lève les yeux d'à peu près la moitié)
  const pitch = THREE.MathUtils.degToRad(THREE.MathUtils.clamp((42 - sunElev) * 0.5, PHOTO.pitchMin, PHOTO.pitchMax));
  const vb = THREE.MathUtils.degToRad(PHOTO.fov);
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(vb / 2) / Math.max(0.2, Math.min(1, band))));
  cam.updateProjectionMatrix();
  cam.position.copy(pos);
  cam.lookAt(pos.x + a.x * Math.cos(pitch), pos.y + Math.sin(pitch), pos.z + a.z * Math.cos(pitch));
  cam.updateMatrixWorld(true);
  return saved;
}
