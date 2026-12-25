// Ce que la robe de loin (farBody.js) garde de chaque espèce, en plus de sa couleur, de son relief et de sa rugosité.
//
// sizes : largeurs (points) des quatre images d'une bête : shade, la clarté (l'œil voit les bords par elle) ; lean, le
//         relief ; tint, la teinte ; kept, la rugosité et le reste. 600 Ko au plus en tout.
// tall  : hauteur de ces images pour une largeur de 1 ; place : où un sommet s'y pose (attribut, deux nombres de 0 à 1).
// sharp : finesse de lecture (niveaux d'images réduites, -0.5 d'habitude) : des rayures d'un point de large veulent plus net.
// rest  : la position de repos (m) d'un point de peau, dans la robe calculée.
// keep  : trois valeurs de 0 à 1 que la lumière de l'espèce lit encore, telles que la robe calculée les connaît.
// read  : les variables de la robe, retrouvées depuis farK.yzw (keep).
// live  : ce qui dépend de l'œil, de la face vue, ou d'un grain plus fin que ces images : ces lignes de la robe calculée
//         restent calculées. painted : ce qu'il faut alors taire quand elle se peint ([texte, remplacement]).

import { PLACES_TALL } from './farBodyPlaces.js';

const NOTHING = '0.0';

/** Peau nue, corne, truffe ; poil presque noir ; bord duveteux. (Sous des mèches, ruUnder et cUnder : gros plans seulement.) */
const RUMINANT = {
  keep: ['ruBare', 'ruDark', 'fcEdge'],
  read: `ruBare = farK.y;
ruDark = farK.z;
ruFar = 1.0;
fcBody.x = 1.0 - ruBare;
fcEdge = farK.w;`,
  // (l'envers de la laine et des mèches, éclairé comme l'endroit voisin : farCoat.js)
  live: [/if \(!gl_FrontFacing && fcBody\.x \* fcEdge > [\d.]+\) \{[\s\S]*?\n  \}/],
};

export const FAR_KINDS = {
  // (les brins de poil du cheval ont leur propre texture, partagée : ils s'y relisent comme de près)
  horse: {
    rest: 'vHPos',
    sizes: { shade: 512, lean: 224, tint: 160, kept: 64 },
    keep: ['hBare', 'hDarkV', '(1.0 - 0.6 * hEarIn) * (1.0 - 0.75 * hShank)'],
    read: `hBare = farK.y;
hDarkV = farK.z;
hShank = (1.0 - farK.w) / 0.75;
hEarIn = 0.0;
hNook = 0.0;
hMuz = 0.0;
hAOt = texture2D(map, vMapUv).g;
hGrain = hCoatGrain(vHPos, normalize(vHNrm), vHHead, vHFlowR.y < -0.8 ? 1.0 : step(1.5, vHPart) * step(vHPart, 5.5), step(7.5, vHPart)) * (1.0 - hBare);
hStreak = hGrain.x * 0.9;
fcBody.x = 1.0 - hBare;`,
    live: [/\{\s*vec3 hAcross = [\s\S]*?\n\}/],
  },
  // (cils et franges : découpés dans la texture, comme de près)
  cow: {
    ...RUMINANT,
    rest: 'vCRest',
    sizes: { shade: 512, lean: 224, tint: 160, kept: 64 },
    read: `diffuseColor.a = texture2D(map, vMapUv).a;
#include <alphatest_fragment>
${RUMINANT.read}`,
  },
  // (barbiche : des mèches à jour vers le bas)
  goat: {
    ...RUMINANT,
    rest: 'vGRest',
    sizes: { shade: 384, lean: 256, tint: 128, kept: 64 },
    read: `if (vGPart.z > 0.5) {
  float strand = gNoise(vec3(vGRest.x * 210.0, vGRest.y * 9.0, vGRest.z * 210.0));
  if (strand < clamp((0.55 - vGRest.y) / 0.1, 0.0, 1.0) * 0.62 - 0.1) discard;
}
${RUMINANT.read}`,
  },
  // (les boucles de la laine ont leur propre texture, partagée : leur relief s'y relit comme de près)
  sheep: {
    ...RUMINANT,
    rest: 'vSRest',
    sizes: { shade: 512, lean: 224, tint: 96, kept: 64 },
    read: `${RUMINANT.read}
sWoolS = mix(0.8, 1.0, sTuft.z) * (1.0 + 0.35 * sWoolK.x) * fcEdge;
sWoolT = sWoolAt(vMapUv);`,
    live: [/mat3 sFrame = [^;]+;\s*normal = [^;]+;/, ...RUMINANT.live],
    painted: [['sWoolT.xy * sWoolS', 'sWoolT.xy * (farPaint.x > 0.5 ? 0.0 : sWoolS)']],
  },
  // (œil et truffe se partagent une valeur : l'œil au-dessus de 0,6 ; la lisière du poil dépend du regard)
  dog: {
    rest: 'vCmpPos',
    sizes: { shade: 384, lean: 192, tint: 128, kept: 64 },
    tall: PLACES_TALL,
    place: 'farUv',
    keep: ['cmpHairK', '0.5 + 0.8 * cmpStrand', 'max(cmpEyeK, 0.5 * cmpNoseK)'],
    read: `float cmpHairK = farK.y;
float hairK = cmpHairK;
float cmpStrand = (farK.z - 0.5) / 0.8;
float cmpEyeK = smoothstep(0.55, 0.85, farK.w);
float cmpNoseK = farK.w * 2.0 * (1.0 - cmpEyeK);
vec3 cmpHairDir = normalize(mix(HAIR_BODY, HAIR_LEG, smoothstep(0.4, 0.6, max(vCmpPart.w, vCmpPart.x))));`,
    live: [/float graze = [^;]+;/, /diffuseColor\.rgb \+= [^;]*graze \* graze[^;]*;/],
  },
  cat: {
    rest: 'vCmpPos',
    sizes: { shade: 384, lean: 128, tint: 128, kept: 48 },
    sharp: -1.5,
    keep: ['cmpStubK', NOTHING, NOTHING],
    read: 'float cmpStubK = farK.y;',
  },
  rabbit: {
    rest: 'vCmpPos',
    sizes: { shade: 320, lean: 128, tint: 128, kept: 48 },
    keep: ['cEarInK', NOTHING, NOTHING],
    read: 'cEarInK = farK.y;',
  },
};
