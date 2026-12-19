// Scène 3D de l'écran du personnage : grand aperçu qu'on tourne du doigt, caméra qui s'approche du visage quand on
// choisit les cheveux ou la peau. Le personnage vit (respire, cligne des yeux) et regarde la caméra.
import * as THREE from 'three';

import { applyToneMapping } from '../game/gfx.js';
import { disposeModel } from '../game/models/animalModel.js';
import { wearRealHelmet } from '../game/models/avatarHelmet.js';
import { animateAvatarWalk, buildAvatar, removeAvatarShadow, updateAvatarLife } from '../game/models/avatarModel.js';
import { helmetModel } from '../game/models/tackModels.js';
import { setupAvatarStudio } from './avatarStudio.js';

/** Au repos, à peine de trois quarts ; lâché, il y revient doucement. */
const REST_YAW = 0.42;
const DRAG_SPEED = 0.012; // rad par pixel
const RETURN_AFTER = 1.6; // s
const FOV = 26;
const FEET_OUT = 0.14; // pointes des pieds un peu vers l'extérieur (rad)
/** Cadrages (m) : milieu et hauteur vue ; largeur à garder visible. */
const SHOTS = {
  body: { mid: 0.79, height: 1.96, width: 0.86 },
  face: { mid: 1.5, height: 0.52, width: 0.46 },
};
const SHOT_SPEED = 9; // (≈ 300 ms)
const MAX_PIXEL_RATIO = 2;

let stage = null; // un seul contexte WebGL à la fois

const reduced = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
/** Angle équivalent à a, à un tour près, le plus proche de target. */
const nearAngle = (a, target) => target + ((((a - target) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

function listenDrag(el, state) {
  el.style.touchAction = 'pan-y';
  el.style.cursor = 'grab';
  el.addEventListener('pointerdown', (e) => {
    state.drag = { x: e.clientX, yaw: state.yaw, id: e.pointerId };
    el.setPointerCapture?.(e.pointerId);
    el.style.cursor = 'grabbing';
  });
  el.addEventListener('pointermove', (e) => {
    const d = state.drag;
    if (!d || d.id !== e.pointerId) return;
    state.yaw = d.yaw + (e.clientX - d.x) * DRAG_SPEED;
    state.idle = 0;
  });
  const release = () => {
    state.drag = null;
    state.idle = 0;
    el.style.cursor = 'grab';
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
}

function dropAvatar(state) {
  if (!state.avatar) return;
  state.holder.remove(state.avatar.root);
  removeAvatarShadow(state.avatar);
  disposeModel(state.avatar.root);
  state.avatar = null;
}

/** Rend le contexte WebGL (à côté de celui du jeu, la mémoire d'une tablette modeste est comptée). */
function dispose(state) {
  state.running = false;
  if (stage === state) stage = null;
  dropAvatar(state);
  state.studio.dispose();
  state.renderer.dispose();
  try {
    state.renderer.forceContextLoss();
  } catch {
    /* déjà perdu */
  }
  state.renderer.domElement.remove();
}

function frameCamera(state, w, h) {
  const { mid, height, width } = state.shot;
  const view = Math.max(height, (width * h) / w);
  const { camera } = state;
  camera.aspect = w / h;
  camera.position.set(0, mid + 0.1, view / 2 / Math.tan((FOV / 2) * (Math.PI / 180)));
  camera.lookAt(0, mid, 0);
  camera.updateProjectionMatrix();
}

function moveCamera(state, dt) {
  const goal = SHOTS[state.shotName];
  const k = reduced() ? 1 : 1 - Math.exp(-dt * SHOT_SPEED);
  for (const key of ['mid', 'height', 'width']) state.shot[key] += (goal[key] - state.shot[key]) * k;
}

function turn(state, dt) {
  if (!state.drag) {
    state.idle += dt;
    if (state.idle > RETURN_AFTER) state.yaw += (nearAngle(REST_YAW, state.yaw) - state.yaw) * Math.min(1, dt * 2.2);
  }
  state.holder.rotation.y = state.yaw;
}

function drawFrame(state, box) {
  const now = performance.now();
  const dt = Math.min(0.05, (now - state.last) / 1000);
  state.last = now;
  const { avatar, renderer } = state;
  if (avatar) {
    animateAvatarWalk(avatar, 0, 0);
    state.life.face = -nearAngle(state.yaw, 0);
    // (de dos, il ne se tord pas le cou)
    if (Math.abs(state.life.face) > 1.4) state.life.face = 0;
    updateAvatarLife(avatar, dt, state.life);
    avatar.legs?.forEach((leg, i) => { leg.rotation.y = (i === 0 ? 1 : -1) * FEET_OUT; });
    state.studio.sync(avatar);
  }
  const w = box.clientWidth || 240;
  const h = box.clientHeight || 300;
  const px = renderer.getPixelRatio();
  if (renderer.domElement.width !== Math.floor(w * px) || renderer.domElement.height !== Math.floor(h * px)) renderer.setSize(w, h, false);
  moveCamera(state, dt);
  frameCamera(state, w, h);
  turn(state, dt);
  renderer.render(state.scene, state.camera);
}

/** Ouvre la scène dans box. Renvoie { canvas, show(look, { helmet, shot }), dispose }. */
export function openAvatarStage(box) {
  if (stage) dispose(stage);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  applyToneMapping(renderer);
  const scene = new THREE.Scene();
  const state = {
    renderer, scene, camera: new THREE.PerspectiveCamera(FOV, 1, 0.1, 50), studio: setupAvatarStudio(renderer, scene),
    holder: new THREE.Group(), avatar: null, running: true, yaw: REST_YAW, drag: null, idle: 99, last: performance.now(),
    shotName: 'body', shot: { ...SHOTS.body },
    // Aucun geste d'attente : rien ne cache le visage.
    life: { speed: 0, noGestures: true, face: 0 },
  };
  stage = state;
  scene.add(state.holder);
  listenDrag(renderer.domElement, state);
  const loop = () => {
    if (!state.running) return;
    if (!renderer.domElement.isConnected) {
      dispose(state); // (écran quitté autrement que par « Terminé »)
      return;
    }
    drawFrame(state, box);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return {
    canvas: renderer.domElement,
    get avatar() { return state.avatar; },
    shot(name) { state.shotName = name; },
    /** Reconstruit le personnage. helmet : { item, color } à poser sur sa tête, ou null. */
    show(look, helmet = null) {
      dropAvatar(state);
      const avatar = buildAvatar({ ...look, closeUp: true, ...(helmet ? { helmet: true } : {}) });
      state.avatar = avatar;
      state.holder.add(avatar.root);
      state.studio.setAvatar(avatar, state.holder);
      if (!helmet) return;
      const put = () => wearRealHelmet(avatar, helmetModel(helmet.item, helmet.color));
      if (!put()) avatar.onBody = put;
    },
    dispose: () => dispose(state),
  };
}
