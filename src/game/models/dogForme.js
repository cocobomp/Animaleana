// Têtes de race des chiens réalistes : écarts de forme par sommet, rangés dans les GLB (attributs _FORME_…), qui mènent
// la tête du shiba ou du jack russell sur celle d'un autre type de chien — retriever, chien courant, berger, chihuahua,
// bouledogue. Calculés dans Blender d'après des modèles libres (tools/chien/formes) ; mêmes triangles, mêmes UV, même
// squelette : rien de plus à dessiner, et la robe, qui se lit sur la position de repos, ne bouge pas.
import * as THREE from 'three';

const PREFIX = '_forme_';
const GLOBE_SHRINK = 0.35;

/** Mélange demandé par un gabarit : 'retriever:0.7 courant:0.3' → [['retriever', 0.7], ['courant', 0.3]]. */
export function parseForme(text) {
  return String(text || '').split(' ').filter(Boolean).map((part) => {
    const [name, share = '1'] = part.split(':');
    return [name, Number(share)];
  });
}

/** Part de la tête donnée par les formes (0 : celle du modèle, 1 : entièrement remodelée). */
export function formeShare(B) {
  return Math.min(1, parseForme(B.forme).reduce((sum, [, share]) => sum + share, 0));
}

/** Formes d'un GLB : écarts des sommets du pelage, en pas entiers (infos : pas, os, truffe, œil — extras de la scène). */
export function readFormes(geometry, infos) {
  const formes = {};
  for (const [name, info] of Object.entries(infos ?? {})) {
    const attribute = geometry.attributes[PREFIX + name];
    if (!attribute) continue;
    const offsets = new Int16Array(attribute.count * 3);
    for (let i = 0; i < attribute.count; i++) offsets.set([attribute.getX(i), attribute.getY(i), attribute.getZ(i)], i * 3);
    formes[name] = { ...info, offsets };
  }
  return formes;
}

/** Bout de la truffe d'une race au repos, avant sa taille de tête. */
export function formeNose(base, B) {
  const nose = base.land.nose.clone();
  for (const [name, share] of parseForme(B.forme)) {
    const forme = base.formes?.[name];
    if (forme) nose.add(new THREE.Vector3(...forme.truffe).multiplyScalar(share));
  }
  return nose;
}

/** Globes du jack (maillage à part) : chacun suit son orbite d'un bloc, agrandi ou réduit avec elle. */
function moveGlobes(base, forme, share, globes) {
  // (œil réduit : le globe un peu moins que l'orbite, sinon le fond se voyait entre la paupière et lui)
  const scale = 1 + (forme.oeil - 1) * share * (forme.oeil < 1 ? GLOBE_SHRINK : 1);
  for (const name of ['eyeL', 'eyeR']) {
    const c = base.heads[base.index.get(name)];
    const d = forme.os[name];
    for (let i = 0; i < globes.length; i += 3) {
      if (Math.sign(globes[i] - base.land.midX) !== Math.sign(c.x - base.land.midX)) continue;
      globes[i] = c.x + (globes[i] - c.x) * scale + d[0] * share;
      globes[i + 1] = c.y + (globes[i + 1] - c.y) * scale + d[1] * share;
      globes[i + 2] = c.z + (globes[i + 2] - c.z) * scale + d[2] * share;
    }
  }
}

/** Ajoute les formes du gabarit B aux sommets (P), aux articulations (H) et aux globes (EP, ou null), au repos. */
export function applyForme(base, B, { P, H, EP }) {
  for (const [name, share] of parseForme(B.forme)) {
    const forme = base.formes?.[name];
    if (!forme) continue;
    const k = share * forme.pas;
    for (let i = 0; i < P.length; i++) P[i] += forme.offsets[i] * k;
    for (const [bone, d] of Object.entries(forme.os)) {
      const joint = H[base.index.get(bone)];
      if (joint) joint.add(new THREE.Vector3(...d).multiplyScalar(share));
    }
    if (EP) moveGlobes(base, forme, share, EP);
  }
}

// Dessous du tronc du jack, au milieu (z, y au repos) : celui du modèle — un fourreau saillant, qui faisait une bosse
// pendante sous le ventre des petites races — et la ligne voulue, qui remonte en douceur du sternum à l'aine.
const BELLY = [
  [-0.3, 0.251, 0.251], [-0.26, 0.229, 0.236], [-0.22, 0.214, 0.226], [-0.2, 0.198, 0.22], [-0.18, 0.176, 0.214], [-0.16, 0.165, 0.208],
  [-0.12, 0.167, 0.197], [-0.08, 0.163, 0.188], [-0.04, 0.163, 0.181], [0, 0.171, 0.177], [0.04, 0.174, 0.176], [0.08, 0.178, 0.178],
];
const BELLY_SIDE = [0.045, 0.085];
const BELLY_RISE = 0.13;
// (pattes courtes : ventre un peu plus haut, sinon il touchait le sol au galop et couché)
const BELLY_SHORT = 0.05;

const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ventre des races du jack : bosse du dessous effacée (B : gabarit, P : sommets au repos). */
export function smoothBelly(base, B, P) {
  if (base.kind !== 'jack') return;
  for (let i = 0; i < P.length; i += 3) {
    const z = P[i + 2];
    const k = BELLY.findIndex((row) => z < row[0]);
    if (k < 1 || P[i + 1] < 0.15) continue;
    const [z0, from0, to0] = BELLY[k - 1];
    const [z1, from1, to1] = BELLY[k];
    const t = (z - z0) / (z1 - z0);
    const from = from0 + (from1 - from0) * t;
    const rise = to0 + (to1 - to0) * t - from + BELLY_SHORT * Math.max(0, 1 - B.legs) * ease(-0.28, -0.14, z) * (1 - ease(0, 0.08, z));
    const side = 1 - ease(BELLY_SIDE[0], BELLY_SIDE[1], Math.abs(P[i] - base.land.midX));
    P[i + 1] += rise * side * (1 - ease(0, BELLY_RISE, P[i + 1] - from));
  }
}
