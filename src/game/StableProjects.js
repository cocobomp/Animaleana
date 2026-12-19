// Le projet d'écurie dans le jeu (règles : src/sim/stableProjects.js) : les étapes réussies sont fêtées, et un panneau à
// l'entrée de l'écurie porte le nom de la joueuse et la réputation. Branché par Game (toutes les 2 s, et à l'arrivée à la ferme).

import * as THREE from 'three';

import { PATHS, projectTick, reputation, STAGES } from '../sim/stableProjects.js';
import { t } from '../i18n.js';

const SPOT = { x: -14.2, z: 4.4, turn: 1.25 }; // (devant la façade de l'écurie, tourné vers la cour)
const BOARD = { w: 1.5, h: 0.95, d: 0.06, y: 1.35 };
const POST = { w: 0.09, h: 1.95 };
const TEXTURE = { w: 768, h: 486 };
const TOAST_MS = 6000;
const PLAQUE = { bg: '#23352d', edge: '#b8793e', ink: '#f2eee6', soft: '#b9c6bf', on: '#d69a5c', off: '#3d5147' };

const VOWEL = /^[aeiouyhàâäéèêëîïôöùûüœæ]/i;
/** « Écurie de Léa », « Écurie d'Alex ». */
const stableName = ({ name }) => t(VOWEL.test(name) ? 'pj_signNameVowel' : 'pj_signName', { name });

/** Le plus grand corps de texte (px) qui tient en largeur. */
function fitFont(ctx, text, size, width) {
  let px = size;
  do ctx.font = `700 ${px}px system-ui, sans-serif`;
  while (ctx.measureText(text).width > width && (px -= 4) > 24);
}

function signTexture(profile) {
  const c = document.createElement('canvas');
  c.width = TEXTURE.w;
  c.height = TEXTURE.h;
  const ctx = c.getContext('2d');
  const { rank, points } = reputation(profile);
  ctx.fillStyle = PLAQUE.bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = PLAQUE.edge;
  ctx.lineWidth = 14;
  ctx.strokeRect(20, 20, c.width - 40, c.height - 40);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const write = (text, y, size, color) => {
    fitFont(ctx, text, size, c.width - 120);
    ctx.fillStyle = color;
    ctx.fillText(text, c.width / 2, y);
  };
  write(stableName(profile), 135, 84, PLAQUE.ink);
  write(t(`pj_rank${rank}`), 245, 52, PLAQUE.soft);
  // Une barrette par étape finie, toutes voies confondues.
  const total = PATHS.length * STAGES;
  const step = (c.width - 160) / total;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < points ? PLAQUE.on : PLAQUE.off;
    ctx.fillRect(80 + i * step, 345, step - 10, 40);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function buildSign(profile) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5f4630, roughness: 0.9 });
  const face = new THREE.MeshStandardMaterial({ map: signTexture(profile), roughness: 0.75 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w, BOARD.h, BOARD.d), [wood, wood, wood, wood, face, wood]);
  board.position.set(0, BOARD.y, POST.w / 2 + BOARD.d / 2);
  g.add(board);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(POST.w, POST.h, POST.w), wood);
    post.position.set(side * BOARD.w * 0.36, POST.h / 2, 0);
    g.add(post);
  }
  g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
  return g;
}

export class StableProjects {
  constructor(game) {
    this.game = game;
    this.sign = null;
    this.signKey = null;
  }

  tick() {
    const g = this.game;
    const r = projectTick(g.profile);
    if (r) {
      g.xp('quest');
      g.ui.toast([
        t('pj_stageDone', { path: t(`pj_path_${r.path}`), n: r.stage, total: STAGES, coins: r.reward.coins }),
        r.reward.pad ? t('pj_padWon', { pad: t(`gear_${r.reward.pad}`) }) : null,
        r.rankUp ? t('pj_rankUp', { rank: t(`pj_rank${reputation(g.profile).rank}`) }) : null,
      ].filter(Boolean).join(' '), TOAST_MS);
      g.save();
    }
    this.syncSign();
  }

  /** Le panneau : à la maison, dès la première étape réussie ; refait quand la réputation (ou la langue) change. */
  syncSign() {
    const g = this.game;
    const { points } = reputation(g.profile);
    const key = g.isHome && points ? `${g.profile.id}|${points}|${stableName(g.profile)}` : null;
    if (key === this.signKey) return;
    this.signKey = key;
    this.clear();
    if (!key) return;
    this.sign = buildSign(g.profile);
    this.sign.position.set(SPOT.x, g.world.heightAt(SPOT.x, SPOT.z), SPOT.z);
    this.sign.rotation.y = SPOT.turn;
    g.scene.add(this.sign);
  }

  clear() {
    if (!this.sign) return;
    this.sign.removeFromParent();
    this.sign.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material ?? []].flat()) {
        m.map?.dispose();
        m.dispose();
      }
    });
    this.sign = null;
  }
}
