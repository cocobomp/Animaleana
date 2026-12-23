// Ce qu'on tient contre un petit (la serviette, la main posée dessus) se dessine comme si c'était un peu plus près de
// nous : la truffe ou l'oreille qui est dessous ne le perce pas. La forme et l'ombre, elles, ne bougent pas.

/** Dans onBeforeCompile : over, un uniforme { value } en mètres (0 : rien ne change). */
export function drawOver(shader, over) {
  shader.uniforms.drawOver = over;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float drawOver;')
    .replace('#include <project_vertex>', `#include <project_vertex>
if (drawOver > 0.0) {
  vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * max(0.1, 1.0 - drawOver / length(mvPosition.xyz)), 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}`);
}
