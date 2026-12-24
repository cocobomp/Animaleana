// La fenêtre du cabinet vétérinaire (clinic.js) : ses montants, sa tablette, et dehors le jardin de la saison, à
// l'heure et au temps qu'il fait dans le jeu (gardenView.js).

import * as THREE from 'three';

import { TintBatch, roundBox } from '../models/tintKit.js';
import { gardenView } from './gardenView.js';

const FRAME = 0xe9e4d7;
// Ce qu'on voit du jardin (peint en hauteur) : de la pelouse au bas du ciel.
const CROP = { from: 0.24, height: 0.56 };
// Clarté du dehors selon l'heure : la nuit, une vitre bleue et sombre.
const OUTSIDE = { matin: [0.86, 0.84, 0.8], jour: [0.94, 0.94, 0.92], soir: [0.8, 0.62, 0.48], nuit: [0.045, 0.065, 0.13] };

function moodOf(amb) {
  if (amb.foggy) return 'foggy';
  return amb.weather === 'clear' ? 'sunny' : 'dull';
}

/** La fenêtre w × h centrée en (x, y) contre le mur (z = 0, la pièce vers +z) ; amb : careAmbience (setting.js). */
export function clinicWindow(keep, { x, y, w, h, amb }) {
  const g = new THREE.Group();
  const view = keep(gardenView({ season: amb.season, isWhite: amb.snowGround, mood: moodOf(amb) }));
  view.repeat.set(1, CROP.height);
  view.offset.set(0, CROP.from);
  const pane = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), keep(new THREE.MeshBasicMaterial({ map: view, color: new THREE.Color(...OUTSIDE[amb.time]) })));
  pane.position.set(x, y, 0.008);
  g.add(pane);
  const b = new TintBatch();
  for (const s of [-1, 1]) {
    b.tint('glossy', FRAME, roundBox(0.075, h + 0.14, 0.06, 0.012), { at: [x + s * (w / 2 + 0.02), y, 0.03] });
    b.tint('glossy', FRAME, roundBox(w + 0.14, 0.075, 0.06, 0.012), { at: [x, y + s * (h / 2 + 0.02), 0.03] });
    b.tint('glossy', FRAME, roundBox(0.026, h, 0.036, 0.008), { at: [x + (s * w) / 4, y, 0.022] });
  }
  b.tint('glossy', FRAME, roundBox(0.06, h, 0.05, 0.01), { at: [x, y, 0.028] });
  b.tint('glossy', FRAME, roundBox(w, 0.026, 0.036, 0.008), { at: [x, y + h * 0.16, 0.022] });
  b.tint('glossy', FRAME, roundBox(w + 0.24, 0.036, 0.17, 0.012), { at: [x, y - h / 2 - 0.05, 0.085] });
  b.build(g, { shadow: false });
  return g;
}
