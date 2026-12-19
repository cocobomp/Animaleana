// Le panneau du mode photo (src/game/PhotoMode.js) : objectif, lumière, filtre, cadre, déclencheur, et l'album de
// l'appareil. Sobre et en bas de l'écran ; « Masquer » ne laisse que l'image (toucher l'image le fait revenir).

import './photoMode.css';

import { fmtHour, t } from '../i18n.js';
import { APP } from '../native/platform.js';
import { cropOf, FILTERS, filterCss, FRAMES, LENS } from '../sim/photoMode.js';
import { h, isDesk } from './dom.js';
import { keyLabel, moveKeys } from './keys.js';
import { lineIcon } from './lineIcons.js';
import { deletePhoto, listPhotos } from './photoStore.js';

const TABS = [['lens', 'aperture'], ['hour', 'sun'], ['filter', 'filter'], ['frame', 'frame']];
const HOUR_STEP = 0.25;
const NOTE_MS = 3200;
const FREE_URL_MS = 2000;

const icon = (name) => h('span', { class: 'pm-icon', html: lineIcon(name) });
const clock = (hour) => `${Math.floor(hour) % 24}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;

/** Enregistre l'image dans les téléchargements de l'appareil (navigateur seulement). */
function download({ blob, name }) {
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), FREE_URL_MS);
}

export class PhotoPanel {
  constructor(mode) {
    this.mode = mode;
    this.tab = 'lens';
    this.urls = [];
    this.mask = h('div', { class: 'pm-mask', 'aria-hidden': 'true' });
    this.controls = h('div', { class: 'pm-controls' });
    this.tabs = h('div', { class: 'pm-tabs', role: 'group', 'aria-label': t('ph_title') }, TABS.map(([id, pic]) => h('button', {
      class: 'pm-tab', 'data-tab': id, onClick: () => { this.tab = id; this.renderControls(); },
    }, icon(pic), h('span', {}, t(`ph_${id}`)))));
    this.thumb = h('button', { class: 'pm-round pm-album-btn', 'aria-label': t('ph_album'), title: t('ph_album'), onClick: () => this.openAlbum() }, icon('album'));
    this.note = h('div', { class: 'pm-note', role: 'status', 'aria-live': 'polite', hidden: true });
    this.album = h('div', { class: 'pm-album', hidden: true });
    this.flashEl = h('div', { class: 'pm-flash', 'aria-hidden': 'true' });
    this.el = h('div', { class: 'photo-ui' }, this.mask, this.flashEl,
      h('div', { class: 'pm-top' },
        h('button', { class: 'pm-round', 'aria-label': t('ph_quit'), title: t('ph_quit'), onClick: () => mode.exit() }, icon('close')),
        h('button', { class: 'pm-pill', onClick: () => this.toggleHidden() }, icon('hide'), h('span', {}, t('ph_hide')))),
      h('div', { class: 'pm-lift' }, this.liftButton('up', 1), this.liftButton('down', -1)),
      this.note,
      h('div', { class: 'pm-bar' }, this.controls,
        h('div', { class: 'pm-row' }, this.tabs,
          h('div', { class: 'pm-shoot-row' }, this.thumb,
            h('button', { class: 'pm-shutter', 'aria-label': t('ph_shoot'), title: t('ph_shoot'), onClick: () => mode.shoot() })))),
      this.album);
    this.onResize = () => this.drawMask();
    window.addEventListener('resize', this.onResize);
    this.renderControls();
    this.sync();
    if (isDesk()) this.say(t('ph_keys', { move: moveKeys(), up: keyLabel('KeyE'), down: keyLabel('KeyQ') }));
    else this.say(t('ph_touch'));
  }

  liftButton(name, dir) {
    const b = h('button', { class: 'pm-round', 'aria-label': t(`ph_${name}`), title: t(`ph_${name}`) }, icon(name));
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); this.mode.rise = dir; });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { this.mode.rise = 0; });
    return b;
  }

  renderControls() {
    for (const b of this.tabs.children) {
      const on = b.dataset.tab === this.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const { settings } = this.mode;
    const slider = (key, min, max, step) => {
      this.value = h('output', { class: 'pm-value' });
      this.range = h('input', { type: 'range', min, max, step, 'aria-label': t(`ph_${key}`), onInput: (e) => this.mode.set(key, Number(e.target.value)) });
      this.range.value = settings[key];
      return [this.range, this.value];
    };
    const choices = (key, list) => {
      this.range = null;
      return h('div', { class: 'pm-choices' }, list.map(({ id }) => h('button', {
        class: 'pm-choice', 'data-choice': id, onClick: () => this.mode.set(key, id),
      }, t(`ph_${key}_${id}`))));
    };
    const content = {
      lens: () => slider('lens', LENS.min, LENS.max, 1),
      hour: () => slider('hour', 0, 24 - HOUR_STEP, HOUR_STEP),
      filter: () => choices('filter', FILTERS),
      frame: () => choices('frame', FRAMES),
    }[this.tab]();
    this.controls.replaceChildren(...[content].flat());
    this.sync();
  }

  /** Remet le panneau d'accord avec les réglages (molette, pincement, bouton). */
  sync() {
    const { settings, game } = this.mode;
    if (this.range) {
      this.range.value = settings[this.tab];
      this.value.textContent = this.tab === 'lens' ? `${Math.round(settings.lens)} mm` : clock(settings.hour);
      this.range.setAttribute('aria-valuetext', this.tab === 'lens' ? this.value.textContent : fmtHour(settings.hour));
    }
    for (const b of this.controls.querySelectorAll('[data-choice]')) {
      const on = b.dataset.choice === settings[this.tab];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const css = filterCss(settings.filter);
    game.renderer.domElement.style.filter = css === 'none' ? '' : css;
    this.drawMask();
  }

  /** Le cadre choisi : l'extérieur de l'image s'assombrit. */
  drawMask() {
    const { frame } = this.mode.settings;
    const c = cropOf(frame, window.innerWidth, window.innerHeight);
    this.mask.hidden = frame === 'full';
    Object.assign(this.mask.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.w}px`, height: `${c.h}px` });
  }

  toggleHidden() {
    this.el.classList.toggle('bare');
  }

  reveal() {
    this.el.classList.remove('bare');
  }

  /** Échap : ferme l'album ou remontre le panneau ; false s'il n'y avait rien à fermer. */
  back() {
    if (!this.album.hidden) {
      this.closeAlbum();
      return true;
    }
    const bare = this.el.classList.contains('bare');
    this.reveal();
    return bare;
  }

  flash() {
    this.flashEl.classList.remove('go');
    this.flashEl.getBoundingClientRect(); // (relance l'animation)
    this.flashEl.classList.add('go');
  }

  say(text) {
    this.note.textContent = text;
    this.note.hidden = false;
    clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => { this.note.hidden = true; }, NOTE_MS);
  }

  url(blob) {
    const url = URL.createObjectURL(blob);
    this.urls.push(url);
    return url;
  }

  taken(photo) {
    this.thumb.replaceChildren(h('img', { src: this.url(photo.blob), alt: '' }));
    this.say(t('ph_saved'));
  }

  failed() {
    this.say(t('ph_failed'));
  }

  async openAlbum() {
    let photos = [];
    try {
      photos = await listPhotos();
    } catch (err) {
      console.error('Album illisible', err);
      this.failed();
      return;
    }
    this.album.replaceChildren(
      h('header', {}, h('button', { class: 'pm-round', 'aria-label': t('ph_back'), onClick: () => this.closeAlbum() }, icon('back')), h('h2', {}, t('ph_album'))),
      h('p', { class: 'pm-local' }, t('ph_local')),
      photos.length ? h('div', { class: 'pm-grid' }, photos.map((x) => this.card(x))) : h('p', {}, t('ph_empty')));
    this.album.hidden = false;
    this.album.querySelector('button').focus();
  }

  card(photo) {
    const el = h('figure', {}, h('img', { src: this.url(photo.blob), alt: photo.name, loading: 'lazy' }),
      h('figcaption', {},
        APP.native ? null : h('button', { class: 'pm-pill', onClick: () => download(photo) }, icon('download'), t('ph_download')),
        h('button', { class: 'pm-round', 'aria-label': t('ph_delete'), title: t('ph_delete'), onClick: (e) => this.remove(photo, el, e.currentTarget) }, icon('trash'))));
    return el;
  }

  /** Effacer en deux temps : le premier appui demande, le second efface. */
  async remove(photo, el, button) {
    if (!button.classList.contains('sure')) {
      button.classList.add('sure');
      button.replaceChildren(t('ph_sure'));
      return;
    }
    try {
      await deletePhoto(photo.id);
      el.remove();
    } catch (err) {
      console.error('Photo non effacée', err);
      this.failed();
    }
  }

  closeAlbum() {
    this.album.hidden = true;
    this.album.replaceChildren();
    this.thumb.focus();
  }

  dispose() {
    clearTimeout(this.noteTimer);
    window.removeEventListener('resize', this.onResize);
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.el.remove();
  }
}
