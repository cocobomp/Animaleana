// Les boutons du travail à pied (src/ui/groundworkPad.js) : très peu à la fois, et celui qui respire mène toujours
// l'exercice au bout, sans jamais défaire ce que le cheval est en train de faire.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { EXERCISES, exercise } from '../src/sim/groundwork.js';
import { padButtons, usefulButton } from '../src/ui/groundworkPad.js';

const horse = (n) => ({ species: 'horse', groundwork: { stars: Object.fromEntries(EXERCISES.slice(0, n).map((e) => [e.id, 2])) } });
const at = (id, over) => usefulButton({ goal: exercise(id), mode: 'circle', gait: 'walk', isFree: false, ...over });

describe('les boutons', () => {
  it('jamais plus de cinq, et un seul au tout début', () => {
    expect(padButtons({ a: horse(0), mode: 'near', gait: 'halt', hasRope: true })).toEqual(['faster']);
    for (const mode of ['near', 'circle', 'change', 'come', 'back', 'hips', 'join']) {
      expect(padButtons({ a: horse(11), mode, gait: 'walk', hasRope: true }).length).toBeLessThanOrEqual(5);
    }
  });

  it('sur le cercle : pas « plus vite » au galop, pas « Ho ! » à l\'arrêt', () => {
    expect(padButtons({ a: horse(4), mode: 'circle', gait: 'canter', hasRope: true })).not.toContain('faster');
    expect(padButtons({ a: horse(4), mode: 'circle', gait: 'halt', hasRope: true })).not.toContain('slower');
  });

  it('pendant qu\'il recule ou cède les hanches, les boutons ne sautent pas', () => {
    const near = padButtons({ a: horse(7), mode: 'near', gait: 'halt', hasRope: true });
    for (const mode of ['back', 'hips']) expect(padButtons({ a: horse(7), mode, gait: 'halt', hasRope: true })).toEqual(near);
  });
});

describe('le bouton qui respire', () => {
  it('il vient vers toi, change de main, recule : on le laisse finir', () => {
    for (const mode of ['come', 'change', 'back', 'hips']) for (const { id } of EXERCISES) expect(at(id, { mode, gait: 'halt' })).toBe(null);
  });

  it('l\'arrêt : « Ho ! », puis on attend qu\'il soit resté sans bouger, puis on repart', () => {
    expect(at('halt')).toBe('slower');
    expect(at('halt', { gait: 'halt', isHeld: false })).toBe(null);
    expect(at('halt', { gait: 'halt', isHeld: true })).toBe('faster');
  });

  it('ce qui se fait devant toi : « Viens » d\'abord ; sans longe : on l\'enlève devant toi', () => {
    expect(at('back')).toBe('come');
    expect(at('back', { mode: 'near', gait: 'halt' })).toBe('back');
    expect(at('free')).toBe('come');
    expect(at('free', { mode: 'near', gait: 'halt' })).toBe('free');
    expect(at('free', { mode: 'near', gait: 'halt', isFree: true })).toBe('faster');
    expect(at('joinup', { mode: 'near', gait: 'halt', isFree: true })).toBe('join');
  });
});

describe('le bouton « Travail à pied »', () => {
  it('ne passe pas devant un soin, une fenêtre, un panneau ou l\'examen du vétérinaire', () => {
    const css = readFileSync(new URL('../src/ui/groundwork.css', import.meta.url), 'utf8');
    const rule = css.match(/:is\(([^)]*)\)\s*\.gw-start\s*\{\s*display:\s*none;?\s*\}/);
    expect(rule).not.toBeNull();
    for (const mode of ['.mg-open', '.modal-open', '.panel-open', '.vx-open']) expect(rule[1]).toContain(mode);
  });
});
