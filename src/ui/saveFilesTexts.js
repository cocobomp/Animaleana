// Textes : parties gardées dans des fichiers de l'appli, partage du fichier (svf_*). Fusionnés dans src/i18n.js.
// (src/native/saveFiles.js, src/ui/saveGame.js ; les autres textes de « 💾 / 📂 » : src/ui/saveTexts.js, sv_*)

export const SAVEFILES_FR = {
  // 📱 Sous « 💾 / 📂 » dans l'appli (à la place de sv_why : l'adresse du jeu ne change pas dans l'appli).
  svf_why: 'Pour changer d\'appareil, garde ta partie dans un fichier. Tu jouais sur le site du jeu ? Là-bas, touche « 💾 Sauvegarder ma partie », puis ici « 📂 Restaurer une partie » et choisis ce fichier.',
  // (sv_help parle d'AirDrop : pas sur Android)
  svf_helpAndroid: 'Le jeu fait un fichier avec ta partie et tous tes animaux. Garde-le bien : dans Fichiers, dans Drive ou par mail. Sur un autre appareil, touche « 📂 Restaurer une partie » et choisis ce fichier.',
  svf_shareTitle: 'Où garder ta partie ?', // titre de la feuille de partage (Android)
  svf_shareFailed: '😕 Le fichier n\'a pas pu être partagé. Réessaie dans un instant.',
  svf_err_tooNew: 'Ce fichier vient d\'une version plus récente du jeu. Demande à un adulte de mettre l\'appli à jour, puis réessaie.',
  // Profil de la liste dont la partie ne peut pas être lue (src/ui/screens.js).
  svf_unreadable_title: 'La partie de {name} ne s\'ouvre pas',
  svf_unreadable: 'Elle est peut-être abîmée. Si tu l\'as gardée dans un fichier (« 💾 Sauvegarder ma partie »), touche « 📂 Restaurer une partie » et choisis ce fichier. Tes autres parties ne sont pas touchées.',
  // Au lancement : stockage plein, des parties n'ont pas pu revenir des fichiers de l'appli.
  svf_restoreFull: '📱 Il manque de la place : certaines parties n\'ont pas encore pu revenir. Elles restent bien gardées dans l\'appli, le jeu réessaiera la prochaine fois.',
};

export const SAVEFILES_EN = {
  svf_why: 'To move to another device, keep your game in a file. Did you play on the game\'s website? There, tap “💾 Save my game”, then here tap “📂 Restore a game” and choose that file.',
  svf_helpAndroid: 'The game makes a file with your game and all your animals. Keep it safe: in Files, in Drive or by email. On another device, tap “📂 Restore a game” and choose this file.',
  svf_shareTitle: 'Where to keep your game?',
  svf_shareFailed: '😕 The file couldn\'t be shared. Try again in a moment.',
  svf_err_tooNew: 'This file comes from a newer version of the game. Ask a grown-up to update the app, then try again.',
  svf_unreadable_title: '{name}\'s game won\'t open',
  svf_unreadable: 'It may be damaged. If you kept it in a file (“💾 Save my game”), tap “📂 Restore a game” and choose that file. Your other games are not affected.',
  svf_restoreFull: '📱 Not enough space: some games couldn\'t come back yet. They are still kept safe in the app; the game will try again next time.',
};
