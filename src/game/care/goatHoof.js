// Le pied de la chèvre vu par-dessous, pour parer les onglons (src/ui/minigames/hoofTrim3d.js) : le sabot fendu, ses
// deux onglons (goatClaw.js) et la corne qui a trop poussé au bout de chacun et se replie. Tout est construit dans le
// repère du pied : x vers la pince (le bout du pied), y vers l'extérieur de la sole, z en travers ; L : longueur de la
// sole (m).
//
// Le long de chaque onglon, la position u de la lame (celle du jeu dessiné, grooming.js nailsGame) : 0 au milieu de
// la sole (le vif, rose, jusqu'à QUICK), TOE au bout de la sole (la pince), 1 au bout de la corne qui a poussé.

import * as THREE from 'three';

import { clawGeometry, hornGeometry } from './goatClaw.js';
import { mirrored } from './polarMesh.js';
import { hornGrainTexture } from './soleShape.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** u du bout de la sole (là où la corne en trop commence) : couper juste là, c'est le milieu de la zone verte. */
export const TOE = 0.56;
const FROM = TOE - 0.2; // (la corne en trop part de sous la paroi)
const FLUSH = TOE - 0.04; // (plus court : la coupe est à plat sur la sole)
const LIVE = 0.04; // (la marge du vif : au-delà, on a coupé dans la corne morte)
const STEPS = 200;
const COLOR = { old: 0x9a8668, cut: 0xf0e4c8, live: 0xe07c8c, between: 0x5a4238 };

const shadowed = (geo, material, casts = true) => {
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  return mesh;
};

/** La ligne d'un onglon (s = ±1 : de quel côté) : sur la sole, puis la corne en trop, qui avance et se recourbe. */
function clawPath({ L, wide, gap, s, h }) {
  const z = (k) => s * (gap + wide * k);
  const ext = L * 0.5;
  const curve = new THREE.CatmullRomCurve3([
    V(-L * 0.02, h, z(0.46)), V(L * 0.22, h, z(0.42)), V(L * 0.47, h, z(0.36)), V(L / 2 + ext * 0.42, h + ext * 0.1, z(0.33)),
    V(L / 2 + ext * 0.8, h + ext * 0.4, z(0.24)), V(L / 2 + ext * 0.82, h + ext * 0.78, z(0.08)),
  ], false, 'centripetal');
  const lengths = curve.getLengths(STEPS);
  const total = lengths[STEPS];
  // (TOE tombe sur le bout de la sole, quelle que soit la longueur de la corne)
  let toeAt = 0;
  for (let i = 0; i <= STEPS; i++) if (curve.getPoint(i / STEPS).x <= L * 0.47) toeAt = i;
  const toeLength = lengths[toeAt];
  const share = (u) => {
    const k = THREE.MathUtils.clamp(u, 0, 1);
    return (k <= TOE ? (k / TOE) * toeLength : toeLength + ((k - TOE) / (1 - TOE)) * (total - toeLength)) / total;
  };
  return { at: (u) => curve.getPointAt(share(u)), tan: (u) => curve.getTangentAt(share(u)) };
}

/** Un onglon et sa corne en trop. cut(u) : coupe là ; rend le morceau qui tombe (placé dans le repère du pied). */
function buildClaw(group, keep, { path, size, mats, quick, wallH, L }) {
  const old = { wide: size.wide, toe: TOE, colors: { horn: new THREE.Color(1, 1, 1), inside: new THREE.Color(1, 1, 1) } };
  const horn = (u0, u1, inside) => hornGeometry(path, { ...old, colors: { ...size.colors, inside } }, u0, u1);
  const cutColor = new THREE.Color(COLOR.cut);
  const liveColor = new THREE.Color(COLOR.live);
  let over = shadowed(keep(horn(FROM, 1, cutColor)), mats.horn);
  group.add(over);
  const claw = {
    at: path.at,
    tan: path.tan,
    cutAt: 1,
    cut(u) {
      claw.cutAt = u;
      const isLive = u < quick + LIVE;
      const inside = isLive ? liveColor : cutColor;
      group.remove(over);
      over.geometry.dispose();
      const piece = new THREE.Mesh(horn(Math.max(u, FROM), 1, inside), mats.horn);
      piece.userData.ownGeo = true;
      if (u > FLUSH) {
        over = shadowed(keep(horn(FROM, u, inside)), mats.horn);
        group.add(over);
        return piece;
      }
      const flat = shadowed(keep(new THREE.SphereGeometry(1, 20, 10)), isLive ? mats.live : mats.cut, false);
      const p = path.at(Math.max(u, quick * 0.6));
      flat.position.set(p.x, wallH * 0.72, p.z);
      flat.scale.set(L * (isLive ? 0.13 : 0.06), wallH * 0.22, size.wide * 0.3);
      group.add(flat);
      return piece;
    },
  };
  return claw;
}

/**
 * Le pied (deux onglons) dans son repère. o : { L (longueur de la sole, m), W (sa largeur), hoof (couleur de la corne),
 * quick }. Renvoie { group, claws: [{ at(u), tan(u), cut(u) → morceau qui tombe (Mesh) }], dispose }.
 */
export function goatHoofModel({ L, W = L * 0.66, hoof = 0x2a221d, quick = 0.38 }) {
  const disp = [];
  const keep = (x) => {
    disp.push(x);
    return x;
  };
  const group = new THREE.Group();
  const gap = L * 0.022;
  const wide = W / 2 - gap;
  const wallH = L * 0.075;
  const grain = keep(hornGrainTexture());
  const material = (o) => keep(new THREE.MeshStandardMaterial({ roughness: 0.78, ...o }));
  const mats = {
    horn: material({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 2 }),
    cut: material({ color: COLOR.cut }),
    live: material({ color: COLOR.live, roughness: 0.45 }),
  };
  // (même noire, la corne reste un peu grise : on voit ses anneaux)
  const wall = new THREE.Color(hoof).lerp(new THREE.Color(COLOR.old), 0.12);
  // (la corne en trop, un peu plus claire et plus terne : vieille corne, avec de la terre)
  const size = { wide, colors: { horn: wall.clone().lerp(new THREE.Color(COLOR.old), 0.5) } };
  const right = keep(clawGeometry({ L, wide, gap, wallH, horn: wall }));
  const claws = [1, -1].map((s) => {
    group.add(shadowed(s > 0 ? right : keep(mirrored(right)), mats.horn));
    const path = clawPath({ L, wide, gap, s, h: wallH * 0.8 });
    return buildClaw(group, keep, { path, size, mats, quick, wallH, L });
  });
  // (la peau entre les deux onglons)
  const between = shadowed(keep(new THREE.SphereGeometry(1, 14, 8)), material({ color: COLOR.between }), false);
  between.scale.set(L * 0.42, wallH * 0.9, gap * 2.4);
  between.position.set(-L * 0.12, -wallH * 1.1, 0);
  group.add(between);
  return {
    group,
    claws,
    L,
    wallH,
    oldMat: mats.horn,
    dispose() {
      group.parent?.remove(group);
      for (const d of disp) d.dispose?.();
    },
  };
}

/**
 * La sole du modèle, pied levé (repère monde) : son milieu, vers la pince, sa normale, le travers, sa longueur et sa
 * largeur. leg : un élément de model.legs ; points : sa sole (repère du pied) ; rest : { down, fwd } (repère du pied).
 */
export function soleFrame(leg, points, rest) {
  const turn = leg.paw.getWorldQuaternion(new THREE.Quaternion());
  const normal = rest.down.clone().applyQuaternion(turn).normalize();
  const toe = rest.fwd.clone().applyQuaternion(turn);
  toe.addScaledVector(normal, -toe.dot(normal)).normalize();
  const across = V().crossVectors(toe, normal).normalize();
  const world = points.map((p) => p.clone().applyMatrix4(leg.paw.matrixWorld));
  const span = (axis) => {
    const at = world.map((p) => p.dot(axis));
    return [Math.min(...at), Math.max(...at)];
  };
  const [x, y, z] = [span(toe), span(normal), span(across)];
  const center = V().addScaledVector(toe, (x[0] + x[1]) / 2).addScaledVector(normal, y[1]).addScaledVector(across, (z[0] + z[1]) / 2);
  return { center, toe, normal, across, long: x[1] - x[0], wide: z[1] - z[0] };
}
