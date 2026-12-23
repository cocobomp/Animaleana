// Le voile d'une porte qu'on passe : l'image devient sombre d'un coup, puis s'éclaircit en un quart de seconde. Il cache
// le changement de décor (la façade disparaît, la pièce apparaît, la caméra se cale) et le petit temps qu'il prend. Au-dessus
// du jeu, sous les boutons ; un simple fondu, sans mouvement.

const FADE_MS = 280;
const COLOR = '#120d09';

export class RoomVeil {
  constructor(canvas) {
    this.canvas = canvas;
    this.node = null;
  }

  drop() {
    if (!this.canvas?.after) return;
    if (!this.node) {
      this.node = document.createElement('div');
      Object.assign(this.node.style, { position: 'fixed', inset: '0', background: COLOR, opacity: '0', pointerEvents: 'none' });
      this.canvas.after(this.node);
    }
    this.node.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-out' });
  }
}
