# Personnages réalistes : fabrication de `public/models/human_*.glb`

Ton avatar (au choix parmi quatre enfants), les visiteurs, les aides, les voisins et les juges sont des humains de la
**Microsoft Rocketbox Avatar Library** (**MIT**, © 2020 Microsoft, notice gardée) : vrais visages, yeux, cheveux, peau
et habits texturés, proportions humaines. Licence : `public/models/LICENSES/microsoft-rocketbox-humains.txt`,
`CREDITS.md`, écran « À propos » (`src/ui/credits.js`). Le personnage dessiné d'avant (`tools/personnage`, corps de
Quaternius, tête sculptée, couleurs au choix) reste disponible (« 🎨 Dessiné » dans l'écran de l'avatar) et sert de
repli tant que le GLB n'est pas chargé.

| Jeu | Fichier | Rocketbox | Pour qui |
| --- | --- | --- | --- |
| `fille1` | `human_fille1.glb` | `Children/Female_Child_01` | avatar au choix ; anciennes parties avec une coiffure de fille |
| `fille2` | `human_fille2.glb` | `Children/Female_Child_02` | avatar au choix |
| `garcon1` | `human_garcon1.glb` | `Children/Male_Child_01` | avatar au choix ; anciennes parties (coiffure courte) |
| `garcon2` | `human_garcon2.glb` | `Children/Male_Child_02` | avatar au choix ; anciennes parties à la peau foncée |
| `femme1..3` | `human_femme*.glb` | `Adults/Female_Adult_01, _02, _04` | visiteuses, aides, voisine, juge, sellière |
| `homme1..3` | `human_homme*.glb` | `Adults/Male_Adult_01, _02, _05` | visiteurs, aides, voisin, juges |

Le choix est dans `look.character` (`src/game/models/avatarCharacters.js`) ; sans choix, `characterOf` prend toujours le
même personnage pour une même apparence (âge d'après `look.body`).

## Refaire les GLB

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender \
SRC=/chemin/Microsoft-Rocketbox/Assets/Avatars \
GT=/dossier/avec/node_modules/@gltf-transform \
WORK=/tmp/humains sh tools/personnage-reel/build.sh      # ONLY=fille1 : un seul ; PACK_ONLY=1 : compression seule
```

Clone partiel conseillé : `git clone --filter=blob:none --sparse https://github.com/microsoft/Microsoft-Rocketbox`
puis `git sparse-checkout set --no-cone Assets/Avatars/Children/ "Assets/Avatars/Adults/Female_Adult_0[1-6]/"
"Assets/Avatars/Adults/Male_Adult_0[1-6]/"` (commit utilisé : `0943055`). `GT` : un dossier où sont installés
`@gltf-transform/core`, `extensions`, `functions`, `meshoptimizer` et `sharp`.

1. **`make_rbx.py`** (Blender 4.2 à 5.x) : import du FBX (sans `_facial`) ; os du Biped renommés comme le corps du jeu
   (`pelvis`, `spine_01..03`, `neck_01`, `Head`, `thigh_l`, `upperarm_r`, `index_02_l`…, yeux `eye_l/r`, paupières
   `lid_l/r` et `lidlow_l/r`) et pointés vers l'articulation suivante (les queues des os importés visent ailleurs) ;
   mise à l'échelle (moyenne des rapports hanche et épaule) puis recalage sur les articulations du jeu par les outils de
   `tools/personnage/retarget.py` : hanche à 0,82 m (écart 0,095), genou 0,42, cheville 0,06, épaule à 1,30 m (à sa
   largeur et sa profondeur d'origine), bras 0,27, avant-bras 0,225, bras le long du corps ; le dos s'étire (ou se
   tasse) entre le bassin et les épaules. Léger sourire cuit (coins de la bouche et joues, `SMILE_*`). Couleurs de
   sommets du FBX retirées et normales lissées recalculées (sinon facettes). Textures 2048 TGA → 1024 PNG, cartes de
   normales converties (vert inversé). Version allégée `BodyLow` (45 % des triangles). Repères pour le jeu dans
   `scene.extras.rbx` : épaule, haut du cou, yeux, haut de la tête, échelle.
2. **`pack.mjs`** : matières `body`, `head` (et `hair` chez les adultes : mèches et cils sur cartes transparentes,
   `alphaMode MASK`, deux faces), textures WebP (enfants : couleurs et relief de la tête 1024, relief du corps 512 ;
   adultes : tout en 512), meshopt.

Résultat : enfants 6,7 à 7,3 k triangles (allégés 3,0 à 3,3 k), 350 à 400 Ko ; adultes 7,3 à 9,3 k triangles
(allégés 3,3 à 4,2 k), 320 à 410 Ko. Deux ou trois appels de dessin par personnage (contre 24 pour le personnage
dessiné, ≈ 38 k triangles de près). Les GLB ne sont pas préchargés : chaque personnage demande le sien.

## Dans le jeu (`src/game/models/avatarBody.js`)

- Les os sont accrochés aux groupes du squelette du jeu comme pour le corps dessiné : marche, course, gestes, soins,
  cheval et amazone, licol et mini-jeux ne changent pas.
- `fitRealHead` : épaules du jeu placées à celles du GLB ; groupe de la tête posé et mis à l'échelle pour que les
  repères de la tête sculptée (yeux, haut du crâne) tombent sur ceux du personnage (gestes autour de la tête, bombe) ;
  yeux du GLB accrochés à deux groupes que le regard (`avatarRig.js`) fait tourner ; paupières du haut descendues vers
  celles du bas au clignement (`updateRealLids`).
- Matières du GLB copiées pour chaque personnage (textures partagées, jamais libérées avec lui).
