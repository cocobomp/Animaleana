// 🔔 Les petits bruits des jouets, fabriqués (aucun fichier) : la balle qui couine, le grelot, la peluche, la croquette.

import { audio } from './audio.js';

export const toySound = {
  squeak() {
    if (audio.ready()) audio.tone(audio.sfx, { type: 'triangle', f: 1050, curve: [[0.05, 1650], [0.13, 1150]], dur: 0.17, gain: 0.05, attack: 0.01, release: 0.06 });
  },
  bell() {
    if (!audio.ready()) return;
    [2350, 2790, 2510].forEach((f, i) => audio.bell(audio.sfx, f, { t: audio.ready().currentTime + i * 0.055, gain: 0.018, decay: 0.16 }));
  },
  soft() {
    if (audio.ready()) audio.burst(audio.sfx, { dur: 0.09, gain: 0.045, attack: 0.005, decay: 0.08, filter: { type: 'lowpass', f: 620, q: 0.7, to: 240 } });
  },
  crunch() {
    if (audio.ready()) audio.burst(audio.sfx, { dur: 0.06, gain: 0.05, attack: 0.003, decay: 0.05, filter: { type: 'bandpass', f: 1500, q: 0.8, to: 800 } });
  },
};
