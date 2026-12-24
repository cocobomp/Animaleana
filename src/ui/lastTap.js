// 👆 Le dernier toucher (doigt, souris, touche d'action) : un message dit juste après y répond, il passe devant les autres
// (src/ui/toastQueue.js). Marcher, au joystick ou au clavier, n'est pas demander quelque chose.

import { ARROW_CODES, MOVE_CODES } from './keys.js';

const WALKING = new Set([...MOVE_CODES, ...ARROW_CODES, 'ShiftLeft', 'ShiftRight']);
const isJoystick = (e) => !!e.target?.closest?.('#joystick');

/** Suit les touchers de la fenêtre win ; renvoie { from, at } (ms, Date.now) : quand il a commencé, et sa dernière nouvelle. */
export function watchTaps(win = globalThis.window) {
  const tap = { from: -Infinity, at: -Infinity };
  const start = () => { tap.from = tap.at = Date.now(); };
  const on = (name, fn) => win.addEventListener(name, fn, { capture: true, passive: true });
  on('pointerdown', (e) => { if (!isJoystick(e)) start(); });
  on('pointerup', (e) => { if (!isJoystick(e)) tap.at = Date.now(); });
  on('keydown', (e) => { if (!e.repeat && !WALKING.has(e.code)) start(); });
  return tap;
}
