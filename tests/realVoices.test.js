// 🔊 Les voix du jeu sont de vrais enregistrements : aucune n'est fabriquée par le code, et rien ne casse sans son.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { audio, Audio } from '../src/game/audio.js';
import { say } from '../src/game/groundwork/voice.js';
import { cluck } from '../src/game/henVoice.js';
import { quack } from '../src/game/town/townSounds.js';

const played = () => audio.sample.mock.calls.map(([, family]) => family);

describe('les voix : de vrais enregistrements', () => {
  beforeEach(() => {
    vi.spyOn(audio, 'ready').mockReturnValue({ currentTime: 3 });
    vi.spyOn(audio, 'gate').mockReturnValue(true);
    vi.spyOn(audio, 'sample').mockReturnValue(0.5);
    vi.spyOn(audio, 'tone');
    vi.spyOn(audio, 'burst');
  });
  afterEach(() => {
    expect(audio.tone).not.toHaveBeenCalled();
    expect(audio.burst).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('poules et coq : à chacun son cri, plus doux de loin', () => {
    for (const kind of ['calm', 'proud', 'fuss', 'crow']) expect(cluck(kind)).toBe(true);
    expect(played()).toEqual(['hen-calm', 'hen-proud', 'hen-fuss', 'rooster']);
    const near = audio.sample.mock.calls[0][2].gain;
    cluck('calm', { gain: 0.5, pitch: 1.05 });
    expect(audio.sample.mock.lastCall[2]).toEqual({ gain: near / 2, rate: 1.05 });
  });

  it('travail à pied : la langue claque deux fois, trois pour le galop, une pour changer de main ; un bisou pour venir', () => {
    say('faster', 1);
    expect(played()).toEqual(['tongue-click', 'tongue-click']);
    say('faster', 2);
    expect(played()).toHaveLength(5);
    say('change');
    say('come');
    say('join');
    expect(played().slice(5)).toEqual(['tongue-click', 'kiss', 'kiss']);
    for (const order of ['slower', 'halt', 'back']) expect(say(order), order).toBe(false);
  });

  it('la cane au bord de la route', () => {
    quack();
    expect(played()).toEqual(['duck']);
  });

  it('un enregistrement pas encore arrivé : le silence', () => {
    audio.sample.mockReturnValue(0);
    expect(cluck('proud')).toBe(false);
    expect(say('come')).toBe(false);
  });
});

describe('chiots et chatons', () => {
  const heard = (species, mood, pitch) => {
    const a = new Audio({ clock: () => 10, autoUnlock: false });
    a.ctx = { currentTime: 0 };
    a.sample = vi.fn(() => 0.5);
    a.voice(species, mood, { pitch });
    return a.sample.mock.lastCall[1];
  };

  it('le nouveau-né geint, le chiot a sa petite voix, l\'adulte aboie', () => {
    expect(heard('dog', 'neutral', 1.75)).toBe('dog-whine');
    expect(heard('dog', 'happy', 1.6)).toBe('dog-small');
    expect(heard('dog', 'neutral', 1)).toBe('dog-bark');
    expect(heard('dog', 'sad', 1.6)).toBe('dog-whine');
  });

  it('le chaton a une voix de chaton, pas celle d\'un chat accéléré', () => {
    expect(heard('cat', 'happy', 1.6)).toBe('kitten');
    expect(heard('cat', 'neutral', 1)).toBe('cat-meow');
  });
});
