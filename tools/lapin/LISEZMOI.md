# Lapins réalistes : fabrication de `public/models/rabbit.glb` et `rabbit_lop.glb`

Deux modèles d'artistes servent aux 6 races de lapins du jeu (`src/sim/species.js`, `SPECIES.rabbit`), tous deux
sous licence **Creative Commons Attribution 4.0** (CC BY 4.0 : l'attribution est obligatoire, voir `CREDITS.md`,
`public/models/LICENSES/` et, dans le jeu, ❓ Aide → ℹ️ À propos) :

- **toutes les races sauf le bélier** (nain, angora, rex, géant des Flandres, tête de lion) et leurs lapereaux :
  « Rabbit » par **Dakota.Hinkle** <https://sketchfab.com/3d-models/rabbit-073eef14ae3c4d06808498c3ba895e67>
  (lapin gris agouti, texture photo 1024, yeux en sphères séparées) → `rabbit.glb` ;
- **le bélier** (oreilles tombantes modélisées) : « Rabbit Rigged » par **FourthGreen**
  <https://sketchfab.com/3d-models/rabbit-rigged-e7213589744d436b9d96e2dbb31198a5> (bélier fauve, texture 256,
  yeux peints) → `rabbit_lop.glb`.

La course en bonds et le saut sont rejoués d'après les clips « Running » et « Jump » du lapin de **CDmir (Čestmír
Dammer)**, « Rabbit », <https://opengameart.org/content/rabbit-0> (CC0 1.0 : attribution non exigée, citée par
courtoisie) ; leurs gabarits (trajectoires des pieds et du corps, relevées une fois) sont dans `templates/`.

Les fichiers d'origine viennent de l'instantané Objaverse de Sketchfab (`073eef14ae3c4d06808498c3ba895e67.glb`,
`e7213589744d436b9d96e2dbb31198a5.glb`, licence vérifiée par l'API publique le 20/10/2026, voir
`public/compare-chats-lapins/LICENSES/`), comme pour la page « Choisis ton chat et ton lapin ». Pour la chaîne, ils
sont renommés `dakota_rabbit.glb` et `fourthgreen_rabbit.glb` dans le dossier `$SRC`.

## Chaîne de fabrication (Blender 4.2 en mode `--background`, puis glTF-Transform)

`build.sh` enchaîne tout, un modèle après l'autre (≈ 1 min chacun) :

```sh
BLENDER=…/blender-4.2/blender SRC=<dossier avec dakota_rabbit.glb et fourthgreen_rabbit.glb> WORK=<travail> \
GT=<dossier avec node_modules de @gltf-transform/core, extensions, functions, meshoptimizer et sharp> \
./tools/lapin/build.sh            # ou : ./tools/lapin/build.sh fourthgreen ; STEP=blender ou STEP=pack
```

1. **`rabbit_models.py`** : ce qui est propre à chaque modèle (fichier, nettoyage, orientation, rôles des os,
   réglages des poses). **`rabbitkit.py`** : outils communs (import, nettoyage, regard vers -Y, échelle **nez-croupe
   0,35 m**, pattes au sol, vérifications sur le maillage déformé, export).
2. **`make_rabbit.py`** : noms d'os communs aux deux lapins (`root`/`pelvis`, `spine1…3`, `chest`, `neck1`, `head`,
   `ear1…` par côté — trois os qui pendent chez le bélier —, `tail1…`, membres `humerus/radius/metacarpus/toes` et
   `femur/tibia/metatarsus/htoes`) ; os de bout sans poids retirés (bélier) ; clips d'origine remplacés.
3. **`rabbit_clips.py`** + **`rabbit_anim.py`** + **`rabbit_gait.py`** : 21 clips par modèle, calculés sur les
   proportions du modèle :
   - **allures** : `hop` (sautillement lent), `lope` (petit galop en bonds), `run` (course en bonds, gabarit de
     CDmir) ; tous les pieds posés reculent à la même vitesse, la **vitesse naturelle** du clip, rangée dans le GLB
     (`extras.rabbit.naturalSpeeds`) : lapin gris 0,29 / 0,82 / 1,58 m/s, bélier 0,29 / 0,66 / 0,92 m/s ;
     glissement des appuis mesuré sur le maillage déformé (`extras.rabbit.slipCm`) : au plus 1 cm (gris) et 1,6 cm
     (antérieurs du bélier au sautillement) ;
   - **positions et gestes** : `idle` (accroupi), `sit`, `stand` (debout sur les postérieurs, guetteur), `lie`
     (couché étalé), `sleep` (en boule), `groom` (toilette : pattes sur le museau puis l'oreille), `sniff`, `eat`,
     `binky` (saut de joie), `hide` (tapi, oreilles plaquées), `held` (porté dans les bras), `jump` (gabarit de
     CDmir), transitions `sit_down`, `stand_up`, `rear_up`, `rear_down`, `lie_down`, `get_up` ;
   - **pattes jamais étirées** : la cinématique inverse à deux os est **bornée à 0,98 de l'allonge**, sans
     étirement (quand la cible est trop loin, la patte entière est ramenée vers l'épaule ou la hanche sur la même
     droite) ; **aucune translation d'os sauf la racine** (les autres os ne reçoivent que des rotations ; l'écart
     résiduel est mesuré et doit rester sous le dixième de millimètre). Avant ces corrections, l'avant-bras
     « s'allongeait » de 30 % à la course et de 2,7 fois à la toilette du bélier ;
   - **pieds au sol** : sur chaque image, le lapin est relevé de ce qui passe sous le sol (soles, ventre, museau),
     relevé noté par clip (`extras.rabbit.groundFix`) ; rapport `CHECK` par clip (sole, corps, museau au plus bas).
4. **`pack.mjs`** : canaux inutiles retirés (plus aucune échelle animée ; translations seulement à la racine), clés
   ré-échantillonnées, matières renommées (`rabbit_coat`, `rabbit_eye`), carte métal/rugosité retirée, textures
   **WebP** (pelage 1024), maillage quantifié et compressé **meshopt**, mesures du rapport rangées dans la scène
   (`extras.rabbit`).
5. **`lod.mjs`** : version allégée dans le même fichier (nœud `rabbit_lod`, index simplifiés à 35 % qui partagent
   les attributs de la version complète) pour les lapins lointains (`RABBIT_LOD_DIST` dans `rabbitReal.js`).

6. **`fur_maps.mjs`** : relief du poil. Les deux modèles n'ont qu'une photo de pelage (1024 px chez Dakota, 256 px
   chez le bélier) : de près, ils paraissaient en plâtre. Une carte de normales est tirée de la luminance de la photo
   (grain des mèches : luminance un peu lissée moins sa moyenne large, pentes de Sobel ; le relief est effacé au bord
   des îlots de la texture, sinon un bourrelet suivait chaque couture), 1024 px pour le lapin gris, 512 px pour le
   bélier, dont la couleur est aussi agrandie de 256 à 512 px (Lanczos, grain accentué). +100 Ko et +40 Ko.

Fichiers obtenus (avant le relief du poil) : `rabbit.glb` **0,60 Mo** (8 900 triangles, 2 920 au loin, 29 os, 21 clips), `rabbit_lop.glb`
**0,43 Mo** (2 580 triangles, 1 090 au loin, 31 os, 21 clips).

**`planche.html`** (outil de mise au point, servi par `npx vite`) : `window.planche.show({ cells })` rend une planche
de races, robes, lapereaux, poses et accessoires, avec le lapin procédural en regard (`proc: true`, l'AVANT des
comparaisons), dans la même lumière et au même cadrage.

## Dans le jeu (`src/game/models/rabbitReal.js`, `rabbitCoat.js`, `petReal.js`, `src/sim/rabbitLook.js`)

- **Entrée** : `buildAnimalModel('rabbit', look, race, stade)` construit le lapin réaliste (`md.realRabbit`) ou,
  tant que le GLB n'est pas là, le lapin procédural (`animalModel.js`, repli ; aussi dans les tests). Clés
  `rabbit_up` et `rabbit_lop` (jamais « rabbit » : `gltfAnimal.js` le prendrait pour un animal GLB générique). Les
  GLB sont demandés après ceux des chats (`Game.realRabbitsReady`), jamais attendus ; à leur arrivée, les lapins
  procéduraux déjà là prennent le modèle réaliste un par image (`Game.swapRealRabbits`, pas pendant un jeu du
  clapier, une séance, porté ni sur la table du salon).
- **Quel modèle** : oreilles tombantes (`look.earType === 'lop'`, aussi pour un lapereau croisé) → bélier ; sinon le
  lapin gris. Race des anciennes sauvegardes : `look.breed`, sinon celle de l'animal (jamais « mix »), sinon devinée
  par la robe (`rabbitLookWithBreed`).
- **Races par les os** (`RABBIT_BUILDS`) : pattes, dos, tronc, encolure, taille et largeur du crâne, museau, yeux,
  oreilles (longueur, largeur, écartement), pompon ; poil long poussé le long de la normale. **Nain** tout rond à
  grosse tête et toutes petites oreilles ; **bélier** à tête forte ; **angora** : une toison de mèches sur tout le
  corps, joues, pinceaux au bout des oreilles ; **rex** : poil ras velouté (grain effacé, reflet doux) ; **géant des
  Flandres** : long, grosses pattes, grandes oreilles larges (taille 1,6) ; **tête de lion** : collerette de mèches
  autour de la face (nuque, base des oreilles, joues, barbe, cou), jupe sur les flancs, oreilles courtes. Sommets et
  têtes d'os sont déplacés ensemble : le squelette de chaque race garde les rotations de repos du GLB, les clips s'y
  appliquent tels quels ; pieds au sol. Une géométrie par race (et par stade), partagée entre les lapins de cette
  race. Les mèches (cartes de poils) ont la couleur du pelage où elles poussent, jamais près des yeux ni sur la face ;
  resserrées au bout (pas en éventail), brins au bout arrondi et estompé (ombrage séparé de l'opacité : les bouts ne
  noircissent pas), plus fines et plus nombreuses près du sol. Crinière du tête de lion : mèches étroites (largeur
  sur longueur en médiane 0,42 → 0,28), trois par sommet au lieu de deux (334 → 436 mèches), pliées en long en
  qualité haute (le milieu sort du plan, les deux pans penchent leur normale) ; chaque mèche a sa teinte, ses bords
  un peu plus sombres que son milieu (shader des cartes) ; texture des brins 128 × 256, brins plus fins : de près,
  plus de rubans de papier plats d'une seule teinte. Coût (tête de lion adulte, triangles des cartes) : haute
  2 452 → 5 164 (le lapin entier 9 428 → 12 140), basse 1 408 → 1 732 (pas de pli au téléphone, mèches un peu plus
  larges).
- **Visage** (`rabbitCoat.js`) : yeux du lapin gris (globes sans texture) dessinés par le shader autour de l'axe du
  regard — grand iris brun plus clair et chaud en bas, fibres, cercle sombre au bord, grande pupille (rouge sombre chez
  l'albinos) — et reflets tournés vers la caméra (`eyeShine.js`, aussi sur les yeux peints du bélier) ; intérieur des
  oreilles rose sous un duvet clair, veines fines, face choisie par sa normale au repos (`earIn` : dressées, ouvertes
  devant ; tombantes, tournées vers la tête) ; lumière du soleil qui traverse l'oreille, surtout à contre-jour
  (`furLight.js`, aussi chez le chat ; avec le lustre du pelage au bord de la silhouette) ; truffe de la couleur de la robe (rose, rose-brun, brun-gris), plus tachée de
  brun par la texture, sillon en « Y » des narines ; nez qui frémit par saccades même au repos (2,2 mm au plus,
  adouci si le système demande moins d'animations).
- **Moustaches** : longues vibrisses claires de part et d'autre du nez (`addWhiskers`, `petReal.js`, comme le chat : une
  dizaine par côté en rangées et en éventail, effacées vers la pointe), liées à l'os de la tête, plus courtes chez le
  lapereau, cachées au loin.
- **Lapereaux** (stade « bébé ») : grosse tête, pattes, museau et oreilles courts, poil encore court ; le jeune entre
  les deux ; le lapin change de gabarit quand il grandit (`AnimalEntity.applyScale`).
- **Robes par shader** (`rabbitCoatPlan`) : la texture d'origine est ramenée à un gris neutre qui **garde son grain**,
  puis peinte selon l'endroit du corps : unie, agouti (dessous, menton, tour des yeux et dessous du pompon de la
  seconde couleur), panachée du bélier (oreilles, tour des yeux, papillon du nez, taches) ; n'importe quelle couleur
  (lapereaux aux robes mélangées) ; yeux rubis de l'angora blanc ; truffe selon la robe.
- **Animation** (`RealRabbitAnim`) : allure choisie par la vitesse **relativement aux vitesses naturelles de ce
  lapin** (passage à mi-chemin, ± 8 %), chaque clip joué à vitesse réelle ÷ vitesse naturelle de la race (mesurée
  sur son squelette, la course jusqu'à 6 fois : bridée à 3,5, le lapin rapide patinait) et pieds en appui tenus sur place au sautillement et au petit galop
  (pas de patinage, même aux 1,2 à 3,4 m/s du jeu ; prise à 10 mm, lâchée à 25 ; pied avant pris à 8 mm et tenu par
  le point de sa sole le plus bas à la prise, pas par le poignet, 2 à 4 cm plus haut, autour duquel le pied tourne
  pendant l'appui : les doigts des jeunes béliers glissaient de 2,5 à 7,2 mm par appui, 12 à 22 % de la vitesse,
  maintenant 0,2 à 2,8 mm ; coût : un point de peau par pied avant et par image) ; postures et passages par le plus court chemin (accroupi → assis
  → debout ; couché → en boule ; porté en fondu) ; au repos, il renifle (nez qui frémit), s'assoit, fait sa
  toilette (lapin gris : les bras de la pose assise, tête baissée — le clip étirait la peau du poitrail en voile),
  se dresse, se couche, mange ; binky de joie de temps en temps ; tapi s'il a peur ou qu'il est triste ;
  regard, oreilles qui pivotent et se couchent (peur, course, sommeil ; jamais dans le sol, le bout au-dessus de leur
  base ; celles du géant, longues, restent au-dessus de la ligne du cou et du dos relevée à chaque image : tapi, la
  tête basse, elles rentraient dans le cou et le sol) — celles du bélier pendent vers le sol quand il
  baisse ou relève la tête —, pompon, respiration, embonpoint (shader) ;
  porté dans les bras (concours de beauté : le joueur le tient à deux mains), sur la table du salon, dans la caisse de
  transport (en boule, pose figée), vignettes (pose figée). Jeux du clapier (roue et pirouette : bonds sur place sans pieds tenus ; plateforme :
  saut tenu à sa phase ; foin : il mange), lapin-hop et agility (saut tenu à la phase de la haie), spectacle (saut,
  pirouette, salut debout sur les postérieurs) : poses imposées par `realRabbitPose`, jouées à l'image suivante.
- **Sol** : les points de contact (soles, poignets et jarrets les plus bas sur toute la foulée, ventre, croupe,
  tête) sont relevés une fois par race ; aux allures, chaque paire (avant, arrière) se pose à sa hauteur d'appui
  (minimum sur la foulée : les bonds gardent leur temps de suspension) ; après les mesures, le mixeur réécrit tout (`resync`) ; à l'arrêt, le
  corps bascule pour poser la croupe (assis) ou le ventre (couché) ; la tête ne passe jamais sous le sol.
- **Équipement** : collier mesuré sur l'encolure du lapin accroupi (là où le cou est le plus fin, à moitié enfoncé
  dans le poil long), mêmes mesures que le chien réaliste (`dogFit`/`accessoryFit` : `gearModels.js`, `salon.js`,
  `Beauty.js`) ; coupe du salon (`setCut` : court, cœur, concours) par le shader.
- **Performance** : version allégée au loin (4,5 m en basse qualité, 10 m en haute, divisés par la taille du lapin),
  boîte des os pour le « frustum culling », lapins hors du champ animés une image sur trois, au loin une sur deux
  (sauf guidés, portés, sur la table ou qui suivent le joueur).

## Performance (mesurée le 20/10/2026)

Navigateur Chromium sans carte graphique (SwiftShader) sur une machine partagée de 4 cœurs, chargée par d'autres
navigateurs (charge 8 à 14) : le nombre d'images par seconde du jeu n'y mesure rien. Les chiffres sont pris la boucle du
jeu arrêtée : animation (`AnimalEntity.animate`, 120 images au sautillement lent) et rendu d'une image attendu jusqu'au
bout (`gl.finish`, médiane de 30), avec 0, 10 et 20 lapins des 6 races (dont des lapereaux) à 1–3 m de la caméra, puis à
la caméra du jeu ; lapin réaliste (GLB) contre lapin procédural (GLB bloqués : le repli, et l'AVANT).

| 20 lapins de près | appels de dessin | triangles ajoutés | rendu d'une image | animation d'un lapin |
| --- | --- | --- | --- | --- |
| téléphone 390×844, qualité basse — procédural | +180 | +104 000 | 4,1 ms | 0,003 ms |
| téléphone 390×844, qualité basse — **réaliste** | **+64** | +85 000 (9 au loin) | **2,8 ms** | 0,08 ms |
| ordinateur 1280×800, qualité haute — procédural | +573 | +4 150 000 | 9,3 ms | 0,002 ms |
| ordinateur 1280×800, qualité haute — **réaliste** | **+80** | **+163 000** | 8,7 ms | 0,09 ms |

Avec 10 lapins : téléphone 2,7 ms de rendu (procédural 3,1 ms), ordinateur 5,3 ms (procédural 7,4 ms). À la caméra du
jeu (20 lapins, version réduite pour la plupart) : téléphone +80 appels et +59 000 triangles, 2,8 ms (procédural : +496
appels, +260 000 triangles, 5,2 ms) ; ordinateur +84 appels et +123 000 triangles, 7,6 ms (procédural : +602 appels,
+4 190 000 triangles, 15,1 ms). La mémoire du script reste la même (150 à 170 Mo dans les deux cas). Le lapin réaliste
coûte bien plus de calcul d'animation (mixeur, pieds tenus et posés : 0,08 à 0,19 ms par lapin et par image, contre
presque rien au lapin procédural) mais 3 à 7 fois moins d'appels de dessin et jusqu'à 25 fois moins de triangles :
l'image complète est moins chère, sur téléphone comme sur ordinateur. Au loin il n'est animé qu'une image sur deux
(`FAR_STEP`), hors du champ une sur trois (`OFFSCREEN_STEP`). Les mèches de l'angora et du tête de lion (cartes de
poils) sont moins nombreuses en qualité basse (55 %).
