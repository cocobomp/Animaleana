// 👆 Un bouton dont le texte change tout seul (tests/focusChoice.test.js) : tant qu'un doigt est dessus, il garde ce qui est écrit,
// et le toucher agit sur ce qu'on a lu en posant le doigt.

/** (ms) Sur iPhone, le clic arrive un peu après le lever du doigt. */
const CLICK_LAG = 400;
/** (ms) Un lever qui n'arriverait jamais (appel, notification) ne le fige pas pour toujours. */
const LONGEST = 5000;

/** Renvoie la question « un doigt est-il posé dessus, ou son clic va-t-il arriver ? ». */
export function watchPress(button, page = window) {
  let finger = null;
  let heldUntil = 0;
  const keep = (ms) => { heldUntil = performance.now() + ms; };
  button.addEventListener('pointerdown', (e) => {
    finger = e.pointerId;
    keep(LONGEST);
  });
  button.addEventListener('click', () => keep(0)); // (c'est fait)
  for (const [type, lag] of [['pointerup', CLICK_LAG], ['pointercancel', 0]]) {
    page.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      keep(lag);
    }, true);
  }
  return () => performance.now() < heldUntil;
}
