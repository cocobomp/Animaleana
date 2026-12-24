// Le ciel de la ferme, peint par-dessus le ciel physique de three.js (Sky) : un vrai dégradé (profond en haut, pâle et
// laiteux vers l'horizon, plus clair de tout le côté du soleil), le plafond de nuages des ciels couverts, la lueur du
// crépuscule, la nuit bleue et la brume de l'horizon, raccordée à celle de la scène. World.updateSky règle les couleurs ;
// les nuages de beau temps : cloudSprites.js.
// La copie rendue par paintSky éclaire la scène (PMREM), sans disque solaire ni nuages, et garde ses propres couleurs
// (envTop, envLow, envHaze) : le ciel qu'on voit peut être plus profond sans assombrir les bêtes ni l'herbe.

import * as THREE from 'three';
import { gfx, SKY_TONES_FRAGMENT } from './gfx.js';

const OCTAVES = { high: 5, low: 4 };
/** Pente du dégradé du ciel et de sa bande de brume : par beau temps, et sous un ciel bouché (gris de haut en bas). */
export const SKY_FALL = { fair: 4, dull: 3.4 };
export const HAZE_FALL = { fair: 13.2, dull: 107 };

const HEAD = `uniform vec3 up;
uniform vec3 skyTint;
uniform vec3 skyTop;
uniform vec3 skyLow;
uniform float skyPaint;
uniform float envPaint;
uniform float duskGlow;
uniform vec3 nightSky;
uniform vec3 hazeColor;
uniform float hazeAmount;
uniform float skyFall;
uniform float hazeFall;
uniform vec3 sunAir;
uniform vec3 envTop;
uniform vec3 envLow;
uniform vec3 envHaze;
uniform float skyGrey;
uniform float cloudCover;
uniform vec3 cloudLit;
uniform vec3 cloudShade;
uniform float cloudTime;
float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloudFbm(vec2 p, int octaves) {
  float v = 0.0;
  float a = 0.5;
  for (int o = 0; o < octaves; o++) {
    v += a * cloudNoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
    a *= 0.5;
  }
  return v;
}`;

const BODY = `
float h = clamp(direction.y, 0.0, 1.0);
float hz = pow(1.0 - h, 4.0);
vec3 sunH = normalize(vec3(vSunDirection.x, 0.0, vSunDirection.z) + vec3(1e-4, 0.0, 0.0));
vec3 dirH = normalize(vec3(direction.x, 0.0, direction.z) + vec3(1e-4, 0.0, 0.0));
float toward = dot(dirH, sunH) * 0.5 + 0.5;
#ifdef SUN_DISC
// Le ciel qu'on voit, d'après de vrais ciels : bleu profond en haut, de plus en plus pâle vers l'horizon ; autour du soleil,
// tout un pan du ciel blanchit.
float atSun = max(dot(direction, vSunDirection), 0.0);
vec3 painted = mix(skyTop, skyLow, exp(-h * skyFall));
painted = mix(painted, sunAir, (pow(atSun, 5.0) * 0.34 + pow(atSun, 36.0) * 0.36) * (1.0 - skyGrey));
retColor = mix(retColor, painted, skyPaint);
// (le soleil : un disque qui éblouit dans un halo, pas une pastille)
retColor += (vec3(6.0, 5.4, 4.2) * smoothstep(0.99955, 0.9999, atSun) + vec3(1.0, 0.86, 0.62) * (pow(atSun, 900.0) * 1.1 + pow(atSun, 90.0) * 0.3)) * skyPaint * (1.0 - skyGrey);
#else
vec3 painted = mix(envLow, envTop, 1.0 - exp(-h * 3.4));
painted += envLow * vec3(1.0, 0.86, 0.62) * pow(max(dot(direction, vSunDirection), 0.0), 8.0) * 0.35;
retColor = mix(retColor, painted, skyPaint * envPaint);
#endif
vec3 dusk = mix(vec3(0.22, 0.11, 0.28), vec3(1.0, 0.46, 0.16), toward * toward) * (duskGlow * hz * (0.22 + 0.78 * toward * toward));
vec3 night = nightSky * (0.45 + 1.2 * hz);
retColor = retColor * skyTint + dusk + night;
retColor = mix(retColor, vec3(dot(retColor, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 1.0, 1.03), skyGrey);
if (cloudCover > 0.001 && direction.y > 0.0) {
  // (un plafond de nuages bombé : gros et joufflus même près de l'horizon, là où on les voit)
  vec2 cUv = direction.xz / (direction.y + 0.32) * 1.55 + vec2(cloudTime * 0.006, cloudTime * 0.0022);
  float cN = (cloudFbm(cUv, CLOUD_OCTAVES) - 0.5) * 2.4 + 0.5;
  float edge = 1.0 - cloudCover;
  float cA = smoothstep(edge - 0.06, edge + 0.14, cN);
  if (cA > 0.0) { // (entre les nuages : rien de plus à calculer)
    // (relief : la densité un peu plus loin vers le soleil dit quel côté est éclairé ; le dessous reste gris bleuté)
    float cS = (cloudFbm(cUv + sunH.xz * 0.16 + dirH.xz * 0.1, 3) - 0.5) * 2.4 + 0.5;
    float light = clamp(0.62 + (cN - cS) * 1.5 - smoothstep(edge + 0.1, edge + 0.6, cN) * 0.35, 0.0, 1.0);
    float toSun = pow(max(dot(direction, vSunDirection), 0.0), 6.0);
    vec3 cCol = mix(cloudShade, cloudLit, light) + cloudLit * toSun * (1.0 - cA * 0.6) * 0.5;
    retColor = mix(retColor, cCol, cA * smoothstep(0.0, 0.07, direction.y) * 0.95);
  }
}
// Brume : tout en bas, le ciel prend exactement la couleur du brouillard, les lointains s'y raccordent sans couture ; elle
// luit du côté du soleil, comme l'air devant les collines (airLight.js).
#ifdef SUN_DISC
vec3 air = mix(hazeColor, sunAir, pow(atSun, 5.0) * 0.5 * skyPaint * (1.0 - skyGrey));
retColor = mix(retColor, air, max(hazeAmount * pow(1.0 - h, 3.0), exp(-h * sqrt(h) * hazeFall)));
#else
retColor = mix(retColor, envHaze, max(hazeAmount * pow(1.0 - h, 3.0), pow(1.0 - clamp(direction.y * 9.0, 0.0, 1.0), 2.0)));
#endif
gl_FragColor = vec4( retColor, 1.0 );`;

const paint = (sh) => {
  sh.fragmentShader = sh.fragmentShader
    .replace('uniform vec3 up;', HEAD)
    .replace('gl_FragColor = vec4( retColor, 1.0 );', BODY)
    .replace('#include <tonemapping_fragment>', SKY_TONES_FRAGMENT);
};

/** Peint le ciel material (Sky) et renvoie sa copie qui éclaire la scène (mêmes réglages, gris à part : envGrey). */
export function paintSky(material, quality) {
  const color = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
  Object.assign(material.uniforms, {
    skyTint: color(1, 1, 1),
    skyTop: color(0.1, 0.27, 0.62),
    skyLow: color(0.6, 0.76, 0.92),
    skyPaint: { value: 0 }, // part du dégradé peint (0 : le ciel physique seul, la nuit)
    duskGlow: { value: 0 },
    nightSky: color(0, 0, 0),
    hazeColor: color(0, 0, 0),
    hazeAmount: { value: 0 },
    skyFall: { value: SKY_FALL.dull }, // à quelle vitesse le ciel s'assombrit en montant…
    hazeFall: { value: HAZE_FALL.dull }, // … et la bande pâle de l'horizon s'efface
    sunAir: color(0.86, 0.93, 0.97), // le ciel autour du soleil
    envTop: color(0.1, 0.27, 0.62), // les mêmes couleurs, dans le ciel qui éclaire
    envLow: color(0.6, 0.76, 0.92),
    envHaze: color(0, 0, 0),
    skyGrey: { value: 0 }, // ciel couvert : le ciel qu'on voit pâlit vers le gris…
    envGrey: { value: 0 }, // … et celui qui éclaire, plus encore (sinon l'herbe et les murs blancs bleuissent)
    // Part du dégradé peint dans la lumière : aucune à la ferme (peint pour l'œil, il est bien plus sombre que le ciel
    // physique, et tout ce qui est à l'ombre virait au noir) ; les soins le gardent (care/environment.js).
    envPaint: { value: 0 },
    cloudCover: { value: 0 }, // part du ciel couverte par le plafond de nuages (0 à 1)
    cloudCrowd: { value: 0 }, // part des nuages de beau temps qu'on voit (0 à 1 : cloudSprites.js)
    cloudLit: color(1, 1, 1),
    cloudShade: color(0.6, 0.62, 0.68),
    cloudTime: gfx.time,
  });
  const env = material.clone();
  env.uniforms = material.uniforms;
  for (const m of [material, env]) m.defines = { ...m.defines, CLOUD_OCTAVES: OCTAVES[quality] ?? OCTAVES.low, SKY_TONES: '' };
  material.defines.SUN_DISC = '';
  material.onBeforeCompile = paint;
  env.onBeforeCompile = (sh) => {
    paint(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('L0 += ( vSunE * 19000.0 * Fex ) * sundisk;', '')
      .replaceAll('skyGrey', 'envGrey')
      // (pas de nuages dans la lumière du ciel : leurs dessous gris assombriraient toute la scène)
      .replace('if (cloudCover > 0.001 && direction.y > 0.0)', 'if (false)');
  };
  return env;
}
