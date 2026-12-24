// Regard des chiens réalistes : le contour des paupières de chaque race (rond chez les retrievers, les courants et les
// molosses, en amande chez les bergers et les spitz), puis l'œil lui-même, peint d'après la direction depuis le centre
// du globe : pupille, iris brun chaud plus clair en bas, limbe, blanc presque caché, et une cornée plus bombée que le
// globe qui garde son reflet dans l'ouverture même quand la tête se détourne.
import { parseForme } from './dogForme.js';

const DEG = Math.PI / 180;
/** Contour du modèle du shiba, relevé dessus : azimut depuis l'axe de l'œil (degrés, du nez vers l'oreille) et hauteur. */
const RIM = {
  top: [[-40, -10.8], [-26.6, -10.8], [-18.7, 4.1], [-8.6, 12.2], [2.6, 18.7], [15.7, 20.9], [25.6, 19.8], [47.6, 9.9], [59.4, 2.1], [71.9, -6.7], [86, -6.7]],
  bottom: [[-40, -15.2], [-25.3, -15.2], [-18.6, -15.6], [-8.7, -19.8], [2.9, -20.7], [18, -20.2], [52, -15.6], [71.9, -6.7], [86, -6.7]],
};
/** Contours voulus. Rond : la paupière du haut monte vite côté nez (plus d'air fâché), le coin externe retombe un peu. */
const ROUND = {
  top: [[-40, -10.8], [-26.6, -5.5], [-18.7, 15], [-8.6, 25.5], [2.6, 30.5], [15.7, 31], [25.6, 29.5], [47.6, 19.5], [59.4, 9], [71.9, -7], [86, -6.7]],
  bottom: [[-40, -15.2], [-25.3, -14], [-18.6, -19], [-8.7, -24.5], [2.9, -27], [18, -26.5], [52, -19], [71.9, -9], [86, -6.7]],
};
const ALMOND = {
  top: [[-40, -10.8], [-26.6, -8], [-18.7, 10.5], [-8.6, 21], [2.6, 27], [15.7, 29], [25.6, 28], [47.6, 17.5], [59.4, 8], [71.9, -4], [86, -6.7]],
  bottom: [[-40, -15.2], [-25.3, -14.5], [-18.6, -17], [-8.7, -21.5], [2.9, -23], [18, -22.5], [52, -15], [71.9, -5], [86, -6.7]],
};
/** Fondu du déplacement au-dessus et au-dessous du bord (degrés), et distance au centre de l'œil (m) où il s'éteint. */
const SPREAD = { top: 42, bottom: 32 };
const REACH = [0.027, 0.042];
/** Trait noir du bord des paupières : plein jusqu'à, éteint à partir de (degrés hors du contour). */
const LINER = [0.5, 7.5];
/** Ouverture ajoutée par B.eyeOpen (degrés : chiots aux yeux ronds, akita aux petits yeux). */
const OPEN = 3.5;
/** Un chiot de berger ou de spitz a déjà les yeux ronds : part de l'amande qui lui reste. */
const PUPPY_ALMOND = 0.35;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Hauteur du contour à l'azimut a (tables croissantes). */
function rimAt(table, a) {
  if (a <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (a > x1) continue;
    const [x0, y0] = table[i - 1];
    return y0 + ((a - x0) / (x1 - x0)) * (y1 - y0);
  }
  return table[table.length - 1][1];
}

/** Part d'amande du regard d'une race (0 rond → 1 amande) : ses bergers et ses spitz, d'après la forme de sa tête. */
export function almondOf(B) {
  const formes = parseForme(B.forme);
  const total = formes.reduce((s, [, w]) => s + w, 0);
  const berger = formes.filter(([name]) => name === 'berger').reduce((s, [, w]) => s + w, 0);
  const k = total > 0 ? berger / total : 1;
  return B.puppy ? k * PUPPY_ALMOND : k;
}

/** Montée du bord (degrés) à l'azimut a : contour voulu moins contour du modèle. */
function liftAt(part, a, k, open) {
  const now = rimAt(RIM[part], a);
  const to = rimAt(ROUND[part], a) * (1 - k) + rimAt(ALMOND[part], a) * k;
  const inside = smooth(-30, -12, a) * (1 - smooth(50, 72, a));
  return { now, lift: to - now + (part === 'top' ? OPEN : -OPEN * 0.6) * open * inside };
}

/** Taille du globe déformé rapportée à celle du modèle, par axe et par côté (la tête de la race l'étire). */
function globeScale(base, P, side) {
  const { pos, uv, count } = base.prims.coat;
  const [u0, v0, u1, v1] = base.cfg.keep.uv[0];
  const lo = [[1, 1, 1], [1, 1, 1]];
  const hi = [[-1, -1, -1], [-1, -1, -1]];
  for (let i = 0; i < count; i++) {
    const u = uv[i * 2];
    const v = uv[i * 2 + 1];
    if (u < u0 || u > u1 || v < v0 || v > v1 || (pos[i * 3] - base.land.midX) * side < 0) continue;
    [pos, P].forEach((A, s) => {
      for (let k = 0; k < 3; k++) {
        lo[s][k] = Math.min(lo[s][k], A[i * 3 + k]);
        hi[s][k] = Math.max(hi[s][k], A[i * 3 + k]);
      }
    });
  }
  return [0, 1, 2].map((k) => (hi[1][k] - lo[1][k]) / Math.max(1e-6, hi[0][k] - lo[0][k]));
}

/** Chaque point de la peau du tour de l'œil du shiba : visit(i, { side, x, y, z, d, flat, a, e }) (m et degrés, au repos). */
function eachLid(base, visit) {
  const { pos, uv, count } = base.prims.coat;
  const L = base.land;
  const eyeUv = base.cfg.keep.uv[0];
  for (let i = 0; i < count; i++) {
    if (uv[i * 2] <= eyeUv[2] && uv[i * 2 + 1] <= eyeUv[3]) continue;
    const x0 = pos[i * 3] - L.midX;
    const side = x0 >= 0 ? 1 : -1;
    const x = x0 * side - L.eyeX;
    const y = pos[i * 3 + 1] - L.eyeY;
    const z = pos[i * 3 + 2] - L.eyeZ;
    const d = Math.hypot(x, y, z);
    if (d > REACH[1] || z < -0.002) continue;
    const flat = Math.hypot(x, z);
    visit(i, { side, x, y, z, d, flat, a: Math.atan2(x, z) / DEG, e: Math.atan2(y, flat) / DEG });
  }
}

/** Bord des paupières (peau noire, comme les lèvres : second canal de cmpLow, out) : le contour et ce qui rentre dessous. */
export function markLids(base, out) {
  if (base.kind !== 'shiba') return;
  eachLid(base, (i, { a, e }) => {
    const off = Math.max(e - rimAt(RIM.top, a), rimAt(RIM.bottom, a) - e, 0) + 3 * Math.max(0, -27 - a, a - 73);
    out[i * 2 + 1] = Math.max(out[i * 2 + 1], 1 - smooth(LINER[0], LINER[1], off));
  });
}

/**
 * Paupières de la race (modèle du shiba : de vraies paupières sur un globe) : chaque point du tour de l'œil tourne autour
 * du centre du globe, vers le haut ou vers le bas, de ce qui sépare le contour du modèle du contour voulu — la peau
 * glisse sur l'œil, elle ne s'en écarte pas —, de moins en moins loin du bord. P : positions déjà déformées.
 */
export function lidShape(base, B, P) {
  if (base.kind !== 'shiba') return;
  const k = almondOf(B);
  const open = B.eyeOpen ?? 0;
  const scales = { 1: globeScale(base, P, 1), [-1]: globeScale(base, P, -1) };
  eachLid(base, (i, { side, x, y, z, d, flat, a, e }) => {
    const top = liftAt('top', a, k, open);
    const bottom = liftAt('bottom', a, k, open);
    const up = e >= (top.now + bottom.now) / 2;
    const w = up ? 1 - smooth(0, SPREAD.top, e - top.now) : 1 - smooth(0, SPREAD.bottom, bottom.now - e);
    const e2 = (e + (up ? top.lift : bottom.lift) * w * (1 - smooth(REACH[0], REACH[1], d))) * DEG;
    const s = scales[side];
    const f = (d * Math.cos(e2)) / Math.max(1e-6, flat) - 1;
    P[i * 3] += x * f * side * s[0];
    P[i * 3 + 1] += (d * Math.sin(e2) - y) * s[1];
    P[i * 3 + 2] += z * f * s[2];
  });
}

/** Rayon de l'iris et de la pupille (radians, vus du centre du globe) ; regard à peine tourné vers le dehors. */
const IRIS = 0.8;
const PUPIL = 0.43;
/** Fondu du bord de la pupille (rad) : net, il faisait un œil de verre. */
const PUPIL_EDGE = 0.07;
const GAZE = [0.2, 0.03];
/** Bombé de la cornée : pente ajoutée par radian d'écart au regard. */
const CORNEA = 0.55;
/** Brun sombre et chaud d'un œil de chien (linéaire), quand la robe ne donne pas la couleur de l'iris : presque la pupille. */
const BROWN = [0.088, 0.034, 0.011];
/** L'iris renvoie un peu de lumière même dans l'ombre de la tête : le regard se lit sur une robe noire. */
const EYE_GLOW = 0.3;
const f3 = (x) => x.toFixed(3);

/** cmpEyePaint : couleur de l'œil dans la direction d (depuis le centre du globe, au repos) du côté s ; th : écart au regard. */
export const EYE_PAINT_F = /* glsl */ `
vec3 cmpEyePaint(vec3 d, float s, vec4 robe, out float th) {
  vec3 g = normalize(vec3(s * ${f3(GAZE[0])}, ${f3(GAZE[1])}, 1.0));
  th = acos(clamp(dot(d, g), -1.0, 1.0));
  vec2 q = vec2(dot(d, normalize(vec3(g.z, 0.0, -g.x))), d.y - g.y);
  float r = th / ${f3(IRIS)};
  float a = atan(q.y, q.x);
  // fibres de l'iris (effacées quand elles passent sous le pixel)
  float fib = sin(a * 31.0 + 2.2 * sin(a * 7.0 + r * 4.0)) * (1.0 - smoothstep(0.3, 1.2, fwidth(r) * 31.0));
  vec3 c = robe.w > 0.5 ? robe.rgb : vec3(${BROWN.map(f3).join(', ')});
  c *= 1.0 + 0.22 * fib;
  // (la lumière traverse la cornée et éclaire l'iris du côté opposé : plus clair en bas, sombre sous la paupière)
  c *= 0.62 + 0.95 * smoothstep(0.25, -0.5, q.y);
  c *= 1.0 - 0.82 * smoothstep(0.76, 1.0, r);
  c = mix(vec3(0.0035, 0.003, 0.003), c, smoothstep(${f3(PUPIL - PUPIL_EDGE)}, ${f3(PUPIL + PUPIL_EDGE)}, th));
  c = mix(c, vec3(0.045, 0.03, 0.024), smoothstep(0.98, 1.12, r));
  // ombre de la paupière du haut
  return c * (1.0 - 0.6 * smoothstep(0.3, 0.62, d.y));
}`;

/** Cornée : la normale penche davantage que le globe en s'écartant du regard, puis revient au blanc de l'œil (limbe). */
export const eyeNormalF = (th) => /* glsl */ `
{
  vec3 ex = dFdx(-vViewPosition);
  vec3 ey = dFdy(-vViewPosition);
  vec3 e1 = cross(ey, normal);
  vec3 e2 = cross(normal, ex);
  vec3 eg = sign(dot(ex, e1)) * (dFdx(${th}) * e1 + dFdy(${th}) * e2);
  float tilt = ${f3(CORNEA)} * ${th} * (1.0 - smoothstep(${f3(IRIS * 0.9)}, ${f3(IRIS * 1.15)}, ${th}));
  normal = normalize(normal + normalize(eg + 1e-9) * tan(tilt));
}`;

/** Reflets de l'œil mouillé : une fenêtre de ciel franche en haut (une seule : une deuxième se lisait en rond gris dans la pupille), le ciel sur le haut du globe. */
export const EYE_WET_F = /* glsl */ `
{
  vec3 eV = normalize(vViewPosition);
  vec3 eR = reflect(-eV, normal);
  vec3 eW = normalize(vec3(-0.42, 0.56, 0.72));
  vec3 eX = normalize(cross(eW, vec3(0.0, 1.0, 0.0)));
  // (de loin, la fenêtre reste large d'un gros pixel : le regard garde son éclat)
  vec2 w = vec2(dot(eR, eX), dot(eR, cross(eX, eW)));
  w /= max(vec2(0.34, 0.27), 0.8 * fwidth(w));
  float g1 = (1.0 - smoothstep(0.7, 1.0, length(w))) * step(0.0, dot(eR, eW));
  float rim = pow(1.0 - clamp(dot(normal, eV), 0.0, 1.0), 3.0);
  reflectedLight.indirectSpecular *= 0.45;
  reflectedLight.directSpecular += vec3(1.9, 1.95, 2.0) * g1
    + vec3(0.62, 0.7, 0.8) * 0.05 * smoothstep(0.0, 0.8, eR.y) + vec3(0.08) * rim;
}`;

/** L'iris luit un peu dans l'ombre : à ajouter à la lumière émise. */
export const eyeGlowF = (k) => `totalEmissiveRadiance += diffuseColor.rgb * ${f3(EYE_GLOW)} * ${k};`;
