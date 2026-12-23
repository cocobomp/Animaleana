// Les pages à part de la sellerie : les outils de la ferme, et « Mes affaires » (ce qu'on possède : rangé au mur,
// porté par nos animaux, ou resté à la maison pendant un voyage).

import { t } from '../i18n.js';
import { GEAR, atHomeCount, defaultSize, isAway, ownedVariant, riderHelmet, stockOf, wornBy } from '../sim/gear.js';
import { canAfford, isSandbox } from '../sim/profile.js';
import { TOOLS, hasTool, toolShown } from '../sim/tools.js';
import { h } from './dom.js';
import { goalButton } from './piggy.js'; // 🐷 « 🎯 Mon objectif » (tirelire)
import { colorOf, gearName, gearThumb, ownedText, sizeChoice, stockText } from './tackCommon.js';

export function toolsList(ui) {
  const p = ui.game.profile;
  // (pas de tondeuse ni de seau à traire tant que moutons, chèvres et vaches ne sont pas proposés : toolShown)
  const shown = Object.entries(TOOLS).filter(([tool]) => toolShown(p, tool));
  return h('div', { class: 'cards' }, h('p', { class: 'note' }, t('toolsHelp')), shown.map(([tool, def]) => toolCard(ui, tool, def)));
}

function toolCard(ui, tool, def) {
  const g = ui.game;
  const p = g.profile;
  const sandbox = isSandbox(p);
  const have = hasTool(p, tool);
  // 🐷 trop cher pour l'instant : en faire son objectif, sur sa propre ligne sous la carte (à côté du bouton
  // « Acheter », il élargissait la carte au téléphone et la liste défilait sur le côté)
  const goal = !have && !sandbox && !canAfford(p, def.price) ? goalButton(ui, { kind: 'tool', id: tool }) : null;
  const buy = () => { g.buyTool(tool); ui.renderPanel(); };
  return h('div', { class: `card ${goal ? 'tk-tool-goal' : ''}` },
    h('span', { class: 'card-emoji' }, def.emoji),
    h('span', { class: 'card-main' }, h('b', {}, t(`tool_${tool}`)), h('small', {}, t(`toold_${tool}`))),
    have ? h('span', { class: 'card-side' }, '✅')
      : h('span', { class: 'card-side tk-tool-buy' }, h('button', { class: 'primary', onClick: buy }, sandbox ? t('buy') : `${t('buy')} · ${def.price} 🪙`)),
    goal ? h('span', { class: 'tk-tool-goal-row' }, goal) : null);
}

/** « Mes affaires » : ce qu'on possède ; open(id) : ouvre la fiche. */
export function mineList(ui, open) {
  const p = ui.game.profile;
  // (en voyage : ce qui est dans le coffre, puis ce qui attend à la maison)
  const ids = Object.keys(GEAR).filter((id) => ownedVariant(p, id) > 0 || atHomeCount(p, id) > 0);
  if (!ids.length) return [h('p', { class: 'note' }, t('tk_mineNothing'))];
  return [h('p', { class: 'note' }, t(isAway(p) ? 'tk_mineHelpAway' : 'tk_mineHelp')), h('div', { class: 'cards' }, ids.map((id) => mineCard(ui, id, open)))];
}

function mineCard(ui, id, open) {
  const g = ui.game;
  const p = g.profile;
  const def = GEAR[id];
  const lines = def.sizes ? stockOf(p, id).map((s) => stockText(p, s)) : [];
  if (!def.sizes && ownedVariant(p, id)) lines.push(ownedText(p, ownedVariant(p, id)));
  if (atHomeCount(p, id) > 0) lines.push(t('tk_atHome', { n: atHomeCount(p, id) }));
  const who = (def.sizes ?? [null]).flatMap((s) => wornBy(p, id, s ?? defaultSize(id))).map((a) => a.name);
  if (def.type === 'helmet' && riderHelmet(p)?.item === id) who.push(t('tk_you')); // la bombe : sur ta tête
  return h('button', { class: 'card tk-card', onClick: () => open(id) },
    gearThumb(g, id, { color: colorOf(p, id), size: sizeChoice(g, id), w: 88, h: 66, cls: 'tk-thumb', alt: '' }),
    h('span', { class: 'card-main' }, h('b', {}, gearName(id)), lines.map((l) => h('small', {}, l)),
      who.length ? h('small', { class: 'tk-mine' }, t('tk_onAnimals', { names: who.join(', ') })) : null));
}
