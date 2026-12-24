// 🍼 « Rosie va avoir ses chiots ! » : la fenêtre qui prévient (avec un son, une seule fois), et la pastille « Rosie
// t'attend » qui reste à l'écran tant qu'on n'y est pas allé. Rien ne naît sans la joueuse (src/game/Babies.js).

import { h } from './dom.js';
import { t } from '../i18n.js';
import { audio } from '../game/audio.js';
import { animalPic } from './animalPic.js';
import { readyText } from './babiesSheet.js';
import './babies.css';

const PIC = { w: 168, h: 126 };

export class BabiesCall {
  /** actions : { go(a) } : « J'y vais ». */
  constructor(ui, actions) {
    this.ui = ui;
    this.actions = actions;
    this.shown = null;
    this.pill = h('button', { type: 'button', id: 'babies-pill', hidden: true, onClick: () => this.shown && actions.go(this.shown) });
    ui.root.append(this.pill);
  }

  /** ready : les mamans qui attendent (vide : rien à dire maintenant). isBeside : à côté d'elle, le gros bouton suffit. */
  update(ready, { isBeside = false } = {}) {
    const a = ready[0] ?? null;
    if (a && !a.pregnant.told) {
      a.pregnant.told = true;
      this.announce(a);
    }
    this.pill.hidden = !a || isBeside;
    const key = a ? `${a.id}|${a.name}` : '';
    if (key === this.key) return;
    this.key = key;
    this.shown = a;
    if (!a) return;
    this.pill.replaceChildren(h('span', { class: 'bb-pill-icon', 'aria-hidden': 'true' }, '🍼'),
      h('span', { class: 'bb-pill-text' }, h('b', {}, t('bb_waitsYou', { name: a.name })), h('small', {}, t('bb_go'))));
  }

  /** La fenêtre : sa photo, une phrase, un gros bouton. */
  announce(a) {
    const { ui } = this;
    audio.minigame('done');
    audio.animal(a.species, 'neutral', a.id);
    ui.showModal([h('div', { class: 'bb-call' },
      h('div', { class: 'bb-call-pic' }, animalPic(ui.game, a, PIC.w, PIC.h, 'bb-pic')),
      h('h3', {}, readyText(a)),
      h('p', {}, t('bb_waitsText')),
      h('button', { type: 'button', class: 'primary big-action bb-go', onClick: () => { ui.hideModal(); this.actions.go(a); } }, `💛 ${t('bb_go')}`),
      h('button', { type: 'button', class: 'bb-later', onClick: () => ui.hideModal() }, t('bb_later')))]);
  }

  hide() {
    this.key = '';
    this.shown = null;
    this.pill.hidden = true;
  }
}
