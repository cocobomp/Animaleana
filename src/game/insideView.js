// Dans un bâtiment, vu en coupe (ou par les yeux du joueur, avec le plafond) : on ne dessine plus que la pièce et ce qui s'y trouve. Le dehors, le
// toit et les murs de la façade disparaissent ; l'intérieur (models/insideShell.js) les remplace : ses murs du fond
// et des côtés montent jusqu'au plafond, ceux qui sont entre la caméra et la pièce s'effacent. La lumière devient
// celle d'une pièce : une clé douce qui donne les ombres, un plafond chaud, le jour (ou la nuit) aux fenêtres.
//
// Comment : la caméra ne regarde qu'un calque (INSIDE_LAYER), où l'on inscrit le bâtiment, le joueur, les animaux et
// les gens qui y sont, et toutes les lumières (three.js refait ses programmes si leur nombre change).

import * as THREE from 'three';

import { gfx } from './gfx.js';
import { insideShell } from './models/insideShell.js';

export const INSIDE_LAYER = 2;
const HIDDEN_LAYER = 1; // ni dessiné, ni touché par le doigt
const REFRESH = 0.5; // (s) : les meubles arrivent, des objets s'ajoutent : on réinscrit le bâtiment
const SHADOW_REFRESHES = 6;
const REACH = 0.5; // (m) autour du bâtiment : ce qui passe la porte se voit encore
const SIDE_SLACK = 1.4; // (m) : un mur à côté de la caméra s'efface avant qu'elle ne soit dans ses solives
// En sortant d'ici, la caméra suit la joueuse à travers la pièce (rien de haut ne la cache) ; ailleurs, elle monte.
const WALK_OUT = ['petmarket', 'pethouse'];
const PORCH = { ahead: 1.3, side: 0.3, high: 7 }; // (m) : la caméra a passé la façade, puis son auvent
const NEAR_DOOR = 7.5; // (m) : plus loin, le bâtiment redevient un mur pour la caméra
const LOOKS = 8; // (points regardés entre la caméra et elle)

// La clé (elle porte les ombres) : direction dans le repère du bâtiment, de l'épaule de la caméra vers le fond.
const KEY = { dir: new THREE.Vector3(-0.42, 1.35, 0.62).normalize(), day: 1.4, night: 0.66, shadow: 0.62 };
const DAY = { key: new THREE.Color(0xfff0dc), sky: new THREE.Color(0xfff3e2), ground: new THREE.Color(0x9a7a5c), window: new THREE.Color(0xf4f8fb) };
const NIGHT = { key: new THREE.Color(0xffd2a0), sky: new THREE.Color(0xffd9b0), ground: new THREE.Color(0x4a3426), window: new THREE.Color(0x1a2740) };
const HEMI = { day: 1.15, night: 0.58 };
const SKY_LIGHT = { day: 0.4, night: 0.12 };
const SUN_PATCH = { base: 0.2, clear: 0.55 };
const SHAFT = { base: 0.05, clear: 0.15 };
const DUST = { base: 0.35, clear: 0.9 };
const GLOW = { day: 0.13, night: 0.5 };
const LAMP = { day: 0.75, night: 3 };
const SHADE = { day: 0.34, night: 0.62 }; // les bords de la pièce, au sol (models/roomShade.js)
const EDGE = { day: 0.5, night: 0.62 }; // … et ceux des murs
const UNLIT = { sky: new THREE.Color(0x8ea6d8), hemi: 0.5 };
const FOG_FREE = { near: 60, far: 400 };

const inscribe = (root) => root.traverse((o) => o.layers.enable(INSIDE_LAYER));

export class InsideView {
  constructor(game) {
    this.game = game;
    this.building = null;
    this.front = null; // le bâtiment d'où elle vient de sortir
    this.isFrontOff = false; // … et sa façade, effacée ?
    this.isLit = true; // les lampes de la pièce (l'écurie : seulement avec l'éclairage acheté, Interiors.js)
    this.guests = new Set(); // ce qui est dans la pièce sans être du bâtiment : animaux, gens, étiquettes
    this.wait = 0;
    this.tmp = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
  }

  /** Passe à l'intérieur du bâtiment b (null : on ressort, tout redevient comme avant). */
  show(b) {
    if (b === this.building) return;
    this.shutFront();
    this.leave();
    this.building = b;
    if (!b) return;
    this.prepare(b);
    if (b.shell) b.shell.group.visible = true;
    this.hideOuter(b, true);
    this.wait = 0;
    this.freshShadows = SHADOW_REFRESHES;
  }

  /** Construit l'intérieur de b s'il ne l'est pas encore (près de la porte : rien à attendre en entrant). */
  prepare(b) {
    if (b.shell || !b.model.inside) return;
    const furniture = b.model.rects.slice(b.model.walls);
    b.shell = insideShell({ furniture, ...b.model.inside });
    b.shell.group.visible = false;
    b.model.group.add(b.shell.group);
  }

  leave() {
    const b = this.building;
    for (const o of this.guests) o.traverse((m) => m.layers.disable(INSIDE_LAYER));
    this.guests.clear();
    this.game.camera.layers.set(0);
    this.building = null;
    if (!b) return;
    if (b.shell) b.shell.group.visible = false;
    b.model.group.traverse((m) => m.layers.disable(INSIDE_LAYER));
    this.showFront(b, false);
    if (!WALK_OUT.includes(b.id)) return;
    this.front = b;
    this.passDoor();
  }

  showFront(b, isOff) {
    this.isFrontOff = isOff;
    if (b.model.doorHinge) b.model.doorHinge.visible = !isOff;
    this.hideOuter(b, isOff);
    this.redrawShadows();
  }

  /**
   * Elle vient de sortir : tant qu'elle est près de la porte, la caméra passe à travers la pièce au lieu de grimper sur
   * le toit (World.passing). Quand elle y est, ni façade ni toit : on voit la joueuse partir, comme par une vitrine.
   */
  passDoor() {
    const b = this.front;
    if (!b) return;
    const isOff = this.isInTheWay(b);
    if (isOff !== this.isFrontOff) this.showFront(b, isOff);
    if (!isOff && !this.isNearDoor(b)) this.front = null;
  }

  /** Plus rien d'effacé (elle entre ailleurs, le lieu change). */
  shutFront() {
    const b = this.front;
    this.front = null;
    if (b && this.isFrontOff) this.showFront(b, false);
  }

  isNearDoor(b) {
    const { x, z } = this.game.player.position;
    const [dx, dz] = [x - b.x, z - b.z];
    return Math.hypot(dx * b.c - dz * b.s, dx * b.s + dz * b.c - b.d / 2) < NEAR_DOOR;
  }

  /** La caméra est-elle dans ce bâtiment, sous son auvent, ou la regarde-t-elle au travers ? */
  isInTheWay(b) {
    const cam = this.game.camera.position;
    const p = this.game.player.position;
    if (cam.y > (this.game.world?.heightAt?.(b.x, b.z) ?? 0) + PORCH.high) return false;
    const isIn = (x, z, side, ahead) => {
      const [dx, dz] = [x - b.x, z - b.z];
      return Math.abs(dx * b.c - dz * b.s) < b.w / 2 + side && Math.abs(dx * b.s + dz * b.c) < b.d / 2 + ahead;
    };
    if (isIn(cam.x, cam.z, PORCH.side, this.game.rig?.mode === 'first' ? 0 : PORCH.ahead)) return true;
    for (let i = 1; i < LOOKS; i++) {
      if (isIn(cam.x + ((p.x - cam.x) * i) / LOOKS, cam.z + ((p.z - cam.z) * i) / LOOKS, 0, 0)) return true;
    }
    return false;
  }

  /** Vrai si e (un animal, quelqu'un) n'est pas dessiné : il est dehors et on est dedans (pas d'étiquette non plus). */
  hides(e) {
    return !!this.building && !this.guests.has(e.root);
  }

  /** Refait la carte d'ombre à la prochaine image (elle l'est toujours en qualité haute). */
  redrawShadows() {
    this.freshShadows -= 1;
    if (this.game.renderer?.shadowMap) this.game.renderer.shadowMap.needsUpdate = true;
  }

  /** Le toit, les murs de la façade et leur doublage : ni dessinés, ni touchés quand on est dedans. */
  hideOuter(b, hidden) {
    for (const part of [b.model.upper, ...(b.model.outer ?? [])]) {
      part.traverse((o) => o.layers.set(hidden ? HIDDEN_LAYER : 0));
      part.visible = !hidden;
    }
  }

  /** Vrai pour ce qui se tient dans la pièce (point du monde). */
  isIn(b, p) {
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    return Math.abs(dx * b.c - dz * b.s) < b.w / 2 + REACH && Math.abs(dx * b.s + dz * b.c) < b.d / 2 + REACH;
  }

  /**
   * Juste avant de dessiner l'image, après le ciel et la lumière du dehors : le calque, les murs à cacher, la lumière.
   * day : 0 la nuit, 1 le jour ; clear : 1 au soleil, 0 sous les nuages.
   */
  frame(dt, { day, clear }) {
    const b = this.building;
    const { game } = this;
    const isOn = !!b && !game.mgmt.active; // (vue d'en haut : tout le lieu)
    this.passDoor();
    game.camera.layers.set(isOn ? INSIDE_LAYER : 0);
    if (!isOn) return;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = REFRESH;
      this.inscribeInside(b, b.model.group);
      // (téléphone : la carte d'ombre est refaite à la demande, farmShadows.js ; ici, le temps que les meubles arrivent)
      if (this.freshShadows > 0) this.redrawShadows();
    }
    this.gather(b);
    this.faceCamera(b);
    this.light(b, day, clear);
  }

  /** Tout le bâtiment, sauf ce que l'intérieur remplace (hideOuter). */
  inscribeInside(b, root) {
    if (root === b.model.upper || b.model.outer?.includes(root)) return;
    root.layers.enable(INSIDE_LAYER);
    for (const c of root.children) this.inscribeInside(b, c);
  }

  /** Lumières, joueur, et tout ce qui est posé dans la scène à l'intérieur de la pièce. */
  gather(b) {
    const { game } = this;
    const { scene, world } = game;
    for (const o of scene.children) {
      if (o.isLight) {
        o.layers.enable(INSIDE_LAYER);
        continue;
      }
      const isHeld = !!o.userData.handheld; // (rênes, longe, laisse : tracées dans le repère du monde)
      if (o === world.group || !(isHeld || o.isGroup || o.isSprite || o === game.tapRing)) continue;
      const here = isHeld || o === game.player.root || ((o.position.x || o.position.z) && this.isIn(b, o.position));
      if (here) {
        inscribe(o);
        this.guests.add(o);
      } else if (this.guests.delete(o)) o.traverse((m) => m.layers.disable(INSIDE_LAYER));
    }
  }

  /** Les côtés entre la caméra et la pièce s'effacent (et la porte avec la façade). */
  faceCamera(b) {
    const { camera } = this.game;
    const dx = camera.position.x - b.x;
    const dz = camera.position.z - b.z;
    const lx = dx * b.c - dz * b.s;
    const lz = dx * b.s + dz * b.c;
    const seen = {
      back: lz > -b.d / 2 + SIDE_SLACK, front: lz < b.d / 2 - SIDE_SLACK, left: lx > -b.w / 2 + SIDE_SLACK, right: lx < b.w / 2 - SIDE_SLACK,
    };
    const isFirst = this.game.rig?.mode === 'first'; // (par ses yeux : toute la pièce, avec son plafond)
    if (b.shell) {
      for (const [name, side] of Object.entries(b.shell.sides)) side.visible = isFirst || seen[name];
      for (const [name, ground] of Object.entries(b.shell.aprons)) ground.visible = !b.shell.sides[name].visible;
      b.shell.ceiling.visible = isFirst;
    }
    if (b.model.doorHinge) b.model.doorHinge.visible = isFirst || seen.front;
  }

  light(b, day, clear) {
    const { scene, world, player } = this.game;
    const { sun, hemi } = world;
    const mix = THREE.MathUtils.lerp;
    const low = gfx.quality === 'low' ? 1.12 : 1; // (téléphone : pas d'ombres portées, un peu plus d'ambiance)
    const lit = Math.max(day, b.model.bright ?? 0); // (un magasin est bien éclairé, même la nuit)
    sun.color.copy(NIGHT.key).lerp(DAY.key, lit);
    sun.intensity = mix(KEY.night, KEY.day, lit);
    sun.shadow.intensity = KEY.shadow;
    world.placeShadowLight(player.position, this.tmp.copy(KEY.dir).applyAxisAngle(this.up, b.rot));
    hemi.color.copy(NIGHT.sky).lerp(DAY.sky, lit);
    hemi.groundColor.copy(NIGHT.ground).lerp(DAY.ground, lit);
    const lamps = this.isLit ? 1 : day; // (sans éclairage, la nuit : juste assez pour s'y retrouver)
    if (!this.isLit) hemi.color.lerp(UNLIT.sky, 1 - day);
    hemi.intensity = mix(this.isLit ? HEMI.night : UNLIT.hemi, HEMI.day, lit) * low;
    scene.environmentIntensity = mix(SKY_LIGHT.night, SKY_LIGHT.day, lit);
    Object.assign(scene.fog, FOG_FREE);
    const M = b.shell?.M;
    if (!M) return;
    M.outdoor.color.copy(NIGHT.window).lerp(DAY.window, day).multiplyScalar(mix(0.9, 1.15, clear * day));
    M.sun.opacity = day * (SUN_PATCH.base + SUN_PATCH.clear * clear);
    M.shaft.opacity = day * (SHAFT.base + SHAFT.clear * clear);
    M.dust.opacity = day * mix(DUST.base, DUST.clear, clear);
    if (!gfx.calm) {
      const time = performance.now() / 1000;
      b.shell.motes.position.set(Math.sin(time * 0.13) * 0.18, Math.sin(time * 0.21) * 0.12, Math.cos(time * 0.17) * 0.18);
    }
    M.shade.opacity = mix(SHADE.night, SHADE.day, lit) * gfx.fine.value;
    M.edge.opacity = mix(EDGE.night, EDGE.day, lit);
    M.glow.opacity = mix(GLOW.night, GLOW.day, day) * lamps;
    M.lamp.emissiveIntensity = mix(LAMP.night, LAMP.day, day) * lamps;
  }
}
