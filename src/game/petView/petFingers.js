// Les doigts sur l'animal de « Mon vrai animal » : un doigt le tourne, deux doigts s'en approchent (la molette aussi), un
// toucher sans bouger pose une tache. Le reste de l'écran défile toujours : seule la toile garde ses gestes.

const TURN = 0.0105; // rad par pixel
const TILT = 0.005;
const TAP = { move: 9, time: 450 }; // au-delà de ces pixels ou de ces ms, ce n'est plus un toucher
const WHEEL = 0.0016;
const KEY_STEP = 0.35;
const SPEED_WINDOW = 90; // ms : l'élan se lit sur la fin du geste
const MAX_SPEED = 7; // rad/s : même lancé très fort, il ne fait pas plus d'un quart de tour de plus
const KEYS = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, KEY_STEP / 2], ArrowDown: [0, -KEY_STEP / 2] };

const spread = ([a, b]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
const middle = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/**
 * on : { turn(dx, dy) en radians, release(vitesse), pinch(k, { x, y }), tap({ x, y }) } ; x et y en part de la toile (0 à 1).
 * Renvoie de quoi tout débrancher.
 */
export function listenFingers(canvas, on) {
  const fingers = new Map();
  let start = null; // { x, y, time } du premier doigt ; null dès que ce n'est plus un simple toucher
  let trail = [];
  const place = ({ x, y }) => {
    const box = canvas.getBoundingClientRect();
    return { x: (x - box.left) / Math.max(1, box.width), y: (y - box.top) / Math.max(1, box.height) };
  };

  const down = (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start = fingers.size === 1 ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
    trail = [];
  };

  const move = (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = [...fingers.values()].slice(0, 2);
    const now = { x: e.clientX, y: e.clientY };
    fingers.set(e.pointerId, now);
    if (start && Math.hypot(now.x - start.x, now.y - start.y) > TAP.move) start = null;
    if (fingers.size >= 2) {
      const after = [...fingers.values()].slice(0, 2);
      on.pinch(spread(after) / spread(before), place(middle(after)));
    } else if (!start) {
      trail.push({ dx: now.x - was.x, time: e.timeStamp });
      on.turn((now.x - was.x) * TURN, (now.y - was.y) * TILT);
    }
  };

  const speedAt = (time) => {
    const recent = trail.filter((p) => time - p.time < SPEED_WINDOW);
    const speed = recent.length < 2 ? 0 : (recent.reduce((sum, p) => sum + p.dx, 0) * TURN * 1000) / SPEED_WINDOW;
    return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed));
  };

  const up = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (start && e.type === 'pointerup' && e.timeStamp - start.time < TAP.time) on.tap(place(start));
    else if (!fingers.size) on.release(speedAt(e.timeStamp));
    start = null;
    trail = [];
  };

  const wheel = (e) => {
    e.preventDefault();
    on.pinch(Math.exp(-e.deltaY * WHEEL), place({ x: e.clientX, y: e.clientY }));
  };
  const key = (e) => {
    if (!KEYS[e.key]) return;
    e.preventDefault();
    on.turn(...KEYS[e.key]);
  };

  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, wheel, keydown: key };
  for (const [type, fn] of Object.entries(events)) canvas.addEventListener(type, fn, type === 'wheel' ? { passive: false } : undefined);
  return () => {
    for (const [type, fn] of Object.entries(events)) canvas.removeEventListener(type, fn);
  };
}
