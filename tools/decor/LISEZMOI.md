# Décor de la ferme : textures du sol, des murs et des toits

`textures.mjs` fabrique `public/textures/ground-*.webp` et `public/textures/bld-*.webp` à partir de matières
[ambientCG](https://ambientcg.com) (CC0 1.0, voir `CREDITS.md`).

## Sources

Une matière par dossier, telle que décompressée depuis `https://ambientcg.com/get?file=<Id>_1K-JPG.zip` :
`Grass004`, `Ground079S`, `Gravel022`, `Snow006`, `ScatteredLeaves009`, `Plaster003`, `WoodSiding008`, `Planks037A`,
`Bricks089`, `PavingStones070`.

## Fabrication

Le script a besoin de `sharp` : on le copie dans un dossier où il est installé (comme les `pack.mjs` des autres
outils), puis :

    cp tools/decor/textures.mjs "$GT/" && node "$GT/textures.mjs" <dossier des sources> public/textures

- Couleurs : AO multipliée dans la couleur ; pour le sol, la hauteur (Displacement) dans l'alpha (mélange par le
  relief dans `src/game/terrainMaterial.js`).
- Reliefs du sol rangés par paires (`ground-normal-a` : herbe + chemin, `ground-normal-b` : gravier + neige).
- Terre, gravier, sable des carrières et écorce : `sols.mjs`, à lancer APRÈS `textures.mjs` (il remplace le chemin et
  le gravier, et leurs reliefs dans `ground-normal-a` et `ground-normal-b`), à partir de matières
  [Poly Haven](https://polyhaven.com/textures) (CC0) en 1K-JPG, un dossier par matière (`diff.jpg`, `nor.jpg` OpenGL,
  `disp.jpg`, `ao.jpg`) : `park_sand`, `sandy_gravel`, `dirt`, `stadium_limestone_gravel_floor`, `bark_brown_01`.

      cp tools/decor/sols.mjs "$GT/" && node "$GT/sols.mjs" <dossier des sources> public/textures

- L'herbe n'est pas une photo : `herbe.py` (Blender) cuit une tuile de prairie de 2,4 m sans couture (touffes, trèfle,
  brins secs, terre au fond) et `herbe.sh` la range. À lancer APRÈS `sols.mjs` : il reprend le relief du chemin dans
  `ground-normal-a.webp` et écrit `ground-meadow.webp` et `ground-normal-m.webp`, les seuls que charge le jeu
  (`ground-grass.webp` et `ground-normal-a.webp` ne servent qu'à la fabrication : ne pas les garder dans `public/`).

      tools/decor/herbe.sh <dossier de travail> <ground-normal-a.webp> public/textures

- Si une image change, recopier sa couleur moyenne (linéaire) dans `GROUND_TEX` (`src/game/textureAssets.js`).

## Bâtiments : toits, bois peint et patine

`batiments.mjs` calcule tout, sans aucune photo : les ardoises et les tuiles plates posées une à une (`bld-ardoise*.webp`,
`bld-tuile-plate*.webp`), le bois peint usé (`bld-bois-peint.webp`) et la patine commune à tous les murs et à tous les
toits (`bld-patine.webp` : R nuances et fêlures, V coulures de pluie, B colonies de mousse et de lichen). Le script a
besoin de `sharp` :

    node tools/decor/batiments.mjs public/textures

- Il affiche la couleur moyenne (linéaire) de chaque image, à recopier dans `BUILDING_TEX` (`src/game/textureAssets.js`).
- Les ardoises glissent rang par rang dans la matière (`COURSES`, `src/game/models/facade.js`) : garder le même nombre de
  rangs et d'ardoises des deux côtés.

`reliefs.mjs` tire de deux images déjà dans le jeu, les pavés et le bois peint, leur relief et leur brillance en une seule
image (`bld-cobble-nr.webp`, `bld-bois-peint-nr.webp` : rouge et vert, la pente ; bleu, la rugosité), lue par
`src/game/models/facadeSurface.js`. À relancer si l'une des deux change :

    node tools/decor/reliefs.mjs public/textures

## Objets de la cour

`objets.mjs` fabrique `public/models/cour.glb` (tonneau, seau, pots, bancs, bottes, plantes… de
[Poly Haven](https://polyhaven.com/models), CC0) et deux matières calculées, `bld-hay*.webp` (foin) et `bld-metal*.webp`
(tôle galvanisée). Sources : un dossier par modèle, au format glTF en 1k (`<id>/<id>.gltf`, `.bin` et `textures/`), plus
`alpha.png` (carte Alpha en 1k) pour les trois plantes. Le script a besoin de `sharp`, `@gltf-transform` et `meshoptimizer` :

    cp tools/decor/objets.mjs "$GT/" && node "$GT/objets.mjs" <dossier des sources> public

- Tous les objets partagent un atlas de 1536 px (cases de 384 px) : un seul appel de dessin, plus un pour les plantes.
- Le jeu les lit dans `src/game/models/yardKit.js` ; recopier dans `BUILDING_TEX` la couleur moyenne affichée si le foin
  ou la tôle changent.

## Nuages

`nuages.mjs` (contours : `nuages-contours.mjs`) découpe seize cumulus dans trois photos de ciel
[Poly Haven](https://polyhaven.com/hdris) (CC0) : `kloofendal_48d_partly_cloudy_puresky`, `rural_asphalt_road`,
`rosendal_plains_2`, un dossier par ciel avec `ciel.jpg`, l'image « Tonemapped JPG » de 8192 × 4096. Il écrit
`public/textures/ciel-nuages.webp` (ordinateur) et `ciel-nuages-1024.webp` (téléphone). Le script a besoin de `sharp` :

    cp tools/decor/nuages*.mjs "$GT/" && node "$GT/nuages.mjs" <dossier des ciels> public/textures

- La couleur ne garde que la clarté, de l'ombre (0) au plein soleil (1) : la teinte vient de l'heure et de la météo
  (`src/game/cloudSprites.js`, `src/game/dullSky.js`).
- Il affiche le tableau `CLOUDS`, à recopier dans `src/game/cloudAtlas.js` si une découpe change.

## Eau

Deux outils, sans aucune photo prise ailleurs. Il leur faut ImageMagick (`magick`).

`caustiques.mjs` calcule les lignes de lumière au fond d'une eau claire (`caustiques-douces.webp`, `src/game/caustics.js`) :

    node tools/decor/caustiques.mjs public/textures

`eaux.mjs` photographie, dans le jeu lui-même, ce que chaque bassin a autour de lui (`eau-<nom>.webp`, `eau-<nom>-hiver.webp`),
pour les reflets de `src/game/stillWater.js`. Il lui faut aussi `playwright-core` et un Chromium (voir
`tools/captures/LISEZMOI.md`) :

    node tools/decor/eaux.mjs [--seulement cour,lavoir]

- Les photos contiennent les couleurs, la brume et le décor du moment : les reprendre quand l'un d'eux change.
- Un bassin de plus : son nom et les murs qui l'entourent dans `src/game/waterPhotos.js`, son lieu dans `LIEUX` (`eaux.mjs`).
