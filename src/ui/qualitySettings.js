// Qualité graphique dans ⚙️ Réglages : Automatique (selon l'appareil, réglée en jouant), Haute ou Économie. La page est
// rechargée : l'anticrénelage et les textures se choisissent au démarrage du rendu.

import { t } from '../i18n.js';
import { isQualityAuto, QUALITY_AUTO } from '../game/webgl.js';
import { h } from './dom.js';

const CHOICES = [
  { id: QUALITY_AUTO, label: 'gq_auto', note: 'gq_autoNote' },
  { id: 'high', label: 'qualityHigh', note: 'gq_highNote' },
  { id: 'low', label: 'qualityLow', note: 'gq_lowNote' },
];

/** Les trois boutons et une ligne qui explique le choix en cours. */
export function qualitySettings(game) {
  const current = isQualityAuto() ? QUALITY_AUTO : game.quality;
  return [
    h('h3', {}, t('quality')),
    h('div', { class: 'row wrap' }, CHOICES.map(({ id, label }) => h('button', {
      class: current === id ? 'primary' : '',
      onClick: () => {
        if (id === current) return;
        game.setQuality(id);
        location.reload();
      },
    }, t(label)))),
    h('p', { class: 'note' }, t(CHOICES.find((c) => c.id === current).note)),
  ];
}
