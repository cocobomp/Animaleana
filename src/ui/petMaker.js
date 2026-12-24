// 📷 L'écran de « Mon vrai animal » : lui en 3D, qu'on tourne du doigt, et dessous de quoi le corriger, en onglets (sa race,
// sa couleur, ses taches, lui). Tout se voit tout de suite, tout s'annule. Règles : src/sim/petDraft.js ; ce que l'enfant
// écrit : src/sim/markWords.js ; l'animal à l'écran : src/ui/petStage.js.

import { h } from './dom.js';
import { iconEl, iconName } from './icons.js';
import { t } from '../i18n.js';
import { eyeColours } from '../sim/eyeColours.js';
import { firstBrush, ownShade } from '../sim/markNames.js';
import { MAX_MARKS, removeMark } from '../sim/ownMarks.js';
import { canUndo, ordered, undone, withoutMark } from '../sim/petDraft.js';
import { touchOrder } from '../sim/petOrders.js';
import { SPECIES } from '../sim/species.js';
import { breedName, petBreedTab } from './petMakerBreed.js';
import { petCoatTab } from './petMakerCoat.js';
import { petSelfTab } from './petMakerSelf.js';
import { petSpotTools, petSpotsTab } from './petMakerSpots.js';
import { PetStage } from './petStage.js';
import './petMaker.css';

const TABS = {
  breed: { icon: () => 'paw', content: petBreedTab },
  coat: { icon: () => 'palette', content: petCoatTab },
  spots: { icon: () => 'spots', content: petSpotsTab },
  self: { icon: (species) => iconName(SPECIES[species].emoji), content: petSelfTab },
};
/** On corrige un animal qu'on a déjà : ni sa race, ni son âge. */
const FIX_TABS = ['coat', 'spots'];
const NOTHING = null;
/** (les petits messages du jeu attendent la fin : src/ui/UI.js toastsHeld) */
const OPEN_MODE = 'mk-on';

export class PetMaker {
  /**
   * draft : petDraft.js ; photo : sa photo (un canvas), ou null ; tab : l'onglet ouvert ; done : { label(draft), run(maker) },
   * le grand bouton ; again : recommencer avec une autre photo ; message : un premier mot.
   */
  constructor(ui, draft, { photo = null, tab = 'spots', done, again = null, message = null }) {
    Object.assign(this, { ui, draft, photo, tab, done, again, message });
    this.brush = firstBrush(draft.look);
    this.size = 'm';
    this.selected = NOTHING;
    this.heard = NOTHING;
    this.typed = '';
    this.openSlot = draft.isBreedKnown || draft.isFix ? NOTHING : 0;
    this.stage = new PetStage(ui, draft, { photo, onTouch: (place) => this.touch(place) });
    this.controls = h('div', { class: 'mk-controls' });
    this.root = h('div', { class: 'mk' }, this.stage.el, this.controls);
    this.draw();
  }

  open(title) {
    this.firstTitle = title;
    this.ui.openPanel({ title: () => this.title, render: () => this.root, onClose: () => this.close() });
    document.body.classList.add(OPEN_MODE);
    this.ui.panel.petMaker = this;
    return this.stage.open();
  }

  close() {
    document.body.classList.remove(OPEN_MODE);
    this.stage.close();
  }

  /** Le titre de l'écran : sa race, dès qu'on la connaît. */
  get title() {
    const breed = breedName(this.draft);
    return breed ? `${SPECIES[this.draft.species].emoji} ${breed}` : this.firstTitle;
  }

  // ------------------------------------------------------------ ce qu'on demande

  /** Un nouvel état : l'animal et les boutons suivent. more : ce qui change en plus à l'écran (message, selected…). */
  change(draft, more = {}) {
    Object.assign(this, { draft, heard: NOTHING, message: null }, more);
    this.take(this.brush);
    this.stage.show(draft);
    this.draw();
  }

  /** La couleur du moment (NOTHING : la gomme). */
  take(color) {
    this.brush = color === NOTHING ? NOTHING : ownShade(this.draft.look, color);
  }

  tell(message, more = {}) {
    Object.assign(this, { message }, more);
    this.draw();
  }

  /** Suit des ordres (src/sim/petOrders.js), va voir le résultat et le dit. */
  obey(orders) {
    const { draft, done, missed } = ordered(this.draft, orders, this.stage.seenSide);
    if (!done.length) return this.tell(this.whyNot(missed[0]), { heard: NOTHING });
    const last = done.findLast((order) => order.zone) ?? null;
    const index = last?.do === 'remove' ? -1 : draft.marks.findLastIndex((mark) => mark.zone === last?.zone);
    this.change(draft, { typed: '', selected: index < 0 ? NOTHING : index, message: done.some((order) => order.isBody) ? t('mk_changed') : null });
    if (last) return this.stage.visit(draft.marks[index] ?? last);
    const eyes = done.findLast((order) => order.do === 'eyes');
    return eyes && this.stage.visit({ zone: 'eye', side: eyes.side });
  }

  whyNot(order) {
    if (order.do === 'eyes' && !eyeColours(this.draft.species)) return t('mk_noEyes');
    const isFull = order.do === 'add' && this.draft.marks.length >= MAX_MARKS;
    return isFull ? t('mk_full', { g: this.draft.sex }) : t('mk_same');
  }

  /** On désigne une de ses taches, pour la retoucher. */
  select(index) {
    this.tell(null, { selected: index, heard: NOTHING });
    if (index !== NOTHING) this.stage.visit(this.draft.marks[index]);
  }

  undo() {
    this.change(undone(this.draft), { selected: NOTHING });
  }

  /** Un doigt posé sur lui : une tache là, ou la gomme ; dans les autres onglets, on s'approche. */
  touch({ index, ...place }) {
    if (this.tab !== 'spots') return this.stage.visit(place);
    const mark = this.draft.marks[index];
    if (this.brush === NOTHING) return this.erase(index, place);
    if (mark?.color === this.brush && !this.heard) return this.select(index);
    return this.obey([touchOrder(place, { color: this.brush, size: this.heard?.size ?? this.size })]);
  }

  /** La gomme : la tache touchée ; sinon c'est le dessin de sa race, qu'on couvre. */
  erase(index, { zone, side }) {
    if (index < 0) return this.obey([{ do: 'remove', zone, side, color: NOTHING }]);
    const isLeft = removeMark(this.draft.marks, index, side).length === this.draft.marks.length;
    return this.change(withoutMark(this.draft, index, side), { selected: isLeft ? this.selected : NOTHING });
  }

  // ------------------------------------------------------------ les boutons

  tabs() {
    const { species, sex, isFix } = this.draft;
    return h('div', { class: 'mk-tabs', role: 'tablist' }, (isFix ? FIX_TABS : Object.keys(TABS)).map((name) => h('button', {
      type: 'button', role: 'tab', 'data-key': `tab-${name}`, 'aria-selected': String(this.tab === name),
      onClick: () => this.tell(null, { tab: name, selected: NOTHING }),
    }, iconEl(TABS[name].icon(species)), h('b', {}, t(`mk_${name}`, { g: sex })))));
  }

  foot() {
    return h('div', { class: 'mk-foot' },
      canUndo(this.draft) && h('button', { class: 'mk-undo', 'data-key': 'undo', 'aria-label': t('mk_undo'), title: t('mk_undo'), onClick: () => this.undo() }, iconEl('undo')),
      h('button', { class: 'primary big', 'data-key': 'done', onClick: () => this.done.run(this) }, this.done.label(this.draft)));
  }

  /** Redessine les boutons ; celui que le clavier avait choisi le reste, et rien ne remonte. */
  draw() {
    const { controls, tab } = this;
    const key = controls.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const scroll = this.shownTab === tab ? controls.querySelector('.mk-tab')?.scrollTop ?? 0 : 0;
    const body = h('div', { class: `mk-tab mk-tab-${tab} ${this.shownTab === tab ? '' : 'is-new'}`, role: 'tabpanel' }, TABS[tab].content(this));
    controls.replaceChildren(this.tabs(), body, this.foot());
    body.scrollTop = scroll;
    this.shownTab = tab;
    this.stage.setTools(tab === 'spots' && petSpotTools(this));
    if (this.ui.panel?.petMaker === this) this.ui.setPanelTitle(this.title);
    if (key) controls.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }
}
