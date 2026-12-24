// Fourrure en couches (« shells ») des animaux réalistes : chats (catReal.js), chiens (dogReal.js), lapins
// (rabbitReal.js), moutons et chèvres (sheepReal.js, goatReal.js). Les chevaux n'en ont pas (crins : horseHair.js).
//
// Chaque couche est une copie du pelage (même matière, même robe, même grain), poussée le long de la normale d'une
// fraction k de la longueur du poil à cet endroit, et percée en brins ronds : un brin par cellule de la position de
// repos (attribut cmpRest, varying vCmpPos), plus fin vers le bout, bord flou. Les couches sont mélangées (transparence,
// de la peau vers le bout des poils) : un halo doux sur la silhouette et un poil qui accroche la lumière de près, pas
// une neige de points durs. L'espèce donne, en GLSL, la longueur du poil de chaque sommet (len, en m) ; ce module fait
// le reste (poussée, retombée, sens du poil, brins) et compte les couches selon la qualité (furShellCount).
//
// Coût : une couche redessine le pelage réduit (version LOD) avec son shader complet ; d'où aucune couche en qualité
// basse, peu de couches dans les gros plans des soins sur un téléphone à l'écran fin, et toutes en qualité haute, de
// près seulement (FUR_SHELL_DIST).

import * as THREE from 'three';
import { gfx } from '../gfx.js';

/** Au-delà (m, ramené à la taille 1 de l'animal), les couches sont cachées : le poil ne s'y voit plus. */
export const FUR_SHELL_DIST = 6;
/** Couches en plus dans les gros plans des soins (qualité haute). */
export const FUR_CLOSE_EXTRA = 2;
/** Couches au plus dans les gros plans des soins en qualité moyenne. */
export const FUR_MEDIUM_MAX = 2;

/**
 * Niveau de fourrure de l'appareil : 'high' (qualité haute), 'medium' (qualité basse, mais un écran fin rendu avec
 * anticrénelage : gfx.msaa, voir pixelBudget.js) ou 'low'.
 */
export function furTier(quality = gfx.quality, msaa = gfx.msaa) {
  if (quality === 'high') return 'high';
  return msaa ? 'medium' : 'low';
}

/**
 * Nombre de couches d'un pelage qui en demande n (race) : n en qualité haute (+FUR_CLOSE_EXTRA en gros plan), au plus
 * FUR_MEDIUM_MAX en qualité moyenne et en gros plan seulement, aucune sinon. Pure (testée en node).
 */
export function furShellCount(n, { tier = furTier(), closeUp = false } = {}) {
  const base = Math.max(0, Math.round(n || 0));
  if (!base) return 0;
  if (tier === 'high') return base + (closeUp ? FUR_CLOSE_EXTRA : 0);
  if (tier === 'medium' && closeUp) return Math.min(FUR_MEDIUM_MAX, base);
  return 0;
}

/**
 * Part du poil des couches gardée par une coupe du salon (setCut des modèles : trunk, poussée du tronc par le shader,
 * négative pour une coupe courte ; f, poil de la race) : 1 sans coupe, au moins 0,2 (coupe rase), au plus 1,3.
 */
export function furShellCut(trunk, f) {
  return Math.min(1.3, Math.max(0.2, 1 + (trunk ?? 0) / Math.max(1e-4, f)));
}

const SHELL_HEAD_V = /* glsl */ `
uniform float cShellK;
uniform vec4 cShellBend;
varying float vShellLen;`;

const SHELL_HEAD_F = /* glsl */ `
uniform float cShellK;
uniform float cShellCell;
uniform vec4 cShellStyle;
varying float vShellLen;
float shHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}`;

/**
 * Poussée d'une couche (après lenCode, qui donne float len, en m) : le long de la normale (déformée par les os), le
 * poil long retombe un peu (cShellBend.w : les couches extérieures descendent) et se couche dans le sens du poil
 * (cShellBend.xyz, repère de repos : vers la queue et vers le bas chez le chien, tourné par les os).
 */
const shellPushV = (lenCode) => /* glsl */ `
{
  float len = 0.0;
  ${lenCode}
  len = max(len, 0.0);
  vShellLen = len;
  float shK = len * cShellK;
  vec3 shN = objectNormal / max(1e-6, length(objectNormal));
  transformed += shN * shK;
  transformed.y -= shK * cShellK * cShellBend.w;
  if (cShellBend.x != 0.0 || cShellBend.y != 0.0 || cShellBend.z != 0.0) {
    vec3 shComb = cShellBend.xyz;
    #ifdef USE_SKINNING
      shComb = (skinMatrix * vec4(shComb, 0.0)).xyz;
    #endif
    shComb -= shN * dot(shComb, shN);
    transformed += shComb * shK * cShellK;
  }
}`;

/**
 * Brins (cShellCell par mètre du repère de repos ; leur rayon diminue vers le bout), couverture plus faible vers le
 * bout, rien là où le poil est trop court ; keepCode peut réduire float shCov (truffe, yeux). cShellStyle : x, chaque
 * brin d'une teinte un peu à lui ; y, bouts des poils éclaircis (reflet) ; z, brins groupés en mèches (taille des
 * mèches, en cellules : 0 sans).
 */
const shellStrandF = (pos) => /* glsl */ `
float shCov = 0.0;
float shTint = 0.0;
{
  vec3 g = ${pos} * cShellCell;
  if (cShellStyle.z > 0.0) {
    vec3 lock = floor(g / cShellStyle.z);
    g += (vec3(shHash(lock), shHash(lock + 5.3), shHash(lock + 9.1)) - 0.5) * 0.35;
  }
  vec3 cell = floor(g);
  vec3 f = fract(g) - 0.5 - (vec3(shHash(cell), shHash(cell + 7.1), shHash(cell + 3.3)) - 0.5) * 0.4;
  float h = shHash(cell + 11.0);
  float r = 0.52 * pow(max(0.0, 1.0 - cShellK), 0.5) * (0.6 + 0.4 * h);
  float aa = max(0.12, length(fwidth(g)) * 0.9);
  shCov = (1.0 - smoothstep(r - aa, r + aa, length(f))) * smoothstep(cShellK * 0.5 - 0.1, cShellK * 0.5 + 0.1, h);
  shCov *= smoothstep(0.0012, 0.003, vShellLen) * (0.95 - 0.45 * cShellK);
  // (entre les brins, rien à peindre : écarté avant la robe et l'éclairage, l'essentiel du coût d'une couche)
  if (shCov < 0.02) discard;
  shTint = shHash(cell + 5.7) - 0.5;
}`;

/** Le brin, une fois la robe peinte : endroits sans poil (keepCode), teinte propre et bout plus clair. */
const shellColorF = (keepCode) => /* glsl */ `
{
  ${keepCode}
  if (shCov < 0.02) discard;
  diffuseColor.a = shCov;
  diffuseColor.rgb *= 0.82 + 0.24 * cShellK;
  diffuseColor.rgb *= 1.0 + cShellStyle.x * shTint + cShellStyle.y * cShellK * cShellK;
}`;

/**
 * Matière d'une couche de poil (k de 0 à 1, de la peau au bout des poils) : un clone de coatMat (sa robe, son grain,
 * ses uniformes), sans carte de normales ni d'occlusion, poussé et percé en brins. opts :
 * - len : GLSL qui donne float len (m) à chaque sommet (attributs et uniformes du shader du pelage) ;
 * - anchor : texte du vertex shader du pelage (après sa retouche) derrière lequel pousser la couche
 *   ('#include <skinning_vertex>' : après les os, avant les poussées du pelage — embonpoint, collier, sol) ;
 * - cell (brins par m), bend ([x, y, z] sens du poil au repos, w retombée), style ([teinte, reflet des bouts, mèches]) ;
 * - keep : GLSL qui réduit float shCov au fragment ; uniforms : uniformes en plus (partagés entre les couches),
 *   déclarés au vertex shader par vertexHead ;
 * - keepNormalMap : garder la carte de normales du pelage (relief des mèches de la laine du mouton) ;
 * - keepAoMap : garder la texture de l'emplacement d'occlusion (masque de la robe de la vache, cowCoat.js) ;
 * - pos : varying de la position de repos au fragment (vCmpPos : chats, chiens, lapins ; vSRest : mouton…) ;
 * - define : nom défini en tête du fragment shader (la robe peut y sauter des détails) ;
 * - key : clé du programme (les couches d'un animal ne diffèrent que par leurs uniformes) ; une fonction si elle dépend de
 *   la robe (coatTrim.js).
 * Couches dessinées après les objets opaques, dans l'ordre (renderOrder croissant, voir FurShells).
 */
export function furShellMaterial(coatMat, opts) {
  const { k, len, anchor = '#include <skinning_vertex>', cell = 520, keep = '', uniforms = {}, key } = opts;
  const bend = opts.bend ?? [0, 0, 0, 0.35];
  const style = opts.style ?? [0, 0, 0];
  const vertexHead = opts.vertexHead ?? '';
  const pos = opts.pos ?? 'vCmpPos';
  const mat = coatMat.clone();
  if (!opts.keepNormalMap) mat.normalMap = null;
  // (la vache lit le masque de sa robe dans l'emplacement d'occlusion : keepAoMap le garde)
  if (!opts.keepAoMap) mat.aoMap = null;
  const coatCompile = coatMat.onBeforeCompile;
  const own = {
    ...uniforms,
    cShellK: { value: k },
    cShellCell: { value: cell },
    cShellBend: { value: new THREE.Vector4(...bend) },
    cShellStyle: { value: new THREE.Vector4(style[0] ?? 0, style[1] ?? 0, style[2] ?? 0, 0) },
  };
  mat.onBeforeCompile = (sh, r) => {
    coatCompile.call(coatMat, sh, r);
    Object.assign(sh.uniforms, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SHELL_HEAD_V}\n${vertexHead}`)
      .replace(anchor, `${anchor}\n${shellPushV(len)}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHELL_HEAD_F}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${shellStrandF(pos)}`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${shellColorF(keep)}`);
    // (define : détails de la robe inutiles sur un brin, voir catCoat.js)
    if (opts.define) sh.fragmentShader = `#define ${opts.define}\n${sh.fragmentShader}`;
  };
  mat.customProgramCacheKey = typeof key === 'function' ? key : () => key;
  mat.side = THREE.FrontSide;
  // (le contour en brins du pelage, farCoat.js, n'est pas pour une couche : elle est translucide)
  mat.alphaToCoverage = false;
  mat.blending = THREE.NormalBlending;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.userData.furShell = true;
  return mat;
}

/**
 * Couches de poil d'un animal (de 0 à n, refaites à la demande) : geo, la version réduite du pelage ; make(geo, mat),
 * un maillage lié au squelette (PetMesh, DogMesh…) ; material(k), la matière de la couche k ; parent : où les poser ;
 * hb.meshes (boîte de l'animal) les suit. setCount(n) ; setNear(bool) : cachées au loin ; setShown(bool) : cachées
 * (version réduite, coupe rase) ; dispose().
 */
export class FurShells {
  constructor({ geo, make, material, parent, hb = null, order = 1 }) {
    Object.assign(this, { geo, make, material, parent, hb, order });
    this.meshes = [];
    this.near = true;
    this.shown = true;
  }

  get count() {
    return this.meshes.length;
  }

  setCount(n) {
    if (n === this.meshes.length) return;
    this.clear();
    for (let i = 1; i <= n; i++) {
      const m = this.make(this.geo, this.material(i / n));
      m.castShadow = false;
      m.receiveShadow = true;
      m.renderOrder = this.order + i; // (de la peau vers le bout des poils)
      m.userData.shells = true;
      m.visible = this.near && this.shown;
      this.parent.add(m);
      this.hb?.meshes.push(m);
      this.meshes.push(m);
    }
  }

  setNear(on) {
    if (on === this.near) return;
    this.near = on;
    this.sync();
  }

  setShown(on) {
    if (on === this.shown) return;
    this.shown = on;
    this.sync();
  }

  sync() {
    for (const m of this.meshes) m.visible = this.near && this.shown;
  }

  clear() {
    for (const m of this.meshes) {
      this.parent.remove(m);
      m.material.dispose();
      if (this.hb) {
        const i = this.hb.meshes.indexOf(m);
        if (i >= 0) this.hb.meshes.splice(i, 1);
      }
    }
    this.meshes = [];
  }

  dispose() {
    this.clear();
  }
}

/** Uniformes du poil en couches d'un animal (ajoutés à ceux de sa robe) : longueurs (plan.len) et coupe du salon. */
export function makeFurUniforms(plan) {
  return {
    cShellLen: { value: new THREE.Vector4(...plan.len) },
    cShellCut: { value: 1 },
  };
}

/**
 * Couches de poil d'un animal : geo (pelage réduit), coatMat (sa matière), uniforms (robe, repères et
 * makeFurUniforms), plan ({ n, cell, bend, style }), make (maillage lié au squelette), parent, hb ; len et keep (GLSL
 * de l'espèce, voir furShellMaterial ; cShellLen et cShellCut y sont déclarés), head (déclarations en plus au vertex
 * shader), pos (varying de la position de repos), key, keepNormalMap. Renvoie FurShells, avec le nombre de couches
 * de la qualité (hors gros plan).
 */
export function buildFurShells({ geo, coatMat, uniforms, plan, make, parent, hb, len, keep = '', head = '', pos, key, define, keepNormalMap = false, keepAoMap = false }) {
  const shells = new FurShells({
    geo, make, parent, hb,
    material: (k) => furShellMaterial(coatMat, {
      k, cell: plan.cell, bend: plan.bend, style: plan.style, len, keep, pos, key, define, keepNormalMap, keepAoMap,
      uniforms: { cShellLen: uniforms.cShellLen, cShellCut: uniforms.cShellCut },
      vertexHead: `uniform vec4 cShellLen;\nuniform float cShellCut;\n${head}`,
    }),
  });
  shells.setCount(furShellCount(plan.n));
  return shells;
}
