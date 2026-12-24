// Détails de robe propres à chaque chat, lapin, cheval, vache, chèvre et mouton (voir coatTrim.js) : ceux que la bête n'a pas quittent son shader.

import { coatTrimmer } from './coatTrim.js';

/** Chat (catCoat.js) : son motif, son poil, le pompon du bobtail, ses taches blanches. */
export const catTrim = coatTrimmer([
  ['nu', 'cHair.x'],
  ['frise', 'cHair.y'],
  ['peluche', 'cHair.z'],
  ['plis', 'cHair.w'],
  ['pompon', 'cStub'],
  ['blanc', 'cWhiteT'],
  ['marques', 'mMarks'],
], [['motif', 'cPat']]);

/** Lapin (rabbitCoat.js) : son motif et son poil. */
export const rabbitTrim = coatTrimmer([
  ['velours', 'cHair.x'],
  ['peluche', 'cHair.y'],
  ['criniere', 'cHair.z'],
  ['marques', 'mMarks'],
], [['motif', 'cPat']]);

/** Vache, chèvre et mouton : leurs vraies marques (ownMarks.js). */
export const ruminantTrim = coatTrimmer([['marques', 'mMarks']]);

/** Cheval (horseCoat.js) : gris, isabelle, rouan, pie, appaloosa… et ses marques. */
export const horseTrim = coatTrimmer([
  ['gris', 'hGrey'],
  ['dun', 'hDun'],
  ['rouan', 'hRoan'],
  ['pointes', 'hPoints'],
  ['pie', 'hPinto'],
  ['leopard', 'hLeopard'],
  ['cape', 'hBlanket'],
  ['farine', 'hMealy'],
  ['truite', 'hFlea'],
  ['face', 'hFace'],
  ['balzanes', 'hSocks.x', 'hSocks.y', 'hSocks.z', 'hSocks.w'],
  ['marbre', 'hSkinMot'],
  ['sabots', 'hHoofStripe'],
  ['dore', 'hGold', 'hGoldDap'],
  ['marques', 'mMarks'],
]);
