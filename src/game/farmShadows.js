// Ombres du soleil sur la ferme en qualité basse (téléphone) : les bâtiments, les arbres et les clôtures en portent, sur
// une carte d'ombre refaite seulement quand il le faut (le joueur s'est éloigné, le soleil a tourné, le décor a changé).
// Entre-temps elles ne coûtent qu'une lecture de texture : presque aucun appel de dessin en plus. Les animaux et les
// personnages, qui bougent sans cesse, gardent leur tache douce au sol (petReal.js, avatarShadow.js).
// Lissage (l'ombre sans filtre de three.js est en escalier), et un fondu au bord de la carte.

import * as THREE from 'three';

import { GROUND_SHADE_HEAD, GroundShade, readGroundShade } from './groundShade.js';

const REFRESH = { move: 7, turn: Math.cos(THREE.MathUtils.degToRad(1.5)), minMs: 700, maxMs: 20000 };
const MAP_SIZE = 2048; // (fine : elle n'est dessinée qu'une fois de temps en temps)
const BIAS = { bias: -0.0005, normalBias: 0.06 };
const EDGE_FADE = 0.06; // (part de la carte)

// La carte se lit directement dans sa profondeur, comparée par la carte graphique : chaque lecture en mélange déjà quatre.
// Quatre lectures décalées d'un demi-point donnent le même lissage que neuf (poids 1-f, 1, f).
// Au ras du sol, l'ombre est déjà cuite, bien plus douce (groundShade.js) : une seule lecture.
const HARD = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );';
const TAPS = `vec2 hsHalf = 0.5 / shadowMapSize;
        #define HS_TAP( i, j ) texture( shadowMap, vec3( shadowCoord.xy + hsHalf * vec2( i, j ), shadowCoord.z ) )
        shadow = ( HS_TAP( -1.0, -1.0 ) + HS_TAP( 1.0, -1.0 ) + HS_TAP( -1.0, 1.0 ) + HS_TAP( 1.0, 1.0 ) ) * 0.25;`;
const SMOOTH = `${readGroundShade(TAPS)}
      vec2 hsEdge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
      shadow = mix( 1.0, shadow, smoothstep( 0.0, ${EDGE_FADE.toFixed(2)}, min( hsEdge.x, hsEdge.y ) ) );`;
const SAMPLER = `#ifdef SHADOWMAP_TYPE_BASIC
  #define SHADOW_SAMPLER sampler2DShadow
  #ifdef USE_SHADOWMAP
    ${GROUND_SHADE_HEAD}
  #endif
#else
  #define SHADOW_SAMPLER sampler2D
#endif
`;

// À l'ombre, le sol n'est plus éclairé que par le ciel, dont le mur cache une part : moins de rouge, et un reflet bleu sur les
// brins. Sans cela, l'ombre sur le pré était le même vert, en plus sombre. (tint : l'ambiance ; sheen : part du soleil)
const SKY_SHADE = { tint: 'vec3( 0.76, 0.8, 0.9 )', sheen: 'vec3( 0.0005, 0.0011, 0.0032 )' };
// Au pied des choses (groundShade.js), le ciel est caché ; le soleil passe encore en partie.
const SUN_AT_FOOT = 0.75;
const SUN_CALL = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \].*?\)) : 1\.0;/;
const SUN_SHADE = `float skyShade = directLight.visible && receiveShadow ? 1.0 - $1 : 0.0;
		directLight.color *= 1.0 - skyShade;
		#if defined( SHADOWMAP_TYPE_BASIC ) && defined( STANDARD ) && ! defined( OFF_GROUND )
			directLight.color *= mix( 1.0, gsContact, ${SUN_AT_FOOT.toFixed(2)} );
			skyShade *= smoothstep( 0.3, 0.8, dot( geometryNormal, viewMatrix[ 1 ].xyz ) );
			shadeTint = mix( vec3( 1.0 ), ${SKY_SHADE.tint}, skyShade ) * gsContact;
			reflectedLight.directSpecular += skyShade * dot( directionalLight.color, vec3( 0.33 ) ) * ${SKY_SHADE.sheen};
		#endif`;

/** L'éclairage de three.js (GLSL), le sol bleui à l'ombre et assombri au pied des choses. */
const skyShaded = (lights) => `vec3 shadeTint = vec3( 1.0 );
${lights.replace(SUN_CALL, SUN_SHADE)}
#ifdef STANDARD
	material.diffuseColor *= shadeTint;
#endif
`;

/** L'ombre « sans filtre » de three.js, lissée et bleuie (seule la ferme en qualité basse s'en sert). */
function smoothBasicShadows() {
  const chunk = THREE.ShaderChunk;
  if (!chunk.shadowmap_pars_fragment.includes(HARD)) return;
  chunk.shadowmap_pars_fragment = SAMPLER + chunk.shadowmap_pars_fragment.replace(HARD, SMOOTH)
    .replace('uniform sampler2D directionalShadowMap', 'uniform SHADOW_SAMPLER directionalShadowMap')
    .replace('float getShadow( sampler2D shadowMap', 'float getShadow( SHADOW_SAMPLER shadowMap');
  chunk.lights_fragment_begin = skyShaded(chunk.lights_fragment_begin);
}

/**
 * Où lire la carte d'ombre, dit par un nombre et non par une liste d'un seul nombre, comme le fait three.js : Chrome sur
 * Android ne retient pas la liste pour une carte d'ombre (gles2_cmd_decoder.cc, DoUniform1iv), croit que la matière lit une
 * autre image et refuse de la dessiner. Vu le 24.12 sur un Galaxy A15 et un A16 : ni personnage ni animaux dans la ferme.
 */
export function tellUnitsOneByOne(gl) {
  const tellList = gl?.uniform1iv;
  if (!tellList) return;
  gl.uniform1iv = (where, units, ...part) => (units.length === 1 && !part.length
    ? gl.uniform1i(where, units[0]) : tellList.call(gl, where, units, ...part));
}

/** La carte d'ombre, lue par sa profondeur (16 bits) ; three.js veut aussi une couleur pour y dessiner : un seul canal. */
class DepthMap extends THREE.WebGLRenderTarget {
  constructor(size) {
    const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    depthTexture.compareFunction = THREE.LessEqualCompare;
    depthTexture.minFilter = THREE.LinearFilter;
    depthTexture.magFilter = THREE.LinearFilter;
    super(size, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture });
    this.textures[0].name = 'ombres-ferme';
    this.isDrawing = false;
  }

  /** Pendant qu'on la dessine : sa couleur ; le reste du temps, ce que lisent les matières : sa profondeur. */
  get texture() {
    return this.isDrawing ? this.textures[0] : this.depthTexture;
  }

  set texture(value) {
    this.textures[0] = value;
  }
}

export class StillShadows {
  /** renderer : celui de la ferme ; world : World. Portent une ombre : son décor, et ce qu'on y monte (standsStill). */
  constructor(renderer, world) {
    this.renderer = renderer;
    this.world = world;
    this.center = new THREE.Vector3(Infinity, 0, 0);
    this.light = new THREE.Vector3();
    this.built = null;
    this.at = -Infinity;
    smoothBasicShadows();
    tellUnitsOneByOne(renderer.getContext?.());
    const map = renderer.shadowMap;
    map.enabled = true;
    map.type = THREE.BasicShadowMap;
    map.autoUpdate = false;
    world.sun.castShadow = true;
    Object.assign(world.sun.shadow, BIAS);
    world.sun.shadow.mapSize.set(MAP_SIZE, MAP_SIZE);
    // (three.js ne le fait qu'en créant lui-même la carte : à midi, elle ne couvrait que 5 m autour du joueur)
    world.sun.shadow.camera.updateProjectionMatrix();
    // (24 Mo avec la carte de three.js, 12 ici)
    const target = new DepthMap(MAP_SIZE);
    // (créée tout de suite : une matière qui la lirait avant son premier dessin serait refusée)
    target.isDrawing = true;
    renderer.initRenderTarget?.(target);
    target.isDrawing = false;
    world.sun.shadow.map = target;
    this.ground = new GroundShade(renderer, { coarse: target.textures[0], depth: target.depthTexture });
    // (le rendu des ombres cache un instant tout ce qui bouge : sa silhouette resterait figée au sol)
    const draw = map.render;
    map.render = (lights, scene, camera) => {
      if (!map.needsUpdate) return;
      const hidden = scene.children.filter((o) => o.visible && !o.isLight && o !== world.group && !o.userData.standsStill);
      for (const o of hidden) o.visible = false;
      target.isDrawing = true;
      try {
        draw.call(map, lights, scene, camera);
      } finally {
        target.isDrawing = false;
        for (const o of hidden) o.visible = true;
      }
      // (three.js baisse needsUpdate une fois la carte dessinée ; sur la route, le soleil n'a pas d'ombre : rien à cuire)
      if (!map.needsUpdate) this.ground.cook(world.ground?.mesh, world.sun, { group: world.group, key: this.built });
    };
  }

  /** Ce qui, dans le décor, change les ombres : le lieu, les constructions, le bâtiment vu en coupe. */
  get decor() {
    const { group, colliders, cutaway } = this.world;
    return `${group?.id}|${colliders.length}|${cutaway ?? ''}`;
  }

  /** Faut-il refaire la carte ? focus : le joueur ; lightDir : vers le soleil (ou la lune). */
  isStale(focus, lightDir, now) {
    const since = now - this.at;
    if (since < REFRESH.minMs) return false;
    return since > REFRESH.maxMs || this.decor !== this.built
      || this.center.distanceTo(focus) > REFRESH.move || this.light.dot(lightDir) < REFRESH.turn;
  }

  /** Avant chaque image : refait la carte autour du joueur si elle a vieilli. */
  update(focus, now = performance.now()) {
    const { sunDir, moonDir } = this.world;
    const lightDir = sunDir.y > 0 ? sunDir : moonDir;
    if (!this.isStale(focus, lightDir, now)) return;
    this.center.copy(focus);
    this.light.copy(lightDir);
    this.built = this.decor;
    this.at = now;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * Appareil trop lent : plus d'ombres portées, et leur carte n'est plus refaite. Les matières la lisent encore : leur ôter
   * les ombres les recompilait toutes d'un coup (8 s d'image figée sur un Galaxy A15).
   */
  stop() {
    this.renderer.shadowMap.needsUpdate = false;
    this.world.sun.shadow.intensity = 0;
    this.world.isShadeless = true; // (World.updateSky la remettrait selon les nuages)
  }
}
