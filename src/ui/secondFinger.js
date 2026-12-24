// 👆 Le deuxième doigt (tests/secondFinger.test.js). Un pouce tient le joystick, l'autre touche « Trot » ou « Descendre » : le
// navigateur ne fabrique de « click » que pour un doigt tout seul, et rien ne se passait. Ici, un doigt posé puis levé sur un
// bouton pendant qu'un autre touche l'écran fait son clic ; s'il glisse dehors, rien. Un doigt seul, la souris, le clavier et
// les lecteurs d'écran gardent le clic du navigateur.

const BUTTONS = 'button, a[href], summary, [role="button"]';
/** (px) Le doigt roule un peu en se levant : il est encore sur le bouton. */
const SLACK = 10;
/** (ms) Un navigateur qui ferait son clic lui aussi, juste après : ce double-là ne compte pas. */
const ECHO = 500;
const PRESSED = 'is-pressed';

/** Ce doigt est-il encore sur le bouton (toujours affiché, et pas grisé) ? */
function isOn(button, { clientX: x, clientY: y }) {
  if (!button.isConnected || button.disabled) return false;
  const r = button.getBoundingClientRect();
  return r.width > 0 && x > r.left - SLACK && x < r.right + SLACK && y > r.top - SLACK && y < r.bottom + SLACK;
}

/** Comme le clic du navigateur (detail 1 : au doigt, pas au clavier). */
const clickWith = (button, { clientX, clientY }) => button.dispatchEvent(new MouseEvent('click', {
  bubbles: true, cancelable: true, composed: true, detail: 1, clientX, clientY,
}));

export function listenSecondFinger(page = window) {
  const fingers = new Map(); // les doigts posés : { button, isAlone }
  let echoUntil = 0;

  const lift = (e) => {
    const finger = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    finger?.button?.classList.remove(PRESSED);
    return finger;
  };

  page.addEventListener('pointerdown', (e) => {
    echoUntil = 0;
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) fingers.clear(); // (le premier posé : il n'y en a pas d'autre)
    fingers.set(e.pointerId, { button: e.target.closest?.(BUTTONS), isAlone: true });
    if (fingers.size < 2) return;
    for (const finger of fingers.values()) finger.isAlone = false;
    fingers.get(e.pointerId).button?.classList.add(PRESSED);
  }, true);

  // (après tous les autres écouteurs du lever, comme le clic du navigateur)
  page.addEventListener('pointerup', (e) => {
    const finger = lift(e);
    if (!finger?.button || finger.isAlone || !isOn(finger.button, e)) return;
    echoUntil = performance.now() + ECHO;
    clickWith(finger.button, e);
  });

  page.addEventListener('pointercancel', lift, true); // (le navigateur fait défiler la page : ce n'était pas un toucher)

  page.addEventListener('click', (e) => {
    if (!e.isTrusted || e.detail === 0 || performance.now() > echoUntil) return; // (detail 0 : le clavier)
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
}
