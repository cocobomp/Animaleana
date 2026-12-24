// Un nom utilisé sans être importé ni déclaré ne casse ni la construction du jeu ni les autres essais : il ne tombe qu'au
// moment où l'enfant touche le bouton. (Un import perdu dans une fusion : « Mon vrai animal » n'arrivait plus à la ferme.)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['src', 'relay'];

/** Ce que le navigateur, le relais des photos et vite.config.js donnent sans import. */
const GIVEN = new Set(`
  undefined NaN Infinity arguments globalThis Object Array String Number Boolean Symbol BigInt Math JSON Date RegExp Map Set WeakMap WeakSet WeakRef
  Promise Proxy Reflect Intl Error TypeError RangeError SyntaxError AggregateError parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent
  ArrayBuffer DataView Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array Int32Array Uint32Array Float32Array Float64Array
  window document navigator location history localStorage sessionStorage performance console screen self crypto caches indexedDB
  innerWidth innerHeight devicePixelRatio matchMedia getComputedStyle addEventListener removeEventListener CSS customElements
  fetch URL URLSearchParams Blob File FileReader FormData Headers Request Response AbortController AbortSignal TextEncoder TextDecoder btoa atob
  setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback queueMicrotask structuredClone
  Node NodeFilter Element HTMLElement HTMLCanvasElement HTMLImageElement HTMLInputElement Event CustomEvent KeyboardEvent PointerEvent MouseEvent
  MutationObserver ResizeObserver IntersectionObserver PerformanceObserver MessageChannel DOMParser XMLSerializer Image ImageData Path2D OffscreenCanvas createImageBitmap
  Audio AudioContext OfflineAudioContext MediaRecorder WebGL2RenderingContext Worker DecompressionStream CompressionStream
  __NATIVE__ __APP_VERSION__ __APP_BUILT__ __APP_COMMIT__`.trim().split(/\s+/));

const sources = (folder) => readdirSync(join(ROOT, folder), { recursive: true })
  .filter((file) => file.endsWith('.js') && !file.includes('node_modules')).map((file) => join(folder, file));

const children = (node) => Object.entries(node).flatMap(([key, value]) => [value].flat().filter((v) => typeof v?.type === 'string').map((child) => [key, child]));

/** Les noms qu'un motif déclare : a, { a, b: c }, [d, ...e], f = 1. */
function namesIn(pattern) {
  if (!pattern) return [];
  if (pattern.type === 'Identifier') return [pattern.name];
  const parts = { ObjectPattern: pattern.properties, ArrayPattern: pattern.elements, Property: [pattern.value], RestElement: [pattern.argument], AssignmentPattern: [pattern.left] };
  return (parts[pattern.type] ?? []).flatMap(namesIn);
}

const declaredBy = (node) => [
  ...(/^Import.*Specifier$/.test(node.type) ? [node.local.name] : []),
  ...(/^(Function|Class)/.test(node.type) ? namesIn(node.id) : []),
  ...(node.type === 'VariableDeclarator' ? namesIn(node.id) : []),
  ...(node.params ?? []).flatMap(namesIn),
  ...(node.type === 'CatchClause' ? namesIn(node.param) : []),
];

/** Un nom de propriété, d'étiquette ou d'export n'est pas une variable. */
function isJustALabel(parent, key) {
  if (['property', 'key'].includes(key)) return !parent.computed;
  return key === 'label' || key === 'imported' || key === 'exported' || parent.type === 'MetaProperty';
}

/** Les noms utilisés dans ce fichier que rien n'y déclare, nulle part. */
function strangers(code) {
  const declared = new Set();
  const used = new Set();
  const visit = (node, parent, key) => {
    declaredBy(node).forEach((name) => declared.add(name));
    if (node.type === 'Identifier' && !isJustALabel(parent, key)) used.add(node.name);
    if (node.type === 'ExportNamedDeclaration' && node.source) return;
    children(node).forEach(([k, child]) => visit(child, node, k));
  };
  visit(parseAst(code), {}, '');
  return [...used].filter((name) => !declared.has(name) && !GIVEN.has(name));
}

describe('aucun import perdu', () => {
  it('l\'essai reconnaît un nom que rien ne déclare', () => {
    expect(strangers('import { a } from "./a.js"; export const b = ({ c, d: [e] }, ...f) => a(c, e, f, g.h, { i: 1 });')).toEqual(['g']);
    expect(strangers('const x = 1; export { x as y }; export { z } from "./z.js"; for (const k of [x]) console.log(k);')).toEqual([]);
  });

  it('tout nom utilisé dans le jeu y est importé ou déclaré', () => {
    const lost = FOLDERS.flatMap(sources).flatMap((file) => strangers(readFileSync(join(ROOT, file), 'utf8')).map((name) => `${file} : ${name}`));
    expect(lost).toEqual([]);
  });
});
