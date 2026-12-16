# Corps des personnages : fabrication de `public/models/avatar_body.glb`

L'avatar de l'enfant, les visiteurs, les aides, le voisin, le juge, l'entraîneuse… ont tous le même corps souple :
un seul maillage déformé par un squelette, habillé d'un tee-shirt, d'un pantalon et de bottines, avec de vraies mains.
Il vient du personnage **Superhero_Female** des **Universal Base Characters** de **Quaternius** (version *Standard*,
gratuite, **CC0 1.0**) : <https://quaternius.com/packs/universalbasecharacters.html>, téléchargé sans compte sur
<https://quaternius.itch.io/universal-base-characters> (« Download Now », « No thanks, just take me to the downloads »).
Licence : `public/models/LICENSES/quaternius-universal-base-characters.txt`.

La tête, le visage (yeux qui clignent, regard, sourire) et les coiffures restent ceux du jeu (`avatarHead.js`,
`avatarFace.js`, `avatarHair.js`) ; l'animation aussi (`avatarModel.js`, `avatarRig.js`, `avatarMotion.js`) : les os du
GLB sont accrochés aux groupes du squelette du jeu par `src/game/models/avatarBody.js`.

## Chaîne de fabrication

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender SRC=<dossier « Godot - UE » + texture claire> \
WORK=<travail> GT=<dossier avec node_modules de @gltf-transform/core, extensions, functions, meshoptimizer et sharp> \
./tools/personnage/build.sh
```

1. **`retarget.py`** : le corps d'origine (adulte de 1,78 m, bras en T) est remis aux proportions du jeu. Chaque os
   reçoit une transformation (déplacement, rotation de son axe, longueur, épaisseur) ; les sommets suivent par
   skinning linéaire ; le squelette prend sa nouvelle position de repos. Cibles : hanches à 0,82 m (écart 0,095),
   cuisse 0,40, tibia 0,36, épaules à 1,30 m (écart 0,18), bras 0,27, avant-bras 0,225 jusqu'au poignet, main à
   0,78, pied à 0,85 ; épaisseurs de 0,9 à 1,02 (hanches d'enfant, membres un peu plus fins). Bras le long du corps, paumes vers les cuisses.
2. **`clothes.py`** : coupes horizontales (col 1,365 m, manches 1,17, bas du tee-shirt 0,93, bas du pantalon 0,115) ;
   matières par face (peau, haut, bas) selon la hauteur et les poids des bras et des jambes ; tête et haut du cou
   retirés (coupe à 1,425 m) ; coutures décousues ; habits lissés, buste et fesses aplatis (silhouette d'enfant),
   gonflés au-dessus de la peau (tee-shirt 16 mm, pantalon 9 mm) et ourlets repliés vers l'intérieur ; pieds remplacés
   par des bottines (enveloppe du pied subdivisée et arrondie, semelle à part, poids des sommets voisins).
3. **`export.py`** : la couleur de la peau devient une texture de **détail** neutre (ongles, jointures, plis, moyenne
   0,8) que le jeu multiplie par la couleur choisie ; normales d'origine gardées ; version allégée `BodyLow` (décimée à
   30 %) ; export GLB avec le squelette.
4. **`pack.mjs`** : textures WebP 1024 (détail et normales de la peau seulement), compression meshopt.

Résultat : `Body` ≈ 15,5 k triangles (de près, qualité haute), `BodyLow` ≈ 5 k (au-delà de 9 m, et toujours en
qualité basse sur téléphone) ; ≈ 325 Ko.

## Dans le jeu (`avatarBody.js`)

- Matières : `skin` (texture de détail × couleur de peau, ×1/0,604 pour compenser la moyenne de la texture), `top`,
  `bottom` (relief de tissu en qualité haute), `shoes`, `sole`.
- Os → groupes : `pelvis`, `spine_01`, `neck_01`, `Head` → torse ; `spine_02/03`, clavicules → poitrine (respiration) ;
  `thigh/calf/foot` → hanche, genou, cheville ; `upperarm/lowerarm/hand` → épaule, coude, main. Les doigts et les
  orteils suivent la main et le pied (doigts un peu repliés). Le décalage de chaque os est calculé groupes au repos.
- Bras levé au-delà de 1 rad : la clavicule tourne de 35 % de l'excès (l'épaule monte, `updateAvatarBody`).
- Tant que le GLB n'est pas chargé, le corps procédural (formes lisses) reste ; il est remplacé sur place à l'arrivée.

Rendus de contrôle : `render.py` (vues de face, de profil, de 3/4 et de dos en Workbench), en passant un dossier en
troisième argument à `make_body.py`.
