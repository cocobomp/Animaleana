// Les shaders de la finition d'image (imageFinish.js) : occlusion ambiante, lissage, halo, assemblage.

export const QUAD_VERTEX = `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const VIEW_POSITION = `uniform vec4 uUnproject;
float viewZ(float depth) { return -uUnproject.w / (depth * 2.0 - 1.0 + uUnproject.z); }
vec3 viewAt(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uUnproject.xy * -z, z); }`;

// Occlusion : des points en spirale autour du pixel (rayon en mètres), comptés selon leur hauteur au-dessus de la
// surface. Rend R : la lumière qui reste (1 : rien ne cache), G : la distance (m), pour lisser sans déborder.
export const AO_FRAGMENT = `varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uRadius;
uniform vec2 uFade;
${VIEW_POSITION}
const int MOST = 10;
uniform int uSamples;
// (toujours au centre d'un pixel de la profondeur : entre deux, la position serait décalée et rayerait le sol)
vec2 snap(vec2 uv) { return (floor(uv / uTexel) + 0.5) * uTexel; }
vec3 at(vec2 uv0) { vec2 uv = snap(uv0); return viewAt(uv, viewZ(texture2D(tDepth, uv).r)); }
void main() {
  vec2 here = snap(vUv);
  float depth = texture2D(tDepth, here).r;
  float z = viewZ(depth);
  if (depth >= 0.999999 || -z > uFade.y) { gl_FragColor = vec4(1.0, min(-z, 6e4), 0.0, 1.0); return; }
  vec3 p = viewAt(here, z);
  // (normale : des deux côtés, le voisin le plus proche en profondeur, pour ne pas enjamber un bord)
  vec3 r = at(here + vec2(uTexel.x, 0.0)) - p;
  vec3 l = p - at(here - vec2(uTexel.x, 0.0));
  vec3 u = at(here + vec2(0.0, uTexel.y)) - p;
  vec3 d = p - at(here - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  vec2 reach = 0.5 * uRadius / (uUnproject.xy * -z);
  reach *= min(1.0, 0.22 / max(reach.x, reach.y));
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float sum = 0.0;
  float bias = 0.012 + 0.0016 * -z;
  for (int i = 0; i < MOST; i++) {
    if (i >= uSamples) break;
    float k = (float(i) + 0.5) / float(uSamples);
    float a = spin + float(i) * 2.3999632;
    vec3 v = at(here + vec2(cos(a), sin(a)) * reach * k) - p;
    float vv = dot(v, v);
    float fall = max(0.0, 1.0 - vv / (uRadius * uRadius));
    sum += max(0.0, dot(v, n) - bias) / (sqrt(vv) + 0.02) * fall;
  }
  float ao = clamp(1.0 - sum * 3.2 / float(uSamples), 0.0, 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(uFade.x, uFade.y, -z)), -z, 0.0, 1.0);
}`;

export const BLUR_FRAGMENT = `varying vec2 vUv;
uniform sampler2D tAo;
uniform vec2 uStep;
void main() {
  vec2 c = texture2D(tAo, vUv).rg;
  float sum = c.r;
  float w = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tAo, vUv + uStep * float(i)).rg;
    float k = max(0.0, 1.0 - abs(s.g - c.g) / (0.08 + 0.02 * c.g)) * (1.0 - abs(float(i)) * 0.2);
    sum += s.r * k;
    w += k;
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

export const BLOOM_FRAGMENT = `varying vec2 vUv;
uniform sampler2D tImage;
uniform vec2 uStep;
uniform float uFrom;
vec3 bright(vec2 uv) {
  vec3 c = texture2D(tImage, uv).rgb;
  return c * smoothstep(uFrom, 1.0, max(c.r, max(c.g, c.b)) + step(uFrom, 0.0));
}
void main() {
  vec3 sum = bright(vUv) * 0.2;
  for (int i = 1; i <= 5; i++) {
    float w = 0.16 * exp(-float(i * i) * 0.09);
    sum += (bright(vUv + uStep * float(i) * 1.4) + bright(vUv - uStep * float(i) * 1.4)) * w;
  }
  gl_FragColor = vec4(sum, 1.0);
}`;

// Assemblage : l'occlusion, remise à la définition de l'écran sans baver sur les contours, assombrit surtout les tons
// moyens et les ombres (une surface en plein soleil en montre moins) et les bleuit à peine ; puis le halo.
export const COMPOSE_FRAGMENT = `varying vec2 vUv;
uniform sampler2D tImage;
uniform sampler2D tAo;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform vec2 uHalf;
uniform float uAo;
uniform float uBloom;
${VIEW_POSITION}
void main() {
  vec3 color = texture2D(tImage, vUv).rgb;
  float z = -viewZ(texture2D(tDepth, vUv).r);
  vec2 g = vUv * uHalf - 0.5;
  vec2 f = fract(g);
  vec2 base = (floor(g) + 0.5) / uHalf;
  float sum = 0.0;
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec2 s = texture2D(tAo, base + o / uHalf).rg;
    vec2 k2 = mix(1.0 - f, f, o);
    float w = k2.x * k2.y * max(0.002, 1.0 - abs(s.g - z) / (0.06 + 0.03 * z)) + 1e-5;
    sum += s.r * w;
    total += w;
  }
  float hidden = (1.0 - sum / total) * uAo * (1.0 - 0.45 * dot(color, vec3(0.2126, 0.7152, 0.0722)));
  color *= 1.0 - hidden * vec3(1.0, 0.97, 0.9);
  vec3 glow = texture2D(tBloom, vUv).rgb * uBloom;
  color = color + glow * (1.0 - color);
  gl_FragColor = vec4(color, 1.0);
}`;
