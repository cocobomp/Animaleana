// Le panneau « Projet d'écurie » (règles : src/sim/stableProjects.js) : la réputation, les trois voies, et pour la voie
// choisie les deux façons de réussir l'étape. Aussi : l'entrée du mode photo dans les activités et le menu.

import './projects.css';

import { getLang, t } from '../i18n.js';
import { hasHorses } from '../sim/species.js'; // (ferme sans chevaux : pas de projet d'écurie)
import { choosePath, projectsView, reputation } from '../sim/stableProjects.js';
import { fmtDist } from '../sim/rideLog.js';
import { h } from './dom.js';
import { lineIcon } from './lineIcons.js';
import { valleyCard } from './valley.js';

const icon = (name) => h('span', { class: 'pj-icon', html: lineIcon(name) });
const amount = (key, n) => (key === 'rideMeters' ? fmtDist(n, getLang()) : String(n));

export function openProjects(ui) {
  ui.openPanel({ title: () => t('pj_title'), kind: 'projects', live: true, render: () => renderProjects(ui) });
}

function renderProjects(ui) {
  const p = ui.game.profile;
  const { rank, next, points } = reputation(p);
  return [
    h('section', { class: 'pj-rep' },
      h('small', {}, t('pj_reputation')),
      h('b', {}, t(`pj_rank${rank}`)),
      h('span', {}, next === null ? t('pj_rankMax') : t('pj_rankNext', { n: next - points }))),
    h('p', { class: 'note' }, t('pj_intro')),
    ...projectsView(p).map((path) => pathCard(ui, path)),
  ];
}

function pathCard(ui, path) {
  const name = t(`pj_path_${path.id}`);
  const finished = path.stage >= path.total;
  const status = finished ? t('pj_finished') : t('pj_stage', { n: path.stage + 1, total: path.total });
  return h('section', { class: `pj-path ${path.active ? 'active' : ''}`.trim() },
    h('header', {}, icon(path.id), h('div', {}, h('h3', {}, name), h('small', {}, status)),
      h('span', { class: 'pj-steps', 'aria-hidden': 'true' }, Array.from({ length: path.total }, (_, i) => h('i', { class: i < path.stage ? 'on' : '' })))),
    h('p', {}, t(finished ? `pj_done_${path.id}` : `pj_desc_${path.id}`)),
    path.active && !finished ? stageView(path) : null,
    !path.active && !finished ? h('button', { class: 'primary', onClick: () => choose(ui, path.id) }, t(path.stage ? 'pj_resume' : 'pj_choose', { path: name })) : null);
}

function stageView(path) {
  const [first, second] = path.options.map(optionRow);
  const { coins, pad } = path.reward;
  return h('div', { class: 'pj-stage' }, first, h('span', { class: 'pj-or' }, t('pj_or')), second,
    h('p', { class: 'pj-reward' }, t('pj_reward', { coins }), pad ? ` ${t('pj_rewardPad', { pad: t(`gear_${pad}`) })}` : ''));
}

function optionRow(o) {
  return h('div', { class: 'pj-option' },
    h('span', {}, t(`pj_o_${o.key}`, { n: o.n, dist: amount(o.key, o.n) })),
    h('b', {}, `${amount(o.key, o.have)} / ${amount(o.key, o.n)}`),
    h('span', { class: 'pj-track', 'aria-hidden': 'true' }, h('i', { style: { width: `${(o.have / o.n) * 100}%` } })));
}

function choose(ui, id) {
  choosePath(ui.game.profile, id);
  ui.game.save();
  ui.renderPanel();
}

/** Les cartes en haut des activités : la vallée, le projet d'écurie (avec des chevaux) et le mode photo. */
export function teenCards(ui) {
  const p = ui.game.profile;
  const active = projectsView(p).find((x) => x.active && x.reward);
  const card = (pic, title, text, onClick) => h('button', { class: 'card actv-card pj-card', onClick },
    h('span', { class: 'card-emoji' }, icon(pic)), h('span', { class: 'card-main' }, h('b', {}, title), h('small', {}, text)));
  return [
    valleyCard(ui),
    hasHorses(p) ? card(active?.id ?? 'cross', t('pj_title'), active ? `${t(`pj_path_${active.id}`)} · ${t('pj_stage', { n: active.stage + 1, total: active.total })}` : t('pj_cardDesc'), () => openProjects(ui)) : null,
    card('aperture', t('ph_title'), t('ph_cardDesc'), () => ui.game.photoMode.enter()),
  ];
}
