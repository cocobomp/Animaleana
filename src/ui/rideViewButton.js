// 🎥 Le bouton des vues à cheval pendant la balade (écran du trajet, src/ui/trip.js) : derrière le cheval, entre ses
// oreilles, de côté. La même vue qu'à la ferme (profile.settings.rideView, src/sim/rideViews.js), gardée dans la partie.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { savedRideView, nextRideView, trailModeOf, viewOfTrailMode } from '../sim/rideViews.js';

/** La vue gardée, posée sur la vue 3D de la balade (TrailView) si elle n'y est pas encore. */
export function syncTrailView(ui, rv) {
  const want = trailModeOf(savedRideView(ui.game?.profile?.settings));
  if (rv && rv.cameraMode !== want) rv.setCameraMode(want);
}

/** Le gros bouton 🎥 : un appui, la vue suivante. */
export function trailViewButton(ui, rv, onChange) {
  syncTrailView(ui, rv);
  const view = viewOfTrailMode(rv?.cameraMode);
  return h('button', {
    class: 'small rv-btn',
    title: t('rv_button'),
    onClick: () => {
      const next = nextRideView(view);
      const settings = ui.game?.profile?.settings;
      if (settings) settings.rideView = next;
      rv?.setCameraMode(trailModeOf(next));
      onChange?.();
    },
  }, `🎥 ${t(`rv_${view}`)}`);
}
