// Ranger une robe peinte à plat (farBodyOven.js) dans les petites images que l'on garde, chacune à sa finesse : la clarté —
// l'œil voit les bords par elle —, le relief, la teinte, puis ce que la lumière de l'espèce lit encore. Les points restés
// vides, autour des morceaux de peau, prennent la couleur des plus proches : ni couture, ni liseré au loin.

import * as THREE from 'three';

/** Le milieu (ni teinte, ni pente) d'une valeur gardée sur un octet : une valeur juste, pour que rien ne tire vers le bleu. */
export const MIDDLE = '(128.0 / 255.0)';

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** En dessous de cette part de peau, un point est tenu pour vide ; et combien de versions réduites peuvent alors le remplir. */
const EMPTY = 0.02;
const FILLS = 9;
// (chaque peinture a deux moitiés : la peau, et celle dont les uv sont retournés)
const READ = /* glsl */ `
varying vec2 vAt;
vec4 painted(sampler2D t, float lod) {
  return textureLod(t, vec2(vAt.x, vAt.y * 0.5), lod) + textureLod(t, vec2(vAt.x, 1.0 - vAt.y * 0.5), lod);
}
vec3 filled(sampler2D t, float lod) {
  vec4 c = painted(t, lod);
  for (int i = 0; i < ${FILLS}; i++) if (c.a < ${EMPTY}) c = painted(t, ceil(lod) + float(i) + 1.0);
  return c.rgb / max(c.a, 1e-3);
}`;

const material = (uniforms, main) => new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(uniforms.map((name) => [name, { value: name === 'uLod' ? new THREE.Vector2() : null }])),
  vertexShader: VERTEX,
  fragmentShader: `${uniforms.map((name) => `uniform ${name === 'uLod' ? 'vec2' : 'highp sampler2D'} ${name};`).join('\n')}\n${READ}\nvoid main() {\n${main}\n}`,
  depthTest: false, depthWrite: false, toneMapped: false, fog: false,
});

/** Un rangement par image. uLod : la finesse où lire chaque peinture (mipmap). */
export const packMaterials = () => ({
  shade: material(['tColor', 'uLod'], `vec3 c = filled(tColor, uLod.x);
  gl_FragColor = vec4(dot(c, vec3(0.25, 0.5, 0.25)));`),
  lean: material(['tRelief', 'uLod'], 'gl_FragColor = vec4(filled(tRelief, uLod.x).xy, 0.0, 1.0);'),
  tint: material(['tColor', 'uLod'], `vec3 c = filled(tColor, uLod.x);
  gl_FragColor = vec4(vec2(0.5 * (c.r - c.b), 0.5 * c.g - 0.25 * (c.r + c.b)) + ${MIDDLE}, 0.0, 1.0);`),
  kept: material(['tRelief', 'tKept', 'uLod'], `gl_FragColor = vec4(filled(tRelief, uLod.x).z, filled(tKept, uLod.y));`),
});

const mips = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
const target = (width, height, format) => new THREE.WebGLRenderTarget(width, height, { ...mips, format, depthBuffer: false });

/** Une feuille où peindre une couche (deux moitiés) : gardée le temps de cuire, commune à toutes les bêtes. */
export const paintSheet = (width, height) => target(width, height * 2, THREE.RGBAFormat);

/** Hauteur d'une image de cette largeur, pour une espèce (farBodyKinds.js). */
export const heightOf = (width, { tall = 1 }) => Math.round(width * tall);

const FORMATS = { shade: THREE.RedFormat, lean: THREE.RGFormat, tint: THREE.RGFormat, kept: THREE.RGBAFormat };
/** Octets par point. */
const DEPTHS = { shade: 1, lean: 2, tint: 2, kept: 4 };
/** (la peau vue de biais garde ses taches nettes) */
const SHADE_ANISOTROPY = 4;

/** Les images gardées pour une bête de l'espèce kind (farBodyKinds.js), par nom. */
export function farImages(kind) {
  const images = Object.fromEntries(Object.entries(kind.sizes).map(([name, width]) => [name, target(width, heightOf(width, kind), FORMATS[name])]));
  images.shade.texture.anisotropy = SHADE_ANISOTROPY;
  return images;
}

/** Octets d'un jeu d'images, mipmaps comprises. */
export const bytesOf = (kind) => Object.entries(kind.sizes).reduce((sum, [name, width]) => sum + Math.round((4 / 3) * DEPTHS[name] * width * heightOf(width, kind)), 0);
