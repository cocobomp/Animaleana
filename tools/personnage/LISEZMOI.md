# Corps des personnages : fabrication de `public/models/avatar_body*.glb`

> Depuis le 2026-12-18, les personnages sont par défaut réalistes (`tools/personnage-reel`, Microsoft Rocketbox) ;
> ces corps servent au personnage « Dessiné » (au choix dans l'écran de l'avatar) et de repli pendant le chargement.

Trois corps souples, chacun un seul maillage déformé par un squelette, habillé d'un tee-shirt ample, d'un pantalon
droit et de bottines, avec de vraies mains :

| Fichier | Corps | Qui | Source |
| --- | --- | --- | --- |
| `avatar_body.glb` | enfant | l'avatar du joueur, les petits élèves, les enfants qui passent | *Superhero_Female* |
| `avatar_body_woman.glb` | femme | visiteuses, aides, voisine, entraîneuse, sellière, juge | *Superhero_Female* |
| `avatar_body_man.glb` | homme | visiteurs, aides, voisin, juges | *Superhero_Male* |

Les sources sont les **Universal Base Characters** de **Quaternius** (version *Standard*, gratuite, **CC0 1.0**) :
<https://quaternius.com/packs/universalbasecharacters.html>, téléchargés sans compte sur
<https://quaternius.itch.io/universal-base-characters> (« Download Now », « No thanks, just take me to the downloads »).
Licence : `public/models/LICENSES/quaternius-universal-base-characters.txt`. Ce sont des corps d'adultes musclés
(« super-héros ») : le lissage et les sections redessinées (étape 2) en font des corps ordinaires, sans muscles.

La tête, le visage et les coiffures restent ceux du jeu (`avatarHead.js`, `avatarFace.js`, `avatarHair.js`) ;
l'animation aussi (`avatarModel.js`, `avatarRig.js`, `avatarMotion.js`) : les os du GLB sont accrochés aux groupes du
squelette du jeu par `src/game/models/avatarBody.js`. Les trois corps ont les mêmes articulations : marche, gestes,
cheval (amazone comprise) et mini-jeux ne changent pas. Ce qui distingue l'enfant : la silhouette (ronde, membres
plus épais, tee-shirt plus long), de petites mains, un cou plus court (`NECK_LIFT`), et dans `avatarModel.js` une tête
plus grosse (`HEAD_SCALE`, hauteur `HEAD_Y`) ; les adultes sont un peu plus grands (`ADULT_SCALE`, sauf si l'appelant fixe la taille).
Dans le jeu, `look.body` vaut `'child'` (par défaut), `'woman'` ou `'man'`.

## Chaîne de fabrication

```sh
BLENDER=/Applications/Blender.app/Contents/MacOS/Blender SRC=<dossier « Godot - UE »> \
WORK=<travail> GT=<dossier avec node_modules de @gltf-transform/core, extensions, functions, meshoptimizer et sharp> \
./tools/personnage/build.sh
```

1. **`retarget.py`** : le corps d'origine (adulte de 1,78 m, bras en T) est remis sur les articulations du jeu. Chaque
   os reçoit une transformation (déplacement, rotation de son axe, longueur) ; les sommets suivent par skinning
   linéaire ; le squelette prend sa nouvelle position de repos. Cibles : hanches à 0,82 m (écart 0,095), cuisse 0,40,
   tibia 0,36, épaules à 1,30 m (écart 0,19, comme le groupe de l'épaule du jeu), bras 0,27, avant-bras 0,225 jusqu'au
   poignet, bras le long du corps. Main à l'échelle du corps (`HAND_SCALE` dans `make_body.py`), au repos : doigts
   repliés (de plus en plus vers l'auriculaire), rapprochés vers le majeur et un peu épaissis, pouce rentré contre
   l'index (`FINGER_CURL`, `FINGER_ADDUCT`, `FINGER_GIRTH`, `THUMB_*` dans `retarget.py`) : la pose est cuite dans le
   repos, plus de doigts tendus et écartés en palette. Cou allongé de `NECK_LIFT` (par corps, `make_body.py`) : le cou
   d'origine, recalé, ne faisait que 6 cm et le menton de la tête du jeu reposait sur le col.
2. **`shape.py`** : lissage de Taubin (les muscles disparaissent sans que le corps rétrécisse), puis chaque partie
   (tronc, bras, jambes) est ramenée, hauteur par hauteur, vers une section dessinée (super-ellipse, plus ronde pour l'enfant :
   `EXP`) propre à chaque corps (`TORSO`, `ARM`, `LEG`). Le tronc et les jambes décrivent l'extérieur des habits : tee-shirt ample et
   pantalon droit, lisses, sans plis. Près des jointures (aisselles, entrejambe), les sommets gardent une part de leur
   forme lissée, puis un dernier lissage fond les raccords.
3. **`clothes.py`** : coupes (col rond par corps, `NECKS` : un plan qui descend devant et remonte derrière ; manches, bas du tee-shirt et bas du pantalon : `CUTS` par
   corps, le tee-shirt de l'enfant descend plus bas) ; matières par face (peau, haut, bas) selon la hauteur et les
   poids des bras et des jambes ; tête d'origine retirée au-dessus du cou (`CUTS_Z`, par corps : le haut du cou finit
   dans la tête du jeu, même à l'arrière) ; le poids du cou passe de l'os du cou (en bas) à l'os `Head` (en haut) ; habits lissés, à peine gonflés
   au-dessus de la peau, ourlets repliés vers l'intérieur ; pieds remplacés par des bottines (semelle à part).
4. **`export.py`** : peau unie (sans texture : les textures d'origine peignaient les muscles), version allégée
   `BodyLow` (décimée à 30 %), export GLB avec le squelette.
5. **`pack.mjs`** : compression meshopt.

Résultat, par corps : `Body` ≈ 14 à 16 k triangles (de près, qualité haute), `BodyLow` ≈ 4 à 5 k (au-delà de 9 m, et
toujours en qualité basse sur téléphone) ; ≈ 190 à 215 Ko.

## Dans le jeu (`avatarBody.js`)

- `BODY_KEYS` : corps → clé du modèle ; chaque GLB est chargé à la demande, le premier personnage qui en a besoin le
  demande, et ceux construits avant son arrivée gardent le corps procédural, remplacé sur place à l'arrivée.
- Matières : `skin` (couleur de peau choisie), `top`, `bottom` (relief de tissu en qualité haute), `shoes`, `sole`.
- Os → groupes : `pelvis`, `spine_01`, `neck_01` → torse ; `Head` (haut du cou) → tête : le cou se plie quand elle
  tourne ou se penche ; `spine_02/03`, clavicules → poitrine (respiration) ;
  `thigh/calf/foot` → hanche, genou, cheville ; `upperarm/lowerarm/hand` → épaule, coude, main. Les doigts et les
  orteils suivent la main et le pied (main au repos cuite dans le GLB). Le décalage de chaque os est calculé groupes au repos.
- Bras levé au-delà de 1 rad : la clavicule tourne de 35 % de l'excès (l'épaule monte, `updateAvatarBody`).

Rendus de contrôle : `render.py` (vues de face, de profil, de 3/4 et de dos en Workbench), en passant un dossier en
quatrième argument à `make_body.py`.
