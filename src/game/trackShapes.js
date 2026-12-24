// La forme et la lumière des traces de pas (groundTracks.js) : le creux laissé par un sabot, une semelle, une patte ou un
// pied fourchu, et ses bords, à l'ombre du côté du soleil, éclairés en face.

import * as THREE from 'three';

const CELL = 48; // (pixels par forme : de près, une trace en couvre une centaine)
const SPAN = 2.3; // (la forme va de -1 à 1, avec une marge)

const ellipse = (x, y, cx, cy, rx, ry) => 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
const soft = (v, w) => Math.max(0, Math.min(1, v / w + 0.5));

/** Semelle, du talon à la pointe : [y, demi-largeur]. La cambrure se resserre sans couper le pas en deux. */
const SOLE = [[-0.6, 0.29], [-0.18, 0.25], [0.34, 0.37], [0.9, 0.33]];
const TOE = { from: 0.42, long: 0.5 };
const HEEL = { from: -0.6, long: 0.32 };
const TREAD = { every: 27, deep: 0.2 };

/** Demi-largeur de la semelle en y. */
function soleHalf(y) {
  if (y <= SOLE[0][0]) return SOLE[0][1];
  const i = SOLE.findIndex(([at]) => y < at);
  if (i < 0) return SOLE.at(-1)[1];
  const [[y0, w0], [y1, w1]] = [SOLE[i - 1], SOLE[i]];
  const k = (y - y0) / (y1 - y0);
  return w0 + (w1 - w0) * k * k * (3 - 2 * k);
}

/** Profondeur (0 à 1) d'une trace en (x, y), de -1 à 1, l'avant vers +y : sabot, semelle, patte, pied fourchu. */
export const SHAPES = [
  // Sabot : plus large que long à l'avant, échancré à l'arrière, la sole un peu moins profonde que la paroi.
  (x, y) => {
    const out = soft(ellipse(x, y, 0, 0.04, 0.68 + 0.08 * y, 0.8), 0.34);
    const sole = soft(ellipse(x, y, 0, -0.05, 0.4, 0.5), 0.7);
    const frog = soft(1 - Math.abs(x) / (0.05 + 0.3 * Math.max(0, -0.1 - y)), 0.8) * soft(-0.1 - y, 0.3);
    return out * (1 - 0.18 * sole) * (1 - 0.75 * frog);
  },
  // Chaussure : une seule semelle, crantée, un peu moins enfoncée à la cambrure.
  (x, y) => {
    const end = Math.max(0, (y - TOE.from) / TOE.long, (HEEL.from - y) / HEEL.long);
    const inner = 1 - Math.hypot(x / soleHalf(y), end);
    const arch = Math.max(0, 1 - Math.abs(y + 0.2) / 0.3);
    const tread = TREAD.deep * (0.5 + 0.5 * Math.sin(y * TREAD.every)) * soft(inner - 0.3, 0.3);
    return soft(inner, 0.3) * (1 - 0.3 * arch) * (1 - tread);
  },
  // Patte : le coussinet et quatre doigts.
  (x, y) => {
    let d = soft(ellipse(x, y, 0, -0.3, 0.44, 0.36), 0.2);
    for (const [cx, cy] of [[-0.52, 0.14], [-0.2, 0.52], [0.2, 0.52], [0.52, 0.14]]) d = Math.max(d, soft(ellipse(x, y, cx, cy, 0.19, 0.26), 0.3));
    return d;
  },
  // Pied fourchu (vache, mouton, chèvre) : deux onglons en amande, plus profonds à la pointe.
  (x, y) => {
    const toe = Math.abs(x) - 0.3 + 0.06 * y;
    return soft(ellipse(toe, y, 0, 0, 0.27, 0.78), 0.3) * (0.85 + 0.15 * y);
  },
];

/** Les formes côte à côte, un canal. */
export function shapeTexture() {
  const w = CELL * SHAPES.length;
  const data = new Uint8Array(w * CELL);
  const at = (i) => ((i + 0.5) / CELL) * SPAN - SPAN / 2;
  for (let j = 0; j < CELL; j++) for (let i = 0; i < w; i++) data[j * w + i] = 255 * SHAPES[Math.floor(i / CELL)](at(i % CELL), at(j));
  const tex = new THREE.DataTexture(data, w, CELL, THREE.RedFormat);
  Object.assign(tex, { unpackAlignment: 1, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  return tex;
}

/** Ce que le soleil creuse : plus il est bas, plus les bords se marquent ; un ciel couvert les efface, sans les aplatir. */
const RIM = { high: 0.75, low: 0.3, max: 1.5, dullest: 0.3 };

/** Lumière rasante sur les bords : direction au sol (vers le soleil) × force. clear : 0 ciel bouché → 1 plein soleil. */
export function rimLight(sun, clear, out) {
  const flat = Math.hypot(sun.x, sun.z) || 1e-6;
  const force = Math.min(RIM.max, (RIM.high * flat) / Math.max(RIM.low, sun.y)) * Math.max(RIM.dullest, clear);
  return out.set((sun.x / flat) * force, (sun.z / flat) * force);
}

const N = SHAPES.length.toFixed(1);

/**
 * Le sol est multiplié par deux fois cette couleur : 0,5 le laisse tel quel (juste au soleil, à l'ombre et la nuit), plus
 * sombre au fond du creux et sur la paroi à l'ombre, plus clair sur celle que le soleil touche.
 */
export const TRACK_FRAGMENT = /* glsl */ `
  uniform sampler2D tShape;
  uniform vec2 uRim;
  varying vec2 vUv;
  varying vec2 vDir;
  varying vec2 vAt;
  varying float vKind;
  varying float vFade;
  varying float vGround;
  #include <fog_pars_fragment>
  float depthAt(vec2 uv) {
    vec2 c = clamp(uv, 0.02, 0.98);
    return texture2D(tShape, vec2((c.x + vKind) / ${N}, c.y)).r;
  }
  void main() {
    // (bord un peu irrégulier, comme un creux qui s'éboule : jamais deux traces pareilles)
    vec2 uv = vUv + sin(vAt.yx * vec2(63.0, 52.0)) * 0.011 + sin(vAt.xy * vec2(167.0, 149.0) + 1.7) * 0.005;
    float e = clamp(max(fwidth(vUv.x), fwidth(vUv.y)), 0.035, 0.12);
    float d = depthAt(uv);
    vec2 g = vec2(depthAt(uv + vec2(e, 0.0)) - depthAt(uv - vec2(e, 0.0)), depthAt(uv + vec2(0.0, e)) - depthAt(uv - vec2(0.0, e)));
    float lit = dot(vec2(g.y * vDir.x + g.x * vDir.y, g.y * vDir.y - g.x * vDir.x), uRim);
    bool isSnow = vGround < 0.5;
    vec3 deep = isSnow ? vec3(0.84, 0.87, 0.92) : vGround < 1.5 ? vec3(0.76, 0.71, 0.66) : vec3(0.76, 0.73, 0.70);
    vec3 dark = isSnow ? vec3(0.70, 0.77, 0.87) : vec3(0.60, 0.55, 0.51);
    vec3 k = mix(vec3(1.0), deep, d) * (1.0 - 0.14 * min(1.0, length(g)));
    k *= mix(vec3(1.0), dark, clamp(-lit, 0.0, 1.0));
    k += clamp(lit, 0.0, 1.0) * (isSnow ? 0.3 : 0.34);
    float fade = vFade;
    #ifdef USE_FOG
      fade *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    k = (k - 1.0) * fade;
    if (max(abs(k.r), abs(k.b)) < 0.008) discard;
    gl_FragColor = vec4(0.5 + 0.5 * k, 1.0);
  }`;
