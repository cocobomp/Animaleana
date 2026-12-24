// L'aperçu du lien partagé (index.html) : l'image annoncée existe, à la taille annoncée, et reste légère.
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SITE = 'https://lafermeamadichelle.web.app/';
const MAX_BYTES = 300_000; // (au-delà, WhatsApp n'affiche pas l'image)
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const meta = (name) => new RegExp(`<meta property="${name}" content="([^"]+)"`).exec(html)?.[1];

/** Largeur et hauteur d'un JPEG (le bloc SOF). */
function jpegSize(file) {
  const b = readFileSync(file);
  let i = 2;
  while (i < b.length) {
    const isFrame = b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3;
    if (isFrame) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

describe('🔗 l\'aperçu du lien du jeu', () => {
  it('une adresse entière, une image qui existe, à la bonne taille', () => {
    expect(meta('og:url')).toBe(SITE);
    expect(meta('og:image').startsWith(SITE)).toBe(true);
    const file = new URL(`../public/${meta('og:image').slice(SITE.length)}`, import.meta.url);
    expect(statSync(file).size).toBeLessThan(MAX_BYTES);
    expect(jpegSize(file)).toEqual({ w: Number(meta('og:image:width')), h: Number(meta('og:image:height')) });
  });
});
