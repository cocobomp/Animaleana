// Le sol des scènes de soin vu de près, l'herbe comme la paille : la photo de l'herbe (512 points pour 2,4 m) se lisait
// en taches floues sous un lapin ou un chat. Là où ses points seraient plus gros que ceux de l'écran, la même image est
// relue plus serrée (des brins de deux centimètres au lieu de sept) ; de loin, rien ne change et la répétition ne se
// voit pas.

/** Resserrement de la photo de près, et son décalage (les deux lectures ne tombent jamais l'une sur l'autre). */
const CLOSER = 3.7;
const SHIFT = 0.37;
/** Points de la photo par point d'écran : serrée en dessous du premier, telle quelle au-dessus du second. */
const BLEND = { near: 0.4, far: 1.2 };

const CLOSE_F = /* glsl */ `
vec4 closeGround(sampler2D photo, vec2 at) {
  vec2 texels = fwidth(at) * vec2(textureSize(photo, 0));
  float near = 1.0 - smoothstep(${BLEND.near.toFixed(2)}, ${BLEND.far.toFixed(2)}, max(texels.x, texels.y));
  return mix(texture(photo, at), texture(photo, at * ${CLOSER.toFixed(2)} + ${SHIFT.toFixed(2)}), near);
}
#undef texture2D
#define texture2D(photo, at) closeGround(photo, at)
void main() {`;

/** Donne à la matière mat (sa couleur et son relief) une finesse de près. À poser avant l'herbe d'hiver (strawGrass). */
export function closeGround(mat) {
  const before = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    before?.call(mat, sh, renderer);
    // (les lectures faites dans main seulement : celles des ombres, au-dessus, gardent la leur)
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', CLOSE_F);
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}-close`;
  return mat;
}
