// ✍️ Reprendre dans une phrase un nom déjà écrit ailleurs à l'écran : le titre d'une quête, le nom d'un bouton.

const PICTURES = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;

/** Un titre mis devant un « ! » : sans le sien (« Chapitre réussi : En selle : au trot, puis au galop ! ! »). */
export const bareName = (title) => title.replace(/\s*!+\s*$/, '');

/** Ce qui est écrit sur un bouton, sans son icône ni la touche du clavier (« 👍 C'est parti ! » → « C'est parti ! »). */
export function buttonName(button) {
  const words = [...(button?.childNodes ?? [])].filter((n) => n.nodeName !== 'KBD').map((n) => n.textContent);
  return words.join(' ').replace(PICTURES, '').replace(/\s+/g, ' ').trim();
}
