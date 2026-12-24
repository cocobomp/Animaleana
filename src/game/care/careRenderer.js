// Le rendu WebGL des scènes de soin, gardé pour toute la session (src/game/care/stage.js).
//
// Avant, chaque soin créait un contexte WebGL neuf et le détruisait à la fermeture (forceContextLoss) : tous les
// shaders se recompilaient, toutes les textures repartaient vers la carte graphique, et iOS finissait par perdre des
// contextes. Ici, un seul rendu, prêté à la scène qui s'ouvre et rendu à sa fermeture : le cache des programmes et
// les textures déjà envoyées (celles du jeu : race, GLB) resservent au soin suivant, qui s'ouvre presque tout de suite.
//
// - Une seule scène à la fois : si le rendu est déjà prêté (deux cadres qui se chevauchent un instant), la seconde
//   scène reçoit null et crée son propre rendu, comme avant (stage.js le libère alors entièrement).
// - Contexte perdu pendant qu'il dort (téléphone en arrière-plan, mémoire pleine) : au prochain prêt, il est jeté et
//   remplacé par un neuf. Perdu pendant un soin : la scène attend, puis le cadre retombe sur le jeu dessiné
//   (src/ui/minigames.js, lostFor), comme avant ; le rendu mort est remplacé au soin suivant.
// - Les écouteurs « dispose » que ce rendu pose sur les ressources partagées du jeu restent en place tant qu'il vit
//   (le jeu libère une texture : la copie du soin part avec) ; ceux des ressources déjà libérées sont oubliés à
//   chaque retour (prune), et tous sont retirés si le contexte repart à neuf (les objets WebGL visés sont morts).

import { gfx } from '../gfx.js';
import { unrollShaderLoops } from '../shaderLoops.js';

const EMPTY_AFTER_MS = 6000; // (téléphone) sans nouveau soin d'ici là, ses images et ses formes sont rendues

let held = null; // { renderer, canvas, msaa, listeners, busy, subject }

/** Le contexte de ce rendu est-il perdu (ou illisible) ? */
function isLost(renderer) {
  try {
    const gl = renderer.getContext();
    return !gl || gl.isContextLost?.() === true;
  } catch {
    return true;
  }
}

/** Retire les écouteurs notés (objets WebGL d'un contexte mort, ou rendu jeté). */
function dropListeners(list) {
  for (const [obj, fn] of list) obj.removeEventListener('dispose', fn);
  list.length = 0;
}

/** Oublie les écouteurs que three.js a déjà retirés (ressource libérée) : la liste ne retient plus ces objets. */
function prune(list) {
  let kept = 0;
  for (const entry of list) {
    const [obj, fn] = entry;
    if (obj.hasEventListener?.('dispose', fn)) list[kept++] = entry;
  }
  list.length = kept;
}

/**
 * Rend les images et les formes que ce rendu a envoyées à la carte graphique (jusqu'à 60 Mo : celles du jeu, en double) ;
 * les programmes restent. Seuls ses propres écouteurs sont appelés : le jeu garde les siennes. Le soin suivant les renvoie.
 */
function empty(h) {
  if (h !== held || h.busy) return;
  for (const [target, fn] of [...h.listeners]) {
    if ((target.isTexture || target.isBufferGeometry) && target.hasEventListener('dispose', fn)) fn({ type: 'dispose', target });
  }
  prune(h.listeners);
}

/** Jette le rendu gardé (contexte perdu, ou anticrénelage à changer). */
function discard() {
  if (!held) return;
  const h = held;
  held = null;
  clearTimeout(h.emptying);
  dropListeners(h.listeners);
  h.canvas.removeEventListener('webglcontextlost', h.onLost);
  h.canvas.removeEventListener('webglcontextrestored', h.onRestored);
  const lost = isLost(h.renderer);
  try {
    h.renderer.renderLists.dispose();
    h.renderer.dispose();
    // (rendu encore vivant, jeté pour un autre anticrénelage : son contexte rendu tout de suite au navigateur, qui
    // n'en garde qu'une poignée ; c'est le seul cas, pas à chaque soin comme avant)
    if (!lost) h.renderer.forceContextLoss();
  } catch {
    /* contexte déjà mort : rien à libérer de plus */
  }
  h.canvas.remove();
}

/** Un rendu neuf, gardé pour la session. create(canvas, listeners) fabrique le WebGLRenderer. */
function make(msaa, create) {
  const canvas = document.createElement('canvas');
  const listeners = [];
  const renderer = unrollShaderLoops(create(canvas, listeners));
  // (perdu au repos : on laisse le navigateur le rendre ; revenu, three.js repart de zéro → écouteurs périmés)
  const onLost = (e) => e.preventDefault();
  const onRestored = () => dropListeners(listeners);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  return { renderer, canvas, msaa, listeners, busy: false, subject: null, onLost, onRestored };
}

/**
 * Prête le rendu des soins à une scène. msaa : l'anticrénelage voulu (fixé à la création du contexte : s'il change,
 * le rendu est refait). create(canvas, listeners) : fabrique le WebGLRenderer (dans stage.js, qui note ses écouteurs
 * « dispose » dans listeners). Lève l'erreur de create si WebGL manque (rien n'est gardé). subject : l'animal soigné ; sur
 * téléphone, les images d'un autre animal partent d'abord (après dix soins, il en restait plus de 100 Mo).
 * Renvoie { renderer, canvas, listeners } (à rendre avec releaseCareRenderer), ou null s'il est déjà prêté.
 */
export function takeCareRenderer(msaa, create, subject = null) {
  if (held?.busy) return null;
  if (held && (held.msaa !== msaa || isLost(held.renderer))) discard();
  if (!held) held = make(msaa, create);
  clearTimeout(held.emptying);
  if (gfx.quality === 'low' && held.subject !== subject) empty(held);
  held.subject = subject;
  held.busy = true;
  const { renderer, canvas } = held;
  canvas.classList.remove('ready');
  // (l'état laissé par la scène précédente : ombres en qualité basse, cible, découpe)
  renderer.shadowMap.autoUpdate = true;
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(null);
  renderer.setScissorTest(false);
  return held;
}

/** Rend le rendu prêté (à la fermeture de la scène). */
export function releaseCareRenderer(lent) {
  if (!lent || lent !== held) return;
  held.busy = false;
  held.canvas.remove();
  if (isLost(held.renderer)) {
    discard();
    return;
  }
  held.renderer.renderLists.dispose();
  prune(held.listeners);
  if (gfx.quality === 'low') held.emptying = setTimeout(empty, EMPTY_AFTER_MS, held);
}

/** Pour les tests : le rendu gardé (ou null). */
export function heldCareRenderer() {
  return held;
}

/** Pour les tests et la sortie de page : jette le rendu gardé. */
export function resetCareRenderer() {
  discard();
}
