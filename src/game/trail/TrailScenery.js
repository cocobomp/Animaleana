// Le décor d'une balade, construit au départ et rangé à l'arrivée : le chemin et son balisage, le ruisseau à passer à gué,
// les repères et les petites choses des événements. Tout est préparé pour la carte graphique pendant le compte à rebours.

import * as THREE from 'three';

import { hashString } from '../../sim/rng.js';
import { canWarm } from '../farmWarmup.js';
import { tintMeadow } from '../meadowPatches.js';
import { Grove } from '../models/grove.js';
import { MeshBatch } from '../models/shapes.js';
import { SNOW_STRAW } from '../World.js';
import { brook } from './brook.js';
import { drawnGround } from './drawnGround.js';
import { gap, nearestWay } from './findRoom.js';
import { HoofSplash } from './HoofSplash.js';
import { bushOf } from './landmarkLooks.js';
import { placeLandmark } from './landmarks.js';
import { OpenGround } from './openGround.js';
import { palette } from './palette.js';
import { pathRibbon } from './pathRibbon.js';
import { picnic } from './picnic.js';
import { rootyPassage } from './roots.js';
import { nearestOn, routeLine } from './routeLine.js';
import { tread } from './tread.js';
import { waymarks } from './waymarks.js';
import { windBag } from './windBag.js';

const BARE = { brook: 0.35, path: 0.5, built: 0.25 }; // (m sans brins d'herbe : hors de l'eau, de part et d'autre du chemin, autour d'un repère)
const DRY_WAY = 2.4; // (m entre l'eau et une autre étape)
const TROD = 0.8; // (m foulés de chaque côté du chemin)
const WARM_MS = 4; // (par image, pendant le compte à rebours)
const PICNIC = { aside: 2.7, half: 1.15 }; // (m du chemin, on ne marche pas dessus ; demi-largeur de la couverture)
const BAG = { bush: 0.95, up: 0.95, out: 0.55 }; // (taille du buisson ; place du sac, m)

export class TrailScenery {
  /** game : la partie ; group : le décor de la séance ; place : l'identifiant du pays (src/sim/places.js). */
  constructor(game, group, place) {
    const { world } = game;
    const { season, grove, snowable } = world;
    this.root = new THREE.Group();
    group.add(this.root);
    Object.assign(this, { game, world, place, batch: new MeshBatch(), M: palette(!!snowable), brooks: [], bare: [], movers: [], jobs: [], undo: [], loaned: [] });
    // (les mêmes essences et la même neige que les bois d'ici ; sans l'atlas des arbres, pas de plantes)
    this.woods = grove ? new Grove({ season, capped: grove.capped }) : null;
    this.ground = drawnGround(world);
    this.stone = { color: world.fieldStone.stone, moss: world.fieldStone.moss };
    this.open = new OpenGround(world);
    this.isFree = this.open.isFree;
    this.site = { heightAt: (x, z) => world.heightAt(x, z), colliders: this.open.blocks };
    this.splash = new HoofSplash(game.rideFeel.dust, this.brooks);
  }

  /** On ne passe pas à travers, à half m autour de { x, z } ; l'herbe n'y pousse pas. */
  block({ x, z }, half) {
    this.open.blocks.push({ x, z, hw: half, hd: half });
    this.bare.push({ x, z, hw: half + BARE.built, hd: half + BARE.built });
  }

  /** Plante des spots { x, z, s, r } (grove.js). */
  plant(type, spots, mix, color) {
    this.woods?.plant(type, spots.map((p) => ({ ...p, y: this.ground(p.x, p.z) })), mix, color);
  }

  /** La couleur de l'herbe haute en (x, z) : celle du pré ; l'hiver, là où il gèle, de la paille. */
  tuftColor({ x, z }) {
    const { world } = this;
    if (world.season === 'winter' && world.snowable) return SNOW_STRAW;
    const color = new THREE.Color();
    world.meadowColor(x, z, color);
    return tintMeadow(color, x, z, world.season);
  }

  /**
   * Un ruisseau en travers de l'étape a → b ; avoid : { spots [{ x, z }] (le gué n'est pas à côté), ways (les autres
   * étapes : l'eau ne les coupe pas) }. Rend son gué { x, z, dir }.
   */
  addBrook(a, b, { spots, ways }) {
    const { world } = this;
    const isAway = (x, z, margin) => ways.every((way) => gap({ x, z }, nearestWay(way, { x, z })) > margin + DRY_WAY);
    const land = { ground: this.ground, heightAt: this.site.heightAt, isFree: (x, z, margin) => isAway(x, z, margin) && this.isFree(x, z, margin) };
    const isCold = world.season === 'winter' && !!world.snowable;
    const stream = brook(land, a, b, { stone: this.stone, seed: hashString(`${this.place}:${a.x}:${b.z}`), isCold, avoid: spots });
    this.brooks.push(stream);
    this.bare.push(...stream.rows.map(({ x, z, half }) => ({ x, z, hw: half + BARE.brook, hd: half + BARE.brook })));
    this.root.add(stream.group);
    this.plant('meadow', stream.sedge, { tallGrass: 1 }, this.tuftColor(stream.ford));
    this.plant('meadow', stream.willows);
    return stream.ford;
  }

  /** Le repère id en spot { x, z, turn }. */
  addLandmark(id, spot) {
    placeLandmark(this, id, spot);
  }

  /** Le sac accroché dans un buisson en { x, z }, du côté de toward { x, z } ; rend { setScary }. */
  addBag({ x, z }, toward) {
    const turn = Math.atan2(toward.x - x, toward.z - z);
    this.plant('bushes', [{ x, z, s: BAG.bush, r: turn }], { [bushOf(this.place)]: 1 });
    const bag = windBag({ x: x + Math.sin(turn) * BAG.out, y: this.ground(x, z) + BAG.up, z: z + Math.cos(turn) * BAG.out, turn });
    this.root.add(bag.mesh);
    return bag;
  }

  /** Les racines qui traversent le chemin en { x, z, dir }. */
  addRoots(spot) {
    const { bark, cut, log } = rootyPassage(spot, this.ground);
    bark.forEach((g) => this.batch.add(g, this.M.bark));
    this.batch.add(cut, this.M.paint);
    this.root.add(log);
    this.loaned.push(...log.children.map((o) => o.material)); // (les troncs du cross ont la même matière)
  }

  /** Le pique-nique au bord du chemin, en { x, z, dir }. */
  addPicnic({ x, z, dir }) {
    const { aside, half } = PICNIC;
    const spots = [1, -1].map((s) => ({ x: x - Math.cos(dir) * aside * s, z: z + Math.sin(dir) * aside * s, turn: dir + Math.PI / 2 }));
    const spot = spots.find((p) => this.isFree(p.x, p.z, half)) ?? spots[0];
    this.bare.push({ x: spot.x, z: spot.z, hw: half, hd: half });
    picnic(this.batch, spot, { ground: this.ground, paint: this.M.paint });
  }

  /**
   * Le chemin qui passe par stops [{ x, z, sign ({ label } ou { picture } : un croisement balisé ; absent : il passe là,
   * sans panneau) }], et son balisage.
   */
  addRoute(stops) {
    const line = routeLine(stops, this.isFree);
    const signed = stops.map((stop, i) => ({ ...stop, s: line.stops[i] })).filter((stop) => stop.sign);
    this.route = { points: line.points, stops: signed.map((stop) => stop.s) };
    this.legs = this.route.stops.slice(1).map((to, i) => line.points.filter((p) => p.s >= this.route.stops[i] && p.s <= to));
    const isDry = (x, z, margin) => this.isFree(x, z, margin) && this.waterAt(x, z) === null;
    this.marks = waymarks(this.route, signed.map((stop) => stop.sign), { batch: this.batch, timber: this.M.timber, ground: this.ground, isFree: isDry });
    this.root.add(pathRibbon(line.points, { ground: this.ground, shown: (x, z) => 1 - Math.min(1, this.world.dirtAt(x, z) * 2) }), this.marks.mesh);
    this.bare.push(...line.points.map(({ x, z }) => ({ x, z, hw: BARE.path, hd: BARE.path })));
    this.undo.push(tread(line.points, TROD));
  }

  /** La hauteur de l'eau d'un ruisseau en (x, z), ou null au sec. */
  waterAt(x, z) {
    return this.brooks.reduce((y, b) => y ?? b.waterAt(x, z), null);
  }

  /** Tout est posé : les plantes poussent, le pré se dégage, la neige se pose, la carte graphique se prépare. */
  finish() {
    const { game, world, woods, root } = this;
    this.batch.build(root);
    if (woods?.kinds.size) root.add(woods.grow().group);
    world.dressForSeason(root);
    Object.assign(world, { bareSpots: this.bare, stream: this });
    world.colliders.push(...this.open.blocks);
    world.carpet?.refresh();
    if (canWarm(game.renderer)) this.jobs = game.interiors.warmup.plan(root);
  }

  /** Où l'on en est sur le chemin de l'étape next : { away (m du chemin), ahead(m) → le point plus loin }. */
  bearings({ x, z }, next) {
    const leg = this.legs[Math.min(next, this.legs.length - 1)];
    const { i, away } = nearestOn(leg, x, z);
    this.marks.setAhead(leg[i].s, leg[leg.length - 1].s);
    return { away, ahead: (m) => leg[Math.min(leg.length - 1, i + m)] };
  }

  /** À chaque image : les plantes proches ont plus de détails, les chevaux (walkers : HoofSplash.js) éclaboussent. */
  update(dt, walkers, time) {
    this.woods?.frame(this.game.camera);
    this.splash.update(walkers, dt);
    this.movers.forEach((move) => move(dt, time));
    const start = performance.now();
    while (this.jobs.length && performance.now() - start < WARM_MS) this.jobs.shift()();
  }

  /** La balade est finie : le pays redevient comme avant, la carte graphique récupère sa place. */
  dispose() {
    const { world, root } = this;
    this.jobs = [];
    this.undo.forEach((back) => back());
    root.removeFromParent();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (this.loaned.includes(o.material)) return;
      if (o.material.map && !o.material.map.userData.shared) o.material.map.dispose();
      o.customDepthMaterial?.dispose();
      o.material.dispose();
    });
    if (world.stream !== this) return;
    Object.assign(world, { bareSpots: [], stream: null });
    world.colliders = world.colliders.filter((c) => !this.open.blocks.includes(c));
    world.carpet?.refresh();
  }
}
