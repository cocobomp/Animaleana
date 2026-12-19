// Feuillage au loin : les niveaux réduits de l'image des feuilles moyennent leur transparence, et le seuil (alphaTest)
// mange alors les cartes : une couronne lointaine fond jusqu'au tronc nu (un bâton vu d'en haut). L'alpha est
// remonté de cette part par niveau réduit : la couronne garde sa masse à toute distance.
const ALPHA_MIP_BOOST = 0.35;

/** Remonte l'alpha du feuillage selon le niveau réduit lu (ALPHA_MIP_BOOST), après le vent et l'éclairage des cartes. */
export function keepCrownAtDistance(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, renderer) => {
    before.call(m, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `#ifdef USE_MAP
{
  vec2 mipUv = vMapUv * vec2(textureSize(map, 0));
  vec2 mdx = dFdx(mipUv);
  vec2 mdy = dFdy(mipUv);
  float mip = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
  diffuseColor.a *= 1.0 + mip * ${ALPHA_MIP_BOOST.toFixed(2)};
}
#endif
#include <alphatest_fragment>`);
  };
}
