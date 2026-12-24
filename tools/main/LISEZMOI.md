# La main du joueur pendant les soins (`public/models/hand.glb`)

La main droite de *Female_Adult_12* (Microsoft Rocketbox, licence MIT, commit 0943055), prise seule et rendue articulée.
En jeu : `src/game/care/realHand.js` (pose, peau) ; tant que le fichier n'est pas chargé, `drawnHand.js`.

1. `main.py` (Blender, sans fenêtre) : garde la peau de la main, la met dans le repère du jeu (origine au milieu de la
   paume, doigts vers +x, paume vers +y, pouce vers +z), tend et arrondit les doigts, lisse, soude un avant-bras nu.
2. `pack.mjs` (Node, gltf-transform et sharp) : couleur ramenée à un détail neutre de moyenne `gain` (le jeu la multiplie
   par la peau de l'avatar), relief, textures WebP de 512 points, compression meshopt.

Les chemins d'entrée et de sortie se donnent en arguments ; voir l'en-tête de chaque script.

À vérifier après un changement : `npx vitest run tests/careHand.test.js` (taille, poing, poignet, teinte).
