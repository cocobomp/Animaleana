# Charte de design

Demandée le 27 décembre 2026 pour tous les projets. Ici, la ferme en 3D est déjà l'image et la lumière : la charte porte sur les menus.
`tests/charte.test.js` la vérifie.

- **Hiérarchie** : une seule action verte et pleine par écran. Le reste est clair, ou en verre.
- **Texte** : dix tailles, `--fs-2xs` (13 px) à `--fs-5xl` (64 px), dans `src/style.css`. Rien sous 13 px : des enfants lisent le jeu.
- **Espacements** : de 8 en 8 ; 4 px est le demi-pas, 12 px est permis sur un téléphone. Zone de toucher : 44 px au moins.
- **Verre** : `--glass` pour les barres, `--glass-front` pour le premier plan (menu de l'accueil, objectif suivi). Un seul flou,
  `--glass-blur`, faible (8 px) : un flou fort sur la 3D fait perdre des images par seconde sur téléphone. Barres pleines quand la
  transparence est réduite.
- **Accueil** : la ferme va d'un bord à l'autre ; sur un grand écran, le menu est une plaque de verre posée dessus.
