// Pas de tableau écrit dans un programme de la carte graphique (« float[8](…) ») : les puces Mali le refusent, et l'objet n'est
// plus dessiné du tout. Vu le 24.12 sur un Galaxy A15 et un A16 : le cheval créé n'avait plus que ses crins.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../src');
const WRITTEN_ARRAY = /\b(?:float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?)\s*\[\s*\w*\s*\]\s*\(/;

describe('les programmes de la carte graphique', () => {
  it('le contrôle reconnaît un tableau écrit', () => {
    expect(WRITTEN_ARRAY.test('float gates[8] = float[8](1.0, 0.0);')).toBe(true);
    expect(WRITTEN_ARRAY.test('uniform vec4 mAt[8];')).toBe(false);
  });

  it('aucun tableau écrit dans src/', () => {
    const files = readdirSync(SRC, { recursive: true }).filter((file) => file.endsWith('.js'));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((file) => WRITTEN_ARRAY.test(readFileSync(join(SRC, file), 'utf8')))).toEqual([]);
  });
});
