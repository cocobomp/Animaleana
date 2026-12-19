// Détail du décor réglé sur l'appareil (src/game/sceneryDetail.js).
import { describe, expect, it } from 'vitest';

import { DETAIL_LEVELS, SceneryDetail } from '../src/game/sceneryDetail.js';

const TOP = DETAIL_LEVELS.length - 1;

/** Joue seconds secondes à ms millisecondes par image. */
function play(detail, seconds, ms) {
  for (let t = 0; t < seconds; t += ms / 1000) detail.frame(ms / 1000);
}

describe('détail du décor', () => {
  it('reste entier quand le jeu est fluide', () => {
    const d = new SceneryDetail();
    play(d, 30, 16.7);
    expect(d.level).toBe(TOP);
    expect(d.share).toBe(1);
  });

  it('descend palier par palier quand les images sont lentes, jusqu\'à rien', () => {
    const d = new SceneryDetail();
    play(d, 6, 30);
    expect(d.level).toBe(TOP - 1);
    play(d, 30, 30);
    expect(d.share).toBe(0);
  });

  it('ne remonte jamais au palier qui était trop lourd', () => {
    const d = new SceneryDetail();
    play(d, 6, 30);
    play(d, 60, 16.7);
    expect(d.level).toBe(TOP - 1);
  });

  it('part bas et remonte quand l\'appareil est à l\'aise', () => {
    const d = new SceneryDetail({ level: 1 });
    play(d, 60, 16.7);
    expect(d.level).toBe(TOP);
  });

  it('ignore un onglet resté en arrière-plan et un choix fait à la main', () => {
    const away = new SceneryDetail();
    play(away, 60, 900);
    expect(away.level).toBe(TOP);
    const chosen = new SceneryDetail({ isAuto: false });
    play(chosen, 30, 40);
    expect(chosen.level).toBe(TOP);
  });
});
