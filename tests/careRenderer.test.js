// Le rendu des scènes de soin gardé pour la session (src/game/care/careRenderer.js) : prêté puis rendu, jamais deux
// fois à la fois, remplacé si son contexte est perdu ou si l'anticrénelage change, et ses écouteurs « dispose » sur
// les ressources du jeu tenus à jour.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import * as THREE from 'three';
import { takeCareRenderer, releaseCareRenderer, heldCareRenderer, resetCareRenderer } from '../src/game/care/careRenderer.js';
import { gfx } from '../src/game/gfx.js';

function fakeCanvas() {
  const handlers = {};
  return {
    classes: new Set(['ready']),
    classList: {
      add(c) { this.owner.classes.add(c); },
      remove(c) { this.owner.classes.delete(c); },
    },
    removed: 0,
    addEventListener(type, fn) { (handlers[type] ??= []).push(fn); },
    removeEventListener(type, fn) { handlers[type] = (handlers[type] ?? []).filter((f) => f !== fn); },
    dispatch(type) {
      const e = { type, prevented: false, preventDefault() { this.prevented = true; } };
      for (const fn of handlers[type] ?? []) fn(e);
      return e;
    },
    remove() { this.removed++; },
  };
}

/** Un faux WebGLRenderer (pas de WebGL dans node). */
function fakeRenderer(canvas) {
  const r = {
    domElement: canvas,
    lost: false,
    disposed: 0,
    forced: 0,
    shadowMap: { autoUpdate: false, needsUpdate: true },
    getContext: () => ({ isContextLost: () => r.lost }),
    setRenderTarget() {},
    setScissorTest() {},
    renderLists: { dispose() {} },
    dispose() { r.disposed++; },
    forceContextLoss() { r.forced++; },
  };
  return r;
}

let made = 0;
const create = (canvas) => {
  made++;
  return fakeRenderer(canvas);
};

beforeAll(() => {
  globalThis.document = globalThis.document ?? {};
  globalThis.document.createElement = () => {
    const c = fakeCanvas();
    c.classList.owner = c;
    return c;
  };
});
afterEach(() => {
  resetCareRenderer();
  made = 0;
});

describe('un seul rendu de soin pour la session', () => {
  it('le même rendu resservit d\'un soin à l\'autre, sans perte de contexte forcée', () => {
    const a = takeCareRenderer(true, create);
    a.renderer.shadowMap.autoUpdate = false; // (la scène en qualité basse l'a coupé)
    releaseCareRenderer(a);
    const b = takeCareRenderer(true, create);
    expect(b.renderer).toBe(a.renderer);
    expect(made).toBe(1);
    expect(b.renderer.disposed).toBe(0);
    expect(b.renderer.forced).toBe(0);
    expect(b.renderer.shadowMap.autoUpdate).toBe(true); // (état remis à neuf pour la nouvelle scène)
    expect(b.canvas.classes.has('ready')).toBe(false); // (la toile réapparaît en fondu, comme une neuve)
  });

  it('déjà prêté : null (la seconde scène fait son propre rendu, comme avant)', () => {
    const a = takeCareRenderer(true, create);
    expect(takeCareRenderer(true, create)).toBeNull();
    releaseCareRenderer(a);
    expect(takeCareRenderer(true, create)).toBe(a);
  });

  it('contexte perdu (au repos ou pendant le soin) : jeté, un neuf au soin suivant', () => {
    const a = takeCareRenderer(true, create);
    const old = a.renderer;
    old.lost = true;
    releaseCareRenderer(a);
    expect(heldCareRenderer()).toBeNull();
    expect(old.disposed).toBe(1);
    const b = takeCareRenderer(true, create);
    expect(b.renderer).not.toBe(old);
    expect(made).toBe(2);
    releaseCareRenderer(b);
    b.renderer.lost = true; // perdu pendant qu'il dort
    const c = takeCareRenderer(true, create);
    expect(c.renderer).not.toBe(b.renderer);
    expect(made).toBe(3);
  });

  it('perdu au repos : le navigateur peut le rendre (preventDefault)', () => {
    const a = takeCareRenderer(true, create);
    releaseCareRenderer(a);
    expect(a.canvas.dispatch('webglcontextlost').prevented).toBe(true);
  });

  it('anticrénelage changé (qualité) : refait, l\'ancien contexte rendu au navigateur', () => {
    const a = takeCareRenderer(true, create);
    releaseCareRenderer(a);
    const old = a.renderer;
    const b = takeCareRenderer(false, create);
    expect(b.renderer).not.toBe(old);
    expect(old.forced).toBe(1);
  });
});

describe('la mémoire d\'un téléphone', () => {
  const quality = gfx.quality;
  afterEach(() => { gfx.quality = quality; });

  /** Un soin donné à cet animal, qui envoie une image à la carte graphique ; renvoie combien de fois elle est rendue. */
  function careFor(subject) {
    const lent = takeCareRenderer(true, create, subject);
    const texture = new THREE.Texture();
    const freed = { times: 0 };
    const onDispose = () => {
      freed.times++;
      texture.removeEventListener('dispose', onDispose);
    };
    texture.addEventListener('dispose', onDispose);
    lent.listeners.push([texture, onDispose]);
    releaseCareRenderer(lent);
    return freed;
  }

  it('les images d\'un animal restent pour son soin suivant, et partent quand on en soigne un autre', () => {
    gfx.quality = 'low';
    const horse = careFor('horse haflinger');
    const again = careFor('horse haflinger');
    expect(horse.times).toBe(0);
    careFor('cow normande');
    expect([horse.times, again.times]).toEqual([1, 1]);
  });

  it('sur un ordinateur, tout reste', () => {
    gfx.quality = 'high';
    const horse = careFor('horse haflinger');
    careFor('cow normande');
    expect(horse.times).toBe(0);
  });
});

describe('les écouteurs « dispose » posés sur les ressources', () => {
  it('ressource libérée : oubliée au retour ; ressource du jeu encore vivante : son écouteur reste', () => {
    const a = takeCareRenderer(true, create);
    const mine = new THREE.BufferGeometry();
    const gameTex = new THREE.Texture();
    for (const obj of [mine, gameTex]) {
      const fn = () => obj.removeEventListener('dispose', fn); // (comme three.js : il se retire quand ça part)
      obj.addEventListener('dispose', fn);
      a.listeners.push([obj, fn]);
    }
    mine.dispose();
    releaseCareRenderer(a);
    expect(a.listeners.map(([o]) => o)).toEqual([gameTex]);
    expect(gameTex.hasEventListener('dispose', a.listeners[0][1])).toBe(true);
  });

  it('contexte revenu : tous retirés (ils visaient des objets WebGL morts)', () => {
    const a = takeCareRenderer(true, create);
    const tex = new THREE.Texture();
    const fn = () => {};
    tex.addEventListener('dispose', fn);
    a.listeners.push([tex, fn]);
    releaseCareRenderer(a);
    a.canvas.dispatch('webglcontextrestored');
    expect(a.listeners.length).toBe(0);
    expect(tex.hasEventListener('dispose', fn)).toBe(false);
  });
});
