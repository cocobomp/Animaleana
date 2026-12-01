// Les icônes de l'appli et des stores : tailles et formats exigés par Apple, Google et les navigateurs.
// (Toutes, sauf les 3 sources de assets/, sont fabriquées par tools/icone/generer.py ; voir docs/APPLI.md.)
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';

const root = resolve(__dirname, '..');
const read = (p) => readFileSync(resolve(root, p));
// En-tête PNG : signature, puis le bloc IHDR (largeur, hauteur, profondeur, type de couleur).
const png = (p) => {
  const b = read(p);
  expect(b.subarray(0, 8).toString('hex'), p).toBe('89504e470d0a1a0a');
  expect(b.subarray(12, 16).toString('latin1'), p).toBe('IHDR');
  const color = { 0: 'gris', 2: 'RGB', 3: 'palette', 4: 'gris+alpha', 6: 'RGBA' }[b[25]];
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), depth: b[24], color };
};
// Les pixels d'un PNG 8 bits RGB ou RGBA non entrelacé (ceux que fabrique le script) : [r, g, b, a] par pixel.
const pixels = (p) => {
  const b = read(p); const { w, h, depth, color } = png(p);
  expect(depth, p).toBe(8); expect(['RGB', 'RGBA'], p).toContain(color); expect(b[28], p).toBe(0);
  const idat = []; let o = 8;
  while (o < b.length) {
    const len = b.readUInt32BE(o); const type = b.subarray(o + 4, o + 8).toString('latin1');
    if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)); const bpp = color === 'RGBA' ? 4 : 3; const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const src = y * (stride + 1) + 1; const row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[row + x - bpp] : 0; const up = y ? out[row - stride + x] : 0;
      const c = y && x >= bpp ? out[row - stride + x - bpp] : 0;
      const pa = Math.abs(up - c); const pb = Math.abs(a - c); const pc = Math.abs(a + up - 2 * c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      out[row + x] = (raw[src + x] + pred) & 255;
    }
  }
  return { w, h, at: (x, y) => { const i = y * stride + x * bpp; return [out[i], out[i + 1], out[i + 2], bpp === 4 ? out[i + 3] : 255]; } };
};
const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };

describe('icônes de l\'appli', () => {
  it('les 3 images sources de assets/ (1024 px)', () => {
    expect(png('assets/icon-only.png')).toMatchObject({ w: 1024, h: 1024, color: 'RGB' });
    expect(png('assets/icon-foreground.png')).toMatchObject({ w: 1024, h: 1024, color: 'RGBA' });
    expect(png('assets/icon-background.png')).toMatchObject({ w: 1024, h: 1024, color: 'RGB' });
  });

  it('iOS : une icône 1024 sans canal alpha (l\'App Store refuse la transparence), déclarée dans le catalogue', () => {
    const dir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
    expect(png(`${dir}/AppIcon-512@2x.png`)).toMatchObject({ w: 1024, h: 1024, depth: 8, color: 'RGB' });
    const contents = JSON.parse(read(`${dir}/Contents.json`).toString());
    expect(contents.images.map((i) => i.filename)).toContain('AppIcon-512@2x.png');
  });

  it('Android : icônes de chaque densité, adaptative (premier plan transparent, fond opaque)', () => {
    for (const [d, [legacy, adaptive]] of Object.entries(DENSITIES)) {
      expect(png(`${RES}/mipmap-${d}/ic_launcher.png`)).toMatchObject({ w: legacy, h: legacy, color: 'RGBA' });
      expect(png(`${RES}/mipmap-${d}/ic_launcher_round.png`)).toMatchObject({ w: legacy, h: legacy, color: 'RGBA' });
      expect(png(`${RES}/mipmap-${d}/ic_launcher_foreground.png`)).toMatchObject({ w: adaptive, h: adaptive, color: 'RGBA' });
      expect(png(`${RES}/mipmap-${d}/ic_launcher_background.png`)).toMatchObject({ w: adaptive, h: adaptive, color: 'RGB' });
    }
    for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
      const xml = read(`${RES}/mipmap-anydpi-v26/${f}`).toString();
      expect(xml).toContain('@mipmap/ic_launcher_background');
      expect(xml).toContain('@mipmap/ic_launcher_foreground');
    }
  });

  it('le site : icônes du manifeste et favicon', () => {
    expect(png('public/icon-192.png')).toMatchObject({ w: 192, h: 192 });
    expect(png('public/icon-512.png')).toMatchObject({ w: 512, h: 512 });
    expect(png('public/icon-maskable-512.png')).toMatchObject({ w: 512, h: 512, color: 'RGB' });
    // « maskable » : pleine jusqu'aux bords (le navigateur découpe lui-même), sans bande de couleur unie autour
    const m = pixels('public/icon-maskable-512.png');
    const corners = [[0, 0], [511, 0], [0, 511], [511, 511]].map(([x, y]) => m.at(x, y).slice(0, 3).join());
    expect(new Set(corners).size, 'les 4 coins ne sont pas un même fond uni').toBeGreaterThan(1);
    expect(png('public/apple-touch-icon.png')).toMatchObject({ w: 180, h: 180, color: 'RGB' });
    const manifest = JSON.parse(read('public/manifest.webmanifest').toString());
    for (const i of manifest.icons) {
      expect(existsSync(resolve(root, 'public', i.src)), i.src).toBe(true);
      expect(i.type, i.src).toBe('image/png');   // pas de SVG « toutes tailles » : il contient une image de 256 px
    }
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
    const svg = read('public/icon.svg').toString();
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toContain('data:image/jpeg;base64,');
    expect(svg.length).toBeLessThan(30_000);   // recopié dans la version en un seul fichier
  });

  it('Google Play : l\'icône de la fiche, 512 px en PNG 32 bits, carré plein, moins de 1 Mo', () => {
    expect(png('store/icone-512.png')).toMatchObject({ w: 512, h: 512, depth: 8, color: 'RGBA' });
    expect(read('store/icone-512.png').length).toBeLessThan(1024 * 1024);
    // Google Play arrondit lui-même : des coins transparents donneraient une icône arrondie deux fois
    const p = pixels('store/icone-512.png');
    for (let i = 0; i < 512; i += 7) {
      for (const [x, y] of [[i, 0], [i, 511], [0, i], [511, i], [i, i]]) expect(p.at(x, y)[3], `alpha en ${x},${y}`).toBe(255);
    }
  });

  it('iOS : l\'icône de l\'App Store est l\'icône source, pixel pour pixel', () => {
    const a = pixels('assets/icon-only.png'); const b = pixels('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
    for (let i = 0; i < 1024; i += 37) expect(b.at(i, (i * 7) % 1024)).toEqual(a.at(i, (i * 7) % 1024));
  });
});
