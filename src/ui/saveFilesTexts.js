// Textes : parties gardées dans des fichiers de l'appli, partage du fichier (svf_*). Fusionnés dans src/i18n.js.
// (src/native/saveFiles.js, src/ui/saveGame.js ; les autres textes de « 💾 / 📂 » : src/ui/saveTexts.js, sv_*)

export const SAVEFILES_FR = {
  // 📱 Sous « 💾 / 📂 » dans l'appli (à la place de sv_why : l'adresse du jeu ne change pas dans l'appli).
  svf_why: 'Pour changer d\'appareil : garde ta partie dans un fichier. Tu jouais sur le site du jeu ? Là-bas, touche « 💾 Sauvegarder ma partie », puis ici « 📂 Restaurer une partie » et choisis ce fichier.',
  // (sv_help parle d'AirDrop : pas sur Android)
  svf_helpAndroid: 'Le jeu fait un fichier avec ta partie et tous tes animaux. Garde-le bien : dans Fichiers, dans Drive ou par mail. Sur un autre appareil, touche « 📂 Restaurer une partie » et choisis ce fichier.',
  svf_shareTitle: 'Où garder ta partie ?', // titre de la feuille de partage (Android)
  svf_shareFailed: '😕 Le fichier n\'a pas pu être partagé. Réessaie dans un instant.',
  // 👪 Avant la feuille de partage (Mail, Messages, Drive…), la question du contrôle parental (src/ui/parentGate.js).
  svf_askAdult: '👪 Ensuite, demande à un adulte : il répond à une petite question, puis choisit où garder le fichier.',
  // Profil de la liste dont la partie ne peut pas être lue (src/ui/screens.js).
  svf_unreadable_title: 'La partie de {name} ne s\'ouvre pas',
  svf_unreadable: 'Elle est peut-être abîmée. Si tu l\'as gardée dans un fichier (« 💾 Sauvegarder ma partie »), touche « 📂 Restaurer une partie » et choisis ce fichier : elle reprendra sa place. Tes autres parties ne sont pas touchées.',
  // 📂 La partie du fichier peut prendre la place de celle qui ne s'ouvre plus (src/ui/saveGame.js).
  svf_brokenHere: '😕 Sur cet appareil, la partie « {name} » ne s\'ouvre plus. Celle du fichier peut prendre sa place.',
  svf_repair: 'Réparer « {name} » avec ce fichier',
  svf_repaired: '« {name} » est réparée : elle a repris sa place dans tes profils, avec tous ses animaux.',
  // Au lancement : stockage plein, des parties n'ont pas pu revenir des fichiers de l'appli.
  svf_restoreFull: '📱 Il manque de la place : certaines parties n\'ont pas encore pu revenir. Elles restent bien gardées dans l\'appli, le jeu réessaiera la prochaine fois.',
};

export const SAVEFILES_EN = {
  svf_why: 'To move to another device: keep your game in a file. Did you play on the game\'s website? There, tap “💾 Save my game”, then here tap “📂 Restore a game” and choose that file.',
  svf_helpAndroid: 'The game makes a file with your game and all your animals. Keep it safe: in Files, in Drive or by email. On another device, tap “📂 Restore a game” and choose this file.',
  svf_shareTitle: 'Where to keep your game?',
  svf_shareFailed: '😕 The file couldn\'t be shared. Try again in a moment.',
  svf_askAdult: '👪 Then ask a grown-up: they answer a little question, then choose where to keep the file.',
  svf_unreadable_title: '{name}\'s game won\'t open',
  svf_unreadable: 'It may be damaged. If you kept it in a file (“💾 Save my game”), tap “📂 Restore a game” and choose that file: it will be back in its place. Your other games are not affected.',
  svf_brokenHere: '😕 On this device, the game “{name}” won\'t open any more. The one in this file can take its place.',
  svf_repair: 'Fix “{name}” with this file',
  svf_repaired: '“{name}” is fixed: it\'s back in your profiles, with all its animals.',
  svf_restoreFull: '📱 Not enough space: some games couldn\'t come back yet. They are still kept safe in the app; the game will try again next time.',
};
