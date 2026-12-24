// 👻 La fenêtre et le panneau partent en douceur (src/ui/ghost.js) : une copie inerte s'efface à leur place, sans
// rien changer à la file des fenêtres ; et ils arrivent avec un petit rebond (style.css).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const uiSrc = readFileSync(new URL('../src/ui/UI.js', import.meta.url), 'utf8');
const realDocument = globalThis.document;

/** Un nœud de page minimal : ce que ghost.js en utilise. */
function fakeNode(rect = { left: 0, top: 0, width: 0, height: 0 }) {
  const node = {
    attrs: {}, style: {}, children: [], listeners: {}, removed: false, isConnected: true, scrollTop: 0,
    classList: { set: new Set(), add(...c) { c.forEach((x) => this.set.add(x)); }, contains(c) { return this.set.has(c); } },
    getBoundingClientRect: () => rect,
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(ev, fn) { this.listeners[ev] = fn; },
    append(c) { this.children.push(c); },
    remove() { this.removed = true; },
    querySelectorAll: () => [],
    cloneNode() { const c = fakeNode(rect); c.attrs = { ...this.attrs }; c.cloned = true; return c; },
  };
  return node;
}

afterEach(() => {
  globalThis.document = realDocument;
  vi.useRealTimers();
});

describe('👻 leaveGhost', () => {
  it('une copie inerte, sans id, posée à la place de l\'original, avec le voile pour une fenêtre ; elle part toute seule', async () => {
    vi.useFakeTimers();
    const body = fakeNode();
    globalThis.document = { body, createElement: () => fakeNode() };
    const { leaveGhost } = await import('../src/ui/ghost.js');
    const box = fakeNode({ left: 12, top: 40, width: 300, height: 200 });
    box.attrs.id = 'x';
    const copy = leaveGhost(box, 'modal');
    expect(copy.cloned).toBe(true);
    expect(copy.attrs.id).toBeUndefined();
    expect(copy.attrs.inert).toBe('');
    expect(copy.classList.contains('modal-ghost')).toBe(true);
    expect(copy.style).toMatchObject({ left: '12px', top: '40px', width: '300px', height: '200px' });
    const layer = body.children[0];
    expect(layer.attrs['aria-hidden']).toBe('true');
    expect(layer.children.map((n) => n.className ?? [...n.classList.set].join(' '))).toEqual(['ui-ghost veil-ghost', 'ui-ghost modal-ghost']);
    copy.listeners.animationend();
    expect(copy.removed).toBe(true);
    vi.runAllTimers(); // (le filet : le voile part même sans fin d'animation)
    expect(layer.children[0].removed).toBe(true);
  });

  it('rien à copier (déjà caché, pas de page) : rien ne se passe', async () => {
    globalThis.document = { body: fakeNode(), createElement: () => fakeNode() };
    const { leaveGhost } = await import('../src/ui/ghost.js');
    expect(leaveGhost(fakeNode(), 'panel')).toBe(null);
    expect(leaveGhost(null, 'modal')).toBe(null);
  });
});

describe('🎬 arrivée et départ (UI.js, style.css)', () => {
  it('hideModal et closePanel posent la copie avant de cacher ; le retour du focus ignore les copies', () => {
    expect(uiSrc).toMatch(/leaveGhost\(this\.modal\.querySelector\('\.modal-box'\), 'modal'\);\n\s+this\.modal\.hidden = true;/);
    expect(uiSrc).toMatch(/leaveGhost\(this\.panelEl, 'panel'\);[^\n]*\n\s+this\.leavePanel\(\);/);
    expect(uiSrc).toMatch(/!el\.closest\('\.ui-ghosts'\)/);
  });

  it('la boîte arrive en ressort (280 ms), le voile fonce ; les copies partent en 200 ms en accélérant', () => {
    expect(css.match(/\.modal-box \{[^}]*\}/)[0]).toMatch(/animation: sheet-in var\(--dur-enter\) var\(--ease-spring\)/);
    expect(css).toMatch(/#modal:not\(\[hidden\]\) \{ animation: veil-in var\(--dur-enter\) var\(--ease-out\); \}/);
    expect(css).toMatch(/--dur-enter: 280ms;/);
    expect(css).toMatch(/--dur-exit: 200ms;/);
    expect(css).toMatch(/\.ui-ghost\.modal-ghost \{ animation: sheet-out var\(--dur-exit\) var\(--ease-in\) forwards; \}/);
    expect(css).toMatch(/\.ui-ghosts \{ position: fixed; inset: 0; z-index: 49; pointer-events: none; \}/);
  });
});
