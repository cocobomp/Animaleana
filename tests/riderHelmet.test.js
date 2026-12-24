// ⛑️ La bombe des autres cavaliers (élève d'un cours, visiteurs d'une balade) : posée tout de suite sur la tête dessinée,
// puis ajustée au vrai crâne quand le corps réaliste arrive.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeDocument } from './fixtures/careCtx.js';

const wearRealHelmet = vi.fn();
vi.mock('../src/game/models/avatarHelmet.js', () => ({ wearRealHelmet: (...a) => wearRealHelmet(...a) }));

fakeDocument(); // (les dessins des matières)
const { UNDER_HELMET, lendHelmet } = await import('../src/game/riderHelmet.js');

const rider = () => ({ head: new THREE.Group() });
beforeEach(() => wearRealHelmet.mockReset());

describe('la bombe prêtée par le club', () => {
  it('les mèches rentrées dessous, et pas de chapeau', () => {
    expect(UNDER_HELMET).toEqual({ helmet: true, hat: false });
  });

  it('corps réaliste pas encore là : sur la tête dessinée, puis sur le vrai crâne', () => {
    wearRealHelmet.mockReturnValueOnce(null).mockReturnValue(new THREE.Group());
    const avatar = rider();
    const helmet = lendHelmet(avatar, { seed: 1, hairStyle: 'ponytail' });
    expect(helmet.parent).toBe(avatar.head);
    expect(helmet.position.y).toBeGreaterThan(0);
    avatar.onBody();
    expect(wearRealHelmet).toHaveBeenCalledTimes(2);
    expect(wearRealHelmet).toHaveBeenLastCalledWith(avatar, helmet);
  });

  it('corps réaliste déjà là : ajustée tout de suite, sans ombre sur les yeux', () => {
    wearRealHelmet.mockReturnValue(new THREE.Group());
    const avatar = rider();
    const helmet = lendHelmet(avatar);
    expect(avatar.onBody).toBeUndefined();
    helmet.traverse((o) => expect(o.castShadow).toBe(false));
  });
});
