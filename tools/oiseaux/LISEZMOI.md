# Les oiseaux du jeu (poules, coq, moineau, rouge-gorge)

Les oiseaux des scènes de soin (objets du jour de `src/game/care/extras.js` : la poule qui passe, les poules au loin,
l'oiseau sur la clôture, le rouge-gorge, le vol d'oiseaux, l'hirondelle) sont de vrais modèles :

| Fichier (`public/models/`) | Source | Licence | Dans le jeu |
|---|---|---|---|
| `hen.glb` (≈ 172 Ko) | « Chicken (animated) », CDmir (Čestmír Dammer), OpenGameArt | CC0 1.0 | poules rousses et blanches |
| `rooster.glb` (≈ 207 Ko) | « Rooster (Animated) », CDmir, OpenGameArt | CC0 1.0 | le coq (poules au loin) |
| `sparrow.glb` (≈ 80 Ko) | « Bird_Sparrow_01 », Microsoft Rocketbox Avatar Library | MIT, © 2020 Microsoft | oiseau perché, rouge-gorge, vol, hirondelle |

Crédits : `CREDITS.md`, écran « À propos » (`src/ui/credits.js`), `public/models/LICENSES/cdmir-poule-coq.txt` et
`microsoft-rocketbox-moineau.txt`. Les fichiers sont chargés après le cheval, sans être attendus (`Game.js`) ; tant
qu'ils manquent, les oiseaux dessinés par le code (`extras.js` : `hen()`, `bird()`, `flyer()`) restent.

## Refaire les GLB

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender \
SRC=/chemin/des/sources \
GT=/dossier/avec/node_modules/@gltf-transform \
WORK=/tmp/oiseaux sh tools/oiseaux/build.sh          # STEP=blender|pack pour une seule étape
```

`SRC` contient :
- `cdmir_chicken/` : `chicken_0.zip` (https://opengameart.org/sites/default/files/chicken_0.zip) décompressé
  (`chickenV2.blend`, `textures/UV-Texture.png`, `textures/ChickenNorm.png`) ;
- `cdmir_rooster/` : `rooster.zip` (https://opengameart.org/sites/default/files/rooster.zip) décompressé
  (`rooster.blend`, `textures/Rooster-UV.png`, `textures/Rooster-UV_norskin.png`) ;
- `Bird_Sparrow_01.fbx` et `sparrow_color.tga` du dépôt https://github.com/microsoft/Microsoft-Rocketbox
  (`Assets/Animals/Bird_Sparrow_01/Export/` et `Textures/`).

`GT` : un dossier où sont installés `@gltf-transform/core`, `extensions`, `functions` (v4), `meshoptimizer` et `sharp`.
Testé avec Blender 5.2 LTS (les scripts n'utilisent rien de propre à une version ; les `.blend` de CDmir viennent de
Blender 2.74).

| Étape | Script | Ce qu'il fait |
|---|---|---|
| blender | `make_hen.py` | Poule ou coq : cylindre de travail, caméra et lampes retirés ; une seule matière (couleur + normales), carte UV finale seule ; mise à l'échelle (poule 0,46 m, coq 0,6 m, crête comprise) ; une piste NLA par clip gardé, exportée en clip glTF, contraintes de la source (IK des pattes et de la tête) cuites à 12 images/s. |
| blender | `make_sparrow.py` | Moineau : scène du FBX nettoyée, os renommés (`pelvis spine chest neck head beak clavL armL forearmL handL fingerL thighL calfL shankL footL toe*L tail`, et `…R`), une matière, taille réelle (≈ 15 cm). Pas de clip. |
| pack | `pack.mjs` | Canaux d'animation inutiles retirés, clés ré-échantillonnées, textures WebP (couleur 512, normales 256), géométrie meshopt. |

### Clips

- Poule : `idle look walk peck_begin peck1 peck2 peck3 peck_end eat`.
- Coq : les mêmes, sans `eat`, avec `crow` (le chant).
- La marche est sur place : `henReal.js` avance la poule à la vitesse où ses pattes ne glissent pas (mesurée sur le
  clip : poule 0,12 m/s, coq 0,4 m/s), et ralentit le clip quand elle tourne.

## Dans le jeu

- `src/game/models/henReal.js` : `createHen({ rooster, coat, area, rand, keep, calm })` fabrique une poule (ou un coq)
  qui vit seule dans sa zone (un segment le long de x, `userData.range`, comme la poule dessinée d'avant ; ou un
  rectangle `area`) : elle choisit où aller, se tourne puis marche, picore (début, 2 à 5 becquées, fin), regarde, mange ;
  le coq chante. `henApi(g).goTo(x, z)` et `.peck(n)` la commandent : c'est la fonction à reprendre pour le futur
  poulailler (aller à la mangeoire, au nid). `coat: 'blanche'` : robe blanche repeinte dans le navigateur
  (`henCoat.js`, aucune donnée de plus).
- `src/game/models/smallBirdReal.js` : `createSmallBird({ robin, mode, range, tint })`, le moineau animé par le code
  (`birdRig.js` tourne ses os autour des axes du corps) : au sol ou perché, il sautille (accroupi, bond, ailes
  entrouvertes, atterrissage amorti), picore (tout le corps bascule, les pattes restent droites), tourne la tête par
  à-coups, la penche, hoche la queue, ouvre et secoue les ailes ; en vol (`mode: 'fly'`), ailes déployées qui battent,
  pattes repliées.
- Le rouge-gorge est le moineau repeint dans le navigateur (`robinCoat.js` : visage et plastron orange bordés de
  gris-bleu, dessus brun olive), en attendant un vrai modèle (voir plus bas). L'hirondelle est le moineau teinté.
- Qualité basse (téléphone) : pas de carte de normales sur les poules. Les boîtes des maillages animés sont fixées à
  la pose de repos (`fixBounds`) : les objets du jour s'en servent pour se placer.

`planche.html` (servie par vite : `/tools/oiseaux/planche.html`, `?avant=1` pour les oiseaux dessinés) rend des
planches d'objets du jour : `window.planche.show({ cells: [{ kind, t, view, dist, ty, rail, label }], cols, cw, ch })`
(`kind` : `poule`, `poulailler`, `oiseau`, `rougegorge`, `vol`, `hirondelle`, et ici seulement `coq`,
`poule_rousse`, `poule_blanche`, `en_vol` avec `phase`, `labo` avec `ops : [os, 'pitch'|'yaw'|'roll', angle]`).
Attention : `vite.config.js` ignore les changements sous `.claude/` (les worktrees) : relancer vite après une
modification.

## Le vrai rouge-gorge (à faire)

« Eurasian Robin (Free download) » de Nestaeric (CC BY 4.0, 12 animations,
https://sketchfab.com/3d-models/eurasian-robin-free-download-1fe1c2ba2c854eaca7703cce3c296b57) demande un compte
Sketchfab pour le télécharger. Une fois le fichier là : l'exporter en GLB (réduit, textures 512), l'ajouter à `MODELS`
(`robin_real`), en faire un `createRobin()` sur le modèle de `createHen()` (clips du fichier), le préférer au moineau
repeint dans `extraModel('rougegorge')`, et le créditer (CC BY : auteur, titre, lien, licence, modifications) dans
`CREDITS.md`, `src/ui/credits.js` et `public/models/LICENSES/`.
