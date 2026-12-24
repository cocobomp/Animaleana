// 👆 Un pouce sur le joystick, l'autre sur un bouton (src/ui/secondFinger.js) : le bouton répond, une seule fois.
import { beforeEach, describe, expect, it } from 'vitest';

import { listenSecondFinger } from '../src/ui/secondFinger.js';

globalThis.MouseEvent ??= class extends Event {
  constructor(type, init) {
    super(type, init);
    Object.assign(this, { clientX: init.clientX, clientY: init.clientY });
    Object.defineProperty(this, 'detail', { value: init.detail });
  }
};

const JOYSTICK = 1;
const THUMB = 2;
let page;
let clicks;

/** Un bouton de 60 px, à x pixels du bord ; ses clics remontent à la page, comme dans un vrai document. */
function buttonAt(x) {
  const button = new EventTarget();
  Object.assign(button, {
    isConnected: true, classList: { add() {}, remove() {} },
    closest: () => button,
    getBoundingClientRect: () => ({ left: x, right: x + 60, top: 0, bottom: 60, width: 60 }),
  });
  button.addEventListener('click', (e) => clicks.push({ button, detail: e.detail }));
  return button;
}

const joystick = { closest: () => null };
const finger = (type, id, target, x = 30, y = 30) => {
  const e = Object.assign(new Event(type), { pointerType: 'touch', pointerId: id, isPrimary: id === JOYSTICK, clientX: x, clientY: y });
  Object.defineProperty(e, 'target', { value: target });
  page.dispatchEvent(e);
};
/** Le clic que le navigateur fait lui-même (detail 0 : au clavier) ; renvoie s'il arrive jusqu'au bouton. */
const nativeClick = (target, detail = 1) => {
  const e = new Event('click', { cancelable: true });
  Object.defineProperties(e, { target: { value: target }, isTrusted: { value: true }, detail: { value: detail } });
  return page.dispatchEvent(e);
};

beforeEach(() => {
  page = new EventTarget();
  clicks = [];
  listenSecondFinger(page);
});

describe('le deuxième doigt', () => {
  it('le joystick tenu, le bouton touché de l’autre pouce répond une fois, comme au doigt', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, joystick);
    finger('pointerdown', THUMB, trot);
    expect(clicks).toHaveLength(0); // (au lever, comme partout)
    finger('pointerup', THUMB, trot);
    expect(clicks).toEqual([{ button: trot, detail: 1 }]);
    finger('pointerdown', 3, trot);
    finger('pointerup', 3, trot);
    expect(clicks).toHaveLength(2);
  });

  it('le doigt glisse hors du bouton, ou le navigateur fait défiler : rien', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, joystick);
    finger('pointerdown', THUMB, trot);
    finger('pointerup', THUMB, trot, 120);
    finger('pointerdown', THUMB, trot);
    finger('pointercancel', THUMB, trot);
    finger('pointerup', THUMB, trot);
    expect(clicks).toHaveLength(0);
  });

  it('un bouton grisé ou retiré de l’écran entre-temps ne répond pas', () => {
    for (const change of [{ disabled: true }, { isConnected: false }]) {
      const trot = buttonAt(0);
      finger('pointerdown', JOYSTICK, joystick);
      finger('pointerdown', THUMB, trot);
      Object.assign(trot, change);
      finger('pointerup', THUMB, trot);
    }
    expect(clicks).toHaveLength(0);
  });

  it('un doigt tout seul : c’est le clic du navigateur, et lui seul', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, trot);
    finger('pointerup', JOYSTICK, trot);
    expect(clicks).toHaveLength(0);
    expect(nativeClick(trot)).toBe(true);
  });

  it('un navigateur qui fait aussi son clic : le double est arrêté, pas le toucher d’après', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, joystick);
    finger('pointerdown', THUMB, trot);
    finger('pointerup', THUMB, trot);
    expect(nativeClick(trot)).toBe(false);
    expect(nativeClick(trot, 0)).toBe(true); // (Entrée au clavier : un vrai clic)
    finger('pointerdown', THUMB, trot);
    finger('pointerup', THUMB, trot);
    finger('pointerup', JOYSTICK, joystick);
    finger('pointerdown', JOYSTICK, trot); // (il a lâché le joystick et retouche le bouton, d'un seul doigt)
    finger('pointerup', JOYSTICK, trot);
    expect(nativeClick(trot)).toBe(true);
  });

  it('le bouton d’abord, le joystick ensuite : le bouton répond aussi', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, trot);
    finger('pointerdown', THUMB, joystick);
    finger('pointerup', JOYSTICK, trot);
    expect(clicks).toHaveLength(1);
  });

  it('la souris et le clavier ne passent pas par là', () => {
    const trot = buttonAt(0);
    finger('pointerdown', JOYSTICK, joystick);
    const e = Object.assign(new Event('pointerdown'), { pointerType: 'mouse', pointerId: 9, isPrimary: true });
    Object.defineProperty(e, 'target', { value: trot });
    page.dispatchEvent(e);
    expect(clicks).toHaveLength(0);
    expect(nativeClick(trot)).toBe(true);
  });
});
