// ✍️ Un titre ou un bouton repris dans une phrase (src/ui/wording.js).
import { describe, it, expect } from 'vitest';
import { bareName, buttonName } from '../src/ui/wording.js';
import { t, setLang } from '../src/i18n.js';
import { installFakeDom } from './helpers/fakeDom.js';

const button = (...childNodes) => ({ childNodes });
const text = (textContent) => ({ nodeName: '#text', textContent });

describe('reprendre un nom dans une phrase', () => {
  it('« Chapitre réussi : … ! » : un seul point d\'exclamation, en français et en anglais', () => {
    installFakeDom();
    expect(t('qj_chapterDone', { name: bareName(t('o_rideCanter1')) })).toBe('Chapitre réussi : En selle : au trot, puis au galop !');
    expect(t('quest_followDone', { name: bareName(t('o_rideCanter1')) })).not.toMatch(/!\s*!/);
    setLang('en');
    expect(t('qj_chapterDone', { name: bareName(t('o_rideCanter1')) })).toBe('Chapter complete: In the saddle: trot, then canter!');
    expect(t('quest_followDone', { name: bareName(t('o_rideCanter1')) })).not.toMatch(/!\s*!/);
    setLang('fr');
    expect(bareName('Adopte un cheval')).toBe('Adopte un cheval');
  });

  it('le nom d\'un bouton : sans son icône ni la touche du clavier', () => {
    expect(buttonName(button(text('Super !')))).toBe('Super !');
    expect(buttonName(button(text('👍 C\'est parti !'), { nodeName: 'KBD', textContent: 'Entrée' }))).toBe('C\'est parti !');
    expect(buttonName(null)).toBe('');
  });

  it('le guide dit ce nom, plus « OK »', () => {
    expect(t('tuto_hint_modalOk', { ok: t('levelCard_ok') })).toBe('Lis le message, puis touche « Super ! ».');
    expect(t('tuto_hint_modal', { ok: 'Commencer' })).toBe('Choisis un nom, puis touche « Commencer ».');
  });
});
