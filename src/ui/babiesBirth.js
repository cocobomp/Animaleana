// 🍼 « J'y vais » : la naissance, dans le cadre des soins (src/ui/minigames.js openSceneGame). La scène en 3D :
// src/ui/minigames/birth3d.js. À la fin, la photo de famille, gardée dans l'album de l'appareil, et les prénoms.

import { bareOf } from '../game/care/duo.js';
import { t } from '../i18n.js';
import { namesInUse } from '../sim/animal.js';
import { photoFileName } from '../sim/photoMode.js';
import { h } from './dom.js';
import { openSceneGame } from './minigames.js';
import { flatBirthGame } from './minigames/babiesFlat.js';
import { birth3dGame } from './minigames/birth3d.js';
import { openCareScene } from './minigames/care3d.js';
import { savePhoto } from './photoStore.js';
import { ofKind } from './babiesWords.js';
import './babies.css';

/** La photo : largeur au plus (px) ; sa hauteur, son bord blanc et la bande du bas, où sont les prénoms (parts de la largeur). */
const PHOTO = { width: 1080, tall: 0.92, edge: 0.035, caption: 0.15, quality: 0.9 };
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** « Moka, Luna et Tao » */
export function joinNames(names) {
  const list = [...names];
  const last = list.pop() ?? '';
  return list.length ? `${list.join(', ')} ${t('bbb_and')} ${last}` : last;
}

/** « Portée de 3 ! », « Un poulain est né ! », « Un agneau est né ! » */
export function familyTitle(species, n) {
  return ofKind('bbb_family', species, { n });
}

/** La toile de la scène, recadrée sur la famille (at : sa hauteur dans l'image, 0 à 1), son bord blanc, les prénoms dessous. */
function framePhoto({ source, at }, title, names) {
  const w = Math.min(PHOTO.width, source.width);
  const height = Math.round(Math.min(PHOTO.tall, source.height / source.width) * w);
  const edge = Math.round(w * PHOTO.edge);
  const band = Math.round(w * PHOTO.caption);
  const canvas = document.createElement('canvas');
  canvas.width = w + edge * 2;
  canvas.height = height + edge + band;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fffdf8';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const cut = (height / w) * source.width;
  const top = Math.max(0, Math.min(source.height - cut, source.height * at - cut * 0.52));
  g.drawImage(source, 0, top, source.width, cut, edge, edge, w, height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#4a3423';
  g.font = `800 ${Math.round(band * 0.34)}px ${FONT}`;
  g.fillText(title, canvas.width / 2, edge + height + band * 0.34, w);
  g.font = `600 ${Math.round(band * 0.27)}px ${FONT}`;
  g.fillText(names, canvas.width / 2, edge + height + band * 0.72, w);
  return canvas;
}

/** Gardée sur l'appareil, dans l'album ; sans place (navigation privée), la scène continue sans elle. */
async function keepPhoto(canvas, name) {
  try {
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', PHOTO.quality); });
    if (blob) await savePhoto({ blob, name: photoFileName(name, new Date()), at: Date.now() });
    return !!blob;
  } catch (err) {
    console.warn('Photo de famille non gardée', err);
    return false;
  }
}

function familyCard(ui, mother, photo, close) {
  const litter = mother.pregnant?.litter ?? [];
  const names = joinNames(litter.map((b) => b.name));
  const title = familyTitle(mother.species, litter.length);
  const note = h('small', { hidden: true }, t('bbb_photo'));
  let picture = null;
  if (photo) {
    const framed = framePhoto(photo, title, names);
    framed.className = 'bb-family';
    picture = framed;
    keepPhoto(framed, mother.name).then((isKept) => { note.hidden = !isKept; });
  }
  return h('div', { class: 'mg-end-card bb-end bb-birth-end' },
    picture,
    picture ? null : h('h2', {}, title),
    picture ? null : h('p', {}, t('bbb_welcome', { names })),
    note,
    h('button', { type: 'button', class: 'primary mg-continue', onClick: close }, `${t('mg_continue')} ➜`));
}

/** Une copie de ce que la scène vient de peindre (sa toile s'efface à l'image suivante). */
function copyOf(source) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext('2d').drawImage(source, 0, 0);
  return canvas;
}

/** Ouvre la naissance. onBaby() : un petit de plus est là (à garder). Renvoie vrai si elle est finie, null si fermée (✕). */
export async function runBirth(ui, mother, { onBaby }) {
  let photo = null;
  const done = await openSceneGame(ui, {
    action: 'birth',
    a: mother,
    icon: '🍼',
    title: t('mg_act_birth'),
    subtitle: mother.name,
    seed: mother.look?.seed ?? 1,
    endEmoji: '🍼',
    stillThere: (game) => !!game.profile?.animals.includes(mother) && !!mother.pregnant,
    make: (ctx) => flatBirthGame(ctx, { mother, onBaby }),
    openScene: (stage, canvas) => openCareScene(ui, bareOf(mother), stage, canvas, 'birth', 'in'),
    play3d: (ctx) => birth3dGame(ctx, { mother, onBaby, taken: () => namesInUse(ui.game.profile), onPhoto: (canvas, at) => { photo = { source: copyOf(canvas), at }; } }),
    endCard: ({ close }) => familyCard(ui, mother, photo, close),
  });
  return done === null ? null : true;
}
