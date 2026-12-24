// L'onglet « Taches » de « Mon vrai animal » (src/ui/petMaker.js) : on écrit ce qui manque, ou on choisit une couleur et on
// touche l'endroit ; chaque tache posée se retouche.

import { h, hexColor } from './dom.js';
import { iconEl } from './icons.js';
import { t } from '../i18n.js';
import { paletteFor } from '../sim/markNames.js';
import { readWords } from '../sim/markWords.js';
import { MARK_COLOURS, MARK_SIZES } from '../sim/ownMarks.js';
import { canMirror, withMark, withMarkMirrored, withoutMark } from '../sim/petDraft.js';
import { colourName, placeName, spotName } from './petWords.js';

const MAX_WORDS = 160;
const ERASER = null;

/** Il a dit une couleur, pas l'endroit. (isRest : « il est noir et blanc », le noir est déjà fait) */
function askPlace(maker, heard, isRest) {
  const color = MARK_COLOURS[heard.color];
  maker.take(color);
  return maker.tell(isRest ? t('mk_restPlace', { colour: colourName(color) }) : t('mk_noPlace'), { heard, typed: '', selected: null });
}

/** Il a dit un endroit, pas la couleur : on va voir l'endroit. */
function askColour(maker, heard, isRest) {
  const place = placeName(maker.draft.species, heard);
  maker.tell(isRest ? t('mk_restColour', { place }) : t('mk_noColour'), { heard, typed: '', selected: null });
  return maker.stage.visit(heard);
}

/** Ce qu'il écrit : compris, le jeu le fait ; s'il manque quelque chose, il le demande. */
function hear(maker, text) {
  if (!text.trim()) return null;
  const { orders, lacks, heard } = readWords(text);
  const isDone = orders.length > 0;
  const seeing = isDone ? maker.obey(orders) : null;
  if (lacks === 'place') return askPlace(maker, heard, isDone);
  if (lacks === 'colour') return askColour(maker, heard, isDone);
  return isDone ? seeing : maker.tell(t('mk_noIdea'), { typed: text });
}

function askForm(maker) {
  const input = h('input', {
    type: 'text', class: 'mk-words', value: maker.typed, maxlength: MAX_WORDS, placeholder: t('mk_example'), 'aria-label': t('mk_ask'), 'data-key': 'words',
    enterkeyhint: 'go', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', // (le jeu comprend les fautes)
  });
  input.addEventListener('input', () => { maker.typed = input.value; });
  const submit = (e) => {
    e.preventDefault();
    input.blur(); // (le clavier du téléphone se range : on voit l'animal)
    hear(maker, input.value);
  };
  return h('form', { class: 'mk-ask', onSubmit: submit }, input, h('button', { type: 'submit', class: 'primary', 'data-key': 'ok' }, 'OK'));
}

/** Une couleur : pour la tache qu'il a dite sans couleur, ou pour les suivantes, au doigt. */
function pick(maker, color) {
  const { heard } = maker;
  if (heard?.zone && !heard.color && color !== ERASER) {
    maker.take(color);
    return maker.obey([{ do: 'add', zone: heard.zone, side: heard.side ?? 'one', color, size: heard.size ?? 'm' }]);
  }
  maker.take(color);
  return maker.tell(t(color === ERASER ? 'mk_erase' : 'mk_noPlace'), { heard: null, selected: null });
}

function palette(maker) {
  const isAsked = !!maker.heard?.zone;
  const dot = (color) => h('button', {
    class: `swatch-btn ${maker.brush === color && !isAsked ? 'selected' : ''}`, style: { background: hexColor(color) }, 'data-key': `dot-${color}`,
    'aria-label': colourName(color), 'aria-pressed': String(maker.brush === color), onClick: () => pick(maker, color),
  });
  return h('div', { class: `mk-dots ${isAsked ? 'is-asked' : ''}`, role: 'group', 'aria-label': t('mk_touch') },
    paletteFor(maker.draft.look, maker.brush).map(dot),
    h('button', {
      class: `swatch-btn mk-eraser ${maker.brush === ERASER ? 'selected' : ''}`, 'data-key': 'eraser',
      'aria-label': t('mk_eraser'), title: t('mk_eraser'), 'aria-pressed': String(maker.brush === ERASER), onClick: () => pick(maker, ERASER),
    }, iconEl('eraser')));
}

/** Ses taches, une par une : on en touche une pour aller la voir et la retoucher. */
function chips(maker) {
  const { marks, species } = maker.draft;
  return marks.length > 0 && h('div', { class: 'mk-chips' }, marks.map((mark, i) => h('button', {
    class: `mk-chip ${maker.selected === i ? 'selected' : ''}`, 'data-key': `chip-${i}`, 'aria-pressed': String(maker.selected === i),
    'aria-label': spotName(species, mark), onClick: () => maker.select(maker.selected === i ? null : i),
  }, h('i', { style: { background: hexColor(mark.color) } }), h('span', {}, placeName(species, mark)))));
}

export function petSpotsTab(maker) {
  const { draft, selected, message } = maker;
  const chosen = draft.marks[selected];
  const said = message ?? (chosen ? spotName(draft.species, chosen) : t('mk_ask'));
  return [
    h('p', { class: `mk-say ${message ? 'is-new' : ''}`, 'aria-live': 'polite' }, said),
    askForm(maker),
    h('p', { class: 'mk-or' }, t('mk_touch')),
    palette(maker),
    chips(maker),
  ];
}

/** Les boutons de la tache désignée, posés sur l'image : sa taille, l'autre côté, enlever. null si aucune ne l'est. */
export function petSpotTools(maker) {
  const { draft, selected } = maker;
  const mark = draft.marks[selected];
  if (!mark) return null;
  const change = (next) => {
    const index = next.marks.length - 1; // (retouchée, elle passe par-dessus les autres)
    maker.change(next, { selected: index });
    maker.stage.visit(next.marks[index]);
  };
  const resize = (step) => {
    const size = MARK_SIZES[MARK_SIZES.indexOf(mark.size) + step];
    return { disabled: !size, onClick: () => { maker.size = size; change(withMark(draft, selected, { size })); } };
  };
  const tool = (key, face, props) => h('button', { 'data-key': key, 'aria-label': t(`mk_${key}`), title: t(`mk_${key}`), ...props }, face);
  const isOneSide = canMirror(mark) && mark.side !== 'both';
  return h('div', { class: 'mk-tool-row', role: 'group', 'aria-label': spotName(draft.species, mark) },
    tool('smaller', iconEl('minus'), resize(-1)),
    tool('bigger', iconEl('plus'), resize(1)),
    (isOneSide || mark.at?.[0]) && tool('other', iconEl('swap'), { onClick: () => change(withMarkMirrored(draft, selected)) }),
    isOneSide && tool('both', t('mk_both'), { onClick: () => change(withMark(draft, selected, { side: 'both' })) }),
    tool('remove', iconEl('trash'), { onClick: () => maker.change(withoutMark(draft, selected), { selected: null }) }));
}
