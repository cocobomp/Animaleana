// Avant chaque fichier de tests (vite.config.js, test.setupFiles) : l'appareil « parle français ».
// Sans langue choisie, le jeu prend celle de l'appareil (src/i18n.js, defaultLang : anglais si elle est l'anglais,
// français sinon). Dans node, navigator.language est celle de l'ordinateur qui lance les tests (souvent « en-US ») :
// les tests qui lisent des textes sans choisir la langue dépendraient de la machine. On la fixe au français, la
// langue d'avant (un test qui remplace navigator, vi.stubGlobal, choisit la sienne).
const nav = globalThis.navigator;
if (nav) {
  try {
    Object.defineProperty(nav, 'language', { value: 'fr-FR', configurable: true });
    Object.defineProperty(nav, 'languages', { value: ['fr-FR', 'fr'], configurable: true });
  } catch {
    /* navigator figé : tant pis */
  }
}
