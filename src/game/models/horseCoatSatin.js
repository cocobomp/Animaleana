// Poil ras du cheval : reflet satiné couché dans le sens du poil, grain du poil de près, occlusion fine des muscles.
// Des morceaux de shader branchés dans la matière de la robe (horseCoat.js, coatMaterial).
//
// - Sens du poil (vHFlow) : vers l'arrière et un peu vers le bas sur le corps et l'encolure, vers le bas sur les
//   membres, vers le bout du nez sur la tête ; suit le squelette (matrice de skinning) quand le cheval bouge.
// - Reflet satiné (Kajiya-Kay, deux lobes : un fin et clair, un large et teinté de la robe) : la lumière directe
//   (soleil, lampes du box, ombres comprises) dessine des bandes brillantes en travers du poil qui suivent les
//   muscles, comme sur un cheval bien pansé ; à la place d'une tache ronde de plastique.
// - Grain du poil (qualité haute) : petit relief en traînées dans le sens du poil, seulement de près (fondu dès qu'un
//   pixel couvre plus d'un ou deux millimètres : pas de scintillement au loin).
// - Occlusion fine (vert de la carte de modelé, tools/cheval/relief.mjs) : creux des muscles et plis, sur la lumière
//   d'ambiance et les reflets (pas sur la couleur au soleil).

/** Réglages du reflet satiné (testés : tests/horseCoatSatin.test.js). */
export const SATIN = {
  sharp: 48, // exposant du lobe fin
  broad: 8, // exposant du lobe large
  sharpK: 0.07, // force du lobe fin (blanc chaud) : au soleil, il dessine l'épaule et l'encolure ; pas de la cire
  broadK: 0.045, // force du lobe large (teinté de la robe)
  shift: 0.12, // décalage des lobes le long de la normale (le poil est incliné sur la peau)
};

/** Grain du poil : fréquences (par mètre) en travers et le long du poil, relief (m) et distance de fondu. */
export const HAIR_GRAIN = { across: 1400, along: 160, depth: 0.0001, fade: 600 };

/** Occlusion fine : part appliquée à la lumière d'ambiance et aux reflets. */
export const FINE_AO = 0.9;

const f = (x) => Number(x).toFixed(4);

export const SATIN_VERTEX_PARS = /* glsl */ `
varying vec3 vHFlow;
varying vec3 vHFlowR;`;

/** Après defaultnormal_vertex : sens du poil au repos, tourné par le skinning, en repère de la caméra. */
export const SATIN_VERTEX = /* glsl */ `
{
  vec3 hFl = normalize( vec3( 0.0, -0.35, -1.0 ) );
#ifdef H_REAL
  // (continu d'un sommet à l'autre : avec le numéro de partie, le reflet se coupait en marches à la hanche et au coude)
  float hLegV = hLeg;
#else
  float hLegV = step( 1.5, hPart ) * step( hPart, 6.5 );
#endif
  hFl = normalize( mix( hFl, vec3( 0.0, -1.0, -0.08 ), hLegV ) );
#ifdef H_REAL
  hFl = normalize( mix( hFl, normalize( vec3( 0.0, -0.45, 1.0 ) ), hHead ) );
#else
  hFl = normalize( mix( hFl, normalize( vec3( 0.0, -0.45, 1.0 ) ), step( 0.5, hPart ) * step( hPart, 1.5 ) ) );
#endif
  vHFlowR = hFl;
#ifdef USE_SKINNING
  hFl = ( skinMatrix * vec4( hFl, 0.0 ) ).xyz;
#endif
  vHFlow = normalize( normalMatrix * hFl );
}`;

/**
 * Lumière directe de la robe : celle de three.js, plus le reflet satiné. Remplace RE_Direct (après
 * lights_physical_pars_fragment) : vaut pour le soleil et pour chaque lampe, ombres comprises.
 */
export const SATIN_DIRECT = /* glsl */ `
varying vec3 vHFlow;
varying vec3 vHFlowR;
float hAOt; // occlusion fine (1 = rien)
void RE_Direct_Horse( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float hNoL = saturate( dot( geometryNormal, directLight.direction ) );
  if ( hNoL <= 0.0 || hBare > 0.99 ) return;
  // (sens du poil posé sur la normale lissée du maillage, pas sur celle de la carte de relief : son repère tangent
  // change d'un triangle à l'autre, et le reflet étroit dessinait les facettes)
  vec3 hN = normalize( mix( normalize( vNormal ), geometryNormal, 0.35 ) );
  vec3 hT = vHFlow - hN * dot( vHFlow, hN );
  float hTl = length( hT );
  if ( hTl < 1e-3 ) return;
  hT /= hTl;
  vec3 hH = normalize( directLight.direction + geometryViewDir );
  float t1 = dot( normalize( hT + hN * ${f(SATIN.shift)} ), hH );
  float t2 = dot( normalize( hT - hN * ${f(SATIN.shift)} ), hH );
  float s1 = pow( sqrt( max( 0.0, 1.0 - t1 * t1 ) ), ${f(SATIN.sharp)} );
  float s2 = pow( sqrt( max( 0.0, 1.0 - t2 * t2 ) ), ${f(SATIN.broad)} );
  vec3 hC = material.diffuseColor / max( max( material.diffuseColor.r, material.diffuseColor.g ), max( material.diffuseColor.b, 0.03 ) );
  hC = mix( hC, vec3( 1.0, 0.97, 0.94 ), 0.75 * hDarkV * furNeutral( material.diffuseColor ) ); // (le reflet d'un poil noir n'est pas brun)
  // (teinte du liseré de la robe : brun chaud sur le noir, doré sur les robes dorées — pas un voile gris)
  vec3 hS = ( vec3( 1.0, 0.96, 0.9 ) * ${f(SATIN.sharpK)} * s1 + hC * ${f(SATIN.broadK)} * s2 ) * hRimTint;
  // (poil mat de près — rugosité forte — : reflet plus doux ; peau nue, corne : pas de satiné)
  reflectedLight.directSpecular += directLight.color * hNoL * hS * ( 1.0 - hBare ) * hSatin * ( 1.0 - 0.45 * hWinter ) * max( 0.0, 0.85 + 1.5 * hStreak ) * ( 1.0 - 0.6 * hEarIn ) * ( 1.0 - 0.75 * hShank );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Horse`;

/** Grain du poil (après les cartes de normales) : relief en traînées dans le sens du poil, de près seulement. */
export const HAIR_BUMP = /* glsl */ `
#ifdef H_HQ
{
  float hPix = length( fwidth( vHPos ) );
  float hNear = 1.0 - smoothstep( 0.6, 1.0, hPix * ${f(HAIR_GRAIN.fade)} );
  if ( hNear > 0.01 && hBare < 0.99 ) {
    // (coordonnées du poil, au repos : le long du sens du poil, et deux directions en travers)
    vec3 hF = normalize( vHFlowR );
    vec3 hA1 = normalize( cross( hF, abs( hF.y ) > 0.9 ? vec3( 1.0, 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 ) ) );
    vec3 hA2 = cross( hF, hA1 );
    vec3 hQ = vec3( dot( vHPos, hA1 ), dot( vHPos, hA2 ), dot( vHPos, hF ) );
    float hH = hNoise( hQ * vec3( ${f(HAIR_GRAIN.across)}, ${f(HAIR_GRAIN.across)}, ${f(HAIR_GRAIN.along)} ) )
      + 0.5 * hNoise( hQ * vec3( ${f(HAIR_GRAIN.across * 2.1)}, ${f(HAIR_GRAIN.across * 2.1)}, ${f(HAIR_GRAIN.along * 2.0)} ) + 3.7 );
    hH *= ${f(HAIR_GRAIN.depth)} * hNear * ( 1.0 - hBare ) * ( 1.0 - 0.7 * hMuz );
    vec2 hdH = vec2( dFdx( hH ), dFdy( hH ) );
    vec3 hSx = dFdx( - vViewPosition );
    vec3 hSy = dFdy( - vViewPosition );
    vec3 hR1 = cross( hSy, normal );
    vec3 hR2 = cross( normal, hSx );
    float hDet = dot( hSx, hR1 ) * faceDirection;
    vec3 hGrad = sign( hDet ) * ( hdH.x * hR1 + hdH.y * hR2 );
    normal = normalize( abs( hDet ) * normal - hGrad );
  }
}
#endif`;

/** Occlusion fine sur la lumière d'ambiance et les reflets (avant lights_fragment_end). */
export const FINE_AO_APPLY = /* glsl */ `
reflectedLight.indirectDiffuse *= mix( 1.0, hAOt, ${f(FINE_AO)} );
reflectedLight.indirectSpecular *= mix( 1.0, hAOt, ${f(FINE_AO)} );`;
