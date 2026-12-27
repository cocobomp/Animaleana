/** La charte de design (docs/CHARTE_DESIGN.md) : une échelle de texte, une grille de 8, un seul verre. */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

const src = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const SHEETS = ['style.css', ...readdirSync(new URL('../src/ui/', import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => `ui/${f}`)];
const rules = SHEETS.flatMap((name) => [...src(name).matchAll(/\{([^{}]*)\}/g)].map(([, body]) => [name, body]));
const GRID = [0, 1, 2, 4, 12]; // 4 : le demi-pas ; 12 : permis sur un téléphone ; le reste de 8 en 8

describe('charte de design', () => {
  it('chaque taille de texte vient de l\'échelle (--fs-…)', () => {
    const strays = rules.flatMap(([name, body]) => [...body.matchAll(/font-size:\s*([\d.]+)(px|rem)\b/g)]
      .filter(([, n]) => Number(n) !== 0).map(([line]) => `${name} : ${line}`));
    expect(strays).toEqual([]);
  });

  it('chaque espacement est sur la grille de 8', () => {
    const strays = rules.flatMap(([name, body]) => [...body.matchAll(/(?<![-\w])(?:padding|margin|(?:row-|column-)?gap)(?:-[a-z]+)*:([^;]+)/g)]
      .filter(([, value]) => !/calc|clamp|min\(|max\(/.test(value))
      .filter(([, value]) => [...value.matchAll(/(?<![\w.])-?(\d+(?:\.\d+)?)px/g)].some(([, px]) => !GRID.includes(Number(px)) && px % 8))
      .map(([line]) => `${name} : ${line.trim()}`));
    expect(strays).toEqual([]);
  });

  it('un seul flou au-dessus de la 3D, retiré quand la transparence est réduite', () => {
    const blurs = rules.flatMap(([, body]) => [...body.matchAll(/backdrop-filter:\s*blur\((\d+)px\)/g)].map(([, px]) => Number(px)));
    expect(blurs.sort((a, b) => a - b)).toEqual([2, 16]); // le voile des fenêtres, et le menu de l'accueil (une image fixe)
    expect(src('ui/hud.css')).toMatch(/prefers-reduced-transparency: reduce\) \{\s*:root \{[^}]*--glass-blur: none/);
  });
});
