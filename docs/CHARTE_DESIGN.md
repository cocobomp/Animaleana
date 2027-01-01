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

## Refonte en attente

Demande de Coco du 01/01/2027, téléphone d'abord : hiérarchie, icônes au lieu des emojis, couleurs, grille de 8,
échelle de texte, Liquid Glass. **Rien n'est commencé : attendre son feu vert.** Les chiffres viennent d'une
recherche
automatique dans le code, à refaire au lancement.

- **Déjà fait** : hiérarchie, dix tailles de texte, grille et verre des barres (27/12/2026).
- **Icônes** : en grande partie fait : `src/ui/icons.js` remplace à l'écran les emojis connus par un dessin au
  trait. Le code en contient encore environ 6 400. Chercher ceux qui n'ont pas d'icône et s'affichent encore.
- **Couleurs** : environ 1 400 couleurs en dur, dont celles de la 3D, à laisser. Trier seulement celles des menus
  (`src/style.css`, `src/ui/`).
- **Liquid Glass** : le jeu est une page web dans une app : pas de verre d'Apple sans code natif. Garder `--glass`
  et son flou faible, la 3D doit rester fluide.
- **Téléphone** : revoir les panneaux et la barre du bas sur un petit iPhone, tenu debout et couché.
