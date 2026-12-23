# Les oiseaux du jeu (poules, coq, moineau, rouge-gorge)

Les oiseaux des scènes de soin (objets du jour de `src/game/care/extras.js` : la poule qui passe, les poules au loin,
l'oiseau sur la clôture, le rouge-gorge, le vol d'oiseaux, l'hirondelle), du poulailler (`HenHouse.js`) et des
pondoirs (`eggs3d.js`) sont de vrais modèles :

| Fichier (`public/models/`) | Source | Licence | Dans le jeu |
|---|---|---|---|
| `hen.glb` (≈ 125 Ko) | « Bird_Chicken_Brown_01 », Microsoft Rocketbox Avatar Library | MIT, © 2020 Microsoft | poules rousses |
| `hen_white.glb` (≈ 126 Ko) | « Bird_Chicken_White_01 », Microsoft Rocketbox Avatar Library | MIT, © 2020 Microsoft | poules blanches |
| `rooster.glb` (≈ 123 Ko) | « Bird_Rooster_Brown_01 », Microsoft Rocketbox Avatar Library | MIT, © 2020 Microsoft | le coq |
| `sparrow.glb` (≈ 80 Ko) | « Bird_Sparrow_01 », Microsoft Rocketbox Avatar Library | MIT, © 2020 Microsoft | oiseau perché, vol, hirondelle |
| `robin.glb` (≈ 165 Ko) | « High-Per Realistic Europen Robin », SDPM Esare (Sketchfab `49bf02ce59e04bfa858b56502b8a05a1`) | CC BY 4.0 | le rouge-gorge |

Crédits : `CREDITS.md`, écran « À propos » (`src/ui/credits.js`), `public/models/LICENSES/microsoft-rocketbox-poules.txt`
et `microsoft-rocketbox-moineau.txt`. (Avant le 18/12/2026, les poules et le coq étaient ceux de CDmir, CC0,
OpenGameArt : plus anguleux, texture floue ; ceux de Rocketbox ont une vraie silhouette de poule, des plumes et une tête
détaillées, une vraie poule blanche au lieu de la rousse repeinte par le jeu.) Les fichiers sont chargés après le cheval, sans être attendus (`Game.js`) ; tant
qu'ils manquent, les oiseaux dessinés par le code (`extras.js` : `hen()`, `bird()`, `flyer()`) restent.

## Refaire les GLB

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender \
SRC=/chemin/des/sources \
GT=/dossier/avec/node_modules/@gltf-transform \
WORK=/tmp/oiseaux sh tools/oiseaux/build.sh          # STEP=blender|pack pour une seule étape
```

`SRC` : le dossier `Assets/Animals` d'un clone de https://github.com/microsoft/Microsoft-Rocketbox (un clone partiel
suffit : `git clone --filter=blob:none --sparse`, puis `git sparse-checkout set Assets/Animals/Bird_Chicken_Brown_01
Assets/Animals/Bird_Chicken_White_01 Assets/Animals/Bird_Rooster_Brown_01 Assets/Animals/Bird_Sparrow_01`). ImageMagick
(`magick`) convertit les textures TGA et éclaircit la robe de la poule blanche (plumes chamois et sombres à l'origine,
désaturées et éclaircies ; la peau rouge gardée).

`GT` : un dossier où sont installés `@gltf-transform/core`, `extensions`, `functions` (v4), `meshoptimizer` et `sharp`.
Testé avec Blender 5.2 LTS.

| Étape | Script | Ce qu'il fait |
|---|---|---|
| blender | `make_hen.py` | Poule ou coq : scène du FBX nettoyée, transformations appliquées, os renommés (`pelvis spine neck neck1 neck2 head beak tail clavL armL… thighL calfL footL toeAL toeBL`, et `…R`), une matière (couleur + normales), mise à l'échelle (poule 0,46 m, coq 0,6 m, crête comprise). Le FBX n'a aucune animation : les clips sont calculés image par image (30 images/s), une piste NLA chacun (voir plus bas). |
| blender | `make_sparrow.py` | Moineau : scène du FBX nettoyée, os renommés (`pelvis spine chest neck head beak clavL armL forearmL handL fingerL thighL calfL shankL footL toe*L tail`, et `…R`), une matière, taille réelle (≈ 15 cm). Pas de clip. |
| blender | `make_robin.py` | Rouge-gorge (`$SRC_ROBIN` : le GLB d'origine) : socle retiré, maillage allégé, squelette et poids posés par le script, aux noms d'os du moineau. Ailes et queue sont des pièces à part, portées d'un bloc par leur os. Pas de clip. |
| robes | `robes.mjs` | Couleurs retouchées dans la texture du GLB compressé : poule blanche vraiment blanche (taches et ombres peintes aplanies), coq à queue noire et camail doré, crêtes rouges. Une seule fois par fichier : relancé sur sa propre sortie, il forcerait les couleurs. |
| formes | `formes.mjs`, `plumage.mjs` | Sur le GLB fini, après `robes.mjs`, une seule fois par fichier. Poules : queue ouverte en V renversé avec cinq grandes plumes de chaque côté (c'était une lame de 3 cm), crête dentelée debout, œil bombé et brillant ; dessin des plumes renforcé (celui de la rousse, même dépliage, sert aussi à la blanche), face de la blanche rouge et nette, pattes de la rousse jaunes. Coq : œil bombé seulement. +74 triangles par poule, +18 pour le coq. |
| pack | `pack.mjs` | Canaux d'animation inutiles retirés, clés ré-échantillonnées, textures WebP (couleur 512, normales 256), géométrie meshopt. |

### Clips

- Poule : `idle look walk peck_begin peck1 peck2 peck3 peck_end eat`.
- Coq : les mêmes, sans `eat`, avec `crow` (le chant : il se ramasse, se dresse, tend le cou, bec ouvert, ailes
  entrouvertes).
- Calculés par `make_hen.py` à partir de quelques paramètres de pose (bascule du corps, courbure et extension du cou,
  regard, bec, queue, ailes, position des doigts), en fondu doux entre des clés. Pattes par **cinématique inverse**
  (hanche, genou, cheville ; le tarse garde son orientation, les doigts posés ne bougent pas) : le corps bascule pour
  picorer, les pieds restent au sol. Les ailes sont portées par le premier os du cou dans la source : le script les
  rattache au corps (elles ne suivent pas le cou). Becquées : la hauteur du bout du bec est cherchée par dichotomie sur
  la courbure du cou (il touche le sol à 4 mm près ; poule et coq : début et fin à 5 cm du sol). La fin du rapport
  donne le plus bas du bec de chaque clip (`BEC_LE_PLUS_BAS`).
- La marche est sur place : chaque pied recule à vitesse constante pendant l'appui (60 % du cycle de 0,8 s, coq
  0,9 s), revient en l'air en repliant les doigts ; la tête reste immobile dans le monde pendant les trois quarts de
  chaque pas puis se projette en avant (le hochement des poules). `henReal.js` avance la poule à la vitesse de ce clip
  (`VITESSE_MARCHE` du rapport : poule 0,234 m/s, coq 0,271 m/s), et ralentit le clip quand elle tourne.

## Dans le jeu

- Au poulailler, `HenHouse.js` pose chaque poule sur la litière (`litterY` de `coop.js`) : au sol, la paille cachait
  leurs pattes entières.

- `src/game/models/henReal.js` : `createHen({ rooster, coat, area, rand, keep, calm })` fabrique une poule (ou un coq)
  qui vit seule dans sa zone (un segment le long de x, `userData.range`, comme la poule dessinée d'avant ; ou un
  rectangle `area`) : elle choisit où aller, se tourne puis marche, picore (début, 2 à 5 becquées, fin), regarde, mange ;
  le coq chante. `henApi(g).goTo(x, z)` et `.peck(n)` la commandent : c'est la fonction à reprendre pour le futur
  poulailler (aller à la mangeoire, au nid). `coat: 'blanche'` : la poule blanche (`hen_white.glb`).
  Les textures de Rocketbox sont peintes pour une lumière plus forte : couleur des plumes × 1,1 (`BRIGHT`).
- `src/game/models/smallBirdReal.js` : `createSmallBird({ robin, mode, range, tint })`, le moineau animé par le code
  (`birdRig.js` tourne ses os autour des axes du corps) : au sol ou perché, il sautille (accroupi, bond, ailes
  entrouvertes, atterrissage amorti), picore (tout le corps bascule, les pattes restent droites), tourne la tête par
  à-coups, la penche, hoche la queue, ouvre et secoue les ailes ; en vol (`mode: 'fly'`), ailes déployées qui battent,
  pattes repliées.
- Le rouge-gorge est `robin.glb`, animé par le même code que le moineau (ailes à peine entrouvertes : elles sont d'une
  pièce ; il ne vole pas). Tant qu'il n'est pas chargé : le moineau repeint dans le navigateur (`robinCoat.js`). L'hirondelle est le moineau teinté.
- Qualité basse (téléphone) : pas de carte de normales sur les poules. Les boîtes des maillages animés sont fixées à
  la pose de repos (`fixBounds`) : les objets du jour s'en servent pour se placer.

`planche.html` (servie par vite : `/tools/oiseaux/planche.html`, `?avant=1` pour les oiseaux dessinés) rend des
planches d'objets du jour : `window.planche.show({ cells: [{ kind, t, view, dist, ty, rail, label }], cols, cw, ch })`
(`kind` : `poule`, `poulailler`, `oiseau`, `rougegorge`, `vol`, `hirondelle`, et ici seulement `coq`,
`poule_rousse`, `poule_blanche` (avec `calm`, `seed`, et `os : 'head'` pour cadrer un os), `en_vol` avec `phase`, `labo` avec `ops : [os, 'pitch'|'yaw'|'roll', angle]`).
Attention : `vite.config.js` ignore les changements sous `.claude/` (les worktrees) : relancer vite après une
modification.
