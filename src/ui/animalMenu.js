// 📱 Le menu d'un animal au téléphone, sans rien à lire : son humeur, de grosses tuiles (une icône, un mot), une barre
// dans la zone du pouce (monter, la laisse, la traite) et une petite rangée pour le reste. Une jauge n'apparaît que sur
// le soin dont il a besoin. Les boutons sont fabriqués par src/ui/actions.js, comme sur ordinateur (qui garde ses
// cartes) ; les soins rares, le box et « Ma liste » sont dans « Plus… » (src/ui/panels.js).

import { h, barLevel } from './dom.js';
import { iconEl } from './icons.js';
import { t, ta } from '../i18n.js';
import { happiness, mood, isHurt } from '../sim/animal.js';
import { needIcon } from './UI.js';
import { isMiniPony } from './leadActions.js';
import './animalMenu.css';

/** Le besoin que remplit chaque tuile de soin. */
const CARE_NEED = { feed: 'hunger', water: 'thirst', pet: 'affection', brush: 'grooming', play: 'exercise', wash: 'hygiene', clean: 'hygiene', treat: null };
const MAX_CARE = 6; // deux rangées de trois (la friandise, en septième, est dans « Plus… »)
export const LOW = 60; // en dessous, un besoin se montre (orange, puis rouge : barLevel)
const ALONE = ['energy', 'exercise']; // besoins sans tuile de soin : dits à côté de l'humeur
const FOLDED = ['rideSide', 'bareback', 'saddle']; // les autres façons de monter, derrière la flèche
/** Les emoji sans dessin ailleurs dans le jeu : ici, une icône au trait comme celle des autres tuiles. */
const LINE_ICON = { '⚽': 'ball', '🥛': 'milk', '🧶': 'wool', '🌀': 'lunge', '👒': 'sunhat', '🍼': 'bottle', '🎨': 'spots' };
/** Les gestes qui auraient tous la même tête de cheval. */
const ACT_ICON = { saddle: 'saddle', lead: 'leadRope' };
export const FACE = { happy: '😄', ok: '🙂', sad: '😢', sick: '🤒' };
const CHEVRON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const isWished = (it) => !!it?.cls?.includes('wish');
const isOff = (it) => it.enabled === false;

/** Un bouton d'un menu d'actions touché : grisé, il dit pourquoi ; en pause, rien (sauf free). */
export function pressItem(ui, it) {
  if (isOff(it)) return ui.toast(it.why);
  if (!it.free && ui.game.blockedByPause()) return null;
  return it.run();
}

/** 📝 Ce soin dans « Ma liste de tâches ». */
export function queueItem(ui, it) {
  ui.game.tasks.add(it.queue);
  ui.toast(t('addedToTasks', { what: it.queue.label }));
}

/**
 * La barre du pouce : monter, la laisse, « Mener au licol » (un poulain, un poney miniature : on ne les monte pas), ou la
 * traite et la tonte quand c'est prêt.
 */
function mainOf(find) {
  const usual = find('ride') ?? find('leash');
  if (usual) return usual;
  const lead = find('lead');
  if (lead) return { ...lead, primary: !lead.on };
  const produce = find('produce');
  return produce?.enabled ? { ...produce, primary: true } : null;
}

/**
 * Range les boutons du menu : { top (barres du haut), care (tuiles), main (la barre), fold (derrière sa flèche),
 * rest (la rangée du bas) }. Ce que l'animal demande vient en premier : sa tuile, ou sa barre tout en haut.
 * (rare : ce qui n'est pas utile tout de suite, l'appeler quand il est là, le box ; c'est dans « Plus… »)
 */
export function arrange(all) {
  const items = all.filter((it) => !it.rare);
  const find = (act) => items.find((it) => it.act === act);
  const produce = find('produce');
  const main = mainOf(find);
  const fold = main?.act === 'ride' ? items.filter((it) => FOLDED.includes(it.act)) : [];
  const care = items.filter((it) => it.act in CARE_NEED).slice(0, MAX_CARE);
  if (produce && produce.act !== main?.act && care.length < MAX_CARE) care.push(produce);
  const top = items.filter((it) => it.act === 'birth' || it.act === 'lesson' || (it.act === 'unsaddle' && isWished(it)));
  const placed = new Set([main, ...fold, ...care, ...top].map((it) => it?.act));
  const rest = items.filter((it) => !placed.has(it.act) && !(it.act in CARE_NEED));
  return { top, care, main, fold, rest };
}

/** Une petite jauge sans chiffre (le chiffre est pour les lecteurs d'écran). */
export function gauge(need, value, cls = 'am-gauge') {
  const v = Math.round(value);
  return h('span', { class: `bar-track ${cls}`, role: 'img', 'aria-label': `${t(need)} ${v} %` },
    h('span', { class: `bar-fill ${barLevel(v)}`, style: { width: `${v}%` } }));
}

/** Grisée, verte, cerclée d'or : les classes d'un bouton. */
const look = (it) => [isOff(it) && 'off', it.primary && 'primary', it.cls].filter(Boolean).join(' ');

/** L'icône d'un bouton (« Seller » : une selle, « Mener au licol » : une longe, pas trois têtes de cheval). */
function picture({ act, icon }) {
  const name = (icon === '🐴' && ACT_ICON[act]) || LINE_ICON[icon];
  return name ? iconEl(name, icon) : icon;
}

/** Une tuile (ou une barre) : une grosse icône, un mot. extra : la jauge, ou la petite ligne des barres du haut. */
export function tile(it, { cls = 'am-tile', extra = null, press }) {
  return h('button', { class: `big-action ${cls} ${look(it)}`, 'aria-disabled': isOff(it) ? 'true' : null, onClick: () => press(it) },
    h('span', { class: 'ba-icon' }, picture(it)), h('b', {}, it.label), extra);
}

/** L'humeur sur une ligne : un visage, un mot, la barre du bonheur (extra : à sa suite). */
export function moodBar(face, word, value, extra = null) {
  return h('div', { class: 'am-mood' }, h('span', { class: 'am-face' }, face), h('b', {}, word), gauge('happiness', value, 'am-happy'), extra);
}

/** L'humeur de l'animal, et ce qui lui manque sans qu'une tuile le dise. */
function moodLine(a, care) {
  const m = mood(a);
  const low = ALONE.filter((n) => a.needs[n] < LOW && !care.some((it) => CARE_NEED[it.act] === n));
  return moodBar(isHurt(a) ? '🩹' : FACE[m], ta(`mood_${m}`, a), happiness(a),
    low.map((n) => h('span', { class: 'am-low' }, `${needIcon(n, a)} ${t(`need_${n}`)}`, gauge(`need_${n}`, a.needs[n]))));
}

/** Les tuiles de soins ; la jauge d'un besoin bas, une seule fois (laver et curer le box : tous deux la propreté). */
function careGrid(a, care, press) {
  const seen = new Set();
  return h('div', { class: `am-care n${care.length}` }, care.map((it) => {
    const need = CARE_NEED[it.act];
    const show = need && a.needs[need] < LOW && !seen.has(need);
    seen.add(need);
    return tile(it, { press, extra: show ? gauge(`need_${need}`, a.needs[need]) : null });
  }));
}

/** La barre du pouce, et la flèche qui déplie les autres façons de monter (state : { open, fresh }). */
function mainBar({ main, fold }, state, { press, redraw }) {
  const toggle = () => { state.open = !state.open; state.fresh = state.open; redraw(); };
  const arrow = fold.length ? h('button', {
    class: `am-fold ${isOff(main) ? 'off' : 'primary'}`, // (barre grisée : la flèche marche encore, elle reste claire)
    'aria-expanded': String(state.open),
    'aria-label': t('am_rideMore'),
    onClick: toggle,
    html: CHEVRON,
  }) : null;
  const more = state.open && fold.length
    ? h('div', { class: `am-row am-ways ${state.fresh ? 'am-in' : ''}` }, fold.map((it) => tile(it, { cls: 'am-tile small', press }))) : null;
  state.fresh = false; // (l'arrivée se joue une fois, pas à chaque redessin)
  return [h('div', { class: `am-main ${isWished(main) ? 'wished' : ''}` }, tile(main, { cls: 'am-bar', press }), arrow), more];
}

/** Une barre du haut : l'heure de la naissance et la séance du chien confié ont leur petite ligne, « Desseller » non. */
function topBar(it, press) {
  const text = isOff(it) ? it.why : it.effect;
  const small = it.act === 'unsaddle' ? '' : text;
  return tile(it, { cls: 'am-bar am-top', press, extra: small ? h('small', {}, small) : null });
}

/** Tout le menu (redessiné par le panneau vivant). */
export function animalMenu(ui, a, items, state) {
  const parts = arrange(items);
  const press = (it) => pressItem(ui, it);
  const care = careGrid(a, parts.care, press);
  const bar = parts.main ? mainBar(parts, state, { press, redraw: () => ui.renderPanel() }) : [];
  return h('div', { class: `am ${parts.main ? '' : 'no-bar'}` },
    moodLine(a, parts.care),
    isMiniPony(a) ? h('p', { class: 'note am-note' }, ta('mini_note', a)) : null,
    parts.top.map((it) => topBar(it, press)),
    isWished(parts.main) ? [bar, care] : [care, bar],
    h('div', { class: `am-row am-rest n${parts.rest.length}` }, parts.rest.map((it) => tile(it, { cls: 'am-tile small', press }))));
}

/** Ouvre le menu de l'animal ; items() : ses boutons (src/ui/actions.js), relus à chaque redessin. */
export function openAnimalMenu(ui, a, { title, items }) {
  const state = { open: false, fresh: false };
  ui.openPanel({ title, kind: 'actions', live: true, render: () => animalMenu(ui, a, items(), state) });
}

/** Un sous-menu en tuiles (Activités, « Ajouter à ma liste ») ; press(it) : ce que fait une tuile. */
export function openTiles(ui, { title, items, press = (it) => pressItem(ui, it) }) {
  ui.openPanel({
    title,
    kind: 'actions',
    render: () => {
      const list = items();
      return h('div', { class: `am-care n${list.length}` }, list.map((it) => tile(it, { press })));
    },
  });
}
