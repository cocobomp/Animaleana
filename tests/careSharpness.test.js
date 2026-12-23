// Finesse et lumière des scènes de soin : définition sur téléphone (src/game/care/sharpness.js), rebond du sol sous
// l'animal (src/game/care/bounce.js).
import { describe, expect, it } from 'vitest';

import { FLOOR_BOUNCE, floorBounce } from '../src/game/care/bounce.js';
import { PHONE_CARE_RATIO, careSharpness, hasCompactColor } from '../src/game/care/sharpness.js';

const phone = (game) => careSharpness({ hasHighQuality: false, dpr: 3, game: { ratio: 1.25, msaa: true, isCompact: true, ...game } });

describe('définition des soins', () => {
  it('téléphone : image plus fine que celle du jeu, anticrénelage laissé à la cible de la scène', () => {
    expect(phone()).toEqual({ ratio: PHONE_CARE_RATIO, msaa: false });
    expect(careSharpness({ hasHighQuality: false, dpr: 1.5, game: { ratio: 1.25, msaa: true, isCompact: true } }).ratio).toBe(1.5);
  });

  it('appareil trouvé trop lent, ou sans couleurs compactes : la définition du jeu', () => {
    expect(phone({ ratio: 1, msaa: false })).toEqual({ ratio: 1, msaa: false });
    expect(phone({ isCompact: false })).toEqual({ ratio: 1.25, msaa: true });
  });

  it('qualité haute : celle du jeu, au plus 2 ; sans jeu (aperçus) : anticrénelé', () => {
    expect(careSharpness({ hasHighQuality: true, dpr: 3, game: { ratio: 2.5, msaa: false, isCompact: true } })).toEqual({ ratio: 2, msaa: true });
    expect(careSharpness({ hasHighQuality: false, dpr: 3, game: null })).toEqual({ ratio: 1.5, msaa: true });
  });

  it('couleurs compactes : seulement avec l\'extension et quatre échantillons', () => {
    const renderer = (extension, samples) => ({
      extensions: { has: (x) => extension && x === 'EXT_color_buffer_float' },
      getContext: () => ({ getInternalformatParameter: () => samples }),
    });
    expect(hasCompactColor(renderer(true, [4, 2]))).toBe(true);
    expect(hasCompactColor(renderer(true, [2]))).toBe(false);
    expect(hasCompactColor(renderer(true, null))).toBe(false);
    expect(hasCompactColor(renderer(false, [4]))).toBe(false);
    expect(hasCompactColor(null)).toBe(false);
  });
});

describe('rebond du sol', () => {
  it('aucun sol ne verdit l\'animal ; la neige l\'éclaire', () => {
    for (const floor of Object.keys(FLOOR_BOUNCE)) {
      const { r, g } = floorBounce(floor);
      expect(g).toBeLessThan(r * 1.25);
    }
    expect(floorBounce('grass', true).g).toBeGreaterThan(2 * floorBounce('grass').g);
    expect(floorBounce('inconnu')).toEqual(floorBounce('grass'));
  });
});
