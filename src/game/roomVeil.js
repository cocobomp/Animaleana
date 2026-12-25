// Le voile d'une porte qu'on passe : l'image devient sombre d'un coup, puis s'éclaircit en un quart de seconde. Il cache
// le changement de décor (la façade disparaît, la pièce apparaît, la caméra se cale) et le petit temps qu'il prend. Au-dessus
// du jeu, sous les boutons ; un simple fondu, sans mouvement. Si la pièce n'est pas encore prête (laterWarmup.js), il reste
// sombre jusque-là.

const FADE_MS = 280;
const COLOR = '#120d09';
const LOOK_MS = 50;
const LONGEST_MS = 6000; // une pièce qui n'en finit pas se montre comme elle est

export class RoomVeil {
  constructor(canvas) {
    this.canvas = canvas;
    this.node = null;
    this.timer = 0;
  }

  /** isWaiting() : la pièce n'est pas prête, le voile reste. */
  drop(isWaiting = () => false) {
    if (!this.canvas?.after) return;
    if (!this.node) {
      this.node = document.createElement('div');
      Object.assign(this.node.style, { position: 'fixed', inset: '0', background: COLOR, opacity: '0', pointerEvents: 'none' });
      this.canvas.after(this.node);
    }
    clearTimeout(this.timer);
    const until = performance.now() + LONGEST_MS;
    const lift = () => {
      if (isWaiting() && performance.now() < until) {
        this.node.style.opacity = '1';
        this.timer = setTimeout(lift, LOOK_MS);
        return;
      }
      this.node.style.opacity = '0';
      this.node.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-out' });
    };
    lift();
  }
}
