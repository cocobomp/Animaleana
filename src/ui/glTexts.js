// Textes : 3D impossible ou perdue (gl_*). Fusionnés dans src/i18n.js.
// Écran « pas de 3D » et « Un instant… » (src/ui/noWebGL.js) : des phrases courtes pour une enfant de 8 ans, puis
// quelques lignes pour les parents (ce qui se passe, quoi essayer).

export const GL_FR = {
  // Pas de 3D au démarrage
  gl_title: 'Oh non ! La ferme ne peut pas s\'afficher.',
  gl_kid: 'Cet appareil n\'arrive pas à dessiner la ferme en 3D.',
  gl_kidHelp: 'Ce n\'est pas de ta faute ! Demande à un grand de t\'aider.',
  gl_retry: '🔄 Réessayer',
  gl_parents: '👪 Pour les parents',
  gl_why: 'Cet appareil ne peut pas afficher la 3D du jeu (WebGL 2).',
  gl_whyOther: 'Le jeu n\'a pas pu démarrer sur cet appareil.',
  gl_try: 'À essayer :',
  gl_tryRestart: 'Redémarrer l\'appareil.',
  gl_tryClose: 'Fermer les autres applis ouvertes.',
  gl_tryUpdate: 'Mettre à jour le système et le navigateur.',
  gl_tryBrowser: 'Ouvrir le jeu dans un autre navigateur (Chrome, Safari, Firefox ou Edge).',
  gl_tryUpdateAndroid: 'Mettre à jour Android, puis « Android System WebView » et Chrome dans le Play Store.',
  gl_tryUpdateIos: 'Mettre à jour iOS (Réglages › Général › Mise à jour logicielle).',
  gl_code: 'Code : {code}',
  // La 3D s'est arrêtée pendant le jeu
  gl_wait: 'Un instant…',
  gl_waitSub: 'La ferme se redessine.',
  // La ferme se prépare avant sa première image (src/ui/warmCover.js)
  gl_warm: 'La ferme se prépare…',
  gl_lostTitle: 'La 3D s\'est endormie.',
  gl_lostKid: 'Appuie sur « Réessayer » pour revenir à la ferme.',
  gl_lostWhy: 'La 3D du jeu s\'est arrêtée deux fois de suite sur cet appareil (mémoire pleine ou carte graphique réinitialisée).',
};

export const GL_EN = {
  // No 3D at start
  gl_title: 'Oh no! The farm can\'t show up.',
  gl_kid: 'This device can\'t draw the farm in 3D.',
  gl_kidHelp: 'It\'s not your fault! Ask a grown-up to help you.',
  gl_retry: '🔄 Try again',
  gl_parents: '👪 For parents',
  gl_why: 'This device can\'t display the game\'s 3D graphics (WebGL 2).',
  gl_whyOther: 'The game couldn\'t start on this device.',
  gl_try: 'What to try:',
  gl_tryRestart: 'Restart the device.',
  gl_tryClose: 'Close the other open apps.',
  gl_tryUpdate: 'Update the system and the browser.',
  gl_tryBrowser: 'Open the game in another browser (Chrome, Safari, Firefox or Edge).',
  gl_tryUpdateAndroid: 'Update Android, then "Android System WebView" and Chrome in the Play Store.',
  gl_tryUpdateIos: 'Update iOS (Settings › General › Software Update).',
  gl_code: 'Code: {code}',
  // The 3D stopped during the game
  gl_wait: 'Just a moment…',
  gl_waitSub: 'The farm is drawing itself again.',
  // The farm gets ready before its first picture (src/ui/warmCover.js)
  gl_warm: 'Getting the farm ready…',
  gl_lostTitle: 'The 3D fell asleep.',
  gl_lostKid: 'Tap "Try again" to go back to the farm.',
  gl_lostWhy: 'The game\'s 3D stopped twice in a row on this device (memory full or graphics reset).',
};
