// Matière des crins du cheval réaliste : cartes et masse de la crinière, du toupet et de la queue, brosse, fanons (les
// cartes elles-mêmes sont faites dans horseReal.js, l'atlas de crins dans horseHairAtlas.js).

import * as THREE from 'three';
import { gfx, keepFrameAlpha } from '../gfx.js';
import { HAIR_CUT, HAIR_MASS, HAIR_TEX, hairTexture } from './horseHairAtlas.js';

export { HAIR_CUT, HAIR_MASS, HAIR_ROWS, HAIR_TEX, HAIR_V, hairMassPixels, hairMipLevels, hairStrandPixels, hairTexture } from './horseHairAtlas.js';

/** Couleur des crins la plus claire (linéaire) : au-delà, le soleil les brûle en blanc uni. */
export const HAIR_TOP = 0.6;
/**
 * Qualité basse : part de l'écart le long des crins comptée pour choisir le niveau réduit de la texture (1 : comme
 * d'habitude ; moins : choisi d'après le travers des mèches, qui restent lisibles au loin).
 */
export const HAIR_ALONG = 0.4;
/** Force du reflet du ciel le long des crins (× force du reflet du soleil, hHairSpec, et lumière du ciel). */
export const HAIR_SKY_SHEEN = 0.35;
/** Part gardée de la teinte de la lumière d'ambiance sur les crins (0 : grise). */
const HAIR_SKY_TINT = 0.4;
/** Part de la corde de la mèche (racine → point) dans la direction du reflet (0 : tangente propre de la carte). */
export const HAIR_CHORD = 0.9;
/** Écart des pointes par m/s² de rebond de l'allure (m, vers l'extérieur de la mèche). */
export const HAIR_BOUNCE = 0.003;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Reflet des crins (modèle de Kajiya-Kay) : le long d'une mèche, la lumière fait une bande claire en
 * travers, là où la direction du crin est perpendiculaire à la bissectrice lumière-regard ; décalée crin par
 * crin (canal G de la texture), elle se casse en mèches au lieu d'un aplat. Ajouté à chaque lumière directe
 * (ombre du soleil comprise) : RE_Direct de three.js est remplacé par RE_Direct_Hair, qui appelle l'éclairage
 * habituel puis ajoute le reflet. Qualité haute (HAIR_HQ) : second reflet plus large teinté par les crins et
 * relief du crin en travers (canal B). En contre-jour, la lumière traverse les mèches (pointes surtout).
 */
const HAIR_LIGHT = /* glsl */ `
#define HAIR_LIGHT_CAP 0.25
vec3 hHairT;
float hHairShift;
float hHairGlint;
float hHairFar;
void RE_Direct_Hair( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 L = directLight.direction;
  // (lampe du cavalier, à moins d'un mètre de la crinière : bien plus forte que le soleil, elle rendait blonds des crins
  // noirs ; plafonnée un peu au-dessus de lui)
  vec3 lightC = directLight.color / max( 1.0, max( directLight.color.r, max( directLight.color.g, directLight.color.b ) ) * HAIR_LIGHT_CAP );
  // (diffus un peu « enveloppant » : la lumière passe entre les crins ; pas de reflet GGX, qui faisait de la
  // crinière noire une plaque grise satinée — le reflet des crins est la bande de Kajiya-Kay)
  float wrapNL = saturate( ( dot( geometryNormal, L ) + 0.3 ) / 1.3 );
  reflectedLight.directDiffuse += wrapNL * lightC * BRDF_Lambert( material.diffuseColor );
  vec3 H = normalize( L + geometryViewDir );
  float lit = smoothstep( -0.25, 0.35, dot( geometryNormal, L ) );
  // (décalage étalé crin par crin et bande étroite : sur des crins parallèles (toupet couché, queue), un crin
  // sur cinq environ s'allume à la fois, pas toute la mèche)
  vec3 T1 = normalize( hHairT + geometryNormal * ( hHairShift * 0.9 - 0.05 ) );
  float t1 = dot( T1, H );
  // (racines plus mates : elles sont sous les autres crins ; un toupet couché, crins tous parallèles, ne
  // s'allume plus d'un bloc en gris)
  // (masse : bande plus large et plus douce — sur ses grandes surfaces, une bande étroite décalée crin par crin faisait
  // des zigzags de chrome ; la bande suit la courbe du rouleau, comme sur une vraie crinière)
  // (bande plus large mais cassée crin par crin, hHairGlint : des fils clairs dans une bande douce qui suit la courbe de la
  // mèche — avec une bande étroite et pleine, chaque ondulation des cartes s'allumait en tache de chrome, crins « mouillés »)
  vec3 spec = vec3( pow( max( 0.0, 1.0 - t1 * t1 ), mix( mix( 22.0, 16.0, vHairM ), 10.0, hHairFar ) ) * hHairSpec * 0.6 * ( 1.0 - 0.6 * hHairFar ) * hHairGlint * ( 0.35 + 0.65 * smoothstep( 0.0, 0.3, vHairF ) ) );
#ifdef HAIR_HQ
  vec3 T2 = normalize( hHairT + geometryNormal * ( hHairShift * 0.5 + 0.15 ) );
  float t2 = dot( T2, H );
  spec += material.diffuseColor * pow( max( 0.0, 1.0 - t2 * t2 ), 8.0 ) * hHairSpec * 2.2;
#endif
  // (masse : grandes surfaces lisses, le reflet y faisait des bandes de satin gris — plus discret)
  // (queue, sorte 2 : ses cartes ondulées s'allument par segments — sur une queue large et longue (cob, franches-montagnes),
  // tant de segments clairs la grisaient en qualité haute ; un peu plus discret)
  reflectedLight.directSpecular += lightC * spec * lit * ( 1.0 - 0.65 * hHairFore() ) * ( 1.0 - 0.45 * vHairM ) * ( 1.0 - 0.4 * hHairTail() );
  float back = pow( saturate( dot( geometryViewDir, - L ) ), 5.0 );
  reflectedLight.directDiffuse += lightC * material.diffuseColor * back * ( 0.2 + 0.7 * vHairF ) * hHairBack;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;

/**
 * Ombre du soleil adoucie sur les crins (qualité haute) : la lumière passe entre les crins et d'une mèche à l'autre.
 * Les cartes et la masse s'ombrent l'une l'autre par plaques nettes : sur une crinière grise ou blanche, des taches
 * vert sombre (la lumière du sol seule) au milieu des mèches de gauche. Ici, au plus 30 % du soleil retiré (sous les racines des cartes, la nappe restait tachée de sombre). (Si le
 * morceau de three.js change, il est gardé tel quel.)
 */
const SHADOW_CALL = 'vDirectionalShadowCoord[ i ] ) : 1.0;';
const HAIR_SHADOW = THREE.ShaderChunk.lights_fragment_begin.includes('? getShadow( directionalShadowMap[ i ]')
  && THREE.ShaderChunk.lights_fragment_begin.includes(SHADOW_CALL)
  ? THREE.ShaderChunk.lights_fragment_begin
    .replace('? getShadow( directionalShadowMap[ i ]', '? mix( 0.7, 1.0, getShadow( directionalShadowMap[ i ]')
    .replace(SHADOW_CALL, 'vDirectionalShadowCoord[ i ] ) ) : 1.0;')
  : '#include <lights_fragment_begin>';

/**
 * Ombre reçue par les crins, lue à HAIR_SHADOW_OUT (m) au-dessus d'eux : les cartes, à quelques millimètres l'une de l'autre,
 * se jetaient des plaques d'ombre aux bords droits ; l'ombre de l'encolure, d'un cavalier ou d'un toit reste.
 */
const HAIR_SHADOW_OUT = '0.04';
const HAIR_SHADOW_VERTEX = THREE.ShaderChunk.shadowmap_vertex
  .replace('directionalLightShadows[ i ].shadowNormalBias', `( directionalLightShadows[ i ].shadowNormalBias + ${HAIR_SHADOW_OUT} )`);

/**
 * Lumière d'ambiance des crins (ciel, sol, reflets de la scène) : elle passe entre les crins, qui la prennent donc plus d'en
 * haut que leur normale de volume ne le dit — le bas d'une crinière ou d'une queue claire à l'ombre se teintait de la couleur
 * du sol, vert mouillé.
 */
const HAIR_UP = 'normalize( geometryNormal + 0.7 * ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz )';
const HAIR_LIGHTS = HAIR_SHADOW.replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', `getHemisphereLightIrradiance( hemisphereLights[ i ], ${HAIR_UP} )`);
const HAIR_AMBIENT_MAPS = THREE.ShaderChunk.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', `getIBLIrradiance( ${HAIR_UP} )`);

/**
 * Bord des crins : avec la couverture par l'alpha (MSAA), l'alpha est étalé sur toute sa pente et mêlé d'une trame fine
 * au lieu d'être recoupé net au seuil (three.js) — les crins s'effacent en poils, plus de contour de papier découpé.
 */
const HAIR_ALPHA = /* glsl */ `
#ifdef ALPHA_TO_COVERAGE
{
  float hDith = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
  diffuseColor.a = smoothstep( 0.14, 0.82, diffuseColor.a + hDith * 0.22 );
  if ( diffuseColor.a < 0.06 ) discard;
}
#else
#include <alphatest_fragment>
#endif`;

/**
 * Couleur de crins (linéaire) pour la matière ou les sommets d'une carte : crins presque noirs à peine éclaircis
 * (le reflet suffit à faire lire les mèches) ; ton moyen de la texture (≈ 0,85) compensé pour les crins foncés ;
 * crins clairs (lavés, crème, gris) plafonnés à HAIR_TOP, sinon le soleil les brûle en blanc uni.
 */
export function hairColor(hex) {
  const c = hex?.isColor ? hex.clone() : new THREE.Color(hex);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (l < 0.03) c.lerp(new THREE.Color(0x4a4442), 0.12);
  c.multiplyScalar(1.15 - 0.3 * smooth(0.15, 0.5, l));
  const top = Math.max(c.r, c.g, c.b);
  if (top > HAIR_TOP) c.multiplyScalar(HAIR_TOP / top);
  // (crins lavés, crème : le plafond et le ciel bleu les grisaient ; un peu plus chauds)
  if (l > 0.5 && c.b < c.r * 0.85) {
    c.g *= 0.95;
    c.b *= 0.9;
  }
  return c;
}

/** Mèches fines du bas de la crinière et du toupet : par mètre en travers (deux tailles), longueur de leur pointe, ombre entre elles. */
const LOCKS = { wide: 38, fine: 118, point: 0.3, shade: 0.24 };

/**
 * hHairSplit(couleur) : la crinière et le toupet se séparent vers le bas en mèches pointues, de longueurs inégales (avant :
 * un bas en dents de scie larges) ; un peu d'ombre entre elles. Fondu quand une mèche tient en un ou deux pixels.
 */
const HAIR_LOCKS = /* glsl */ `
uniform float hHairLock;
float hHairPoint( float x, float along, float least ) {
  float edge = abs( fract( x ) - 0.5 ) * 2.0;
  float len = least + ( 1.04 - least ) * fract( sin( floor( x ) * 91.7 ) * 4375.5 );
  return 1.0 - smoothstep( 0.0, 0.05, along - len + ${LOCKS.point.toFixed(2)} * edge * edge );
}
void hHairSplit( inout vec4 color ) {
  if ( vHairK > 1.5 ) return;
  float x = mix( vHairP.z, vHairP.x, step( 0.5, vHairK ) );
  float near = hHairLock * ( 1.0 - smoothstep( 0.25, 0.7, fwidth( x ) * ${LOCKS.wide.toFixed(1)} ) );
  float cut = hHairPoint( x * ${LOCKS.wide.toFixed(1)}, vHairF, 0.74 ) * hHairPoint( x * ${LOCKS.fine.toFixed(1)} + 0.3, vHairF, 0.84 );
  color.a *= mix( 1.0, cut, near );
  float gap = pow( abs( fract( x * ${LOCKS.wide.toFixed(1)} ) - 0.5 ) * 2.0, 4.0 );
  color.rgb *= 1.0 - ${LOCKS.shade.toFixed(2)} * gap * near * smoothstep( 0.12, 0.5, vHairF );
}`;

/**
 * Matière des cartes de crins (une par cheval : sa couleur ; un seul programme pour tous). color : couleur des
 * crins (cartes partagées par la race, ton gris par sommet), ou null pour des cartes colorées par sommet
 * (brosse bicolore du Fjord, fanons de la couleur du bas de chaque membre). sway : uniform de l'ondulation
 * (vitesse du cheval, coup de queue). Normales « de volume » (vers l'extérieur de la crinière, de la queue),
 * pas retournées au dos d'un ruban ; ondulation des pointes au vent, vers l'extérieur (jamais dans le cou).
 */
/** Crins sans courbure (cartes sans ressorts : vignettes, autres modèles). */
const NO_DRAG = { tail: { value: new THREE.Vector3() }, mane: { value: new THREE.Vector3() }, up: { value: new THREE.Vector3(0, 1, 0) }, bounce: { value: new THREE.Vector2() } };

export function hairMaterial(color, sway, drag = NO_DRAG, coat = null) {
  const high = gfx.quality === 'high';
  // (cartes colorées par sommet : couleurs déjà plafonnées par hairColor ; la matière ne fait que compenser le
  // ton moyen de la texture)
  const c = color === null ? new THREE.Color(1, 1, 1) : hairColor(color);
  let l = color === null ? 0.5 : 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  // (crins clairs sur une robe aussi claire — gris, blanc — : un peu assombris, sinon le toupet et les mèches de gauche
  // disparaissaient au soleil sur le front et l'encolure blancs ; jamais sur une robe plus foncée, crins lavés compris.
  // Seulement le toupet et ce qui passe à gauche (dans le shader, hHairDark) : assombrie aussi, la nappe de droite et la
  // queue d'une crinière blanche se lisaient en gris moyen strié de sombre au lieu de blanc.)
  let dark = 0;
  if (coat !== null && color !== null) {
    const k = new THREE.Color(coat);
    const lc = 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b;
    dark = 0.22 * smooth(0.25, 0.45, l) * smooth(-0.1, 0.15, lc - l);
    l *= 1 - dark;
  }
  const a2c = gfx.msaa || high;
  const m = new THREE.MeshStandardMaterial({
    color: c, map: hairTexture(), alphaTest: HAIR_CUT, side: THREE.DoubleSide, roughness: 0.75, metalness: 0,
    alphaToCoverage: a2c, vertexColors: true,
  });
  // (sinon, au bord des crins, le fond de la page passait au travers en points clairs le long de chaque mèche)
  if (a2c) keepFrameAlpha(m);
  // (force du reflet : plus discret sur les crins clairs, qui ont déjà de la lumière)
  // (qualité basse : pas d'ombre du soleil, le reflet brillerait aussi du côté à l'ombre : plus discret)
  // (0,06 × soleil de 2,8 à 3,5, sur un crin sur cinq : des crins qui brillent sur du noir, pas un aplat gris)
  // (qualité basse : plus discret encore sur les crins foncés, qui restent noirs au lieu de griser)
  const spec = { value: (high ? 0.058 : 0.05) * (1 - 0.5 * Math.min(1, l * 2)) };
  // (crins foncés : les crins clairs de la texture un peu éclaircis, comme la lumière du ciel prise par chaque
  // crin — on lit les mèches même sans reflet, en qualité basse aussi)
  const lift = { value: 0.042 * (1 - smooth(0, 0.12, l)) };
  // (crins clairs : pas de lumière qui traverse les pointes en contre-jour — des « glaçons » translucides sur
  // une crinière blanche — et racines un peu plus sombres, sous les autres crins)
  const light = smooth(0.12, 0.4, l);
  const back = { value: 1 - 0.85 * light };
  // (crins clairs : creux entre les mèches et tons des crins moins écartés — sur une crinière grise ou blanche,
  // les creux sombres de la texture se lisaient en rainures et en dents)
  const contrast = { value: 1 - 0.35 * light };
  // (la masse, grandes surfaces : moins encore — sur une crinière claire, ses mèches de tons écartés faisaient des
  // plaques grises)
  const contrastM = { value: 1 - 0.5 * light };
  // (reflet du ciel : sur des normales « de volume », les 4 % d'un diélectrique faisaient de la crinière noire un
  // aplat gris satiné ; moins encore sur les crins foncés — le reflet des crins, c'est la bande de Kajiya-Kay)
  const sky = { value: 0.18 + 0.12 * light };
  const rootDark = { value: 0.06 + 0.04 * light };
  const hairDark = { value: dark };
  // (toupet rentré sous un bonnet ou un masque : ses mèches se replient vers leur racine, entre les oreilles)
  const tuck = { value: 0 };
  // (crinière tressée pour le concours de beauté : ses mèches rentrent dans les boutons de la crête, Beauty.js)
  const braid = { value: 0 };
  // (crinière en brosse du Fjord et des poulains, colorée par sommet : pas de mèches à séparer, sinon un peigne)
  const lock = { value: color === null ? 0 : 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.hHairLock = lock;
    sh.uniforms.hairBraid = braid;
    sh.uniforms.hairTuck = tuck;
    sh.uniforms.hHairBack = back;
    sh.uniforms.hHairRoot = rootDark;
    sh.uniforms.hHairContrast = contrast;
    sh.uniforms.hHairContrastM = contrastM;
    sh.uniforms.hHairDark = hairDark;
    sh.uniforms.hHairSky = sky;
    sh.uniforms.hairTime = gfx.time;
    sh.uniforms.hairWind = gfx.wind;
    sh.uniforms.hairSway = sway;
    sh.uniforms.hairDragT = drag.tail;
    sh.uniforms.hairDragM = drag.mane;
    sh.uniforms.hairUpT = drag.up;
    sh.uniforms.hairBounce = drag.bounce ?? NO_DRAG.bounce;
    sh.uniforms.hHairSpec = spec;
    sh.uniforms.hHairLift = lift;
    const def = (high ? '#define HAIR_HQ\n' : '') + `#define HAIR_ALONG ${HAIR_ALONG.toFixed(3)}\n#define HAIR_SKY_SHEEN ${HAIR_SKY_SHEEN.toFixed(3)}\n#define HAIR_SKY_TINT ${HAIR_SKY_TINT.toFixed(2)}\n#define HAIR_CHORD ${HAIR_CHORD.toFixed(3)}\n#define HAIR_BOUNCE ${HAIR_BOUNCE.toFixed(4)}\n#define HAIR_TEX_W ${HAIR_TEX.w.toFixed(1)}\n#define HAIR_TEX_H ${(HAIR_TEX.h + HAIR_MASS.h).toFixed(1)}\n`;
    sh.vertexShader = def + sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float hairG;
attribute vec3 hairT;
attribute vec4 hairRoot;
uniform float hairTime;
uniform float hairWind;
uniform float hairSway;
uniform float hairBraid;
uniform float hairTuck;
uniform vec3 hairDragT;
uniform vec3 hairDragM;
uniform vec3 hairUpT;
uniform vec2 hairBounce;
varying vec3 vHairT;
varying float vHairF;
varying float vHairK;
varying float vHairM;
varying float vHairS;
varying vec3 vHairP;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
{
  // (direction du reflet : celle de la mèche lissée vers sa corde, de la racine au point — les cartes ondulent tous les
  // quelques centimètres, et leur tangente propre allumait chaque ondulation en tache de chrome ; ici le reflet suit la
  // chute de la mèche, cassé crin par crin par la texture)
  vec3 hT = normalize( hairT );
  vec3 hC = position - hairRoot.xyz;
  float hCl = length( hC );
  // (cartes de la crinière : chemin déjà lissé ; leur corde, qui part de la peau sous le rouleau, allumait leur départ en plaque)
  if ( hCl > 0.03 && hairRoot.w > 0.5 ) hT = normalize( mix( hT, hC / hCl, HAIR_CHORD * smoothstep( 0.03, 0.12, hCl ) ) );
#ifdef USE_SKINNING
  hT = ( skinMatrix * vec4( hT, 0.0 ) ).xyz;
#endif
  vHairT = normalize( mat3( modelViewMatrix ) * hT );
  vHairF = hairG;
  // (sorte de la mèche ; + 8 pour la masse : crinière, toupet ou queue « en volume »)
  vHairK = mod( hairRoot.w, 8.0 );
  vHairM = step( 7.5, hairRoot.w );
  // (tirage propre à chaque carte, d'après sa racine : décalage de son reflet)
  vHairS = fract( sin( dot( hairRoot.xyz, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
  // (place au repos : le reflet se décale aussi d'une hauteur à l'autre, voir hHairShift)
  vHairP = position;
}`)
      .replace('#include <shadowmap_vertex>', HAIR_SHADOW_VERTEX)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float hK = mod( hairRoot.w, 8.0 );
float hM = step( 7.5, hairRoot.w );
// (crinière et crête de la crinière : sortes 0 et 4 ; la masse de la crinière rentre toute dans les boutons)
if ( hK < 0.5 || hK > 3.5 ) transformed = mix( transformed, hairRoot.xyz + ( transformed - hairRoot.xyz ) * 0.12 * ( 1.0 - hM ), hairBraid );
// (toupet, sorte 1, et nuque, sorte 5 : rentrés sous un bonnet anti-mouches ou un masque, sa masse aussi)
if ( ( hK > 0.5 && hK < 1.5 ) || hK > 4.5 ) transformed = mix( transformed, hairRoot.xyz + ( transformed - hairRoot.xyz ) * 0.05, hairTuck );
{
  // Pointes qui ondulent au vent et quand le cheval court (racines immobiles) : une mèche bouge d'un bloc
  // (phase de sa racine), vers l'extérieur et d'avant en arrière ; la queue (hairRoot.w = 2) de côté aussi.
  // (la masse bouge à peine : les cartes posées dessus ondulent vers l'extérieur, jamais dedans)
  float hw = hairG * hairG * ( 0.4 + hairWind * 0.45 + hairSway ) * ( 1.0 - 0.75 * hM );
  float ph = hairTime * 2.1 + hairRoot.y * 6.0 + hairRoot.z * 4.0 - hairG * 1.6;
  transformed += normal * ( 0.5 + 0.5 * sin( ph ) ) * 0.012 * hw;
  transformed.z += cos( ph * 0.7 + 1.3 ) * 0.008 * hw;
  transformed.x += sin( ph ) * 0.012 * hw * step( 1.5, hK ) * step( hK, 3.5 );
  // (au trot et au galop, crinière et queue flottent à la cadence de la foulée : une onde de la racine vers la pointe,
  // décalée d'une mèche à l'autre, toujours vers l'extérieur ; la masse moins que les cartes posées dessus)
  float fl = hairG * hairG * max( 0.0, hairSway - 0.6 ) * ( step( hK, 0.5 ) + step( 1.5, hK ) * step( hK, 2.5 ) ) * ( 1.0 - 0.6 * hM );
  float ph2 = hairTime * 8.5 + hairRoot.z * 9.0 + hairRoot.x * 5.0 - hairG * 3.0;
  transformed += normal * ( 0.5 + 0.5 * sin( ph2 ) ) * 0.012 * fl;
  // (rebond de la foulée, RealHorseAnim.hairSprings : les mèches se soulèvent quand le corps retombe et retombent après lui,
  // la pointe en retard sur la racine — crinière, toupet un peu, queue ; la masse et une crinière tressée moins ou pas)
  float hbk = hK < 0.5 ? 1.0 - hairBraid : ( hK < 1.5 ? 0.35 * ( 1.0 - hairTuck ) : ( hK < 2.5 ? 0.6 : 0.0 ) );
  float hb = mix( hairBounce.x, hairBounce.y, hairG ) * hairG * hairG * hbk * ( 1.0 - 0.6 * hM );
  transformed += normal * clamp( hb, -3.0, 15.0 ) * HAIR_BOUNCE;
}
{
  // Courbure des mèches (horseReal.js, hairSprings) : queue (sorte 2) et crinière (0) traînées par la vitesse,
  // pointes de la queue en retard quand elle fouette. Écart en travers de la mèche (sa longueur ne change
  // presque pas), croissant de la racine à la pointe (hairG × distance à la racine : une courbe, pas un pli).
  // Jamais vers le bas (la queue ne traverse pas le sol) : hairUpT, le haut dans le repère de repos de la queue.
  bool tl = hK > 1.5 && hK < 2.5;
  vec3 dd = tl ? hairDragT : ( hK < 0.5 ? hairDragM * ( 1.0 - hairBraid ) : vec3( 0.0 ) );
  vec3 tt = hairT / max( length( hairT ), 1e-4 );
  vec3 dp = dd - tt * dot( dd, tt );
  vec3 up = tl ? hairUpT : vec3( 0.0, 1.0, 0.0 );
  dp -= up * min( 0.0, dot( dp, up ) );
  transformed += dp * hairG * length( transformed - hairRoot.xyz );
}`);
    sh.fragmentShader = def + sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float hHairSpec;
uniform float hHairLift;
uniform float hHairBack;
uniform float hHairRoot;
uniform float hHairContrast;
uniform float hHairContrastM;
uniform float hHairDark;
uniform float hHairSky;
varying vec3 vHairT;
varying float vHairF;
varying float vHairK;
varying float vHairM;
varying float vHairS;
varying vec3 vHairP;
// (toupet, sorte 1 : couché sur le front, face au ciel et au regard, ses crins tous parallèles s'allumaient en
// traits gris — reflet et éclaircissement des crins foncés réduits, il reste noir sur un cheval aux crins noirs)
// (les mèches de la nuque, sorte 5, comme lui : elles s'y mêlent entre les oreilles)
float hHairFore() { return step( 0.5, vHairK ) * step( vHairK, 1.5 ) + step( 4.5, vHairK ); }
float hHairTail() { return step( 1.5, vHairK ) * step( vHairK, 2.5 ); }
${HAIR_LOCKS}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
${HAIR_LIGHT}`)
      .replace('#include <lights_fragment_begin>', HAIR_LIGHTS)
      .replace('#include <lights_fragment_maps>', HAIR_AMBIENT_MAPS)
      // (reflet du ciel atténué : sur des normales « de volume » toutes tournées du même côté, les 4 % de
      // reflet d'un diélectrique faisaient de la crinière noire un aplat gris ; le reflet des crins, c'est
      // la bande de Kajiya-Kay)
      .replace('#include <lights_fragment_end>', `
{
  // (ciel bleu, surtout l'hiver : sa teinte à demi seulement — des crins noirs à l'ombre viraient au bleu marine)
  vec3 hLw = vec3( 0.2126, 0.7152, 0.0722 );
  irradiance = mix( vec3( dot( irradiance, hLw ) ), irradiance, HAIR_SKY_TINT );
  iblIrradiance = mix( vec3( dot( iblIrradiance, hLw ) ), iblIrradiance, HAIR_SKY_TINT );
}
#include <lights_fragment_end>
reflectedLight.indirectSpecular *= hHairSky;
{
  // Reflet du ciel le long des crins (Kajiya-Kay, lumière venue d'en haut) : sur des crins noirs à l'ombre (queue vue de
  // derrière, crinière du côté du box), une bande bleutée qui suit les mèches au lieu d'une silhouette noire unie ; cassée
  // crin par crin comme le reflet du soleil.
  vec3 hUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  vec3 hTs = normalize( hHairT + geometryNormal * ( hHairShift * 0.9 - 0.05 ) );
  // (sur un crin, le reflet d'un regard fait un cône autour du crin ; on prend sa direction la plus haute : le ciel s'y
  // voit d'autant plus qu'elle monte — crin vertical vu de côté : l'horizon, crin couché vers le regard : le ciel)
  vec3 hVt = hTs * dot( hTs, geometryViewDir );
  vec3 hUpP = hUp - hTs * dot( hTs, hUp );
  vec3 hRup = - hVt + length( geometryViewDir - hVt ) * hUpP / max( length( hUpP ), 1e-3 );
  float hSk = smoothstep( -0.5, 0.4, dot( hRup, hUp ) ) * smoothstep( -0.8, 0.3, dot( geometryNormal, hUp ) )
    * ( 0.45 + 0.55 * smoothstep( 0.0, 0.4, vHairF ) );
  reflectedLight.indirectSpecular += irradiance * hSk * hHairSpec * HAIR_SKY_SHEEN * hHairGlint * ( 1.0 - 0.6 * hHairFore() );
}`)
      .replace('#include <map_fragment>', `
#ifdef HAIR_HQ
vec4 hTex = texture2D( map, vMapUv );
#else
// (qualité basse, sans filtrage anisotrope : le niveau réduit de la texture se choisit sur le sens le plus serré, le
// long des crins — une mèche de 20 cm sur 15 pixels —, et le travers, où sont les mèches et leurs tons, fondait en
// aplat : au téléphone, des languettes et des pétales unis. Ici, choisi d'après le travers surtout : les mèches
// restent lisibles ; le long des crins, la texture change peu, sauf aux pointes.)
vec4 hTex = textureGrad( map, vMapUv, dFdx( vMapUv ) * vec2( HAIR_ALONG, 1.0 ), dFdy( vMapUv ) * vec2( HAIR_ALONG, 1.0 ) );
#endif
// (toupet : ses crins gardent leurs tons, même clairs et sur sa masse — sur un front blanc, un toupet clair sans
// contraste se lisait en triangle gris lisse)
hTex.r = min( 1.2, hTex.r * 1.36 );
hTex.r = mix( 0.82, hTex.r, mix( mix( hHairContrast, hHairContrastM, vHairM ), max( hHairContrast, mix( 0.6, 0.85, vHairM ) ), hHairFore() ) );
diffuseColor.rgb = diffuseColor.rgb * hTex.r + hHairLift * ( 1.0 - 0.6 * hHairFore() ) * max( 0.0, hTex.r - 0.62 );
// (masse : seulement au ras de la peau, le dessus du rouleau prend la lumière)
diffuseColor.rgb *= 1.0 - hHairRoot * ( 1.0 - 0.75 * hHairFore() ) * ( 1.0 - smoothstep( 0.0, mix( 0.35, 0.06, vHairM ), vHairF ) );
diffuseColor.a *= hTex.a;
hHairSplit( diffuseColor );
#ifndef HAIR_HQ
// (qualité basse : les derniers crins des cartes de la queue, les plus fins, effacés un peu plus tôt — choisis d'après le
// travers des crins (textureGrad), ils restaient au téléphone en deux ou trois points isolés sous la queue)
diffuseColor.a *= 1.0 - 0.5 * hHairTail() * ( 1.0 - vHairM ) * smoothstep( 0.8, 1.0, vHairF );
#endif
// (crins clairs sur robe claire : assombris là seulement où ils doivent se détacher du front et de l'encolure — le
// toupet, ce qui passe à gauche de la crête (+x au repos) —, pas la nappe de droite ni la queue)
// (le toupet un peu moins : ses crins, plus contrastés, se lisent déjà sur le front)
// (le toupet à peine : il se détache par ses mèches séparées et par son ombre sur le front — grisé, il se lisait en
// plaque pâle sur un front blanc)
diffuseColor.rgb *= 1.0 - hHairDark * max( 0.25 * hHairFore(), step( vHairK, 0.5 ) * smoothstep( 0.0, 0.03, vHairP.x ) );`)
      .replace('#include <alphatest_fragment>', HAIR_ALPHA)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
normal = normalize( vNormal );
hHairT = normalize( vHairT - normal * dot( vHairT, normal ) );
// (cartes : reflet décalé carte par carte — chaque mèche a sa bande claire à sa hauteur, on lit des mèches et non des
// lamelles alignées ; la masse garde le décalage de sa texture, crin par crin)
// (de loin — un pixel couvre plusieurs crins —, hFar : décalages d'une carte à l'autre adoucis, le reflet devient une
// bande douce sur la mèche au lieu d'un semis de taches claires, crins « mouillés »)
// (empreinte d'un pixel dans la texture, en texels : en travers des crins, et le long d'eux à moitié — le niveau réduit
// choisi par la carte graphique dépend des deux)
vec2 hFw = fwidth( vMapUv ) * vec2( HAIR_TEX_W, HAIR_TEX_H );
float hFar = smoothstep( 0.6, 2.0, max( hFw.y, 0.5 * hFw.x ) );
hHairFar = hFar;
hHairShift = ( hTex.g - 0.5 ) * 0.8 * ( 1.0 - 0.65 * vHairM ) * ( 1.0 - 0.6 * hFar ) + ( vHairS - 0.5 ) * 0.05 * ( 1.0 - vHairM ) * ( 1.0 - 0.6 * hFar );
{
  // (éclat propre à chaque crin, tiré de son décalage : un crin sur trois environ brille, les autres à peine ; fondu vers
  // la moyenne quand un pixel couvre plusieurs crins — pas de moiré au loin)
  float hG = 0.4 + 1.2 * smoothstep( 0.35, 0.9, fract( hTex.g * 2.0 + vHairS * 3.0 ) );
  hHairGlint = mix( hG, 0.75, 0.6 * hFar );
}
// (plus de décalage d'une hauteur à l'autre, d'après la place au repos : avec le reflet lissé le long de la mèche
// (HAIR_CHORD) et la bande plus large, il ne faisait plus que des rides claires en travers des crins, une crinière
// « ondulée au fer » ; les rectangles gris qu'il évitait sur le couard ne reviennent pas)
#ifdef HAIR_HQ
// (relief du crin en travers : un bord tourné vers la lumière, l'autre à l'ombre)
normal = normalize( normal + cross( normal, hHairT ) * ( hTex.b - 0.5 ) * 0.7 );
#else
// (qualité basse : relief des mèches de la masse seulement — elle se lit en mèches bombées, pas en aplat)
// (moins sur les crins clairs : le côté à l'ombre de chaque mèche faisait des stries sombres sur une crinière blanche)
normal = normalize( normal + cross( normal, hHairT ) * ( hTex.b - 0.5 ) * 0.45 * vHairM * ( 0.4 + 0.6 * hHairContrastM ) );
#endif`);
  };
  m.customProgramCacheKey = () => `horsehair${high ? 'h' : 'l'}`;
  m.userData.hairSpec = spec;
  m.userData.hairBraid = braid;
  m.userData.hairTuck = tuck;
  m.userData.hairDark = hairDark;
  return m;
}
