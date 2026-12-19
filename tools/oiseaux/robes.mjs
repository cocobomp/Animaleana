// Couleurs des poules et du coq, retouchées dans la texture du GLB déjà compressé (la géométrie n'est pas touchée) :
//   node robes.mjs <blanche|rousse|coq> <entree.glb> <sortie.glb>
// À lancer une fois après pack.mjs (build.sh le fait), depuis un dossier où @gltf-transform et sharp sont installés.
// - blanche : plumes vraiment blanches (taches brunes et grandes ombres peintes aplanies, dessin des plumes gardé),
//   crête et barbillons rouges, bec et pattes jaunes ;
// - coq : faucilles et queue noires à reflet vert, camail et selle dorés, crête et barbillons rouge vif ;
// - rousse : crête et barbillons rouge vif, plumes inchangées.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [robe, entree, sortie] = process.argv.slice(2);
const WEBP = { quality: 86, effort: 6 };
const FLOU_OMBRES = 26; // (pixels, texture de 512 : plus large que les plumes, plus étroit que le corps)

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const melange = (a, b, t) => a + (b - a) * t;
const clarte = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Part de peau rouge d'un pixel (0 à 1) : rose ou rouge, pas le roux des plumes ; zone : là où elle peut être. */
const peau = (r, g, b, zone) => zone * lisse(1.25, 1.6, r / Math.max(0.02, g)) * lisse(0.75, 1.0, b / Math.max(0.02, g));
/** Rouge de crête à partir de la clarté du pixel. */
const ROUGE = [0.74, 0.085, 0.075];
const rougir = (px, l, t) => px.map((c, k) => melange(c, Math.min(1, ROUGE[k] * (0.35 + 1.25 * l)), t));

/** u, v : place dans la texture (origine en haut à gauche) ; l : clarté ; ombre : clarté moyenne autour. */
const ROBES = {
  blanche(px, { u, v, l, ombre }) {
    const [r, g, b] = px;
    // (les pointes de la queue, sur les bords, descendent un peu plus bas que le ventre)
    if (v > (Math.min(u, 1 - u) < 0.14 ? 0.785 : 0.765)) return px.map((c, k) => c * [1.5, 1.22, 0.62][k]); // (pattes et bec dépliés en bas)
    const tete = v < 0.2 ? 1 : 0;
    const rouge = peau(r, g, b, tete);
    const corne = tete * (1 - rouge) * lisse(1.5, 2.2, r / Math.max(0.02, b));
    const oeil = tete * (1 - lisse(0.08, 0.2, l));
    // (le dessin des plumes : écart à la clarté moyenne, adouci ; les grandes ombres et les taches s'effacent)
    const plume = 0.86 + Math.max(-0.2, Math.min(0.12, (l - ombre) * 0.5)) + 0.07 * (ombre - 0.6);
    const blanc = [plume, plume * 0.985, plume * 0.945];
    const bec = [l * 1.9, l * 1.45, l * 0.6];
    return rougir(blanc.map((c, k) => melange(melange(c, bec[k], corne), px[k], oeil)), l, rouge);
  },
  coq(px, { u, v, l, ombre }) {
    const [r, g, b] = px;
    const bord = Math.min(u, 1 - u);
    const barbillon = v < 0.13 && bord > 0.36 ? 1 : 0;
    const tete = v < 0.125 && bord < 0.17 ? 1 : 0;
    const rouge = Math.max(barbillon, peau(r, g, b, tete));
    // (faucilles : le bas des deux moitiés de corps, au-delà de la selle ; le ventre gris devient noir lui aussi)
    const queue = lisse(0.47, 0.56, v + (0.24 - bord) * 0.35) * (1 - lisse(0.2, 0.27, bord)) * (v < 0.87 ? 1 : 0);
    const ventre = v < 0.66 ? lisse(0.3, 0.36, bord) * lisse(0.24, 0.34, v) : 0;
    const noir = Math.max(queue, ventre * 0.9) * (1 - rouge);
    const detail = 0.035 + 0.55 * Math.max(0, l - ombre * 0.55);
    const reflet = [detail * 0.55, detail * 1.15, detail * 0.95];
    const plumage = v < 0.66 ? lisse(0.07, 0.14, v) : 0;
    const dore = [r * melange(1, 1.5, plumage), g * melange(1, 1.42, plumage), b * melange(1, 0.95, plumage)];
    return rougir(dore.map((c, k) => melange(c, reflet[k], noir)), l, rouge);
  },
  rousse(px, { v, l }) {
    return rougir(px, l, peau(px[0], px[1], px[2], v < 0.2 ? 1 : 0));
  },
};

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(entree);
const texture = doc.getRoot().listMaterials()[0].getBaseColorTexture();
const { data, info } = await sharp(texture.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const flou = await sharp(data, { raw: info }).greyscale().blur(FLOU_OMBRES).extractChannel(0).raw().toBuffer();
const peindre = ROBES[robe];
for (let i = 0; i < info.width * info.height; i++) {
  const px = [data[i * 3] / 255, data[i * 3 + 1] / 255, data[i * 3 + 2] / 255];
  const lieu = { u: (i % info.width) / info.width, v: Math.floor(i / info.width) / info.height, l: clarte(...px), ombre: flou[i] / 255 };
  peindre(px, lieu).forEach((c, k) => { data[i * 3 + k] = Math.round(255 * Math.min(1, Math.max(0, c))); });
}
texture.setImage(await sharp(data, { raw: info }).webp(WEBP).toBuffer());
await io.write(sortie, doc);
