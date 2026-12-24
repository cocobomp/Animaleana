// Les boucles des shaders écrites tour par tour (src/game/shaderLoops.js).
import { describe, expect, it } from 'vitest';

import { unrollLoops, unrollShaderLoops } from '../src/game/shaderLoops.js';

/** Fait tourner un morceau de GLSL qui se lit aussi comme du JavaScript, et rend la valeur de v. */
const run = (glsl) => new Function(`let v = 0; const int = Math.trunc; ${glsl.replace(/\bfor \( ?int /g, 'for (let ')}; return v;`)();

describe('boucles des shaders', () => {
  it('écrit chaque tour, avec la valeur du compteur', () => {
    expect(unrollLoops('for (int i = 0; i < 3; i++) { v += part[i]; }\nend();')).toBe('{ { v += part[(0)]; } }\n{ { v += part[(1)]; } }\n{ { v += part[(2)]; } }\n\nend();');
  });

  it('calcule pareil qu\'avant : boucles l\'une dans l\'autre, sans accolades, bornes négatives ou comprises', () => {
    const sources = [
      'for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = 0; x < 2; x++) { if (x + y > z) { v = v * 3 + x; } else { v = v + y; } }',
      'for (int k = 0; k < 4; k++) v = v * 2 + k;',
      'for ( int i = 1; i < 4; i ++ ) { for (int j = 0; j < i; j++) v += 10 * i + j; }',
      'for (int i = 0; i < int(2.0); i++) { v += 5 + i; } for (int i = 0; i < int(0.0); i++) { v = 99; }',
    ];
    for (const source of sources) expect(run(unrollLoops(source)), source).toBe(run(source));
    expect(unrollLoops(sources[0])).not.toMatch(/\bfor\b/);
    expect(unrollLoops(sources[3])).not.toMatch(/\bfor\b/);
  });

  it('ne confond pas le compteur avec la composante d\'un vecteur', () => {
    expect(unrollLoops('for (int x = 0; x <= 1; x++) { v += point.x * float(x) + max.xy; }')).toBe('{ { v += point.x * float((0)) + max.xy; } }\n{ { v += point.x * float((1)) + max.xy; } }\n');
  });

  it('un tour sauté en route : sa fin passe sous la condition contraire', () => {
    const sources = [
      'for (int i = 0; i < 6; i++) { v += 1; if (i % 2 === (1)) continue; v += 10 * i; if (i > 3) continue; v += 100; }',
      'for (int z = 0; z <= 1; z++) for (int y = 0; y <= 2; y++) { if (z == y) continue; v = v * 2 + y; for (int k = 0; k < 2; k++) { if (k == z) continue; v += k + 1; } }',
    ];
    for (const source of sources) {
      const unrolled = unrollLoops(source);
      expect(unrolled).not.toMatch(/\b(?:for|continue)\b/);
      expect(run(unrolled), source).toBe(run(source));
    }
  });

  it('laisse une boucle quittée en route, sans fin connue ou trop longue, et déroule quand même la suivante', () => {
    const kept = [
      'for (int i = 0; i < 8; i++) { if (r[i] <= 0.0) break; v += r[i]; }',
      'for (int i = 0; i < octaves; i++) { v += a; }',
      'for (int i = 0; i < 64; i++) { v += a; }',
      'for (int i = 0; i < 4; i++) { if (a > 0.0) { if (b > 0.0) continue; v += b; } v += a; }',
    ];
    for (const loop of kept) expect(unrollLoops(`${loop} for (int j = 0; j < 1; j++) w += j;`)).toBe(`${loop} { w += (0); }\n`);
  });

  it('tous les shaders d\'un rendu y passent ; un faux rendu, sans carte graphique, reste tel quel', () => {
    const sent = [];
    const gl = { shaderSource: (shader, source) => sent.push([shader, source]) };
    const renderer = { getContext: () => gl };
    expect(unrollShaderLoops(renderer)).toBe(renderer);
    gl.shaderSource('peau', 'for (int i = 0; i < 1; i++) { v += 1.0; }');
    expect(sent).toEqual([['peau', '{ { v += 1.0; } }\n']]);
    const fake = {};
    expect(unrollShaderLoops(fake)).toBe(fake);
  });
});
