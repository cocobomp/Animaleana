# Arbres et plantes de tous les pays

Tous les arbres, arbustes, herbes hautes et fleurs du jeu se dessinent avec deux images :

- `public/textures/feuillages.webp` (2048 × 1024) : à gauche, l'atlas des feuillages, des fleurs et des écorces, composé de
  rameaux et de feuilles photographiés (Poly Haven, CC0 1.0, voir `CREDITS.md`) ; à droite, quatre bouts de branche entiers
  (chêne, feuilles ovales, petites feuilles, nu), dessinés en volume et éclairés d'en haut par `rameaux.mjs` : la lumière
  des petites touffes est dans l'image, le jeu n'éclaire plus que la couronne entière (`crownShape.js`) ;
- `public/textures/feuillages-loin.webp` (1024 × 768) : les silhouettes lointaines, dessinées à partir des formes mêmes du
  jeu : arbres seuls, pans de bois et bouts de haie, en feuilles et nus. Ce ne sont pas des couleurs mais des mesures
  (clarté, neige, part de feuille) : le jeu les teinte par essence et par saison.

## Photos

Images de couleur et de transparence (JPG 1k ou 2k) des modèles `fir_tree_01`, `pine_tree_01` (rameaux),
`searsia_burchellii`, `searsia_lucida`, `shrub_02`, `shrub_04` et `jacaranda_tree` (feuilles), à prendre dans
`https://api.polyhaven.com/files/<modèle>` et à ranger dans un même dossier, nommées `<modèle>-twig_diff.jpg`,
`<modèle>-twig_alpha.jpg`, `<modèle>-Diffuse.jpg`, `<modèle>-Alpha.jpg`, `<modèle>-leaves_diff.jpg`…
(`atlas.mjs` donne la liste exacte).

## Fabrication

    node tools/arbres/atlas.mjs <dossier des photos> public/textures/feuillages.webp [aperçu.png]
    node tools/arbres/moyennes.mjs public/textures/feuillages.webp
    node tools/arbres/silhouettes.mjs public/textures/feuillages.webp public/textures/feuillages-loin.webp [aperçu.png]

1. `atlas.mjs` détoure les rameaux (`morceaux.mjs`) et les tamponne sur une toile (`toile.mjs`) : `coniferes.mjs`,
   `feuillus.mjs`, `fleurs.mjs`, `ecorces.mjs` ; `rameaux.mjs` dessine les bouts de branche.
2. `moyennes.mjs` mesure la couleur de chaque case : à recopier dans `MEAN` (`src/game/models/treeAtlas.js`).
3. `silhouettes.mjs` redessine les lointains (`rendu.mjs`) : à refaire dès qu'une forme d'arbre change.

## Dans le jeu (`src/game/models/`)

| Fichier | Rôle |
| --- | --- |
| `essences.js` | les essences (forme, taille, teinte par saison) et les bois de chaque pays |
| `grove.js`, `treeFade.js` | un bois où l'on se promène : trois distances (entier, allégé, image à plat) et leur fondu |
| `stillWoods.js` | des arbres immobiles : fond des soins, bord de route |
| `treeMeshes.js` | un arbre planté, et les maillages qui le dessinent (partagés entre essences de même allure) |
| `treeFill.js` | les arbres du moment dans ces maillages : ceux de l'image, puis ceux qui n'y laissent qu'une ombre |
| `bareTree.js`, `broadTrees.js`, `conifers.js`, `shrubs.js` | les formes : la ramure, et ses cartes (`treeCards.js`) |
| `crownShape.js` | l'enveloppe de la couronne des feuillus, et la lumière qui y entre |
| `hedgePlants.js` | noisetier, houx et ronces : des tiges qu'on voit au pied, des branches plus haut |
| `barkMaterial.js` | l'écorce des arbres proches : photo, relief, mousse, neige |
| `farWoods.js` | les bois et les haies des collines, et la haie du bout du pré |
| `treeMaterial.js`, `treeShade.js`, `treeFar.js` | la matière des cartes, leur ombre tachetée, les silhouettes |
| `treePlan.js` | où poussent les bosquets, l'herbe haute et les fleurs |
