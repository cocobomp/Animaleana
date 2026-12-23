// Écran du personnage : grand aperçu, onglets (personnage, tenue, couleurs, cheveux et peau), pastilles de couleur.
// Les ados se teignent sans être reconstruits (avatarBody.tintAvatar) ; une tenue, elle, change la forme.
// Les enfants (choix des premières versions) restent disponibles plus bas.
import { tintAvatar } from '../game/models/avatarBody.js';
import { PLAYER_CHARACTERS, TEEN_CHARACTERS, characterOf, isTeen, modernAvatar } from '../game/models/avatarCharacters.js';
import { OUTFITS, RIDING, TEEN_COLORS, WESTERN, teenStyle } from '../game/models/avatarTeen.js';
import { t } from '../i18n.js';
import { riderHelmet } from '../sim/gear.js';
import { saveProfile } from '../sim/profile.js';
import { PORTRAITS } from './avatarPortraits.js';
import { openAvatarStage } from './avatarStage.js';
import { h, hexColor } from './dom.js';
import './avatarEditor.css';

const DEFAULT_HELMET = { item: 'helmet', color: 'black' };

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

/** Rangée de pastilles. options : { label, colors, value, origin (proposer « d'origine »), onPick }. */
function swatchRow({ label, colors, value, origin = false, onPick }) {
  const row = h('div', { class: 'av-swatches', role: 'group', 'aria-label': label });
  const choose = (button, c) => {
    for (const b of row.children) {
      b.classList.toggle('selected', b === button);
      b.setAttribute('aria-pressed', String(b === button));
    }
    onPick(c);
  };
  const add = (c, props, child) => row.append(h('button', {
    ...props, type: 'button', 'aria-pressed': String(value === c), onClick: (e) => choose(e.currentTarget, c),
  }, child));
  if (origin) add(null, { class: `av-origin ${value === null ? 'selected' : ''}` }, t('av_origin'));
  colors.forEach((c, i) => add(c, {
    class: `av-swatch ${value === c ? 'selected' : ''}`,
    style: { background: hexColor(c) },
    'aria-label': t('av_colorN', { what: label, n: i + 1, total: colors.length }),
  }));
  return h('section', { class: 'av-field' }, h('h3', {}, label), row);
}

/** Groupe de choix exclusifs : [{ id, props, content }]. */
function choices(className, items, selected, onPick) {
  const box = h('div', { class: className, role: 'group' });
  for (const { id, props, content } of items) {
    box.append(h('button', {
      type: 'button', ...props, class: `${props?.class ?? ''} ${id === selected ? 'selected' : ''}`, 'aria-pressed': String(id === selected),
      onClick: () => onPick(id),
    }, ...content));
  }
  return box;
}

const portrait = (id) => h('img', { src: PORTRAITS[id], alt: '', width: 96, height: 96, draggable: 'false' });

/** Les panneaux des onglets, pour l'état ed = { look, refresh, rebuild, tint }. */
function whoPanel(ed) {
  const card = (id, label) => ({ id, props: { class: 'av-card', 'aria-label': label }, content: [portrait(id)] });
  const pick = (id) => {
    ed.look.character = id;
    ed.rebuild();
    ed.refresh();
  };
  const current = ed.look.character;
  const others = PLAYER_CHARACTERS.map((id, i) => card(id, t('av_child', { n: i + 1 })));
  return [
    choices('av-cards', TEEN_CHARACTERS.map((id, i) => card(id, t('av_pick', { n: i + 1 }))), current, pick),
    h('section', { class: 'av-field' },
      h('h3', {}, t('av_others')),
      choices('av-cards av-cards-small', others, current, pick),
      h('p', { class: 'av-hint' }, t('av_othersHint'))),
  ];
}

function outfitPanel(ed) {
  const items = OUTFITS.map((id) => ({
    id, props: { class: 'av-outfit' }, content: [h('b', {}, t(`av_outfit_${id}`)), h('small', {}, t(`av_outfit_${id}_d`))],
  }));
  return [choices('av-outfits', items, teenStyle(ed.look).outfit, (id) => {
    ed.setTeen('outfit', id);
    ed.rebuild();
    ed.refresh();
  })];
}

function teenRow(ed, key, label, colors = TEEN_COLORS[key]) {
  return swatchRow({ label, colors, value: teenStyle(ed.look)[key], origin: true, onPick: (c) => { ed.setTeen(key, c); ed.tint(); } });
}

function colorsPanel(ed) {
  if (isTeen(ed.look.character)) {
    const boots = { riding: RIDING.boots, western: WESTERN.boots }[teenStyle(ed.look).outfit];
    return [
      teenRow(ed, 'top', t('top')),
      teenRow(ed, 'bottom', t('bottom')),
      teenRow(ed, 'shoes', t(boots ? 'av_boots' : 'shoes'), boots ? [boots, ...TEEN_COLORS.shoes.slice(1, 3)] : TEEN_COLORS.shoes),
      h('button', { type: 'button', class: 'av-random', onClick: () => {
        for (const key of ['top', 'bottom', 'shoes']) ed.setTeen(key, pickOne(TEEN_COLORS[key]));
        ed.tint();
        ed.refresh();
      } }, t('av_random')),
    ];
  }
  return [];
}

function facePanel(ed) {
  if (isTeen(ed.look.character)) return [teenRow(ed, 'hair', t('hair')), teenRow(ed, 'skin', t('skin'))];
  return [];
}

const PANELS = { who: whoPanel, outfit: outfitPanel, colors: colorsPanel, face: facePanel };

function tabsOf(character) {
  return isTeen(character) ? ['who', 'outfit', 'colors', 'face'] : ['who'];
}

function saveLook(ui, profile, look) {
  profile.avatar = look;
  // Partie en cours : c'est elle qui sauvegarde (elle sait quelle version est la sienne sur l'appareil).
  if (ui.game?.running && ui.game.profile === profile) ui.game.save();
  else saveProfile(profile);
  ui.game?.player?.setAvatar(look);
}

export function showAvatarEditor(ui, profile, onDone) {
  const look = modernAvatar({ ...profile.avatar });
  if (!look.character) look.character = characterOf(look) ?? TEEN_CHARACTERS[0];
  const box = h('div', { class: 'av-stage' });
  const stage = openAvatarStage(box);
  box.append(stage.canvas, h('span', { class: 'av-turn' }, t('av_turn')));
  const tabs = h('div', { class: 'av-tabs', role: 'tablist' });
  const panel = h('div', { class: 'av-panel', role: 'tabpanel' });
  let tab = 'who';

  const ed = {
    look,
    setTeen(key, value) { look.teen = { ...look.teen, [key]: value }; },
    rebuild() {
      // (onglet des cheveux : tête nue, sinon la bombe ou le bonnet les cacherait)
      const riding = tab !== 'face' && isTeen(look.character) && teenStyle(look).outfit === 'riding';
      stage.show(tab === 'face' ? { ...look, bareHead: true } : look, riding ? riderHelmet(profile) ?? DEFAULT_HELMET : null);
      ed.frame();
    },
    tint() { if (!tintAvatar(stage.avatar, look)) ed.rebuild(); },
    frame() {
      stage.shot(tab === 'face' ? 'face' : 'body');
    },
    refresh() {
      const ids = tabsOf(look.character);
      if (!ids.includes(tab)) tab = 'who';
      tabs.replaceChildren(...ids.map((id) => h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(id === tab), class: id === tab ? 'selected' : '',
        onClick: () => {
          const hasHat = isTeen(look.character) && teenStyle(look).outfit !== 'stable';
          const isSwitchingHat = hasHat && (tab === 'face') !== (id === 'face');
          tab = id;
          if (isSwitchingHat) ed.rebuild();
          ed.refresh();
          panel.scrollTop = 0;
        },
      }, t(`av_tab_${id}`))));
      panel.replaceChildren(...PANELS[tab](ed));
      ed.frame();
    },
  };
  ed.rebuild();
  ed.refresh();

  const done = () => {
    stage.dispose();
    saveLook(ui, profile, look);
    onDone?.();
  };
  ui.screen.replaceChildren(h('div', { class: 'menu avatar-editor' },
    h('h1', {}, t('av_title')),
    box,
    h('div', { class: 'av-side' }, tabs, panel),
    // (📱 le bouton retour fait « Terminé » : les choix sont gardés, UI.back)
    h('button', { type: 'button', class: 'primary big av-done', 'data-escape': true, onClick: done }, t('av_done'))));
  ui.screen.hidden = false;
  ui.screen.scrollTop = 0;
}
