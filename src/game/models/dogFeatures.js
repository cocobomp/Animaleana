// Programme de robe propre à chaque chien : le shader (dogCoat.js) sait peindre toutes les robes — bouclettes du
// lagotto, taches du dalmatien, merle, bringé, truffe peinte, rides… — mais une race n'en a qu'une ou deux. Compilé
// entier, ce code inutile occupait les registres de la carte graphique et doublait le temps de chaque pixel de poil,
// même sans jamais s'exécuter. Les réglages à zéro sont donc écrits 0.0 dans le source : le compilateur retire le reste.
// Seuls les détails coûteux et rares sont triés, pour garder peu de programmes différents.

/** Détails à retirer quand ils sont nuls : [nom, écriture dans le GLSL, lecture dans les uniformes]. */
const FEATURES = [
  ['frisure', 'cCurl.x', (u) => u.cCurl.value.x],
  ['soie', 'cCurl.y', (u) => u.cCurl.value.y],
  ['bouclettes', 'cCurl.z', (u) => u.cCurl.value.z],
  ['truffe', 'cNose.w', (u) => u.cNose.value.w],
  ['plaques', 'cPatch.y', (u) => u.cPatch.value.y],
  ['rides', 'cWrinkle', (u) => u.cWrinkle.value],
  ['taches', 'cSpots', (u) => u.cSpots.value],
  ['merle', 'cMerle', (u) => u.cMerle.value],
  ['bringe', 'cBrindle', (u) => u.cBrindle.value],
  ['mouchetures', 'cTick', (u) => u.cTick.value],
  ['griffes', 'cFeetK', (u) => u.cFeetK?.value],
];
// (le nom seul : ni un nom plus long comme cTickC, ni la déclaration « uniform float cTick; »)
const PATTERNS = FEATURES.map(([, code]) => (code.includes('.')
  ? new RegExp(`\\b${code.replace('.', '\\.')}\\b`, 'g')
  : new RegExp(`(?<!uniform float )\\b${code}\\b`, 'g')));

/** Clé des détails portés par un chien : deux chiens de même clé partagent leur programme. */
export function coatFeatures(u) {
  return FEATURES.filter(([, , read]) => read(u)).map(([name]) => name).join('+');
}

/** Source GLSL sans les détails absents de ce chien. */
export function trimCoat(source, u) {
  return FEATURES.reduce((s, [, , read], i) => (read(u) ? s : s.replace(PATTERNS[i], '0.0')), source);
}
