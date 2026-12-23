// 💕 « Présenter » : la rencontre des deux animaux, dans le cadre des soins (src/ui/minigames.js openSceneGame). La scène en
// 3D : src/ui/minigames/meet3d.js. À la fin, la carte dit qui attend des petits et quand aller la voir.

import { h } from './dom.js';
import { bareOf } from '../game/care/duo.js';
import { t } from '../i18n.js';
import { WAIT_MINUTES } from '../sim/babies.js';
import { ofKind } from './babiesWords.js';
import { openSceneGame } from './minigames.js';
import { flatMeetGame } from './minigames/babiesFlat.js';
import { openCareScene } from './minigames/care3d.js';
import { meet3dGame } from './minigames/meet3d.js';
import './babies.css';

/** Le plus timide des deux : c'est lui qu'on rassure. */
function shyOf(a, b) {
  const shy = [a, b].find((x) => x.personality === 'shy');
  return shy ?? ((a.bond ?? 0) <= (b.bond ?? 0) ? a : b);
}

function endCard(ui, mother, close) {
  const n = ui.game.babies.minutes(WAIT_MINUTES);
  return h('div', { class: 'mg-end-card bb-end' },
    h('h2', {}, `💕 ${t('bbm_love')}`),
    h('p', {}, h('b', {}, ofKind('bbm_after', mother.species, { name: mother.name })), h('br'), ofKind('bbm_afterWhen', mother.species, { n })),
    h('button', { type: 'button', class: 'primary mg-continue', onClick: close }, `${t('mg_continue')} ➜`));
}

/** Ouvre la rencontre. Renvoie vrai si elle est finie, null si on l'a fermée (✕). */
export async function runMeeting(ui, a, b) {
  const shy = shyOf(a, b);
  const partner = shy === a ? b : a;
  const mother = a.sex === 'f' ? a : b;
  const isHere = (game) => [a, b].every((x) => game.profile?.animals.includes(x));
  const done = await openSceneGame(ui, {
    action: 'meet',
    a: shy,
    icon: '💗',
    title: t('mg_act_meet'),
    subtitle: `${a.name} ${t('bbb_and')} ${b.name}`,
    seed: shy.look?.seed ?? 1,
    endEmoji: '💕',
    stillThere: isHere,
    make: (ctx) => flatMeetGame(ctx, { partner }),
    openScene: (stage, canvas) => openCareScene(ui, bareOf(shy), stage, canvas, 'meet', 'out'),
    play3d: (ctx) => meet3dGame(ctx, { partner }),
    endCard: ({ close }) => endCard(ui, mother, close),
  });
  return done === null ? null : true;
}
