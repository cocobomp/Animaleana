# Direction ado : un jeu d'équitation qu'on assume à 15 ans

Public : 12-17 ans d'abord, sans perdre les plus jeunes. Constat fait le 2026-12-19 sur les captures de
`tools/captures/` (ordinateur et téléphone) et une courte partie jouée par script ; aucun ado n'a encore testé.

## Ce qui fait « petit enfant » aujourd'hui

1. **Les messages couvrent le jeu.** En montant à cheval, quatre bulles blanches s'empilent au milieu de l'écran et cachent
   le cheval. Au galop, c'est pire : le meilleur moment du jeu est illisible.
2. **Les emojis servent de décor et d'icônes.** Environ un texte sur cinq de `src/i18n.js` en contient. Le pas est une 🐢,
   la tirelire un 🐷, le logo quatre têtes d'animaux. Dans la liste des animaux et au refuge, les vignettes observées sont aussi des emojis.
3. **Le ton félicite tout.** « Bravo ! », « Super ! », « Génial ! » reviennent à chaque étape ; un texte sur cinq a
   un point d'exclamation. Biscuit, un chien, dit « Je vais t'aider ». « Fais-le tourner du doigt », même à la souris.
4. **L'aide ne lâche jamais.** Au niveau 13, on lit encore « caresse ton cheval 3 fois », « Pense à échauffer », « Touche le
   sol pour y aller » et le bandeau des touches.
5. **Les objectifs comptent des gestes** : caresser 3 fois, donner à boire 3 fois, brosser 2 fois. Rien sur la qualité.
6. **Les gestes des soins sont des coloriages** : frotter des ronds blancs posés sur l'animal. Le pansage du cheval, en
   quatre outils, est déjà mieux ; chien et chat restent au niveau du frottage.
7. **L'avatar est un enfant** (ou un personnage dessiné aux proportions de jouet), choisi par « Fille / Garçon », sans
   réglage de tenue.
8. **Les formes** : gros boutons verts à « pied », coins très ronds, crème et jaune vif. Sur téléphone, le HUD prend
   environ un cinquième de la hauteur et propose onze boutons avant même de jouer.
9. **Le monde est plat.** Cour et carrière en grande surface unie, arbres tous pareils, montagnes lisses, lumière de midi.
   À 19 h en été, rien ne change dans la ferme alors que la scène de soin, elle, a un beau ciel rose.
10. **Le galop ne se sent pas** : champ de vision fixe à 60°, caméra qui passe derrière un poteau, aucune sensation de vitesse.

À garder : les chevaux, la sellerie, la ration, le trot enlevé, les Galops, le cross, la vue entre les oreilles. C'est
précis et crédible : c'est ce savoir qui peut plaire à des ados, il faut le mettre devant.

## La direction : « carnet d'écurie »

Un vrai lieu, une vraie progression de cavalier, une interface discrète qui s'efface quand on monte.

- **Palette** : fond nuit `#171C1A`, surface `#222A27`, papier `#F2EEE6`, encre `#1B211E`, vert sapin `#2F6B4F` (action
  principale), cuir `#B8793E` (progression, récompense), brume `#8FA39A` (secondaire), alerte `#C8503C`. Une seule couleur
  d'action par écran. Le jaune vif disparaît. Contraste du texte : 4,5:1 au moins, à mesurer sur chaque couple réel.
- **Typographie** : une police variable libre (OFL), auto-hébergée en woff2 et présente hors ligne ; titres serrés en 600-700,
  textes en 400-500, chiffres à chasse fixe pour les chronos. Pas de police ronde ni manuscrite. Sinon, police système.
- **Icônes** : un seul jeu au trait, SVG, 24 px, trait 1,75, `currentColor` (sauf la pièce, en or : `src/ui/coinIcon.js`). Plus d'emoji dans les boutons, titres et HUD ;
  drapeaux tolérés dans le choix du lieu. Allures : des silhouettes de cheval, ou juste le mot.
- **Formes** : rayons 6, 10 et 14 px, boutons plats sans « pied », une ombre légère. Cibles d'au moins 44 px.
- **Ton** : tutoiement, phrases courtes, faits utiles. Un compliment seulement pour un vrai résultat, et avec le détail.
  Ni argot, ni « trop stylé », ni points d'exclamation en série.

| Aujourd'hui | Direction |
|---|---|
| Bonjour Alex ! Moi, c'est Biscuit. Je vais t'aider. | Bienvenue à la ferme, Alex. On commence par choisir ton cheval. |
| 🎁 Coffre surprise ! Tes défis du jour sont faits. | Défis du jour terminés : +20 pièces. |
| Frotte les taches de poussière avec la brosse. | Brosse dans le sens du poil, de l'encolure vers la croupe. |
| Bravo ! | Pansage propre : 92 %. Il reste de la terre au postérieur gauche. |
| Super, j'y vais ! | Continuer |

- **Densité du HUD** : en jeu, quatre choses au plus : objectif suivi (une ligne), heure et météo, action possible, menu.
  Argent et niveau apparaissent quand ils changent. À cheval : allure, état du cheval, et c'est tout. Un seul message à la
  fois, jamais au centre, jamais deux conseils pendant qu'on galope. Un conseil vu deux fois ne revient pas.
- **Objectifs** : maîtrise (note, chrono, sans-faute), relation (un cheval difficile à mettre en confiance), choix (spécialiser
  un cheval, gérer un budget), collection personnelle (photos, robes, parcours). Les vieux objectifs restent valides.
- **Plus jeunes** : mêmes commandes et même mode Facile, aide complète disponible par un réglage. Plus sobre ne veut pas
  dire plus difficile à lire.

## Plan par périmètre, du plus utile au moins utile

### INTERFACE (style, HUD, menus, accueil, textes existants)
1. **Messages** : un à la fois, sur le côté, file courte, conseils coupés au trot et au galop. `src/ui/UI.js` (`toast`,
   `fitToasts`), `src/style.css` (`#toasts`, `body.riding`).
2. **Jetons visuels** : palette, rayons, boutons, police. `src/style.css`, puis `src/ui/*.css`.
3. **Icônes SVG** du HUD, des menus et des allures. Nouveau `src/ui/icons.js` ; `src/ui/UI.js`, `panels.js`, `careers.js`,
   `activities.js`, `trip.js`, `rideCard.js`.
4. **HUD allégé**, surtout sur téléphone : commandes du temps repliées, menus regroupés. `src/ui/UI.js`, `controls.js`.
   Sur téléphone (`src/ui/phone.css`, `phoneHud.js`) : le haut sur une ligne (pièces, niveau, heure ; le détail au toucher),
   Animaux, Journal et Menu en portrait (Ferme et Voyager dans le Menu), la bulle du guide en une phrase avec « ⋯ », un
   message à la fois. Joystick à droite par défaut, « à gauche » dans les Réglages (`src/ui/handedness.js`, `handedness.css`).
5. **Accueil** : jouer d'abord ; compte, sauvegarde et notes plus bas ou repliés. Une vraie image du jeu en fond. `src/ui/screens.js`.
   Nouvelle partie : après le lieu, l'écran « Ta ferme » (`src/ui/farmPicker.js`) : on coche ce qu'on veut élever (chevaux
   d'avance, « Un peu de tout » en raccourci). La ferme arrive avec les bâtiments de ces élevages seulement, le refuge et
   l'animalerie ne proposent que leurs animaux, et les quêtes des autres sont cachées (`src/sim/farmKinds.js`,
   `coreShown` et `setFarmSpecies` de `src/sim/species.js`). « Ajouter un élevage » : Menu Ferme, onglet Bâtiments, ou en
   bas du refuge et de l'animalerie. Une partie sans `farmKinds` (les anciennes) a tout, comme avant.
6. **Textes** les plus vus, FR et EN : tutoriel, soins, quêtes, défis. `src/i18n.js`, `src/ui/*Texts.js`, `tutorial.js`.
7. **Avatar** : proposer aussi les jeunes adultes déjà dans le jeu (`femme*`, `homme*`), en vérifiant l'assiette en selle et
   la bombe ; l'enfant reste au choix. `src/game/models/avatarCharacters.js`, `src/ui/screens.js`.

### EXPÉRIENCE (progression, défis, sensation de monte, photo)
1. **Sensation de monte** : champ de vision qui s'ouvre au galop (60 à 70° environ), recul, caméra qui évite les poteaux ;
   rien de tout ça avec `prefers-reduced-motion`. `src/game/Player.js` (`CameraRig`), `rideCamera.js`, `audio.js`.
2. **Défis de maîtrise** : cross au chrono, sans-faute, régularité au trot enlevé, avec bronze, argent, or et record
   personnel. Nouveaux fichiers dans `src/sim/` ; `horseChallenge.js`, `dailyChallenges.js`, `freeJumps.js`, `posting.js`.
3. **Progression lisible** : discipline et prochain palier du cheval, sans refaire les étoiles. `src/sim/horseStars.js`,
   `galops.js`, `quests.js`, `objectives.js` (identifiants existants intouchables : les sauvegardes s'y réfèrent).
4. **Défis adaptés au niveau** : plus de « caresse 3 fois » au niveau 13. Mêmes fichiers `src/sim/`.
5. **Mode photo** local : cadrage, heure, masquer le HUD, enregistrer sur l'appareil, aucun partage en ligne. Nouveau
   `src/game/PhotoMode.js` et son panneau ; réutiliser `Game.memoryPhoto`.
6. **Soins chien et chat** plus techniques (zones, pression, sens du poil). `src/ui/minigames/pets3d.js`.

### AMBIANCE (lumière, décor, caméra de paysage)
1. **Lumière par heure** : matin rasant, fin d'après-midi dorée, crépuscule visible dans la ferme. `src/game/World.js`,
   `gfx.js`, `hdri.js`, `src/sim/daylight.js` (lecture seule).
2. **Casser les grandes surfaces** : traces, herbe en bordure, terre humide, variations. `src/game/terrainMaterial.js`,
   `groundMask.js`, `models/grassField.js`.
3. **Décor d'un vrai centre équestre** : moins de fanions, matériel posé, haies, arbres variés. `src/game/farmProps.js`,
   `farmLayout.js`, `showground.js`, `models/nature.js`, `natureKit.js`.
4. **Lointains** : relief, couches de brume, ciel. `src/game/World.js`.
5. **Caméra de paysage** à l'accueil ou à l'arrêt prolongé, jamais pendant une action. Nouveau fichier `src/game/`.
6. **Météo** plus présente (pluie au sol, vent dans les crins et l'herbe). `src/game/Weather3D.js`, `seasonGround.js`.

## Pour ne pas se marcher dessus
- `src/ui/UI.js`, `src/style.css` et les textes existants : **INTERFACE** seule. Les autres créent leur fichier de textes,
  leur feuille de style et leur panneau, et notent l'unique ligne de branchement à ajouter.
- `src/game/Game.js`, `Player.js` et les règles dans `src/sim/` : **EXPÉRIENCE** seule.
- `src/game/World.js`, sol, végétation et lumière : **AMBIANCE** seule. Les caméras de monte et de photo n'y entrent pas.
- Inchangés : question à l'adulte du mode Hardcore, coin des parents, comptes, âges, stores, achats, nouveautés.

## Budget de départ à ne pas dépasser
| Scène (soleil, 10 h) | Ordinateur | Téléphone |
|---|---|---|
| Ferme | 1,22 M triangles, 1027 appels | 0,40 M, 288 appels |
| Vue d'ensemble | 1,27 M, 1133 appels | 0,50 M, 759 appels |
| À cheval | 1,03 M, 712 appels | 0,50 M, 245 appels |
| Soin du cheval | 0,36 M, 335 appels | 0,30 M, 342 appels |

Mesures par image, ombres comprises, qualité automatique du jeu ; elles varient de quelques pour cent selon la place des
animaux. Tolérance proposée : +10 % par scène, et aucune erreur dans la console.
