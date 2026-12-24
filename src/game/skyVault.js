// Le ciel de skyShader.js, au pixel près, pour presque rien (au ras du sol, il prenait un tiers du temps de la carte graphique
// d'un téléphone). Il change lentement d'un point à l'autre : ses couleurs sont calculées aux sommets d'une voûte (serrés
// vers l'horizon et autour du soleil), puis fondues entre eux. Le disque du soleil et la brume de l'horizon, plus fins,
// restent calculés au pixel. Le plafond de nuages des mauvais jours aussi, mais dans un second dessin : un ciel clair
// payait son calcul sans le montrer. Chacun des deux s'efface de lui-même quand ce n'est pas son temps.

import * as THREE from 'three';

const RAD = Math.PI / 180;
const COLUMNS = 96;
const CLOSER = 0.4; // (près du soleil, des colonnes 1 / CLOSER fois plus serrées)
// Hauteurs des rangées (degrés) : fines près de l'horizon, que l'on regarde sans cesse.
const LOW = { from: 0, to: 21, step: 1.5 };
const HIGH = { from: 21, to: 90, step: 3.45 };
const UNDER = [-90, -25, -8, -2];
const RADIUS = 2000; // (m : dans le champ de la caméra, derrière tout le reste)

// Les endroits du ciel de skyShader.js et de three.js où l'on coupe.
const MAIN = 'void main() {';
const FINE = 'if (cloudCover > 0.001 && direction.y > 0.0) {';
const AT_SUN = 'float atSun = max(dot(direction, vSunDirection), 0.0);';
const GLARE = /retColor \+= \(vec3\(6\.0[^;]*;/; // (le disque du soleil et son halo)
const SUN_SETUP = 'vSunDirection = normalize( sunPosition );';
const DISC = 'L0 += ( vSunE * 19000.0 * Fex ) * sundisk;'; // (un sommet pris dans le disque éblouirait tout un carreau)
const HAZE = '// Brume :';
// Le plafond de nuages est-il là ? (la même limite que dans skyShader.js)
const IS_DULL = 'cloudCover > 0.001';

/** Les hauteurs des rangées de la voûte, du dessous des pieds au zénith. */
function rowHeights() {
  const rows = [...UNDER];
  for (let a = LOW.from; a < LOW.to; a += LOW.step) rows.push(a);
  for (let a = HIGH.from; a <= HIGH.to + 0.01; a += HIGH.step) rows.push(Math.min(90, a));
  return rows;
}

/** La voûte : sommets { cap depuis le soleil, hauteur } (rad), placés autour de la caméra par le dessin. */
export function vaultGeometry() {
  const rows = rowHeights();
  const pos = [];
  const idx = [];
  for (const height of rows) {
    for (let i = 0; i <= COLUMNS; i++) {
      const u = (i / COLUMNS) * 2 - 1;
      pos.push(Math.PI * (CLOSER * u + (1 - CLOSER) * u ** 3), height * RAD, 0);
    }
  }
  const wide = COLUMNS + 1;
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < COLUMNS; i++) {
      const a = j * wide + i;
      idx.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo;
}

const declared = (glsl) => new Set([...glsl.matchAll(/(?:uniform|const)\s+\w+\s+(\w+)/g)].map((m) => m[1]));

/** Les déclarations de head qui ne sont pas déjà dans known ; varyings : devenus de simples variables. */
function mergeHead(head, known) {
  return head.split('\n').filter((line) => {
    const name = line.match(/^\s*(?:uniform|const)\s+\w+\s+(\w+)/)?.[1];
    return !/^\s*varying\s/.test(line) && !(name && known.has(name));
  }).join('\n');
}

const plainVaryings = (glsl) => glsl.replace(/varying (\w+ (?!vSunDirection)\w+;)/g, '$1');

/**
 * Coupe le dessin du ciel en deux : le plus gros aux sommets, le plus fin au pixel. isDull : le dessin des jours à plafond de
 * nuages, sinon celui des autres. Renvoie faux si le ciel n'est plus celui attendu.
 */
export function splitSky(sh, isDull) {
  const [head, body] = sh.fragmentShader.split(MAIN);
  const [placing, setup] = sh.vertexShader.split(SUN_SETUP);
  const glare = body?.match(GLARE)?.[0];
  const cut = body?.indexOf(FINE) ?? -1;
  const haze = body?.indexOf(HAZE) ?? -1;
  if (!glare || !body.includes(AT_SUN) || cut < 0 || haze < cut || !setup) return false;
  const vertexHead = placing.split(MAIN)[0];
  sh.vertexShader = `${plainVaryings(vertexHead)}
${mergeHead(head, declared(vertexHead))}
varying vec3 vSky;
varying vec3 vLook;
void main() {
  // (position : cap depuis le soleil et hauteur)
  float cap = position.x + atan(sunPosition.x, sunPosition.z);
  vLook = vec3(sin(cap) * cos(position.y), sin(position.y), cos(cap) * cos(position.y));
  vWorldPosition = cameraPosition + vLook * ${RADIUS.toFixed(1)};
  gl_Position = (projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0)).xyww;
  if (${isDull ? '!' : ''}(${IS_DULL})) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // (l'autre dessin s'en charge)
    return;
  }
  ${SUN_SETUP}${setup.slice(0, setup.lastIndexOf('}'))}
  ${body.slice(0, cut).replace(glare, '').replace(DISC, '')}
  vSky = retColor;
}`;
  sh.fragmentShader = `${head.replace(/varying \w+ (?!vSunDirection)\w+;/g, '')}
varying vec3 vSky;
varying vec3 vLook;
${MAIN}
  vec3 direction = normalize(vLook);
  float h = clamp(direction.y, 0.0, 1.0);
  vec3 sunH = normalize(vec3(vSunDirection.x, 0.0, vSunDirection.z) + vec3(1e-4, 0.0, 0.0));
  vec3 dirH = normalize(vec3(direction.x, 0.0, direction.z) + vec3(1e-4, 0.0, 0.0));
  vec3 retColor = vSky;
  ${AT_SUN}
  ${glare}
  ${body.slice(isDull ? cut : haze)}`;
  return true;
}

/** Donne à sky (Sky, peint par paintSky) sa voûte et ses deux dessins. Renvoie faux, sans rien changer, s'il ne se coupe plus. */
export function raiseVault(sky) {
  const { material } = sky;
  const paint = material.onBeforeCompile;
  const trial = { vertexShader: material.vertexShader, fragmentShader: material.fragmentShader, uniforms: material.uniforms };
  paint.call(material, trial);
  if (!splitSky(trial, true)) return false;
  const dress = (m, isDull) => {
    m.side = THREE.DoubleSide;
    m.onBeforeCompile = (sh, renderer) => {
      paint.call(m, sh, renderer);
      splitSky(sh, isDull);
    };
    m.customProgramCacheKey = () => `sky-vault-${isDull}`;
    return m;
  };
  const dullMaterial = material.clone();
  dullMaterial.uniforms = material.uniforms;
  const dull = new THREE.Mesh(vaultGeometry(), dress(dullMaterial, true));
  dull.renderOrder = sky.renderOrder;
  dress(material, false);
  sky.geometry = dull.geometry;
  sky.add(dull);
  // (les sommets ne sont pas des points de la scène : ni tri par la vue, ni rayon)
  for (const mesh of [sky, dull]) Object.assign(mesh, { frustumCulled: false, raycast: () => {} });
  return true;
}
