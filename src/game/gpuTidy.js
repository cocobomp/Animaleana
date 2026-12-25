// Téléphone : la mémoire de la carte graphique est comptée (un iPhone ferme l'onglet quand elle monte trop). three.js
// garde là-bas chaque image et chaque forme dessinée une fois, même quand plus rien ne s'en sert : les pièces visitées,
// les robes d'un autre lieu, les images d'un animal parti. Ici, un moment après avoir passé une porte ou changé de lieu,
// on rend ce que la scène n'utilise plus. Rien n'est perdu : les images restent en mémoire ordinaire et repartent à la
// carte graphique si on les redessine (interiorWarmup.js les prépare quand on revient vers une porte).

import * as THREE from 'three';

const DELAY = 5; // (s) après la demande, pour laisser passer l'arrivée
const RETRY = 15; // (s) une pièce toute proche a été gardée : on repassera

const known = { textures: new Set(), geometries: new Set() }; // (des WeakRef : on ne retient rien)
const seen = new WeakSet();

/** Note chaque image et chaque forme envoyée à une carte graphique (three.js y pose alors un écouteur « dispose »). */
function watch(Type, list) {
  if (Object.hasOwn(Type.prototype, 'addEventListener') || typeof WeakRef === 'undefined') return;
  Type.prototype.addEventListener = function add(type, listener) {
    if (type === 'dispose' && !seen.has(this)) {
      seen.add(this);
      list.add(new WeakRef(this));
    }
    THREE.EventDispatcher.prototype.addEventListener.call(this, type, listener);
  };
}

/** Les images que lit une matière : celles de son programme s'il est prêt, sinon toutes celles qu'elle porte. */
function materialTextures(renderer, material, out) {
  const { uniforms, currentProgram } = renderer.properties.get(material);
  const isMade = currentProgram && currentProgram.isReady?.() !== false; // (l'interroger trop tôt figerait l'image)
  const values = uniforms && isMade
    ? Object.keys(currentProgram.getUniforms().map).map((k) => uniforms[k]?.value)
    : [...Object.values(material), ...Object.values(material.uniforms ?? {}).map((u) => u?.value)];
  for (const v of values.flat()) if (v?.isTexture) out.add(v);
}

/** Ce que la scène utilise : { textures, geometries } ; hiddenParts : ce qui est caché dessous ne compte pas. */
export function sceneNeeds(renderer, scene, hiddenParts = new Set()) {
  const needs = { textures: new Set(), geometries: new Set(), spared: new Set() };
  const walk = (o, isRoom) => {
    if (isRoom && !o.visible) {
      o.traverse((m) => m.geometry && needs.spared.add(m.geometry));
      return;
    }
    if (o.geometry) needs.geometries.add(o.geometry);
    for (const m of [o.material, o.customDepthMaterial].flat()) if (m) materialTextures(renderer, m, needs.textures);
    for (const t of [o.skeleton?.boneTexture, o.instanceColor, o.morphTexture]) if (t?.isTexture) needs.textures.add(t);
    const isInRoom = isRoom || hiddenParts.has(o);
    for (const c of o.children) walk(c, isInRoom);
  };
  walk(scene, false);
  for (const t of [scene.environment, scene.background]) if (t?.isTexture) needs.textures.add(t);
  return needs;
}

const isKept = (t) => t.isRenderTargetTexture || t.isDepthTexture || t.isVideoTexture;

/**
 * Rend à la carte graphique ce que la scène n'utilise plus. rooms : les bâtiments (Object3D) dont on peut rendre
 * l'intérieur caché. Renvoie le nombre d'images et de formes rendues.
 */
export function releaseUnused(renderer, scene, rooms = []) {
  const needs = sceneNeeds(renderer, scene, new Set(rooms));
  let count = 0;
  for (const ref of known.textures) {
    const t = ref.deref();
    if (!t) known.textures.delete(ref);
    else if (!isKept(t) && !needs.textures.has(t) && renderer.properties.has(t)) {
      t.dispose();
      count++;
    }
  }
  // (les formes : seulement celles des pièces cachées ; un animal en a de rechange, selon la distance)
  for (const g of needs.spared) {
    if (needs.geometries.has(g)) continue;
    g.dispose();
    count++;
  }
  return count;
}

export class GpuTidy {
  constructor(game) {
    this.game = game;
    this.wait = Infinity;
    watch(THREE.Texture, known.textures);
  }

  /** Quelque chose vient de sortir de la vue : on rangera dans un moment. */
  ask(delay = DELAY) {
    this.wait = delay;
  }

  /** Un moment calme : ni soin, ni trajet, ni activité. */
  get isQuiet() {
    const { ui, tripFlow, activities } = this.game;
    return !ui.vxCover && !ui.minigameOpen && !tripFlow.active && !activities.active;
  }

  update(dt) {
    if (this.wait === Infinity || !this.isQuiet) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = Infinity;
    const { renderer, scene, interiors, world } = this.game;
    const all = Object.values(world.interiors ?? {});
    const far = all.filter((b) => !interiors.isClose(b));
    for (const b of far) b.isWarm = false;
    releaseUnused(renderer, scene, far.map((b) => b.model.group));
    // (une pièce où l'on est, ou devant laquelle on se tient : plus tard)
    if (far.length < all.length) this.ask(RETRY);
  }
}
