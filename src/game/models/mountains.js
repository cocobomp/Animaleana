// Les montagnes des Alpes, de l'Islande et des Rocheuses : un anneau de roche, d'alpages, de forêts et de neige autour du
// lieu. Les formes viennent de peaks.js. Une carte enroulée autour de la ferme (angle × distance) garde la pente fine et la
// neige posée dans les couloirs et sur les replats ; la matière la lit, et le maillage reste léger.

import * as THREE from 'three';

import { gfx } from '../gfx.js';
import { SNOW_WHITE } from '../groundSnow.js';
import { valueNoise } from '../valueNoise.js';
import { farWoods, TREE_LINE } from './farWoods.js';
import { clearHaze, HILL_NOISE } from './hillNoise.js';
import { mountainRelief, RANGES } from './peaks.js';

// Carte (colonnes, rangées) et pas du maillage dans cette carte (colonnes, rangées) selon la qualité.
const MAP = { high: [1024, 160], low: [512, 96] };
const STEP = { high: [2, 4], low: [2, 3] };
// Rangées : la plupart serrées devant, là où les sommets se découpent sur le ciel (part des rangées, part de la profondeur).
const NEAR_ROWS = [0.87, 0.84];
// Raccord avec le terrain du lieu : l'anneau en sort un peu dessous (m), et rejoint son relief sur cette distance (m).
const JOIN = { under: 2.5, over: 40 };
// Neige : étalement en hauteur (m), pente où elle tient, part des creux, des vires (bandes à plat dans les parois) et
// du hasard. Ce qu'elle gagne au plus en montant : LOOKS.snow (plus c'est peu, plus les parois raides restent nues).
const SNOW = { spread: 40, flat: 0.62, slope: 2.1, fold: 0.17, ledge: 0.95, chance: 0.5, gain: 0.8 };
// Forêts : bruit (par m) et part couverte au pied des pentes ; sous-bois selon la saison.
const FOREST = { scale: 0.021, share: 0.85 };
const UNDERWOOD = { spring: 0x33482a, summer: 0x2a3d24, autumn: 0x4a3c22, winter: 0x3f4238 };
/** Chaque chaîne : alpage, alpage d'hiver, bancs de la roche (direction × fréquence) et leur force, neige des parois. */
const LOOKS = {
  alps: { meadow: 0x5f7a3c, winter: 0x7a744c, beds: [0.03, 0.2, 0.05], bands: 0.3, snow: 0.46 },
  prealps: { meadow: 0x64823c, winter: 0x7a744c, beds: [0.05, 0.26, 0.03], bands: 0.42, snow: 0.6 },
  iceland: { meadow: 0x6d7434, winter: 0x6c6742, beds: [0.004, 0.34, 0.004], bands: 0.55, snow: 0.8 },
  rockies: { meadow: 0x67743f, winter: 0x7a7049, beds: [0.17, 0.3, 0.02], bands: 0.75, snow: 1.05 },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Distance (m) de la rangée t (0 à 1) de l'anneau. */
function rowRadius(t, r0, reach) {
  const [rows, depth] = NEAR_ROWS;
  const k = t < rows ? (t / rows) * depth : depth + ((t - rows) / (1 - rows)) * (1 - depth);
  return r0 + (reach - r0) * k;
}

/** Les hauteurs (m) de l'anneau, sur la grille de la carte : { cols, rows, xs, zs, ys, radii }. */
function heightGrid([cols, rows], { r0, reach, heightAt }) {
  const [xs, ys, zs] = [new Float32Array(cols * rows), new Float32Array(cols * rows), new Float32Array(cols * rows)];
  const radii = Array.from({ length: rows }, (_, j) => rowRadius(j / (rows - 1), r0, reach));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const k = j * cols + i;
      xs[k] = Math.cos(a) * radii[j];
      zs[k] = Math.sin(a) * radii[j];
      ys[k] = heightAt(xs[k], zs[k]);
    }
  }
  return { cols, rows, xs, ys, zs, radii };
}

/** La pente (normale, xyz) d'un point de la grille, d'après ses voisins. */
function gridNormal(grid, i, j, out) {
  const { cols, rows, xs, ys, zs } = grid;
  const e = j * cols + ((i + 1) % cols);
  const w = j * cols + ((i + cols - 1) % cols);
  const o = Math.min(rows - 1, j + 1) * cols + i;
  const n = Math.max(0, j - 1) * cols + i;
  const [ax, ay, az] = [xs[e] - xs[w], ys[e] - ys[w], zs[e] - zs[w]];
  const [bx, by, bz] = [xs[o] - xs[n], ys[o] - ys[n], zs[o] - zs[n]];
  out.set(by * az - bz * ay, bz * ax - bx * az, bx * ay - by * ax).normalize();
  return out.y < 0 ? out.negate() : out;
}

/** La carte : R, G la pente (x, z) ; B la neige (0,5 : son bord) ; A la forêt, ou la glace en Islande. */
function peakMap(grid, { snowLine, snowMost, size, iceAt, forestAt, treeless }) {
  const { cols, rows, xs, ys, zs } = grid;
  const data = new Uint8Array(cols * rows * 4);
  const n = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      const [x, y, z] = [xs[k], ys[k], zs[k]];
      gridNormal(grid, i, j, n);
      const around = ys[j * cols + ((i + 2) % cols)] + ys[j * cols + ((i + cols - 2) % cols)] + ys[Math.min(rows - 1, j + 1) * cols + i] + ys[Math.max(0, j - 1) * cols + i];
      const fold = Math.max(-2, Math.min(8, around / 4 - y)) / size;
      const up = Math.min(snowMost, (y / size - snowLine) / SNOW.spread);
      const ledge = valueNoise((x + z) * 0.018, y * 0.13 + 5) - 0.5;
      const snow = up + (n.y - SNOW.flat) * SNOW.slope + fold * SNOW.fold + ledge * SNOW.ledge + (valueNoise(x * 0.13, z * 0.13 + y * 0.1) - 0.5) * SNOW.chance;
      data[k * 4] = (n.x * 0.5 + 0.5) * 255;
      data[k * 4 + 1] = (n.z * 0.5 + 0.5) * 255;
      data[k * 4 + 2] = clamp01(0.5 + snow * SNOW.gain) * 255;
      data[k * 4 + 3] = (treeless ? iceAt(x, z) : forestAt(x, z, y)) * 255;
    }
  }
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Le maillage : une colonne et une rangée de la grille sur quelques-unes. */
function peakGeometry(grid, [di, dj]) {
  const { cols, rows, xs, ys, zs } = grid;
  const [across, deep] = [cols / di, Math.floor((rows - 1) / dj)];
  const [pos, uv, idx] = [[], [], []];
  for (let j = 0; j <= deep; j++) {
    for (let i = 0; i <= across; i++) {
      const k = j * dj * cols + ((i * di) % cols);
      pos.push(xs[k], ys[k], zs[k]);
      uv.push((i * di + 0.5) / cols, (j * dj + 0.5) / rows);
      if (j === deep || i === across) continue;
      const a = j * (across + 1) + i;
      idx.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Le plein hiver, tout est blanc : part de neige que le vent arrache à la roche (0 : aucune).
const WIND_SWEPT = 0.58;
// Où il l'arrache : le long des bancs de roche ; sur un volcan, sur les arêtes qui descendent en étoile du cratère (l'été, elles
// y dessinent aussi les coulées de cendre : un grain rond comme ailleurs y faisait un camouflage).
const BEDS_BARE = 'float ribs = bed;';
const RIBS_BARE = `vec2 out2 = at.xz - (at.z < 0.0 ? uCones[0] : uCones[1]);
  float turn = atan(out2.x, abs(out2.y));
  float ribs = hillNoise(vec2(turn * 9.0 + mass * 1.2, length(out2) * 0.02)) * 0.6 + hillNoise(vec2(turn * 23.0 + 5.0, length(out2) * 0.035)) * 0.4;`;

/** Roche en bancs, éboulis, alpages, forêts et neige : la couleur, et la pente fine (gSlope). */
const colour = ({ treeless, bands }) => `
{
  vec4 land = texture2D(tPeaks, vPeak);
  vec3 n = vec3(land.r * 2.0 - 1.0, 0.0, land.g * 2.0 - 1.0);
  n.y = sqrt(max(0.02, 1.0 - dot(n, n)));
  vec3 at = vHill / uSize;
  float mass = hillVolume(at * 0.045);
  float grit = hillVolume(at * 0.19) * 0.6 + hillVolume(at * 0.6) * 0.4;
  float bed = hillNoise(vec2(dot(at, uBeds) * 2.2 + mass * 2.5, 0.5));
  ${treeless ? RIBS_BARE : BEDS_BARE}
  vec3 stone = uRock * (0.62 + ${treeless ? '0.26 * grit + 0.55 * (ribs - 0.2)' : '0.5 * grit'} + ${bands.toFixed(2)} * (bed - 0.4));
  // (la roche perce où la pente est raide, et partout en haut ; à son pied, un éboulis clair)
  float bare = (1.0 - n.y) * 1.5 + smoothstep(${treeless ? '10.0, 70.0' : '26.0, 84.0'}, at.y) * 0.55 + (grit - 0.5) * ${treeless ? '0.12 + (ribs - 0.5) * 0.85' : '0.4'} + (mass - 0.5) * 0.3;
  vec3 col = uMeadow * (0.62 + 0.45 * mass + 0.35 * grit);
  col = mix(col, uRock * (0.95 + 0.4 * grit), smoothstep(0.34, 0.5, bare) * 0.7);
  float rocky = smoothstep(0.5, 0.68, bare)${treeless ? '' : ' * (1.0 - 0.88 * smoothstep(0.3, 0.62, land.a))'};
  col = mix(col, stone, rocky);
  ${treeless ? `// (la glace : de longues traînées bleues dans le sens où elle coule, salie de cendre à ses bords)
  float flow = hillNoise(vec2(at.z * 0.11 + mass * 4.0, at.x * 0.012));
  vec3 iceCol = mix(vec3(0.72, 0.8, 0.85), vec3(0.42, 0.62, 0.72), smoothstep(0.55, 0.2, flow) * 0.8 + smoothstep(0.97, 0.9, n.y) * 0.3) * (0.9 + 0.16 * mass);
  float ice = smoothstep(0.4, 0.75, land.a + (grit - 0.5) * 0.3);
  col = mix(col, uRock * 0.7, smoothstep(0.12, 0.4, land.a) * 0.8);
  col = mix(col, iceCol, ice);
  float held = 1.0 - ice;` : `// (la forêt, vue de loin : des cimes serrées et des troncs sombres ; elle se perd en montant)
  float crowns = hillVolume(at * 0.5) * 0.5 + hillVolume(at * 1.4 + 3.0) * 0.5;
  float wood = smoothstep(0.42, 0.58, land.a + (crowns - 0.5) * 0.5) * (1.0 - rocky * 0.85);
  col = mix(col, uWood * (0.4 + 1.5 * crowns), wood);
  float held = 1.0 - wood * 0.75;`}
  // (l'hiver, le vent dégarnit les rochers)
  float swept = uBare * rocky * (0.35 + 0.65 * smoothstep(0.35, 0.65, ribs * 0.6 + mass * 0.4));
  float snow = smoothstep(0.43, 0.57, land.b - swept + (grit - 0.5) * 0.26 + gSnowTop * 0.62 * uCold * (1.0 - 0.5 * rocky)) * held;
  // (et il laisse du givre sur la pierre)
  col = mix(col, ${SNOW_WHITE} * (0.92 + 0.12 * grit), max(snow, uBare * 0.4 * held));
  // (grain de la roche : la lumière accroche les ressauts)
  vec3 rough = vec3(hillVolume(at * 0.33), 0.5, hillVolume(at.zyx * 0.33 + 9.0)) - 0.5;
  gSlope = normalize(n + rough * (0.25 + ${treeless ? '0.2' : '0.75'} * rocky) * (1.0 - snow * 0.65));
  diffuseColor.rgb = col;
}`;

/** La brume s'épaissit dans les vallées et laisse les sommets nets : les plans se détachent. */
const HAZE_SHARE = 'mix(0.68, 0.4, smoothstep(8.0, 95.0, vHill.y / uSize))';

/** Le sommet (x, z) au nord de l'anneau, puis celui au sud : le centre des arêtes d'un volcan. */
const craters = (name) => [-1, 1].map((side) => {
  const { x, z } = RANGES[name].summits.find((s) => Math.sign(s.z) === side) ?? { x: 0, z: side * 300 };
  return new THREE.Vector2(x, z);
});

function peakMaterial(map, { rock, look, name, size, snowable }) {
  const looks = LOOKS[name] ?? LOOKS.alps;
  const treeless = !!look.treeless;
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      gSnowTop: gfx.snowTop, tPeaks: { value: map }, uSize: { value: size }, uCold: { value: snowable ? 1 : 0 }, uBare: { value: look.snow ? WIND_SWEPT : 0 }, uCones: { value: craters(name) },
      uRock: { value: new THREE.Color(rock) }, uMeadow: { value: new THREE.Color(look.winter ? looks.winter : looks.meadow) },
      uWood: { value: new THREE.Color(UNDERWOOD[look.season] ?? UNDERWOOD.summer) }, uBeds: { value: new THREE.Vector3(...looks.beds) },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHill;\nvarying vec2 vPeak;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;\nvPeak = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float gSnowTop, uSize, uCold, uBare;
uniform vec2 uCones[2];
uniform sampler2D tPeaks;
uniform vec3 uRock, uMeadow, uWood, uBeds;
varying vec3 vHill;
varying vec2 vPeak;
vec3 gSlope;
${HILL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${colour({ treeless, bands: looks.bands })}`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * gSlope);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <fog_fragment>', clearHaze(HAZE_SHARE));
  };
  mat.customProgramCacheKey = () => `mountains-${name}-${treeless}`;
  return mat;
}

/**
 * L'anneau des montagnes. name : la chaîne (RANGES) ; r0, reach : ses rayons (m) ; size : échelle (1 : autour d'un lieu) ;
 * look : celui de farHills.mountainRing, avec rim(x, z), la hauteur (m) du terrain du lieu là où l'anneau commence.
 */
export function mountains(name, { r0, reach, rock, seed, size = 1, look }) {
  const quality = gfx.quality === 'high' ? 'high' : 'low';
  const { heightAt: relief, iceAt } = mountainRelief(name, { r0, reach, seed, size });
  const rim = look.rim ?? (() => 0);
  const heightAt = (x, z) => {
    const r = Math.hypot(x, z);
    const k = smooth(r0 + 4, r0 + JOIN.over, r);
    if (k >= 1) return relief(x, z);
    const start = rim((x / r) * r0, (z / r) * r0) - JOIN.under;
    return start + (relief(x, z) - start) * k;
  };
  const treeless = !!look.treeless;
  const forestAt = (x, z, y) => {
    const n = valueNoise(x * FOREST.scale + seed, z * FOREST.scale) * 0.65 + valueNoise(x * 0.07, z * 0.07 + seed) * 0.35;
    return smooth(0.36, 0.56, n + FOREST.share * 0.3 - smooth(TREE_LINE * 0.6, TREE_LINE * 1.1, y / size) * 0.6);
  };
  const grid = heightGrid(MAP[quality], { r0, reach, heightAt });
  const snowLine = look.snow ? 0 : RANGES[name].snowLine;
  const map = peakMap(grid, { snowLine, snowMost: LOOKS[name].snow, size, iceAt, forestAt, treeless });
  const mesh = new THREE.Mesh(peakGeometry(grid, STEP[quality]), peakMaterial(map, { rock, look, name, size, snowable: !!look.snowable && !look.snow }));
  mesh.userData.maskTex = map; // (libérée avec le lieu : World.build)
  if (!treeless) {
    const landAt = (x, z) => ({ wood: forestAt(x, z, heightAt(x, z)) > 0.5, hedge: false });
    mesh.add(farWoods(landAt, { r0, seed, heightAt, fields: false, season: look.season, snowy: !!look.snowable, quality, woods: look.woods }));
  }
  return mesh;
}
