# Décor de la ferme : textures du sol, des murs et des toits

`textures.mjs` fabrique `public/textures/ground-*.webp` et `public/textures/bld-*.webp` à partir de matières
[ambientCG](https://ambientcg.com) (CC0 1.0, voir `CREDITS.md`).

## Sources

Une matière par dossier, telle que décompressée depuis `https://ambientcg.com/get?file=<Id>_1K-JPG.zip` :
`Grass004`, `Ground079S`, `Gravel022`, `Snow006`, `ScatteredLeaves009`, `Plaster003`, `RoofingTiles014A`,
`RoofingTiles013A`, `WoodSiding008`, `Planks037A`, `Bricks089`, `PavingStones070`.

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

- Si une image change, recopier sa couleur moyenne (linéaire) dans `GROUND_TEX` (`src/game/textureAssets.js`).
