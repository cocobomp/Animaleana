// L'air entre l'œil et les lointains (perspective aérienne). Par beau temps, tout pâlit et bleuit avec la distance : les
// ombres d'abord, qui se remplissent de bleu, puis tout rejoint la couleur de l'horizon ; du côté du soleil, l'air luit.
// Rien dans la cour, un soupçon au bout du pré, la moitié sur les collines. Par mauvais temps, la brume d'avant : de near à
// far, tout disparaît.
// Une seule formule pour toutes les matières (le morceau « fog_fragment » de three.js, remplacé avant la première
// compilation) : ni uniforme ni passe en plus. three.js mêle la brume aux couleurs finales, après la courbe de tons :
// World.updateSky y met la couleur que l'horizon a à l'écran (gfx.js : farmTone), sans couture avec le ciel.

import * as THREE from 'three';

/** Brume de beau temps (m) : où elle commence, et far, qui règle sa force ; au-delà de CLEAR_FROM, far est du beau temps. */
export const CLEAR_AIR = { near: 26, far: 1100 };
const CLEAR_FROM = 850;
// Ce que l'air prend au rouge, au vert et au bleu (le bleu se perd et s'ajoute le plus vite).
const THICKNESS = [2.7, 3.15, 4.1];
// L'air qui luit du côté du soleil : part au plus, et ouverture de cette lueur.
const SUN_GLOW = { share: 0.5, tight: 5 };

const SUN_LIGHT = 0.22; // (part de la lumière du soleil que l'air renvoie)

const f = (v) => v.toFixed(2);

// (la lumière du soleil et la direction du regard : seulement dans les matières éclairées ; pas dans une robe de bête, dont
// le calcul est déjà lourd : à 26 m, il n'en reste rien à voir)
const SUNWARD = `
    #if defined( STANDARD ) && ! defined( OFF_GROUND ) && NUM_DIR_LIGHTS > 0
      float sunward = pow( max( dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ), ${f(SUN_GLOW.tight)} );
      vec3 sunLight = directionalLights[ 0 ].color * ${f(SUN_LIGHT)};
      airColor = mix( airColor, sqrt( min( sunLight, vec3( 1.0 ) ) ), sunward * ${f(SUN_GLOW.share)} * min( sunLight.r, 1.0 ) );
    #endif`;

/** Le morceau de shader ; share : expression GLSL, la part de brume gardée sur cette matière par beau temps. */
export const airFragment = (share = '1.0') => `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ) );
  #else
  if ( vFogDepth > fogNear ) {
    vec3 airColor = fogColor;
    vec3 air;
    if ( fogFar > ${f(CLEAR_FROM)} ) {
      air = 1.0 - exp( vec3( ${THICKNESS.map(f).join(', ')} ) * ( fogNear - vFogDepth ) * ( ${share} ) / fogFar );${SUNWARD}
    } else {
      air = vec3( smoothstep( fogNear, fogFar, vFogDepth ) * mix( 1.0, ${share}, smoothstep( 320.0, 540.0, fogFar ) ) );
    }
    gl_FragColor.rgb = mix( gl_FragColor.rgb, airColor, air );
  }
  #endif
#endif
#include <mist_fragment>`;

/** L'air au bout du regard, du côté du soleil (sun : sa lumière), comme dans le shader : { rgb à l'écran, part }. Rien par temps bouché. */
export function sunAir(sun, fog) {
  const rgb = sun.color.toArray().map((v) => Math.sqrt(Math.min(1, v * sun.intensity * SUN_LIGHT)));
  return { rgb, share: fog.far > CLEAR_FROM ? SUN_GLOW.share * rgb[0] ** 2 : 0 };
}

// (la brume couchée au ras du sol, par-dessus : vide tant que groundMist.js ne l'installe pas)
THREE.ShaderChunk.mist_fragment ??= '';
THREE.ShaderChunk.fog_fragment = airFragment();
