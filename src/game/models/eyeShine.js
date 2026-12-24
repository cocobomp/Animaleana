// Reflets des yeux des animaux réalistes (chats, lapins) : une fenêtre de lumière en haut, du côté de la caméra, et un
// petit point en bas, toujours là (comme les deux reflets d'un œil filmé), le ciel sur le haut de la cornée et un
// liseré clair à son bord : un œil mouillé, bombé. Ajoutés à la lumière réfléchie de la matière (après
// #include <lights_fragment_end>) ; k : force (expression GLSL, 1.0 sur un globe, le masque de l'œil peint sur la peau).
// La fenêtre a un bord doux et une forme un peu allongée, le point est discret : avant, deux pastilles blanches nettes
// et rondes (un œil de peluche), puis un reflet trop large et trop blanc ; le ciel donne au reste de la cornée le voile brillant des photos.

/** Bout de shader des reflets, de force k (expression GLSL). */
export const eyeShineF = (k = '1.0') => /* glsl */ `
{
  vec3 eV = normalize(vViewPosition);
  vec3 eR = reflect(-eV, normal);
  vec3 eW = normalize(vec3(-0.36, 0.4, 0.84));
  vec3 eWx = normalize(cross(eW, vec3(0.0, 1.0, 0.0)));
  vec3 eWy = cross(eWx, eW);
  // (de loin, la fenêtre reste large d'un gros pixel : l'œil garde son éclat à 5 m au lieu d'un point noir)
  float ex = dot(eR, eWx);
  float ey = dot(eR, eWy);
  float wx = ex / max(0.17, 0.8 * fwidth(ex));
  float wy = ey / max(0.13, 0.8 * fwidth(ey));
  float g1 = (1.0 - smoothstep(0.4, 1.0, length(vec2(wx, wy)))) * step(0.0, dot(eR, eW));
  float g2 = smoothstep(0.991, 0.997, dot(eR, normalize(vec3(0.34, -0.3, 0.89))));
  float sky = smoothstep(-0.1, 0.7, eR.y);
  float rim = pow(1.0 - clamp(dot(normal, eV), 0.0, 1.0), 3.0);
  reflectedLight.directSpecular += (vec3(1.05 * g1 + 0.07 * g2) + vec3(0.62, 0.7, 0.8) * (0.1 * sky) + vec3(0.12) * rim) * (${k});
}`;
