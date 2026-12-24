// Après chaque test (vite.config.js, test.setupFiles), node reprend la main un instant. Sans cela, un fichier de longs calculs
// (les modèles 3D : trois minutes et demie chez GitHub) empêchait vitest de lire les réponses de son propre rapporteur, qui
// abandonnait au bout d'une minute (« Timeout calling onTaskUpdate ») : tous les tests étaient bons, et la mise en ligne échouait.
import { afterEach } from 'vitest';

const { setImmediate: nextTurn } = globalThis; // (le vrai, avant qu'un test ne remplace l'horloge)

afterEach(() => new Promise((resolve) => {
  nextTurn(resolve);
}));
