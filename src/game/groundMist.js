// La brume couchée : une nappe au ras du sol, le matin après le lever du soleil, un soupçon le soir, épaisse par brouillard.
// Elle remplit les creux, laisse dépasser le haut des arbres et des toits, et détache les plans les uns des autres ; du côté
// du soleil, elle se dore. À midi par beau temps, il n'y en a pas.
//
// Une seule formule (MIST_GLSL) : l'épaisseur diminue avec la hauteur, et l'on sait dire exactement ce qu'un regard en
// traverse. Au téléphone, elle se calcule aux sommets de tout ce que le soleil éclaire ; chaque point de l'écran ne paie
// qu'une multiplication et une addition. À l'ordinateur, elle se pose une fois sur l'image finie (imageFinish.js). Les
// réglages sont partagés (uMist) : rien ne se recompile, et à 0 (dedans, dans les soins, sur un appareil qui peine) le
// calcul est sauté.

import * as THREE from 'three';

import { sunAir } from './airLight.js';
import { gfx } from './gfx.js';

/** Épaisseur au ras du sol (part cachée par mètre) : le matin, le soir (part de celle du matin), par temps de brouillard. */
const THICK = { morning: 0.075, evening: 0.4, fog: 0.05 };
/** Ce qu'elle perd par mètre de haut : couchée le matin, haute comme les arbres par brouillard. */
const FALL = { fair: 0.52, fog: 0.3 };
/** À hauteur d'œil, au plus : en bas d'une descente de cinq mètres, elle serait bien plus épaisse. */
const MOST = { fair: 0.035, fog: 0.06 };
/** Elle commence à START m de l'œil : la joueuse et ses bêtes restent nettes. */
const START = 6;
/** Des bancs plus épais que d'autres (part), qui dérivent (m par seconde) ; la part d'or face au soleil. */
const BANKS = 0.45;
const DRIFT = { x: 0.06, z: 0.045 };
const GOLD = { share: 0.7, warm: 1.6 };
/** Dans les rayons de soleil (ordinateur), l'air lui-même : part cachée par mètre, à toute hauteur. */
const DUST = 0.004;
/** De près, plus pâle que l'horizon, d'autant (part) ; au loin, elle en prend la couleur exacte : aucune couture avec le ciel. */
const PALE = 0.2;
/** Vue d'en haut (vue d'ensemble de la ferme) : part gardée, et hauteurs (m) entre lesquelles elle s'allège. */
const FROM_ABOVE = { kept: 0.4, from: 8, to: 16 };
/** Le niveau de la nappe suit le sol sous la joueuse (s) ; un saut plus haut que JUMP m : un autre lieu, tout de suite. */
const LEVEL_S = 2.5;
const JUMP = 8;
/** La nappe tout à fait là (épaisseur) : les rideaux de brume du palier bas (ambientLife.js) ont fini de s'effacer. */
const COVERS = 0.01;

/**
 * uMist, sept vec4 : [0] niveau du sol (m), épaisseur au sol, chute ; [1] dérive x et z, bancs, part d'or ; [2] direction du
 * soleil, clarté de l'horizon ; [3] poussière de l'air et force des rayons (ordinateur), part de soleil dans l'air au loin ;
 * [4] sa couleur, et où la nappe commence (m) ; [5] couleur de l'horizon, et épaisseur à hauteur d'œil (0 : pas de brume) ;
 * [6] or de la nappe, vers le soleil.
 */
export const MIST = new Float32Array(28);
const AT = { level: 0, thick: 1, fall: 2, driftX: 4, driftZ: 5, banks: 6, gold: 7, sun: 8, light: 11, dust: 12, beams: 13, airShare: 14, air: 16, start: 19, color: 20, eye: 23, gilt: 24 };

/** GLSL : to, de l'œil au point, dans le monde (m). Rend ce que la brume ajoute (rgb) et la part du point qu'elle laisse (a). */
export const MIST_GLSL = `uniform vec4 uMist[ 7 ];
vec4 mistOver( const in vec3 eye, const in vec3 to ) {
  float away = length( to );
  float drop = - uMist[ 0 ].z * to.y;
  drop += step( abs( drop ), 0.01 ) * 0.02;
  vec2 at = eye.xz + to.xz;
  vec2 wave = fract( at * vec2( 0.011, 0.0125 ) + at.yx * 0.004 + uMist[ 1 ].xy * 0.16 );
  wave *= 4.0 * ( 1.0 - wave );
  float thick = uMist[ 5 ].w * ( 1.0 + uMist[ 1 ].z * ( 2.0 * wave.x * wave.y - 0.9 ) );
  float left = exp( - thick * ( exp( min( drop, 8.0 ) ) - 1.0 ) / drop * max( away - uMist[ 4 ].w, 0.0 ) );
  float sunward = max( dot( to, uMist[ 2 ].xyz ) / max( away, 0.01 ), 0.0 );
  float gilt = sunward * sunward;
  gilt *= gilt;
  vec3 afar = mix( uMist[ 5 ].rgb, uMist[ 4 ].rgb, gilt * sunward * uMist[ 3 ].z );
  vec3 nearby = mix( mix( uMist[ 5 ].rgb, uMist[ 2 ].www, ${PALE} ), uMist[ 6 ].rgb, gilt * uMist[ 1 ].w );
  return vec4( mix( afar, nearby, left ) * ( 1.0 - left ), left );
}`;

// Les matières que le soleil éclaire, avec une brume de distance ; et les taches d'ombre posées au sol (fadeInMist), qui s'y
// effacent au lieu d'y prendre une couleur. MIST_PER_PIXEL (defines d'une matière) : le calcul se fait à chaque point, pour
// les sols aux très grands triangles, que les sommets seuls blanchiraient sous les pieds.
const LIT = 'defined( USE_FOG ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON ) )';
const AT_VERTICES = `( defined( MIST_FADES ) || ( ${LIT} ) ) && ! defined( MIST_PER_PIXEL )`;
const CHUNKS = {
  fog_pars_vertex: `
#if ${AT_VERTICES}
varying vec4 vMist;
${MIST_GLSL}
#endif
`,
  fog_vertex: `
#if ${AT_VERTICES}
  vMist = vec4( 0.0, 0.0, 0.0, 1.0 );
  if ( uMist[ 5 ].w > 0.0 ) vMist = mistOver( cameraPosition, mvPosition.xyz * mat3( viewMatrix ) );
#endif
`,
  fog_pars_fragment: `
#if ${AT_VERTICES}
varying vec4 vMist;
#elif ${LIT}
${MIST_GLSL}
#endif
`,
  // (écrit à la fin de fog_fragment : airLight.js)
  mist_fragment: `
#ifdef MIST_FADES
  gl_FragColor.a *= vMist.a;
#elif ${AT_VERTICES}
  gl_FragColor.rgb = gl_FragColor.rgb * vMist.a + vMist.rgb;
#elif ${LIT}
  if ( uMist[ 5 ].w > 0.0 ) {
    vec4 mist = mistOver( cameraPosition, - vViewPosition * mat3( viewMatrix ) );
    gl_FragColor.rgb = gl_FragColor.rgb * mist.a + mist.rgb;
  }
#endif
`,
};
const SHADERS = ['basic', 'shadow', 'lambert', 'phong', 'standard', 'physical', 'toon'];

let isLaid = false;
let isInMaterials = false;
let weatherNow = null;
let clock = null;

/**
 * Installe la nappe, avant la première matière compilée. isInImage : elle se pose sur l'image finie (ordinateur), les matières
 * restent intactes. Jamais appelée pour un téléphone déjà trouvé trop lent : il garde les rideaux de brume d'avant.
 */
export function layMist({ isInImage = false } = {}) {
  if (isLaid) return;
  isLaid = true;
  isInMaterials = !isInImage;
  if (isInImage) return;
  for (const [name, code] of Object.entries(CHUNKS)) THREE.ShaderChunk[name] = (THREE.ShaderChunk[name] ?? '') + code;
  for (const name of SHADERS) THREE.ShaderLib[name].uniforms.uMist = { value: MIST };
}

/** Une tache d'ombre posée au sol (material, avant sa première image) : elle s'efface dans la brume avec ce qui la fait. */
export function fadeInMist(material) {
  if (isInMaterials) material.defines = { ...material.defines, MIST_FADES: '' };
}

/** Part (0 à 1) des effets fins que la nappe peut prendre : 0 si elle n'est pas installée. */
export const mistReady = () => (isLaid ? gfx.fine.value : 0);

/** Part (0 à 1) des rideaux de brume du palier bas que la nappe remplace en ce moment. */
export const mistCover = () => Math.min(1, MIST[AT.thick] / COVERS);

/** Épaisseur au ras du sol ; morning (matin), golden (soleil bas) et clear (ciel dégagé) : de 0 à 1. */
export function mistThickness({ morning, golden, clear, weather }) {
  return THICK.morning * Math.max(morning, THICK.evening * golden) * clear + (weather === 'fog' ? THICK.fog : 0);
}

/** Le temps qu'il fait, pour la nappe : fair (couchée) ou fog (partout). */
const kindOf = (weather) => (weather === 'fog' ? 'fog' : 'fair');

/** Épaisseur à hauteur d'œil : up, la hauteur (m) de l'œil au-dessus de la nappe. */
export function mistAtEye(thick, up, weather) {
  const kind = kindOf(weather);
  const lift = THREE.MathUtils.smoothstep(up, FROM_ABOVE.from, FROM_ABOVE.to);
  return Math.min(MOST[kind], thick * Math.exp(-FALL[kind] * up)) * THREE.MathUtils.lerp(1, FROM_ABOVE.kept, lift);
}

/** Le niveau de la nappe rejoint celui du sol (ground, m) en douceur : une descente s'y enfonce, sans marche. */
function followGround(ground) {
  if (!Number.isFinite(ground)) return; // (un sol inconnu, même une seule image, resterait dans le niveau)
  const now = gfx.time.value;
  const dt = Math.max(0, now - (clock ?? now));
  const gap = ground - MIST[AT.level];
  MIST[AT.level] += clock === null || Math.abs(gap) > JUMP ? gap : gap * (1 - Math.exp(-dt / LEVEL_S));
  clock = now;
}

/** À chaque image (World.updateSky) : l'épaisseur du moment. ground : hauteur (m) du sol sous la joueuse ; day : 0 la nuit. */
export function aimMist({ morning, golden, clear, weather, ground, day = 1 }) {
  weatherNow = weather;
  followGround(ground);
  MIST[AT.thick] = mistReady() * mistThickness({ morning, golden, clear, weather });
  MIST[AT.fall] = FALL[kindOf(weather)];
  MIST[AT.driftX] = gfx.time.value * DRIFT.x;
  MIST[AT.driftZ] = gfx.time.value * DRIFT.z;
  MIST[AT.banks] = BANKS;
  MIST[AT.gold] = GOLD.share * clear;
  const low = clear * Math.max(golden, morning);
  MIST[AT.dust] = DUST * low;
  MIST[AT.beams] = low * day;
}

/** Force des rayons de soleil pour le dessin en cours (0 à 1) : le matin et le soir, là où il y a de la brume. */
export const mistBeams = () => (MIST[AT.eye] ? MIST[AT.beams] : 0);

const shown = new THREE.Color();
const ray = new THREE.Vector3();

/** Juste avant de dessiner scene vue par camera : ce qui dépend de l'œil, et la couleur, dorée du côté du soleil (sun). */
export function placeMist(camera, scene, sun) {
  if (!MIST[AT.thick]) return;
  camera.updateWorldMatrix(true, false);
  const up = camera.matrixWorld.elements[13] - MIST[AT.level];
  MIST[AT.eye] = mistAtEye(MIST[AT.thick], up, weatherNow);
  MIST[AT.start] = START;
  ray.subVectors(sun.position, sun.target.position).normalize().toArray(MIST, AT.sun);
  // (la brume se pose après la courbe de couleur, sur ce que l'écran montre ; la nuit, elle ne pâlit pas)
  scene.fog.color.getRGB(shown, THREE.SRGBColorSpace);
  const most = Math.max(shown.r, shown.g, shown.b, 1e-3);
  const air = sunAir(sun, scene.fog);
  MIST.set(air.rgb, AT.air);
  MIST[AT.airShare] = air.share;
  MIST[AT.light] = most;
  // (l'or : la teinte de l'horizon, plus chaude et plus claire ; un jaune à elle se serait vu contre le ciel rose)
  const horizon = shown.toArray();
  MIST.set(horizon, AT.color);
  MIST.set(horizon.map((v) => Math.sqrt(most) * (v / most) ** GOLD.warm), AT.gilt);
}

/** Après le dessin : plus de brume, pour les soins, l'aperçu de l'avatar, les vignettes et la route. */
export function clearMist() {
  MIST[AT.eye] = 0;
}
