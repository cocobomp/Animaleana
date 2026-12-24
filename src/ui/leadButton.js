// Le gros bouton du cheval mené en main : « 🌿 Lâcher Tempête au pré », « 🏠 Mettre Tempête au box ». Une seule
// action, en haut au milieu sur ordinateur (les pastilles d'état sont en bas), en bas sur téléphone (elles sont en
// haut), grande (72 px de haut) pour un doigt d'enfant ; il arrive en rebondissant (ressort), s'enfonce quand on
// appuie, et reste immobile si l'appareil demande moins d'animations. S'il y a aussi le bouton vert d'à côté (#action),
// celui-ci monte au-dessus.
import { h } from './dom.js';

const STYLE_ID = 'lead-button-style';
const CSS = `
.lead-btn { position: fixed; left: 50%; top: calc(124px + env(safe-area-inset-top, 0px)); z-index: 30;
  min-height: 72px; min-width: 220px; max-width: min(92vw, 520px); padding: 12px 26px; border-radius: 40px;
  display: flex; align-items: center; gap: 12px; font: 700 20px/1.2 inherit; color: var(--primary-ink, #fff);
  background: linear-gradient(180deg, var(--primary-hi, #34a06c), var(--primary, #237a52));
  border: 0; box-shadow: 0 6px 0 var(--primary-edge, #17583a), 0 10px 24px rgba(0, 0, 0, .25);
  transform: translate(-50%, 0) scale(1); transition: transform 160ms cubic-bezier(.34, 1.56, .64, 1), box-shadow 160ms ease-out;
  animation: lead-btn-in 320ms cubic-bezier(.34, 1.56, .64, 1); cursor: pointer; touch-action: manipulation; }
.lead-btn .lead-ico { font-size: 34px; line-height: 1; }
.lead-btn:active { transform: translate(-50%, 5px) scale(.96); box-shadow: 0 1px 0 var(--primary-edge, #17583a), 0 4px 10px rgba(0, 0, 0, .25); }
.lead-btn:focus-visible { outline: 4px solid #ffd54a; outline-offset: 3px; }
@keyframes lead-btn-in { 0% { transform: translate(-50%, 40px) scale(.7); opacity: 0; } 100% { transform: translate(-50%, 0) scale(1); opacity: 1; } }
@media (pointer: coarse), (max-width: 640px) { /* (au-dessus du joystick et des boutons pour courir et tourner) */
  .lead-btn { top: auto; bottom: calc(182px + env(safe-area-inset-bottom, 0px)); min-height: 64px; font-size: 18px; }
  body:has(> .lead-btn) #action { bottom: calc(262px + env(safe-area-inset-bottom, 0px)); }
}
@media (pointer: coarse) and (max-height: 480px) { /* (téléphone couché : entre les boutons et le joystick) */
  .lead-btn { bottom: calc(78px + env(safe-area-inset-bottom, 0px)); max-width: calc(100vw - 420px); }
  body:has(> .lead-btn) #action { bottom: calc(20px + env(safe-area-inset-bottom, 0px)); }
}
@media (prefers-reduced-motion: reduce) { .lead-btn { animation: none; transition: none; } }
`;

function addStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  document.head.append(h('style', { id: STYLE_ID }, CSS));
}

export class LeadButton {
  constructor() {
    this.el = null;
    this.key = '';
  }

  /** Montre le bouton (le même texte : rien ne bouge, il ne rejoue pas son arrivée). */
  show(icon, label, onPress) {
    if (typeof document === 'undefined') return;
    this.onPress = onPress;
    const key = `${icon}${label}`;
    if (this.el && this.key === key) return;
    this.hide();
    addStyle();
    this.key = key;
    this.el = h('button', { class: 'lead-btn', type: 'button', onClick: () => this.onPress?.() },
      h('span', { class: 'lead-ico', 'aria-hidden': 'true' }, icon), h('span', {}, label));
    document.body.append(this.el);
  }

  hide() {
    this.el?.remove();
    this.el = null;
    this.key = '';
  }
}
