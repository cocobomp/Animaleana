// Reflets des yeux des animaux réalistes (chats, lapins) : une fenêtre de lumière en haut, du côté de la caméra, et un
// petit point en bas, toujours là (comme les deux reflets d'un œil filmé), plus un liseré clair au bord de la cornée.
// Ajoutés à la lumière réfléchie de la matière (après #include <lights_fragment_end>) ; k : force (expression GLSL,
// 1.0 sur un globe, le masque de l'œil peint sur la peau).

/** Bout de shader des reflets, de force k (expression GLSL). */
export const eyeShineF = (k = '1.0') => /* glsl */ `
{
  vec3 eV = normalize(vViewPosition);
  vec3 eR = reflect(-eV, normal);
  float g1 = smoothstep(0.962, 0.982, dot(eR, normalize(vec3(-0.36, 0.4, 0.84))));
  float g2 = smoothstep(0.988, 0.995, dot(eR, normalize(vec3(0.34, -0.3, 0.89))));
  float rim = pow(1.0 - clamp(dot(normal, eV), 0.0, 1.0), 3.0);
  reflectedLight.directSpecular += (vec3(1.6 * g1 + 0.9 * g2) + vec3(0.12) * rim) * (${k});
}`;
