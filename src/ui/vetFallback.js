// L'examen sans 3D (WebGL absent, très rare) : de grands boutons, un par zone de l'outil choisi, pour que l'examen
// reste faisable (src/ui/vetStage.js). Les mesures sont prises « avec l'aide du docteur » : le cœur compté pour toi,
// la gencive chronométrée, la marche regardée.

import { h } from './dom.js';
import { t } from '../i18n.js';
import { TOOL_ZONES, measureFor } from '../sim/vetExam.js';
import { ZONE_EMOJI } from '../game/care/vetZones.js';

/** Ce qu'il faut à chaque mesure quand le docteur aide. */
function helpedInput(id, cs) {
  if (id === 'heart') return { assisted: true };
  if (id === 'crt') return { seconds: cs.crt };
  if (id === 'gait') return { answer: cs.lame ? 'lame' : 'sound' };
  return {};
}

/** Les boutons de l'examen sans 3D. stage : la scène (el, o, cs, a). Renvoie { setTool }. */
export function fallbackButtons(stage) {
  const { o, cs } = stage;
  const box = h('div', { class: 'vx-flat' });
  stage.el.replaceChildren(box);
  const run = (ids) => {
    for (const id of ids) o.measure?.(id, helpedInput(id, cs));
  };
  const button = (emoji, label, ids) => h('button', { class: 'vx-stage-btn', type: 'button', onClick: () => run(ids) }, `${emoji} ${label}`);
  const setTool = (tool) => {
    if (!tool) {
      box.replaceChildren(h('p', {}, t('vx_h_start')));
      return;
    }
    const zones = TOOL_ZONES[tool];
    if (!zones) {
      const id = tool === 'scale' ? 'weight' : 'gait';
      box.replaceChildren(button(tool === 'scale' ? '⚖️' : '👣', t(`vx_m_${id}`), [id]));
      return;
    }
    box.replaceChildren(...zones.map((z) => {
      const ids = tool === 'mouth' ? ['gums', 'crt'] : [measureFor(tool, z)];
      return button(ZONE_EMOJI[z], t(`vx_zone_${z}`), ids);
    }));
  };
  setTool(null);
  return { setTool };
}
