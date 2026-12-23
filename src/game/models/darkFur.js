// Relief des robes sombres. Un poil noir ne rend presque rien de la lumière qui l'éclaire (2 à 4 %) : ce qui dessine un
// animal noir, ce sont les reflets du ciel et du soleil le long de ses poils, et la lisière claire où l'on voit les poils
// de profil. Sans eux, un labrador ou une vache noirs ne sont que des ombres chinoises.
// Des morceaux de shader, branchés dans la robe de chaque espèce et dans les mèches (furCardShader.js).

/** Réglages (testés : tests/darkFur.test.js). */
export const DARK_FUR = {
  black: 0.015, // clarté (linéaire) d'une robe en dessous de laquelle elle est toute sombre…
  light: 0.075, // …et au-dessus de laquelle rien ne change
  lift: 0.009, // clarté ajoutée à un poil noir (le noir pur n'existe pas dans un pelage)
  sky: 0.06, // part du ciel renvoyée par les poils vus de face
  rim: 0.12, // … et en plus quand on les voit de profil
  sun: 0.065, // force de la bande de soleil
  sharp: 44, // finesse de cette bande : sa partie nette
  broad: 9, // … et sa partie large
  neutral: 0.55, // part de gris dans le reflet du ciel (bleu, il virait au bleu marine)
  far: 0.4, // ce qui reste de tout ça de loin
  farFrom: 4, // m : distance où les poils commencent à se fondre
  farTo: 8, // m : distance où on ne les voit plus un à un
};

const f = (x) => Number(x).toFixed(4);
const LUM = 'vec3( 0.2126, 0.7152, 0.0722 )';
const GREY = 'vec3( 0.3333 )';

/** Fonctions à déclarer dans la matière (après vViewPosition) : part sombre d'une couleur, et cette couleur relevée. */
export const DARK_FUR_F = /* glsl */ `
// (1 : noir ou gris ; un brun foncé — chien chocolat, cheval bai brun — garde sa couleur : 0,35)
float furNeutral( vec3 c ) {
  float hi = max( c.r, max( c.g, c.b ) );
  return 1.0 - 0.65 * smoothstep( 0.35, 0.75, ( hi - min( c.r, min( c.g, c.b ) ) ) / max( hi, 0.002 ) );
}
float furDark( vec3 c ) {
  return ( 1.0 - smoothstep( ${f(DARK_FUR.black)}, ${f(DARK_FUR.light)}, dot( c, ${LUM} ) ) ) * furNeutral( c );
}
// (de loin, on ne voit plus les poils un à un : leurs reflets se fondent, et le noir redevient noir)
float furNear() {
  return mix( 1.0, ${f(DARK_FUR.far)}, smoothstep( ${f(DARK_FUR.farFrom)}, ${f(DARK_FUR.farTo)}, vViewPosition.z ) );
}
vec3 furLift( vec3 c, float dark ) {
  return c + dark * ${f(DARK_FUR.lift)} * furNear() * ( 1.0 - smoothstep( 0.0, 0.03, dot( c, ${LUM} ) ) );
}`;

// Direction où se reflète le regard : le long d'un poil (cône de Kajiya-Kay, côté de la peau), ou une peau satinée.
const mirrorF = (along) => (along ? `vec3 dkT = normalize( ${along} );
  float dkTV = dot( dkT, dkV );
  vec3 dkR = normalize( normal * sqrt( max( 0.0, 1.0 - dkTV * dkTV ) ) - dkT * dkTV );` : 'vec3 dkR = normalize( normal + reflect( - dkV, normal ) );');

// Le soleil : une bande nette et une plus large en travers des poils (sleek : poil si ras qu'il brille comme une peau).
const sunF = ({ along, sleek, light }) => `
#if NUM_DIR_LIGHTS > 0
  vec3 dkH = normalize( directionalLights[ 0 ].direction + dkV );
  float dkNH = dot( normal, dkH );
  float dkS = 3.14 * max( 0.0, 1.0 - dkNH * dkNH );
  float dkBand = 0.65 * inversesqrt( 1.0 + ${f(DARK_FUR.sharp)} * dkS ) + 0.35 * inversesqrt( 1.0 + ${f(DARK_FUR.broad)} * dkS );
  ${along ? `float dkTH = dot( dkT, dkH );
  float dkA = max( 0.0, 1.0 - dkTH * dkTH );
  dkBand = mix( 0.65 * pow( dkA, ${f(DARK_FUR.sharp)} ) + 0.35 * pow( dkA, ${f(DARK_FUR.broad)} ), dkBand, ${sleek} );` : ''}
  // (la lumière reçue, ombres comprises : celle que rend la couleur du poil, sans cette couleur)
  vec3 dkSun = reflectedLight.directDiffuse / max( diffuseColor.rgb, vec3( 0.004 ) );
  dkSun = mix( dkSun, vec3( dot( dkSun, ${GREY} ) ), 0.6 ) * vec3( 0.97, 1.0, 1.05 );
  reflectedLight.directSpecular += dkSun * dkBand * ${f(DARK_FUR.sun)} * ${light};
#endif`;

/**
 * Reflets d'une robe sombre, à placer après #include <lights_fragment_end>. dark : part de robe sombre (expression GLSL,
 * furDark) ; along : sens du poil dans la vue (null : pas connu) ; sleek : 1, poil si ras qu'il brille comme une peau ;
 * strand : clarté du brin autour de 1 ; shade : lumière qui arrive au fond du pelage ; hasSun : false si la robe a déjà
 * sa bande de soleil.
 */
export function darkGlossF({ dark, along = null, sleek = '0.0', strand = '1.0', shade = '1.0', hasSun = true }) {
  const light = 'dkK';
  return /* glsl */ `
if ( ${dark} > 0.0 ) {
  float dkK = ${dark} * furNear() * ( ${strand} ) * ( ${shade} );
  vec3 dkV = normalize( vViewPosition );
  float dkEdge = 1.0 - clamp( dot( normal, dkV ), 0.0, 1.0 );
  ${mirrorF(along)}
  vec3 dkSky = radiance;
#if NUM_HEMI_LIGHTS > 0
  float dkUp = dot( dkR, hemisphereLights[ 0 ].direction ) * 0.5 + 0.5;
  dkSky += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, dkUp * dkUp ) * RECIPROCAL_PI;
  dkSky *= 0.25 + dkUp * dkUp;
#endif
  float dkGrey = dot( dkSky, ${GREY} );
  // (sous un grand ciel de neige, le noir reste noir)
  dkSky = mix( dkSky, vec3( dkGrey ), ${f(DARK_FUR.neutral)} ) / ( 1.0 + 1.2 * dkGrey );
  reflectedLight.indirectSpecular += dkSky * ( ${f(DARK_FUR.sky)} + ${f(DARK_FUR.rim)} * dkEdge * dkEdge * dkEdge ) * ${light};
  ${hasSun ? sunF({ along, sleek, light }) : ''}
}`;
}
