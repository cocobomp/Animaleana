// L'écran de lancement (écrit dans index.html, pour s'afficher avant tout le reste) : il s'efface quand l'accueil est
// dessiné dessous, et revient le temps de passer à une nouvelle version (src/ui/updates.js).

const FADE_MS = 240; // (comme la transition de #start, index.html)
const PAINT_MS = 300; // (une fenêtre cachée ne dessine pas : on n'attend pas plus)
const LOST_KEY = 'animaleana.start'; // les relances après un fichier perdu, comptées par index.html

const startEl = () => document.getElementById('start');
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const twoFrames = () => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
const painted = () => Promise.race([twoFrames(), wait(PAINT_MS)]);

/** La feuille de style du jeu est là : sans elle, l'accueil est une page noire. (Perdue : index.html relance la page.) */
async function styled() {
  const link = document.querySelector('link[rel="stylesheet"]');
  if (!link || link.sheet?.cssRules.length) return;
  await new Promise((resolve) => { link.addEventListener('load', resolve, { once: true }); });
}

/** L'accueil (ou l'écran « pas de 3D ») est là : l'écran de lancement s'efface dès la prochaine image. */
export async function hideStartScreen() {
  const start = startEl();
  if (!start || start.hidden) return;
  await styled();
  try {
    sessionStorage.removeItem(LOST_KEY);
  } catch {
    /* pas de stockage */
  }
  start.dataset.done = ''; // (index.html : le lancement a réussi, plus rien à dire ni à relancer)
  await painted();
  start.classList.add('out');
  await wait(FADE_MS);
  start.hidden = true;
  for (const text of start.querySelectorAll('.start-slow, .start-retry')) text.hidden = true;
  start.querySelector('.start-steps').hidden = false;
}

/** Le même écran, par-dessus l'accueil. Rend la main quand il couvre tout. */
export async function showStartScreen() {
  const start = startEl();
  if (!start) return;
  start.hidden = false;
  await painted();
  start.classList.remove('out');
  await wait(FADE_MS);
}
