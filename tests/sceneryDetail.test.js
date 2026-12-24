// Détail du décor réglé sur l'appareil (src/game/sceneryDetail.js).
import { describe, expect, it } from 'vitest';

import { DETAIL_LEVELS, FULL_SCENERY, RICH_SHARES, SceneryDetail, SHARP_RATIOS } from '../src/game/sceneryDetail.js';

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

  it('descend deux paliers d\'un coup quand le jeu rame vraiment', () => {
    const d = new SceneryDetail();
    play(d, 5.2, 45);
    expect(d.level).toBe(TOP - 2);
    play(d, 30, 45);
    expect(d.level).toBe(0);
  });

  it('sur téléphone, épaissit l\'herbe avant d\'affiner l\'image, et rend d\'abord la finesse', () => {
    const d = new SceneryDetail({ richShares: RICH_SHARES, sharpRatios: SHARP_RATIOS });
    const seen = [];
    for (let i = 0; i < 60; i++) {
      seen.push(`${d.share} ${d.ratio}`);
      play(d, 1, 16.7);
    }
    expect([...new Set(seen)]).toEqual(['1 null', '1.5 null', '2 null', '2 1.5', '2 1.75', '2 2']);
    play(d, 3, 25);
    expect([d.share, d.ratio]).toEqual([2, 1.75]);
    d.stayPlain();
    expect([d.level, d.share, d.ratio]).toEqual([FULL_SCENERY, 1, null]);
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
