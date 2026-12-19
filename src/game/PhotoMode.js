// Le mode photo : la ferme s'arrête, la caméra se libère. On choisit la focale, l'heure, un filtre et un cadre, on cache
// l'interface et on déclenche. L'image reste sur l'appareil (src/ui/photoStore.js). Réglages et calculs :
// src/sim/photoMode.js ; le panneau : src/ui/photoMode.js. Branché par Game (frame, onKey, onTap).

import * as THREE from 'three';

import { clampCamera, cropOf, developPixels, fovOf, frameOf, LENS, photoFileName, zoomLens } from '../sim/photoMode.js';
import { PLACES } from '../sim/places.js';
import { addStat } from '../sim/profile.js';
import { L, t } from '../i18n.js';
import { PhotoPanel } from '../ui/photoMode.js';
import { savePhoto } from '../ui/photoStore.js';
import { renderForPhoto } from './wishBubble.js';

const SPEED = 3.2; // (m/s de la caméra libre ; × 2,5 en courant)
const RUN = 2.5;
const LOOK = { mouse: 0.0032, touch: 0.005, max: 1.45, reference: 35 };
const START_BACK = 5; // (m : en partant d'une vue à la 1re personne)
const LONG_SIDE = 2200; // (px de l'image enregistrée, au plus)
const JPEG = 0.92;
const NEAR = 0.1;
const TORCH = 6; // (lanterne du joueur la nuit, comme Game.frame)
const CAPTION = { size: 0.032, bottom: 2.4 }; // (part du petit côté ; marge du bas d'un tirage, × la bordure)

const toBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Photo : image impossible à encoder'))), 'image/jpeg', JPEG);
});

export class PhotoMode {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.busy = false;
  }

  /** Pas pendant un trajet, la vue d'ensemble, un soin ou une fenêtre. */
  canEnter() {
    const g = this.game;
    return !this.active && g.running && !g.warming && !g.mgmt.active && !g.tripFlow.active && !g.tripFlow.view && !g.ui.minigameOpen && !g.ui.isBlocking();
  }

  enter() {
    const g = this.game;
    if (!this.canEnter()) {
      if (g.running) g.ui.toast(t('ph_notNow'), 3000);
      return false;
    }
    const cam = g.camera;
    this.saved = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, near: cam.near, avatar: g.player.avatar.root.visible };
    this.settings = { lens: LENS.start, hour: g.hour, filter: 'none', frame: 'full' };
    const angles = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
    this.yaw = angles.y;
    this.pitch = angles.x;
    if (g.rig.mode === 'first') cam.position.addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion), START_BACK);
    g.player.avatar.root.visible = true;
    this.unfade();
    this.rise = 0;
    this.active = true;
    g.ui.closePanel();
    document.body.classList.add('photo-mode');
    this.panel = new PhotoPanel(this);
    g.ui.root.append(this.panel.el);
    g.audio.ui('ok');
    return true;
  }

  exit() {
    if (!this.active) return;
    const g = this.game;
    const { pos, quat, fov, near, avatar } = this.saved;
    this.active = false;
    g.camera.position.copy(pos);
    g.camera.quaternion.copy(quat);
    g.camera.fov = fov;
    g.camera.near = near;
    g.camera.updateProjectionMatrix();
    g.player.avatar.root.visible = avatar;
    g.renderer.domElement.style.filter = '';
    document.body.classList.remove('photo-mode');
    this.panel.dispose();
    this.panel = null;
  }

  /** Les murs rendus transparents devant la joueuse (Game.fadeOccluders) redeviennent pleins. */
  unfade() {
    for (const o of this.game.faded ?? []) {
      o.material = o.userData.solidMat;
      o.castShadow = true;
    }
    this.game.faded?.clear();
  }

  set(key, value) {
    this.settings[key] = value;
    this.panel.sync();
  }

  /** Une touche pendant le mode photo. Renvoie true : le jeu ne la reçoit pas. */
  onKey(code) {
    if (!this.active) {
      if (code !== 'KeyF') return false;
      this.enter();
      return true;
    }
    if (code === 'Escape' || code === 'KeyF') {
      if (!this.panel.back()) this.exit();
    } else if (code === 'Space' || code === 'Enter') this.shoot();
    else if (code === 'KeyH') this.panel.toggleHidden();
    return true;
  }

  /** Toucher l'image : l'interface cachée revient. */
  onTap() {
    if (!this.active) return false;
    this.panel.reveal();
    return true;
  }

  /** Une image du mode photo ; false si on n'y est pas (la ferme continue). */
  frame(dt) {
    if (!this.active) return false;
    const g = this.game;
    this.fly(dt, g.input.poll());
    this.light();
    renderForPhoto(g);
    return true;
  }

  fly(dt, { move, run, look, zoom, keyLook }) {
    const cam = this.game.camera;
    const { keys } = this.game.input;
    if (zoom) this.set('lens', zoomLens(this.settings.lens, zoom));
    // (une longue focale grossit aussi le geste : la vue tourne moins vite)
    const fine = Math.min(1, LOOK.reference / this.settings.lens);
    const speed = (matchMedia('(pointer: coarse)').matches ? LOOK.touch : LOOK.mouse) * fine;
    this.yaw -= look.dx * speed + keyLook.x * dt * fine;
    this.pitch = THREE.MathUtils.clamp(this.pitch - look.dy * speed - keyLook.y * dt * fine, -LOOK.max, LOOK.max);
    const up = this.rise + (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    const step = SPEED * (run ? RUN : 1) * dt;
    const next = {
      x: cam.position.x + (-Math.sin(this.yaw) * move.y + Math.cos(this.yaw) * move.x) * step,
      y: cam.position.y + up * step * 0.6,
      z: cam.position.z + (-Math.cos(this.yaw) * move.y - Math.sin(this.yaw) * move.x) * step,
    };
    const { world, player } = this.game;
    // (jamais dans un mur ; déjà dedans — une vue en coupe — on peut en sortir)
    const blocked = world.insideBuilding(next.x, next.y, next.z) && !world.insideBuilding(cam.position.x, cam.position.y, cam.position.z);
    if (!blocked) cam.position.copy(clampCamera(next, player.position, (x, z) => world.heightAt(x, z)));
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.fov = fovOf(this.settings.lens, cam.aspect);
    cam.near = NEAR;
    cam.updateProjectionMatrix();
  }

  /** L'heure choisie, pour la photo seulement : l'horloge de la ferme ne bouge pas. */
  light() {
    const g = this.game;
    const { day } = g.world.updateSky(this.settings.hour, g.weather, g.player.position, g.sun);
    g.player.torch.intensity = (1 - day) * TORCH;
  }

  /** Déclenche : l'image est refaite en haute définition, développée, encadrée, puis gardée sur l'appareil. */
  async shoot() {
    if (!this.active || this.busy) return;
    this.busy = true;
    try {
      const g = this.game;
      const canvas = this.develop();
      this.panel.flash();
      const name = g.player.mount?.data.name ?? g.profile.name;
      const blob = await toBlob(canvas);
      const photo = await savePhoto({ blob, name: photoFileName(name, new Date()), at: Date.now() });
      addStat(g.profile, 'photoShots');
      this.panel?.taken(photo);
    } catch (err) {
      console.error('Photo non gardée', err);
      this.panel?.failed();
    } finally {
      this.busy = false;
    }
  }

  develop() {
    const g = this.game;
    const { renderer } = g;
    const src = renderer.domElement;
    const ratio = renderer.getPixelRatio();
    const size = renderer.getSize(new THREE.Vector2());
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    try {
      renderer.setPixelRatio(Math.max(ratio, LONG_SIDE / Math.max(size.x, size.y)));
      renderForPhoto(g);
      const crop = cropOf(this.settings.frame, src.width, src.height);
      const k = Math.min(1, LONG_SIDE / Math.max(crop.w, crop.h));
      const w = Math.round(crop.w * k);
      const h = Math.round(crop.h * k);
      const border = Math.round(frameOf(this.settings.frame).border * Math.min(w, h));
      const foot = border ? Math.round(border * CAPTION.bottom) : 0;
      canvas.width = w + border * 2;
      canvas.height = h + border + foot;
      ctx.fillStyle = '#f7f4ee';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(src, crop.x, crop.y, crop.w, crop.h, border, border, w, h);
      const image = ctx.getImageData(border, border, w, h);
      developPixels(image.data, this.settings.filter);
      ctx.putImageData(image, border, border);
      if (border) this.caption(ctx, { x: border, y: border + h + foot / 2, size: Math.round(w * CAPTION.size) });
    } finally {
      renderer.setPixelRatio(ratio);
    }
    return canvas;
  }

  /** Sous un tirage : « Ténor · Normandie · jour 12 ». */
  caption(ctx, { x, y, size }) {
    const g = this.game;
    ctx.fillStyle = '#1b211e';
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const who = g.player.mount?.data.name ?? g.profile.name;
    ctx.fillText([who, L(PLACES[g.profile.place]?.name), t('day', { n: g.day })].filter(Boolean).join('  ·  '), x, y);
  }
}
