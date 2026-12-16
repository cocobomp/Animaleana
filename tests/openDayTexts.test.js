// 🎪 🌳 Textes des portes ouvertes et du carnet de famille : chaque texte français a sa traduction anglaise.
import { describe, it, expect } from 'vitest';
import { OPEN_DAY_FR, OPEN_DAY_EN } from '../src/ui/openDayTexts.js';
import { FAMILY_FR, FAMILY_EN } from '../src/ui/familyTexts.js';
import { TASKS } from '../src/sim/openDay.js';

const base = (keys) => keys.filter((k) => !k.endsWith('_f'));

describe('textes des portes ouvertes et du carnet de famille', () => {
  it.each([['portes ouvertes', OPEN_DAY_FR, OPEN_DAY_EN], ['carnet de famille', FAMILY_FR, FAMILY_EN]])('%s : FR et EN ont les mêmes clés', (_, fr, en) => {
    expect(base(Object.keys(en)).sort()).toEqual(base(Object.keys(fr)).sort());
  });

  it('chaque travail a son texte et son conseil, et la note de chaque étoile sa phrase', () => {
    for (const t of TASKS) {
      expect(OPEN_DAY_FR[`od_task_${t.id}`]).toBeTruthy();
      expect(OPEN_DAY_FR[`od_tip_${t.id}`]).toBeTruthy();
    }
    expect(OPEN_DAY_FR.od_tip_animals).toBeTruthy();
    for (let s = 1; s <= 5; s++) expect(OPEN_DAY_EN[`od_resultSay${s}`]).toBeTruthy();
  });

  it('les clés ne prennent pas celles d\'un autre module (fam_, od_, mg_board_)', () => {
    for (const k of [...Object.keys(OPEN_DAY_FR), ...Object.keys(FAMILY_FR)]) expect(k).toMatch(/^(fam_|od_|mg_board_|mg_chore_fenceBoard)/);
  });
});
