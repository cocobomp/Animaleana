// L'écran de lancement (index.html) s'affiche dès que la page arrive. La feuille de style du jeu, que Vite met en tête de
// page, le ferait attendre : elle passe après lui, à l'endroit marqué.
const MARK = '<!-- styles du jeu -->';

export function startScreenFirst() {
  return {
    name: 'animaleana-start-screen',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const link = html.match(/\s*<link rel="stylesheet"[^>]*>/)?.[0];
        if (!link || !html.includes(MARK)) return html;
        return html.replace(link, '').replace(MARK, link.trim());
      },
    },
  };
}
