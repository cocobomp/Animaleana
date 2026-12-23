// Vignettes du choix de personnage : node portraits.mjs <planche.png> <colonnes> <côté d'une case> (GT : voir build.sh).
// La planche : les dix personnages de PEOPLE dans l'écran du personnage (cadrage visage, trois quarts), sur fond clair. Chaque
// tête est repérée (premiers pixels qui tranchent sur le fond) et recadrée à la même hauteur, puis rangée en WebP dans
// src/ui/avatarPortraits.js.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const sharp = createRequire(join(process.env.GT ?? process.cwd(), 'node_modules', 'index.js'))('sharp');
const PEOPLE = ['ado_fille1', 'ado_garcon1', 'ado_fille2', 'ado_garcon2', 'ado_fille3', 'ado_garcon3', 'fille1', 'fille2', 'garcon1', 'garcon2'];
const SIZE = 128;
const QUALITY = 78;
const ABOVE = 0.07; // marge au-dessus des cheveux, en part du cadre
const FRAME = 0.6; // cadre, en part de la case
const CONTRAST = 40; // écart au fond (sur 255) d'un pixel du personnage
const HEAD = 0.28; // hauteur (part de la case) où la tête est centrée

const [file, cols, side] = process.argv.slice(2).map((v, i) => (i ? Number(v) : v));

async function headOf(cell) {
  const { data, info } = await sharp(cell).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = (x, y) => {
    const i = (y * info.width + x) * info.channels;
    const back = y * info.width * info.channels;
    return Math.abs(data[i] - data[back]) + Math.abs(data[i + 1] - data[back + 1]) + Math.abs(data[i + 2] - data[back + 2]) > CONTRAST;
  };
  let top = -1;
  let [left, right] = [side, 0];
  for (let y = 0; y < side && (top < 0 || y < top + side * HEAD); y++) {
    for (let x = 1; x < side; x++) {
      if (!seen(x, y)) continue;
      if (top < 0) top = y;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  return { x: (left + right) / 2, top };
}

const lines = [];
for (const [i, id] of PEOPLE.entries()) {
  const cell = await sharp(file).extract({ left: (i % cols) * side, top: Math.floor(i / cols) * side, width: side, height: side }).png().toBuffer();
  const head = await headOf(cell);
  const width = Math.round(side * FRAME);
  const at = (v) => Math.round(Math.min(side - width, Math.max(0, v)));
  const image = await sharp(cell).extract({ left: at(head.x - width / 2), top: at(head.top - width * ABOVE), width, height: width })
    .resize(SIZE, SIZE).webp({ quality: QUALITY, effort: 6 }).toBuffer();
  lines.push(`  ${id}: 'data:image/webp;base64,${image.toString('base64')}',`);
}
writeFileSync(new URL('../../src/ui/avatarPortraits.js', import.meta.url), `// Portraits de l'écran du personnage : rendus du jeu (modèles human_*.glb, MIT), WebP 128 px (tools/personnage-reel/portraits.mjs),
// inclus ici pour être là tout de suite, hors ligne et dans la version à emporter.
export const PORTRAITS = {
${lines.join('\n')}
};
`);
