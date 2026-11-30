// Textes : coin des parents, contrôle parental, confidentialité (par_*). Fusionnés dans src/i18n.js.
// Le contrôle parental (src/ui/parentGate.js) parle à l'enfant (« Demande à un adulte ») ; le coin des parents
// (src/ui/parentsCorner.js) parle aux parents (vouvoiement).

export const PARENT_FR = {
  // 👪 Le contrôle parental
  par_gateTitle: 'Demande à un adulte',
  par_gateIntro: 'Ceci est pour les parents. Pour continuer, un adulte répond à cette question :',
  par_gateKeys: 'Chiffres de la réponse',
  par_gateErase: 'Effacer un chiffre',
  par_gateCheck: 'Valider la réponse',
  par_gateWrong: 'Ce n\'est pas ça. Encore {n} essais, avec une nouvelle question.',
  par_gateWrong_one: 'Ce n\'est pas ça. Dernier essai, avec une nouvelle question.',
  par_gateFail: 'Ce n\'est pas la bonne réponse. Demande à un adulte de t\'aider 🙂',

  // 👪 Le coin des parents
  par_title: 'Coin des parents',
  par_intro: 'Pour les parents : ce que le jeu fait des données, où sont les parties, et comment nous écrire.',
  par_dataTitle: 'Les données',
  par_dataApp: 'Rien ne quitte l\'appareil. Pas de compte, pas de publicité, pas de mesure d\'audience ni de pistage, pas d\'achat dans l\'appli. Le jeu ne collecte aucune donnée et marche sans Internet.',
  par_dataWeb: 'Sans compte, rien ne quitte l\'appareil : les parties restent dans ce navigateur. Pas de publicité, pas de mesure d\'audience ni de pistage, pas d\'achat. Deux choses facultatives envoient des données : la sauvegarde en ligne (avec un compte Google) et « 💌 Ton avis » (anonyme). La politique de confidentialité dit exactement quoi.',
  par_linksGated: 'Les liens vers Internet, l\'e-mail et l\'envoi d\'un fichier de partie (« 💾 Sauvegarder ma partie ») passent d\'abord par une question pour les adultes.',
  par_savesTitle: 'Les parties',
  par_savesApp: 'Les parties sont gardées sur cet appareil, et dans sa sauvegarde (iCloud ou Google) si vous l\'avez activée. Pour passer à un autre appareil : « 💾 Sauvegarder ma partie » fait un fichier, que vous envoyez où vous voulez ; sur l\'autre appareil, « 📂 Restaurer une partie ». Supprimer l\'appli efface ses parties : gardez d\'abord un fichier.',
  par_savesWeb: 'Les parties sont gardées dans ce navigateur, sur cet appareil. Pour passer à un autre appareil : « 💾 Sauvegarder ma partie » fait un fichier ; sur l\'autre appareil, « 📂 Restaurer une partie ». Effacer les données du site dans le navigateur efface les parties : gardez d\'abord un fichier.',
  par_policyTitle: 'Politique de confidentialité',
  par_policyIntro: 'Tout ce que le jeu fait (et ne fait pas) avec les données, en détail :',
  par_policyRead: 'Lire la politique de confidentialité',
  par_policyOnline: 'La politique de confidentialité est sur le site du jeu : {url}',
  par_back: 'Retour',
  par_contactTitle: 'Nous contacter',
  par_contactStore: 'Une question ? Écrivez-nous depuis la page du jeu sur l\'App Store ou Google Play.',
  par_contactMail: 'Une question ? Écrivez-nous : {email}',
  par_contactBtn: 'Écrire un e-mail',
};

export const PARENT_EN = {
  par_gateTitle: 'Ask a grown-up',
  par_gateIntro: 'This is for parents. To continue, a grown-up answers this question:',
  par_gateKeys: 'Answer digits',
  par_gateErase: 'Delete a digit',
  par_gateCheck: 'Check the answer',
  par_gateWrong: 'Not quite. {n} more tries, with a new question.',
  par_gateWrong_one: 'Not quite. Last try, with a new question.',
  par_gateFail: 'That\'s not the right answer. Ask a grown-up to help you 🙂',

  par_title: 'Parents\' corner',
  par_intro: 'For parents: what the game does with data, where saved games are, and how to reach us.',
  par_dataTitle: 'Data',
  par_dataApp: 'Nothing leaves the device. No account, no ads, no analytics or tracking, no in-app purchases. The game collects no data and works without the internet.',
  par_dataWeb: 'Without an account, nothing leaves the device: saved games stay in this browser. No ads, no analytics or tracking, no purchases. Two optional features send data: online saves (with a Google account) and “💌 Your feedback” (anonymous). The privacy policy says exactly what.',
  par_linksGated: 'Links to the internet, e-mail and sending a saved-game file (“💾 Save my game”) first go through a question for grown-ups.',
  par_savesTitle: 'Saved games',
  par_savesApp: 'Saved games are kept on this device, and in its backup (iCloud or Google) if you have turned it on. To move to another device: “💾 Save my game” makes a file that you can send wherever you like; on the other device, “📂 Restore a game”. Deleting the app deletes its games: keep a file first.',
  par_savesWeb: 'Saved games are kept in this browser, on this device. To move to another device: “💾 Save my game” makes a file; on the other device, “📂 Restore a game”. Clearing the site\'s data in the browser deletes the games: keep a file first.',
  par_policyTitle: 'Privacy policy',
  par_policyIntro: 'Everything the game does (and does not do) with data, in detail:',
  par_policyRead: 'Read the privacy policy',
  par_policyOnline: 'The privacy policy is on the game\'s website: {url}',
  par_back: 'Back',
  par_contactTitle: 'Contact us',
  par_contactStore: 'A question? Write to us from the game\'s page on the App Store or Google Play.',
  par_contactMail: 'A question? Write to us: {email}',
  par_contactBtn: 'Write an e-mail',
};
