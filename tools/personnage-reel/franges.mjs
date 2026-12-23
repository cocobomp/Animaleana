// Bords des mèches d'un ado : node franges.mjs <human_ado_x.glb> <sortie.glb> (une seule fois par fichier : lancé sur le GLB
// de meches.mjs ; GT : dossier où sont installés @gltf-transform, meshoptimizer et sharp).
// - bandes « étirées » : la source laisse, à côté de chaque mèche peinte, une marge remplie du dernier pixel étiré en
//   ligne ou en colonne. Sur une carte, elle faisait un ruban plat et uni (ado_garcon1 de profil) : rendue transparente ; dessous, les
//   boucles sont peintes sur la tête.
// - bords droits : une carte coupée net au milieu des cheveux dessinait un contour de papier découpé (frange
//   d'ado_fille2) : près du bord, seuls les cheveux clairs de la mèche restent, les creux entre eux s'ouvrent.
// Géométrie, os, relief et textures du corps et de la tête inchangés.
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.env.GT ?? process.cwd(), 'node_modules', 'index.js'));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');
const sharp = require('sharp');

const RUN = 12; // pixels de même couleur, de part et d'autre, le long d'une ligne ou d'une colonne étirée
const SAME = 4; // écart de clarté (sur 255) entre deux pixels étirés
const SMEAR = 0.62; // part de voisins étirés à partir de laquelle un pixel est effacé
const EDGE = 16; // largeur du bord où la mèche s'ouvre (pixels)
const LASH_MASK = 128; // masque B au-dessus : cils, gardés tels quels
const QUALITY = 90;

/** Moyenne glissante (carré de côté 2r + 1) d'une image à un canal. */
function blur(src, size, r) {
  const pass = (from, stride, step) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < size; line++) {
      let sum = 0;
      const at = (k) => from[line * stride + Math.min(size - 1, Math.max(0, k)) * step];
      for (let k = -r; k <= r; k++) sum += at(k);
      for (let k = 0; k < size; k++) {
        to[line * stride + k * step] = sum / (2 * r + 1);
        sum += at(k + r + 1) - at(k - r);
      }
    }
    return to;
  };
  return pass(pass(src, size, 1), 1, size);
}

/** Part de pixels étirés autour de chaque pixel. */
function smearOf(light, alpha, size) {
  const flat = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = y * size + x;
      if (alpha[p] < 128) continue;
      const run = (step, limit) => {
        let n = 0;
        for (const s of [-1, 1]) {
          for (let k = 1; k <= RUN; k++) {
            const q = p + s * k * step;
            if (q < 0 || q >= limit || alpha[q] < 128 || Math.abs(light[q] - light[p]) > SAME) break;
            n++;
          }
        }
        return n;
      };
      flat[p] = Math.max(run(1, size * size), run(size, size * size)) >= RUN ? 1 : 0;
    }
  }
  return blur(flat, size, 5);
}

const [source, target] = process.argv.slice(2);
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(source);
const hair = doc.getRoot().listMaterials().find((m) => m.getName() === 'hair');
const { data, info } = await sharp(hair.getBaseColorTexture().getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const mask = await sharp(hair.getOcclusionTexture().getImage()).removeAlpha().resize(info.width, info.width).raw().toBuffer();
const size = info.width;
const light = new Float32Array(size * size);
const alpha = new Float32Array(size * size);
for (let p = 0; p < size * size; p++) {
  light[p] = (data[p * 4] + data[p * 4 + 1] + data[p * 4 + 2]) / 3;
  alpha[p] = data[p * 4 + 3];
}
const smear = smearOf(light, alpha, size);
let erased = 0;
for (let p = 0; p < size * size; p++) {
  if (mask[p * 3 + 2] >= LASH_MASK) continue;
  const keep = 1 - Math.min(1, Math.max(0, (smear[p] - SMEAR + 0.15) / 0.3));
  if (alpha[p] > 128 && keep < 0.5) erased++;
  alpha[p] *= keep;
}
// (près du bord : le cheveu plus clair que ses voisins reste, le creux s'ouvre, d'autant plus qu'on approche du bord)
const cover = blur(alpha.map((a) => (a > 128 ? 1 : 0)), size, EDGE / 2);
const around = blur(light, size, 4);
for (let p = 0; p < size * size; p++) {
  if (mask[p * 3 + 2] >= LASH_MASK) continue;
  const inside = Math.min(1, Math.max(0, (cover[p] - 0.45) / 0.5));
  const strand = (light[p] - around[p]) / 28;
  data[p * 4 + 3] = Math.round(alpha[p] * Math.min(1, Math.max(0, inside * 1.8 - 0.25 + strand * (1 - inside))));
}
hair.getBaseColorTexture().setImage(await sharp(data, { raw: info }).webp({ quality: QUALITY, alphaQuality: QUALITY, effort: 6 }).toBuffer());
await io.write(target, doc);
console.log(`${target} : ${((100 * erased) / (size * size)).toFixed(1)} % de bandes étirées effacées`);
