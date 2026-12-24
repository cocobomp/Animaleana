// Les boucles des shaders, écrites tour par tour avant d'être compilées. Sur un Mac, le navigateur (ANGLE, qui sert aussi à
// l'iPhone) les traduit une à une en « while », et leur seule présence, même dans un calcul que la bête ne fait jamais (les
// pommelures d'un cheval bai), ralentit chaque point de l'image. Mesuré, à image égale : la robe d'un cheval à deux mètres
// passe de 3,7 à 0,3 ms. Le temps de compilation ne change pas.

/** Une boucle qui compte de 1 en 1 entre deux nombres : son compteur, son début, sa comparaison et sa fin. */
const HEADER = /for ?\( ?int (\w+) = (-?\d+); ?\1 (<=?) (?:int\( ?)?(-?\d+)(?:\.0 ?\))?; ?(?:\1 ?\+\+|\+\+ ?\1) ?\) ?/;
/** Au-delà, le texte deviendrait trop long à compiler : la boucle reste. */
const MOST_ROUNDS = 32;
/** Une boucle quittée en route ne s'écrit pas tour par tour (voir foldSkips pour un tour sauté). */
const LEAVES_EARLY = /\b(?:break|continue)\b/;

/** Place qui suit la fermeture de la parenthèse ou de l'accolade ouverte en at. */
function afterClosing(text, at, [open, close]) {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i + 1;
  }
  return text.length;
}

/** Place qui suit l'instruction écrite en at : un bloc, une autre boucle ou une simple ligne. */
function afterStatement(text, at) {
  const start = at + text.slice(at).search(/\S/);
  if (text[start] === '{') return afterClosing(text, start, '{}');
  if (/^for\b/.test(text.slice(start, start + 4))) return afterStatement(text, afterClosing(text, start + 3, '()'));
  return text.indexOf(';', start) + 1;
}

/** Une boucle dont les tours sautent parfois la fin (« if (x) continue; ») : cette fin passe sous la condition contraire. */
function foldSkips(body) {
  let text = body;
  let folded = 0;
  for (const { index } of [...body.matchAll(/\bif ?\(/g)].reverse()) {
    const open = body.indexOf('(', index);
    const end = afterClosing(body, open, '()');
    const skip = /^\s*continue;/.exec(body.slice(end, end + 40));
    const before = body.slice(0, index);
    const isOutermost = before.split('{').length - before.split('}').length === 1;
    if (skip && isOutermost) {
      text = `${text.slice(0, index)}if (!${body.slice(open, end)}) {${text.slice(end + skip[0].length)}`;
      folded++;
    }
  }
  return text.replace(/\}\s*$/, (last) => '}'.repeat(folded) + last);
}

/** Les tours d'une boucle (son en-tête, lu par HEADER) : les valeurs prises par son compteur. */
function roundsOf([, , first, compare, end]) {
  const count = Number(end) - Number(first) + (compare === '<=' ? 1 : 0);
  return Array.from({ length: Math.max(0, count) }, (_, i) => Number(first) + i);
}

/** Le même shader, ses boucles courtes écrites tour par tour, en commençant par celles de l'intérieur. */
export function unrollLoops(source) {
  const header = HEADER.exec(source);
  if (!header) return source;
  const bodyAt = header.index + header[0].length;
  const end = afterStatement(source, bodyAt);
  const written = source.slice(bodyAt, end);
  const body = foldSkips(unrollLoops(written));
  const before = source.slice(0, header.index);
  const after = unrollLoops(source.slice(end));
  const rounds = roundsOf(header);
  if (rounds.length > MOST_ROUNDS || LEAVES_EARLY.test(body)) {
    return `${before}${header[0]}${body === written ? written : `{ ${body} }`}${after}`;
  }
  // (jamais la composante d'un vecteur : point.x n'est pas le compteur x)
  const counter = new RegExp(`(?<!\\.)\\b${header[1]}\\b`, 'g');
  return `${before}${rounds.map((n) => `{ ${body.replace(counter, `(${n})`)} }\n`).join('')}${after}`;
}

/** Tous les shaders que ce rendu (three.js) compilera passent par unrollLoops. */
export function unrollShaderLoops(renderer) {
  const gl = renderer.getContext?.();
  if (!gl?.shaderSource) return renderer;
  const send = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, source) => send(shader, unrollLoops(source));
  return renderer;
}
