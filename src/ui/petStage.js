// L'animal de « Mon vrai animal » à l'écran : sa vue 3D (src/game/petView/petView.js), sa photo dans le coin pour comparer, et
// ce qui se pose dessus. Sans 3D (un vieil appareil), une image refaite à chaque changement. (src/ui/petMaker.js)

import { h, reducedMotion } from './dom.js';
import { t } from '../i18n.js';
import { openPetView } from '../game/petView/openPetView.js';
import { restSide } from '../game/petView/petSights.js';
import { thumb } from '../game/thumbScenes.js';
import { draftAnimal, isSameBody } from '../sim/petDraft.js';
import { SPECIES } from '../sim/species.js';
import { lookThumbSpec } from './animalPic.js';

const STILL = { w: 320, h: 240 };
const PORTRAIT = { w: 160, h: 120 };

export class PetStage {
  /** photo : un canvas, ou null ; onTouch : voir PetView. */
  constructor(ui, draft, { photo, onTouch }) {
    Object.assign(this, { ui, draft, photo, onTouch });
    this.view = null;
    this.still = null;
    this.tools = h('div', { class: 'mk-tools' });
    this.photoButton = photo && h('button', {
      class: 'mk-photo is-big', 'aria-label': t('mk_photo'), onClick: () => this.photoButton.classList.toggle('is-big'),
    }, photo, h('span', { class: 'pp-beam', 'aria-hidden': 'true' }));
    // (la photo se pose au-dessus de sa queue, jamais sur sa tête)
    this.el = h('div', { class: `mk-stage${restSide(draft.look.marks) === 'right' ? ' is-facing-right' : ''}`, onPointerdown: () => this.el.classList.add('is-turned') },
      !photo && h('span', { class: 'mk-egg', 'aria-hidden': 'true' }, SPECIES[draft.species].emoji),
      h('p', { class: 'mk-wait', role: 'status' }, t('mk_wait', { g: draft.sex })),
      h('p', { class: 'mk-turn', 'aria-hidden': 'true' }, `👆 ${t('mk_turn', { g: draft.sex })}`),
      this.photoButton, this.tools);
  }

  /** De quel côté on le voit. */
  get seenSide() {
    return this.view?.orbit.seenSide;
  }

  async open() {
    const { ui } = this;
    const view = await openPetView({ game: ui.game, animal: draftAnimal(this.draft), isStill: reducedMotion(), onTouch: this.onTouch });
    if (this.isClosed) return view?.dispose();
    if (!view) return this.showStill();
    ui.vxCover = (ui.vxCover ?? 0) + 1; // (la ferme, cachée derrière, ne se dessine plus)
    const shown = this.draft;
    this.view = view;
    this.el.prepend(view.canvas);
    const fit = () => view.resize(this.el.clientWidth, this.el.clientHeight);
    this.watcher = new ResizeObserver(fit);
    this.watcher.observe(this.el);
    fit();
    await view.open();
    this.arrive();
    return this.show(this.draft, shown);
  }

  /** Il est là : sa photo file dans le coin, pour comparer. */
  arrive() {
    this.el.classList.add('is-ready');
    this.photoButton?.classList.remove('is-big');
  }

  showStill() {
    const { emoji } = SPECIES[this.draft.species];
    const pic = thumb(this.ui.game, lookThumbSpec(this.draft), { ...STILL, emoji, cls: 'mk-still', urgent: true, alt: '', hold: 'photo-pet' });
    this.still?.remove();
    this.still = pic;
    this.el.prepend(pic);
    this.el.classList.add('is-still');
    this.arrive();
  }

  /** Montre cet état : des taches se repeignent sur place, le reste refait l'animal. */
  show(draft, before = this.draft) {
    this.draft = draft;
    if (this.still) return this.showStill();
    if (!this.view || draft === before) return null;
    return isSameBody(draft, before) ? this.view.setMarks(draft.look) : this.view.show(draftAnimal(draft));
  }

  visit(place) {
    this.view?.visit(place);
  }

  /** Les boutons de la tache désignée, posés sur l'image. */
  setTools(tools) {
    this.tools.replaceChildren(...(tools ? [tools] : []));
  }

  /** Une image de lui, comme on le voit (pour la question de son nom). */
  portrait() {
    const { w, h: height } = PORTRAIT;
    const picture = this.view?.portrait(w * 2, height * 2);
    if (picture) return h('span', { class: 'cross-confirm mk-portrait' }, picture);
    return thumb(this.ui.game, lookThumbSpec(this.draft), { w, h: height, emoji: SPECIES[this.draft.species].emoji, cls: 'cross-confirm', urgent: true, alt: '' });
  }

  close() {
    this.isClosed = true;
    this.watcher?.disconnect();
    if (!this.view) return;
    this.view.dispose();
    this.ui.vxCover = Math.max(0, (this.ui.vxCover ?? 1) - 1);
  }
}
