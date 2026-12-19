# Végétation de la ferme : Stylized Nature MegaKit

`pack.mjs` fabrique `public/models/nature.glb` à partir de la version gratuite du *Stylized Nature MegaKit* de
[Quaternius](https://quaternius.com/packs/stylizednaturemegakit.html) (CC0 1.0, voir `CREDITS.md`).

## Source

Archive `Stylized Nature MegaKit[Standard].zip` (page itch.io du kit, téléchargement gratuit sans compte) ; seul le
dossier `glTF/` sert.

## Fabrication

    cp tools/nature/pack.mjs "$GT/" && node "$GT/pack.mjs" <dossier glTF du kit> public/models/nature.glb

(`$GT` : un dossier où `@gltf-transform/core`, `extensions`, `functions`, `meshoptimizer` et `sharp` sont installés.)

- Un nœud par modèle, nommé par sa clé de jeu (`oak_1` à `oak_5`, `fir_1` à `fir_3`, `shrub`, `flowers_a`…) ;
  `src/game/models/natureKit.js` les retrouve par ce nom.
- Écorce des arbres simplifiée (meshoptimizer, simplification « sloppy » : l'écorce est pleine de coutures de
  texture) ; version lointaine `<clé>_lod` avec une écorce encore plus légère.
- Feuillages : images blanches (le jeu les teint par saison et par arbre) ; couleurs de sommets blanches retirées.
- Textures WebP (256 à 512 px), maillages quantifiés et compressés (meshopt).

## Alléger

Le jeu ne se sert plus des arbres, sapins, arbustes, herbes et cailloux du kit. `prune.mjs` ne garde que les modèles
utiles (758 Ko → 230 Ko), sans rien installer :

    node tools/nature/prune.mjs public/models/nature.glb fern clover flowers_a flowers_b stone_1 stone_2 stone_3

Les arbres sont faits par le code : ramure (`src/game/models/bareTree.js`), feuillages, sapins et arbustes
(`leafyTree.js`), images des feuilles peintes au démarrage (`foliageTextures.js`) ; neige sur le dessus (`snowCap.js`).
