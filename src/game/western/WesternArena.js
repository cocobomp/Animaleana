// L'arène western pendant une épreuve : le décor de rondins remplace les lices blanches et le portique de la carrière (la
// tribune et le sable restent), puis tout est rangé et libéré : la ferme ne porte rien le reste du temps.
import * as THREE from 'three';

import { t } from '../../i18n.js';
import { SHOWGROUND } from '../../sim/activities.js';
import { arenaDecorModel, GATE } from './arenaModel.js';
import { stringLights } from './stringLights.js';
import { windPump } from './windPump.js';

const PUMP_AT = [-29.5, 7.5]; // (derrière la barrière du fond)
const LIGHT_FADE = 1.5;
const WINDOWS = 0.85; // (éclat des fenêtres le soir)
const BEHIND_GATE = 1.4; // (m avant l'entrée : la caméra passe derrière, on la cache)
const BEHIND_RAIL = 0.2; // (m avant la barrière de la tribune)
const LOOKS_AWAY = 0.12; // (la caméra tourne le dos à la tribune)

/** Libère tout ce que porte un groupe (les photos partagées restent). */
export function disposeTree(root) {
  root.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isSprite) return;
    if (!o.isSprite) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      for (const map of [m.map, m.alphaMap]) if (map && !map.userData?.shared) map.dispose();
      m.dispose();
    }
    if (o.isInstancedMesh) o.dispose();
  });
}

export class WesternArena {
  constructor(game) {
    this.game = game;
    const S = SHOWGROUND;
    this.root = new THREE.Group();
    this.root.position.set(S.x, game.world.heightAt(S.x, S.z), S.z);
    this.decor = arenaDecorModel(S.hw, S.hd, { gate: t('we_sign'), town: t('we_town') });
    this.root.add(this.decor);
    this.pump = windPump();
    this.pump.position.set(PUMP_AT[0], 0, PUMP_AT[1]);
    this.root.add(this.pump);
    this.buildLights();
    this.colliders = [];
    this.block({ x: S.hw, z: 0, hd: GATE }); // (la porte est fermée derrière lui)
    this.root.userData.standsStill = true; // (sur téléphone, ses barrières font de l'ombre comme le décor : farmShadows.js)
    game.scene.add(this.root);
    this.hideShowground();
    this.time = 0;
    this.light(this.dark());
  }

  buildLights() {
    this.lights = stringLights(this.decor.userData.lights);
    this.root.add(this.lights.group);
  }

  /** Les ampoules et les fenêtres de la cabane, de 0 (jour) à 1 (nuit). */
  light(k) {
    this.glow = k;
    this.lights.set(k);
    this.decor.userData.windows.emissiveIntensity = k * WINDOWS;
  }

  /** La caméra recule derrière l'entrée ou dans la tribune : ce qui masquerait le cheval s'efface. */
  clearView() {
    const { position, matrixWorld } = this.game.camera;
    const { front, near } = this.decor.userData;
    front.visible = position.x - this.root.position.x < SHOWGROUND.hw - BEHIND_GATE;
    near.visible = position.z - this.root.position.z < SHOWGROUND.hd - BEHIND_RAIL || matrixWorld.elements[10] < LOOKS_AWAY;
    if (this.stand) this.stand.visible = near.visible; // (avec le public assis dedans)
  }

  /** La nuit, ou un temps sombre : les ampoules s'allument. */
  dark() {
    const { hour } = this.game;
    return hour >= 18.5 || hour < 7 || this.game.weather === 'storm' ? 1 : 0;
  }

  /** Les lices, le portique, la cabane et les mâts de la carrière sont cachés le temps de l'épreuve. */
  hideShowground() {
    const model = this.game.world.showground;
    this.stand = model?.userData.stand;
    const keep = new Set([model?.userData.sand, model?.userData.stand]);
    this.hidden = (model?.children ?? []).filter((c) => c.visible && !keep.has(c));
    for (const c of this.hidden) c.visible = false;
  }

  add(object) {
    this.root.add(object);
    return object;
  }

  /** Un obstacle plein ({ x, z, hw, hd }, repère de la carrière) : le cheval ne le traverse pas. */
  block(box) {
    const c = { hw: 0.1, hd: 0.1, ...box, x: box.x + SHOWGROUND.x, z: box.z + SHOWGROUND.z, kind: 'western' };
    this.colliders.push(c);
    this.game.world.colliders.push(c);
    return c;
  }

  unblock(c) {
    this.colliders = this.colliders.filter((x) => x !== c);
    const { world } = this.game;
    world.colliders = world.colliders.filter((x) => x !== c);
  }

  update(dt) {
    this.time += dt;
    this.pump.userData.turn(dt, this.time);
    this.clearView();
    const want = this.dark();
    if (Math.abs(want - this.glow) < 0.001) return;
    this.light(this.glow + (want - this.glow) * Math.min(1, dt * LIGHT_FADE));
  }

  dispose() {
    for (const c of [...this.hidden, this.stand]) if (c) c.visible = true;
    for (const c of [...this.colliders]) this.unblock(c);
    this.root.removeFromParent();
    disposeTree(this.root);
  }
}
