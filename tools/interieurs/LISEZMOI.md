# Intérieurs : meubles et sols

`pack.mjs` fabrique `public/models/interieurs.glb` (meubles de [Poly Haven](https://polyhaven.com), CC0) ;
`textures.mjs` fabrique `public/textures/int-*.webp` (sols et lambris d'[ambientCG](https://ambientcg.com), CC0).
Licences et auteurs : `CREDITS.md`, `public/models/LICENSES/polyhaven-meubles-interieurs.txt`, `src/ui/credits.js`.

## Sources

- Meubles : un dossier par modèle, version **1k glTF** (`<id>/<id>_1k.gltf` et ses textures), d'après l'API publique :
  `https://api.polyhaven.com/files/<id>` (clé `gltf` → `1k` → `gltf`, avec ses `include`). La liste des identifiants
  est la table `MODELS` de `pack.mjs`.
- Sols : un dossier par matière, tel que décompressé depuis `https://ambientcg.com/get?file=<Id>_1K-JPG.zip`
  (table `TEXTURES` de `textures.mjs`).

Fichiers téléchargés : données non fiables, chacun dans un dossier neuf, rien n'y est exécuté.

## Fabrication

Les scripts ont besoin de `@gltf-transform/core`, `extensions`, `functions`, `meshoptimizer` et `sharp` : on les copie
dans un dossier où ils sont installés (`$GT`), comme les `pack.mjs` des autres outils.

    cp tools/interieurs/*.mjs "$GT/"
    node "$GT/pack.mjs" <dossier Poly Haven> public/models/interieurs.glb
    node "$GT/textures.mjs" <dossier ambientCG> public/textures

- Un nœud par meuble, nommé par sa clé de jeu ; `src/game/models/furnitureKit.js` le met à sa taille réelle
  (`FURNITURE`). Ajouter un meuble : une ligne dans `MODELS` (pack) et dans `FURNITURE` (jeu), et le créditer.
- Occlusion multipliée dans la couleur, plus de cartes de relief ni de rugosité, WebP 256 ou 512 px, maillages
  simplifiés (au plus `maxTris`) et compressés (meshopt). Environ 1,1 Mo pour 27 meubles, 0,17 Mo pour les sols.
- Rien n'est chargé au démarrage : le jeu demande le tout quand on approche d'une porte. En attendant, des formes
  simples de la même taille.
