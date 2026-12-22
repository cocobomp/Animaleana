// Ombres du soleil sur la ferme en qualité basse (téléphone) : les bâtiments, les arbres et les clôtures en portent, sur
// une carte d'ombre refaite seulement quand il le faut (le joueur s'est éloigné, le soleil a tourné, le décor a changé).
// Entre-temps elles ne coûtent qu'une lecture de texture : presque aucun appel de dessin en plus. Les animaux et les
// personnages, qui bougent sans cesse, gardent leur tache douce au sol (petReal.js, avatarShadow.js).
// Lissage : neuf lectures pondérées (l'ombre sans filtre de three.js est en escalier), et un fondu au bord de la carte.

import * as THREE from 'three';

const REFRESH = { move: 7, turn: Math.cos(THREE.MathUtils.degToRad(1.5)), minMs: 700, maxMs: 20000 };
const MAP_SIZE = 2048; // (fine : elle n'est dessinée qu'une fois de temps en temps)
const BIAS = { bias: -0.0005, normalBias: 0.06 };
const EDGE_FADE = 0.06; // (part de la carte)

const HARD = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );';
const SMOOTH = `vec2 hsAt = shadowCoord.xy * shadowMapSize - 0.5;
      vec2 hsBase = floor( hsAt + 0.5 );
      vec2 hsF = hsAt - hsBase + 0.5;
      vec3 hsX = vec3( 1.0 - hsF.x, 1.0, hsF.x ) * 0.5;
      vec3 hsY = vec3( 1.0 - hsF.y, 1.0, hsF.y ) * 0.5;
      shadow = 0.0;
      for ( int hsI = 0; hsI < 3; hsI ++ ) for ( int hsJ = 0; hsJ < 3; hsJ ++ ) {
        shadow += hsX[ hsI ] * hsY[ hsJ ] * texture2DCompare( shadowMap, ( hsBase + vec2( float( hsI ), float( hsJ ) ) - 0.5 ) / shadowMapSize, shadowCoord.z );
      }
      vec2 hsEdge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
      shadow = mix( 1.0, shadow, smoothstep( 0.0, ${EDGE_FADE.toFixed(2)}, min( hsEdge.x, hsEdge.y ) ) );`;

/** L'ombre « sans filtre » de three.js, lissée (seule la ferme en qualité basse s'en sert). */
function smoothBasicShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes(HARD)) THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(HARD, SMOOTH);
}

export class StillShadows {
  /** renderer : celui de la ferme ; world : World (seul son décor, world.group, porte une ombre). */
  constructor(renderer, world) {
    this.renderer = renderer;
    this.world = world;
    this.center = new THREE.Vector3(Infinity, 0, 0);
    this.light = new THREE.Vector3();
    this.built = null;
    this.at = -Infinity;
    smoothBasicShadows();
    const map = renderer.shadowMap;
    map.enabled = true;
    map.type = THREE.BasicShadowMap;
    map.autoUpdate = false;
    world.sun.castShadow = true;
    Object.assign(world.sun.shadow, BIAS);
    world.sun.shadow.mapSize.set(MAP_SIZE, MAP_SIZE);
    // (le rendu des ombres cache un instant tout ce qui bouge : sa silhouette resterait figée au sol)
    const draw = map.render;
    map.render = (lights, scene, camera) => {
      if (!map.needsUpdate) return;
      const hidden = scene.children.filter((o) => o.visible && !o.isLight && o !== world.group);
      for (const o of hidden) o.visible = false;
      try {
        draw.call(map, lights, scene, camera);
      } finally {
        for (const o of hidden) o.visible = true;
      }
    };
  }

  /** Faut-il refaire la carte ? focus : le joueur ; lightDir : vers le soleil (ou la lune). */
  isStale(focus, lightDir, now) {
    const since = now - this.at;
    if (since < REFRESH.minMs) return false;
    const built = `${this.world.group?.id}|${this.world.colliders.length}`;
    return since > REFRESH.maxMs || built !== this.built
      || this.center.distanceTo(focus) > REFRESH.move || this.light.dot(lightDir) < REFRESH.turn;
  }

  /** Avant chaque image : refait la carte autour du joueur si elle a vieilli. */
  update(focus, now = performance.now()) {
    const { sunDir, moonDir } = this.world;
    const lightDir = sunDir.y > 0 ? sunDir : moonDir;
    if (!this.isStale(focus, lightDir, now)) return;
    this.center.copy(focus);
    this.light.copy(lightDir);
    this.built = `${this.world.group?.id}|${this.world.colliders.length}`;
    this.at = now;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Appareil trop lent : plus d'ombres portées (les matières se recompilent une fois). */
  stop() {
    this.renderer.shadowMap.enabled = false;
    this.world.sun.castShadow = false;
  }
}
